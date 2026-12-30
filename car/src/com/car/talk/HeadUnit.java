package com.car.talk;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.MediaRouter;
import android.os.Build;
import android.provider.Settings;

import com.car.talk.link.Mind;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.Inet4Address;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeSet;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 这台车机是什么样的，适配新车型时要看：声音能从哪几个口出去、接着车里哪几个网、原厂装了哪些管声音和车的软件、写了哪些属性。
 * 全是读取，不连车里的任何服务。序列号、账号、连着的手机不要。
 */
final class HeadUnit {
    private HeadUnit() { }

    // 通用媒体、提示音、电话都不能当成车外扬声器。只考虑系统明确命名的车外总线。
    private static final Pattern EXTERIOR = Pattern.compile("(?i)(?:^|[^a-z])(?:avas|vsg|exterior|outside|outdoor|pedestrian|external_speaker)(?:[^a-z]|$)|车外|行人警示");
    static boolean exterior(String name) { return name != null && EXTERIOR.matcher(name).find(); }

    /** 三个独立来源。只申请一个未播放的本地音轨，不切换系统路由，不向车外发送试音。 */
    static String paths(Context c) {
        StringBuilder s = new StringBuilder("\n== 安卓音频路径（未播放测试音）\n");
        try {
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            int buses = 0, matches = 0;
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                if (!d.isSink() || d.getType() != AudioDeviceInfo.TYPE_BUS) continue;
                buses++;
                if (Build.VERSION.SDK_INT < 28 || !exterior(d.getAddress())) continue;
                if (++matches > 3) continue;
                s.append("车外候选总线 #").append(d.getId()).append("，仅检查系统是否接受首选设备：");
                AudioTrack track = null;
                try {
                    int mask = AudioFormat.CHANNEL_OUT_STEREO, enc = AudioFormat.ENCODING_PCM_16BIT;
                    int bytes = AudioTrack.getMinBufferSize(48000, mask, enc);
                    if (bytes <= 0) { s.append("不支持 48 kHz\n"); continue; }
                    track = LocalSpeaker.open(48000, mask, 100);
                    s.append(track.setPreferredDevice(d) ? "接受，仍须实车确认" : "拒绝").append('\n');
                } catch (RuntimeException e) { s.append(e.getClass().getSimpleName()).append('\n'); }
                finally { if (track != null) track.release(); }
            }
            s.append("可见输出总线 ").append(buses).append("，名称符合车外用途 ").append(matches).append('\n');
        } catch (RuntimeException e) { s.append("输出设备不可读 ").append(e.getClass().getSimpleName()).append('\n'); }
        try {
            MediaRouter mr = (MediaRouter) c.getSystemService(Context.MEDIA_ROUTER_SERVICE);
            int local = 0, available = 0;
            for (int i = 0; i < mr.getRouteCount(); i++) {
                MediaRouter.RouteInfo r = mr.getRouteAt(i);
                if (r.getPlaybackType() != MediaRouter.RouteInfo.PLAYBACK_TYPE_LOCAL || (r.getSupportedTypes() & MediaRouter.ROUTE_TYPE_LIVE_AUDIO) == 0) continue;
                local++;
                if (r.isEnabled()) available++;
            }
            s.append("本地实时音频路由 ").append(local).append("，可用 ").append(available).append('\n');
        } catch (RuntimeException e) { s.append("音频路由不可读 ").append(e.getClass().getSimpleName()).append('\n'); }
        s.append("标准媒体输出 8 kHz 单声道 / 48 kHz 立体声，最小缓冲（字节，负数不可用）");
        try {
            s.append(AudioTrack.getMinBufferSize(8000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)).append(" / ")
                    .append(AudioTrack.getMinBufferSize(48000, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT));
        } catch (RuntimeException e) { s.append(e.getClass().getSimpleName()); }
        return s.append('\n').toString();
    }

    static String text(Context c) {
        StringBuilder s = new StringBuilder("== 车机\n");
        s.append("品牌 ").append(Build.BRAND).append("，设备 ").append(Build.DEVICE).append("，产品 ").append(Build.PRODUCT).append("，主板 ").append(Build.BOARD).append("，硬件 ").append(Build.HARDWARE).append('\n');
        s.append("系统 ").append(Build.DISPLAY).append("，").append(Build.TYPE).append("，").append(Build.TAGS).append("，USB 调试").append(Settings.Global.getInt(c.getContentResolver(), "adb_enabled", 0) == 1 ? "开着" : "关着").append('\n');
        s.append("\n== 声音能从哪里出去，哪里能录\n");
        try { outs(c, s); } catch (RuntimeException e) { s.append("读不到：").append(e).append('\n'); }
        s.append("\n== 接着哪几个网\n");
        try { nets(s); } catch (IOException | RuntimeException e) { s.append("读不到：").append(e).append('\n'); }
        s.append(run("ip", "route").replaceAll("(?m)^(?!.*\\beth).*\\n", ""));
        s.append("\n== 原厂软件，名字像管声音和车的\n");
        try { apps(c, s); } catch (RuntimeException e) { s.append("读不到：").append(e).append('\n'); }
        s.append("\n== 系统属性，名字像说车和声音的\n").append(props(run("getprop")));
        return Mind.noId(s.toString());
    }

    // ---------------------------------------------------------------- 声音

    private static final Map<Integer, String> KINDS = new LinkedHashMap<Integer, String>();
    static {
        Object[] a = {1, "听筒", 2, "喇叭", 3, "有线耳机", 4, "有线耳机", 5, "模拟线路", 6, "数字线路", 7, "蓝牙", 8, "蓝牙", 9, "HDMI", 11, "USB", 12, "USB", 13, "底座", 14, "收音机", 15, "话筒", 17, "电视", 18, "电话", 19, "辅助线路", 20, "网络", 21, "总线", 22, "USB", 23, "助听器", 24, "喇叭", 26, "蓝牙", 27, "蓝牙", 30, "蓝牙"};
        for (int i = 0; i < a.length; i += 2) KINDS.put((Integer) a[i], (String) a[i + 1]);
    }

    private static boolean blue(AudioDeviceInfo d) { return "蓝牙".equals(KINDS.get(d.getType())); }
    /** 一个出口叫什么，例如「总线 BUS00_MEDIA」。蓝牙的名字、地址是车主的手机，不写 */
    static String name(AudioDeviceInfo d) {
        if (d == null) return "读不到";
        String kind = KINDS.get(d.getType()), at = blue(d) || Build.VERSION.SDK_INT < 28 ? "" : d.getAddress();
        return (kind == null ? "种类" + d.getType() : kind) + (at.isEmpty() ? "" : " " + at);
    }

    private static void outs(Context c, StringBuilder s) {
        for (AudioDeviceInfo d : ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_ALL)) {
            s.append(d.isSink() ? "放 " : "录 ").append(d.getId()).append(' ').append(name(d));
            if (!blue(d)) s.append("（").append(d.getProductName()).append("）").append(Arrays.toString(d.getSampleRates())).append(" 声道 ").append(Arrays.toString(d.getChannelCounts()));
            s.append('\n');
        }
    }

    /** 声音怎么走，原厂写在这几个文件里。读得到的都带上：名字 → 内容 */
    static Map<String, String> sounds() {
        Map<String, String> m = new LinkedHashMap<String, String>();
        for (String d : new String[]{"/vendor/etc", "/odm/etc", "/product/etc", "/system/etc", "/vendor/etc/audio"}) {
            TreeSet<String> names = new TreeSet<String>(Arrays.asList("car_audio_configuration.xml", "audio_policy_configuration.xml"));
            String[] all = new File(d).list();
            if (all != null) for (String n : all) if (n.matches("(?i)(car_audio|audio_policy|mixer_paths|audio_platform).*\\.xml")) names.add(n);
            for (String n : names) {
                File f = new File(d, n);
                if (f.isFile() && m.size() < 12) try { m.put((d + "/" + n).substring(1).replace('/', '_'), read(f)); } catch (IOException ignore) { }       // 不让看的就算了
            }
        }
        return m;
    }
    private static String read(File f) throws IOException {
        byte[] b = new byte[300 << 10];
        int n = 0;
        try (InputStream in = new FileInputStream(f)) { for (int k; n < b.length && (k = in.read(b, n, b.length - n)) > 0; ) n += k; }
        return new String(b, 0, n, "UTF-8");
    }

    // ---------------------------------------------------------------- 网、软件、属性

    /** 只要插网线那种的：车里几台机器之间用的。车机热点、上网用的不要 */
    private static void nets(StringBuilder s) throws IOException {
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || !n.getName().startsWith("eth")) continue;
            for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getAddress() instanceof Inet4Address) s.append(n.getName()).append(' ').append(a.getAddress().getHostAddress()).append('/').append(a.getNetworkPrefixLength()).append('\n');
        }
    }

    private static final Pattern APP = Pattern.compile("(?i)gwm|(?<![a-z])car|audio|sound|avas|horn|speaker|voice|speech|vehicle|iccoa|engineer|factory|diag|beantechs");
    /** 自己装的不列，那是车主的事 */
    private static void apps(Context c, StringBuilder s) {
        TreeSet<String> l = new TreeSet<String>();
        for (PackageInfo p : c.getPackageManager().getInstalledPackages(0)) if ((p.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0 && APP.matcher(p.packageName).find()) l.add(p.packageName + " " + p.versionName);
        for (String x : l) s.append(x).append('\n');
    }

    private static final Pattern PROP = Pattern.compile("(?m)^\\[([^\\]]+)\\]: \\[([^\\]\\n]{1,90})\\]$"),
            WANT = Pattern.compile("(?i)gwm|avas|audio|sound|speaker|amplifier|(?<![a-z])car(?![a-z])|vehicle|hyp|^ro\\.(product|board|hardware|soc|build\\.(type|tags|display|version))"), NOT = Pattern.compile("(?i)serial|(?<![a-z])(sn|vin|imei|iccid|mac|ssid|uuid|key|secret)(?![a-z])|device_?id");
    /** getprop 打出来的里面挑：和车、声音有关的才要，看得出是哪一台、是谁的不要 */
    static String props(String all) {
        StringBuilder s = new StringBuilder();
        for (Matcher m = PROP.matcher(all.replace("\r", "")); m.find(); ) if (WANT.matcher(m.group(1)).find() && !NOT.matcher(m.group(1)).find() && !Mind.whose(m.group(1), m.group(2))) s.append(m.group(1)).append(" = ").append(m.group(2)).append('\n');
        return s.toString();
    }

    private static String run(String... cmd) {
        StringBuilder s = new StringBuilder();
        try {
            Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"))) { for (String l; s.length() < 400000 && (l = r.readLine()) != null; ) s.append(l).append('\n'); }
            if (!p.waitFor(2, TimeUnit.SECONDS)) p.destroy();
        } catch (IOException e) { s.append(e.getMessage()).append('\n'); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return s.toString();
    }
}
