package com.car.talk.link;

/**
 * 现在跑着的这份代码是哪一版，两个 App 一样。和两个 AndroidManifest.xml 保持一致（打包前的检查会核对）。
 * 第四个数是 pre 号：版本号不变、重新发布一次就加一，头一次发布的没有。1.8.0 → 10800，1.8.0.1 → 10801，更新靠它比大小。
 * 给人看的写成「1.8.0 pre1」，见 {@link #show}；存下来的、发给对方的、文件名里的都用 1.8.0.1，好比大小。
 * 别去问系统：系统登记的是装着的那一版，跑着的可能是后来自己换上的新版，见 {@link Runs}。
 */
public final class AppVersion {
    public static final String NAME = "1.8.0.1";
    public static final int CODE = 10801;
    /** 给人看的 */
    public static final String TEXT = show(NAME);

    private AppVersion() { }

    /** 10600 → 1.6.0，10801 → 1.8.0.1 */
    public static String name(int code) { return code / 10000 + "." + code / 100 % 100 + "." + code / 10 % 10 + (code % 10 > 0 ? "." + code % 10 : ""); }

    /** 1.8.0.1 → 1.8.0 pre1，别的原样 */
    public static String show(String v) { return v.replaceFirst("^(\\d+\\.\\d+\\.\\d+)\\.(\\d+)$", "$1 pre$2"); }
}
