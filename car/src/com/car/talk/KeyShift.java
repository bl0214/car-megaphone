package com.car.talk;

import java.util.Arrays;

/**
 * 升降调：音高变，快慢不变。
 *   一段一段地读快或读慢，音高就变了；读完一段回到该在的位置，再读下一段；
 *   接的地方在附近找波形最像的，交叠着换过去，听不出接缝。
 * 进来第几个采样，出去还是第几个，前后最多差十几毫秒，所以画面、歌词不用跟着调。左右声道交错，一帧 = 左右各一个。
 */
final class KeyShift {
    static final int MOST = 6;
    private final int hop, lap, seek;
    private volatile double want = 1;
    private double rate = 1;
    /** 还用得着的输入，和它左右加起来的样子（找接口用） */
    private float[] in = new float[1 << 16], sum = new float[1 << 15];
    private int len;
    /** in 的第一帧是第几帧；已经出了多少帧；正在读哪里；这一段还要出多少帧 */
    private long base, done;
    private double at;
    private int left;

    /** 出来的声音，frames 帧 */
    float[] out = new float[1 << 14];
    int frames;

    KeyShift(int hz) { hop = hz / 20; lap = hz / 80; seek = hz / 66; }

    /** 升几个半音，负的是降 */
    void key(int half) { want = Math.pow(2, Math.max(-MOST, Math.min(MOST, half)) / 12.0); }

    /** 从头来，换了位置时用 */
    void reset() { len = left = 0; base = done = 0; at = 0; rate = want; }

    void feed(float[] x, int n) {
        if ((len + n) * 2 > in.length) { in = Arrays.copyOf(in, (len + n) * 3); sum = Arrays.copyOf(sum, in.length / 2); }
        System.arraycopy(x, 0, in, len * 2, n * 2);
        for (int i = 0; i < n; i++) sum[len + i] = x[i * 2] + x[i * 2 + 1];
        len += n;
        frames = 0;
        while (left > 0 || next()) {
            /* 读到手头的末尾就等下一次 */
            int can = (int) Math.min(left, Math.max(0, (base + len - 3 - at) / rate));
            if (can <= 0) break;
            copy(can);
        }
        int drop = (int) Math.max(0, Math.min(len, (long) Math.min(at, done) - base - seek - hop - 4));
        if (drop > 8192) {
            len -= drop;
            System.arraycopy(in, drop * 2, in, 0, len * 2);
            System.arraycopy(sum, drop, sum, 0, len);
            base += drop;
        }
    }

    /** 歌放完了，把剩下的吐出来 */
    void flush() { int n = hop * 3; feed(new float[n * 2], n); }

    /** 开始下一段：找好从哪里读，交叠着换过去。@return false = 后面的还没到 */
    private boolean next() {
        double r = want, to = done - hop / 2.0 * (r - 1);
        boolean same = r == 1 && at == done;
        if (same) { rate = 1; left = hop; return true; }
        int need = (int) (lap * Math.max(r, rate)) + 4;
        if (base + len < Math.max(to + seek, at) + need + 4) return false;
        double from = r == 1 ? done : to + find(at, to, (int) (lap * r));
        room(lap);
        for (int i = 0; i < lap; i++) {
            float w = (i + 0.5f) / lap;
            for (int c = 0; c < 2; c++) out[(frames + i) * 2 + c] = pick(at + i * rate, c) * (1 - w) + pick(from + i * r, c) * w;
        }
        frames += lap;
        done += lap;
        at = from + lap * r;
        rate = r;
        left = hop - lap;
        return true;
    }

    /** 从 to 前后挪多少，和 old 后面的波形最像。不到一个采样的也算上 */
    private double find(double old, double to, int n) {
        int a = (int) (old - base), b = (int) (to - base), best = 0, lo = Math.max(-seek, -b);
        double top = -1e30;
        for (int d = lo; d <= seek; d += 4) { double v = like(a, b + d, n, 4); if (v > top) { top = v; best = d; } }
        int mid = best;
        for (int d = Math.max(lo, mid - 3); d <= mid + 3; d++) { double v = like(a, b + d, n, 1); if (d == mid - 3 || v > top) { top = v; best = d; } }
        if (best <= lo) return best;
        double x = like(a, b + best - 1, n, 1), y = like(a, b + best + 1, n, 1), z = x - 2 * top + y;
        return z < 0 ? best + Math.max(-0.5, Math.min(0.5, (x - y) / 2 / z)) : best;
    }
    private double like(int a, int b, int n, int step) {
        double xy = 0, yy = 1e-9;
        for (int i = 0; i < n && b + i < len && a + i < len; i += step) { xy += sum[a + i] * sum[b + i]; yy += sum[b + i] * sum[b + i]; }
        return xy / Math.sqrt(yy);
    }

    private void copy(int n) {
        room(n);
        if (rate == 1 && at == Math.rint(at)) System.arraycopy(in, (int) ((long) at - base) * 2, out, frames * 2, n * 2);
        else for (int i = 0; i < n; i++) for (int c = 0; c < 2; c++) out[(frames + i) * 2 + c] = pick(at + i * rate, c);
        at += n * rate;
        frames += n;
        done += n;
        left -= n;
    }

    private void room(int n) { if ((frames + n) * 2 > out.length) out = Arrays.copyOf(out, (frames + n) * 3); }

    /** 两个采样之间的，按前后四个采样算出来 */
    private float pick(double pos, int c) {
        double p = pos - base;
        int k = (int) p;
        float t = (float) (p - k);
        if (t == 0) return s(k, c);
        float a = s(k - 1, c), b = s(k, c), d = s(k + 1, c), e = s(k + 2, c);
        return b + 0.5f * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
    }
    private float s(int k, int c) { return k < 0 || k >= len ? 0 : in[k * 2 + c]; }
}
