package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 识别信号：让人做两遍动作（锁车、解锁、再锁车、再解锁），记下这期间所有能读到的变化，挑出对得上的那一个。
 * 能识别哪些、各做什么动作见 Topic。电量没有动作可做，是照着仪表上的数去找。
 *
 * 锁了车屏幕会黑，挂了倒挡屏幕会被影像盖住，所以全程用声音一步步提示，做完自己收尾、自己用上，人不用看屏幕。
 * 记录同时存成文件，认不出来时拿来分析；这一次的也留在内存里，可以再请 AI 挑（见 SignalAsk）。
 */
final class SignalLearn implements SignalWatch.Sink, LogTail.Sink {
    private static final int MAX = 40000, MAX_EACH = 500;
    /** 找电量要听多久 */
    private static final int SCAN_MS = 14000;
    /** 念一句提示大约要这么久，念的时候不算在留给人做动作的时间里 */
    private static final int SAY_MS = 2000;
    /** 电量不常打印，旧日志里也翻一翻 */
    private static final String ENERGY = "(?i)soc|batt|bms|energy|percent|charg|elec";

    interface Voice {
        /** 念一句提示，念完才返回。outside = 车外也放，人可能下了车 */
        void say(String cue, boolean outside);
    }
    interface Done {
        /** @param from 怎么来的，见 Book */
        void found(String topic, SignalMatch.Hit h, String from);
    }

    /** 没有这一种就当成车门锁 */
    static String topicOf(String id) { return Topic.of(id) == null ? SignalMatch.LOCK : id; }

    private final Context app;
    private final SharedPreferences sp;
    private final SignalMatch.Memory memory;
    private final Voice voice;
    private final Done done;
    private final List<SignalMatch.Ev> evs = new ArrayList<SignalMatch.Ev>();
    /** 每种信号记了几条：刷屏的日志不能把别的挤掉 */
    private final Map<String, Integer> each = new HashMap<String, Integer>();
    private final long[] cue = new long[5];
    private List<SignalMatch.Hit> hits = new ArrayList<SignalMatch.Hit>();
    private Topic topic = Topic.ALL[0];
    /** 仪表上的电量 */
    private int number;
    private SignalWatch watch;
    private LogTail tail;
    private BlackBox box;
    private volatile String state = "idle";
    /** 什么时候开始的，下一句提示什么时候念 */
    private volatile long t0, due;
    private volatile int turn, step, used = -1;

    SignalLearn(Context c, SharedPreferences sp, SignalMatch.Memory memory, Voice voice, Done done) {
        app = c;
        this.sp = sp;
        this.memory = memory;
        this.voice = voice;
        this.done = done;
    }

    /** 正在找、或者刚找完的是哪一种 */
    synchronized String topic() { return topic.id; }
    boolean running() { return "run".equals(state); }
    /** 这一次是什么时候开始的 */
    long since() { return t0; }

    private static int total(Topic t) { return t.number() ? SCAN_MS : t.first + (SAY_MS + t.gap) * 4; }

    /** @param n 仪表上的电量，找电量时才用 */
    synchronized void start(String what, int n) {
        if (running()) {
            if (topic.id.equals(what)) return;
            cancel();
        }
        topic = Topic.of(what);
        number = n;
        synchronized (evs) { evs.clear(); each.clear(); }
        hits = new ArrayList<SignalMatch.Hit>();
        Arrays.fill(cue, 0);
        step = 0;
        used = -1;
        final int me = ++turn;
        final Topic t = topic;
        t0 = System.currentTimeMillis();
        due = t0 + (t.number() ? SCAN_MS : t.first);
        state = "run";
        box = new BlackBox(BlackBox.LEARN, "识别" + t.name + (t.number() ? "，仪表上是 " + n + "%" : ""));
        watch = new SignalWatch(app, null, this);
        watch.start();
        tail = new LogTail("", t.number() ? ENERGY : "", 300, true, this);
        tail.start();
        VehicleMonitor.getShared(app).acquireShortWakeLock(total(t) + 30000);
        new Thread(new Runnable() { @Override public void run() { guide(t, me); } }, "sig-guide").start();
    }

    private void guide(Topic t, int me) {
        if (t.number()) {
            if (rest(SCAN_MS, me)) finish(me);
            return;
        }
        if (!rest(t.first, me)) return;
        for (int i = 0; i < 4; i++) {
            synchronized (this) {
                if (me != turn) return;
                step = i + 1;
                cue[i] = System.currentTimeMillis() - t0;
                due = System.currentTimeMillis() + SAY_MS + t.gap;
                box.mark("提示：" + (i % 2 == 0 ? t.one : t.two));
            }
            voice.say((i % 2 == 0 ? t.cueOne : t.cueTwo) + (i > 1 ? "2" : ""), t.outside);
            if (!rest(t.gap, me)) return;
        }
        if (finish(me)) voice.say("done", t.outside);
    }

    private boolean rest(long ms, int me) {
        long end = System.currentTimeMillis() + ms;
        if (me == turn) due = end;
        while (System.currentTimeMillis() < end) {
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

    private List<SignalMatch.Ev> copy() { synchronized (evs) { return new ArrayList<SignalMatch.Ev>(evs); } }

    /** 用户自己点了「做完了」 */
    void finish() { finish(turn); }

    private boolean finish(int me) {
        SignalMatch.Hit best = null;
        synchronized (this) {
            if (!running() || me != turn) return false;
            turn++;
            watch.stop();
            tail.stop();
            List<SignalMatch.Ev> copy = copy();
            cue[4] = System.currentTimeMillis() - t0;
            boolean twice = cue[3] > 0 && cue[4] - cue[3] > 3000;
            if (topic.number()) hits = before(SignalMatch.number(copy, number, memory));
            else {
                hits = twice ? SignalMatch.match(copy, topic.id, cue, memory) : new ArrayList<SignalMatch.Hit>();
                if (hits.isEmpty()) hits = SignalMatch.rank(copy, topic.id, memory);
            }
            /* 拿得准的直接用；只做了一遍的、几个都像的不敢替人做主，列出来让人挑 */
            if (!hits.isEmpty() && hits.get(0).sure) { best = hits.get(0); used = 0; }
            box.mark("一共 " + copy.size() + " 个变化，" + (topic.number() ? "找 " + number : twice ? "做了两遍" : "没做完两遍"));
            for (SignalMatch.Hit h : hits) box.mark(String.format(Locale.US, "候选 %.0f 分%s  %s  前=%s 后=%s  变化 %d 次", h.score, h.sure ? "，拿得准" : "", h.key, h.on, h.off, h.changes));
            box.close();
            state = "done";
        }
        Log.i("SignalLearn", "识别" + topic.name + "：" + (best != null ? "找到了" : hits.isEmpty() ? "没找到" : "有 " + hits.size() + " 个可能的"));
        if (best != null) done.found(topic.id, best, "learn");
        return true;
    }

    /** 找电量：上次找的时候是另一个数，这次还在的就是它 */
    private List<SignalMatch.Hit> before(List<SignalMatch.Hit> l) {
        List<String> was = new ArrayList<String>();
        try {
            JSONObject o = new JSONObject(sp.getString("low_seen", "{}"));
            JSONArray a = o.optJSONArray("keys");
            if (a != null && Math.abs(o.optInt("n") - number) >= 2) for (int i = 0; i < a.length(); i++) was.add(a.getString(i));
            a = new JSONArray();
            for (SignalMatch.Hit h : l) a.put(h.key);
            sp.edit().putString("low_seen", new JSONObject().put("n", number).put("keys", a).toString()).apply();
        } catch (JSONException ignore) { }
        return SignalMatch.again(l, was);
    }

    synchronized void cancel() {
        turn++;
        if (watch != null) watch.stop();
        if (tail != null) tail.stop();
        if (box != null) box.close();
        state = "idle";
        hits.clear();
        synchronized (evs) { evs.clear(); each.clear(); }
    }

    synchronized SignalMatch.Hit pick(int i) {
        if (i < 0 || i >= hits.size()) return null;
        used = i;
        return hits.get(i);
    }
    /** 正用着的是单子里的哪一个，没有就是 null */
    synchronized SignalMatch.Hit used() { return used < 0 || used >= hits.size() ? null : hits.get(used); }

    // ---------------------------------------------------------------- 请 AI 挑

    /** 这一次的记录，拿去问 AI。还没做过就是 null */
    synchronized SignalAsk ask() {
        return "done".equals(state) ? new SignalAsk(topic, copy(), cue.clone(), number, memory) : null;
    }

    /** AI 挑的排到最前面。@return 第一个，拿去用；一个都没有就是 null */
    synchronized SignalMatch.Hit take(String what, List<SignalMatch.Hit> l) {
        if (l.isEmpty() || !"done".equals(state) || !topic.id.equals(what)) return null;
        List<SignalMatch.Hit> all = new ArrayList<SignalMatch.Hit>(l);
        for (SignalMatch.Hit h : hits) {
            boolean had = false;
            for (SignalMatch.Hit x : l) had |= x.key.equals(h.key);
            if (!had) all.add(h);
        }
        hits = all;
        used = 0;
        return all.get(0);
    }

    // ---------------------------------------------------------------- 页面

    synchronized JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            long now = System.currentTimeMillis() - t0;
            o.put("state", state).put("topic", topic.id).put("step", step).put("used", used).put("n", number);
            o.put("ms", running() ? now : 0).put("total", total(topic));
            /* 离下一句提示还有多久 */
            o.put("next", running() ? Math.max(0, due - System.currentTimeMillis()) : 0);
            o.put("count", evs.size()).put("file", box == null ? "" : box.path());
            JSONArray a = new JSONArray();
            for (SignalMatch.Hit h : hits) a.put(new JSONObject().put("label", SignalWatch.label(h.key)).put("detail", detail(h)).put("why", h.why));
            o.put("items", a);
        } catch (JSONException ignore) { }
        return o;
    }

    private String detail(SignalMatch.Hit h) {
        if (topic.number()) return "读数 " + h.on + (h.scale == 1 ? "" : "，换算过来是 " + SignalMatch.percent(h.on, h.scale) + "%");
        if (h.key.contains("||")) return topic.one + "和" + topic.two + "时各出现一句";
        if (h.key.contains(SignalMatch.AND)) return "两边一起亮才算";
        if ("*".equals(h.on)) return topic.one + (h.hold > 0 && topic.blinks ? "时一直出现" : "时出现一句");
        if (h.hold > 0) return topic.one + "时一直在闪，亮着是 " + show(h.on);
        return topic.one + "是 " + show(h.on) + "，" + topic.two + "是 " + show(h.off);
    }

    private static String show(String v) { return v.length() == 0 ? "（空）" : v.replace("|", " 或 "); }
}
