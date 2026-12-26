package com.car.talk.phone;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

/** 整个手机端的中枢，进程里只有一个。界面关了它还在：话筒一直开着时靠它和 {@link MicService} 撑着 */
final class Hub implements CarLink.Ear, Talker.Ear, Files.Ear {
    private static Hub I;
    static synchronized Hub get(Context c) {
        if (I == null) I = new Hub(c.getApplicationContext());
        return I;
    }

    final Context app;
    final CarLink link;
    final Talker talker;
    final Files files;
    final Voice voice;
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile MainActivity ui;

    private Hub(Context c) {
        app = c;
        link = new CarLink(c, this);
        talker = new Talker(c, link, this);
        files = new Files(c, link, this);
        voice = new Voice(c);
    }

    // ---------------------------------------------------------------- 界面来了、走了

    void attach(MainActivity a) {
        ui = a;
        main.removeCallbacks(rest);
        link.open();
    }

    /** 离开界面一会儿、又没有话筒开着、没有文件在传、不是在等车机点允许，就断开，不占着车机 */
    void detach(MainActivity a) {
        if (ui != a) return;
        ui = null;
        talker.hold(false, true);
        talker.phraseStop();
        voice.hush();
        main.postDelayed(rest, 8000);
    }

    private final Runnable rest = new Runnable() {
        @Override public void run() {
            if (ui != null) return;
            if (talker.always() || files.busy() || CarLink.PAIR.equals(link.phase)) main.postDelayed(this, 8000);
            else link.close();
        }
    };

    /** 从最近任务里划掉了 */
    void quit() {
        talker.always(false);
        talker.hold(false, true);
        link.close();
    }

    // ---------------------------------------------------------------- 有变化告诉界面

    private final Runnable tell = new Runnable() {
        @Override public void run() { MainActivity a = ui; if (a != null) a.js("window.__me&&__me()"); }
    };
    private String was = "";

    /** 可能一秒来很多次，攒一攒再说 */
    @Override public void changed() {
        main.removeCallbacks(tell);
        main.postDelayed(tell, 30);
        String now = link.phase;
        if (now.equals(CarLink.ON) && !was.equals(now)) talker.tellAlways();      // 重连上了，车机那边要重新知道
        was = now;
    }

    @Override public void toast(final String text) {
        Log.i("Hub", "提示：" + text);
        main.post(new Runnable() {
            @Override public void run() {
                MainActivity a = ui;
                if (a != null) a.js("window.toast&&toast(" + org.json.JSONObject.quote(text) + ")");
                else Toast.makeText(app, text, Toast.LENGTH_LONG).show();
            }
        });
    }

    @Override public void talkOver(int n, String why) { talker.over(n, why); }

    @Override public void stopAll() {
        if (talker.always()) { talker.always(false); toast("车机上点了停止"); }
        talker.hold(false, true);
    }
}
