package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 试车：一刻钟里，每认出一个动作就念出来（「听到，锁车」），人站在车外、屏幕黑着，也知道认没认出来。
 * 同时开着黑匣子，把车外系统的日志存下来，没认出来的可以拿去分析。
 */
final class Trial implements LogTail.Sink {
    static final long LONG_MS = 900000;

    private final Context app;
    private final SignalLearn.Voice voice;
    private final ExecutorService mouth = Executors.newSingleThreadExecutor();
    private final AtomicInteger waiting = new AtomicInteger();
    private volatile long until;
    private volatile int turn;
    private volatile BlackBox box;
    private LogTail tail;

    Trial(Context c, SignalLearn.Voice voice) {
        app = c;
        this.voice = voice;
    }

    boolean on() { return until > now(); }

    synchronized void start() {
        if (on()) return;
        final int me = ++turn;
        until = now() + LONG_MS;
        box = new BlackBox(BlackBox.TRIAL, "试车");
        tail = new LogTail("", "", 0, true, this);
        tail.start();
        VehicleMonitor.getShared(app).acquireShortWakeLock(LONG_MS);      // 锁了车也别睡着
        Log.i("Trial", "试车开始");
        say("trial", null);
        new Thread(new Runnable() {
            @Override public void run() {
                while (me == turn && on()) try { Thread.sleep(500); } catch (InterruptedException e) { return; }
                if (me == turn) stop();
            }
        }, "trial").start();
    }

    synchronized void stop() {
        if (tail == null) return;
        turn++;
        until = 0;
        tail.stop();
        tail = null;
        box.mark("试车结束，一共 " + box.count() + " 行");
        box.close();
        VehicleMonitor.getShared(app).letSleep();
        Log.i("Trial", "试车结束");
        say("over", null);
    }

    /** 认出来一个动作：念出来，念完再放这个场景本来的声音 */
    void heard(String key, String name, Runnable then) {
        mark("认出：" + name);
        say("t_" + key, then);
    }

    /** 黑匣子里插一句。手机上点的「我刚锁了车」也走这里 */
    void mark(String s) {
        BlackBox b = box;
        if (b != null) b.mark(s);
    }

    private void say(final String cue, final Runnable then) {
        if (waiting.get() > 5) return;       // 一下子来太多，念不过来
        waiting.incrementAndGet();
        mouth.execute(new Runnable() {
            @Override public void run() {
                try {
                    voice.say(cue, true);
                    if (then != null) then.run();
                } finally { waiting.decrementAndGet(); }
            }
        });
    }

    @Override public void line(String s, long age) {
        BlackBox b = box;
        if (b != null) b.line(s);
    }
    @Override public void lost() { mark("和车外系统断开了，正在重连"); }

    JSONObject json() throws JSONException {
        BlackBox b = box;
        return new JSONObject().put("on", on()).put("left", Math.max(0, until - now())).put("lines", b == null ? 0 : b.count()).put("file", b == null ? "" : b.path());
    }

    private static long now() { return android.os.SystemClock.elapsedRealtime(); }
}
