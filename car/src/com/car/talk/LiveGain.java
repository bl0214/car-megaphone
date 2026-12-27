package com.car.talk;

import java.util.Arrays;
import java.util.Locale;

/**
 * 车内麦克风实时喊话的第一级：先把说话声拉到正常大小，再交给 StreamDsp、LiveLoud。
 *
 * 为什么要有它：后面两级的放大倍数是按「说话声接近满幅、车外传回来 -24 dB」定死的。坦克400 的麦克风
 * 离得远、录到的说话声只有 -34 dB 左右，照那个倍数放出去比「松手播出」小 19 dB。传回来的声音也同样小
 * （-44 dB 以下），所以把两样一起放大，后面看到的还是它熟悉的样子。
 *
 * 放大以后要防的是车外的声音又被录进来、再放一遍。{@link EchoPath} 对着波形算出这一刻传回来了多少，
 * 这里先减掉，再逐 20 毫秒判断：
 *   · 有人在说话：放大到正常；
 *   · 只剩传回来的声音：压掉；
 *   · 什么都没有：底噪不跟着放大。
 */
final class LiveGain {
    private static final int MS = 20;
    /** 拉完以后说话声的峰值，约 -15 dBFS：再大后面也只是压得更平 */
    private static final double GOAL = 0.18;
    /** 最多放大 22 dB */
    private static final double MAX = 12.6;
    /** 减过以后还剩下的，后面两级能稳住的最多是放出去的 -24 dB */
    private static final double SAFE = 0.063;
    /** 说话声的峰值不到底噪的这么多倍（约 36 dB），自动降噪 */
    private static final double NOISY = 120;
    /** 比底噪响多少倍才算说话 */
    private static final double OVER_NOISE = 2.4;
    /** 减完以后大约还剩几成；要比剩下的响一倍才算说话 */
    private static final double REST = 0.4;

    private final int frame;
    private final EchoPath path = new EchoPath();
    private final Loud.Cross split, splitE;
    private final double[] hp, hz = new double[2], hzE = new double[2];
    private final StreamEnhancer.NoiseReducer nr = new StreamEnhancer.NoiseReducer();

    /** 说话声的峰值；传回来的占放出去的几成 */
    private double voice, back = 0;
    private final double[] noise = {0, 0};
    private final double[][] lows = new double[2][15];
    private int lowAt = 0;

    private double g = 1, last = 0, changed = 1;
    private int hang = 0;
    /** 上一片的最后一格还在说 */
    private boolean talking;
    private long spokeAt = 0;
    private String note = "";

    /**
     * @param voice 上次学到的 {@link #voice()}，没有给 0
     * @param before 上一场，接着用它学到的；没有给 null
     */
    LiveGain(int rate, double voice, LiveGain before) {
        if (before != null) path.follow(before.path);
        frame = rate * MS / 1000;
        split = new Loud.Cross(rate, 850);
        splitE = new Loud.Cross(rate, 850);
        hp = Loud.hp(rate, 280);
        for (double[] l : lows) Arrays.fill(l, 1);
        this.voice = voice <= 0 ? 0 : Math.max(0.003, Math.min(1, voice));
    }

    /** 说话声的峰值。存着下次一开口就用 */
    synchronized double voice() { return voice; }
    /** 最近一次有人说话的时刻，和 startMs 同一个钟；0 = 还没有 */
    synchronized long spokeAt() { return spokeAt; }
    /** 车外的声音传回来得太多（多半是开着窗），已经收小了 */
    synchronized boolean leaky() { return back > 0.02; }
    String note() { return note; }
    /** 现在放大几倍；还没处理过是 1 */
    double up() { return last == 0 ? 1 : last; }
    /** 这一片比上一片多放大了几倍。后面按「这一场最响有多响」判断的地方要跟着改 */
    double changed() { return changed; }

    /** 车外从 atMs 起放出了这一片（8 kHz） */
    void played(byte[] pcm, long atMs) { path.played(Rates.doubles(pcm), atMs); }

    /**
     * 处理一片，8 kHz。长度要是 20 毫秒的整数倍（零头按前一格的倍数放大）
     * @param startMs 这一片第一个采样进麦克风的时刻
     */
    synchronized byte[] process(byte[] pcm, long startMs) {
        double[] x = Rates.doubles(pcm);
        int m = x.length / frame;
        if (m == 0) return pcm;
        double[] own = path.echo(x, startMs), top = new double[m];
        for (int i = 0; i < x.length; i++) x[i] -= own[i];
        double[][] e = levels(x, split, hz, top), may = levels(path.guess, splitE, hzE, null);
        smear(may, !path.found);
        /* 降噪要在放大之前做：放大倍数一直在变，放在后面会把底噪估错。没开降噪的，说话声比底噪
           高不出多少时也做：放大了二十几倍，底噪跟着响，句子之间会「呼呼」的 */
        if (x.length % 128 == 0) {
            double[] y = new double[x.length];
            for (int i = 0; i < y.length; i++) y[i] = x[i] * 32768;
            nr.process(y, y.length);
            boolean hiss = voice > 0 && voice < NOISY * Math.hypot(noise[0], noise[1]);
            if (StreamDsp.NR_ON || hiss) for (int i = 0; i < y.length; i++) x[i] = y[i] / 32768;
        }
        if (path.found) back = back == 0 ? path.part : Math.max(path.part, back + 0.3 * (path.part - back));

        listen(e);
        int[] what = judge(e, may);
        double loud = 0;
        int talk = 0, echo = 0;
        for (int k = 0; k < m; k++) {
            if (what[k] == TALK) { talk++; loud = Math.max(loud, top[k]); spokeAt = startMs + (k + 1) * MS; }
            if (what[k] == ECHO) echo++;
        }
        /* 只响了一两格的多半是磕碰声，不拿来定大小 */
        if (talk >= 4) voice = voice == 0 || loud > voice ? loud : Math.max(loud, voice * 0.93);
        talking = what[m - 1] == TALK;
        double up = voice == 0 ? 1 : Math.max(1, Math.min(MAX, GOAL / voice));
        if (back > 0) up = Math.max(1, Math.min(up, SAFE / (REST * back)));
        changed = last == 0 ? 1 : up / last;
        last = up;

        /* 每一格放大多少：开口前 40 毫秒就放开，说完留 200 毫秒再收 */
        double[] want = new double[m];
        for (int k = 0; k < m; k++) {
            boolean on = what[k] == TALK || k + 1 < m && what[k + 1] == TALK || k + 2 < m && what[k + 2] == TALK;
            if (what[k] == TALK) hang = 10;
            else if (hang > 0) { hang--; on |= what[k] != ECHO || hang > 6; }
            want[k] = on ? up : what[k] == ECHO ? 0.05 * up : 0.3 * up;
        }
        double go = 1 - Math.exp(-1.0 / (frame * 0.25)), stop = 1 - Math.exp(-1.0 / (frame * 1.5));
        for (int i = 0; i < x.length; i++) {
            double w = want[Math.min(m - 1, i / frame)];
            g += (w > g ? go : stop) * (w - g);
            x[i] *= g;
        }
        note = String.format(Locale.US, "放大=%.1fdB 说话=%d%% 传回=%d%% 说话峰值=%.1f 底噪=%.1f/%.1f 传回来=%s",
                db(up), talk * 100 / m, echo * 100 / m, db(voice), db(noise[0]), db(noise[1]),
                path.found ? String.format(Locale.US, "%.0fdB 晚%dms", db(path.part), path.lagMs()) : "没有");
        return Rates.bytes(x);
    }

    private static final int NONE = 0, ECHO = 1, TALK = 2;

    /** 每一格是有人在说、只剩传回来的声音，还是什么都没有 */
    private int[] judge(double[][] e, double[][] may) {
        int[] r = new int[e[0].length];
        for (int k = 0; k < r.length; k++) {
            boolean some = false;
            for (int b = 0; b < 2; b++) {
                double own = may[b][k];
                if (e[b][k] > OVER_NOISE * noise[b] && e[b][k] > 2 * REST * own) r[k] = TALK;
                some |= own > 0.7 * noise[b];
            }
            if (r[k] != TALK && some) r[k] = ECHO;
        }
        /* 车外正响着的时候，不到 60 毫秒的一小截不是在说话，是传回来的声音碰巧冒了个尖 */
        for (int k = 0, to; k < r.length; k = to) {
            for (to = k + 1; to < r.length && (r[to] == TALK) == (r[k] == TALK); ) to++;
            if (r[k] != TALK || to - k >= 3 || to == r.length || k == 0 && talking) continue;
            if (k > 0 && r[k - 1] == ECHO || r[to] == ECHO) Arrays.fill(r, k, to, ECHO);
        }
        return r;
    }

    /** 声音停了，车里还有一点余响，慢慢退；时间差是估的时候，前后各放宽一格 */
    private void smear(double[][] may, boolean loose) {
        for (int b = 0; b < 2; b++) {
            double[] m = may[b], was = m.clone();
            for (int k = 0; k < m.length; k++) {
                double v = was[k];
                if (loose && k > 0) v = Math.max(v, was[k - 1]);
                if (loose && k + 1 < m.length) v = Math.max(v, was[k + 1]);
                tail[b] = m[k] = Math.max(v, tail[b] * 0.62);
            }
        }
    }
    private final double[] tail = new double[2];

    /** 底噪：最近 3 秒里最安静的时候。全是零的（麦克风还没真正打开）不算 */
    private void listen(double[][] e) {
        for (int k = 0; k + 10 <= e[0].length; k += 10) {
            for (int b = 0; b < 2; b++) {
                double low = 1;
                for (int i = k; i + 3 <= k + 10; i++) {
                    double v = Math.sqrt((e[b][i] * e[b][i] + e[b][i + 1] * e[b][i + 1] + e[b][i + 2] * e[b][i + 2]) / 3);
                    if (v > 1e-5) low = Math.min(low, v);
                }
                lows[b][lowAt] = low;
            }
            lowAt = (lowAt + 1) % lows[0].length;
        }
        for (int b = 0; b < 2; b++) {
            double n = 1;
            for (double v : lows[b]) n = Math.min(n, v);
            noise[b] = n >= 1 ? 0.0005 : n * 1.1;
        }
    }

    /** 两个频段每 20 毫秒的幅度；top 不为空时顺便记每格的峰值 */
    private double[][] levels(double[] x, Loud.Cross c, double[] z, double[] top) {
        int m = x.length / frame;
        double[][] e = new double[2][m];
        for (int k = 0; k < m; k++) {
            for (int i = k * frame; i < (k + 1) * frame; i++) {
                double v = Loud.biquad(x[i], hp, z);
                if (top != null) top[k] = Math.max(top[k], Math.abs(v));
                c.split(v);
                e[0][k] += c.lo * c.lo;
                e[1][k] += c.hi * c.hi;
            }
            for (int b = 0; b < 2; b++) e[b][k] = Math.sqrt(e[b][k] / frame);
        }
        return e;
    }

    private static double db(double v) { return 20 * Math.log10(v + 1e-6); }
}
