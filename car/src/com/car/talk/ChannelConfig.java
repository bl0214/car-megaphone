package com.car.talk;

/**
 * 车外通道现在的参数：登录哪台、wave 怎么放。没改过的项用这款车的配置里写的（{@link CarFile}），
 * 存盘在 ChannelStore。这里只放纯值，离线自检不用装安卓的桩。
 */
public final class ChannelConfig {
    /**
     * 坦克 400 的接法，在实车上试过。装好配置之前、配置里没写的项，都用它。
     * 声卡一定要写明：不写，wave 就放到车外系统默认的声卡上，不报错，可是车外没有声音
     */
    static final String HOST = "193.18.1.200", DEVICE = "0:4", DIR = "/usr/nfs_share/common/";
    static final int FRAG = 768;

    private static volatile String host0 = HOST, user0 = "root", device0 = DEVICE, dir0 = DIR;
    private static volatile int port0 = 23, vol0 = 100, frag0 = FRAG;

    private static volatile String host = host0, user = user0, pass = "", device = device0, shareDir = dir0, hint = "";
    private static volatile int port = port0, hwVol = vol0, frag = frag0;
    private static volatile boolean ready0 = true, ready = true;
    /** 没适配过的车第一次连上车外系统时叫它 */
    static volatile Runnable found;

    private ChannelConfig() { }

    public static String host() { return host; }
    public static int port() { return port; }
    public static String user() { return user; }
    public static String pass() { return pass; }
    public static String device() { return device; }
    public static int hwVol() { return hwVol; }
    /** 0 = 不指定 */
    public static int frag() { return frag; }
    public static String shareDir() { return shareDir; }
    public static String hint() { return hint; }
    public static String address() { return host + ":" + port; }
    /** 知道车外喇叭怎么连。不知道的话声音都在车里放，见 {@link TalkHost#isSandbox} */
    public static boolean ready() { return ready; }
    static void ready(boolean yes) { ready = yes; }

    /** 登录进车外系统了：这个地址是对的 */
    static void worked() {
        if (ready) return;
        ready = true;
        Runnable r = found;
        if (r != null) new Thread(r, "car-found").start();          // 叫的人可能拿着锁
    }

    /**
     * /bin/wave 的播放参数。-f 是一个周期多少字节，wave 没有文档，是在坦克 400 上试出来的：
     * 不传时一个周期 904 毫秒，不足一个周期的用静音补满才放完，0.4 秒一片的喊话就成了「响 0.4 秒停 0.55 秒」。
     * 768 = 48 毫秒，是声卡允许的最小值。试过 384，配声卡反而更慢。
     */
    public static String waveArgs() {
        return "-a" + device + " -p" + hwVol + (frag > 0 ? " -f " + frag : "");
    }

    /** 换成这款车的，改过的都不要了 */
    static void base(CarFile f) {
        host0 = f.host;
        port0 = f.port;
        user0 = f.user;
        device0 = f.device;
        vol0 = f.vol;
        frag0 = f.frag;
        dir0 = f.dir.endsWith("/") ? f.dir : f.dir + "/";
        ready0 = f.ready;
        reset();
    }

    public static void reset() {
        host = host0;
        port = port0;
        user = user0;
        pass = hint = "";
        device = device0;
        hwVol = vol0;
        frag = frag0;
        shareDir = dir0;
        ready = ready0;
    }

    static void set(String h, int p, String u, String pw) {
        host = h == null || h.trim().isEmpty() ? host0 : h.trim();
        port = p <= 0 || p > 65535 ? port0 : p;
        user = u == null || u.trim().isEmpty() ? user0 : u.trim();
        pass = pw == null ? "" : pw;
    }

    public static void setAudio(String dev, int vol, int f, String dir) {
        device = device(dev);
        hwVol = Math.max(10, Math.min(100, vol));
        frag = f <= 0 ? 0 : Math.max(256, Math.min(4096, f));
        shareDir = dir(dir);
    }

    /** 要写进命令里的，只许有这些字 */
    private static String device(String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.startsWith("-a")) s = s.substring(2).trim();
        return s.matches("[0-9A-Za-z:_-]{1,24}") ? s : device0;
    }
    private static String dir(String raw) {
        String s = raw == null ? "" : raw.trim();
        return s.contains("..") || !s.matches("/[0-9A-Za-z_./-]{1,60}") ? dir0 : s.endsWith("/") ? s : s + "/";
    }

    /** 最近一次没登录上，对面说的是什么（像「root 需要密码」） */
    public static void setHint(String text) { hint = text == null ? "" : text; }

    /** 和这款车的配置里写的一样，没有改过 */
    public static boolean isDefault() {
        return host.equals(host0) && port == port0 && user.equals(user0) && device.equals(device0) && hwVol == vol0 && frag == frag0 && shareDir.equals(dir0);
    }
}
