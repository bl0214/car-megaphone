package com.car.talk;

import java.util.HashMap;
import java.util.Map;

/**
 * 整段改采样率（任意比例），窗化 sinc 插值，每个相位的系数只算一次。
 *
 * 一片一片来的用 RateStream；这里给录音、行车语、音效、场景音用：
 * 降到 8 kHz 不会有沙沙声，升到 48 kHz 不会多出毛刺。
 */
final class Rates {
    private static final int TAPS = 32;
    private static final Map<Integer, float[][]> TABLES = new HashMap<Integer, float[][]>();

    private Rates() { }

    /** up/down 约分后的比例：输出第 i 点落在输入的 i*down/up 处 */
    private static int gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }

    private static synchronized float[][] table(int up, int down) {
        float[][] t = TABLES.get(up * 1000 + down);
        if (t != null) return t;
        double cut = up >= down ? 0.97 : 0.94 * up / down;
        int half = (int) Math.ceil(TAPS / 2 / cut);
        t = new float[up][half * 2];
        for (int p = 0; p < up; p++) {
            double sum = 0;
            for (int k = 0; k < half * 2; k++) {
                double d = k - half + 1 - (double) p / up, x = d * cut, w = d / half;
                double v = Math.abs(w) >= 1 ? 0 : (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x))
                        * (0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w));
                t[p][k] = (float) v;
                sum += v;
            }
            for (int k = 0; k < half * 2; k++) t[p][k] /= sum;
        }
        TABLES.put(up * 1000 + down, t);
        return t;
    }

    static double[] convert(double[] x, int from, int to) {
        if (from == to || x.length == 0) return x;
        int g = gcd(from, to), up = to / g, down = from / g;
        float[][] t = table(up, down);
        int half = t[0].length / 2, n = (int) Math.max(1, (long) x.length * up / down);
        double[] y = new double[n];
        long at = 0;
        for (int i = 0; i < n; i++, at += down) {
            int first = (int) (at / up) - half + 1;
            float[] c = t[(int) (at % up)];
            double s = 0;
            for (int k = Math.max(0, -first), e = Math.min(c.length, x.length - first); k < e; k++) s += x[first + k] * c[k];
            y[i] = s;
        }
        return y;
    }

    static byte[] convert(byte[] pcm, int from, int to) {
        return from == to ? pcm : bytes(convert(doubles(pcm), from, to));
    }

    /** PCM16 → -1~1 */
    static double[] doubles(byte[] pcm) {
        double[] x = new double[pcm.length / 2];
        for (int i = 0; i < x.length; i++) x[i] = (short) ((pcm[i * 2] & 0xFF) | (pcm[i * 2 + 1] << 8)) / 32768.0;
        return x;
    }

    static byte[] bytes(double[] x) {
        byte[] b = new byte[x.length * 2];
        for (int i = 0; i < x.length; i++) {
            int s = (int) Math.max(-32768, Math.min(32767, Math.round(x[i] * 32768)));
            b[i * 2] = (byte) s;
            b[i * 2 + 1] = (byte) (s >> 8);
        }
        return b;
    }
}
