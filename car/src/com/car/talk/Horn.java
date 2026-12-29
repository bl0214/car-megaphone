package com.car.talk;

/**
 * 把声浪变成车外喇叭放得出的样子：单声道 8 kHz。
 * 那个喇叭三百赫兹以下几乎没有声音，低的换成它的泛音，耳朵会自己补回来；怠速和红线差得太多，轻的抬高一些。
 * 只做计算，不碰系统，可以单独测试。
 */
final class Horn {
    static final int RATE = LiveTalk.SAMPLE_RATE;
    private static final double AIM = 0.24;

    private final RateStream to = new RateStream(Roar.RATE, 1, RATE, false);
    private final double[] cut = Loud.hp(Roar.RATE, 230), cut2 = Loud.hp(Roar.RATE, 300);
    private final double[] z1 = new double[2], z2 = new double[2], z3 = new double[2], z4 = new double[2];
    private double low1, low2, env = 0.02, k = 1;
    private byte[] in = new byte[0];

    /** @param gain 音量，0~1 */
    byte[] feed(float[] l, float[] r, int n, double gain) {
        if (in.length != n * 2) in = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double x = (l[i] + r[i]) * 0.5;
            low1 += 0.035 * (x - low1);
            low2 += 0.035 * (low1 - low2);
            double fat = low2 * 5, over = fat / Math.sqrt(1 + fat * fat) + 0.35 * fat * fat / (1 + fat * fat);      // 削一削，长出泛音
            double y = Loud.biquad(Loud.biquad(x, cut, z1), cut, z2) + 0.55 * Loud.biquad(over, cut2, z3);
            double p = y * y;
            env += (p - env) * (p > env ? 0.0009 : 0.00006);
            k += (Math.min(5, Math.pow(AIM / Math.sqrt(env + 1e-7), 0.62)) - k) * 0.0008;
            y *= k * 2.4;
            y = Loud.biquad(y / Math.sqrt(1 + y * y), cut2, z4) * 1.3;          // 削波又会长出低的，再去一次
            y = y / Math.pow(1 + y * y * y * y, 0.25) * gain;
            int v = (int) Math.round(Math.max(-1, Math.min(1, y)) * 32000);
            in[i * 2] = (byte) v;
            in[i * 2 + 1] = (byte) (v >> 8);
        }
        return to.feed(in, in.length);
    }
}
