package com.car.talk;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.ContentObserver;
import android.net.Uri;
import android.os.Handler;
import android.os.HandlerThread;
import android.provider.Settings;

import java.util.HashMap;
import java.util.Map;

/**
 * 盯着车机上能读到的变化，统一成「名字 = 值」报出去。全部只读。车外系统的日志另外听，见 LogTail。
 *
 *   prop:编号:分区   车辆属性（车门锁、点火、档位……看这台车开放了哪些）
 *   screen          中控屏亮灭
 *   set:表/名字      系统设置，不少车机把车身状态写在这里
 *   act:动作         系统广播
 *   log:文字         车外系统（QNX）的一行日志，这里只管起名字
 */
final class SignalWatch {
    interface Sink { void on(String key, String val); }

    private static final String[] ACTIONS = {
            Intent.ACTION_USER_PRESENT, Intent.ACTION_DREAMING_STARTED, Intent.ACTION_DREAMING_STOPPED,
            Intent.ACTION_POWER_CONNECTED, Intent.ACTION_POWER_DISCONNECTED, Intent.ACTION_SHUTDOWN
    };

    private final Context app;
    private final String[] only;
    private final Sink sink;
    private boolean props = true;
    private volatile boolean on;
    private HandlerThread ht;
    private ContentObserver obs;
    private BroadcastReceiver rx;

    /** @param only null = 全都盯（识别时用）；否则只盯这几个 */
    SignalWatch(Context c, String[] only, Sink sink) {
        this.app = c.getApplicationContext();
        this.only = only;
        this.sink = sink;
    }

    /** 只等系统设置和广播来报，不去一遍遍问车辆属性：能一直开着 */
    static SignalWatch quiet(Context c, Sink sink) {
        SignalWatch w = new SignalWatch(c, null, sink);
        w.props = false;
        return w;
    }

    void start() {
        on = true;
        if (props && (wants("prop:") || wants("screen"))) new Thread(new Runnable() {
            @Override public void run() { pollProps(); }
        }, "sig-prop").start();
        if (wants("set:")) watchSettings();
        if (wants("act:")) watchActions();
    }

    void stop() {
        on = false;
        if (obs != null) app.getContentResolver().unregisterContentObserver(obs);
        obs = null;
        if (rx != null) try { app.unregisterReceiver(rx); } catch (IllegalArgumentException ignore) { }
        rx = null;
        if (ht != null) ht.quitSafely();
        ht = null;
    }

    private boolean wants(String kind) {
        if (only == null) return true;
        for (String k : only) if (k.startsWith(kind)) return true;
        return false;
    }

    private void pollProps() {
        Map<String, String> last = new HashMap<String, String>();
        while (on) {
            Map<String, String> now;
            if (only == null) {
                now = VehicleMonitor.readAll();
                now.put("screen", VehicleMonitor.isScreenInteractive() ? "on" : "off");
            } else {
                now = new HashMap<String, String>();
                for (String k : only) {
                    String v = k.startsWith("prop:") ? VehicleMonitor.read(k) : !"screen".equals(k) ? null : VehicleMonitor.isScreenInteractive() ? "on" : "off";
                    if (v != null) now.put(k, v);
                }
            }
            for (Map.Entry<String, String> e : now.entrySet()) {
                String old = last.put(e.getKey(), e.getValue());
                if (!e.getValue().equals(old)) sink.on(e.getKey(), e.getValue());
            }
            sleep(only == null ? 500 : 250);
        }
    }

    private void watchSettings() {
        ht = new HandlerThread("sig-set");
        ht.start();
        obs = new ContentObserver(new Handler(ht.getLooper())) {
            @Override public void onChange(boolean self, Uri u) {
                if (u == null || u.getPathSegments().size() < 2) return;
                String table = u.getPathSegments().get(0), name = u.getLastPathSegment();
                String v = null;
                try {
                    v = "global".equals(table) ? Settings.Global.getString(app.getContentResolver(), name)
                            : "secure".equals(table) ? Settings.Secure.getString(app.getContentResolver(), name)
                            : Settings.System.getString(app.getContentResolver(), name);
                } catch (Throwable ignore) { }
                if (v != null && v.length() <= 60) sink.on("set:" + table + "/" + name, v);
            }
        };
        if (only == null) {
            Uri[] all = {Settings.System.CONTENT_URI, Settings.Global.CONTENT_URI, Settings.Secure.CONTENT_URI};
            for (Uri u : all) app.getContentResolver().registerContentObserver(u, true, obs);
        } else {
            for (String k : only) if (k.startsWith("set:")) app.getContentResolver().registerContentObserver(Uri.parse("content://settings/" + k.substring(4)), false, obs);
        }
    }

    private void watchActions() {
        IntentFilter f = new IntentFilter();
        for (String a : ACTIONS) if (only == null || java.util.Arrays.asList(only).contains("act:" + a)) f.addAction(a);
        if (f.countActions() == 0) return;
        final int[] n = {0};
        rx = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { sink.on("act:" + i.getAction(), String.valueOf(++n[0])); }
        };
        app.registerReceiver(rx, f);
    }

    /** 给人看的名字 */
    static String label(String key) {
        if (key.contains(SignalMatch.AND) && !key.startsWith("log:")) {
            String[] p = SignalMatch.parts(key);
            return label(p[0]) + " 和 " + label(p[1]);
        }
        if ("screen".equals(key)) return "中控屏亮灭";
        if (key.startsWith("set:")) return "系统设置 " + key.substring(key.indexOf('/') + 1);
        if (key.startsWith("act:")) return "系统广播 " + key.substring(key.lastIndexOf('.') + 1);
        if (key.startsWith("log:")) return "车外系统日志 " + SignalMatch.logName(key);
        if (key.startsWith("prop:16200b02")) return "车门锁";
        if (key.startsWith("prop:16400b0")) return "车门开合";
        if (key.startsWith("prop:11400409")) return "电源状态";
        if (key.startsWith("prop:15200b82")) return "安全带";
        if (key.startsWith("prop:11400408")) return "转向灯";
        if (key.startsWith("prop:1140040")) return "挡位";
        if (key.matches("prop:11400e[01]3.*")) return "双闪";
        if (key.startsWith("prop:1120030b")) return "充电枪";
        if (key.startsWith("prop:11600309")) return "电量";
        return "车辆信号 " + key.substring(5);
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
