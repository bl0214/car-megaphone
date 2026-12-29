package com.car.talk;

import java.util.Arrays;

/**
 * 响度：在听得清的前提下，把声音推到喇叭能放的最响。
 *
 * 车外喇叭的音量命令（wave -p100）已经是最大，数字信号的峰值也不能超过满幅，
 * 所以「更响」只能靠三件事：
 *   · 小声说话先拉到正常音量，不管离话筒远近、嗓门大小；
 *   · 把力气花在听得见的频段：280 Hz 以下喇叭放不出来却最占幅度，切掉；
 *     分三段各自压平，让 1~4 kHz（人耳最灵敏、也是分辨字音的地方）跟低音一样响；
 *   · 把忽高忽低的峰值压下去。正常说话的峰值比平均高 15 dB 左右，压到 6~7 dB，
 *     同样的峰值下平均就响了 8 dB。
 *
 * 可以一片一片喂（手机话筒实时喊话），也可以整段处理（录音、行车语）。
 * 只给不会啸叫的场合用：车内麦克风的实时喊话仍走 StreamDsp，那里的放大倍数受回声限制。
 */
final class Loud {
    /**
     * 音量 0~10 档，压缩之后各推多少倍。用真人语速的句子加路噪、再用语音识别听写量出来的（同样的峰值、同样的噪声）：
     * 3 倍错 2 成多，6 倍错不到 1 成，9 倍几乎不错，再往上推反而开始变糊。
     * 7 档以下都推 6 倍，靠 {@link Render#gain} 分大小；峰值快到顶了，再往上只能靠推，10 档推到 9 倍。
     */
    private static final double[] PUSH = {6, 6, 6, 6, 6, 6, 6, 6, 7, 8, 9};
    /** 音效往限幅器里多推多少倍（5 到 8 dB） */
    private static final double[] SOUND_PUSH = {1.78, 1.78, 1.78, 1.78, 1.78, 1.78, 1.78, 1.78, 2, 2.25, 2.5};
    static double push(int level) { return PUSH[Math.max(0, Math.min(10, level))]; }
    static double soundPush(int level) { return SOUND_PUSH[Math.max(0, Math.min(10, level))]; }

    private static final double NOMINAL = 0.16;         // 拉齐后说话的平均幅度，约 -16 dBFS

    private final int frame;
    private final double maxUp, slow;
    private double drive;
    private final double[][] pre, z;
    private final Cross c1, c2;
    private final Band low, mid, high;
    private final Limiter out;

    private double level = NOMINAL, floor = 0.004, want = 1, up = 1, sum = 0;
    private int n = 0, quiet = 0;
    private boolean known;

    /** @param maxUp 最多放大多少倍。整段处理没有啸叫问题可以放开，实时的要留余地；0 = 已经拉齐过了，不用管 @param drive 压缩之后再推多少倍 */
    Loud(int rate, double maxUp, double drive) {
        this.maxUp = maxUp;
        this.drive = drive;
        frame = rate / 100;
        slow = 1 - Math.exp(-1.0 / (rate * 0.012));
        pre = new double[][]{hp(rate, 280), hp(rate, 280)};
        z = new double[pre.length][2];
        c1 = new Cross(rate, 850);
        c2 = new Cross(rate, 2300);
        /* 起压点、补偿：按说话的平均频谱定，压完以后三段差不多一样响 */
        low = new Band(rate, 0.060, 1.0);
        mid = new Band(rate, 0.026, 2.6);
        high = new Band(rate, 0.016, 3.6);
        out = new Limiter(rate);
    }

    /** 说着话调了音量 */
    void drive(double k) { drive = k; }

    /** 就地处理。喂进多少还多少，整体晚 {@link Limiter#delay} 个采样 */
    void feed(double[] x, int len) {
        for (int i = 0; i < len; i++) {
            double v = x[i];
            for (int k = 0; k < pre.length; k++) v = biquad(v, pre[k], z[k]);
            sum += v * v;
            if (++n >= frame) { follow(Math.sqrt(sum / n)); sum = 0; n = 0; }
            up += slow * (want - up);
            v *= up;

            c1.split(v);
            double l = c1.lo;
            c2.split(c1.hi);
            x[i] = out.step(soft(drive * (low.press(l) + mid.press(c2.lo) + high.press(c2.hi))));
        }
    }

    /** 每 10 毫秒看一次平均幅度，决定该放大多少。没人说话时不把底噪抬起来 */
    private void follow(double rms) {
        if (maxUp == 0) return;
        floor = rms < floor ? floor + 0.2 * (rms - floor) : Math.min(0.02, floor * 1.0008 + 1e-7);
        if (rms > Math.max(0.0015, floor * 3) && rms > level * 0.06) {
            quiet = 0;
            level = !known ? rms : level + (rms > level ? 0.15 : 0.01) * (rms - level);
            known = true;
        } else {
            quiet++;
        }
        double g = known ? Math.max(0.5, Math.min(maxUp, NOMINAL / level)) : 1;
        want = quiet > 30 ? g * 0.25 : g;
    }

    /** 0.6 以下原样，往上越来越平，永远不到 1.1 */
    static double soft(double v) {
        double a = Math.abs(v);
        if (a <= 0.6) return v;
        a = 0.6 + 0.5 * Math.tanh((a - 0.6) / 0.5);
        return v < 0 ? -a : a;
    }

    // ---------------------------------------------------------------- 整段

    /** 整段处理：先按整段的平均音量定好放大倍数，第一个字就是满的。@param level 音量档位 */
    static double[] whole(double[] x, int rate, int level) { return new Loud(rate, 120, push(level)).run(x, rate); }

    double[] run(double[] x, int rate) {
        known = true;
        level = active(x, rate);
        want = up = Math.max(0.5, Math.min(maxUp, NOMINAL / level));
        double[] b = Arrays.copyOf(x, x.length + out.delay);
        feed(b, b.length);
        return Arrays.copyOfRange(b, out.delay, b.length);
    }

    /** 说话部分的平均幅度：安静的地方不算 */
    private double active(double[] x, int rate) {
        double[][] w = new double[pre.length][2];
        int f = rate / 50, m = x.length / f;
        double[] e = new double[Math.max(1, m)];
        double top = 0, s = 0;
        for (int k = 0; k < m; k++) {
            for (int i = k * f; i < (k + 1) * f; i++) {
                double v = x[i];
                for (int q = 0; q < pre.length; q++) v = biquad(v, pre[q], w[q]);
                e[k] += v * v / f;
            }
            top = Math.max(top, e[k]);
        }
        int c = 0;
        for (double v : e) if (v > top * 0.01) { s += v; c++; }
        return Math.max(0.0003, c == 0 ? 0 : Math.sqrt(s / c));
    }

    // ---------------------------------------------------------------- 分频段压缩

    /** 四阶 Linkwitz-Riley 分频，两边加起来还是平的 */
    static final class Cross {
        final double[] lp, hp;
        final double[][] z = new double[4][2];
        double lo, hi;

        Cross(int rate, double fc) {
            lp = lp(rate, fc);
            hp = hp(rate, fc);
        }

        void split(double v) {
            lo = biquad(biquad(v, lp, z[0]), lp, z[1]);
            hi = biquad(biquad(v, hp, z[2]), hp, z[3]);
        }
    }

    /** 压缩器：超过起压点的部分，每涨 4 dB 只让它涨 1 dB */
    static final class Band {
        final double thr, makeup, atk, rel;
        double env = 0;

        Band(int rate, double thr, double makeup) {
            this.thr = thr;
            this.makeup = makeup;
            atk = 1 - Math.exp(-1.0 / (rate * 0.002));
            rel = 1 - Math.exp(-1.0 / (rate * 0.06));
        }

        double press(double v) {
            double a = Math.abs(v);
            env += (a > env ? atk : rel) * (a - env);
            return makeup * (env > thr ? v * Math.pow(thr / env, 0.75) : v);
        }
    }

    // ---------------------------------------------------------------- 限幅

    /** 提前看 4 毫秒的限幅器：峰值到来之前就把音量让下来，不削顶 */
    static final class Limiter {
        static final double CEIL = 0.985;
        final int delay;
        private final double[] line, need, held;
        private final double rel;
        private double g = 1, avg;
        private int p = 0;

        Limiter(int rate) {
            delay = Math.max(8, rate / 250);
            line = new double[delay];
            need = new double[delay];
            held = new double[delay];
            Arrays.fill(need, 1);
            Arrays.fill(held, 1);
            avg = delay;
            rel = 1 - Math.exp(-1.0 / (rate * 0.03));
        }

        double step(double x) {
            double a = Math.abs(x), y = line[p], low = 1;
            line[p] = x;
            need[p] = a > CEIL ? CEIL / a : 1;
            for (double v : need) if (v < low) low = v;
            g = low < g ? low : g + rel * (low - g);
            avg += g - held[p];
            held[p] = g;
            if (++p == delay) p = 0;
            return Math.max(-CEIL, Math.min(CEIL, y * avg / delay));
        }

        /** 整段过一遍，长度不变 */
        static double[] run(double[] x, int rate) {
            Limiter l = new Limiter(rate);
            double[] y = new double[x.length];
            for (int i = 0; i < x.length + l.delay; i++) {
                double v = l.step(i < x.length ? x[i] : 0);
                if (i >= l.delay) y[i - l.delay] = v;
            }
            return y;
        }
    }

    // ---------------------------------------------------------------- 滤波器（二阶 Butterworth）

    static double biquad(double in, double[] c, double[] z) {
        double o = c[0] * in + z[0];
        z[0] = c[1] * in - c[3] * o + z[1];
        z[1] = c[2] * in - c[4] * o;
        return o;
    }

    static double[] hp(double rate, double fc) {
        double w = 2 * Math.PI * fc / rate, cs = Math.cos(w), al = Math.sin(w) / 1.41421356, a0 = 1 + al;
        return new double[]{(1 + cs) / 2 / a0, -(1 + cs) / a0, (1 + cs) / 2 / a0, -2 * cs / a0, (1 - al) / a0};
    }

    private static double[] lp(double rate, double fc) {
        double w = 2 * Math.PI * fc / rate, cs = Math.cos(w), al = Math.sin(w) / 1.41421356, a0 = 1 + al;
        return new double[]{(1 - cs) / 2 / a0, (1 - cs) / a0, (1 - cs) / 2 / a0, -2 * cs / a0, (1 - al) / a0};
    }
}
