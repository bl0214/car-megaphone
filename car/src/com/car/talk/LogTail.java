package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 一直听着车外系统的日志，来一行回调一次。断了重连，车机睡醒了马上换一条新的。
 *
 * 日志工具要直接写到终端：中间接管道的话，它会攒够一大段才吐出来，锁车音就迟到了。
 * 所以关键词在这边筛，车外只按程序名少送一点。
 * 工具只认开始时已经在运行的程序，所以一条连接用十分钟就换，新的接上以后旧的才断。
 *
 * 车机刚开机时抢一步先听（{@link #ahead}），那时还没有人要，听到的先攒着，等 {@link #join} 来领。
 */
final class LogTail {
    private static final String TAG = "LogTail", CMD = "slog2info";
    static long LIFE_MS = 600000;
    /** 换新的时候，旧的再听这么久 */
    static long OVERLAP_MS = 15000;

    interface Sink {
        /** @param age 这一行是多久以前打的（毫秒）：0 刚打的，-1 是旧的、但认不出时间 */
        void line(String s, long age);
        /** 中间断过，这段时间打的没听到 */
        void lost();
    }

    private final String from;
    private final String[] past;
    private final int most;
    private final boolean must;
    /** 空 = 还没有人要，先攒着 */
    private volatile Sink sink;
    /** 攒着的：{哪一行, 什么时候打的（认不出是空）} */
    private final List<Object[]> kept = new ArrayList<Object[]>();
    /** 一行行交出去，不会有两条连接同时说话。拿着它的时候会去等 Sink 自己的锁，反过来不行 */
    private final Object turn = new Object();
    private volatile boolean on;
    private volatile long since;
    private volatile int lines, bad;
    /** 接连几次没连上 */
    private int fails;

    /**
     * @param from 只听这几个程序，逗号隔开；空 = 全听。加号后面的只听新打的，刚接上时不去旧日志里找它们
     * @param past 刚接上时先从已有的日志里找这几种（grep -E 的写法，前面加 (?i) 就不分大小写）；空 = 不找。写得太长时，后面几种不要。
     *             分成几份就一份份找，一直在打的那种才不会把很少打的挤掉
     * @param most 每一份最多补听多少行旧的
     * @param must false = 听了一轮一行都没有，就不占着车外的连接了
     */
    LogTail(String from, String past, int most, boolean must, Sink sink) { this(from, new String[]{past}, most, must, sink); }
    LogTail(String from, String[] past, int most, boolean must, Sink sink) {
        this.from = from;
        this.past = past;
        this.most = most;
        this.must = must;
        this.sink = sink;
    }

    void start() {
        on = true;
        next(true);
    }

    void stop() { on = false; }

    private static LogTail early;
    /** 没人要的，攒这么久就算了 */
    private static final long EARLY_MS = 90000;

    /** 抢一步先听着 */
    static synchronized void ahead(String from, String[] past, int most) {
        if (early != null) return;
        early = new LogTail(from, past, most, true, null);
        early.start();
    }

    /** 开始听。有人抢先听着、听的正好是这些，就接过来，攒着的一起交给它 */
    static synchronized LogTail join(String from, String[] past, int most, boolean must, final Sink sink) {
        final LogTail t = early;
        early = null;
        if (t != null && t.live() && t.from.equals(from) && Arrays.equals(t.past, past)) {
            /* 来领的人多半拿着自己的锁，不能在这里就交 */
            new Thread(new Runnable() { @Override public void run() { t.hand(sink); } }, "car-log-join").start();
            return t;
        }
        if (t != null) t.stop();
        LogTail n = new LogTail(from, past, most, must, sink);
        n.start();
        return n;
    }

    private void hand(Sink s) {
        synchronized (turn) {
            sink = s;
            for (Object[] k : kept) give((String) k[0], k[1] == null ? -1 : Math.max(0, ms() - (Long) k[1]));
            kept.clear();
        }
    }

    /** 软件要退出了：全都不听了，好好断开 */
    static void shut() { shut = true; }
    /** 还有几条没断开 */
    static int left() { return LEFT.get(); }
    private static final AtomicInteger LEFT = new AtomicInteger();
    static volatile boolean shut;
    private boolean live() { return on && !shut; }

    /** 一直没断地听了多久，0 = 现在没接上 */
    long steadyMs() { return since == 0 ? 0 : ms() - since; }

    private void next(final boolean gap) {
        new Thread(new Runnable() {
            @Override public void run() {
                LEFT.incrementAndGet();
                try { listen(gap); } finally { LEFT.decrementAndGet(); }
            }
        }, "car-log").start();
    }

    private void listen(boolean gap) {
        final long[] handed = {0};
        /* 还没适配的车，连上过车外系统才开始听，不在这里一遍遍地试 */
        for (long t = ms(); live() && !ChannelConfig.ready(); ) {
            if (sink == null && ms() - t > EARLY_MS) on = false;
            try { Thread.sleep(300); } catch (InterruptedException e) { return; }
        }
        while (live() && handed[0] == 0) {
            final long t0 = ms(), drift = System.currentTimeMillis() - t0;
            QnxClient q = new QnxClient();
            try {
                q.connect();
                if (gap && live() && !from.startsWith("+")) older(q);
                if (since == 0) since = ms();
                fails = 0;
                q.tail(command() + " -W 2>/dev/null", new QnxClient.LineSink() {
                    @Override public void line(String s) {
                        if (!s.contains(CMD)) tell(s, 0);
                    }
                }, new QnxClient.Keep() {
                    @Override public boolean on() {
                        long now = ms();
                        /* 走时的钟停过、日历的钟没停，就是睡过一觉：这条连接多半只剩个空壳 */
                        boolean slept = System.currentTimeMillis() - now - drift > 3000;
                        if (sink == null && now - t0 > EARLY_MS) on = false;
                        if (live() && handed[0] == 0 && (slept || now - t0 > LIFE_MS)) {
                            if (!must && lines == 0 && !slept) {
                                Log.i(TAG, "这台车的日志里没有认得的程序，不听了");
                                on = false;
                                return false;
                            }
                            handed[0] = now;
                            next(slept);
                        }
                        return live() && (handed[0] == 0 || now - handed[0] < OVERLAP_MS);
                    }
                });
            } catch (IOException e) {
                Log.w(TAG, "车外日志听不到: " + e.getMessage());
                /* 刚开机时车外那边可能还没准备好，头几次隔一秒就再试；登录数满了的，急也没用 */
                fails = e instanceof QnxClient.Full ? 99 : fails + 1;
            } finally {
                q.close();
            }
            if (!live() || handed[0] != 0) return;
            since = 0;
            gap = true;
            synchronized (turn) {
                if (sink != null) sink.lost(); else kept.clear();        // 接上以后会重新翻一遍
            }
            for (int i = fails <= 8 ? 45 : 0; i < 50 && live(); i++) {
                try { Thread.sleep(200); } catch (InterruptedException e) { return; }
            }
        }
    }

    private String command() { return CMD + (from.length() > 0 ? " -b " + (from.startsWith("+") ? from.substring(1) : from.replace('+', ',')) : ""); }
    /** 加号前面的：要紧的那几个程序 */
    static String main(String from) { return from.indexOf('+') > 0 ? from.substring(0, from.indexOf('+')) : from.startsWith("+") ? from.substring(1) : from; }

    /** 去已有的日志里找这几种的命令 */
    static String find(String from, String past, int most) {
        String what = past.replace("(?i)", ""), head = CMD + (from.length() > 0 ? " -b " + from : "") + " 2>/dev/null | grep -" + (what.equals(past) ? "E" : "iE") + " '", end = "' | tail -n " + most;
        while (head.length() + what.length() + end.length() > QnxClient.LINE_MAX - 40 && what.indexOf('|') > 0) what = what.substring(0, what.lastIndexOf('|'));
        return head + what + end;
    }

    /** 两种一遍找完：各留最后 N 行 */
    static final String BOTH = "CTW='$0~a{x[i++%N]=$0;next};$0~b{y[j++%N]=$0};END{for(k=i>N?i-N:0;k<i;k++)print x[k%N];for(k=j>N?j-N:0;k<j;k++)print y[k%N]}'";

    /**
     * 要找的正好两种时，依次发这几条命令，最后一条才有输出；不是两种返回空的，一种种找。
     * 每找一次都要把整本日志翻一遍，刚开机时一遍要一秒多，锁车、解锁就晚了一秒多才知道。
     */
    static List<String> both(String from, String[] past, int most) {
        List<String> l = new ArrayList<String>();
        if (past.length != 2 || past[0].length() == 0 || past[1].length() == 0 || (past[0] + past[1]).contains("(?i)")) return l;
        l.add(BOTH);
        l.add("CTF='" + (from.length() > 0 ? "-b " + from : "") + "'");
        l.add("CTX='" + past[0] + "'");
        l.add("CTY='" + past[1] + "'");
        l.add(CMD + " $CTF 2>/dev/null|awk -v N=" + most + " -v a=\"$CTX\" -v b=\"$CTY\" \"$CTW\"");
        return l;
    }

    private String[] found(QnxClient q) throws IOException {
        String from = main(this.from);
        List<String> cmds = both(from, past, most);
        String out = "";
        for (String c : cmds) out = q.run(c, 9000);
        if (!cmds.isEmpty() && !out.matches("(?s).*awk[^\n]*(not found|cannot|rror).*")) return new String[]{out};
        List<String> l = new ArrayList<String>();
        for (String p : past) if (p.length() > 0) l.add(q.run(find(from, p, most), 9000));
        return l.toArray(new String[0]);
    }

    /** 刚接上：锁车、解锁可能就是几秒前的事，从已有的日志里补回来。几份合起来，照打的先后一行行听 */
    private void older(QnxClient q) throws IOException {
        List<String> all = new ArrayList<String>();
        final Map<String, Long> age = new HashMap<String, Long>();
        for (String out : found(q)) {
            Calendar c = Calendar.getInstance();
            long day = ((c.get(Calendar.HOUR_OF_DAY) * 60L + c.get(Calendar.MINUTE)) * 60 + c.get(Calendar.SECOND)) * 1000 + c.get(Calendar.MILLISECOND);
            for (String s : out.split("[\r\n]+")) {
                s = s.trim();
                if (s.length() == 0 || s.contains(CMD) || s.contains("CT\"\"")) continue;
                long a = CarLog.age(s, day);
                if (!age.containsKey(s)) all.add(s);
                age.put(s, a < 0 ? -1 : a);
            }
        }
        /* 认不出时间的，就照拿到的顺序 */
        if (!age.containsValue(-1L)) Collections.sort(all, new Comparator<String>() {
            @Override public int compare(String a, String b) { return Long.compare(age.get(b), age.get(a)); }
        });
        for (String s : all) tell(s, age.get(s));
    }

    /** 有一行没看懂也接着听，别让整个软件跟着停 */
    private void tell(String s, long age) {
        lines++;
        synchronized (turn) {
            if (sink != null) give(s, age);
            else if (kept.size() < 5000) kept.add(new Object[]{s, age < 0 ? null : (Object) (ms() - age)});
        }
    }
    private void give(String s, long age) {
        try { sink.line(s, age); }
        catch (RuntimeException e) { if (bad++ < 5) Log.w(TAG, "这一行没看懂 " + e + "：" + s); }
    }

    /** 车机睡着时不走的钟 */
    private static long ms() { return System.nanoTime() / 1000000; }
}
