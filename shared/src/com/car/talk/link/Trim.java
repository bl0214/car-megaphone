package com.car.talk.link;

import java.util.Arrays;

/**
 * 录的一句话掐头去尾，车机和手机共用。
 *
 * 宁可多留一点：原来是「多响才算说话」定得偏高，两头又只留不到 0.1 秒，轻声起头的字（「喂」「请」「师傅」）
 * 会被剪掉半个。现在跟这段录音里最安静的地方比，两头各多留 0.2 秒。
 */
public final class Trim {
    private static final int HEAD_MS = 200, TAIL_MS = 250;

    private Trim() {}

    /** 16 位单声道。没听出有人说话返回 null */
    public static byte[] speech(byte[] p, int rate) {
        int step = rate / 100, m = p.length / 2 / step;
        if (m < 5) return null;
        /* 每 10 毫秒多响。先去掉 150 Hz 以下的，开车时的轰隆声不算 */
        double[] e = new double[m];
        double k = 1 - Math.exp(-2 * Math.PI * 150 / rate), a = 0, b = 0, top = 0;
        for (int i = 0; i < m; i++) {
            double s = 0;
            for (int q = i * step; q < (i + 1) * step; q++) {
                double v = (short) (p[q * 2] & 255 | p[q * 2 + 1] << 8);
                a += k * (v - a);
                v -= a;
                b += k * (v - b);
                v -= b;
                s += v * v;
            }
            e[i] = Math.sqrt(s / step);
            top = Math.max(top, e[i]);
        }
        double[] by = e.clone();
        Arrays.sort(by);
        double floor = by[m / 20];
        if (top < 20 || top < floor * 3) return null;
        double thr = Math.min(top / 25, Math.max(Math.max(floor * 3, top / 100), 10));
        int from = -1, to = 0;
        for (int i = 0; i + 1 < m; i++) if (e[i] > thr && e[i + 1] > thr) { if (from < 0) from = i; to = i + 2; }
        if (from < 0) return null;
        int x = Math.max(0, from * step - rate * HEAD_MS / 1000), y = Math.min(p.length / 2, to * step + rate * TAIL_MS / 1000);
        byte[] r = Arrays.copyOfRange(p, x * 2, y * 2);
        /* 剪开的地方 8 毫秒内淡进淡出，免得「啪」一声 */
        int n = r.length / 2, f = Math.min(n / 2, rate / 125);
        for (int i = 0; i < f; i++) for (int q : new int[]{i, n - 1 - i}) {
            int v = (short) (r[q * 2] & 255 | r[q * 2 + 1] << 8) * (i + 1) / f;
            r[q * 2] = (byte) v;
            r[q * 2 + 1] = (byte) (v >> 8);
        }
        return r;
    }

    /** 同上，没听出有人说话就原样返回 */
    public static byte[] orAll(byte[] p, int rate) {
        byte[] r = speech(p, rate);
        return r == null ? p : r;
    }
}
