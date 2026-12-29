package com.car.talk;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * 车外放出去的声音，有多少又传回了车内麦克风。
 *
 * 送出去的每一片波形、什么时候发出的播放命令，我们都知道。拿它和麦克风里的声音对波形：对得上的那部分
 * 就是传回来的，对不上的是人说的话和底噪。每来一片麦克风的声音做一次：
 *   1. 找时间差：从发命令到声音进麦克风要 0.05~0.3 秒，每片都不一样，用互相关找（{@link #locate}）；
 *   2. 算传回来的路上被改成了什么样：最小二乘，32 毫秒长的滤波器（{@link #solve}）；
 *   3. 照着算出传回来的声音，交给 {@link LiveGain} 减掉，也据此判断这一刻是不是有人在说话。
 *
 * 人声和放出去的声音对不上波形，所以边说边响也算得准，不会把人声减掉。开窗、关窗当场就能看出来。
 */
final class EchoPath {
    private static final int RATE = 8000;
    /** 从发出播放命令到进麦克风，最早、最晚（采样） */
    private static final int SOON = RATE / 50, LATE = RATE * 34 / 100;
    /** 滤波器多长；主峰前面留几个 */
    private static final int TAPS = 256, LEAD = 40;
    private static final int N = 16384;
    /** 互相关的尖峰要比四周高多少倍才算找到了；和前几片的时间差接近的，低一点也信 */
    private static final double SURE = 6.2, NEAR = 4.6;

    private static final class Piece {
        final long at;              // 发出播放命令的时刻，按采样计
        final double[] y;
        double[] re, im;            // 频谱，用到时才算
        Piece(long at, double[] y) { this.at = at; this.y = y; }
    }
    private final List<Piece> pieces = new ArrayList<Piece>();

    /** 最近几片攒起来的统计量：越新的越算数 */
    private double[][] r = new double[TAPS][TAPS], rNow;
    private double[] p = new double[TAPS], pNow;
    private double[] h;
    private int lag = -1;

    /** 这一片里找到了没有；传回来的幅度是放出去的几成（没找到为 0） */
    boolean found;
    double part;
    /**
     * 这一片里传回来的大概有多响。找到了就是算出来的那个；没找到（人声太大、盖住了）按上一次学到的估，
     * 时间可能差一点，只能拿来比大小，不能拿来减
     */
    double[] guess;

    /** 时间差，毫秒，写日志用 */
    int lagMs() { return lag * 1000 / RATE; }

    /** 接着上一场学到的用：开窗关窗没变的话，第一片就准 */
    void follow(EchoPath old) {
        synchronized (old) {
            h = old.h;
            lag = old.lag;
        }
    }

    synchronized void played(double[] y, long atMs) {
        pieces.add(new Piece(atMs * RATE / 1000, y));
        while (pieces.size() > 6) pieces.remove(0);
    }

    /**
     * @param x 麦克风的一片，8 kHz
     * @param startMs 它第一个采样的时刻，和 played 的 atMs 同一个钟
     * @return 其中传回来的声音，和 x 一样长；没有就全是 0
     */
    synchronized double[] echo(double[] x, long startMs) {
        double[] out = new double[x.length];
        found = false;
        part = 0;
        long from = startMs * RATE / 1000;
        /* 早就响完了的不用留 */
        for (Iterator<Piece> it = pieces.iterator(); it.hasNext(); ) {
            Piece q = it.next();
            if (q.at + q.y.length + LATE + TAPS + RATE * 2 < from) it.remove();
        }
        List<Piece> near = new ArrayList<Piece>();
        for (Piece q : pieces) {
            long first = q.at + SOON - from, last = q.at + q.y.length + LATE - from;
            if (last > RATE / 20 && first < x.length - RATE / 20 && loud(q.y) >= 0.003) near.add(q);     // 只沾一点边的不算
        }
        guess = out;
        double[] ref = new double[x.length + TAPS], rest = x;
        /* 一片里常常有前后两片的声音。先找到的先减掉，剩下的里面再找另一片，就不会被盖住 */
        for (boolean more = true; more && !near.isEmpty(); ) {
            more = false;
            for (Iterator<Piece> it = near.iterator(); it.hasNext(); ) {
                Piece q = it.next();
                int d = locate(q, rest, (int) (q.at - from));
                if (d < 0) continue;
                it.remove();
                more = found = true;
                lag = d;
                put(ref, q, from, d);
            }
            if (!more) break;
            solve(x, ref);
            out = through(ref, x.length);
            if (!near.isEmpty()) {
                rest = x.clone();
                for (int t = 0; t < x.length; t++) rest[t] -= out[t];
            }
        }
        if (found) {
            learn();
            double e = 0, y = 0;
            for (int t = 0; t < x.length; t++) { e += out[t] * out[t]; y += ref[t + TAPS] * ref[t + TAPS]; }
            part = y > 0 ? Math.sqrt(e / y) : 0;
        }
        guess = out;
        /* 没找到的那几片，按已经知道的时间差估个大概 */
        if (h != null && lag >= 0 && !near.isEmpty()) {
            for (Piece q : near) put(ref, q, from, lag);
            guess = through(ref, x.length);
        }
        return out;
    }

    /** 照学到的样子，放出去的 y 传回来该是什么；第 0 个采样对着开始放的时刻 */
    synchronized double[] expect(double[] y, int n) {
        double[] ref = new double[n + TAPS];
        put(ref, new Piece(0, y), 0, lag);
        return through(ref, n);
    }

    /** 参考：把放出去的一片按时间差摆好，主峰对在第 LEAD 个系数上。前面多留 TAPS 个，开头也算得准 */
    private static void put(double[] ref, Piece q, long from, int lag) {
        int at = (int) (q.at - from) + lag - LEAD + TAPS;
        for (int i = Math.max(0, -at); i < q.y.length && at + i < ref.length; i++) ref[at + i] += q.y[i];
    }

    private double[] through(double[] ref, int n) {
        double[] o = new double[n];
        for (int t = 0; t < n; t++) {
            double v = 0;
            for (int k = 0; k < TAPS; k++) v += h[k] * ref[t + TAPS - k];
            o[t] = v;
        }
        return o;
    }

    /**
     * 互相关找时间差：各频率一视同仁（只看相位），尖峰最尖。找不到返回 -1。
     * 关着窗时传回来的只有低音，高音那边全是人声和底噪，所以低音单独再找一遍。
     */
    private int locate(Piece q, double[] x, int offset) {
        if (q.re == null) {
            q.re = java.util.Arrays.copyOf(q.y, N);
            q.im = new double[N];
            fft(q.re, q.im, false);
        }
        double[] xr = new double[N], xi = new double[N];
        int a = Math.max(0, offset + SOON), b = Math.min(x.length, offset + q.y.length + LATE);
        System.arraycopy(x, a, xr, a, b - a);
        fft(xr, xi, false);
        int d = locate(q, xr, xi, offset, 300, 1100);
        return d >= 0 ? d : locate(q, xr, xi, offset, 300, 3400);
    }

    private int locate(Piece q, double[] xr, double[] xi, int offset, int from, int to) {
        int lo = from * N / RATE, hi = to * N / RATE;
        double most = 0;
        for (int k = lo; k < hi; k++) most = Math.max(most, q.re[k] * q.re[k] + q.im[k] * q.im[k]);
        double[] a = new double[N], b = new double[N];
        for (int k = lo; k < hi; k++) {
            double yy = q.re[k] * q.re[k] + q.im[k] * q.im[k];
            if (yy < most * 1e-6) continue;
            double re = xr[k] * q.re[k] + xi[k] * q.im[k], im = xi[k] * q.re[k] - xr[k] * q.im[k], m = Math.sqrt(re * re + im * im) + 1e-20;
            a[k] = re / m;
            b[k] = im / m;
        }
        fft(a, b, true);
        /* 结果的虚部、实部合起来是包络，路上反相了也一样找得到 */
        double top = 0, close = 0, sum = 0;
        int best = -1, beside = -1, n = 0;
        for (int d = SOON; d <= LATE; d++) {
            int i = (offset + d) & (N - 1);
            double v = a[i] * a[i] + b[i] * b[i];
            sum += v;
            n++;
            if (v > top) { top = v; best = d; }
            if (lag >= 0 && Math.abs(d - lag) <= RATE / 25 && v > close) { close = v; beside = d; }
        }
        if (Math.sqrt(top / (sum / n)) >= SURE) return best;
        return Math.sqrt(close / (sum / n)) >= NEAR ? beside : -1;
    }

    /** 最小二乘。前几片的也算上一部分，边说边响时更稳 */
    private void solve(double[] x, double[] ref) {
        final double keep = 0.5;
        int n = x.length;
        double[][] now = new double[TAPS][TAPS];
        double[] p = new double[TAPS];
        /* 第一行直接算，其余沿对角线递推 */
        for (int k = 0; k < TAPS; k++) {
            double s = 0;
            for (int t = 0; t < n; t++) s += ref[t + TAPS] * ref[t + TAPS - k];
            now[0][k] = s;
        }
        for (int i = 1; i < TAPS; i++) for (int k = i; k < TAPS; k++) {
            now[i][k] = now[i - 1][k - 1] + ref[TAPS - i] * ref[TAPS - k] - ref[n + TAPS - i] * ref[n + TAPS - k];
        }
        for (int k = 0; k < TAPS; k++) {
            double s = 0;
            for (int t = 0; t < n; t++) s += x[t] * ref[t + TAPS - k];
            p[k] = keep * this.p[k] + s;
        }
        for (int i = 0; i < TAPS; i++) for (int k = i; k < TAPS; k++) now[i][k] += keep * r[i][k];
        rNow = now;
        pNow = p;

        /* 乔列斯基分解；对角线加一点，参考里没有的频率不去硬算 */
        double ridge = now[0][0] * 2e-3 + 1e-9;
        double[][] l = new double[TAPS][TAPS];
        for (int i = 0; i < TAPS; i++) for (int k = 0; k <= i; k++) {
            double s = now[k][i] + (i == k ? ridge : 0);
            for (int q = 0; q < k; q++) s -= l[i][q] * l[k][q];
            l[i][k] = i == k ? Math.sqrt(Math.max(s, 1e-12)) : s / l[k][k];
        }
        double[] z = new double[TAPS];
        for (int i = 0; i < TAPS; i++) {
            double s = p[i];
            for (int q = 0; q < i; q++) s -= l[i][q] * z[q];
            z[i] = s / l[i][i];
        }
        h = new double[TAPS];
        for (int i = TAPS - 1; i >= 0; i--) {
            double s = z[i];
            for (int q = i + 1; q < TAPS; q++) s -= l[q][i] * h[q];
            h[i] = s / l[i][i];
        }
    }

    private void learn() { r = rNow; p = pNow; }

    private static double loud(double[] y) {
        double s = 0;
        for (double v : y) s += v * v;
        return Math.sqrt(s / Math.max(1, y.length));
    }

    // ---------------------------------------------------------------- FFT

    private static final double[] COS = new double[N / 2], SIN = new double[N / 2];
    static { for (int i = 0; i < N / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N); } }

    /** 原地，长度是 2 的几次方，最长 N；反变换不除以长度（只比大小） */
    static void fft(double[] re, double[] im, boolean inverse) {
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
            int half = len / 2, step = N / len;
            for (int j = 0; j < half; j++) {
                double c = COS[j * step], s = inverse ? SIN[j * step] : -SIN[j * step];
                for (int i = j; i < n; i += len) {
                    int v = i + half;
                    double tr = re[v] * c - im[v] * s, ti = re[v] * s + im[v] * c;
                    re[v] = re[i] - tr;
                    im[v] = im[i] - ti;
                    re[i] += tr;
                    im[i] += ti;
                }
            }
        }
    }
}
