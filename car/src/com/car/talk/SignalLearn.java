package com.car.talk;

import android.content.Context;
import android.os.Environment;

import com.car.talk.link.AppVersion;
import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 识别锁车信号：开始 → 锁车 → 等十秒 → 解锁 → 完成。安全带一样，换成系上、解开。
 * 期间记下所有能读到的变化，完成后挑出「锁车时变过去、解锁时变回来」的那一个。
 * 记录同时存成文本文件，认不出来时可以发给别人分析。
 */
final class SignalLearn implements SignalWatch.Sink {
    private static final String TAG = "SignalLearn";
    private static final int MAX = 20000, MAX_EACH = 500;
    private static final long LIMIT_MS = 300000;

    private final Context app;
    private final List<SignalMatch.Ev> evs = new ArrayList<SignalMatch.Ev>();
    /** 每种信号记了几条：刷屏的日志不能把别的挤掉 */
    private final Map<String, Integer> each = new HashMap<String, Integer>();
    private List<SignalMatch.Hit> hits = new ArrayList<SignalMatch.Hit>();
    private SignalWatch watch;
    private volatile String state = "idle", topic = SignalMatch.LOCK;
    private volatile long t0;
    private volatile String file = "";

    SignalLearn(Context c) { app = c; }

    /** 正在找、或者刚找完的是哪一种 */
    String topic() { return topic; }

    synchronized void start(String what) {
        if ("run".equals(state)) {
            if (topic.equals(what)) return;
            cancel();
        }
        topic = what;
        synchronized (evs) { evs.clear(); each.clear(); }
        hits = new ArrayList<SignalMatch.Hit>();
        file = "";
        t0 = System.currentTimeMillis();
        state = "run";
        watch = new SignalWatch(app, null, what, this);
        watch.start();
        VehicleMonitor.getShared(app).acquireShortWakeLock(LIMIT_MS);
        new Thread(new Runnable() {
            @Override public void run() {
                while ("run".equals(state)) {
                    try { Thread.sleep(500); } catch (InterruptedException e) { return; }
                    if (System.currentTimeMillis() - t0 > LIMIT_MS) finish();
                }
            }
        }, "sig-limit").start();
    }

    @Override public void on(String key, String val) {
        long t = System.currentTimeMillis() - t0;
        /* 头两秒读到的是原来的状态，不是变化 */
        synchronized (evs) {
            Integer n = each.get(key);
            if (evs.size() >= MAX || (n != null && n >= MAX_EACH)) return;
            each.put(key, n == null ? 1 : n + 1);
            evs.add(new SignalMatch.Ev(t < 2000 ? 0 : t, key, val));
        }
    }

    synchronized void finish() {
        if (!"run".equals(state)) return;
        watch.stop();
        List<SignalMatch.Ev> copy;
        synchronized (evs) { copy = new ArrayList<SignalMatch.Ev>(evs); }
        hits = SignalMatch.rank(copy, topic);
        state = "done";
        save(copy);
    }

    synchronized void cancel() {
        if (watch != null) watch.stop();
        state = "idle";
        hits.clear();
    }

    synchronized SignalMatch.Hit hit(int i) { return i >= 0 && i < hits.size() ? hits.get(i) : null; }

    private void save(final List<SignalMatch.Ev> all) {
        final StringBuilder sb = new StringBuilder("CarTalk ").append(AppVersion.NAME)
                .append(belt() ? " 安全带" : " 锁车").append("信号记录 ").append(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date(t0)))
                .append("\n系统 ").append(android.os.Build.DISPLAY).append("\n\n候选：\n");
        for (SignalMatch.Hit h : hits) {
            sb.append(String.format(Locale.US, "  %.0f 分  %s  前=%s 后=%s  间隔 %.1fs 变化 %d 次%n",
                    h.score, h.key, h.lock, h.unlock, h.gapMs / 1000.0, h.changes));
        }
        sb.append("\n时间(秒)  信号 = 值\n");
        for (SignalMatch.Ev e : all) {
            sb.append(String.format(Locale.US, "%8.2f  %s = %s%n", e.t / 1000.0, e.key, e.val));
        }
        try {
            File dir = new File(Environment.getExternalStorageDirectory(), "CarTalk");
            if (!dir.isDirectory() && !dir.mkdirs()) dir = app.getExternalFilesDir(null);
            File f = new File(dir, "signal_log_" + new SimpleDateFormat("MMdd_HHmmss", Locale.US).format(new Date(t0)) + ".txt");
            FileOutputStream o = new FileOutputStream(f);
            try { o.write(sb.toString().getBytes("UTF-8")); } finally { o.close(); }
            file = f.getAbsolutePath();
        } catch (IOException e) {
            Log.w(TAG, "信号记录没存下来: " + e);
        }
    }

    private boolean belt() { return SignalMatch.BELT.equals(topic); }

    synchronized JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            o.put("state", state).put("topic", topic);
            o.put("ms", "run".equals(state) ? System.currentTimeMillis() - t0 : 0);
            o.put("count", evs.size());
            o.put("file", file);
            JSONArray a = new JSONArray();
            for (SignalMatch.Hit h : hits) {
                String one = belt() ? "系上" : "锁车", two = belt() ? "解开" : "解锁";
                a.put(new JSONObject().put("label", SignalWatch.label(h.key)).put("detail", h.key.contains("||") ? one + "和" + two + "时各出现一句"
                        : one + "时变成 " + show(h.lock) + "，" + Math.round(h.gapMs / 1000.0) + " 秒后" + two + "时变成 " + show(h.unlock)));
            }
            o.put("items", a);
        } catch (Exception ignore) { }
        return o;
    }

    private static String show(String v) { return v.length() == 0 ? "（空）" : v; }
}
