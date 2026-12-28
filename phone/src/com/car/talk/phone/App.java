package com.car.talk.phone;

import android.app.Application;
import android.os.Build;

import com.car.talk.link.AppVersion;
import com.car.talk.link.Log;
import com.car.talk.link.Update;

import java.io.File;

/** 不管是界面还是后台服务把软件拉起来的，都先把运行记录打开 */
public final class App extends Application {
    @Override public void onCreate() {
        super.onCreate();
        Log.open(new File(getFilesDir(), "log"), "==== 手机端 " + AppVersion.TEXT + " 启动，" + Build.MANUFACTURER + " " + Build.MODEL + "，Android " + Build.VERSION.RELEASE);
        Log.i("更新", Update.about(this));
    }
}
