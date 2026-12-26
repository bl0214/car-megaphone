package android.util;

/** 离线自检用的最小 stub：让不依赖界面的类能在标准 JVM 上加载（不参与 APK 构建）。
 *  加 -Dlog=1 可以把日志打印出来 */
public class Log {
    private static final boolean ON = System.getProperty("log") != null;
    private static final long T0 = System.currentTimeMillis();

    private static int p(String l, String tag, String msg) {
        if (ON) System.out.println(l + " " + (System.currentTimeMillis() - T0) + " " + tag + ": " + msg);
        return 0;
    }

    public static int v(String tag, String msg) { return 0; }
    public static int d(String tag, String msg) { return p("D", tag, msg); }
    public static int i(String tag, String msg) { return p("I", tag, msg); }
    public static int w(String tag, String msg) { return p("W", tag, msg); }
    public static int e(String tag, String msg) { return p("E", tag, msg); }
}
