package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;

import com.car.talk.link.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.Locale;

/**
 * 量一量车外喇叭要多久才醒（为什么要叫醒见 {@link Outside}）。
 *
 * 车外放一声沙沙声，车里的麦克风听着。沙沙声的波形我们都知道，对着波形一段段找，从哪一刻起听得到，
 * 前面缺掉的就是它醒过来要的时间。然后歇几秒，前面垫上那段听不见的低音再放一次，看开头还缺不缺。
 */
final class Tune {
    private static final String TAG = "Tune";
    private static final int R = 8000;
    /** 第一声要长过喇叭醒来的时间，后面还得剩一段够用来对波形 */
    private static final int LONG = R * 26 / 10, SHORT = R * 16 / 10;

    /** 正在做什么，空 = 没在量；上次量的结果 */
    private static volatile String step = "";
    private static volatile String said = "";
    private static volatile boolean stop;

    private Tune() {}

    static JSONObject json(SharedPreferences sp) throws Exception {
        return new JSONObject().put("ms", Outside.wakeMs).put("step", step).put("said", said.length() > 0 ? said : sp.getString("wake_said", ""));
    }

    static void cancel() { stop = true; }
    static void forget() { said = ""; }

    static synchronized String start(final Context app, final SharedPreferences sp) {
        if (step.length() > 0) return "";
        if (TalkHost.isSandbox()) return "现在是演练，声音只在车里放。先切回车外";
        if (BallTalk.isLive() || ExtPlayer.get().busy()) return "正在放别的声音，等它放完";
        stop = false;
        said = "";
        step = "先安静几秒…";
        new Thread(new Runnable() {
            @Override public void run() {
                String r;
                try { r = measure(sp); }
                catch (Exception e) {
                    Log.w(TAG, "没量成: " + e);
                    r = stop ? "" : TalkHost.plain(e, "没量成，再试一次");
                }
                said = r;
                if (r.length() > 0) Log.w(TAG, r);
                sp.edit().putString("wake_said", r).apply();
                step = "";
                TalkHost.get(app).standby();        // 场景音前面垫的长短变了，重新传一遍
            }
        }, "tune").start();
        return "";
    }

    private static String measure(SharedPreferences sp) throws Exception {
        final double[] hiss = TuneCalc.hiss(LONG);
        final Ear ear = new Ear();
        try {
            quiet(4500);
            step = "放第一声，听它从哪里开始响…";
            double[] how = new double[2];
            int cut = listen(ear, hiss, 0, how);
            String loud = String.format(Locale.US, "传回来 %.0f dB，对得上 %.0f%%", how[1], how[0] * 100);
            Log.w(TAG, "第一声：开头缺 " + cut + "ms，" + loud);
            if (cut < 0) return "麦克风没听清车外的声音。找个安静的地方，车窗开一条缝再量";
            if (cut < 80) {
                keep(sp, 0, false);
                return "车外喇叭一放就响，开头没有缺，不用提前叫醒，已经关掉了。要是说话开头还是会少，请把日志发给我们";
            }
            int want = Math.min(Outside.WAKE_MAX, (cut + 199) / 50 * 50);
            double[] brief = Arrays.copyOf(hiss, SHORT);
            String sec = String.format(Locale.US, "%.1f", cut / 1000.0);
            for (int way = 0; way < 2; way++) {
                quiet(5000);
                step = way == 0 ? "垫上听不见的低音，再放一声…" : "低音叫不醒，换成很轻的沙沙声再试…";
                keep(sp, want, way == 1);
                int left = listen(ear, brief, want, how);
                Log.w(TAG, (way == 0 ? "垫低音" : "垫轻轻的沙沙声") + " " + want + "ms：开头缺 " + left + "ms");
                if (left >= 0 && left < 80) {
                    return "喇叭要 " + sec + " 秒才醒，这就是开头听不见的原因。已经设成提前 " + String.format(Locale.US, "%.2f", want / 1000.0) + " 秒叫醒，量过了，开头不再缺"
                            + (way == 1 ? "（这台车要用很轻的沙沙声才叫得醒，车外会听到一点）" : "");
                }
            }
            keep(sp, want, false);
            return "喇叭要 " + sec + " 秒才醒，可是提前垫声音还是会缺开头。请把日志发给我们";
        } finally {
            ear.close();
        }
    }

    private static void keep(SharedPreferences sp, int ms, boolean hiss) {
        Outside.wakeMs = ms;
        Outside.hiss = hiss;
        sp.edit().putInt("wake_ms", ms).putBoolean("wake_hiss", hiss).apply();
    }

    /** 等车外安静够久，让喇叭真的歇下来 */
    private static void quiet(long ms) throws Exception {
        for (long end = System.currentTimeMillis() + ms; System.currentTimeMillis() < end; Thread.sleep(50)) alive();
    }

    private static void alive() throws Exception {
        if (stop || BallTalk.isLive()) { stop = true; throw new Exception("停了"); }
    }

    /** 放一声，返回开头缺了多少毫秒；没听清返回 -1 */
    private static int listen(Ear ear, final double[] y, int lead, double[] how) throws Exception {
        final byte[] pcm = Rates.bytes(y);
        ExtPlayer.Job j = new ExtPlayer.Job(ExtPlayer.CLIP, "tune", "量一量");
        j.force = lead;
        j.busyWaitMs = 2500;
        ExtPlayer.get().play(j, new ExtPlayer.Pcm() {
            @Override public int ms() { return pcm.length / 16; }
            @Override public byte[] get(int rate) { return Rates.convert(pcm, R, rate); }
        });
        alive();
        if (j.stop) { stop = true; throw new Exception("停了"); }
        Thread.sleep(500);
        ear.check();
        return TuneCalc.missing(ear.heard(), y, (int) ((j.startAt - ear.startMs()) * R / 1000), how);
    }

    /** 一直开着的麦克风 */
    private static final class Ear implements Runnable {
        private final CarMic mic = new CarMic();
        private final ByteArrayOutputStream all = new ByteArrayOutputStream();
        private final Thread t = new Thread(this, "tune-ear");
        private volatile boolean off;
        private volatile Exception bad;
        private volatile long nano0;
        private long frames;

        Ear() throws Exception { t.start(); }

        @Override public void run() {
            byte[] b = new byte[Mic.RATE / 50 * 2];
            try {
                while (!off) {
                    int n = mic.read(b);
                    if (n <= 0) continue;
                    synchronized (all) { all.write(b, 0, n); frames += n / 2; }
                    nano0 = mic.nano(0, frames);
                }
            } catch (Exception e) { bad = e; }
            finally { mic.close(); }
        }

        void check() throws Exception { if (bad != null) throw bad; }
        double[] heard() {
            byte[] b;
            synchronized (all) { b = all.toByteArray(); }
            return Rates.doubles(TalkHost.resample(b, Mic.RATE, R));
        }
        /** 第一个采样进麦克风的时刻，和 System.currentTimeMillis() 同一个钟 */
        long startMs() { return System.currentTimeMillis() - (System.nanoTime() - nano0) / 1000000; }
        void close() { off = true; }
    }
}
