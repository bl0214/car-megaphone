package com.car.talk;

/**
 * 可选实时声线特效 + K歌混响（纯自研，通用信号处理，跨分片保持状态）。
 *
 * 默认 VOICE_NORMAL 时整段直接旁路，不改动已实车定稿的 StreamDsp/AGC 基线。
 * 支持：
 *   - VOICE_MEGAPHONE(1): 户外扩音穿透（520Hz 高通 + 1.65kHz 存在感抬升 + 紧致软饱和）
 *   - VOICE_RADIO(2):     车队电台对讲质感（520~2200Hz 窄带通 + 轻微饱和）
 *   - VOICE_DEEP(3):      低沉男声（双抽头交叉淡化延迟线实时降调 ~0.82x，零额外延迟、分片定长）
 *   - VOICE_KTV(4):       K歌空间混响（温暖人声空气感 EQ + 三路阻尼梳状混响 + 全通扩散，适合车外欢唱）
 */
public final class VoiceFx {
    private final int mode;
    private final double[] f1, f2, f3;
    private final double[] z1 = new double[2], z2 = new double[2], z3 = new double[2];

    // 双抽头延迟线降调器（VOICE_DEEP 专用，窗口 45ms）
    private static final int DELAY_LEN = 4096;
    private static final int DELAY_MASK = DELAY_LEN - 1;
    private final double WIN;
    private static final double PITCH_STEP = 0.18; // 1 - 0.82 = 0.18（降调约 3.5 半音）
    private final double[] ring = new double[DELAY_LEN];
    private int wpos = 0;
    private double ph = 0.0;

    // K歌混响器（VOICE_KTV 专用：三路阻尼反馈梳状滤波器 + 一级 Schroeder 全通扩散）
    private final double[] comb1, comb2, comb3, allpass;
    private int c1Pos = 0, c2Pos = 0, c3Pos = 0, apPos = 0;
    private double c1Lp = 0, c2Lp = 0, c3Lp = 0;

    public VoiceFx(int rate, int mode) {
        this.mode = mode;
        int safeRate = Math.max(4000, rate);
        WIN = safeRate * 0.045;
        if (mode == WavUtil.VOICE_MEGAPHONE) {
            f1 = hp(safeRate, 520.0);
            f2 = peak(safeRate, 1650.0, 4.5, 1.1);
            f3 = lp(safeRate, Math.min(3200.0, safeRate * 0.44));
            comb1 = comb2 = comb3 = allpass = null;
        } else if (mode == WavUtil.VOICE_RADIO) {
            f1 = hp(safeRate, 520.0);
            f2 = lp(safeRate, Math.min(2200.0, safeRate * 0.42));
            f3 = peak(safeRate, 1200.0, 3.0, 1.2);
            comb1 = comb2 = comb3 = allpass = null;
        } else if (mode == WavUtil.VOICE_DEEP) {
            f1 = lp(safeRate, Math.min(2600.0, safeRate * 0.43));
            f2 = peak(safeRate, 340.0, 3.0, 1.0);
            f3 = null;
            comb1 = comb2 = comb3 = allpass = null;
        } else if (mode == WavUtil.VOICE_KTV) {
            f1 = hp(safeRate, 115.0);
            f2 = peak(safeRate, Math.min(2200.0, safeRate * 0.32), 3.0, 0.9);
            f3 = peak(safeRate, 260.0, 1.8, 1.0);
            comb1 = new double[Math.max(64, (int) Math.round(safeRate * 0.089))];
            comb2 = new double[Math.max(80, (int) Math.round(safeRate * 0.127))];
            comb3 = new double[Math.max(96, (int) Math.round(safeRate * 0.167))];
            allpass = new double[Math.max(32, (int) Math.round(safeRate * 0.029))];
        } else {
            f1 = f2 = f3 = null;
            comb1 = comb2 = comb3 = allpass = null;
        }
    }

    public byte[] process(byte[] pcm) {
        if (pcm == null || pcm.length < 2 || mode == WavUtil.VOICE_NORMAL) return pcm;
        int n = pcm.length / 2;
        byte[] out = new byte[pcm.length];
        for (int i = 0; i < n; i++) {
            double x = (short) ((pcm[i * 2] & 0xFF) | ((pcm[i * 2 + 1] & 0xFF) << 8));
            double y = x;
            if (mode == WavUtil.VOICE_MEGAPHONE) {
                y = biquad(y, f1, z1);
                y = biquad(y, f2, z2);
                y = biquad(y, f3, z3);
                y = softDrive(y, 1.35);
            } else if (mode == WavUtil.VOICE_RADIO) {
                y = biquad(y, f1, z1);
                y = biquad(y, f2, z2);
                y = biquad(y, f3, z3);
                y = softDrive(y, 1.65);
            } else if (mode == WavUtil.VOICE_DEEP) {
                ring[wpos] = x;
                double d1 = ph;
                double d2 = ph + WIN * 0.5;
                if (d2 >= WIN) d2 -= WIN;
                double w1 = 0.5 - 0.5 * Math.cos(2.0 * Math.PI * d1 / WIN);
                double w2 = 0.5 - 0.5 * Math.cos(2.0 * Math.PI * d2 / WIN);
                double s1 = readFrac(wpos - d1);
                double s2 = readFrac(wpos - d2);
                y = s1 * w1 + s2 * w2;
                ph += PITCH_STEP;
                if (ph >= WIN) ph -= WIN;
                wpos = (wpos + 1) & DELAY_MASK;
                y = biquad(y, f1, z1);
                y = biquad(y, f2, z2);
            } else if (mode == WavUtil.VOICE_KTV) {
                double clean = biquad(x, f1, z1);
                clean = biquad(clean, f2, z2);
                clean = biquad(clean, f3, z3);

                double o1 = comb1[c1Pos];
                c1Lp = o1 * 0.68 + c1Lp * 0.32;
                comb1[c1Pos] = clean + c1Lp * 0.44;
                if (++c1Pos >= comb1.length) c1Pos = 0;

                double o2 = comb2[c2Pos];
                c2Lp = o2 * 0.68 + c2Lp * 0.32;
                comb2[c2Pos] = clean + c2Lp * 0.41;
                if (++c2Pos >= comb2.length) c2Pos = 0;

                double o3 = comb3[c3Pos];
                c3Lp = o3 * 0.68 + c3Lp * 0.32;
                comb3[c3Pos] = clean + c3Lp * 0.38;
                if (++c3Pos >= comb3.length) c3Pos = 0;

                double wet = (o1 + o2 + o3) * 0.333333;
                double bufOut = allpass[apPos];
                double apOut = -0.5 * wet + bufOut;
                allpass[apPos] = wet + 0.5 * apOut;
                if (++apPos >= allpass.length) apPos = 0;

                y = softDrive(clean * 0.86 + apOut * 0.28, 1.08);
            }
            int s = (int) Math.round(y);
            if (s > 32767) s = 32767;
            else if (s < -32768) s = -32768;
            out[i * 2] = (byte) (s & 0xFF);
            out[i * 2 + 1] = (byte) ((s >> 8) & 0xFF);
        }
        return out;
    }

    private double readFrac(double idx) {
        while (idx < 0) idx += DELAY_LEN;
        int i0 = ((int) idx) & DELAY_MASK;
        int i1 = (i0 + 1) & DELAY_MASK;
        double frac = idx - Math.floor(idx);
        return ring[i0] * (1.0 - frac) + ring[i1] * frac;
    }

    private static double softDrive(double x, double drive) {
        double norm = (x / 32768.0) * drive;
        return Math.tanh(norm) * 30500.0;
    }

    private static double biquad(double in, double[] c, double[] z) {
        double o = c[0] * in + z[0];
        z[0] = c[1] * in - c[3] * o + z[1];
        z[1] = c[2] * in - c[4] * o;
        return o;
    }

    private static double[] hp(double rate, double fc) {
        double w = 2 * Math.PI * fc / rate;
        double cos = Math.cos(w), al = Math.sin(w) / (2 * 0.707), a0 = 1 + al;
        return new double[]{
            ((1 + cos) / 2) / a0, (-(1 + cos)) / a0, ((1 + cos) / 2) / a0,
            (-2 * cos) / a0, (1 - al) / a0
        };
    }

    private static double[] lp(double rate, double fc) {
        double w = 2 * Math.PI * fc / rate;
        double cos = Math.cos(w), al = Math.sin(w) / (2 * 0.707), a0 = 1 + al;
        return new double[]{
            ((1 - cos) / 2) / a0, (1 - cos) / a0, ((1 - cos) / 2) / a0,
            (-2 * cos) / a0, (1 - al) / a0
        };
    }

    private static double[] peak(double rate, double fc, double db, double q) {
        double a = Math.pow(10.0, db / 40.0);
        double w = 2 * Math.PI * fc / rate;
        double cos = Math.cos(w), al = Math.sin(w) / (2 * q);
        double b0 = 1 + al * a, b1 = -2 * cos, b2 = 1 - al * a;
        double a0 = 1 + al / a, a1 = -2 * cos, a2 = 1 - al / a;
        return new double[]{ b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0 };
    }
}
