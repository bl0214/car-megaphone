package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * 车现在什么样：挡位、车速、电源、门锁、转向灯、安全带。来源按可信的程度排：
 * 让人做一遍动作学会的信号 → 标准的车辆属性 → 车外系统日志里现成的（见 CarLog）。都没有就是不知道。
 */
final class CarState implements VehicleMonitor.SignalListener, SignalWatch.Sink, LogTail.Sink {
    private static final String TAG = "CarState";
    /** 刚接上时翻出来的旧日志，这么久以内的还当成刚发生 */
    private static final long JUST_NOW_MS = 8000;
    /** 一直听着这么久了才头一回听到，说明是刚变的，不是重新报一遍原来的样子 */
    private static final long SETTLED_MS = 20000;

    interface Listener { void fired(List<String> scenes); }

    /** 让人做一遍学会的信号。lock、unlock 是前后两个动作时的值 */
    private static final class Sig {
        final String key, lock, unlock;
        final boolean steady;
        /** last 是最近的读数；on 是最近一次认得出的样子 */
        volatile String last;
        volatile Boolean on;

        private Sig(SharedPreferences sp, String pre) {
            key = sp.getString(pre + "_key", "");
            lock = sp.getString(pre + "_lock", "");
            unlock = sp.getString(pre + "_unlock", "");
            steady = sp.getBoolean(pre + "_steady", false);
        }
        static Sig load(SharedPreferences sp, String topic) { return sp.getString(pre(topic) + "_key", "").length() == 0 ? null : new Sig(sp, pre(topic)); }
        boolean log() { return key.startsWith("log:"); }
        void set(String v) {
            last = v;
            if (v.equals(lock)) on = true;
            else if (v.equals(unlock)) on = false;
        }
        void forget() { last = null; on = null; }
        /** 头一个读数就算一次动作：只在发生时才打一行的日志。属性和反复打印的，头一个是原来的样子 */
        boolean firstCounts() { return !steady && !key.startsWith("prop:") && !"screen".equals(key); }
    }
    private static String pre(String topic) { return SignalMatch.BELT.equals(topic) ? "belt_sig" : SignalMatch.REVERSE.equals(topic) ? "rev_sig" : "scene_sig"; }

    private final Context app;
    private final SharedPreferences sp;
    private final SceneLogic logic;
    private final Listener to;
    private final CarLog car = new CarLog();
    /** 这台车的日志里报过哪几种，记着，下次一开机就知道 */
    private final Set<String> known;
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor();
    private volatile Sig lock, belt, rev;
    private SignalWatch watch;
    private LogTail tail;
    private boolean soon;
    private long darkAt;
    private String seen = "";

    CarState(Context c, SharedPreferences sp, SceneLogic logic, Listener to) {
        app = c;
        this.sp = sp;
        this.logic = logic;
        this.to = to;
        known = new TreeSet<String>(Arrays.asList(sp.getString("log_heard", "").split(",")));
        known.remove("");
        car.lockIs = sp.getString("log_lock_is", "");
        car.prnd = sp.getBoolean("log_prnd", false);
    }

    void start() {
        VehicleMonitor.setSignalListener(this);
        VehicleMonitor.getShared(app).start();
        look();                 // 先记下现在的样子；不然什么都读不到时，第一次熄屏会被当成「初始状态」漏掉
        bind();
        clock.scheduleWithFixedDelay(new Runnable() {
            @Override public void run() {
                try { look(); }
                catch (RuntimeException e) { Log.w(TAG, "这一次没看成: " + e); }        // 抛出去的话，以后就再也不看了
            }
        }, 1, 1, TimeUnit.SECONDS);
    }

    // ---------------------------------------------------------------- 学会的信号

    /** 用上刚学会的，重新接一遍 */
    void learned(String topic, SignalMatch.Hit h) {
        String p = pre(topic);
        Log.i(TAG, "按 " + h.key + " 判断" + topic + "，" + h.lock + " / " + h.unlock);
        sp.edit().putString(p + "_key", h.key).putString(p + "_lock", h.lock).putString(p + "_unlock", h.unlock).putBoolean(p + "_steady", h.seen > 8).apply();
        bind();
    }

    void forget(String topic) {
        String p = pre(topic);
        sp.edit().remove(p + "_key").remove(p + "_lock").remove(p + "_unlock").remove(p + "_steady").apply();
        bind();
    }

    private Sig sig(String topic) { return SignalMatch.BELT.equals(topic) ? belt : SignalMatch.REVERSE.equals(topic) ? rev : lock; }
    boolean has(String topic) { return sig(topic) != null; }

    /** 1.6.0 时学的，和现在自带的其实是同一行：换成自带的，那个更准 */
    private void adopt() {
        Sig l = Sig.load(sp, SignalMatch.LOCK), b = Sig.load(sp, SignalMatch.BELT);
        if (l != null && l.key.contains("_DoorLockSts value:#@") && l.unlock.equals("1")) {
            sp.edit().putString("log_lock_is", l.lock).apply();
            car.lockIs = l.lock;
            forgetQuietly(SignalMatch.LOCK);
        }
        if (b != null && b.key.contains("seatWarn=#")) forgetQuietly(SignalMatch.BELT);
    }
    private void forgetQuietly(String topic) {
        String p = pre(topic);
        Log.i(TAG, "学过的" + topic + "信号就是自带的那一行，用自带的");
        sp.edit().remove(p + "_key").remove(p + "_lock").remove(p + "_unlock").remove(p + "_steady").apply();
    }

    private synchronized void bind() {
        if (watch != null) watch.stop();
        if (tail != null) tail.stop();
        watch = null;
        adopt();
        lock = Sig.load(sp, SignalMatch.LOCK);
        belt = Sig.load(sp, SignalMatch.BELT);
        rev = Sig.load(sp, SignalMatch.REVERSE);
        logic.explicitLock = lock != null || known.contains("lock");
        List<String> logs = new ArrayList<String>(), rest = new ArrayList<String>();
        for (Sig x : new Sig[]{lock, belt, rev}) if (x != null) (x.log() ? logs : rest).add(x.key);
        if (!rest.isEmpty()) {
            watch = new SignalWatch(app, rest.toArray(new String[0]), this);
            watch.start();
        }
        String from = SignalMatch.logSource(logs.toArray(new String[0]));
        if (!logs.isEmpty() && from.length() == 0) from = null;       // 名字不规矩，只能全听
        if (from != null) {
            StringBuilder b = new StringBuilder(CarLog.SOURCES);
            for (String s : from.split(",")) if (s.length() > 0 && !("," + CarLog.SOURCES + ",").contains("," + s + ",")) b.append(',').append(s);
            from = b.toString();
        }
        tail = new LogTail(from == null ? "" : from, CarLog.PAST, !logs.isEmpty() || !known.isEmpty(), this);
        tail.start();
    }

    // ---------------------------------------------------------------- 听到变化

    /** 车辆属性、系统设置之类 */
    @Override public void on(String key, String val) {
        List<String> hits = null;
        synchronized (this) {
            Boolean was = locked();
            boolean got = false;
            for (Sig x : new Sig[]{lock, belt, rev}) if (x != null && x.key.equals(key) && !val.equals(x.last)) { x.set(val); got = true; }
            if (got) hits = step(was, car.power);
        }
        if (hits != null) to.fired(hits);
    }

    /** 车外系统的一行日志 */
    @Override public void line(String s, long age) {
        List<String> hits;
        synchronized (this) {
            Boolean was = locked();
            int power = car.power;
            boolean got = car.line(s, System.currentTimeMillis() - Math.max(0, age));
            String[] kv = null;
            for (Sig x : new Sig[]{lock, belt, rev}) {
                if (x == null || !x.log()) continue;
                if (kv == null) kv = SignalMatch.splitLog(s);
                String v = SignalMatch.logValue(x.key, kv);
                if (v == null || v.equals(x.last)) continue;
                x.set(v);
                got = true;
            }
            if (!got) return;
            if (known.addAll(car.heard)) remember();
            if (car.prnd && !sp.getBoolean("log_prnd", false)) {
                Log.i(TAG, "开起来看出了挡位数字的顺序：0 1 2 3 是 P R N D");
                sp.edit().putBoolean("log_prnd", true).apply();
            }
            if (age < 0 || age > JUST_NOW_MS) { logic.settle(snap()); return; }
            hits = step(was, power);
        }
        to.fired(hits);
    }

    private void remember() {
        StringBuilder b = new StringBuilder();
        for (String k : known) b.append(b.length() > 0 ? "," : "").append(k);
        sp.edit().putString("log_heard", b.toString()).apply();
        logic.explicitLock |= known.contains("lock");
        Log.i(TAG, "车外日志里报得出的：" + b);
    }

    @Override public synchronized void lost() { car.lost(); }

    /** 头一回听到的也可能是刚变的：先把上一刻补成相反的样子，再看触发了什么 */
    private List<String> step(Boolean was, int power) {
        Boolean is = locked();
        boolean settled = tail != null && tail.steadyMs() > SETTLED_MS;
        if (was == null && is != null && (lock != null ? lock.firstCounts() : settled || !is && !fresh())) logic.before(!is, -1);
        if (power < 0 && car.power >= 0 && (settled || car.power > 1)) logic.before(null, car.power > 1 ? 1 : 4);
        return step();
    }

    private List<String> step() {
        SceneLogic.Snap s = snap();
        record(s);
        List<String> hits = logic.step(s);
        /* 车开走过，上一次锁车就翻篇了。锁车时车外日志可能断过，不清掉的话下次锁车会被当成重复的 */
        if (s.kmh > 5) {
            car.locked = null;
            if (lock != null && lock.log()) lock.forget();
        }
        /* 转向灯是闪的，关掉时没有一行告诉我们，得自己接着看 */
        if (car.flashing(s.now) && !soon) {
            soon = true;
            clock.schedule(new Runnable() {
                @Override public void run() {
                    synchronized (CarState.this) { soon = false; }
                    look();
                }
            }, 200, TimeUnit.MILLISECONDS);
        }
        return hits;
    }

    private void look() {
        List<String> hits;
        synchronized (this) { hits = step(); }
        to.fired(hits);
    }

    @Override public void onVehicleSignalUpdated() { look(); }

    @Override public void onScreenInteractiveChanged(boolean on) {
        long now = System.currentTimeMillis();
        synchronized (this) {
            /* 车睡着时听不到车外的日志，醒来就当不知道系没系，等下一条 */
            if (on && now - darkAt > 60000) {
                if (belt != null && belt.log()) belt.forget();
                car.belted = null;
            }
            if (!on) darkAt = now;
        }
        look();
    }

    /** 车机刚开机 */
    private static boolean fresh() { return SystemClock.elapsedRealtime() < 180000; }

    // ---------------------------------------------------------------- 现在的样子

    private SceneLogic.Snap snap() {
        SceneLogic.Snap s = new SceneLogic.Snap();
        s.now = System.currentTimeMillis();
        s.gear = gear();
        float v = VehicleMonitor.speedKmh();
        s.kmh = Math.max(0, v >= 0 ? v : car.kmh);
        s.ignition = VehicleMonitor.ignition() >= 0 ? VehicleMonitor.ignition() : car.ignition();
        s.locked = locked();
        s.door = VehicleMonitor.doorOpen() != null ? VehicleMonitor.doorOpen() : car.door == null && known.contains("door") ? Boolean.FALSE : car.door;
        s.turn = VehicleMonitor.turnState() >= 0 ? VehicleMonitor.turnState() : known.contains("turn") ? Math.max(0, car.turn(s.now)) : -1;
        s.hazard = VehicleMonitor.hazard() != null ? VehicleMonitor.hazard() : known.contains("turn") ? Boolean.valueOf(Boolean.TRUE.equals(car.hazard(s.now))) : null;
        s.belted = belted();
        s.battery = VehicleMonitor.battery();
        s.charge = VehicleMonitor.chargeConnected();
        s.fresh = fresh();
        s.screen = VehicleMonitor.isScreenInteractive();
        return s;
    }

    /** P / R / N / D；- 是既不是 P 也不是 R；空 = 不知道 */
    String gear() {
        Sig r = rev;
        if (r != null) return r.last == null ? "" : SignalMatch.isGear(r.key) ? CarLog.letter(r.last, r.lock, r.unlock) : Boolean.TRUE.equals(r.on) ? "R" : "-";
        String g = VehicleMonitor.gearCanonical();
        return g.length() > 0 ? g : car.prnd ? CarLog.letter(car.gear, "1", "0") : "";
    }

    int kmh() {
        float v = VehicleMonitor.speedKmh();
        return Math.round(v >= 0 ? v : car.kmh);
    }

    private Boolean locked() {
        if (lock != null) return lock.on;
        return VehicleMonitor.doorLocked() != null ? VehicleMonitor.doorLocked() : car.locked;
    }

    /** 主驾安全带：true 系着，false 没系，null 不知道 */
    Boolean belted() {
        Sig x = belt;
        if (x != null) return x.last == null ? null : x.last.equals(x.lock) ? Boolean.TRUE : x.last.equals(x.unlock) ? Boolean.FALSE : null;
        if (VehicleMonitor.belted() != null) return VehicleMonitor.belted();
        /* 仪表只在警告灯变的时候打一行：报得出安全带的车，没报就是没亮灯 */
        return car.belted == null && known.contains("belt") ? Boolean.TRUE : car.belted;
    }

    /** 车辆状态一变就记一行，事后才查得出「那一下为什么没响」。车速只记停着、慢、快 */
    private void record(SceneLogic.Snap s) {
        String now = "挡位 " + (s.gear.length() == 0 ? "?" : s.gear) + (car.gear.length() > 0 ? "(" + car.gear + ")" : "") + (s.kmh < 1 ? "" : s.kmh <= SceneLogic.TURN_KMH ? " 慢" : " 快") + "，电源 " + s.ignition + "，屏幕 " + (s.screen ? "亮" : "黑")
                + "，锁 " + tell(s.locked) + "，门 " + tell(s.door) + "，转向 " + s.turn + "，双闪 " + tell(s.hazard) + "，充电枪 " + tell(s.charge) + "，安全带 " + tell(s.belted) + "，电量 " + s.battery;
        if (now.equals(seen)) return;
        seen = now;
        Log.i(TAG, now);
    }
    private static String tell(Boolean b) { return b == null ? "?" : b ? "1" : "0"; }

    // ---------------------------------------------------------------- 给人看

    /** 现在读到的样子，一项一行：[名字, 说明] */
    JSONArray now() {
        long t = System.currentTimeMillis();
        Boolean l = locked(), b = belted(), hz = VehicleMonitor.hazard() != null ? VehicleMonitor.hazard() : car.hazard(t), d = VehicleMonitor.doorOpen() != null ? VehicleMonitor.doorOpen() : car.door;
        int ig = VehicleMonitor.ignition() >= 0 ? VehicleMonitor.ignition() : car.ignition(), turn = VehicleMonitor.turnState() >= 0 ? VehicleMonitor.turnState() : car.turn(t);
        String g = gear();
        JSONArray a = new JSONArray();
        a.put(row("车门锁", l == null ? "" : l ? "锁着" : "开着", known.contains("lock")));
        a.put(row("电源", ig < 0 ? "" : ig >= 4 ? "通电" : ig == 3 ? "ACC" : "断电", known.contains("power")));
        a.put(row("挡位", g.equals("-") ? "不是 P 也不是 R" : g.length() > 0 ? g + " 挡" : car.gear.length() > 0 ? "数字 " + car.gear + "，还不知道是哪个挡" : "", known.contains("gear")));
        a.put(row("车速", kmh() < 0 ? "" : kmh() + " km/h", known.contains("speed")));
        a.put(row("转向灯", Boolean.TRUE.equals(hz) ? "双闪" : turn < 0 ? "" : turn == 0 ? "没打" : turn == 2 ? "左转" : "右转", known.contains("turn")));
        a.put(row("安全带", b == null ? "" : b ? "系着" : "没系", known.contains("belt")));
        a.put(row("车门", d == null ? "" : d ? "开着" : "关着", known.contains("door")));
        return a;
    }
    private static JSONArray row(String name, String now, boolean known) {
        return new JSONArray().put(name).put(now.length() > 0 ? now : known ? "这次还没听到" : "还没听到过");
    }

    /** {ok 读得到 / guess 换别的办法判断 / learn 要教一遍 / wait 应该读得到、还没碰上过 / no 读不到, 说明} */
    String[] signal(String k) {
        if ("belt".equals(k)) {
            Boolean b = belted();
            String is = b == null ? "" : b ? "，现在系着" : "，现在没系";
            if (belt != null) return new String[]{"ok", "按识别到的信号判断：" + SignalWatch.label(belt.key) + (b == null ? "，还没收到过" : is)};
            return b != null ? new String[]{"ok", "能读到主驾的安全带" + is}
                    : new String[]{"guess", "读不到安全带，先改成每次开车头一回挂挡时提醒一次"};
        }
        if ("low".equals(k)) {
            int n = VehicleMonitor.battery();
            return n >= 0 ? new String[]{"ok", "能读到电量，现在 " + n + "%"} : new String[]{"no", "这台车读不到电量，暂时不会响"};
        }
        if ("lock".equals(k) || "unlock".equals(k)) {
            if (lock != null) return new String[]{"ok", "按识别到的信号触发：" + SignalWatch.label(lock.key)};
            Boolean l = locked();
            if (l != null || known.contains("lock")) return new String[]{"ok", "能读到车门锁" + (l == null ? "" : l ? "，现在锁着" : "，现在开着")};
            return new String[]{"guess", "还没读到过车门锁，暂时按“停车断电后中控熄屏”判断"};
        }
        if ("reverse".equals(k) || "drive".equals(k) || "park".equals(k) || "neutral".equals(k)) {
            if (rev != null) {
                boolean gear = SignalMatch.isGear(rev.key);
                if (!gear && !"reverse".equals(k)) return new String[]{"no", "认得出倒挡，认不出别的挡"};
                return new String[]{"ok", "按识别到的信号判断：" + SignalWatch.label(rev.key) + (gear().length() > 0 && !gear().equals("-") ? "，现在是 " + gear() + " 挡" : "")};
            }
            String g = gear();
            if (g.length() > 0) return new String[]{"ok", "能读到挡位" + (g.equals("-") ? "" : "，现在是 " + g + " 挡")};
            return new String[]{"learn", "还不知道哪个是倒挡，要识别一次"};
        }
        boolean log = !known.isEmpty();       // 这台车的日志用得上，只是这一种还没碰上
        String[] need = "charge".equals(k) ? new String[]{"充电枪", ""} : "door".equals(k) ? new String[]{"车门", "door"} : "start".equals(k) || "off".equals(k) ? new String[]{"电源状态", "power"}
                : "hazard".equals(k) ? new String[]{"双闪", "turn"} : new String[]{"转向灯", "turn"};
        boolean prop = "charge".equals(k) ? VehicleMonitor.chargeConnected() != null : "door".equals(k) ? VehicleMonitor.doorOpen() != null
                : "start".equals(k) || "off".equals(k) ? VehicleMonitor.ignition() >= 0 : "hazard".equals(k) ? VehicleMonitor.hazard() != null : VehicleMonitor.turnState() >= 0;
        if (prop || known.contains(need[1])) return new String[]{"ok", "能读到" + need[0]};
        return log && need[1].length() > 0 ? new String[]{"wait", "应该能读到" + need[0] + "，还没碰上过一次"} : new String[]{"no", "这台车读不到" + need[0]};
    }

    /** 检查结果里用的几行 */
    String about() {
        StringBuilder b = new StringBuilder("车辆属性").append(VehicleMonitor.toy() ? "是系统自带的样板数据，没有用\n" : "是真的\n");
        b.append("车外日志：连续听了 ").append(tail == null ? 0 : tail.steadyMs() / 1000).append(" 秒，报得出的 ").append(known).append("，锁着时的数字 ").append(car.lockIs.length() == 0 ? "没学过" : car.lockIs).append('\n');
        for (String t : new String[]{SignalMatch.LOCK, SignalMatch.BELT, SignalMatch.REVERSE}) {
            Sig x = sig(t);
            if (x != null) b.append("学会的 ").append(t).append("：").append(x.key).append("，").append(x.lock).append(" / ").append(x.unlock).append("，现在 ").append(x.last).append('\n');
        }
        JSONArray a = now();
        for (int i = 0; i < a.length(); i++) {
            try { b.append(a.getJSONArray(i).getString(0)).append(' ').append(a.getJSONArray(i).getString(1)).append(i < a.length() - 1 ? "，" : "\n"); }
            catch (JSONException ignore) { }
        }
        return b.toString();
    }
}
