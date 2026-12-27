package com.car.talk;

import android.app.Application;
import android.os.Build;

import com.car.talk.link.Log;

import java.io.File;

/** 不管是界面、悬浮球服务还是开机广播把软件拉起来的，都先把运行记录打开 */
public final class App extends Application {
    @Override public void onCreate() {
        super.onCreate();
        Log.open(new File(getFilesDir(), "log"), "==== 车机端 " + AppVersion.NAME + " 启动，" + Build.MANUFACTURER + " " + Build.MODEL + "，Android " + Build.VERSION.RELEASE + "，系统 " + Build.DISPLAY);
    }
}
