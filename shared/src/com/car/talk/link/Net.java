package com.car.talk.link;

import java.io.IOException;
import java.net.ProtocolException;

/**
 * 联网的事都套一层。
 * 安卓 9 有个毛病：系统播放器放网上的声音，放到一半停掉，会把全软件共用的网络缓冲弄坏几块。
 * 之后不管哪里联网，碰上坏的就抛数组越界，没接住就闪退。坏的那块用过就扔了，所以重来一次就好。
 */
public final class Net {
    private Net() { }

    public interface Job<T> { T run() throws IOException; }

    /** 缓冲一共就 8 块 */
    static final int MOST = 8;

    /** @param j 要能从头再做一遍。真的连不上（IOException）不重来，照样抛出去 */
    public static <T> T run(Job<T> j) throws IOException {
        for (int i = 1; ; i++) {
            Exception bad;
            try { return j.run(); }
            catch (ProtocolException e) { bad = e; }          // 坏的那块混在回答前面，就看不懂回答了
            catch (RuntimeException e) { bad = e; }
            Log.w("Net", "网络缓冲坏了，第 " + i + " 次: " + bad);
            if (i > MOST) throw new IOException("网络出错，请重试");
        }
    }
}
