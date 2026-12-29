package com.car.talk.phone;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import com.car.talk.link.Log;
import com.car.talk.link.Own;

/** 话筒一直开着、当 K 歌话筒、或者正在传文件时，锁屏和切到别的软件都不停。通知栏上能直接关 */
public class MicService extends Service {
    private static final String TAG = "MicService", OFF = "off";
    private static volatile boolean mic, sing, far, files, up;

    private PowerManager.WakeLock cpu;
    private WifiManager.WifiLock wifi, fast;

    static void start(Context c) { mic = true; kick(c); }
    static void stop(Context c) { mic = false; kick(c); }
    /** @param out 声音正从车外出来 */
    static void sing(Context c, boolean on, boolean out) { sing = on; far = out; kick(c); }
    /** 刚允许了通知：之前发的那条系统没有显示，再发一次 */
    static void again(Context c) { if (mic || sing || files) kick(c); }
    /** 软件要退出了 */
    static void quit(Context c) { mic = sing = files = false; c.stopService(new Intent(c, MicService.class)); }
    static void files(Context c, boolean on) { if (files != on) { files = on; kick(c); } }

    private static void kick(Context c) {
        Intent i = new Intent(c, MicService.class);
        try {
            /* 关的时候也走一遍 onStartCommand：刚叫起来就 stopService，系统会判崩溃 */
            if (mic || sing || files) { up = true; c.startForegroundService(i); }
            else if (up) c.startService(i);
        } catch (Exception e) { Log.w(TAG, "后台服务起不来: " + e); }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && OFF.equals(i.getAction())) {
            Hub.get(this).talker.always(false);
            Hub.get(this).singer.on(false);
            return START_NOT_STICKY;
        }
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("mic", "喊话和传文件", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this, "mic").setSmallIcon(Own.icon(this)).setContentIntent(open).setOngoing(true)
                .setContentTitle(sing ? "正在当 K 歌话筒，声音从车" + (far ? "外" : "内") + "播放" : mic ? "手机话筒已打开，说话会播到车外" : "正在和车机传文件");
        if (mic || sing) b.addAction(new Notification.Action.Builder(null, "关闭", PendingIntent.getService(this, 1, new Intent(this, MicService.class).setAction(OFF), PendingIntent.FLAG_IMMUTABLE)).build());
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, b.build(), mic || sing ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE | (files ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0) : ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(1, b.build());
        } catch (Exception e) {
            Log.w(TAG, "进不了前台: " + e);
        }
        if (!mic && !sing && !files) {
            up = false;
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (cpu == null) {
            cpu = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "cartalk:mic");
            cpu.acquire(4 * 3600 * 1000L);
            /* 锁屏后 Wi-Fi 会打盹，声音就一卡一卡的 */
            WifiManager w = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            wifi = w.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "cartalk");
            wifi.acquire();
            if (Build.VERSION.SDK_INT >= 29) { fast = w.createWifiLock(WifiManager.WIFI_MODE_FULL_LOW_LATENCY, "cartalk-fast"); fast.acquire(); }
        }
        return START_NOT_STICKY;
    }

    /** 从最近任务里划掉 = 不用了 */
    @Override public void onTaskRemoved(Intent root) { Hub.get(this).quit(); }

    @Override public void onDestroy() {
        if (cpu != null && cpu.isHeld()) cpu.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
        if (fast != null && fast.isHeld()) fast.release();
        cpu = null;
    }
}
