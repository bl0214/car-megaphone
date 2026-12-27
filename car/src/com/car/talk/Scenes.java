package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.PermissionInfo;
import android.os.SystemClock;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 场景音：锁车、解锁、倒车等时刻，车外自动响一段自选的声音。安全带、低电量是提醒开车的人，默认在车里响。
 *
 * 车外的声音提前传过去备好，触发时只发一条播放命令，锁车那一刻不用再传数据。
 * 正在喊话时不响；正在放音效时只有倒车提醒会插进来。
 */
final class Scenes implements VehicleMonitor.SignalListener {
    private static final String TAG = "Scenes";
    static final String[] KEYS = {"lock", "unlock", "reverse", "belt", "low", "left", "right", "drive", "park", "start", "off", "neutral", "hazard", "door", "charge"};
    private static final String[] NAMES = {"锁车", "解锁", "倒车", "安全带", "低电量", "左转", "右转", "起步", "停车", "启动", "熄火", "空挡", "双闪", "开门", "充电"};
    private static final String[] WHEN = {
            "锁车时响一次", "解锁时响一次", "挂进 R 挡就响，退出立刻停", "挂上 D 或 R 挡，主驾还没系安全带时响", "电量掉到下面这个数时响，一趟只响一次",
            "30 km/h 以下打左转向灯时响，关灯就停", "30 km/h 以下打右转向灯时响，关灯就停",
            "从 P 挡挂到 D 挡时响一次", "挂回 P 挡时响一次", "车通电时响一次", "车断电时响一次",
            "挂进 N 挡时响一次", "打开双闪时响，关掉就停", "停着车开门时响一次，提醒后面来的人", "插上充电枪时响一次"
    };
    /** 条件一直在就可以一直响的；倒车和转向默认一直响，双闪和安全带默认只响一次 */
    private static final List<String> LASTING = Arrays.asList("reverse", "left", "right", "hazard", "belt"), LOOPED = LASTING.subList(0, 3);
    /** 提醒开车的人，可以选在车里还是车外响 */
    private static final List<String> INSIDE = Arrays.asList("belt", "low");

    private static volatile Scenes I;
    static Scenes get(Context c) {
        synchronized (Scenes.class) {
            if (I == null) I = new Scenes(c.getApplicationContext());
            return I;
        }
    }

    private final Context app;
    private final SharedPreferences sp;
    private final SceneLogic logic = new SceneLogic();
    final SignalLearn learn;
    private final Map<String, Clip> chimes = new HashMap<String, Clip>();
    private SignalWatch watch;
    private volatile Sig lockSig, beltSig;
    private volatile boolean started;
    private volatile long darkAt;
    private String seen = "";
    private volatile String lastKey = "", lastNote = "";
    private volatile long lastAt = 0;

    private Scenes(Context c) {
        app = c;
        sp = c.getSharedPreferences("cartalk", Context.MODE_PRIVATE);
        learn = new SignalLearn(c);
        if (!sp.getBoolean("scene_v2", false)) {
            /* 锁车、解锁、倒车装上就开；其余需要时再开 */
            sp.edit().putBoolean("scene_v2", true)
                    .putBoolean("scene_on_lock", true).putBoolean("scene_on_unlock", true)
                    .putBoolean("scene_on_reverse", true).apply();
        }
        if (!sp.getBoolean("scene_v3", false)) {
            /* 1.3.0 的「转弯」分成了左转、右转；双闪默认只响一遍，别一直吵 */
            SharedPreferences.Editor e = sp.edit().putBoolean("scene_v3", true).putBoolean("scene_loop_hazard", false);
            for (String k : new String[]{"left", "right"}) {
                e.putBoolean("scene_on_" + k, sp.getBoolean("scene_on_turn", false)).putBoolean("scene_loop_" + k, sp.getBoolean("scene_loop_turn", true))
                        .putString("scene_snd_" + k, sp.getString("scene_snd_turn", "default"));
            }
            e.apply();
        }
        if (!sp.getBoolean("scene_v4", false)) sp.edit().putBoolean("scene_v4", true).putBoolean("scene_on_belt", true).putBoolean("scene_on_low", true).apply();
        logic.low = lowAt();
    }

    boolean on(String key) { return sp.getBoolean("scene_on_" + key, false); }

    boolean anyOn() {
        for (String k : KEYS) if (on(k)) return true;
        return false;
    }

    synchronized void start() {
        VehicleMonitor.setFastPollRequested(anyOn());
        if (started) return;
        started = true;
        VehicleMonitor.setSignalListener(this);
        VehicleMonitor.getShared(app).start();
        look();                 // 先记下现在的样子；不然读不到车辆信号时，第一次熄屏会被当成「初始状态」漏掉
        bind();
    }

    /** 在车外响的、开着的场景音，提前传过去备好 */
    void prepareAll() {
        for (String k : KEYS) {
            if (!on(k) || inside(k)) continue;
            try { ExtPlayer.get().prepare(source(k)); }
            catch (IOException e) { Log.w(TAG, "预备 " + k + " 失败: " + e.getMessage()); return; }
        }
    }

    // ---------------------------------------------------------------- 触发

    /** 让用户做一遍动作认出来的信号：锁车 / 解锁，或者安全带系上 / 解开 */
    private static final class Sig {
        final String key, lock, unlock;
        final boolean steady;
        volatile String last;

        private Sig(SharedPreferences sp, String pre) {
            key = sp.getString(pre + "_key", "");
            lock = sp.getString(pre + "_lock", "");
            unlock = sp.getString(pre + "_unlock", "");
            steady = sp.getBoolean(pre + "_steady", false);
        }
        static Sig load(SharedPreferences sp, String pre) { return sp.getString(pre + "_key", "").length() == 0 ? null : new Sig(sp, pre); }
    }

    private static String pre(String topic) { return SignalMatch.BELT.equals(topic) ? "belt_sig" : "scene_sig"; }

    private synchronized void bind() {
        if (watch != null) { watch.stop(); watch = null; }
        lockSig = Sig.load(sp, "scene_sig");
        beltSig = Sig.load(sp, "belt_sig");
        logic.explicitLock = lockSig != null;
        List<String> keys = new ArrayList<String>();
        for (Sig x : new Sig[]{lockSig, beltSig}) if (x != null && !keys.contains(x.key)) keys.add(x.key);
        if (keys.isEmpty()) return;
        watch = new SignalWatch(app, keys.toArray(new String[0]), "", new SignalWatch.Sink() {
            @Override public void on(String k, String v) {
                Sig x = beltSig, l = lockSig;
                if (x != null && x.key.equals(k) && !v.equals(x.last)) { x.last = v; look(); }
                if (l == null || !l.key.equals(k)) return;
                boolean first = l.last == null, changed = !v.equals(l.last);
                l.last = v;
                /* 只在发生时才打的日志，第一条就算；属性和反复打印的日志，第一个读数是原来的状态，不算 */
                if (!changed || first && (l.steady || k.startsWith("prop:") || "screen".equals(k))) return;
                if (v.equals(l.lock) || v.equals(l.unlock)) fire(Collections.singletonList(logic.lock(v.equals(l.lock), System.currentTimeMillis())));
            }
        });
        watch.start();
    }

    @Override public void onVehicleSignalUpdated() { look(); }

    @Override public void onScreenInteractiveChanged(boolean on) {
        long now = System.currentTimeMillis();
        Sig x = beltSig;
        if (!on) darkAt = now;
        /* 车睡着时听不到车外的日志，醒来就当不知道系没系，等下一条 */
        else if (now - darkAt > 60000 && x != null && x.key.startsWith("log:")) x.last = null;
        look();
    }

    /** 主驾安全带：true 系着，false 没系，null 不知道 */
    private Boolean belted() {
        Sig x = beltSig;
        if (x == null) return VehicleMonitor.belted();
        return x.last == null ? null : x.last.equals(x.lock) ? Boolean.TRUE : x.last.equals(x.unlock) ? Boolean.FALSE : null;
    }

    private void look() {
        SceneLogic.Snap s = new SceneLogic.Snap();
        s.gear = VehicleMonitor.gearCanonical();
        s.kmh = Math.max(0, VehicleMonitor.speedKmh());
        s.ignition = VehicleMonitor.ignition();
        s.locked = VehicleMonitor.doorLocked();
        s.door = VehicleMonitor.doorOpen();
        s.turn = VehicleMonitor.turnState();
        s.hazard = VehicleMonitor.hazard();
        s.belted = belted();
        s.battery = VehicleMonitor.battery();
        s.fresh = SystemClock.elapsedRealtime() < 180000;
        s.charge = VehicleMonitor.chargeConnected();
        s.screen = VehicleMonitor.isScreenInteractive();
        s.now = System.currentTimeMillis();
        record(s);
        /* 车开走过，上一次锁车就翻篇了。锁车时车外日志可能断过，不清掉的话下次锁车会被当成重复的 */
        Sig l = lockSig;
        if (s.kmh > 5 && l != null && l.key.startsWith("log:")) l.last = null;
        fire(logic.step(s));
    }

    /** 车辆状态一变就记一行，事后才查得出「那一下为什么没响」。车速只记停着、慢、快 */
    private synchronized void record(SceneLogic.Snap s) {
        String now = "挡位 " + (s.gear.length() == 0 ? "?" : s.gear) + (s.kmh < 1 ? "" : s.kmh <= SceneLogic.TURN_KMH ? " 慢" : " 快") + "，电源 " + s.ignition + "，屏幕 " + (s.screen ? "亮" : "黑")
                + "，锁 " + tell(s.locked) + "，门 " + tell(s.door) + "，转向 " + s.turn + "，双闪 " + tell(s.hazard) + "，充电枪 " + tell(s.charge) + "，安全带 " + tell(s.belted) + "，电量 " + s.battery;
        if (now.equals(seen)) return;
        seen = now;
        Log.i(TAG, now);
    }
    private static String tell(Boolean b) { return b == null ? "?" : b ? "1" : "0"; }

    /** 同一刻可能有好几个：车里的都响，车外喇叭一次只能响一个 */
    private void fire(List<String> hits) {
        boolean used = false;
        for (String key : hits) {
            if (key == null || !on(key)) continue;
            if (inside(key)) speak(key, null);
            else if (!used) { used = true; shout(key); }
        }
    }

    /** 别的软件发广播来触发：场景开着就响一遍 */
    void poke(String key) { if (Arrays.asList(KEYS).contains(key) && on(key)) once(key, "别的软件让它响的"); }
    void test(String key) { once(key, "试听完成"); }
    private void once(String key, String why) { if (inside(key)) speak(key, why); else play(key, why); }

    private void shout(final String key) {
        String skip = null;
        ExtPlayer.Job cur = ExtPlayer.get().current();
        if (BallTalk.isLive()) skip = "正在喊话，没有响";
        else if (level() == 0) skip = MUTE;
        else if (cur != null && cur.kind != ExtPlayer.SCENE && !"reverse".equals(key)) skip = "正在放别的声音，没有响";
        if (skip != null) { note(key, skip); return; }
        if ("lock".equals(key)) VehicleMonitor.getShared(app).acquireShortWakeLock(8000);
        play(key, null);
    }

    private static final String MUTE = "场景音量是 0，没有响";

    /** 安全带读不到时不知道什么时候系上，只响一次 */
    private boolean holding(String key) { return LASTING.contains(key) && !("belt".equals(key) && belted() == null); }

    /** @param why 空 = 车的状态触发的；试听之类写明原因，不看车的状态，只响一遍 */
    private void play(final String key, final String why) {
        final boolean hold = why == null && holding(key);
        final ExtPlayer.Job j = new ExtPlayer.Job(ExtPlayer.SCENE, key, name(key));
        j.busyWaitMs = 2500;          // 原厂的锁车提示可能正在响，等它响完
        if (hold) {
            if (loops(key)) j.rounds = 0;
            j.hold = new ExtPlayer.Hold() { @Override public boolean ok() { return logic.holds(key); } };
        }
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    ExtPlayer.get().play(j, source(key));
                    note(key, why == null ? "响过了" : why);
                } catch (IOException e) {
                    note(key, e.getMessage());
                }
            }
        }, "scene-" + key).start();
    }

    // ---------------------------------------------------------------- 在车里响

    private final ExecutorService cabin = Executors.newSingleThreadExecutor();
    private volatile int quiet = 0;
    private volatile String speaking = "";

    boolean inside(String key) { return INSIDE.contains(key) && !sp.getBoolean("scene_out_" + key, false); }
    /** 车里正在响的是哪个场景，没有就是空 */
    String speaking() { return speaking; }
    /** 车里的提醒马上停 */
    void hush() { quiet++; }

    private void speak(final String key, final String why) {
        final int turn = quiet;
        final boolean hold = why == null && holding(key), again = hold && loops(key);
        final LocalSpeaker.CancelCheck over = new LocalSpeaker.CancelCheck() {
            @Override public boolean isCancelled() { return turn != quiet || hold && !logic.holds(key); }
        };
        if (level() == 0) { note(key, MUTE); return; }
        cabin.execute(new Runnable() {
            @Override public void run() {
                /* 有人正对着车里的麦克风说话，等他说完，不然提醒会被一起播到车外 */
                for (int i = 0; i < 150 && TalkHost.get(app).micBusy() && !over.isCancelled(); i++) SystemClock.sleep(200);
                if (over.isCancelled()) return;
                Clip c = clip(key);
                byte[] pcm = Render.cabin(c, Render.gain(level()));
                speaking = key;
                try {
                    do {
                        LocalSpeaker.remind(app, pcm, c.rate, over);
                        for (int i = 0; again && i < 30 && !over.isCancelled(); i++) SystemClock.sleep(100);
                    } while (again && !over.isCancelled());
                } finally { speaking = ""; }
                note(key, why == null ? "在车里响过了" : why);
            }
        });
    }

    private void note(String key, String text) {
        lastKey = key;
        lastNote = text;
        lastAt = System.currentTimeMillis();
        Log.w(TAG, name(key) + "：" + text);
    }

    // ---------------------------------------------------------------- 声音

    private int level() { return sp.getInt("scene_level", 7); }
    private int lowAt() { return sp.getInt("scene_low_at", 20); }
    private boolean loops(String key) { return sp.getBoolean("scene_loop_" + key, LOOPED.contains(key)); }

    static String name(String key) {
        for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(key)) return NAMES[i];
        return key;
    }

    private static final int GAP_MS = 350;

    private Clip clip(String key) {
        Clip p = TalkHost.get(app).clipOf(sp.getString("scene_snd_" + key, "default"));
        return p != null && p.ms() > 0 ? p : standard(key);
    }

    /** 默认提示音。安全带、低电量光叮一声听不出是什么事，后面跟一句话 */
    Clip standard(String key) {
        Clip a = BuiltinSounds.scene(key), b = INSIDE.contains(key) ? Phrases.clip(app, key) : null;
        if (b == null) return a;
        synchronized (chimes) {
            Clip c = chimes.get(key + Phrases.who);
            if (c != null) return c;
            byte[] say = Rates.convert(b.pcm, b.rate, a.rate), all = Arrays.copyOf(a.pcm, a.pcm.length + say.length);
            System.arraycopy(say, 0, all, a.pcm.length, say.length);
            chimes.put(key + Phrases.who, c = new Clip(all, a.rate, true));
            return c;
        }
    }

    /** 这个场景要在车外放的声音。一直响的把几遍接成一段，少启动几次播放 */
    private ExtPlayer.Pcm source(String key) {
        final Clip c = clip(key);
        final int n = LASTING.contains(key) && loops(key) && c.ms() < 4000
                ? Math.max(1, 4000 / (c.ms() + GAP_MS)) : 0;
        return new ExtPlayer.Pcm() {
            @Override public int ms() { return n == 0 ? c.ms() : n * (c.ms() + GAP_MS); }
            @Override public byte[] get(int rate) {
                byte[] one = Render.out(c, Render.gain(level()), 1, rate);
                if (n == 0) return one;
                int step = one.length + rate * GAP_MS / 1000 * 2;
                byte[] all = new byte[n * step];
                for (int i = 0; i < n; i++) System.arraycopy(one, 0, all, i * step, one.length);
                return all;
            }
        };
    }

    private String sourceName(String key) {
        String n = TalkHost.get(app).nameOf(sp.getString("scene_snd_" + key, "default"));
        return n.length() > 0 ? n : "默认提示音";
    }

    Clip chime(String file) {
        synchronized (chimes) {
            Clip p = chimes.get(file);
            if (p == null) {
                try {
                    p = new Clip(Chimes.pcm(app, file), Chimes.RATE, false);
                    chimes.put(file, p);
                } catch (Exception e) {
                    Log.w(TAG, "提示音读不出来 " + file + ": " + e);
                }
            }
            return p;
        }
    }

    // ---------------------------------------------------------------- 页面

    JSONObject set(JSONObject b) {
        SharedPreferences.Editor e = sp.edit();
        if (b.has("level")) e.putInt("scene_level", Math.max(0, Math.min(10, b.optInt("level", 7))));
        String k = b.optString("key", "");
        if (b.has("on")) e.putBoolean("scene_on_" + k, b.optBoolean("on"));
        if (b.has("loop")) e.putBoolean("scene_loop_" + k, b.optBoolean("loop"));
        if (b.has("sound")) e.putString("scene_snd_" + k, b.optString("sound", "default"));
        if (b.has("out")) e.putBoolean("scene_out_" + k, b.optBoolean("out"));
        if (b.has("at")) e.putInt("scene_low_at", Math.max(5, Math.min(50, b.optInt("at", 20))));
        e.apply();
        logic.low = lowAt();
        if (k.equals(speaking) && (b.has("out") || b.has("on") && !b.optBoolean("on"))) hush();
        if (b.has("on") && !b.optBoolean("on")) {
            ExtPlayer.Job j = ExtPlayer.get().current();
            if (j != null && j.kind == ExtPlayer.SCENE && j.id.equals(k)) j.stop = true;
        }
        start();
        final String picked = (b.has("sound") || b.has("out")) && !inside(k) ? k : "";
        new Thread(new Runnable() {
            @Override public void run() {
                /* 真响的时候人多半不在屏幕前，所以挑的时候就提醒 */
                int ms = picked.length() == 0 ? 0 : clip(picked).ms();
                if (ms > TooLong.LIMIT_MS) TalkHost.get(app).warn("这段有 " + ms / 1000 + " 秒。响太久可能伤到车外喇叭，最好换一段短的");
                if (!TalkHost.isSandbox()) prepareAll();
            }
        }, "scene-prep").start();
        return json();
    }

    /** 音效被删掉了：用着它的场景换回默认提示音 */
    void forget(String soundId) {
        for (String k : KEYS) {
            if (!sp.getString("scene_snd_" + k, "").equals("lib:" + soundId)) continue;
            try { set(new JSONObject().put("key", k).put("sound", "default")); } catch (org.json.JSONException ignore) { }
        }
    }

    /** 恢复默认设置之后：锁车、解锁、倒车、安全带、低电量开着，其余关着 */
    void defaults() {
        SharedPreferences.Editor e = sp.edit();
        for (String k : new String[]{"lock", "unlock", "reverse", "belt", "low"}) e.putBoolean("scene_on_" + k, true);
        e.apply();
        logic.low = lowAt();
        start();
        VehicleMonitor.setFastPollRequested(true);
    }

    /** 最近一次场景音，诊断用 */
    String lastNote() { return lastKey.length() == 0 ? "还没响过" : lastKey + " " + lastNote + " " + new java.util.Date(lastAt); }

    JSONObject learn(JSONObject b) {
        String op = b.optString("op", "");
        String topic = SignalMatch.BELT.equals(b.optString("topic")) ? SignalMatch.BELT : SignalMatch.LOCK;
        if ("start".equals(op)) learn.start(topic);
        else if ("finish".equals(op)) learn.finish();
        else if ("cancel".equals(op)) learn.cancel();
        else if ("use".equals(op)) {
            SignalMatch.Hit h = learn.hit(b.optInt("index", 0));
            if (h != null) {
                String p = pre(learn.topic());
                Log.i(TAG, "按 " + h.key + " 判断" + (SignalMatch.BELT.equals(learn.topic()) ? "安全带" : "锁车"));
                sp.edit().putString(p + "_key", h.key).putString(p + "_lock", h.lock).putString(p + "_unlock", h.unlock).putBoolean(p + "_steady", h.seen > 5).apply();
                bind();
                learn.cancel();
            }
        } else if ("clear".equals(op)) {
            String p = pre(topic);
            sp.edit().remove(p + "_key").remove(p + "_lock").remove(p + "_unlock").remove(p + "_steady").apply();
            bind();
        }
        return json();
    }

    JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            o.put("level", level());
            o.put("last_key", lastKey);
            o.put("last_note", lastNote);
            o.put("last_at", lastAt);
            o.put("learn", learn.json());
            o.put("learned", new JSONObject().put("lock", lockSig != null).put("belt", beltSig != null));
            JSONArray a = new JSONArray();
            for (int i = 0; i < KEYS.length; i++) {
                String k = KEYS[i];
                String[] sig = signal(k);
                /* 读不到信号、也没开过的场景不列出来。挡位可能只是还没读到，照列；安全带和低电量总是列着，写明读不读得到 */
                if (sig[0].equals("no") && !sig[1].startsWith("还没") && !on(k) && !INSIDE.contains(k)) continue;
                a.put(new JSONObject().put("key", k).put("name", NAMES[i]).put("when", WHEN[i])
                        .put("on", on(k)).put("sound", sp.getString("scene_snd_" + k, "default"))
                        .put("sound_name", sourceName(k))
                        .put("loop", LASTING.contains(k) ? loops(k) : JSONObject.NULL)
                        .put("out", INSIDE.contains(k) ? !inside(k) : JSONObject.NULL).put("at", "low".equals(k) ? lowAt() : JSONObject.NULL)
                        .put("sig", sig[0]).put("sig_text", sig[1]));
            }
            o.put("list", a);
        } catch (Exception e) {
            Log.w(TAG, "状态出错: " + e);
        }
        return o;
    }

    /** 读电量要用户点一下允许，而且还没允许。系统里没有这项权限、或者不给第三方软件的，问了也没用 */
    boolean wantsEnergy() {
        if (!on("low") || VehicleMonitor.battery() >= 0 || app.checkSelfPermission(VehicleMonitor.ENERGY) == PackageManager.PERMISSION_GRANTED) return false;
        try {
            return (app.getPackageManager().getPermissionInfo(VehicleMonitor.ENERGY, 0).protectionLevel & PermissionInfo.PROTECTION_MASK_BASE) == PermissionInfo.PROTECTION_DANGEROUS;
        } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    /** {ok 读得到 / guess 换别的办法判断 / ask 要去允许 / no 读不到, 说明} */
    private String[] signal(String k) {
        if ("belt".equals(k)) {
            Boolean b = belted();
            String now = b == null ? "" : b ? "，现在系着" : "，现在没系";
            if (beltSig != null) return new String[]{"ok", "按识别到的信号判断：" + SignalWatch.label(beltSig.key) + (b == null ? "，还没收到过" : now)};
            return b != null ? new String[]{"ok", "能读到主驾的安全带" + now}
                    : new String[]{"guess", "读不到安全带，先改成每次开车头一回挂挡时提醒一次"};
        }
        if ("low".equals(k)) {
            int n = VehicleMonitor.battery();
            return n >= 0 ? new String[]{"ok", "能读到电量，现在 " + n + "%"} : wantsEnergy() ? new String[]{"ask", "车机还没允许读电量"} : new String[]{"no", "这台车读不到电量，暂时不会响"};
        }
        if ("lock".equals(k) || "unlock".equals(k)) {
            if (lockSig != null) return new String[]{"ok", "按识别到的信号触发：" + SignalWatch.label(lockSig.key)};
            if (VehicleMonitor.doorLocked() != null) return new String[]{"ok", "能读到车门锁"};
            return new String[]{"guess", "读不到车门锁，暂时按“停车断电后中控熄屏”判断"};
        }
        if ("charge".equals(k)) return VehicleMonitor.chargeConnected() != null
                ? new String[]{"ok", "能读到充电枪"} : new String[]{"no", "这台车读不到充电枪"};
        if ("door".equals(k)) return VehicleMonitor.doorOpen() != null
                ? new String[]{"ok", "能读到车门"} : new String[]{"no", "这台车读不到车门"};
        if ("hazard".equals(k)) return VehicleMonitor.hazard() != null
                ? new String[]{"ok", "能读到双闪"} : new String[]{"no", "这台车读不到双闪"};
        if ("start".equals(k) || "off".equals(k)) return VehicleMonitor.ignition() >= 0
                ? new String[]{"ok", "能读到电源状态"} : new String[]{"no", "这台车读不到电源状态"};
        if ("left".equals(k) || "right".equals(k)) return VehicleMonitor.turnState() >= 0
                ? new String[]{"ok", "能读到转向灯"} : new String[]{"no", "这台车读不到转向灯"};
        String g = VehicleMonitor.gearCanonical();
        return g.length() > 0 ? new String[]{"ok", "能读到挡位，现在是 " + g + " 挡"}
                : new String[]{"no", "还没读到挡位"};
    }
}
