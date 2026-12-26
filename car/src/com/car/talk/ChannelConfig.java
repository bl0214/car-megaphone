package com.car.talk;

/**
 * 车外通道（QNX root telnet + wave 音频参数）的内存态。
 *
 * 只放纯值、不碰 Android/JSON，这样离线自检（test.sh 用标准 JVM 编译
 * QnxClient）不需要额外的 Context/SharedPreferences 桩。
 * 读写 SharedPreferences 的活由 ChannelStore 负责。
 */
public final class ChannelConfig {
    public static final String DEFAULT_HOST = "193.18.1.200";  // 坦克400 实车值
    public static final int DEFAULT_PORT = 23;
    public static final String DEFAULT_USER = "root";
    public static final String DEFAULT_DEVICE = "0:4";         // 坦克400 车外喇叭 -a0:4
    public static final int DEFAULT_HW_VOL = 100;              // QNX wave -p100（10~100%）
    public static final int DEFAULT_FRAG = 768;                // QNX wave -f 768（0=不传 -f，兼容其他车型）
    public static final String DEFAULT_SHARE_DIR = "/usr/nfs_share/common/";
    public static final String DEFAULT_CAR = "tank400";

    private static volatile String host = DEFAULT_HOST;
    private static volatile int port = DEFAULT_PORT;
    private static volatile String user = DEFAULT_USER;
    private static volatile String pass = "";
    private static volatile String device = DEFAULT_DEVICE;
    private static volatile int hwVol = DEFAULT_HW_VOL;
    private static volatile int frag = DEFAULT_FRAG;
    private static volatile String shareDir = DEFAULT_SHARE_DIR;
    private static volatile String car = DEFAULT_CAR;
    private static volatile String hint = "";

    private ChannelConfig() { }

    public static String host() { return host; }
    public static int port() { return port; }
    public static String user() { return user; }
    public static String pass() { return pass; }
    public static String device() { return device; }
    public static int hwVol() { return hwVol; }
    public static int frag() { return frag; }
    public static String shareDir() { return shareDir; }
    public static String car() { return car; }
    public static String hint() { return hint; }
    public static String address() { return host + ":" + port; }

    /** 构造 QNX /bin/wave 播放参数；默认配置下与 QnxClient.WAVE_ARGS 完全一致 */
    public static String waveArgs() {
        StringBuilder sb = new StringBuilder();
        sb.append("-a").append(device).append(" -p").append(hwVol);
        if (frag > 0) sb.append(" -f ").append(frag);
        return sb.toString();
    }

    public static boolean isDefaultAudio() {
        return DEFAULT_DEVICE.equals(device) && hwVol == DEFAULT_HW_VOL && frag == DEFAULT_FRAG;
    }

    static void set(String h, int p, String u, String pw) {
        host = (h == null || h.trim().isEmpty()) ? DEFAULT_HOST : h.trim();
        port = (p <= 0 || p > 65535) ? DEFAULT_PORT : p;
        user = (u == null || u.trim().isEmpty()) ? DEFAULT_USER : u.trim();
        pass = pw == null ? "" : pw;
    }

    static void setAudio(String dev, int pVol, int fSize, String dir, String carId) {
        device = sanitizeDevice(dev);
        hwVol = Math.max(10, Math.min(100, pVol));
        frag = (fSize <= 0) ? 0 : Math.max(256, Math.min(4096, fSize));
        shareDir = sanitizeDir(dir);
        car = (carId == null || carId.trim().isEmpty()) ? DEFAULT_CAR : carId.trim();
    }

    public static void setHwVol(int pVol) {
        hwVol = Math.max(10, Math.min(100, pVol));
    }

    /** 严防 shell 注入：设备名只允许数字/字母/冒号/下划线/横线 */
    private static String sanitizeDevice(String raw) {
        if (raw == null) return DEFAULT_DEVICE;
        String s = raw.trim();
        if (s.startsWith("-a")) s = s.substring(2).trim();
        if (s.isEmpty() || !s.matches("[0-9A-Za-z:_-]{1,24}")) return DEFAULT_DEVICE;
        return s;
    }

    /** 严防 shell 注入：临时目录只允许安全路径，默认 /usr/nfs_share/common/，兼容 /tmp/ */
    private static String sanitizeDir(String raw) {
        if (raw == null) return DEFAULT_SHARE_DIR;
        String s = raw.trim();
        if (s.isEmpty() || !s.startsWith("/") || s.contains("..")
                || !s.matches("/[0-9A-Za-z_./-]{1,60}")) return DEFAULT_SHARE_DIR;
        if (!s.endsWith("/")) s += "/";
        return s;
    }

    /** 最近一次失败/成功的远端真实提示（如「root 需要密码」） */
    public static void setHint(String text) { hint = text == null ? "" : text; }

    static void resetDefaults() {
        host = DEFAULT_HOST;
        port = DEFAULT_PORT;
        user = DEFAULT_USER;
        pass = "";
        device = DEFAULT_DEVICE;
        hwVol = DEFAULT_HW_VOL;
        frag = DEFAULT_FRAG;
        shareDir = DEFAULT_SHARE_DIR;
        car = DEFAULT_CAR;
        hint = "";
    }

    public static boolean isDefault() {
        return DEFAULT_HOST.equals(host) && port == DEFAULT_PORT && DEFAULT_USER.equals(user)
                && isDefaultAudio() && DEFAULT_SHARE_DIR.equals(shareDir);
    }
}
