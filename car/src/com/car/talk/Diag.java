package com.car.talk;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.provider.Settings;
import android.util.DisplayMetrics;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/** 诊断：把和车外喇叭有关的情况收在一起，存成文件给人看。全是读取，不改任何东西 */
final class Diag {
    private Diag() { }

    static JSONObject run(Context c) throws Exception {
        StringBuilder s = new StringBuilder();
        Date now = new Date();
        s.append("车外喊话 ").append(AppVersion.NAME).append("（").append(AppVersion.CODE).append("） ").append(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(now)).append('\n');
        DisplayMetrics m = c.getResources().getDisplayMetrics();
        s.append("车机 ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append("，Android ").append(Build.VERSION.RELEASE)
                .append("（API ").append(Build.VERSION.SDK_INT).append("），").append(m.widthPixels).append('×').append(m.heightPixels).append("，密度 ").append(m.densityDpi).append('\n');
        try {
            PackageInfo w = android.webkit.WebView.getCurrentWebViewPackage();
            s.append("网页内核 ").append(w == null ? "没有" : w.versionName).append('\n');
        } catch (Throwable ignore) { }
        s.append("权限：麦克风").append(has(c, android.Manifest.permission.RECORD_AUDIO)).append(" 存储").append(has(c, android.Manifest.permission.WRITE_EXTERNAL_STORAGE))
                .append(" 悬浮窗").append(Settings.canDrawOverlays(c) ? "有" : "没有").append('\n');
        s.append("局域网地址：").append(UploadServer.allLanIps()).append('\n');

        s.append("\n== 车外系统 ").append(ChannelConfig.host()).append(':').append(ChannelConfig.port()).append('\n');
        s.append("播放参数 ").append(QnxClient.activeWaveArgs()).append("，高清方式 ").append(ExtPlayer.hdWay).append("，能自己取文件 ").append(ExtPlayer.get().canPull() ? "能" : "不能或没试过").append('\n');
        String d = ChannelConfig.shareDir();
        String[][] ask = {{"系统", "uname -a"}, {"播放程序", "ls -l /bin/wave"}, {"取文件程序", "which ftp"}, {"解码程序", "which awk stty dd cksum"}, {"声卡", "ls /dev/snd"},
                {"混音组", "mix_ctl -a 0 groups 2>&1 | head -n 12"}, {"共享目录空间", "df -k " + d}, {"共享目录", "ls -l " + d + " | tail -n 25"}, {"正在放声音的程序", "pidin -F '%a %A' 2>&1 | grep -i wave | head -n 5"}};
        for (String[] a : ask) {
            String r;
            try { r = clean(ExtPlayer.get().ask(a[1]), a[1]); }
            catch (Exception e) { r = "读不到：" + e.getMessage(); }
            s.append('[').append(a[0]).append("] ").append(r.length() == 0 ? "没有输出" : r).append('\n');
            if (r.startsWith("读不到")) break;          // 连不上就别一条条等了
        }

        s.append("\n== 车辆信号\n");
        s.append("挡位 ").append(VehicleMonitor.gearCanonical()).append("，车速 ").append(Math.round(VehicleMonitor.speedKmh())).append(" km/h\n");
        Map<String, String> p = new TreeMap<String, String>(VehicleMonitor.readAll());
        for (Map.Entry<String, String> e : p.entrySet()) s.append(e.getKey()).append(" = ").append(e.getValue()).append('\n');
        if (p.isEmpty()) s.append("读不到标准车辆属性\n");
        s.append("上次场景音：").append(Scenes.get(c).lastNote()).append('\n');

        s.append("\n== 本软件最近的记录\n").append(log());
        String text = s.toString(), file = "";
        try {
            File dir = PhoneFiles.downloads();
            dir.mkdirs();
            File f = new File(dir, "车外喊话诊断_" + new SimpleDateFormat("MMdd_HHmm", Locale.US).format(now) + ".txt");
            FileOutputStream o = new FileOutputStream(f);
            try { o.write(text.getBytes("UTF-8")); } finally { o.close(); }
            file = f.getPath();
        } catch (Exception ignore) { }
        return TalkHost.ok().put("text", text).put("file", file);
    }

    private static String has(Context c, String perm) {
        return c.checkSelfPermission(perm) == android.content.pm.PackageManager.PERMISSION_GRANTED ? "有" : "没有";
    }

    /** 去掉回显的命令行和提示符 */
    private static String clean(String r, String cmd) {
        StringBuilder o = new StringBuilder();
        for (String l : r.split("[\r\n]+")) {
            l = l.trim();
            if (l.length() == 0 || l.equals("#") || l.contains("CT\"\"DONE") || l.contains(cmd)) continue;
            if (o.length() > 0) o.append("\n    ");
            o.append(l.startsWith("# ") ? l.substring(2) : l);
        }
        return o.toString();
    }

    private static String log() {
        StringBuilder s = new StringBuilder();
        try {
            Process p = Runtime.getRuntime().exec(new String[]{"logcat", "-d", "-t", "400", "-v", "time", "--pid", String.valueOf(android.os.Process.myPid())});
            BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"));
            for (String l; (l = r.readLine()) != null; ) s.append(l).append('\n');
            r.close();
        } catch (Exception e) { s.append("读不到：").append(e.getMessage()); }
        return s.toString();
    }
}
