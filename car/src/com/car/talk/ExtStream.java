package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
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
 *
 * 低延迟（{@link #flow}）：缓冲再限制得小一些，先试出 wave 提前多久读文件；有人说话、唱歌的时候，
 * 一条写入命令一直开着，每 48 毫秒赶在被读到之前改掉一块，声音晚不到半秒，中间也没有接缝。
 * 没有歌也能用：放一段空的（{@link #blank}），说的话现写进去。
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
    private static final int FLOW_FRAGS = 4;                // -n 4：约 0.15 秒
    static final int READ_AHEAD_SHORT = 700;                // 声卡缓冲 + 标准库预读 + 余量
    static final int READ_AHEAD_LONG = 2900;

    private static int fileSeq = 0, blankSeq = 0;
    /** 这台车的 wave 认不认 -n：null 还不知道 */
    static volatile Boolean shortBuffer = null;

    private final MixTrack track;
    private final int startByte;
    private final int blocks;
    private volatile String file = "";

    private final LinkedBlockingDeque<QnxClient> links = new LinkedBlockingDeque<QnxClient>();
    private volatile boolean returned;                      // 连接已经还回去了
    private volatile QnxClient ctl;
    private volatile int pid = -1;
    private volatile long launchAt = 0;
    private volatile int readAheadMs = READ_AHEAD_SHORT;
    private volatile boolean stopped, dead, full;
    private Thread fillThread, voiceThread, liveThread;

    /** 现场的声音：每 48 毫秒来要一块 */
    interface Voice {
        /** 有没有人开着话筒 */
        boolean on();
        /** 接下来 48 毫秒，8 kHz；没有就是空。@param heard 这一块什么时候从车外出来，毫秒 */
        byte[] next(long heard);
        /** 说话的时候把歌压低，唱歌不压 */
        boolean duck();
    }
    private volatile Voice voice;
    /** 没有歌，只放说的话 */
    private final boolean blank;
    /** 现写的那条命令写到第几块了，-1 = 没在写 */
    private volatile int livePos = -1;
    private volatile boolean liveBad;
    /** 比 wave 读到之前再早这么多毫秒送出去，看车外写得多快自己调；下一段接着用 */
    private static final int GUARD = 40;
    private static volatile int lastGuard = 70;
    private volatile int guard = Math.max(GUARD, Math.min(200, lastGuard));
    /** 空的一段：开始放之前就开好的那条写入命令，从哪一块接上 */
    private QnxClient open;
    private int openAt;
    private int liveWrites, liveLate;
    private double wrote = 45, press = 1, was = -1;

    private final Object mix = new Object();
    private int composed = 0;      // 填充线程已经取走去写的块
    private int filled = 0;        // 已经确认写到车外的块
    private int gen = 0;           // 音量一变就从当前位置重写，旧批次作废
    private volatile int writeEst = 420;
    private volatile int lateMs = 0, voiceWrites = 0;
    private final LinkedBlockingQueue<int[]> voiceQ = new LinkedBlockingQueue<int[]>();

    ExtStream(MixTrack track, int startByte) { this(track, startByte, false); }

    /** 空的一段，最多放 ms 毫秒，声音全靠 {@link #live} 现写 */
    static ExtStream blank(int ms) { return new ExtStream(new MixTrack(new MixTrack.Hum(ms), 1), 0, true); }

    private ExtStream(MixTrack track, int startByte, boolean blank) {
        this.blank = blank;
        this.track = track;
        this.startByte = Math.max(0, startByte) & ~1;
        this.blocks = blocksOf(track.bytes() - this.startByte);
        if (!blank) synchronized (SPARE) { file = remoteFile(fileSeq = (fileSeq + 1) % SONGS); }          // 空的等到要写了再挑，见 pick
    }
    private static int blocksOf(int bytes) { return Math.max(1, (HEAD + Math.max(2, bytes) + BLK - 1) / BLK); }

    private static String remoteFile(int i) { return ChannelConfig.shareDir() + "ctsong_" + i + ".wav"; }

    // ---------------------------------------------------------------- 坐标换算

    /** 第 k 块开头对应曲子里的哪个字节 */
    private int byteOfBlock(int k) { return startByte + k * BLK - HEAD; }
    private int blockOfByte(int b) { return Math.max(0, (b - startByte + HEAD) / BLK); }

    /** wave 在时刻 t 已经读到哪一块（保守估计，宁可多算） */
    private int readerBlock(long t) {
        if (launchAt == 0) return 0;
        long ms = t - launchAt + ahead(t);
        return (int) Math.min(blocks, ms * MixTrack.BYTES_PER_MS / BLK + 1);
    }

    /** wave 比喇叭早读多少毫秒。两边的钟快慢不会一样，放得越久多留一点 */
    private int ahead(long t) { return readAheadMs + (int) Math.max(0, (t - launchAt) / 10000); }

    private int writableBlock() {
        int live = livePos;
        if (live >= 0) return live + 1;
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
    long launchAt() { return launchAt; }
    /** 还能放多久，毫秒 */
    int leftMs() { return launchAt == 0 ? Integer.MAX_VALUE : (int) (blocks * (long) BLK_MS - (System.currentTimeMillis() - launchAt)); }

    // ---------------------------------------------------------------- 生命周期

    @Override public void open() throws IOException {
        LiveTalk.warmup();
        links.offer(LiveTalk.take(0));
        ctl = LiveTalk.take(2);
        if (blank) { openBlank(); return; }
        try { links.offer(LiveTalk.take(1)); }
        catch (IOException e) { Log.w(TAG, "只开得出一条写入连接，伴奏和人声共用: " + e.getMessage()); }
        clearLeftover(ctl, true);
        synchronized (SPARE) { USED.add(file); }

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
        liveThread();
    }

    private void openBlank() throws IOException {
        QnxClient w = links.peek();
        int lead = lead();
        boolean ready;
        synchronized (SPARE) {
            ready = key(blocks).equals(spareKey);
            file = ready ? spare : pick();
            if (ready) USED.add(file);
            spareKey = null;
        }
        if (!ready) {
            for (int left = 1; ; left--) {
                try { writeBlank(w); break; }
                catch (IOException e) { if (left == 0 || !w.isOpen()) throw e; }
            }
        }
        synchronized (mix) { composed = filled = blocks; }
        /* 写入的先开好，一开始放就接得上 */
        openAt = (lead + guard + 40) / BLK_MS + 1;
        w.flowOpen(file, openAt, 1500);
        open = links.poll();
        liveThread();
    }

    /** 空的一段提前备好一份，按下去马上能放。记着是哪个文件、什么样的 */
    private static final Object SPARE = new Object();
    private static String spare, spareKey;
    private static boolean preparing;
    /** 歌轮着用前四个文件名，空的一段用后六个 */
    private static final int SONGS = 4, BLANKS = 6;
    /** 正放着的、正在写的，名字先占着 */
    private static final HashSet<String> USED = new HashSet<String>();
    /** 挑一个没人用的文件名，占上。持着 SPARE 叫 */
    private static String pick() {
        String f = "";
        for (int i = 0; i < BLANKS && (i == 0 || USED.contains(f) || f.equals(spare)); i++) f = remoteFile(SONGS + (blankSeq = (blankSeq + 1) % BLANKS));
        USED.add(f);
        return f;
    }
    /** 车外正放着我们的一段歌，或者一段空的 */
    static boolean using() { synchronized (SPARE) { return !USED.isEmpty(); } }

    private static String key(int blocks) { return ChannelConfig.host() + ChannelConfig.shareDir() + blocks + " " + blankFirst() + (Outside.wakeMs > 0) + Outside.hiss; }
    /** 现写的接上之前，先有这么多块 */
    private static int blankFirst() { Integer f = flow; return ((f == null ? 0 : f) + 200 + 300) / BLK_MS; }
    /** 放到一半换了车外通道，低延迟的结果就清空了 */
    private static int lead() throws IOException {
        Integer f = flow;
        if (f == null || f <= 0) throw new IOException("车外通道换了");
        return f;
    }
    private void writeBlank(QnxClient w) throws IOException {
        w.writeBlocks(compose(0, Math.min(blocks, blankFirst())), file, -1, 4000);
        w.writeBlocks(new byte[BLK], file, blocks - 1, 4000);
    }

    /** 趁空着备一段空的。@param w 写入的连接 */
    static void prepare(QnxClient w, int ms) {
        ExtStream x = blank(ms);
        String k = key(x.blocks);
        synchronized (SPARE) {
            if (preparing || k.equals(spareKey)) return;
            preparing = true;
            x.file = pick();
        }
        boolean ok = false;
        try { x.writeBlank(w); ok = true; }
        catch (IOException e) { Log.w(TAG, "没备成: " + e.getMessage()); }
        synchronized (SPARE) {
            preparing = false;
            USED.remove(x.file);
            if (ok) { spare = x.file; spareKey = k; }
        }
    }

    /** 已经备好一份了 */
    static boolean prepared(int ms) {
        String k = key(blocksOf(ms * MixTrack.BYTES_PER_MS));
        synchronized (SPARE) { return k.equals(spareKey); }
    }

    private void liveThread() {
        if (!quick()) return;
        liveThread = new Thread(new Runnable() {
            @Override public void run() { liveLoop(); }
        }, "ext-live");
        liveThread.setPriority(Thread.MAX_PRIORITY);
        liveThread.start();
    }

    @Override public void launch() throws IOException {
        String base = ChannelConfig.waveArgs();
        Integer lead = blank ? Integer.valueOf(lead()) : flow;
        if (lead != null && lead > 0) {
            readAheadMs = lead;
            if (start(base + " -n " + FLOW_FRAGS)) { shortBuffer = Boolean.TRUE; return; }
            if (stopped) return;
            liveBad = true;
            if (blank) { dead = true; throw new IOException("车外喇叭被占用，请稍后再试"); }
        }
        if (shortBuffer == null || shortBuffer) {
            readAheadMs = READ_AHEAD_SHORT;
            if (start(base + " -n " + FRAGS)) { shortBuffer = Boolean.TRUE; return; }
            if (stopped) return;
        }
        readAheadMs = READ_AHEAD_LONG;
        if (start(base)) { shortBuffer = Boolean.FALSE; return; }
        dead = true;
        throw new IOException("车外喇叭被占用，请稍后再试");
    }

    private boolean start(String args) throws IOException {
        for (int i = 0; i < 3 && !stopped; i++) {
            int p = QnxClient.parsePid(ctl.run(QnxClient.buildLaunch(args, file), 3000));
            long at = System.currentTimeMillis();
            if (p <= 0) return false;
            pid = p;
            if (blank) launchAt = at;                       // 现写的要马上接上，不等确认
            sleep(220);
            if (ctl.run(QnxClient.buildAlive(p), 2000).contains("CTUP_")) {
                launchAt = at;
                Log.w(TAG, "连续播放开始 pid=" + p + " 参数=" + args + " 总长=" + blocks * BLK_MS / 1000 + "s");
                return true;
            }
            pid = -1;
            launchAt = 0;
            if (blank) return false;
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
        join(liveThread, 2500);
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
        synchronized (SPARE) { USED.remove(file); }
        if (blank && clean && !dead && quick()) {
            /* 喇叭已经停了，不耽误调用的：备好下一段再还 */
            LiveTalk.giveBack(ctl, 2);
            ctl = null;
            Thread t = new Thread(new Runnable() {
                @Override public void run() { QnxClient w = links.peek(); if (w != null) Flow.prepare(w); giveBack(); }
            }, "ext-spare");
            t.setDaemon(true);
            t.start();
        } else giveBack();
        lastGuard = guard;
        Log.w(TAG, "连续播放结束 人声写入=" + voiceWrites + "次 来不及=" + lateMs + "ms" + (liveWrites == 0 ? "" : " 现写=" + liveWrites + "块 晚了=" + liveLate + "块 提前=" + readAheadMs + "+" + guard + "ms"));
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
     * 上次异常退出时可能留下一个还在放的进程：空的一段听不见，却占着喇叭一百秒。只认「命令行里写着
     * 我们自己文件名」的 wave，其它进程一律不碰。
     * @param all 现在正放着的也停掉：要放歌了，喇叭得马上空出来
     */
    static void clearLeftover(QnxClient q, boolean all) throws IOException {
        String out = q.run("pidin -p wave arg 2>/dev/null | grep ctsong_", 3000);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?m)^\\s*(\\d+)\\s+.*wave.*(ctsong_\\d\\.wav)").matcher(out);
        while (m.find()) {
            if (!all) synchronized (SPARE) { if (USED.contains(ChannelConfig.shareDir() + m.group(2))) continue; }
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
        synchronized (mix) { rewriteFrom(Math.max(1, writableBlock() + (livePos >= 0 ? 20 : 0))); }     // 现写着的，近处的它会带上
    }

    @Override public void redo(int atByte) { synchronized (mix) { rewriteFrom(Math.max(1, blockOfByte(atByte))); } }

    @Override public void clearOverlay() {
        synchronized (mix) {
            int from = Math.max(1, writableBlock()), was = composed;
            voiceQ.clear();
            track.clearFrom(byteOfBlock(from));
            if (livePos >= 0) { rewriteFrom(from + 20); return; }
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
            if (livePos >= 0) { lateMs += late / MixTrack.BYTES_PER_MS; return late / MixTrack.BYTES_PER_MS; }       // 现写的那条会带上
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

    // ---------------------------------------------------------------- 低延迟：现写

    /** 从现在起，v 有声音就写进去 */
    void live(Voice v) { voice = v; }

    /** 低延迟用得了 */
    boolean quick() { return Flow.ok() && !liveBad; }
    /** 从交出去到车外响，大约多少毫秒 */
    int lateness() { return readAheadMs + guard + BLK_MS / 2; }

    private boolean wanted() { Voice v = voice; return v != null && v.on(); }
    /** 第 k 块最晚什么时候要写好 */
    private long needAt(int k) { long t = launchAt + (long) k * BLK_MS; return t - ahead(t); }

    private void liveLoop() {
        int fails = 0;
        while (!stopped && !liveBad) {
            if (launchAt == 0 || !blank && !wanted()) { sleep(launchAt == 0 ? 2 : 5); continue; }
            QnxClient q = null;
            long t0 = System.currentTimeMillis();
            try {
                int first;
                if (open != null) { q = open; first = openAt; open = null; }
                else {
                    q = links.poll(1000, TimeUnit.MILLISECONDS);
                    if (q == null) continue;
                    first = Math.max(1, (int) ((System.currentTimeMillis() + 100 + guard + readAheadMs - launchAt) / BLK_MS) + 1);
                    if (first >= blocks) { keep(q); return; }
                    q.flowOpen(file, first, 1500);
                }
                livePos = first;
                flowing(q, first);
                q.flowEnd(1500);
                keep(q);
            } catch (IOException e) {
                if (q != null) renew(q);
                if (stopped) return;
                Log.w(TAG, "现写断了: " + e.getMessage());
                if (System.currentTimeMillis() - t0 > 20000) fails = 0;
                if (++fails >= 3) { liveBad = true; if (blank) dead = true; }
            } catch (InterruptedException e) {
                return;
            } finally {
                /* 后面那些提前写好的，不一定带着刚叠上去的音效，重写一遍 */
                synchronized (mix) { int at = livePos; livePos = -1; was = -1; if (at >= 0 && !blank) rewriteFrom(Math.max(1, Math.max(at, writableBlock()))); }
            }
        }
        /* 开好了却没放起来 */
        QnxClient q = open;
        open = null;
        if (q != null) try { q.flowEnd(1500); keep(q); } catch (IOException e) { q.close(); }
    }

    private void flowing(QnxClient q, int first) throws IOException {
        int seen = 0, idle = 0;
        for (int k = first; !stopped && k < blocks; k++) {
            int n = q.flowRead(needAt(k) - guard);
            if (n > seen) {                                 // 送出去多久才写好
                seen = n;
                double took = q.flowAt() - (needAt(first + n - 1) - guard);
                wrote = Math.max(took, wrote * 0.99);
                if (took > guard) liveLate++;
                guard = Math.max((int) Math.min(400, Math.max(GUARD, wrote + 25)), guard - 1);
            }
            if (k - first - seen > 900 / BLK_MS) throw new IOException("车外不收了");
            long now = System.currentTimeMillis();
            /* 赶不上的那几块不取声音，不然开头几个字就丢了 */
            q.flowPut(now > launchAt + (long) k * BLK_MS ? null : liveBlock(k, now <= needAt(k)), k - first + 1);
            liveWrites++;
            livePos = k + 1;
            if (blank || wanted()) idle = 0;
            else if (++idle > 2000 / BLK_MS) return;
        }
    }

    private byte[] liveBlock(int k, boolean inTime) throws IOException {
        Voice v = voice;
        byte[] b = inTime && v != null && v.on() ? v.next(launchAt + (long) k * BLK_MS) : null;
        double to = b != null && v.duck() ? MixTrack.DUCK : 1;
        press = to < press ? to : Math.min(to, press + 0.08);              // 一块之内压下去，半秒放开
        double g = track.gain() * press;
        byte[] out = track.render(byteOfBlock(k), BLK, b, was < 0 ? g : was, g);
        was = g;
        if (blank) Outside.sounds(launchAt + (long) k * BLK_MS);
        else track.dropBefore(byteOfBlock(readerBlock(System.currentTimeMillis())) - 32000);
        return out;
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
        String out = q.run("/bin/wave " + ChannelConfig.waveArgs() + " -n " + FRAGS + " " + f
                + " 2>&1; echo CT\"\"RC_$?_; rm -f " + f, 5000);
        if (out.contains("CTRC_0_")) shortBuffer = Boolean.TRUE;
        else if (out.matches("(?is).*(usage|unknown option|illegal option|invalid option).*")) shortBuffer = Boolean.FALSE;
        Log.w(TAG, "短缓冲 -n：" + (shortBuffer == null ? "暂时判断不了" : shortBuffer ? "支持" : "不支持"));
        return shortBuffer == null || shortBuffer;
    }

    /** 低延迟行不行：null 还没试过，-1 不行，不然就是 wave 比喇叭早读多少毫秒 */
    static volatile Integer flow = null;
    /** 有人等着用喇叭，别试了 */
    static volatile boolean hurry;

    /**
     * 试一试低延迟。放几小段静音，车外听不见，一共六七秒：
     *   一、放到一半把后面截掉。它已经读走的还会放完，放多久就是它读得有多早。
     *       它可能一次读好几块，早多少一直在变，所以在不同的时候截五次，取最早的；
     *   二、照真的来一遍：开始放以后把后面截掉，再一块一块赶在它读到之前接上，接得上才能一直放到底。
     * @param c 管播放的连接 @param w 写入的连接
     */
    static int tryFlow(QnxClient c, QnxClient w) throws IOException {
        String f = ChannelConfig.shareDir() + "ctflow.wav", launch = QnxClient.buildLaunch(ChannelConfig.waveArgs() + " -n " + FLOW_FRAGS, f);
        int pid = -1, most = 0, least = 9999;
        try {
            for (int i = 0; i < 5; i++) {
                silent(c, f, 40);
                pid = QnxClient.parsePid(c.run(launch, 3000));
                long at = System.currentTimeMillis();
                if (pid <= 0) return -1;
                sleep(250 + i * 103);
                c.run(cut(f, 1), 2000);
                long t = System.currentTimeMillis();
                c.run("wait " + pid + " 2>/dev/null", 4000);
                pid = -1;
                int early = (int) (System.currentTimeMillis() - t) + 10;
                if (t - at > 1200 || early < 40 || early > 900) { Log.w(TAG, "低延迟用不了：截掉后面以后过了 " + early + "ms 才停"); return -1; }
                most = Math.max(most, early);
                least = Math.min(least, early);
                if (hurry) throw new IOException("有人要用喇叭");
            }
            int lead = most + (most - least) / 4 + 10;
            for (int tries = 0; tries < 3 && lead < 900; tries++, lead += 100) {
                int first = (lead + 700) / BLK_MS + 1, all = first + 25, seen = 0;
                silent(c, f, all);
                pid = QnxClient.parsePid(c.run(launch, 3000));
                long at = System.currentTimeMillis() - lead - 45;
                if (pid <= 0) return -1;
                sleep(300);                                     // 等它打开文件、核对过长度再截
                c.run(cut(f, first), 2000);
                w.flowOpen(f, first, 2000);
                byte[] b = new byte[BLK];
                long slow = 0;
                for (int k = first; k < all && !hurry; k++) {
                    int n = w.flowRead(at + (long) k * BLK_MS);
                    if (n > seen) slow = Math.max(slow, w.flowAt() - at - (long) (first + (seen = n) - 1) * BLK_MS);
                    w.flowPut(b, k - first + 1);
                }
                w.flowEnd(2000);
                if (hurry) throw new IOException("有人要用喇叭");
                c.run("wait " + pid + " 2>/dev/null", 4000);
                pid = -1;
                long early = at + lead + 45 + (long) all * BLK_MS - System.currentTimeMillis();
                Log.w(TAG, "低延迟自检：wave 提前 " + least + "~" + most + "ms 读，写一块最慢 " + slow + "ms，" + (early < 40 ? "接得上" : "早停了 " + early + "ms"));
                if (early < 40) return lead;
                if (hurry) throw new IOException("有人要用喇叭");
            }
            return -1;
        } finally {
            c.run((pid > 0 ? QnxClient.buildKill(pid) + "; " : "") + "rm -f " + f, 2000);
        }
    }
    /** 从第 k 块起截掉 */
    private static String cut(String f, int k) { return "dd if=/dev/null of=" + f + " bs=" + BLK + " seek=" + k + " 2>/dev/null"; }
    private static void silent(QnxClient c, String f, int n) throws IOException {
        c.writeBlocks(Arrays.copyOf(WavUtil.wavHeader(n * BLK - HEAD, LiveTalk.SAMPLE_RATE), BLK), f, -1, 3000);
        c.writeBlocks(new byte[BLK], f, n - 1, 3000);
    }

    private static void join(Thread t, long ms) {
        if (t == null) return;
        try { t.join(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
