package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 场景音：锁车、解锁、倒车等时刻，车外自动响一段自选的声音。
 *
 * 声音提前传到车外备好，触发时只发一条播放命令，锁车那一刻不用再传数据。
 * 正在喊话时不响；正在放音效时只有倒车提醒会插进来。
 */
final class Scenes implements VehicleMonitor.SignalListener {
    private static final String TAG = "Scenes";
    static final String[] KEYS = {"lock", "unlock", "reverse", "left", "right", "drive", "park", "start", "off", "neutral", "hazard", "door", "charge"};
    private static final String[] NAMES = {"锁车", "解锁", "倒车", "左转", "右转", "起步", "停车", "启动", "熄火", "空挡", "双闪", "开门", "充电"};
    private static final String[] WHEN = {
            "锁车时响一次", "解锁时响一次", "挂进 R 挡就响，退出立刻停",
            "30 km/h 以下打左转向灯时响，关灯就停", "30 km/h 以下打右转向灯时响，关灯就停",
            "从 P 挡挂到 D 挡时响一次", "挂回 P 挡时响一次", "车通电时响一次", "车断电时响一次",
            "挂进 N 挡时响一次", "打开双闪时响，关掉就停", "停着车开门时响一次，提醒后面来的人", "插上充电枪时响一次"
    };
    /** 条件一直在就可以一直响的 */
    private static final List<String> LASTING = Arrays.asList("reverse", "left", "right", "hazard");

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
    private SignalWatch lockWatch;
    private volatile String lockVal = "", unlockVal = "", lockLast = null;
    private volatile boolean started;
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
        bindLock();
    }

    /** 把开着的场景音提前传到车外备好 */
    void prepareAll() {
        for (String k : KEYS) {
            if (!on(k)) continue;
            try { ExtPlayer.get().prepare(source(k)); }
            catch (IOException e) { Log.w(TAG, "预备 " + k + " 失败: " + e.getMessage()); return; }
        }
    }

    // ---------------------------------------------------------------- 触发

    private void bindLock() {
        if (lockWatch != null) { lockWatch.stop(); lockWatch = null; }
        lockLast = null;
        String key = sp.getString("scene_sig_key", "");
        logic.explicitLock = key.length() > 0;
        if (key.length() == 0) return;
        lockVal = sp.getString("scene_sig_lock", "");
        unlockVal = sp.getString("scene_sig_unlock", "");
        final boolean steady = sp.getBoolean("scene_sig_steady", false);
        lockWatch = new SignalWatch(app, key, new SignalWatch.Sink() {
            @Override public void on(String k, String v) {
                boolean first = lockLast == null;
                boolean changed = !v.equals(lockLast);
                lockLast = v;
                /* 只在发生时才打的日志，第一条就算；属性和反复打印的日志，第一个读数是原来的状态，不算 */
                if (!changed || (first && (steady || k.startsWith("prop:") || "screen".equals(k)))) return;
                if (v.equals(lockVal)) fire(logic.lock(true, System.currentTimeMillis()));
                else if (v.equals(unlockVal)) fire(logic.lock(false, System.currentTimeMillis()));
            }
        });
        lockWatch.start();
    }

    @Override public void onVehicleSignalUpdated() { look(); }
    @Override public void onScreenInteractiveChanged(boolean on) { look(); }

    private void look() {
        SceneLogic.Snap s = new SceneLogic.Snap();
        s.gear = VehicleMonitor.gearCanonical();
        s.kmh = Math.max(0, VehicleMonitor.speedKmh());
        s.ignition = VehicleMonitor.ignition();
        s.locked = VehicleMonitor.doorLocked();
        s.door = VehicleMonitor.doorOpen();
        s.turn = VehicleMonitor.turnState();
        s.hazard = VehicleMonitor.hazard();
        s.fresh = android.os.SystemClock.elapsedRealtime() < 180000;
        s.charge = VehicleMonitor.chargeConnected();
        s.screen = VehicleMonitor.isScreenInteractive();
        s.now = System.currentTimeMillis();
        /* 车开走过，上一次锁车就翻篇了。锁车时车外日志可能断过，不清掉的话下次锁车会被当成重复的 */
        if (s.kmh > 5 && sp.getString("scene_sig_key", "").startsWith("log:")) lockLast = null;
        fire(logic.step(s));
    }

    private void fire(final String key) {
        if (key == null || !on(key)) return;
        String skip = null;
        ExtPlayer.Job cur = ExtPlayer.get().current();
        if (BallTalk.isLive()) skip = "正在喊话，没有响";
        else if (level() == 0) skip = "场景音量是 0，没有响";
        else if (cur != null && cur.kind != ExtPlayer.SCENE && !"reverse".equals(key)) skip = "正在放别的声音，没有响";
        if (skip != null) { note(key, skip); return; }
        if ("lock".equals(key)) VehicleMonitor.getShared(app).acquireShortWakeLock(8000);
        play(key, false);
    }

    /** @param manual 手动试听：不受档位限制，只响一遍 */
    private void play(final String key, final boolean manual) {
        final boolean hold = !manual && LASTING.contains(key);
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
                    note(key, manual ? "试听完成" : "响过了");
                } catch (IOException e) {
                    note(key, e.getMessage());
                }
            }
        }, "scene-" + key).start();
    }

    private void note(String key, String text) {
        lastKey = key;
        lastNote = text;
        lastAt = System.currentTimeMillis();
        Log.w(TAG, name(key) + "：" + text);
    }

    // ---------------------------------------------------------------- 声音

    private int level() { return sp.getInt("scene_level", 7); }
    private boolean loops(String key) { return sp.getBoolean("scene_loop_" + key, true); }

    static String name(String key) {
        for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(key)) return NAMES[i];
        return key;
    }

    private static final int GAP_MS = 350;

    /** 这个场景要放的声音。一直响的把几遍接成一段，少启动几次播放 */
    private ExtPlayer.Pcm source(String key) {
        Clip p = TalkHost.get(app).clipOf(sp.getString("scene_snd_" + key, "default"));
        final Clip c = p != null && p.ms() > 0 ? p : BuiltinSounds.scene(key);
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
        e.apply();
        if (b.has("on") && !b.optBoolean("on")) {
            ExtPlayer.Job j = ExtPlayer.get().current();
            if (j != null && j.kind == ExtPlayer.SCENE && j.id.equals(k)) j.stop = true;
        }
        start();
        if (!TalkHost.isSandbox()) new Thread(new Runnable() {
            @Override public void run() { prepareAll(); }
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

    /** 恢复默认设置之后：锁车、解锁、倒车开着，其余关着 */
    void defaults() {
        sp.edit().putBoolean("scene_on_lock", true).putBoolean("scene_on_unlock", true).putBoolean("scene_on_reverse", true).apply();
        start();
        VehicleMonitor.setFastPollRequested(true);
    }

    /** 最近一次场景音，诊断用 */
    String lastNote() { return lastKey.length() == 0 ? "还没响过" : lastKey + " " + lastNote + " " + new java.util.Date(lastAt); }

    void test(String key) { play(key, true); }

    JSONObject learn(JSONObject b) {
        String op = b.optString("op", "");
        if ("start".equals(op)) learn.start();
        else if ("finish".equals(op)) learn.finish();
        else if ("cancel".equals(op)) learn.cancel();
        else if ("use".equals(op)) {
            SignalMatch.Hit h = learn.hit(b.optInt("index", 0));
            if (h != null) {
                sp.edit().putString("scene_sig_key", h.key).putString("scene_sig_lock", h.lock)
                        .putString("scene_sig_unlock", h.unlock).putBoolean("scene_sig_steady", h.seen > 5).apply();
                bindLock();
                learn.cancel();
            }
        } else if ("clear".equals(op)) {
            sp.edit().remove("scene_sig_key").remove("scene_sig_lock").remove("scene_sig_unlock").remove("scene_sig_steady").apply();
            bindLock();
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
            o.put("learned", sp.getString("scene_sig_key", "").length() > 0);
            JSONArray a = new JSONArray();
            for (int i = 0; i < KEYS.length; i++) {
                String k = KEYS[i];
                String[] sig = signal(k);
                /* 读不到信号、也没开过的场景不列出来。挡位可能只是还没读到，照列 */
                if (sig[0].equals("no") && !sig[1].startsWith("还没") && !on(k)) continue;
                a.put(new JSONObject().put("key", k).put("name", NAMES[i]).put("when", WHEN[i])
                        .put("on", on(k)).put("sound", sp.getString("scene_snd_" + k, "default"))
                        .put("sound_name", sourceName(k))
                        .put("loop", LASTING.contains(k) ? loops(k) : JSONObject.NULL)
                        .put("sig", sig[0]).put("sig_text", sig[1]));
            }
            o.put("list", a);
        } catch (Exception e) {
            Log.w(TAG, "状态出错: " + e);
        }
        return o;
    }

    /** {ok / guess / no, 说明} */
    private String[] signal(String k) {
        if ("lock".equals(k) || "unlock".equals(k)) {
            String key = sp.getString("scene_sig_key", "");
            if (key.length() > 0) return new String[]{"ok", "按识别到的信号触发：" + SignalWatch.label(key)};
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
