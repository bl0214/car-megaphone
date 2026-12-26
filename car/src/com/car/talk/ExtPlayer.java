package com.car.talk;

import android.util.Log;

import java.io.IOException;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 车外整段播放：音效、文字播报、录音喊话、场景音共用这一个播放器。
 *
 * 原来每点一次都要重新登录车外系统（1.4~2.7 秒）、再把文件传一遍，三秒多才响。
 * 现在连接常驻，文件按内容缓存在车外共享目录里：同一段声音第二次播放只发一条命令，
 * 场景音更是提前传好，锁车那一刻不用再传任何数据。
 *
 * 车外喇叭同一时刻只允许一个声音，所以这里也只允许一个任务，新任务会先停掉旧的。
 * 停止靠结束我们自己启动的那个播放进程（按进程号），松手即静。
 */
final class ExtPlayer {
    private static final String TAG = "ExtPlayer";
    private static final ExtPlayer I = new ExtPlayer();
    static ExtPlayer get() { return I; }

    static final int CLIP = 1, SHOUT = 2, SCENE = 3;
    private static final int RATE = LiveTalk.SAMPLE_RATE;
    /** 从启动进程到真正出声、以及收尾排空的固定开销 */
    private static final int EDGE_MS = 110;
    /** 超过这个长度就边传边播，不等整段传完 */
    private static final int LONG_MS = 15000;
    private static final int CACHE_MAX = 40;

    /** 每一轮开播前取一次声音，循环播放中途调音量才能生效 */
    interface Pcm { byte[] get(); }
    /** 每一轮开播前问一次；返回 false 就不再重复（倒车音：退出倒挡即停） */
    interface Hold { boolean ok(); }
    /** 另有去处时由它接手并返回 true：演练模式在车里放，歌在放时叠到歌上 */
    interface Route { boolean play(Job j, byte[] pcm) throws IOException; }
    static volatile Route route;

    static final class Job {
        final int kind;
        final String id, label;
        int gapMs = 0;
        /** 播放几遍，0 = 一直循环 */
        int rounds = 1;
        /** 喇叭被系统占用时最多等多久 */
        int busyWaitMs = 900;
        Hold hold;
        volatile boolean stop;
        volatile boolean sounding;
        volatile boolean done;
        volatile int round;
        volatile long startAt;
        volatile int durMs;

        Job(int kind, String id, String label) {
            this.kind = kind;
            this.id = id == null ? "" : id;
            this.label = label == null ? "" : label;
        }
    }

    private final Object linkLock = new Object();
    private QnxClient link;
    private boolean swept;
    /** 本次运行里确认已经在车外的文件，按最近使用排序 */
    private final LinkedHashMap<String, Boolean> known = new LinkedHashMap<String, Boolean>(32, 0.75f, true);
    private volatile Job current;

    Job current() { return current; }

    boolean busy() { return current != null; }

    /** 停掉正在播的，并等它真正安静下来 */
    void stop(long waitMs) {
        Job j = current;
        if (j == null) return;
        j.stop = true;
        long end = System.currentTimeMillis() + waitMs;
        while (!j.done && System.currentTimeMillis() < end) sleep(10);
    }

    /** 播完（或被停）才返回。放不出来时抛异常，说明原因 */
    void play(Job j, Pcm src) throws IOException {
        synchronized (this) {
            Job old = current;
            if (old != null) old.stop = true;
            for (int i = 0; old != null && !old.done && i < 250; i++) sleep(10);
            current = j;
        }
        try {
            while (!j.stop && (j.rounds == 0 || j.round < j.rounds) && (j.hold == null || j.hold.ok())) {
                byte[] pcm = src.get();
                if (pcm == null || pcm.length < 2) break;
                j.durMs = pcm.length / (RATE / 500);
                j.round++;
                Route r = route;
                if (r != null && r.play(j, pcm)) { /* 已经放完 */ }
                else if (j.durMs > LONG_MS) playLong(j, pcm);
                else playShort(j, pcm);
                if (j.rounds == 0 || j.round < j.rounds) pause(j, j.gapMs);
            }
        } finally {
            j.sounding = false;
            j.done = true;
            synchronized (this) { if (current == j) current = null; }
        }
    }

    private void playShort(Job j, byte[] pcm) throws IOException {
        byte[] wav = WavUtil.pcmToWav(pcm, RATE);
        String f = ensure(wav);
        int pid = launch(j, wav, f);
        if (pid <= 0) return;
        long end = j.startAt + j.durMs + EDGE_MS;
        while (!j.stop && System.currentTimeMillis() < end) {
            if (j.hold != null && !j.hold.ok()) j.stop = true;
            else sleep(15);
        }
        if (System.currentTimeMillis() < end) command(QnxClient.buildKill(pid));
    }

    /** 启动播放。启动后马上确认进程还在：喇叭被占用时它会立刻退出，等一下再试 */
    private int launch(Job j, byte[] wav, String f) throws IOException {
        long giveUp = System.currentTimeMillis() + j.busyWaitMs;
        for (int miss = 0; !j.stop; ) {
            String out = command(QnxClient.buildLaunch(QnxClient.activeWaveArgs(), f));
            if (out.contains("CTMISS_")) {
                if (++miss > 2) throw new IOException("车外的声音文件总是不见，稍后再试");
                synchronized (known) { known.remove(f); }
                f = ensure(wav);
                continue;
            }
            int pid = QnxClient.parsePid(out);
            if (pid <= 0) throw new IOException("车外播放没有启动");
            j.startAt = System.currentTimeMillis();
            j.sounding = true;
            if (j.durMs < 450) return pid;
            pause(j, 170);
            if (j.stop) { command(QnxClient.buildKill(pid)); return -1; }
            if (command(QnxClient.buildAlive(pid)).contains("CTUP_")) return pid;
            j.sounding = false;
            if (System.currentTimeMillis() > giveUp) throw new IOException("车外喇叭正被占用，稍后再试");
            pause(j, 220);
        }
        return -1;
    }

    /** 边传边播。车外放不下整段时一片一片播，那样每片只占几十 KB */
    private void playLong(Job j, byte[] pcm) throws IOException {
        if (!Boolean.FALSE.equals(ExtStream.rewriteOk)) {
            try { playOut(j, new ExtStream(new MixTrack(new MixTrack.Mem(pcm), 1.0), 0)); return; }
            catch (QnxClient.NotWritten e) { ExtStream.rewriteOk = Boolean.FALSE; }
        }
        if (!j.stop) playOut(j, new PieceOut(new MixTrack(new MixTrack.Mem(pcm), 1.0), 0));
    }

    private void playOut(Job j, MusicOut s) throws IOException {
        try {
            s.open();
            if (j.stop) return;
            s.launch();
            j.startAt = System.currentTimeMillis() + (s instanceof PieceOut ? PieceOut.PUSH_LEAD_MS : 0);
            j.sounding = true;
            long end = j.startAt + j.durMs + EDGE_MS + 200, check = j.startAt + 4000;
            while (!j.stop && System.currentTimeMillis() < end) {
                sleep(20);
                if (System.currentTimeMillis() > check) {
                    check = System.currentTimeMillis() + 4000;
                    if (check < end && !s.checkAlive()) throw new IOException("车外播放被系统打断");
                }
            }
        } finally {
            s.stop();
        }
    }

    /** 提前把一段声音传到车外，之后播放只需要一条命令。正在播放时不抢连接 */
    void prepare(byte[] pcm) throws IOException {
        if (pcm == null || pcm.length < 2 || current != null) return;
        if (pcm.length / (RATE / 500) > LONG_MS) return;
        ensure(WavUtil.pcmToWav(pcm, RATE));
    }

    static String remoteName(byte[] wav) {
        return "ct_" + Long.toHexString(QnxClient.posixCksum(wav)) + "_" + wav.length + ".wav";
    }

    /** 确保文件已在车外，返回远端路径。文件名里带内容的校验和，在不在、全不全都用 cksum 核对 */
    private String ensure(byte[] wav) throws IOException {
        String name = remoteName(wav), f = ChannelConfig.shareDir() + name;
        synchronized (known) { if (known.get(f) != null) return f; }
        synchronized (linkLock) {
            try { upload(link(), wav, f); }
            catch (QnxClient.NotWritten e) { throw e; }
            catch (IOException e) {
                Log.w(TAG, "上传失败，重连后再传: " + e.getMessage());
                dropLink();
                upload(link(), wav, f);
            }
            remember(link(), f);
        }
        return f;
    }

    private void upload(QnxClient q, byte[] wav, String f) throws IOException {
        if (whole(q, wav, f)) return;
        for (int i = 0; i < 3; i++) {
            try { q.writeBlocks(wav, f, -1, Math.max(4000, wav.length / 16)); }
            catch (IOException e) {
                if (!q.isOpen() || i == 2) throw e;
                Log.w(TAG, "重传: " + e.getMessage());
                continue;
            }
            if (whole(q, wav, f)) return;
        }
        throw new QnxClient.NotWritten();
    }

    /** 车外有没有 cksum。没有就只核对大小 */
    private Boolean canSum;

    private boolean whole(QnxClient q, byte[] wav, String f) throws IOException {
        if (canSum == null) canSum = q.run("cksum /dev/null", 4000).contains("4294967295");
        String out = q.run((canSum ? "cksum " : "ls -l ") + f, 4000);
        boolean ok = java.util.regex.Pattern.compile("(^|\\s)" + (canSum ? QnxClient.posixCksum(wav) + "\\s+" : "") + wav.length + "\\s").matcher(out).find();
        if (!ok) Log.d(TAG, "车外还没有这个文件或不完整: " + out.trim());
        return ok;
    }

    private void remember(QnxClient q, String f) throws IOException {
        String drop = null;
        synchronized (known) {
            known.put(f, Boolean.TRUE);
            if (known.size() > CACHE_MAX) {
                Iterator<Map.Entry<String, Boolean>> it = known.entrySet().iterator();
                drop = it.next().getKey();
                it.remove();
            }
        }
        if (drop != null) q.run("rm -f " + drop, 2000);
    }

    /** 发一条短命令；连接断了就重连一次再发 */
    private String command(String cmd) throws IOException {
        synchronized (linkLock) {
            try { return link().run(cmd, 3000); }
            catch (IOException e) {
                Log.w(TAG, "命令失败，重连后重发: " + e.getMessage());
                dropLink();
                return link().run(cmd, 3000);
            }
        }
    }

    /** 车外连接的状况，界面据此提示：空 = 还没试过，ok = 通，其余是连不上的原因 */
    static volatile String linkState = "";

    private QnxClient link() throws IOException {
        if (link != null && link.isOpen()) return link;
        QnxClient q = new QnxClient();
        try {
            q.connect();
            q.drainInput();
        } catch (IOException e) {
            q = q.reached() ? LiveTalk.spare() : null;      // 登录数满了：拿一条给喊话备着的先用
            if (q == null) {
                linkState = e.getMessage() == null ? "连接失败" : e.getMessage();
                throw e;
            }
        }
        linkState = "ok";
        link = q;
        if (!swept) {
            swept = true;
            sweep(q);
        }
        return q;
    }

    /** 历史缓存太多时整体清掉，用到了会自动重传。只动我们自己命名的文件 */
    private static void sweep(QnxClient q) throws IOException {
        String d = ChannelConfig.shareDir();
        String out = q.run("echo CT\"\"N_$(ls " + d + " | grep -c '^ct_')_", 4000);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("CTN_(\\d+)_").matcher(out);
        if (m.find() && Integer.parseInt(m.group(1)) > 90) q.run("rm -f " + d + "ct_*.wav", 5000);
    }

    private void dropLink() {
        if (link != null) link.close();
        link = null;
    }

    /** 换了通道地址：旧连接和旧缓存记录全部作废 */
    void reset() {
        synchronized (linkLock) { dropLink(); swept = false; canSum = null; }
        synchronized (known) { known.clear(); }
        QnxClient.forgetWay();
    }

    /** 保持连接是热的；断了顺手重连。返回现在能不能用 */
    boolean keepAlive() {
        if (current != null) return true;
        synchronized (linkLock) {
            try {
                if (link != null) link.run("true", 1500);
                else link();
                return true;
            } catch (IOException e) {
                dropLink();
                try { link(); return true; }
                catch (IOException e2) {
                    Log.w(TAG, "车外通道暂时连不上: " + e2.getMessage());
                    return false;
                }
            }
        }
    }

    boolean linked() { return link != null && link.isOpen(); }

    private static void pause(Job j, int ms) {
        long end = System.currentTimeMillis() + ms;
        while (!j.stop && System.currentTimeMillis() < end) sleep(Math.min(20, Math.max(1, end - System.currentTimeMillis())));
    }

    private static void sleep(long ms) {
        try { Thread.sleep(Math.max(1, ms)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
