package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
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
 * 没人停的话自己也会停：放之前、放的时候都要过 {@link Fuse} 这一关。
 */
final class ExtPlayer {
    private static final String TAG = "ExtPlayer";
    private static final ExtPlayer I = new ExtPlayer();
    static ExtPlayer get() { return I; }

    static final int CLIP = 1, SHOUT = 2, SCENE = 3;
    private static final int RATE = LiveTalk.SAMPLE_RATE;
    /**
     * 高清音质的采样率。坦克400 上 16 kHz 不出声、8 kHz 正常；同门的猛龙放 48 kHz。
     * 所以默认只用 8 kHz，用户在设置里亲耳听过 48 kHz 能响才打开。
     */
    static final int HD = 48000;
    /** 从启动进程到真正出声、以及收尾排空的固定开销 */
    private static final int EDGE_MS = 110;
    /** 超过这个长度就边传边播，不等整段传完 */
    private static final int LONG_MS = 15000;
    /** 高清的整段传过去再放，不用边传边播 */
    private static final int HD_MS = 30000;
    private static final int CACHE_MAX = 40, CACHE_BYTES = 16 << 20;

    /** 每一轮开播前取一次声音，循环播放中途调音量才能生效。rate 是要的采样率 */
    interface Pcm { int ms(); byte[] get(int rate); }
    /** 每一轮开播前问一次；返回 false 就不再重复（倒车音：退出倒挡即停） */
    interface Hold { boolean ok(); }
    /** 另有去处时由它接手并返回 true：演练模式在车里放，歌在放时叠到歌上 */
    interface Route { boolean play(Job j, Pcm src) throws IOException; }
    static volatile Route route;

    static final class Job {
        final int kind;
        final String id, label;
        int gapMs = 0;
        /** 播放几遍，0 = 循环，直到有人停、条件没了、或者响得够久（见 Fuse.gap） */
        int rounds = 1;
        /** 场景音循环的，从头一声起最多重复到多久；0 = 照一般的 */
        int most = 0;
        /** 喇叭被系统占用时最多等多久 */
        int busyWaitMs = 900;
        /** 指定用哪种高清参数放（试听高清音质用），0 = 按设置来 */
        int hdWay = 0;
        /** 闪灯类（双闪、左右转向）：信号在就一直响，靠 Fuse 发热保护控时长，不卡固定总时长；长音效也照样循环 */
        boolean held;
        Hold hold;
        volatile boolean stop;
        volatile boolean sounding;
        volatile boolean done;
        volatile int round;
        volatile long startAt;
        volatile int durMs;
        /** 一共响了多久 */
        volatile long rang;
        /** 录的时候已经提醒过太长了，播的时候不再说一遍 */
        boolean told;
        /** 不是放完的，也不是人停的：为什么停了，给人看的一句话 */
        volatile String over = "";
        /** 刚说的话的样子，界面画音波用；音效没有 */
        int[] outline;
        /** 这一遍前面垫多久低音，见 Outside。force 不是负数就照它的（量喇叭多久才醒时用） */
        private int lead;
        int force = -1;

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
    private final LinkedHashMap<String, Integer> known = new LinkedHashMap<String, Integer>(32, 0.75f, true);
    private volatile Job current;

    Job current() { return current; }

    boolean busy() { return current != null; }

    // ---------------------------------------------------------------- 先把喇叭叫醒

    /** 垫的那段低音有多长。松手播出要垫多久说不准，放完一段接一段 */
    private static final int HUM_MS = 6000;
    /** 松手播出：按下去就开始垫，松手时喇叭已经醒着。正在垫的线程、进程号、从什么时候开始 */
    private volatile Thread hum;
    private volatile int humPid;
    private volatile long humAt;
    /** 车外存储满了，这段低音传不上去，就不垫了 */
    private volatile boolean noHum;

    private static final class Hum {
        final byte[] wav = WavUtil.pcmToWav(Outside.hum(HUM_MS, RATE), RATE);
        final String name = remoteName(wav);
        final boolean hiss = Outside.hiss;
        static volatile Hum last;
        static Hum get() {
            Hum h = last;
            return h != null && h.hiss == Outside.hiss ? h : (last = new Hum());
        }
    }

    private String humFile() throws IOException {
        try { return ensure(Hum.get().wav, RATE); }
        catch (QnxClient.NotWritten e) { noHum = true; throw e; }
    }

    /** 那段低音已经在车外了就给出位置，没有返回 null。不会去传 */
    String humReady() {
        String f = ChannelConfig.shareDir() + Hum.get().name;
        synchronized (known) { return Outside.wakeMs > 0 && known.get(f) != null ? f : null; }
    }

    /** 再过一会儿就要放声音了：先垫着，直到 play() 真的开始放，或者 hush()。马上返回 */
    synchronized void rouse() {
        if (Outside.wakeMs <= 0 || noHum || hum != null) return;
        hum = new Thread(new Runnable() {
            @Override public void run() {
                long giveUp = System.currentTimeMillis() + 65000;
                try {
                    while (hum == Thread.currentThread() && System.currentTimeMillis() < giveUp) {
                        String f = humFile();
                        synchronized (linkLock) {
                            if (hum != Thread.currentThread()) return;
                            int pid = QnxClient.parsePid(command(QnxClient.buildLaunchAfter(humPid, true, ChannelConfig.waveArgs(), f)));
                            if (pid <= 0) return;
                            humPid = pid;
                            if (humAt == 0) humAt = System.currentTimeMillis();
                        }
                        for (long next = System.currentTimeMillis() + HUM_MS - 60; hum == Thread.currentThread() && System.currentTimeMillis() < next; ) ExtPlayer.sleep(15);
                    }
                } catch (IOException e) {
                    Log.w(TAG, "没能提前叫醒喇叭: " + e.getMessage());
                }
            }
        }, "ext-hum");
        hum.start();
    }

    /** 不再往下垫。返回还在响的那个进程号，没有是 0 */
    private int endHum() {
        hum = null;
        synchronized (linkLock) {
            int pid = humPid;
            humPid = 0;
            humAt = 0;
            return pid;
        }
    }

    /** 录了又不放了：别再垫 */
    void hush() {
        if (hum == null && humPid == 0) return;
        int pid = endHum();
        if (pid > 0) try { command(QnxClient.buildStop(pid)); } catch (IOException e) { Log.d(TAG, "停不掉: " + e.getMessage()); }
    }

    /** 这一段前面还要垫多久：已经在垫的扣掉；场景音总是垫满，那样的文件早就传好了 */
    private int lead(Job j) {
        if (j.force >= 0) return j.force;
        long at = humAt;
        if (hum != null && at > 0) return (int) Math.max(0, Outside.wakeMs - (System.currentTimeMillis() - at));
        return j.kind == SCENE ? Outside.wakeMs : Outside.lead();
    }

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
        ExtStream.hurry = true;               // 低延迟的自检正占着喇叭的话，马上让开
        synchronized (this) {
            Job old = current;
            if (old != null) old.stop = true;
            for (int i = 0; old != null && !old.done && i < 250; i++) sleep(10);
            current = j;
        }
        j.lead = lead(j);
        long first = Fuse.now();
        String what = j.id.matches("[\\w.:-]{1,40}") ? j.id : "一段声音";
        Log.did("车外", "放 " + what);
        try {
            while (!j.stop && (j.rounds == 0 || j.round < j.rounds) && (j.hold == null || j.hold.ok())) {
                j.durMs = src.ms();
                if (j.durMs <= 0) break;
                j.round++;
                Route r = route;
                if (r == null || !r.play(j, src)) {
                    long rest = j.round == 1 ? Fuse.rest(j.durMs, Fuse.now()) : 0;
                    if (rest > 0) throw new IOException(Fuse.later(rest));
                    if (!playHd(j, src)) {
                        if (j.durMs > LONG_MS) playLong(j, src.get(RATE));
                        else playShort(j, src.get(RATE), RATE, ChannelConfig.waveArgs());
                    }
                }
                j.rang += j.durMs;
                if (j.round == 1) first = Fuse.now() - j.durMs - j.lead;          // 头一遍可能要先传文件，传的工夫不算
                if (j.rounds == 0 || j.round < j.rounds) {
                    long gap = j.gapMs;
                    if (j.rounds == 0) {
                        if (j.held && j.hold != null) {
                            gap = Math.max(Fuse.sceneGap(j.rang, j.durMs, gap), Fuse.rest(j.durMs, Fuse.now()));
                        } else gap = Fuse.gap(j.most, j.rang, Fuse.now() - first, j.durMs, gap);
                    }
                    if (gap < 0) {
                        if (!j.stop) j.over = j.most > 0 ? "已重复 " + j.most / 1000 + " 秒，自动停止" : "已循环 " + Fuse.LOOP_MS / 1000 + " 秒，自动停止";
                        break;
                    }
                    /* 两遍之间停得久，喇叭又歇了，下一遍前面还要垫；垫的时间算在停顿里 */
                    j.lead = gap > Outside.NAP_MS ? Outside.wakeMs : 0;
                    pause(j, (int) Math.max(0, gap - j.lead));
                }
            }
        } finally {
            hush();
            j.sounding = false;
            j.done = true;
            synchronized (this) { if (current == j) current = null; }
            Log.did("车外", "停 " + what + "，放了 " + j.round + " 遍" + (j.stop ? "，叫停的" : "") + (j.over.length() > 0 ? "，" + j.over : ""));
        }
    }

    /** 用户听过、确认能响的高清参数（见 QnxClient.hdWaveArgs），0 = 没开 */
    static volatile int hdWay = 0;
    /** 车外能不能自己来取文件：0 还没试，1 能，-1 不能 */
    private volatile int pull = 0;

    boolean canPull() { return pull == 1; }
    private boolean hd(int ms) { return hdWay > 0 && pull == 1 && ms <= HD_MS; }

    /** 车外取不到文件：高清的数据量大，从终端传来不及，改放普通音质 */
    private static final class NoPull extends IOException { NoPull() { super("车外取不到声音文件"); } }

    private boolean playHd(Job j, Pcm src) throws IOException {
        if (j.hdWay == 0 && !hd(j.durMs)) return false;
        try { playShort(j, src.get(HD), HD, QnxClient.hdWaveArgs(j.hdWay > 0 ? j.hdWay : hdWay)); }
        catch (NoPull e) {
            if (j.hdWay > 0) throw e;
            return false;
        }
        return true;
    }

    private void playShort(Job j, byte[] pcm, int rate, String args) throws IOException {
        byte[] wav = WavUtil.pcmToWav(Outside.before(pcm, rate, j.lead), rate);
        String f = ensure(wav, rate);
        if (j.lead == 0 && j.force < 0 && hum == null && Outside.lead() > 0) {       // 本来还醒着，传的工夫里又歇了
            j.lead = Outside.lead();
            wav = WavUtil.pcmToWav(Outside.before(pcm, rate, j.lead), rate);
            f = ensure(wav, rate);
        }
        int pid = launch(j, wav, f, rate, args);
        if (pid <= 0) return;
        /* 等多久用只往前走的钟数：车机联网后会改系统时间，照那个等可能等上几个小时 */
        long left = j.startAt + j.durMs - System.currentTimeMillis(), end = Fuse.now() + left + EDGE_MS;
        Outside.sounds(j.startAt + j.durMs);
        Fuse.ring(left, Fuse.now());
        while (!j.stop && Fuse.now() < end) if (enough(j)) j.stop = true; else sleep(15);
        if (Fuse.now() < end) {
            command(QnxClient.buildKill(pid));
            Outside.sounds(System.currentTimeMillis());
            Fuse.quiet(Fuse.now());
        }
    }

    /** 放到一半要不要停：等的那个条件没了（退出倒挡），或者车外连着响太久了 */
    private static boolean enough(Job j) {
        if (j.hold != null && !j.hold.ok()) return true;
        if (Fuse.heat(Fuse.now()) < Fuse.MOST_MS) return false;
        j.over = Fuse.HOT;
        return true;
    }

    /** 启动播放。启动后马上确认进程还在：喇叭被占用时它会立刻退出，等一下再试 */
    private int launch(Job j, byte[] wav, String f, int rate, String args) throws IOException {
        long giveUp = System.currentTimeMillis() + j.busyWaitMs;
        for (int miss = 0; !j.stop; ) {
            String out = command(QnxClient.buildLaunchAfter(endHum(), false, args, f));
            if (out.contains("CTMISS_")) {
                if (++miss > 2) throw new IOException("车外声音文件丢失，请稍后再试");
                synchronized (known) { known.remove(f); }
                f = ensure(wav, rate);
                continue;
            }
            int pid = QnxClient.parsePid(out);
            if (pid <= 0) throw new IOException("车外播放没有启动");
            j.startAt = System.currentTimeMillis() + j.lead;
            j.sounding = true;
            if (j.lead + j.durMs < 450) return pid;
            pause(j, 170);
            if (j.stop) { command(QnxClient.buildKill(pid)); return -1; }
            if (command(QnxClient.buildAlive(pid)).contains("CTUP_")) return pid;
            j.sounding = false;
            if (System.currentTimeMillis() > giveUp) throw new IOException("车外喇叭被占用，请稍后再试");
            pause(j, 220);
        }
        return -1;
    }

    /** 边传边播。车外放不下整段时一片一片播，那样每片只占几十 KB */
    private void playLong(Job j, byte[] clip) throws IOException {
        byte[] pcm = Outside.before(clip, RATE, j.lead);
        hush();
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
            j.startAt = System.currentTimeMillis() + (s instanceof PieceOut ? PieceOut.PUSH_LEAD_MS : 0) + j.lead;
            j.sounding = true;
            long now = Fuse.now(), left = j.startAt + j.durMs - System.currentTimeMillis(), end = now + left + EDGE_MS + 200, check = now + left - j.durMs + 4000;
            Fuse.ring(left, now);
            while (!j.stop && Fuse.now() < end) {
                if (enough(j)) { j.stop = true; break; }
                sleep(20);
                if (Fuse.now() > check) {
                    check = Fuse.now() + 4000;
                    if (check < end && !s.checkAlive()) throw new IOException("车外播放被系统打断");
                }
            }
        } finally {
            s.stop();
            Outside.sounds(System.currentTimeMillis());
            Fuse.quiet(Fuse.now());
        }
    }

    /** 提前把一段声音传到车外，之后播放只需要一条命令。正在播放时不抢连接 */
    void prepare(Pcm src) throws IOException {
        int ms = src.ms();
        if (ms <= 0 || current != null) return;
        if (hd(ms)) {
            try { ensure(WavUtil.pcmToWav(Outside.before(src.get(HD), HD, Outside.wakeMs), HD), HD); return; } catch (NoPull ignore) { }
        }
        if (ms <= LONG_MS) ensure(WavUtil.pcmToWav(Outside.before(src.get(RATE), RATE, Outside.wakeMs), RATE), RATE);
    }

    static String remoteName(byte[] wav) {
        return "ct_" + Long.toHexString(QnxClient.posixCksum(wav)) + "_" + wav.length + ".wav";
    }

    /** 确保文件已在车外，返回远端路径。文件名里带内容的校验和，在不在、全不全都用 cksum 核对 */
    private String ensure(byte[] wav, int rate) throws IOException {
        String name = remoteName(wav), f = ChannelConfig.shareDir() + name;
        synchronized (known) { if (known.get(f) != null) return f; }
        synchronized (linkLock) {
            try { upload(link(), wav, f, rate); }
            catch (QnxClient.NotWritten e) { throw e; }
            catch (NoPull e) { throw e; }
            catch (IOException e) {
                Log.w(TAG, "上传失败，重连后再传: " + e.getMessage());
                dropLink();
                upload(link(), wav, f, rate);
            }
            remember(link(), f, wav.length);
        }
        return f;
    }

    private void upload(QnxClient q, byte[] wav, String f, int rate) throws IOException {
        if (whole(q, wav, f)) return;
        if (pull == 1) {
            try {
                Feed.send(q, wav, f);
                if (whole(q, wav, f)) return;
                Log.w(TAG, "车外取回去的文件不对");
            } catch (IOException e) {
                Log.w(TAG, "车外没把文件取走: " + e.getMessage());
                q.close();              // 那条命令可能还挂着，这条连接不能再用
            }
            pull = 0;                   // 下次待命时再试一遍
        }
        if (rate == HD) throw new NoPull();
        if (!q.isOpen()) throw new IOException("连接已关闭");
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

    private void remember(QnxClient q, String f, int len) throws IOException {
        List<String> drop = new ArrayList<String>();
        synchronized (known) {
            known.put(f, len);
            long sum = 0;
            for (int n : known.values()) sum += n;
            for (Iterator<Map.Entry<String, Integer>> it = known.entrySet().iterator(); known.size() > 1 && (known.size() > CACHE_MAX || sum > CACHE_BYTES); ) {
                Map.Entry<String, Integer> e = it.next();
                sum -= e.getValue();
                drop.add(e.getKey());
                it.remove();
            }
        }
        for (String s : drop) q.run("rm -f " + s, 2000);
    }

    /** 试一次让车外自己来取文件。待命时做，不耽误播放 */
    private void tryPull(QnxClient q) {
        byte[] b = new byte[1024];
        new java.util.Random().nextBytes(b);
        String f = ChannelConfig.shareDir() + "ct_try";
        try {
            Feed.send(q, b, f);
            pull = whole(q, b, f) ? 1 : -1;
            q.run("rm -f " + f, 2000);
        } catch (IOException e) {
            Log.w(TAG, "试取文件: " + e.getMessage());
            pull = -1;
            dropLink();
        }
        Log.w(TAG, pull == 1 ? "车外能自己取文件，传声音走快的那条路" : "车外不能自己取文件，照旧从终端传");
    }

    /** 发一条短命令；连接断了就重连一次再发 */
    private String command(String cmd) throws IOException { return command(cmd, 3000); }

    private String command(String cmd, int ms) throws IOException {
        synchronized (linkLock) {
            try { return link().run(cmd, ms); }
            catch (IOException e) {
                Log.w(TAG, "命令失败，重连后重发: " + e.getMessage());
                dropLink();
                return link().run(cmd, ms);
            }
        }
    }

    /** 诊断用：发一条只读的命令，返回它输出的内容 */
    String ask(String cmd, int ms) throws IOException { return command(cmd, ms); }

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
            ExtStream.clearLeftover(q, false);
            sweep(q);
        }
        return q;
    }

    /** 历史缓存太多时整体清掉，用到了会自动重传。只动我们自己命名的文件 */
    private static void sweep(QnxClient q) throws IOException {
        String d = ChannelConfig.shareDir();
        String out = q.run("ls -l " + d + " | awk '/ ct_/{n++;s+=$5} END{print \"CT\" \"N_\" n+0 \"_\" int(s/1024) \"_\"}'", 4000);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("CTN_(\\d+)_(\\d+)_").matcher(out);
        if (m.find() && (Integer.parseInt(m.group(1)) > 90 || Long.parseLong(m.group(2)) > 40 << 10)) q.run("rm -f " + d + "ct_*.wav", 5000);
    }

    private void dropLink() {
        if (link != null) link.close();
        link = null;
    }

    /** 换了通道地址：旧连接和旧缓存记录全部作废 */
    void reset() {
        synchronized (linkLock) { dropLink(); swept = false; canSum = null; pull = 0; noHum = false; }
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
                if (pull == 0) tryPull(link());
                if (Outside.wakeMs > 0 && !noHum) humFile();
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
        long end = Fuse.now() + ms;
        while (!j.stop && Fuse.now() < end) {
            if (j.hold != null && !j.hold.ok()) { j.stop = true; break; }
            sleep(Math.min(20, Math.max(1, end - Fuse.now())));
        }
    }

    private static void sleep(long ms) {
        try { Thread.sleep(Math.max(1, ms)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
