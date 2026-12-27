package com.car.talk;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;

import com.car.talk.link.Log;

/**
 * 开机后、换上新版后，在后台把悬浮球和场景音准备好，不打开界面。
 *
 * 场景音只要开着就会跟着开机启动，否则下车锁车那一下不会响；配对过手机的也是，手机一连上就能用；
 * 悬浮球要另外打开「开机自动显示」。
 * 有的车机会拦第三方软件自启，要在车机的「应用启动管理」里放行。
 */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        String act = intent == null ? "" : String.valueOf(intent.getAction());
        final boolean boot = Intent.ACTION_BOOT_COMPLETED.equals(act);
        if (!boot && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(act)) return;
        final Context app = ctx.getApplicationContext();
        Log.i("BootReceiver", boot ? "开机了" : "换上新版了");
        TalkHost.get(app);          // 用过的安装包在这里清掉
        /* 有的系统每次重启都关掉 USB 调试，而方向盘键的「松开」要靠它 */
        AdbGuard.ensureAdbOn(app);
        if (!app.getSharedPreferences("cartalk", Context.MODE_PRIVATE).getBoolean("autostart", false)
                && !Scenes.get(app).anyOn() && !PhoneLink.known(app)) return;
        /* 刚开机时桌面还没铺好，立刻加悬浮窗偶尔会失败 */
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() {
                try { app.startForegroundService(new Intent(app, FloatBallService.class).putExtra("boot", boot)); }
                catch (Exception e) { Log.w("BootReceiver", "开机启动失败: " + e); }
            }
        }, 1500);
    }
}
