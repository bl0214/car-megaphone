package com.car.talk;

/**
 * 量出「车里的歌从放出来到被麦克风录到」晚了多少。
 *
 * 唱的人跟着车里听到的歌唱，所以只要知道麦克风里的歌比曲子本身晚多少毫秒，
 * 把人声往前挪同样多，车外听到的就是正好合拍的。功放、混响、系统缓冲各占多少
 * 不用猜，直接拿麦克风拾到的歌和原曲做互相关，量出来是多少就是多少。
 *
 * 用相位谱（GCC-PHAT）而不是普通互相关：音乐本身有节拍，普通互相关每隔一拍
 * 就有一个差不多高的峰，容易认错；只看相位时，真正的延迟是一根孤立的尖峰。
 *
 * 人声盖过歌声时单独一段看不清，所以把每一段的结果累加：真正的延迟每段都在同一处，
 * 越加越高，其它的互相抵消。唱得再响，加上十几段也就清楚了。
 */
final class AlignFinder {
    static final int RATE = 8000;
    /** 可能的范围：-120 ~ +700ms */
    static final int MIN_LAG = -RATE * 120 / 1000, MAX_LAG = RATE * 700 / 1000;
    static final int WIN = RATE * 3;
    /** 尖峰高过这个数才当真。量错和根本没有歌的时候都在 5 上下 */
    static final double TRUST = 8;
    /** 麦克风比这还安静（约 -60 dB），说明车里没在外放，量出来的都是巧合 */
    private static final double QUIET = 32;
    private static final int N = 32768;

    private final double[] sum = new double[MAX_LAG - MIN_LAG + 1];
    private int parts = 0, same = 0, last = Integer.MIN_VALUE;

    static final class Hit {
        final int lagSamples;
        /** 尖峰比其余位置的起伏高多少倍，见 TRUST */
        final double score;
        Hit(int lag, double score) { this.lagSamples = lag; this.score = score; }
        int ms() { return Math.round(lagSamples * 1000f / RATE); }
    }

    /**
     * 再送进来 3 秒，返回到目前为止的结论；trusted() 之前都不算数。
     * @param mic  麦克风录到的 3 秒
     * @param song 曲子同一段，但前后各多取：从（麦克风起点 - MAX_LAG）开始，长 WIN + MAX_LAG - MIN_LAG
     */
    Hit add(short[] mic, short[] song) {
        double loud = 0;
        for (short v : mic) loud += v * v;
        if (Math.sqrt(loud / mic.length) < QUIET) return new Hit(0, 0);
        double[] c = correlate(mic, song);
        double e = 0;
        for (double v : c) e += v * v;
        double k = Math.sqrt(c.length / Math.max(1e-30, e));
        for (int j = 0; j < c.length; j++) sum[j] += c[j] * k;
        parts++;
        int best = 0;
        double all = 0;
        for (int j = 0; j < sum.length; j++) {
            if (Math.abs(sum[j]) > Math.abs(sum[best])) best = j;
            all += sum[j] * sum[j];
        }
        double rest = Math.sqrt(Math.max(1e-30, (all - sum[best] * sum[best]) / sum.length));
        /* 第 j 点 = 麦克风起点对上 song[j]；song[0] 在麦克风起点之前 MAX_LAG 处，所以延迟 = MAX_LAG - j */
        same = Math.abs(best - last) <= RATE / 500 ? same + 1 : 0;
        last = best;
        return new Hit(MAX_LAG - best, Math.abs(sum[best]) / rest);
    }

    /** 够高，而且加上新的一段以后还在同一处 */
    boolean trusted(Hit h) { return same >= 1 && h.score >= TRUST; }

    private static double[] correlate(short[] mic, short[] song) {
        double[] ar = new double[N], ai = new double[N], br = new double[N], bi = new double[N];
        for (int i = 0; i < Math.min(WIN, mic.length); i++) ar[i] = mic[i] * win(i, WIN);
        int sn = WIN + MAX_LAG - MIN_LAG;
        /* 截出来的一段两头是突然断开的，不抹平的话那一下会被当成线索，在范围边上冒出假峰 */
        for (int i = 0; i < Math.min(sn, song.length); i++) br[i] = song[i] * Math.min(1, Math.min(i, sn - 1 - i) / 80.0);
        fft(ar, ai, false);
        fft(br, bi, false);
        int lo = (int) (200L * N / RATE), hi = (int) (3300L * N / RATE);
        for (int k = 0; k < N; k++) {
            int f = Math.min(k, N - k);
            double re = br[k] * ar[k] + bi[k] * ai[k], im = bi[k] * ar[k] - br[k] * ai[k];
            double m = Math.sqrt(re * re + im * im);
            if (f < lo || f > hi || m < 1e-9) { ar[k] = 0; ai[k] = 0; }
            else { ar[k] = re / m; ai[k] = im / m; }
        }
        fft(ar, ai, true);
        return java.util.Arrays.copyOf(ar, MAX_LAG - MIN_LAG + 1);
    }

    private static double win(int i, int n) {
        int e = n / 12;
        double t = Math.min(1.0, Math.min(i, n - 1 - i) / (double) e);
        return 0.5 - 0.5 * Math.cos(Math.PI * t);
    }

    private static void fft(double[] re, double[] im, boolean inverse) {
        int n = re.length;
        for (int i = 1, j = 0; i < n; i++) {
            int bit = n >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) {
                double t = re[i]; re[i] = re[j]; re[j] = t;
                t = im[i]; im[i] = im[j]; im[j] = t;
            }
        }
        for (int len = 2; len <= n; len <<= 1) {
            int half = len / 2;
            double ang = (inverse ? 2 : -2) * Math.PI / len;
            double[] cs = new double[half], sn = new double[half];
            for (int k = 0; k < half; k++) { cs[k] = Math.cos(ang * k); sn[k] = Math.sin(ang * k); }
            for (int i = 0; i < n; i += len) {
                for (int k = 0; k < half; k++) {
                    int u = i + k, v = u + half;
                    double tr = re[v] * cs[k] - im[v] * sn[k], ti = re[v] * sn[k] + im[v] * cs[k];
                    re[v] = re[u] - tr; im[v] = im[u] - ti;
                    re[u] += tr;        im[u] += ti;
                }
            }
        }
        if (inverse) for (int i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
    }
}
