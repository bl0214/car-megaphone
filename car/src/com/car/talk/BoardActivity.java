package com.car.talk;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.car.talk.link.Log;
import com.car.talk.link.Update;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * 界面外壳：一个 WebView，显示 assets/ui 里的页面，所有功能都在 TalkHost。
 *
 * 页面走一个虚拟的 https 地址，由 serve() 从安装包里取文件；其它地址一律不放行，
 * 所以带原生接口的这个 WebView 不会加载任何外来内容。
 */
public class BoardActivity extends Activity {
    private static final String TAG = "BoardActivity";
    private static final String BASE = "https://appassets.androidplatform.net/assets/";
    private static final int REQ_PERM = 1001;

    private WebView web;
    private TalkHost host;
    private static volatile boolean foreground;
    /** 界面是否在最前面 */
    static boolean isForeground() { return foreground; }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        host = TalkHost.get(this);
        store = canRead();
        askPermissions();

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);                             // 字号由页面按屏幕算，不跟系统字号再放大一次
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        WebView.setWebContentsDebuggingEnabled(true);   // 上车排障用
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(host, TalkHost.NAME);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.w(TAG, "页面: " + m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return serve(r.getUrl().toString());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
        });
        applyTheme();
        setContentView(web);
        host.attach(this);
        /* 换安装包后个别车机仍会显示旧页面：清缓存，并让地址每次启动都不同 */
        web.clearCache(true);
        web.loadUrl(BASE + "ui/index.html?v=" + AppVersion.CODE + "." + android.os.Process.myPid()
                + "&dark=" + (host.dark() ? 1 : 0));
        AdbGuard.ensureAdbOn(this);
    }

    private static WebResourceResponse none() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private WebResourceResponse serve(String url) {
        if (!url.startsWith(BASE)) return none();
        String rel = url.substring(BASE.length());
        int q = rel.indexOf('?');
        if (q >= 0) rel = rel.substring(0, q);
        try {
            return new WebResourceResponse(mime(rel), "utf-8", 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-store"), getAssets().open(rel));
        } catch (IOException e) {
            Log.w(TAG, "没有这个文件: " + rel);
            return none();
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    /** 窗口底色和状态栏跟着深浅色走 */
    void applyTheme() {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                boolean dark = host.dark();
                int bg = dark ? 0xFF101214 : 0xFFE9EBEE;
                web.setBackgroundColor(bg);
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                getWindow().setStatusBarColor(bg);
                getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
            }
        });
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        applyTheme();
        evalJs("window.refresh && refresh()");
    }

    void evalJs(final String js) {
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null) web.evaluateJavascript(js, null); }
        });
    }

    private boolean tapped, store;

    private void askPermissions() {
        List<String> ask = new ArrayList<String>();
        for (String p : new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.WRITE_EXTERNAL_STORAGE}) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) ask.add(p);
        }
        if (Scenes.get(this).wantsEnergy()) ask.add(VehicleMonitor.ENERGY);
        if (!ask.isEmpty()) requestPermissions(ask.toArray(new String[0]), REQ_PERM);
    }

    /** 用户在页面上点了「去允许」 */
    void requestPermission() {
        runOnUiThread(new Runnable() { @Override public void run() { tapped = true; askPermissions(); } });
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] grants) {
        super.onRequestPermissionsResult(code, perms, grants);
        VehicleMonitor.retry();
        evalJs("window.refresh && refresh()");
        checkStore();
        /* 选过「不再询问」后系统不再弹窗，点了没反应；带去应用信息页，在那里打开 */
        boolean shut = false;
        for (int i = 0; i < perms.length && i < grants.length; i++) {
            shut |= grants[i] != PackageManager.PERMISSION_GRANTED && !shouldShowRequestPermissionRationale(perms[i]);
        }
        if (tapped && shut) host.openAppInfo(getPackageName());
        tapped = false;
    }

    /** 交给系统安装器。back = 刚从「允许安装未知应用」那一页回来 */
    void install(final boolean back) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                String why = host.update().install(BoardActivity.this, back);
                if (why != null) host.notice(why);
            }
        });
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        /* 这时界面还没算回到前台，排到后面再装：没成的原因才会显示在界面里，而不是系统那种小字 */
        if (code == Update.ASK) getWindow().getDecorView().post(new Runnable() { @Override public void run() { install(true); } });
    }

    /** 存储权限可能在弹窗里给，也可能在系统设置里给。刚拿到时，存储卡上的音效和歌才看得到 */
    private void checkStore() {
        boolean now = canRead();
        if (now && !store) host.findFiles();
        store = now;
    }

    private boolean canRead() {
        return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        checkStore();
        /* 从系统的悬浮窗授权页回来时，球在这里补上 */
        host.applyBall();
        host.update().check(true);
        FloatBallService.setBallVisible(false);
        evalJs("window.refresh && refresh()");
    }

    @Override protected void onPause() {
        foreground = false;
        FloatBallService.setBallVisible(true);
        super.onPause();
    }

    /** 返回键先关页面里开着的弹层；没有就退到后台，音乐和喊话不断 */
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? goBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }

    @Override protected void onDestroy() {
        host.detach(this);
        WebView w = web;
        web = null;
        w.destroy();
        super.onDestroy();
    }
}
