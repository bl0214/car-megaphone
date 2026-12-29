package com.car.talk;

/**
 * 把歌变成伴奏，左右声道交错着进，交错着出，进来第几帧出去还是第几帧，晚 {@link #LATE} 帧。
 *   只听一边：有的 MV 一个声道是伴奏、一个声道是原唱；
 *   消人声：人声一般录在正中间，左右两边一样。一小段一小段地看每个频率，把两边一样的那部分拿掉。
 *           低音和鼓也多半在中间，所以人声够不着的低频、高频留着。录成单声道的歌两边全一样，消不了。
 */
final class NoVoice {
    static final int ALL = 0, LEFT = 1, RIGHT = 2, CUT = 3;
    private static final int N = 4096, HOP = N / 4;
    static final int LATE = N - HOP;

    private volatile int mode;
    /** 频率 k 上中间那部分拿掉多少 */
    private final float[] much = new float[N / 2 + 1], win = new float[N], cos = new float[N / 2], sin = new float[N / 2];
    private final float[] raw = new float[N * 2], sum = new float[N * 2], re = new float[N], im = new float[N];
    private int got;
    /** 连着算了几段；算出来的占多少；左边的声音在左、右两个喇叭各占多少 */
    private int warm;
    private float wet, ll = 1, lr;
    /** 两边不一样的、一样的，各有多少 */
    private double side, mid;
    private long heard;

    float[] out = new float[HOP * 2];
    int frames;

    NoVoice(int hz) {
        for (int i = 0; i < N; i++) win[i] = (float) Math.sqrt((0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)) * 2 / 4);        // 四段叠起来正好是 1
        for (int i = 0; i < N / 2; i++) { cos[i] = (float) Math.cos(2 * Math.PI * i / N); sin[i] = (float) Math.sin(2 * Math.PI * i / N); }
        for (int k = 0; k <= N / 2; k++) {
            double f = (double) k * hz / N;
            much[k] = (float) (Math.max(0, Math.min(1, (f - 130) / 60)) * Math.max(0, Math.min(1, (11000 - f) / 2500)));
        }
    }

    void mode(int m) { mode = m; }
    void reset() {
        java.util.Arrays.fill(raw, 0);
        java.util.Arrays.fill(sum, 0);
        got = warm = 0;
        wet = mode == CUT ? 1 : 0;
        ll = mode == RIGHT ? 0 : 1;
        lr = mode == LEFT ? 1 : 0;
        side = mid = heard = 0;
    }
    /** 听了好几秒，两边一直一模一样：单声道的，消不了 */
    boolean mono() { return heard > 5 * 44100 && mid > 1 && side < mid * 1e-4; }

    void feed(float[] x, int n) {
        frames = 0;
        for (int i = 0; i < n; ) {
            int k = Math.min(n - i, HOP - got);
            System.arraycopy(x, i * 2, raw, (N - HOP + got) * 2, k * 2);
            for (int j = i; j < i + k; j++) {
                double s = x[j * 2] - x[j * 2 + 1], m = x[j * 2] + x[j * 2 + 1];
                side += s * s;
                mid += m * m;
            }
            heard += k;
            i += k;
            if ((got += k) < HOP) return;
            got = 0;
            turn();
            System.arraycopy(raw, HOP * 2, raw, 0, (N - HOP) * 2);
        }
    }
    void flush() { feed(new float[N * 2], N); }

    /** 又攒够一小段：raw 是最近的 N 帧，出最老的那 HOP 帧 */
    private void turn() {
        boolean cut = mode == CUT;
        if (cut || wet > 0) { work(); warm++; } else warm = 0;
        float to = cut && warm >= 4 ? 1 : 0, l1 = mode == RIGHT ? 0 : 1, r1 = mode == LEFT ? 1 : 0;
        if (cut && wet == 1) to = 1;                 // 刚换了位置，从头就是消过的
        if ((frames + HOP) * 2 > out.length) out = java.util.Arrays.copyOf(out, (frames + HOP) * 3);
        for (int i = 0; i < HOP; i++) {
            float t = (i + 1f) / HOP, w = wet + (to - wet) * t, a = ll + (l1 - ll) * t, b = lr + (r1 - lr) * t, l = raw[i * 2], r = raw[i * 2 + 1];
            out[(frames + i) * 2] = (l * a + r * (1 - a)) * (1 - w) + sum[i * 2] * w;
            out[(frames + i) * 2 + 1] = (l * b + r * (1 - b)) * (1 - w) + sum[i * 2 + 1] * w;
        }
        frames += HOP;
        wet = to;
        ll = l1;
        lr = r1;
        System.arraycopy(sum, HOP * 2, sum, 0, (N - HOP) * 2);
        java.util.Arrays.fill(sum, (N - HOP) * 2, N * 2, 0);
    }

    /** 左右两路放在一次变换的实部、虚部里，算完再分开 */
    private void work() {
        for (int i = 0; i < N; i++) { re[i] = raw[i * 2] * win[i]; im[i] = raw[i * 2 + 1] * win[i]; }
        fft();
        for (int k = 1; k < N / 2; k++) {
            if (much[k] == 0) continue;
            int j = N - k;
            float a = (re[k] + re[j]) / 2, b = (im[k] - im[j]) / 2, c = (im[k] + im[j]) / 2, d = (re[j] - re[k]) / 2;      // 左 = a + bi，右 = c + di
            float mr = a + c, mi = b + d, sr = a - c, si = b - d, m = mr * mr + mi * mi;
            if (m < 1e-12f) continue;
            float g = 0.5f - 0.5f * (float) Math.sqrt((sr * sr + si * si) / m);
            if (g <= 0) continue;
            g *= much[k];
            a -= mr * g; b -= mi * g; c -= mr * g; d -= mi * g;
            re[k] = a - d; im[k] = b + c; re[j] = a + d; im[j] = c - b;
        }
        /* 反变换 = 实部虚部对调着再变一次 */
        float[] t = re;
        fft(im, t);
        for (int i = 0; i < N; i++) { sum[i * 2] += re[i] * win[i] / N * 1.25f; sum[i * 2 + 1] += im[i] * win[i] / N * 1.25f; }      // 拿掉一块以后小了，补一点
    }
    private void fft() { fft(re, im); }

    private void fft(float[] a, float[] b) {
        for (int i = 1, j = 0; i < N; i++) {
            int bit = N >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) { float t = a[i]; a[i] = a[j]; a[j] = t; t = b[i]; b[i] = b[j]; b[j] = t; }
        }
        for (int size = 2; size <= N; size <<= 1) {
            int half = size / 2, step = N / size;
            for (int i = 0; i < N; i += size) for (int j = 0, k = i; j < half; j++, k++) {
                float c = cos[j * step], s = -sin[j * step], x = a[k + half] * c - b[k + half] * s, y = a[k + half] * s + b[k + half] * c;
                a[k + half] = a[k] - x;
                b[k + half] = b[k] - y;
                a[k] += x;
                b[k] += y;
            }
        }
    }
}
