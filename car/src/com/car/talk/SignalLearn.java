package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 识别信号：让人做两遍动作（锁车、解锁、再锁车、再解锁），记下这期间所有能读到的变化，挑出对得上的那一个。
 *
 * 锁了车屏幕会黑，挂了倒挡屏幕会被影像盖住，所以全程用声音一步步提示，做完自己收尾、自己用上，人不用看屏幕。
 * 记录同时存成文件，认不出来时拿来分析。
 */
final class SignalLearn implements SignalWatch.Sink, LogTail.Sink {
    private static final int MAX = 40000, MAX_EACH = 500;

    interface Voice {
        /** 念一句提示，念完才返回。outside = 车外也放，人可能下了车 */
        void say(String cue, boolean outside);
    }
    interface Done { void found(String topic, SignalMatch.Hit h); }

    private static final class Topic {
        final String id, name, one, two, cueOne, cueTwo;
        /** 开始后多久提示第一步，每一步留多久 */
        final int first, gap;
        final boolean outside;
        Topic(String id, String name, String one, String two, String cueOne, String cueTwo, int first, int gap, boolean outside) {
            this.id = id; this.name = name; this.one = one; this.two = two; this.cueOne = cueOne; this.cueTwo = cueTwo;
            this.first = first; this.gap = gap; this.outside = outside;
        }
    }
    private static final Topic[] TOPICS = {
            new Topic(SignalMatch.LOCK, "车门锁", "锁车", "解锁", "lock", "unlock", 12000, 10000, true),
            new Topic(SignalMatch.BELT, "安全带", "系上", "解开", "belt", "unbelt", 2500, 8000, false),
            new Topic(SignalMatch.REVERSE, "倒挡", "挂倒挡", "挂回 P 挡", "reverse", "park", 2500, 9000, false),
    };
    static String topicOf(String id) {
        for (Topic t : TOPICS) if (t.id.equals(id)) return id;
        return SignalMatch.LOCK;
    }

    private final Context app;
    private final Voice voice;
    private final Done done;
    private final List<SignalMatch.Ev> evs = new ArrayList<SignalMatch.Ev>();
    /** 每种信号记了几条：刷屏的日志不能把别的挤掉 */
    private final Map<String, Integer> each = new HashMap<String, Integer>();
    private final long[] cue = new long[5];
    private List<SignalMatch.Hit> hits = new ArrayList<SignalMatch.Hit>();
    private Topic topic = TOPICS[0];
    private SignalWatch watch;
    private LogTail tail;
    private BlackBox box;
    private volatile String state = "idle";
    private volatile long t0;
    private volatile int turn, step, used = -1;

    SignalLearn(Context c, Voice voice, Done done) {
        app = c;
        this.voice = voice;
        this.done = done;
    }

    /** 正在找、或者刚找完的是哪一种 */
    synchronized String topic() { return topic.id; }
    boolean running() { return "run".equals(state); }

    synchronized void start(String what) {
        if (running()) {
            if (topic.id.equals(what)) return;
            cancel();
        }
        for (Topic t : TOPICS) if (t.id.equals(what)) topic = t;
        synchronized (evs) { evs.clear(); each.clear(); }
        hits = new ArrayList<SignalMatch.Hit>();
        java.util.Arrays.fill(cue, 0);
        step = 0;
        used = -1;
        final int me = ++turn;
        final Topic t = topic;
        t0 = System.currentTimeMillis();
        state = "run";
        box = new BlackBox(BlackBox.LEARN, "识别" + t.name);
        watch = new SignalWatch(app, null, this);
        watch.start();
        tail = new LogTail("", "", true, this);
        tail.start();
        VehicleMonitor.getShared(app).acquireShortWakeLock(t.first + t.gap * 4 + 30000);
        new Thread(new Runnable() { @Override public void run() { guide(t, me); } }, "sig-guide").start();
    }

    private void guide(Topic t, int me) {
        if (!rest(t.first, me)) return;
        for (int i = 0; i < 4; i++) {
            synchronized (this) {
                if (me != turn) return;
                step = i + 1;
                cue[i] = System.currentTimeMillis() - t0;
                box.mark("提示：" + (i % 2 == 0 ? t.one : t.two));
            }
            voice.say((i % 2 == 0 ? t.cueOne : t.cueTwo) + (i > 1 ? "2" : ""), t.outside);
            if (!rest(t.gap, me)) return;
        }
        if (finish(me)) voice.say("done", t.outside);
    }

    private boolean rest(long ms, int me) {
        for (long end = System.currentTimeMillis() + ms; System.currentTimeMillis() < end; ) {
            if (me != turn) return false;
            try { Thread.sleep(100); } catch (InterruptedException e) { return false; }
        }
        return me == turn;
    }

    @Override public void on(String key, String val) {
        note(key, val);
        BlackBox b = box;
        if (b != null) b.line(key + " = " + val);
    }

    @Override public void line(String s, long age) {
        if (SignalMatch.noise(s)) return;
        String[] kv = SignalMatch.splitLog(s);
        note("log:" + kv[0], kv[1]);
        BlackBox b = box;
        if (b != null) b.line(s);
    }
    @Override public void lost() { }

    private void note(String key, String val) {
        long t = System.currentTimeMillis() - t0;
        synchronized (evs) {
            Integer n = each.get(key);
            if (evs.size() >= MAX || (n != null && n >= MAX_EACH)) return;
            each.put(key, n == null ? 1 : n + 1);
            evs.add(new SignalMatch.Ev(t < 2000 ? 0 : t, key, val));      // 头两秒读到的是原来的样子，不是变化
        }
    }

    /** 用户自己点了「做完了」 */
    void finish() { finish(turn); }

    private boolean finish(int me) {
        SignalMatch.Hit best = null;
        synchronized (this) {
            if (!running() || me != turn) return false;
            turn++;
            watch.stop();
            tail.stop();
            List<SignalMatch.Ev> copy;
            synchronized (evs) { copy = new ArrayList<SignalMatch.Ev>(evs); }
            cue[4] = System.currentTimeMillis() - t0;
            boolean twice = cue[3] > 0 && cue[4] - cue[3] > 3000;
            hits = twice ? SignalMatch.match(copy, topic.id, cue) : new ArrayList<SignalMatch.Hit>();
            /* 两遍都对得上的直接用；只做了一遍的不敢替人做主，列出来让人挑 */
            if (!hits.isEmpty()) { best = hits.get(0); used = 0; }
            else hits = SignalMatch.rank(copy, topic.id);
            box.mark("一共 " + copy.size() + " 个变化，" + (twice ? "做了两遍" : "没做完两遍"));
            for (SignalMatch.Hit h : hits) box.mark(String.format(Locale.US, "候选 %.0f 分  %s  前=%s 后=%s  变化 %d 次", h.score, h.key, h.lock, h.unlock, h.changes));
            box.close();
            state = "done";
        }
        Log.i("SignalLearn", "识别" + topic.name + "：" + (best != null ? "找到了" : hits.isEmpty() ? "没找到" : "有 " + hits.size() + " 个可能的"));
        if (best != null) done.found(topic.id, best);
        return true;
    }

    synchronized void cancel() {
        turn++;
        if (watch != null) watch.stop();
        if (tail != null) tail.stop();
        if (box != null) box.close();
        state = "idle";
        hits.clear();
    }

    synchronized SignalMatch.Hit pick(int i) {
        if (i < 0 || i >= hits.size()) return null;
        used = i;
        return hits.get(i);
    }

    synchronized JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            long now = System.currentTimeMillis() - t0;
            o.put("state", state).put("topic", topic.id).put("step", step).put("used", used);
            o.put("ms", running() ? now : 0).put("total", topic.first + topic.gap * 4);
            /* 离下一句提示还有多久 */
            o.put("next", running() ? Math.max(0, step == 0 ? topic.first - now : cue[step - 1] + topic.gap - now) : 0);
            o.put("count", evs.size()).put("file", box == null ? "" : box.path());
            JSONArray a = new JSONArray();
            for (SignalMatch.Hit h : hits) {
                a.put(new JSONObject().put("label", SignalWatch.label(h.key)).put("detail", h.key.contains("||") ? topic.one + "和" + topic.two + "时各出现一句"
                        : topic.one + "是 " + show(h.lock) + "，" + topic.two + "是 " + show(h.unlock)));
            }
            o.put("items", a);
        } catch (Exception ignore) { }
        return o;
    }

    private static String show(String v) { return v.length() == 0 ? "（空）" : v; }
}
