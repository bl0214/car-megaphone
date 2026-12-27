package com.car.talk.link;

/**
 * 现在跑着的这份代码是哪一版，两个 App 一样。和两个 AndroidManifest.xml 保持一致（打包前的检查会核对）。1.6.0 → 10600，更新靠它比大小。
 * 别去问系统：系统登记的是装着的那一版，跑着的可能是后来自己换上的新版，见 {@link Runs}。
 */
public final class AppVersion {
    public static final String NAME = "1.7.0";
    public static final int CODE = 10700;

    private AppVersion() { }

    /** 10600 → 1.6.0 */
    static String name(int code) { return code / 10000 + "." + code / 100 % 100 + "." + code % 100; }
}
