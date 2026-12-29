package com.car.talk;

import java.io.ByteArrayOutputStream;

/**
 * 流式改采样率：任意采样率、任意声道进来，单声道出去；歌曲可以顺手把响度拉齐。
 *
 * 流式：一段一段送进来，段与段之间没有接缝，整首歌不用一次放进内存。
 * 响度：歌与歌之间、主歌与副歌之间音量差很大，车外小喇叭上轻的部分会完全听不见，
 * 所以缓慢地把平均响度拉到同一水平；低于 140Hz 的部分喇叭放不出来还会破音，直接滤掉。
 */
final class RateStream {
    private static final double TARGET = 0.15 * 32767;

    private final int ch, up, down, half, phases;
    private final float[][] taps;
    private float[] hist;             // 最近的单声道输入
    private int histLen;              // hist 里有效样本数
    private long outN = 0;            // 已输出样本数
    private long base = 0;            // hist[0] 对应的输入样本序号
    private double z1, z2, b0, b1, b2, a1, a2;
    private double env = 0, gain = 1;
    private final boolean shape;

    /** @param shape true = 滤低频并拉齐响度（歌曲）；false = 只转采样率（麦克风、音效） */
    RateStream(int inRate, int channels, int outRate, boolean shape) {
        this.shape = shape;
        ch = Math.max(1, channels);
        int g = gcd(inRate, outRate);
        down = inRate / g;
        up = outRate / g;
        double r = Math.max(1.0, inRate / (double) outRate);
        half = (int) Math.ceil(14 * r);
        phases = up;
        taps = new float[Math.min(phases, 640)][];
        double fc = 0.4375 * Math.min(inRate, outRate) / inRate;
        for (int p = 0; p < taps.length; p++) {
            double frac = p / (double) taps.length;
            float[] t = new float[2 * half + 1];
            double sum = 0;
            for (int i = -half; i <= half; i++) {
                double x = i - frac;
                double w = Math.abs(x) >= half + 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * x / (half + 1));
                double s = Math.abs(x) < 1e-9 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x);
                t[i + half] = (float) (s * w);
                sum += s * w;
            }
            for (int i = 0; i < t.length; i++) t[i] /= (float) sum;
            taps[p] = t;
        }
        hist = new float[8192 + 4 * half];
        histLen = half;               // 前面补 half 个 0，第一个输出对准第一个输入
        base = -half;
        double w = 2 * Math.PI * 140.0 / outRate, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al;
        b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }

    private static int gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }

    /** 响度接着另一段的来，换了位置不会忽大忽小 */
    void like(RateStream was) { env = was.env; gain = was.gain; }

    /** 送入一段交错排列的 PCM16，返回这段转出来的 PCM16 */
    byte[] feed(byte[] in, int len) {
        int frames = len / 2 / ch;
        if (histLen + frames > hist.length) hist = java.util.Arrays.copyOf(hist, histLen + frames + 4 * half);
        for (int f = 0; f < frames; f++) {
            int s = 0;
            for (int c = 0; c < ch; c++) {
                int p = (f * ch + c) * 2;
                s += (short) ((in[p] & 0xFF) | (in[p + 1] << 8));
            }
            hist[histLen++] = s / (float) ch;
        }
        return drain();
    }

    /** 到目前为止输出了多少个采样；第 n 个输出对应第 n * 输入采样率 / 输出采样率 个输入 */
    long produced() { return outN; }

    /** 结尾补静音，把滤波器里剩下的声音吐出来 */
    byte[] flush() { return feed(new byte[(half + 1) * 2 * ch], (half + 1) * 2 * ch); }

    private byte[] drain() {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        while (true) {
            long num = outN * down;
            long idx = num / up;                              // 对应的输入位置（整数部分）
            int c = (int) (idx - base);
            if (c + half + 1 > histLen) break;
            int p = (int) (num % up);
            float[] t = taps[phases == taps.length ? p : (int) ((long) p * taps.length / phases)];
            double v = 0;
            for (int i = 0, k = c - half; i < t.length; i++, k++) if (k >= 0) v += t[i] * hist[k];
            int s = MixTrack.limit(shape ? level(v) : v);
            o.write(s);
            o.write(s >> 8);
            outN++;
        }
        /* 丢掉以后用不到的历史 */
        int keepFrom = (int) (outN * down / up - base) - half - 1;
        if (keepFrom > 4096) {
            System.arraycopy(hist, keepFrom, hist, 0, histLen - keepFrom);
            histLen -= keepFrom;
            base += keepFrom;
        }
        return o.toByteArray();
    }

    private double level(double x) {
        double y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b2 * x - a2 * y;
        env += ((y * y) - env) * ((y * y) > env ? 0.004 : 0.0004);
        double rms = Math.sqrt(env);
        double want = rms < 60 ? gain : Math.max(0.35, Math.min(4.0, TARGET / rms));
        gain += (want - gain) * (want < gain ? 0.0010 : 0.00012);
        return y * gain;
    }
}
