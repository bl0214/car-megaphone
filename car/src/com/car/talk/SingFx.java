package com.car.talk;

/**
 * K 歌的人声怎么修，全是算术，不碰系统。
 *   每支话筒：去掉低频的闷响 → 防啸叫 → 没人唱就关上，免得把车里的歌又收进去 → 离得远近不同也拉到差不多响 → 压一压忽大忽小；
 *   合在一起：加混响 → 限幅，几个人一起吼也不破音。
 */
final class SingFx {
    static final int RATE = 48000;

    private SingFx() { }

    /** 二阶滤波 */
    static final class Bi {
        private float b0, b1, b2, a1, a2, p, q;

        private static Bi of(double b0, double b1, double b2, double a0, double a1, double a2) {
            Bi f = new Bi();
            f.b0 = (float) (b0 / a0); f.b1 = (float) (b1 / a0); f.b2 = (float) (b2 / a0); f.a1 = (float) (a1 / a0); f.a2 = (float) (a2 / a0);
            return f;
        }
        /** 高通 */
        static Bi high(double hz, double q) {
            double w = 2 * Math.PI * hz / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q);
            return of((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
        }
        /** 只动这个频率附近 */
        static Bi bell(double hz, double q, double db) {
            double w = 2 * Math.PI * hz / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), g = Math.pow(10, db / 40);
            return of(1 + al * g, -2 * c, 1 - al * g, 1 + al / g, -2 * c, 1 - al / g);
        }
        float run(float x) {
            float y = b0 * x + p;
            p = b1 * x - a1 * y + q;
            q = b2 * x - a2 * y;
            return y;
        }
    }

    /**
     * 防啸叫。话筒离喇叭太近，声音绕着圈越来越响，就是一个很纯、音高一动不动的音；
     * 人唱得再稳，音高也会晃，还带着泛音。认出来就把那个频率挖掉，顺手把这支话筒调小一点。
     */
    static final class Howl {
        private static final int N = 1024, SURE = 12, MOST = 6, LIFE = 30 * RATE / N;
        private final float[] in = new float[N];
        private final double[] re = new double[N], im = new double[N], pow = new double[N / 2];
        private final Bi[] cut = new Bi[MOST];
        private final int[] age = new int[MOST];
        private int n, same;
        private double last;
        private float duck = 1;
        /** 认出来过几次；最近一次离现在多少秒 */
        volatile int count;
        private int since = 1 << 20;

        boolean hot() { return since < 5 * RATE / N; }

        float run(float x) {
            for (Bi b : cut) if (b != null) x = b.run(x);
            in[n++] = x;
            if (n == N) { n = 0; look(); }
            return x * duck;
        }

        private void look() {
            since++;
            duck = Math.min(1, duck * 1.0015f);
            for (int i = 0; i < MOST; i++) if (cut[i] != null && ++age[i] > LIFE) cut[i] = null;
            double sum = 0, all = 0;
            for (int i = 0; i < N; i++) {
                re[i] = in[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
                im[i] = 0;
                sum += in[i] * in[i];
            }
            if (sum / N < 0.0004) { same = 0; return; }         // -34 dB 以下，还不碍事
            EchoPath.fft(re, im, false);
            int k = 3;
            for (int i = 2; i < N / 2 - 1; i++) {
                pow[i] = re[i] * re[i] + im[i] * im[i] + 1e-12;
                all += pow[i];
                if (pow[i] > pow[k] && i > 2) k = i;
            }
            if (k + 1 >= N / 2 - 1 || pow[k - 1] + pow[k] + pow[k + 1] < 0.8 * all) { same = 0; return; }
            double a = Math.log(pow[k - 1]), b = Math.log(pow[k]), c = Math.log(pow[k + 1]), hz = (k + (a - c) / (2 * (a - 2 * b + c))) * RATE / N;
            if (Math.abs(hz - last) > 2 + hz * 0.0008) { same = 0; last = hz; return; }
            last += (hz - last) * 0.3;
            if (++same < SURE) return;
            same = 0;
            count++;
            since = 0;
            duck *= 0.8f;
            int at = 0;
            for (int i = 0; i < MOST; i++) if (cut[i] == null) { at = i; break; } else if (age[i] > age[at]) at = i;
            cut[at] = Bi.bell(last, 6, -30);
            age[at] = 0;
        }
    }

    /**
     * 一支话筒。没人唱的时候，话筒收到的是车里正在放的歌，不能又放一遍：
     *   记着这个人一般唱多响，比它小一截的往下压，越小压得越多；车里的歌越响，压得越早；
     *   歌的响度变化小，人唱歌有停顿、变化大，这样分得出是不是有人在唱，免得把歌当成人声来学。
     */
    static final class Voice {
        /** 手机上调的音量，1 = 原样 */
        volatile float gain = 1;
        /** 刚才最高到多少，0~1；正在唱 */
        volatile float top;
        volatile boolean open;
        final Howl howl = new Howl();
        private final Bi low = Bi.high(110, 0.7);
        /** 分贝。这个人一般唱多响；这三秒、上三秒里最小和最大多响 */
        private double mean = -18, lo = 0, hi = -90, lo0 = -60, hi0 = -60;
        private double fast = 1e-9, slow = 1e-6;
        private int blocks;
        private float press, amp;

        private static double db(double power) { return 10 * Math.log10(power); }
        private static double fit(double v, double a, double b) { return Math.max(a, Math.min(b, v)); }

        /** 原地改。每次 5 毫秒 */
        void run(float[] x, int n) {
            double p = 1e-10;
            for (int i = 0; i < n; i++) { x[i] = howl.run(low.run(x[i])); p += x[i] * x[i] / n; }
            fast = Math.max(p, fast * 0.8);
            slow += (p - slow) * 0.025;
            double s = db(slow);
            lo = Math.min(lo, s);
            hi = Math.max(hi, s);
            if (++blocks == 600) {
                double a = Math.min(lo, lo0), b = Math.max(hi, hi0) - 3;
                if (b - a > 9 && b > -33) mean += (fit(b, -22, -8) - mean) * (b > mean ? 0.6 : 0.3);
                lo0 = lo; hi0 = hi; lo = 0; hi = -90; blocks = 0;
            }
            /* 比「歌大约多响」高 9 分贝才算人声；这条线离他平时唱的响度 6 到 14 分贝。低过这条线，每低 1 分贝多压 2.5 */
            double under = fit(Math.min(lo, lo0) + 9, mean - 14, mean - 6) - db(fast);
            float to = (float) Math.pow(10, (-17 - mean - fit(under, 0, 16) * 2.5) / 20) * gain, step = (to - amp) / n, t = 0, c = 1;
            open = under < 2;
            for (int i = 0; i < n; i++) {
                float v = x[i] * (amp += step), a = Math.abs(v);
                press = a > press ? press + (a - press) * 0.007f : press * 0.9998f;           // 太响的压一压：3 毫秒压下去，100 毫秒放开
                if ((i & 7) == 0) c = press > 0.35f ? (float) Math.pow(press / 0.35f, -0.66) : 1;
                x[i] = v *= c;
                if (v > t) t = v; else if (-v > t) t = -v;
            }
            top = t;
        }
    }

    /** 混响：八个长短不同的回声叠在一起，再打散。左右耳错开一点，听着宽 */
    static final class Room {
        private static final int[] COMB = {1215, 1293, 1390, 1476, 1548, 1623, 1695, 1760}, PASS = {605, 480, 371, 245};
        private static final int WIDE = 25, LATE = RATE / 40;
        private final float[][][] comb = new float[2][COMB.length][], pass = new float[2][PASS.length][];
        private final int[][] ci = new int[2][COMB.length], pi = new int[2][PASS.length];
        private final float[][] damp = new float[2][COMB.length];
        private final float[] pre = new float[LATE];
        private final Bi low = Bi.high(250, 0.7);
        private int at;

        Room() {
            for (int c = 0; c < 2; c++) {
                for (int i = 0; i < COMB.length; i++) comb[c][i] = new float[COMB[i] + c * WIDE];
                for (int i = 0; i < PASS.length; i++) pass[c][i] = new float[PASS[i] + c * WIDE];
            }
        }

        /** 一个采样进，左右两个出 */
        void run(float x, float[] out) {
            float in = pre[at] * 0.05f;
            pre[at] = low.run(x);
            if (++at == LATE) at = 0;
            for (int c = 0; c < 2; c++) {
                float s = 0;
                for (int i = 0; i < COMB.length; i++) {
                    float[] b = comb[c][i];
                    int k = ci[c][i];
                    float y = b[k];
                    s += y;
                    damp[c][i] = y * 0.7f + damp[c][i] * 0.3f + 1e-20f;
                    b[k] = in + damp[c][i] * 0.84f;
                    ci[c][i] = k + 1 == b.length ? 0 : k + 1;
                }
                for (int i = 0; i < PASS.length; i++) {
                    float[] b = pass[c][i];
                    int k = pi[c][i];
                    float y = b[k], z = y - s;
                    b[k] = s + y * 0.5f;
                    s = z;
                    pi[c][i] = k + 1 == b.length ? 0 : k + 1;
                }
                out[c] = s;
            }
        }
    }

    /** 几支话筒合好以后的最后一道。限幅先看 1 毫秒后面有多响，提前压下去，不会削平 */
    static final class Mix {
        private static final int AHEAD = 64;
        private static final float TOP = 0.88f;
        private final Room room = new Room();
        private final float[] lr = new float[2], line = new float[AHEAD * 2];
        private float down = 1, goal = 1, vol, wet;
        private int at, left;

        /** @param dry 合好的人声 @param out 立体声，左右交错，2n 个 */
        void run(float[] dry, int n, float volume, float echo, short[] out) {
            for (int i = 0; i < n; i++) {
                vol += (volume - vol) * 0.001f;               // 拖滑块不会有「刺啦」声
                wet += (echo - wet) * 0.001f;
                float x = dry[i] * vol;
                room.run(x, lr);
                float l = x + lr[0] * wet, r = x + lr[1] * wet, a = Math.max(Math.abs(l), Math.abs(r)), need = a > TOP ? TOP / a : 1;
                if (need <= goal) { goal = need; left = AHEAD * 8; } else if (--left < 0) goal += (Math.min(1, need) - goal) * 0.0002f;
                down += (goal - down) * 0.07f;
                out[i * 2] = shorten(line[at] * down);
                out[i * 2 + 1] = shorten(line[at + 1] * down);
                line[at] = l;
                line[at + 1] = r;
                at = (at + 2) % line.length;
            }
        }
        private static short shorten(float v) { return (short) (Math.max(-1, Math.min(1, v)) * 32767); }
    }

    /** 滑块 0~10 → 倍数。7 = 和伴奏差不多响，一格 2 dB */
    static float volume(int v) { return v <= 0 ? 0 : (float) Math.pow(10, (v - 7) * 2 / 20.0); }
    static float echo(int v) { return Math.max(0, Math.min(10, v)) * 0.06f; }
    /** 伴奏：10 = 原样，一格 2 dB */
    static float song(int v) { return v <= 0 ? 0 : (float) Math.pow(10, (v - 10) * 2 / 20.0); }
}
