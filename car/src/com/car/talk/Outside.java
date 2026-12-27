package com.car.talk;

import java.util.Arrays;

/**
 * 车外喇叭醒着没有，歇着的话怎么叫醒。
 *
 * 实车上不管实时还是松手播出，车外都听不到开头将近一秒。可是实时喊话后面每一片也都是单独启动的播放，
 * 却不缺开头，录音里、传过去的文件里也都不缺。最说得通的是：安静了一阵以后车外的功放歇着，
 * 来了声音才醒，醒过来之前放的就没了。
 *
 * 所以在正式的声音前面先垫一段低音：50 Hz、-26 dB，车外那个小喇叭几乎发不出来，人听不见，功放却是开着的。
 */
final class Outside {
    /** 叫醒要多久（毫秒），0 = 不垫。设置里能改，也能让 App 自己量（{@link Tune}） */
    static volatile int wakeMs = 1000;
    static final int WAKE_MAX = 2500;
    /** 低音叫不醒的车，改成垫很轻的沙沙声（量过才会打开） */
    static volatile boolean hiss = false;
    /** 停了这么久，就当它又歇着了 */
    static final int NAP_MS = 500;

    private static final double LEVEL = 0.05 * 32767, HZ = 50;
    private static volatile long until = 0;

    private Outside() {}

    /** 车外会一直响到这个时刻 */
    static void sounds(long untilMs) { until = untilMs; }

    static boolean awake() { return wakeMs <= 0 || System.currentTimeMillis() - until < NAP_MS; }

    /** 现在放一段声音，前面要垫多久 */
    static int lead() { return awake() ? 0 : wakeMs; }

    /** 一段听不见的低音。两头慢慢起落，不会「哒」一声 */
    static byte[] hum(int ms, int rate) {
        int n = (int) ((long) rate * ms / 1000), in = Math.min(n / 3, rate / 10), out = Math.min(n / 3, rate / 16);
        byte[] b = new byte[n * 2];
        java.util.Random r = new java.util.Random(1);
        double lp = 0;
        for (int i = 0; i < n; i++) {
            double e = Math.min(1, Math.min((double) i / Math.max(1, in), (double) (n - 1 - i) / Math.max(1, out)));
            lp += 0.6 * (r.nextGaussian() - lp);
            put(b, i, e * (LEVEL * Math.sin(2 * Math.PI * HZ * i / rate) + (hiss ? 0.01 * 32767 * lp : 0)));
        }
        return b;
    }

    /** 前面垫上 leadMs 再放这一段 */
    static byte[] before(byte[] pcm, int rate, int leadMs) {
        if (leadMs <= 0) return pcm;
        byte[] h = hum(leadMs, rate), b = Arrays.copyOf(h, h.length + pcm.length);
        System.arraycopy(pcm, 0, b, h.length, pcm.length);
        return b;
    }

    /**
     * 实时喊话里没人说话的一片也垫上，停顿的时候喇叭才不会又歇着。
     * 每片长度都是 20 毫秒的整数倍，低音正好从零开始、到零结束，片和片之间不会有声响。
     */
    static byte[] under(byte[] pcm, int rate) {
        if (wakeMs <= 0 || pcm.length / 2 % (rate / 50) != 0) return pcm;
        for (int i = 0; i < pcm.length / 2; i++) if (Math.abs(get(pcm, i)) > 30000) return pcm;
        byte[] b = pcm.clone();
        for (int i = 0; i < b.length / 2; i++) put(b, i, get(pcm, i) + LEVEL * Math.sin(2 * Math.PI * HZ * i / rate));
        return b;
    }

    private static int get(byte[] b, int i) { return (short) ((b[i * 2] & 0xFF) | (b[i * 2 + 1] << 8)); }

    private static void put(byte[] b, int i, double v) {
        int s = (int) Math.round(v);
        b[i * 2] = (byte) s;
        b[i * 2 + 1] = (byte) (s >> 8);
    }
}
