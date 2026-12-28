package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.ArrayList;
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
    private final Sink sink;
    private volatile boolean on;
    private volatile long since;
    private volatile int lines, bad;

    /**
     * @param from 只听这几个程序，逗号隔开；空 = 全听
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
        while (live() && handed[0] == 0) {
            final long t0 = ms(), drift = System.currentTimeMillis() - t0;
            QnxClient q = new QnxClient();
            try {
                q.connect();
                if (gap && live()) older(q);
                if (since == 0) since = ms();
                q.tail(command() + " -W 2>/dev/null", new QnxClient.LineSink() {
                    @Override public void line(String s) {
                        if (!s.contains(CMD)) tell(s, 0);
                    }
                }, new QnxClient.Keep() {
                    @Override public boolean on() {
                        long now = ms();
                        /* 走时的钟停过、日历的钟没停，就是睡过一觉：这条连接多半只剩个空壳 */
                        boolean slept = System.currentTimeMillis() - now - drift > 3000;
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
            } finally {
                q.close();
            }
            if (!live() || handed[0] != 0) return;
            since = 0;
            gap = true;
            sink.lost();
            for (int i = 0; i < 50 && live(); i++) {
                try { Thread.sleep(200); } catch (InterruptedException e) { return; }
            }
        }
    }

    private String command() { return CMD + (from.length() > 0 ? " -b " + from : ""); }

    /** 去已有的日志里找这几种的命令 */
    static String find(String from, String past, int most) {
        String what = past.replace("(?i)", ""), head = CMD + (from.length() > 0 ? " -b " + from : "") + " 2>/dev/null | grep -" + (what.equals(past) ? "E" : "iE") + " '", end = "' | tail -n " + most;
        while (head.length() + what.length() + end.length() > QnxClient.LINE_MAX - 40 && what.indexOf('|') > 0) what = what.substring(0, what.lastIndexOf('|'));
        return head + what + end;
    }

    /** 刚接上：锁车、解锁可能就是几秒前的事，从已有的日志里补回来。几份合起来，照打的先后一行行听 */
    private void older(QnxClient q) throws IOException {
        List<String> all = new ArrayList<String>();
        final Map<String, Long> age = new HashMap<String, Long>();
        for (String p : past) {
            if (p.length() == 0) continue;
            String out = q.run(find(from, p, most), 9000);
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
        try { sink.line(s, age); }
        catch (RuntimeException e) { if (bad++ < 5) Log.w(TAG, "这一行没看懂 " + e + "：" + s); }
    }

    /** 车机睡着时不走的钟 */
    private static long ms() { return System.nanoTime() / 1000000; }
}
