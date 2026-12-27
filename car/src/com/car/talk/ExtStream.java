package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.concurrent.LinkedBlockingDeque;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * 车外连续播放：一个文件、一个 wave 进程，从头放到尾。
 *
 * 为什么能边放边唱：wave 是一小块一小块往前读文件的，还没读到的部分随时可以改。
 * 所以先把伴奏写进去保证它永远连续，麦克风的声音来了，再把「即将播到」的那几百毫秒
 * 换成伴奏+人声。人声万一来晚了，车外也只是少一截人声，音乐不会断。
 *
 * 文件先按整首的长度占好位置，内容只提前写 AHEAD_MS：
 *   · 起播快（不用等整首传完）；
 *   · App 万一被系统杀掉，车外最多再响十几秒就没声了，不会一直放到曲终。
 *
 * wave 自己会先读满声卡缓冲再出声，默认约 2.7 秒；用 -n 把它限制到约 0.5 秒，
 * 人声才赶得上。车机上的 wave 不认 -n 时自动退回默认值，并把提前量放大。
 */
final class ExtStream implements MusicOut {
    private static final String TAG = "ExtStream";
    static final int BLK = QnxClient.BLOCK;                 // 48ms
    static final int BLK_MS = BLK / MixTrack.BYTES_PER_MS;
    private static final int HEAD = 44;                     // WAV 头
    private static final int AHEAD_MS = 12000;
    private static final int FIRST_MS = 3000;
    private static final int FILL_BLOCKS = 40;              // 一次写 1.92 秒
    private static final int VOICE_BLOCKS = 20;             // 人声一次最多写 0.96 秒，长音效分几次写
    private static final int VOICE_WAIT_MS = 1800;          // 人声等到这么久，写进去也赶不上了
    private static final int FRAGS = 12;                    // -n 12：约 0.53 秒声卡缓冲
    static final int READ_AHEAD_SHORT = 700;                // 声卡缓冲 + 标准库预读 + 余量
    static final int READ_AHEAD_LONG = 2900;

    private static int fileSeq = 0;
    /** 这台车的 wave 认不认 -n：null 还不知道 */
    static volatile Boolean shortBuffer = null;

    private final MixTrack track;
    private final int startByte;
    private final int blocks;
    private final String file;

    private final LinkedBlockingDeque<QnxClient> links = new LinkedBlockingDeque<QnxClient>();
    private volatile boolean returned;                      // 连接已经还回去了
    private volatile QnxClient ctl;
    private volatile int pid = -1;
    private volatile long launchAt = 0;
    private volatile int readAheadMs = READ_AHEAD_SHORT;
    private volatile boolean stopped, dead, full;
    private Thread fillThread, voiceThread;

    private final Object mix = new Object();
    private int composed = 0;      // 填充线程已经取走去写的块
    private int filled = 0;        // 已经确认写到车外的块
    private int gen = 0;           // 音量一变就从当前位置重写，旧批次作废
    private volatile int writeEst = 420;
    private volatile int lateMs = 0, voiceWrites = 0;
    private final LinkedBlockingQueue<int[]> voiceQ = new LinkedBlockingQueue<int[]>();

    ExtStream(MixTrack track, int startByte) {
        this.track = track;
        this.startByte = Math.max(0, startByte) & ~1;
        int bytes = Math.max(2, track.bytes() - this.startByte);
        this.blocks = Math.max(1, (HEAD + bytes + BLK - 1) / BLK);
        synchronized (ExtStream.class) { fileSeq = (fileSeq + 1) % 4; this.file = remoteFile(fileSeq); }
    }

    private static String remoteFile(int i) { return ChannelConfig.shareDir() + "ctsong_" + i + ".wav"; }

    // ---------------------------------------------------------------- 坐标换算

    /** 第 k 块开头对应曲子里的哪个字节 */
    private int byteOfBlock(int k) { return startByte + k * BLK - HEAD; }
    private int blockOfByte(int b) { return Math.max(0, (b - startByte + HEAD) / BLK); }

    /** wave 在时刻 t 已经读到哪一块（保守估计，宁可多算） */
    private int readerBlock(long t) {
        if (launchAt == 0) return 0;
        long ms = t - launchAt + readAheadMs;
        return (int) Math.min(blocks, ms * MixTrack.BYTES_PER_MS / BLK + 1);
    }

    private int writableBlock() {
        return launchAt == 0 ? 0 : readerBlock(System.currentTimeMillis() + writeEst) + 1;
    }

    @Override public int heardByte() {
        if (launchAt == 0) return startByte;
        long ms = Math.max(0, System.currentTimeMillis() - launchAt);
        return (int) Math.min(track.bytes(), startByte + ms * MixTrack.BYTES_PER_MS);
    }

    @Override public int earliestByte() { return Math.max(startByte, byteOfBlock(writableBlock())); }

    int readAheadMs() { return readAheadMs; }
    int lateMs() { return lateMs; }

    // ---------------------------------------------------------------- 生命周期

    @Override public void open() throws IOException {
        LiveTalk.warmup();
        links.offer(LiveTalk.take(0));
        ctl = LiveTalk.take(2);
        try { links.offer(LiveTalk.take(1)); }
        catch (IOException e) { Log.w(TAG, "只开得出一条写入连接，伴奏和人声共用: " + e.getMessage()); }
        clearLeftover(ctl);

        int first = Math.min(blocks, FIRST_MS / BLK_MS);
        waitReady(first, 8000);
        ctl.run("rm -f " + file, 3000);
        writeSure(compose(0, first), -1, 9000);
        /* 写最后一块把文件撑到整首的长度：wave 打开时会核对头里写的长度 */
        if (blocks > first) writeSure(new byte[BLK], blocks - 1, 4000);
        synchronized (mix) { composed = first; filled = first; }

        fillThread = new Thread(new Runnable() {
            @Override public void run() { fillLoop(); }
        }, "ext-fill");
        fillThread.start();
        voiceThread = new Thread(new Runnable() {
            @Override public void run() { voiceLoop(); }
        }, "ext-voice");
        voiceThread.start();
    }

    @Override public void launch() throws IOException {
        String base = QnxClient.activeWaveArgs();
        if (shortBuffer == null || shortBuffer) {
            readAheadMs = READ_AHEAD_SHORT;
            if (start(base + " -n " + FRAGS)) { shortBuffer = Boolean.TRUE; return; }
            if (stopped) return;
        }
        readAheadMs = READ_AHEAD_LONG;
        if (start(base)) { shortBuffer = Boolean.FALSE; return; }
        dead = true;
        throw new IOException("车外喇叭正被占用，稍后再试");
    }

    private boolean start(String args) throws IOException {
        for (int i = 0; i < 3 && !stopped; i++) {
            int p = QnxClient.parsePid(ctl.run(QnxClient.buildLaunch(args, file), 3000));
            long at = System.currentTimeMillis();
            if (p <= 0) return false;
            pid = p;
            sleep(220);
            if (ctl.run(QnxClient.buildAlive(p), 2000).contains("CTUP_")) {
                launchAt = at;
                Log.w(TAG, "连续播放开始 pid=" + p + " 参数=" + args + " 总长=" + blocks * BLK_MS / 1000 + "s");
                return true;
            }
            pid = -1;
            if (i < 2) sleep(300);
        }
        return false;
    }

    /** 车外存储放不下整首歌 */
    boolean full() { return full; }

    @Override public boolean checkAlive() {
        QnxClient c = ctl;
        int p = pid;
        if (stopped || dead || c == null || p <= 0) return false;
        try {
            if (!c.run(QnxClient.buildAlive(p), 2000).contains("CTUP_")) dead = true;
        } catch (IOException e) {
            Log.w(TAG, "查询播放进程失败: " + e.getMessage());
            ctl = reopen(c);
        }
        return !dead;
    }

    @Override public void stop() {
        if (stopped) return;
        stopped = true;
        synchronized (mix) { mix.notifyAll(); }
        QnxClient c = ctl;
        int p = pid;
        boolean clean = true;
        try {
            if (c != null && p > 0) c.run(QnxClient.buildKill(p), 2000);
        } catch (IOException e) {
            Log.w(TAG, "停止时连接异常，换一条重试: " + e.getMessage());
            clean = false;
        }
        /* 先等写入线程退出再删文件，否则正在写的那一块会把文件又建回来 */
        join(fillThread, 2500);
        join(voiceThread, 2500);
        try {
            if (c != null && clean) {
                String left = p > 0 ? c.run(QnxClient.buildAlive(p), 2000) : "";
                /* kill 没生效就把文件清空：它读不到数据也会自己结束 */
                c.run((left.contains("CTUP_") ? ": > " + file + "; " : "") + "rm -f " + file, 2000);
            }
        } catch (IOException e) {
            clean = false;
        }
        if (!clean) {
            c.close();
            ctl = null;
            killOnFreshLink(p);
        }
        giveBack();
        Log.w(TAG, "连续播放结束 人声写入=" + voiceWrites + "次 来不及=" + lateMs + "ms");
    }

    private void killOnFreshLink(int p) {
        if (p <= 0) return;
        QnxClient q = new QnxClient();
        try {
            q.connect();
            q.drainInput();
            q.run(QnxClient.buildKill(p) + "; rm -f " + file, 2000);
        } catch (IOException e) {
            Log.w(TAG, "车外播放进程可能仍在运行 pid=" + p + ": " + e.getMessage());
        } finally {
            q.close();
        }
    }

    private void giveBack() {
        returned = true;
        int kind = 0;
        for (QnxClient q; (q = links.poll()) != null; ) LiveTalk.giveBack(q, kind++ % 2);
        LiveTalk.giveBack(ctl, 2);
        ctl = null;
    }

    /**
     * 上次异常退出时可能留下一个还在放的进程。只认「命令行里写着我们自己文件名」的
     * wave，其它进程一律不碰。
     */
    static void clearLeftover(QnxClient q) throws IOException {
        String out = q.run("pidin -p wave arg 2>/dev/null | grep ctsong_", 3000);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?m)^\\s*(\\d+)\\s+.*wave.*ctsong_\\d\\.wav").matcher(out);
        while (m.find()) {
            Log.w(TAG, "清理上次残留的播放进程 " + m.group(1));
            q.run(QnxClient.buildKill(Integer.parseInt(m.group(1))), 2000);
        }
    }

    // ---------------------------------------------------------------- 写入

    private byte[] compose(int from, int n) throws IOException {
        byte[] pcm = track.render(byteOfBlock(from), n * BLK);
        if (from == 0) {
            byte[] head = WavUtil.wavHeader(blocks * BLK - HEAD, LiveTalk.SAMPLE_RATE);
            System.arraycopy(head, 0, pcm, 0, HEAD);
        }
        return pcm;
    }

    private void waitReady(int needBlocks, long maxMs) throws IOException {
        long end = System.currentTimeMillis() + maxMs;
        while (track.ready() < Math.min(track.bytes(), byteOfBlock(needBlocks)) && !stopped) {
            if (System.currentTimeMillis() > end) throw new IOException("伴奏还没准备好");
            sleep(30);
        }
    }

    private void fillLoop() {
        int fails = 0;
        while (!stopped) {
            int from, n, myGen;
            byte[] data = null;
            synchronized (mix) {
                from = composed;
                myGen = gen;
                int base = launchAt == 0 ? 0 : readerBlock(System.currentTimeMillis());
                int target = Math.min(blocks, base + AHEAD_MS / BLK_MS);
                n = Math.min(FILL_BLOCKS, target - from);
                int ready = track.ready() >= track.bytes() ? blocks : blockOfByte(track.ready());
                n = Math.min(n, ready - from);
                if (n > 0) {
                    try { data = compose(from, n); }
                    catch (IOException e) { Log.w(TAG, "读取伴奏失败: " + e.getMessage()); }
                    composed = from + n;
                }
            }
            if (n <= 0) { sleep(60); continue; }
            if (data == null) data = new byte[n * BLK];
            /* 卡住多久算坏：后面存得越多越不急，刚开始放时只存了几秒，得早点换 */
            int slack = (from - readerBlock(System.currentTimeMillis())) * BLK_MS;
            try {
                write(data, from, Math.max(3000, Math.min(6000, slack / 2)));
            } catch (QnxClient.NotWritten e) {
                Log.w(TAG, "伴奏" + e.getMessage());
                full = dead = true;
                return;
            } catch (IOException e) {
                if (stopped) return;
                Log.w(TAG, "伴奏写入失败，重写这一段: " + e.getMessage());
                synchronized (mix) { if (gen == myGen) composed = from; }
                /* 连着写不进去，存货也放完了，让上面重开一次 */
                if (++fails >= 5) { dead = true; return; }
                sleep(100);
                continue;
            }
            fails = 0;
            synchronized (mix) {
                if (gen == myGen) filled = from + n;
                mix.notifyAll();
            }
            track.dropBefore(byteOfBlock(readerBlock(System.currentTimeMillis())) - 32000);
        }
    }

    @Override public void setGain(double gain) {
        track.setGain(gain);
        synchronized (mix) { rewriteFrom(Math.max(1, writableBlock())); }
    }

    @Override public void clearOverlay() {
        synchronized (mix) {
            int from = Math.max(1, writableBlock()), was = composed;
            voiceQ.clear();
            track.clearFrom(byteOfBlock(from));
            rewriteFrom(from);
            /* 人声线程手里可能还有一次没写完的旧内容，让它写完后把同一段再写一遍干净的 */
            for (int k = from; k < Math.min(was, from + 2 * VOICE_BLOCKS); k += VOICE_BLOCKS) {
                voiceQ.offer(new int[]{k, Math.min(was, k + VOICE_BLOCKS)});
            }
        }
    }

    /** 让填充线程从这一块起重写（持有 mix 锁时调用） */
    private void rewriteFrom(int from) {
        if (from >= composed) return;
        gen++;
        composed = from;
        filled = Math.min(filled, from);
    }

    @Override public int overlay(byte[] pcm, int atByte, boolean duck) {
        if (stopped || pcm == null || pcm.length < 2) return 0;
        int early = earliestByte();
        int late = Math.max(0, early - atByte);
        if (late >= pcm.length) { lateMs += pcm.length / MixTrack.BYTES_PER_MS; return pcm.length / MixTrack.BYTES_PER_MS; }
        /* 压低音乐时前后各多改一页，过渡才完整 */
        int margin = duck ? MixTrack.PAGE * 2 : 0;
        synchronized (mix) {
            track.add(pcm, atByte, duck);
            int first = blockOfByte(Math.max(startByte, atByte));
            int end = Math.min(blocks, blockOfByte(atByte + pcm.length + margin) + 1);
            /* 填充线程还没取走的块，它写的时候自然会带上这段人声 */
            int direct = Math.min(end, composed);
            for (int k = first; k < direct; k += VOICE_BLOCKS) {
                voiceQ.offer(new int[]{k, Math.min(direct, k + VOICE_BLOCKS)});
            }
        }
        if (late > 0) lateMs += late / MixTrack.BYTES_PER_MS;
        return late / MixTrack.BYTES_PER_MS;
    }

    private void voiceLoop() {
        while (!stopped) {
            int[] r;
            try { r = voiceQ.poll(200, TimeUnit.MILLISECONDS); }
            catch (InterruptedException e) { return; }
            if (r == null) continue;
            /* 积压时把连着的几段并成一次写，追得回来 */
            for (int[] x; (x = voiceQ.peek()) != null && x[0] <= r[1] && x[1] - r[0] <= 2 * VOICE_BLOCKS; ) {
                voiceQ.poll();
                r[1] = Math.max(r[1], x[1]);
            }
            /* 没写成就再来一次，还没播到的部分救得回来 */
            for (int tries = 0; tries < 2 && !voiceWrite(r); tries++) { }
        }
    }

    /** 把 r 这几块连同人声重写一遍。返回 false = 没写成，可以再试 */
    private boolean voiceWrite(int[] r) {
        byte[] data;
        int first;
        synchronized (mix) {
            while (!stopped && filled < Math.min(r[1], composed)) {
                try { mix.wait(50); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return true; }
            }
            first = Math.max(r[0], writableBlock());
            if (stopped || first >= r[1]) return true;
            try { data = compose(first, r[1] - first); }
            catch (IOException e) { return true; }
        }
        try {
            int ms = write(data, first, VOICE_WAIT_MS);
            voiceWrites++;
            writeEst = Math.max(150, Math.min(1500, (int) (writeEst * 0.7 + (ms * 1.3 + 60) * 0.3)));
            if (voiceWrites <= 3 || voiceWrites % 20 == 0) {
                Log.w(TAG, "人声写入#" + voiceWrites + " " + (r[1] - first) * BLK_MS + "ms 音频用时 " + ms
                        + "ms 离播到还有 " + (first - readerBlock(System.currentTimeMillis())) * BLK_MS + "ms");
            }
            return true;
        } catch (IOException e) {
            if (!stopped) Log.w(TAG, "人声写入失败: " + e.getMessage());
            return stopped;
        }
    }

    /**
     * 写入用两条连接，放在一起，谁要写谁取一条。某一条卡住了就扔掉、后台补一条新的，
     * 这期间伴奏和人声共用剩下那条：实车上重新登录要两秒多，唱着歌等不起。
     */
    private int write(byte[] data, int at, int waitMs) throws IOException {
        QnxClient q = null;
        try { q = links.poll(waitMs, TimeUnit.MILLISECONDS); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        if (q == null) throw new IOException("写入的连接都断了");
        int ms;
        try {
            ms = q.writeBlocks(data, file, at, waitMs);
        } catch (IOException e) {
            if (q.isOpen()) keep(q);            // 只是路上丢了字，连接还是好的
            else if (!stopped && !(e instanceof QnxClient.NotWritten)) renew(q);
            throw e;
        }
        keep(q);
        return ms;
    }

    /** 开头这几段非写成不可，不然整首都放不了 */
    private void writeSure(byte[] data, int at, int waitMs) throws IOException {
        for (int left = 2; ; left--) {
            try { write(data, at, waitMs); return; }
            catch (IOException e) {
                if (stopped || left == 0 || e instanceof QnxClient.NotWritten) throw e;
                Log.w(TAG, "开头没写成，再写一次: " + e.getMessage());
            }
        }
    }

    private void keep(QnxClient q) {
        links.offer(q);
        if (returned && links.remove(q)) q.close();      // 已经收摊了，没人会再来取
    }

    private void renew(final QnxClient bad) {
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                QnxClient q = bad;
                do { q = reopen(q); } while (!stopped && !q.isOpen());
                keep(q);
            }
        }, "ext-relink");
        t.setDaemon(true);
        t.start();
    }

    private static QnxClient reopen(QnxClient old) {
        if (old != null) old.close();
        QnxClient q = new QnxClient();
        try {
            q.connect();
            q.drainInput();
        } catch (IOException e) {
            Log.w(TAG, "重连失败: " + e.getMessage());
            sleep(500);
        }
        return q;
    }

    // ---------------------------------------------------------------- 自检

    /** 能不能边放边改：null 还不知道，FALSE = 自检没过，或者车外放不下整段，改用 PieceOut */
    static volatile Boolean rewriteOk = null;

    /**
     * 不出声地验证「文件正被读着的时候改后面的内容，读的一方能读到新内容」。
     * 让一个读者先读开头、停一秒、再往后读；这一秒里把后面改掉，最后核对它读到的校验和。
     * 与真正播放时 wave 的读法一致，所以通过了就可以放心用连续播放。
     */
    static boolean selfTest(QnxClient q) throws IOException {
        String f = ChannelConfig.shareDir() + "ctselftest";
        byte[] a = new byte[64 * BLK], b = new byte[8 * BLK];
        for (int i = 0; i < a.length; i++) a[i] = (byte) (i * 7 + (i >> 8));
        for (int i = 0; i < b.length; i++) b[i] = (byte) (i * 13 + 5);
        try {
            q.writeBlocks(a, f, -1, 6000);
            q.run("(dd bs=" + BLK + " count=1 of=/dev/null; sleep 1; dd bs=" + BLK
                    + " skip=40 count=8 | cksum) < " + f + " > " + f + ".out 2>/dev/null &", 2000);
            q.writeBlocks(b, f, 41, 3000);
            sleep(1500);
            String out = q.run("cat " + f + ".out", 2000);
            long want = QnxClient.posixCksum(b);
            boolean ok = java.util.regex.Pattern.compile("(^|\\s)" + want + "\\s+" + b.length + "(\\s|$)").matcher(out).find();
            Log.w(TAG, "边放边改自检 " + (ok ? "通过" : "不通过 期望=" + want + " 实际=" + out.trim()));
            return ok;
        } finally {
            q.run("rm -f " + f + " " + f + ".out", 2000);
        }
    }

    /**
     * 这台车的 wave 认不认 -n（限制声卡缓冲）。放一小段静音试一下，看它是正常放完还是
     * 抱怨参数。喇叭正被占用时判断不了，按「认」处理，真正播放时还会再验证一次。
     */
    static boolean probeShortBuffer(QnxClient q) throws IOException {
        if (shortBuffer != null) return shortBuffer;
        String f = ChannelConfig.shareDir() + "ctsilent.wav";
        q.writeBlocks(WavUtil.pcmToWav(new byte[2 * BLK], LiveTalk.SAMPLE_RATE), f, -1, 3000);
        String out = q.run("/bin/wave " + QnxClient.activeWaveArgs() + " -n " + FRAGS + " " + f
                + " 2>&1; echo CT\"\"RC_$?_; rm -f " + f, 5000);
        if (out.contains("CTRC_0_")) shortBuffer = Boolean.TRUE;
        else if (out.matches("(?is).*(usage|unknown option|illegal option|invalid option).*")) shortBuffer = Boolean.FALSE;
        Log.w(TAG, "短缓冲 -n：" + (shortBuffer == null ? "暂时判断不了" : shortBuffer ? "支持" : "不支持"));
        return shortBuffer == null || shortBuffer;
    }

    /** 车内要比车外早多少，人声才来得及叠上 */
    static int leadMs() { return shortBuffer == null || shortBuffer ? 2400 : 4600; }

    private static void join(Thread t, long ms) {
        if (t == null) return;
        try { t.join(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
