package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.PowerManager;
import android.os.Process;
import android.os.SystemClock;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;

/**
 * 声浪：一台假想的发动机，踩多少油门响多少。声音由 {@link Roar} 现算，仪表看的也是它的转速。
 *   车里：直接给车内音响，踩下去几十毫秒就响。不抢音频焦点，可以和歌一起放；
 *   车外：换成喇叭放得出的样子（{@link Horn}），走低延迟那条路（{@link Flow}），晚半秒左右。
 * 一次只响一边。屏幕上的油门要停着车才能用，开着车只能跟着真的车速走，也只在车里响。
 */
final class Howl {
    private static final String TAG = "Howl", KEY = "rev";
    private static final int RATE = Roar.RATE, PART = RATE / 200;
    /** 页面这么久没来问，就当松开了油门 */
    private static final int GONE_MS = 400;
    /** 跟着车速时，停着不动这么久就关掉 */
    private static final int PARKED_MS = 180000;
    static final String DRIVING = "行驶中只能用「跟随车速」";

    private static volatile Howl I;
    static Howl get(Context c) {
        synchronized (Howl.class) {
            if (I == null) I = new Howl(c.getApplicationContext());
            return I;
        }
    }

    private final Context app;
    private final SharedPreferences sp;
    private final AudioManager am;
    private final PowerManager pm;
    private volatile Roar roar;
    private volatile Thread player;
    private volatile boolean out;
    private volatile long touched, still;
    private volatile Far road;
    /** 有人在说话、在打电话，先不出声 */
    private volatile boolean hush;
    private int room;

    // ---- 设置
    private volatile String car = Engines.FIRST, look = "";
    private volatile int mode = Revs.AUTO, eager = 1, pipe = 1, pops = 1, turbo = 1, echo = 0, vol = 7, volOut = 5;

    private Howl(Context c) {
        app = c;
        sp = c.getSharedPreferences("cartalk", Context.MODE_PRIVATE);
        am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        load();
    }

    void load() {
        JSONObject o;
        try { o = new JSONObject(sp.getString(KEY, "{}")); } catch (JSONException e) { o = new JSONObject(); }
        car = Engines.of(o.optString("car")).id;
        look = o.optString("look");
        mode = in(o.optInt("mode", Revs.AUTO), 3);
        if (mode == Revs.NEUTRAL && !o.has("v")) mode = Revs.AUTO;          // 1.10.2 默认是空挡，车速一直是 0；改成自动，再选空挡就留着
        eager = in(o.optInt("eager", 1), 2);
        pipe = in(o.optInt("pipe", 1), 2);
        pops = in(o.optInt("pops", 1), 2);
        turbo = in(o.optInt("turbo", 1), 2);
        echo = in(o.optInt("echo"), 2);
        vol = in(o.optInt("vol", 7), 10);
        volOut = in(o.optInt("volOut", 5), 10);
    }
    private static int in(int v, int most) { return Math.max(0, Math.min(most, v)); }

    private JSONObject set() throws JSONException {
        return new JSONObject().put("car", car).put("look", look).put("mode", mode).put("eager", eager).put("pipe", pipe).put("pops", pops).put("turbo", turbo).put("echo", echo).put("vol", vol).put("volOut", volOut);
    }

    /** 记下来。v 是给 load 看的：1.10.2 没有这一项 */
    private void keep() throws JSONException { sp.edit().putString(KEY, set().put("v", 1).toString()).apply(); }

    // ---------------------------------------------------------------- 给界面用

    boolean on() { return player != null; }
    /** 正在车外响 */
    boolean outside() { return player != null && out; }
    /** 车外已经接通，正往外放 */
    boolean loud() { Far f = road; return outside() && f != null && f.talk != null; }
    boolean follow() { return mode == Revs.FOLLOW; }
    String title() { return Engines.of(car).name; }

    /** op: start 点火 / stop 熄火 / gear 升降挡 / set 改设置 / 空 = 只看 */
    JSONObject call(JSONObject b) throws JSONException {
        String op = b.optString("op"), why = "";
        if (op.equals("start")) why = start();
        else if (op.equals("stop")) stop();
        else if (op.equals("gear")) shift(b.optInt("d") > 0 ? 1 : -1);
        else if (op.equals("set")) why = set(b);
        JSONObject o = why.length() > 0 ? TalkHost.errObj(why) : TalkHost.ok();
        o.put("rev", json());
        if (b.optBoolean("list")) o.put("cars", cars());
        return o;
    }

    JSONObject json() throws JSONException {
        Far f = road;
        return set().put("on", on()).put("out", out).put("name", title()).put("lag", f == null ? 0 : f.late()).put("ready", f == null || f.talk != null).put("testing", f != null && f.talk == null && MusicEngine.get(app).trying())
                .put("speed", Scenes.get(app).car().pace() >= 0).put("locked", TalkHost.get(app).driving())
                .put("reads", new JSONObject().put("brake", Scenes.get(app).car().tells("brake")).put("gear", Scenes.get(app).car().tells("gear") || lever() > 0));
    }
    /** 升挡、降挡。空挡、自动时按了就是要自己换，改成手动 */
    private void shift(int d) throws JSONException {
        Roar r = roar;
        if (r == null || player == null || mode == Revs.FOLLOW) return;
        if (mode != Revs.MANUAL) {
            mode = Revs.MANUAL;
            keep();
            apply();
        }
        r.revs.paddle(d);
    }
    /** 车上的挡杆：0 不知道，1 P，2 R，3 N，4 D */
    private int lever() {
        CarState c = Scenes.get(app).car();
        int i = "PRND".indexOf(c.gear().isEmpty() ? "?" : c.gear()) + 1;
        return i > 0 ? i : c.cog() == CarLog.BACK ? 2 : 0;
    }
    private static JSONArray cars() throws JSONException {
        JSONArray a = new JSONArray();
        for (Motor m : Engines.ALL) a.put(new JSONObject().put("id", m.id).put("name", m.name).put("group", m.group).put("brief", m.brief)
                .put("idle", m.idle).put("red", m.red).put("cut", m.cut).put("gears", m.top.length).put("fast", Math.round(m.top[m.top.length - 1])).put("turbo", m.turbo > 0 ? 1 : 0).put("blower", m.blower > 0 ? 1 : 0).put("hum", m.hum != null ? 1 : 0));
        return a;
    }

    /**
     * 页面每画一帧来问一次，顺便说油门、刹车踩了多少（0~1000）。
     * 返回「状态|转速|车速×10|挡位|进气|涡轮|标记|放炮几次|油门|刹车|挡杆」。标记：1 断油 2 换挡 4 弹射 16 不出声。
     * 油门、刹车是百分之几，刹车 -1 = 车上读不到；挡杆只有跟着车速时才有：0 不知道，1 P，2 R，3 N，4 D
     */
    String touch(int gas, int brake) {
        long t = SystemClock.elapsedRealtime();
        if (player != null && t - touched < 1000) { frames++; drew += t - touched; }
        touched = t;
        Roar r = roar;
        if (r == null || player == null) return "0|0|0|0|0|0|0|0|0|0|0";
        Revs v = r.revs;
        boolean own = mode != Revs.FOLLOW;
        if (own) { v.gas = gas / 1000.0; v.brake = brake / 1000.0; }
        int f = (v.cutting ? 1 : 0) | (v.shifting ? 2 : 0) | (v.launching ? 4 : 0) | (hush ? 16 : 0);
        return v.state + "|" + Math.round(v.rpm) + "|" + Math.round(v.kmh * 10) + "|" + v.gear + "|" + Math.round(v.load * 100) + "|" + Math.round(v.boost * 100) + "|" + f + "|" + v.shots
                + "|" + Math.round((own ? v.gas : v.est) * 100) + "|" + (own ? Math.round(v.brake * 100) : v.foot * (v.foot > 0 ? 100 : 1)) + "|" + (own ? 0 : v.lever);
    }

    /** 仪表画了几帧、画了多久。车上画得顺不顺，看记录就知道 */
    private volatile int frames;
    private volatile long drew;
    private void drawn() {
        if (drew > 3000) Log.w(TAG, "仪表 " + (look.isEmpty() ? "默认" : look) + " 每秒画 " + frames * 1000L / drew + " 帧");
        frames = 0;
        drew = 0;
    }

    private String set(JSONObject b) throws JSONException {
        boolean wide = b.optBoolean("out", out);
        int m = in(b.optInt("mode", mode), 3);
        if (b.has("mode") && m == Revs.FOLLOW) {
            if (Scenes.get(app).car().pace() < 0) return "这款车读不到实时车速";
            if (!b.has("out")) wide = false;
        }
        if (m == Revs.FOLLOW && out) wide = false;              // 车外响着的时候改成跟随车速：换回车内
        if (wide || b.has("mode")) Scenes.get(app).start();     // 场景全关着的话，还没在听车的信号，不知道是不是在开
        if (wide && !out) {
            if (!b.optBoolean("sure")) return "车外播放可能损伤喇叭，需要确认后打开";
            if (TalkHost.isSandbox()) return TalkHost.muted();
            if (TalkHost.get(app).driving()) return "停车后才能在车外播放";
            if (m == Revs.FOLLOW) return "「跟随车速」只能在车内播放";
            long rest = Fuse.restOpen(Fuse.now());
            if (rest > 0) return Fuse.later(rest);
        }
        if (b.has("volOut")) TalkHost.get(app).hot(volOut, b.optInt("volOut"));
        String was = car;
        car = Engines.of(b.optString("car", car)).id;
        if (b.has("look") && !look.equals(b.optString("look"))) drawn();
        look = b.optString("look", look);
        mode = m;
        eager = in(b.optInt("eager", eager), 2);
        pipe = in(b.optInt("pipe", pipe), 2);
        pops = in(b.optInt("pops", pops), 2);
        turbo = in(b.optInt("turbo", turbo), 2);
        echo = in(b.optInt("echo", echo), 2);
        vol = in(b.optInt("vol", vol), 10);
        volOut = in(b.optInt("volOut", volOut), 10);
        keep();
        still = SystemClock.elapsedRealtime();
        out = wide;
        if (out && player == null) MusicEngine.get(app).warm();          // 低延迟先试着，点火时多半试好了
        Roar r = roar;
        if (r != null && !was.equals(car) && player != null) {
            Roar n = new Roar(Engines.of(car));
            n.revs.like(r.revs);
            roar = n;
        }
        apply();
        return "";
    }
    private void apply() {
        Roar r = roar;
        if (r == null) return;
        r.pipe = pipe;
        r.pops = pops;
        r.turbo = turbo;
        r.room = echo;
        r.revs.mode = mode;
        r.revs.eager = eager;
    }

    // ---------------------------------------------------------------- 点火、熄火

    private synchronized String start() {
        Scenes.get(app).start();
        if (mode != Revs.FOLLOW && TalkHost.get(app).driving()) return DRIVING;
        if (out) {
            if (TalkHost.isSandbox()) out = false;
            long rest = out ? Fuse.restOpen(Fuse.now()) : 0;
            if (rest > 0) return Fuse.later(rest);
        }
        if (mode == Revs.FOLLOW) out = false;
        touched = still = SystemClock.elapsedRealtime();
        Roar r = roar;
        if (r == null || player == null || !r.m.id.equals(car)) roar = r = new Roar(Engines.of(car));
        apply();
        r.revs.ignite();
        if (player == null) {
            Thread t = new Thread(new Runnable() { @Override public void run() { play(); } }, "howl");
            player = t;
            t.start();
            Log.did("声浪", title() + (out ? "，车外" : "，车内"));
        }
        TalkHost.get(app).watch();
        return "";
    }

    /** 熄火。转速掉到底就不响了 */
    void stop() { Roar r = roar; if (r != null) r.revs.kill(); }

    private void stop(String why) {
        stop();
        if (why.length() > 0) TalkHost.get(app).warn(why);
    }

    /** 界面不在前面了：没有人踩油门，关掉。跟着车速的接着响 */
    void away() { if (on() && mode != Revs.FOLLOW) stop(); }

    /** 车外要放别的了，马上把喇叭让出来 */
    static void free() {
        Howl h = I;
        if (h == null || !h.outside()) return;
        Thread t = h.player;
        h.player = null;
        if (t != null && t != Thread.currentThread()) try { t.join(3000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    // ---------------------------------------------------------------- 一直算，一直放

    private Roar now, was;
    private double fade, level;
    private int parts;
    private final float[] l2 = new float[PART], r2 = new float[PART];

    private void play() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        now = was = null;
        level = 0;
        try {
            while (player == Thread.currentThread()) if (out) far(); else near();
        } catch (Exception e) {
            Log.w(TAG, "声浪放不了: " + e);
            if (player == Thread.currentThread()) TalkHost.get(app).notice(TalkHost.plain(e, "声浪放不出来，请重试"));
        } finally {
            drawn();
            if (player == Thread.currentThread()) player = null;
        }
    }

    /** 下一小段，PART 个采样 */
    private void part(float[] l, float[] r, double gain) {
        Roar x = roar;
        if (now != x) { was = now; now = x; fade = 0; }
        Revs v = x.revs;
        if (mode == Revs.FOLLOW) {
            CarState c = Scenes.get(app).car();
            v.road = c.pace();
            v.foot = c.foot();
            v.real = c.cog() == CarLog.BACK ? 0 : Math.max(0, c.cog());
            if (parts++ % 10 == 0) v.lever = lever();
        }
        else if (SystemClock.elapsedRealtime() - touched > GONE_MS) v.gas = v.brake = 0;
        x.render(l, r, PART);
        /* 换了一台：旧的收小，新的放大，不会「哒」一声 */
        if (was != null) {
            was.render(l2, r2, PART);
            for (int i = 0; i < PART; i++) {
                double f = Math.min(1, fade + i / (RATE * 0.12)), g = 1 - f;
                l[i] = (float) (l[i] * f + l2[i] * g);
                r[i] = (float) (r[i] * f + r2[i] * g);
            }
            fade += PART / (RATE * 0.12);
            if (fade >= 1) was = null;
        }
        double to = hush ? 0 : gain;
        for (int i = 0; i < PART; i++) {
            level += (to - level) * 0.0008;
            l[i] *= level;
            r[i] *= level;
        }
    }

    private long looked, moved, ended;

    /** 每四分之一秒看一眼：该不该停。@return false = 放完了 */
    private boolean look() {
        long t = SystemClock.elapsedRealtime();
        if (t - looked < 250) return true;
        looked = t;
        TalkHost h = TalkHost.get(app);
        CarState c = Scenes.get(app).car();
        Revs v = roar.revs;
        hush = h.micBusy() || am.getMode() != AudioManager.MODE_NORMAL;
        if (v.off()) {
            if (ended == 0) ended = t;
            return v.rpm > 1 || t - ended < 700 || !quit();
        }
        ended = 0;
        if (c.pace() > 0) moved = t;
        if (mode == Revs.FOLLOW && (c.ignition() == 1 || !pm.isInteractive() && c.ignition() < 0)) stop();          // 车断电了，别让车机一直醒着
        else if (mode != Revs.FOLLOW && h.driving()) stop(DRIVING + "，已熄火");
        else if (mode == Revs.FOLLOW && t - Math.max(moved, still) > PARKED_MS) stop();
        return true;
    }

    /** 真的停下来。和点火错开：正好又按了启动，就接着转 */
    private synchronized boolean quit() {
        if (player != Thread.currentThread()) return true;
        if (!roar.revs.off()) return false;
        player = null;
        return true;
    }

    // ---------------------------------------------------------------- 车里

    private AudioTrack speaker() {
        int min = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                .setBufferSizeInBytes(Math.max(min, RATE * 4 / 5)).setTransferMode(AudioTrack.MODE_STREAM)
                .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY).build();
        /* 从 20 毫秒试起，断了就加，够用的数记着 */
        if (room == 0) room = Math.max(RATE / 50, sp.getInt("rev_room", 0));
        t.setBufferSizeInFrames(room);
        t.play();
        return t;
    }

    private void near() throws IOException {
        float[] l = new float[PART], r = new float[PART];
        short[] b = new short[PART * 2];
        int under = 0, bad = 0, first = room;
        long wrote = 0;
        AudioTrack t = speaker();
        try {
            while (player == Thread.currentThread() && !out) {
                if (!look()) break;
                part(l, r, SingFx.song(vol));
                for (int i = 0; i < PART; i++) { b[i * 2] = (short) (l[i] * 32000); b[i * 2 + 1] = (short) (r[i] * 32000); }
                if (t.write(b, 0, b.length) < 0) {              // 换了输出设备之类的，重开一个
                    if (++bad > 5) throw new IOException("车内音响打不开");
                    t.release();
                    SystemClock.sleep(200);
                    t = speaker();
                    wrote = under = 0;
                    continue;
                }
                wrote += PART;
                if (wrote % (PART * 50) != 0) continue;
                int more = t.getUnderrunCount() - under;
                if (more > 0 && wrote > RATE / 2) t.setBufferSizeInFrames(room = Math.min(t.getBufferCapacityInFrames(), room + RATE / 100 * Math.min(4, more)));
                under += more;
            }
        } finally {
            t.release();
            if (room != first && room > 0) sp.edit().putInt("rev_room", room).apply();
            Log.w(TAG, "车内放了 " + wrote / RATE + " 秒，缓冲 " + room + "，断过 " + under + " 次");
        }
    }

    // ---------------------------------------------------------------- 车外

    private void far() throws IOException {
        float[] l = new float[PART], r = new float[PART];
        Horn horn = new Horn();
        byte[] block = new byte[QnxClient.BLOCK], b;
        int have = 0;
        TalkHost.get(app).clear();
        ExtPlayer.get().stop(400);
        TalkHost.get(app).watch();
        Far f = road = new Far(MusicEngine.get(app));
        long due = SystemClock.elapsedRealtime();
        boolean done = false;
        try {
            while (player == Thread.currentThread() && out && !TalkHost.isSandbox()) {
                if (!look()) { done = true; break; }
                if (f.bad) throw new IOException("连不上车外喇叭");
                if (Fuse.heat(Fuse.now()) >= Fuse.LOOP_MS) { stop(Fuse.HOT); player = null; break; }
                part(l, r, 1);
                b = horn.feed(l, r, PART, Render.gain(volOut));
                for (int i = 0; i < b.length; ) {
                    int n = Math.min(b.length - i, block.length - have);
                    System.arraycopy(b, i, block, have, n);
                    i += n;
                    have += n;
                    if (have == block.length) { f.push(block); block = new byte[QnxClient.BLOCK]; have = 0; }
                }
                due += PART * 1000 / RATE;
                long t = SystemClock.elapsedRealtime();
                if (due > t) SystemClock.sleep(due - t); else if (t - due > 300) due = t;
            }
            if (TalkHost.isSandbox() && player == Thread.currentThread()) player = null;          // 换到演练模式了
        } finally {
            road = null;
            f.close(!done);
        }
    }

    /** 去车外的路。接通要一会儿，这中间的不攒，攒了就一直晚 */
    static final class Far {
        private static final byte[] END = new byte[0];
        private final ArrayBlockingQueue<byte[]> q = new ArrayBlockingQueue<byte[]>(24);
        private final Thread t;
        private final MusicEngine music;
        volatile LiveTalk talk;
        volatile boolean bad, drop, over;

        Far(MusicEngine m) {
            music = m;
            t = new Thread(new Runnable() { @Override public void run() { carry(); } }, "howl-far");
            t.start();
        }
        void push(byte[] pcm) { if (talk != null && !q.offer(pcm)) q.clear(); }
        int late() { LiveTalk x = talk; int ms = x == null ? 0 : x.lateness(); return ms > 0 ? ms : 1200; }
        /** @param now 不是熄火以后自己停的：没放的不要了 */
        void close(boolean now) {
            drop = now;
            over = true;
            q.clear();
            q.offer(END);
            try { t.join(6000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        }

        private void carry() {
            music.settle(this);
            if (over) return;
            LiveTalk x = new LiveTalk(true, true);
            x.latest = true;
            try {
                x.start();
                x.rouse(ExtPlayer.get().humReady());
                talk = x;
                for (byte[] b; (b = q.take()) != END; ) x.push(b, Horn.RATE, LiveTalk.heard(b));
            } catch (Exception e) {
                Log.w(TAG, "往车外放断了: " + e.getMessage());
                bad = true;
            } finally { x.stop(drop); }
        }
    }
}
