package com.car.talk;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 纯数学波形合成的内置实用提示音包 + 全场景车外音效默认包 + K歌内置节拍伴奏。
 *
 * 零外部版权素材、安装后开箱即用。
 */
public final class BuiltinSounds {
    private static final int RATE = Clip.MASTER;

    private BuiltinSounds() { }

    /** 返回全部 6 条内置提示音：显示名 → 声音 */
    static Map<String, Clip> all() {
        Map<String, Clip> m = new LinkedHashMap<String, Clip>();
        m.put("叮咚礼貌提醒", clip(dingDong()));
        m.put("三声轻提示", clip(tripleBeep()));
        m.put("倒车警示音", clip(reverseAlert()));
        m.put("礼让行人弦音", clip(warmChord()));
        m.put("双音气喇叭", clip(dualHorn()));
        m.put("车队集合哨", clip(convoyWhistle()));
        return m;
    }

    private static Clip clip(byte[] pcm) { return new Clip(pcm, RATE, false); }

    private static final Map<String, Clip> scenes = new java.util.HashMap<String, Clip>();

    /** 场景外放默认合成音效：开箱无需先传文件即可在各场景外放 */
    static synchronized Clip scene(String key) {
        Clip c = scenes.get(key);
        if (c == null) scenes.put(key, c = clip(scenePcm(key)));
        return c;
    }

    private static byte[] scenePcm(String sceneKey) {
        if ("lock".equals(sceneKey)) return lockConfirmChime();
        if ("unlock".equals(sceneKey)) return unlockWelcomeChime();
        if ("reverse".equals(sceneKey)) return reverseSonarChime();
        if ("left".equals(sceneKey) || "right".equals(sceneKey)) return turnTickChime();
        if ("door".equals(sceneKey) || "hazard".equals(sceneKey)) return doorSafetyChime();
        if ("charge".equals(sceneKey)) return chargePlugChime();
        if ("drive".equals(sceneKey) || "start".equals(sceneKey)) return driveReadyChime();
        if ("park".equals(sceneKey) || "off".equals(sceneKey)) return parkChime();
        if ("belt".equals(sceneKey)) return bells(0.95, new double[]{880, 880}, new double[]{0.02, 0.42});
        if ("ajar".equals(sceneKey)) return bells(0.85, new double[]{987.77, 739.99, 987.77}, new double[]{0.02, 0.2, 0.38});
        if ("low".equals(sceneKey)) return bells(1.0, new double[]{783.99, 659.25, 523.25}, new double[]{0.02, 0.22, 0.42});
        return dingDong();
    }

    /** 内置 K 歌伴奏循环（支持指定采样率 8kHz / 16kHz，无缝循环和弦律动，开箱即可试唱） */
    public static byte[] bgmLoopPcm(String id, int rate) {
        if ("bgm_pop".equals(id)) return synthPopBalladLoop(rate);
        return synthCampGrooveLoop(rate);
    }

    /** 锁车确认音：干脆利落的高质感双频上扬金属锁止音（0.48s） */
    private static byte[] lockConfirmChime() {
        int n = (int) (RATE * 0.48);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t < 0.14) {
                double e = Math.min(1.0, t / 0.008) * Math.exp(-t * 14.0);
                v += e * (0.75 * Math.sin(2 * Math.PI * 587.33 * t)
                        + 0.25 * Math.sin(2 * Math.PI * 1174.66 * t));
            }
            if (t >= 0.13) {
                double u = t - 0.13;
                double e = Math.min(1.0, u / 0.008) * Math.exp(-u * 8.5);
                v += e * (0.78 * Math.sin(2 * Math.PI * 880.0 * u)
                        + 0.22 * Math.sin(2 * Math.PI * 1760.0 * u));
            }
            put16(out, i, v * 26500);
        }
        return out;
    }

    /** 解锁迎宾音：温暖四音琶音 C5 → E5 → G5 → B5（1.15s） */
    private static byte[] unlockWelcomeChime() {
        int n = (int) (RATE * 1.15);
        byte[] out = new byte[n * 2];
        double[] freqs = {523.25, 659.25, 783.99, 987.77};
        double[] starts = {0.02, 0.14, 0.26, 0.38};
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            for (int k = 0; k < freqs.length; k++) {
                if (t >= starts[k]) {
                    double u = t - starts[k];
                    double e = Math.min(1.0, u / 0.015) * Math.exp(-u * 3.6);
                    v += e * 0.36 * (0.84 * Math.sin(2 * Math.PI * freqs[k] * u)
                            + 0.16 * Math.sin(2 * Math.PI * freqs[k] * 2.0 * u));
                }
            }
            put16(out, i, v * 26000);
        }
        return out;
    }

    /** 倒车声呐柔和提示：单周期 0.95s，适合单次或挂R档循环 */
    private static byte[] reverseSonarChime() {
        int n = (int) (RATE * 0.95);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t >= 0.03 && t < 0.42) {
                double u = t - 0.03;
                double e = Math.min(1.0, u / 0.014) * Math.exp(-u * 5.8);
                v = e * (0.78 * Math.sin(2 * Math.PI * 740.0 * u)
                        + 0.22 * Math.sin(2 * Math.PI * 1480.0 * u));
            }
            put16(out, i, v * 25500);
        }
        return out;
    }

    /** 低速转向提示音：0.68s 清脆木琴风双拍提示 */
    private static byte[] turnTickChime() {
        int n = (int) (RATE * 0.68);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t >= 0.02 && t < 0.22) {
                double u = t - 0.02;
                double e = Math.min(1.0, u / 0.006) * Math.exp(-u * 18.0);
                v += e * (0.82 * Math.sin(2 * Math.PI * 860.0 * u) + 0.18 * Math.sin(2 * Math.PI * 1720.0 * u));
            }
            if (t >= 0.34 && t < 0.54) {
                double u = t - 0.34;
                double e = Math.min(1.0, u / 0.006) * Math.exp(-u * 18.0);
                v += e * (0.82 * Math.sin(2 * Math.PI * 690.0 * u) + 0.18 * Math.sin(2 * Math.PI * 1380.0 * u));
            }
            put16(out, i, v * 23500);
        }
        return out;
    }

    /** 开门预警音：醒目双连双频提醒（0.92s） */
    private static byte[] doorSafetyChime() {
        int n = (int) (RATE * 0.92);
        byte[] out = new byte[n * 2];
        double[] st = {0.03, 0.26, 0.52};
        double[] fq = {784.0, 987.77, 784.0};
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            for (int k = 0; k < 3; k++) {
                if (t >= st[k] && t < st[k] + 0.20) {
                    double u = t - st[k];
                    double e = env(u, 0.01, 0.20) * Math.exp(-u * 4.5);
                    v += e * (0.8 * Math.sin(2 * Math.PI * fq[k] * u)
                            + 0.2 * Math.sin(2 * Math.PI * fq[k] * 2 * u));
                }
            }
            put16(out, i, v * 25500);
        }
        return out;
    }

    /** 插枪充电提示音：三阶上行能量音（0.86s） */
    private static byte[] chargePlugChime() {
        int n = (int) (RATE * 0.86);
        byte[] out = new byte[n * 2];
        double[] st = {0.02, 0.16, 0.30};
        double[] fq = {440.0, 587.33, 880.0};
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            for (int k = 0; k < 3; k++) {
                if (t >= st[k]) {
                    double u = t - st[k];
                    double e = Math.min(1.0, u / 0.012) * Math.exp(-u * 5.2);
                    v += e * 0.45 * (0.82 * Math.sin(2 * Math.PI * fq[k] * u)
                            + 0.18 * Math.sin(2 * Math.PI * fq[k] * 1.5 * u));
                }
            }
            put16(out, i, v * 25500);
        }
        return out;
    }

    /** 挂D档启程轻提示：短促沉稳双和弦（0.55s） */
    private static byte[] driveReadyChime() {
        int n = (int) (RATE * 0.55);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double e = Math.min(1.0, t / 0.015) * Math.exp(-t * 6.0);
            double v = e * (0.55 * Math.sin(2 * Math.PI * 523.25 * t)
                    + 0.45 * Math.sin(2 * Math.PI * 783.99 * t));
            put16(out, i, v * 22000);
        }
        return out;
    }

    /** 停车音：两个往下走的柔和音（0.9s） */
    private static byte[] parkChime() { return bells(0.9, new double[]{783.99, 587.33}, new double[]{0.02, 0.22}); }

    /** 几下柔和的钟声：各是什么音高、第几秒敲 */
    private static byte[] bells(double secs, double[] f, double[] st) {
        int n = (int) (RATE * secs);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE, v = 0;
            for (int k = 0; k < f.length; k++) {
                double u = t - st[k];
                if (u < 0) continue;
                double e = Math.min(1.0, u / 0.012) * Math.exp(-u * 5.0);
                v += 0.6 * e * (0.82 * Math.sin(2 * Math.PI * f[k] * u) + 0.18 * Math.sin(4 * Math.PI * f[k] * u));
            }
            put16(out, i, v * 25500);
        }
        return out;
    }

    /** K歌内置伴奏 1：露营轻快吉他+鼓点律动（8.0 秒无缝循环，120 BPM，C - G - Am - F） */
    private static byte[] synthCampGrooveLoop(int rate) {
        double dur = 8.0; // 4 小节 @ 120 BPM (每拍 0.5s，每小节 2.0s)
        int n = (int) (rate * dur);
        byte[] out = new byte[n * 2];
        double[][] chords = {
            {261.63, 329.63, 392.00}, // C
            {196.00, 246.94, 392.00}, // G
            {220.00, 261.63, 329.63}, // Am
            {174.61, 261.63, 349.23}  // F
        };
        long noiseSeed = 20261226L;
        for (int i = 0; i < n; i++) {
            double t = i / (double) rate;
            int bar = Math.min(3, (int) (t / 2.0));
            double bt = t - bar * 2.0;        // 0..2.0s
            double beat = bt / 0.5;           // 0..4 beats
            int beatIdx = (int) beat;
            double u = bt - beatIdx * 0.5;    // 0..0.5s within beat

            double v = 0;
            // 1. 柔和底鼓（第 0、2 拍）与清脆军鼓/踩镲（第 1、3 拍）
            if (beatIdx == 0 || beatIdx == 2) {
                if (u < 0.16) {
                    double kf = 95.0 + 90.0 * Math.exp(-u * 28.0);
                    double ke = Math.exp(-u * 18.0);
                    v += 0.42 * ke * Math.sin(2 * Math.PI * kf * u);
                }
            } else {
                if (u < 0.10) {
                    noiseSeed = noiseSeed * 1103515245L + 12345L;
                    double nz = ((noiseSeed >> 16) & 0x7FFF) / 16384.0 - 1.0;
                    v += 0.18 * Math.exp(-u * 32.0) * nz;
                }
            }
            // 半拍轻踩镲
            double eighth = u >= 0.25 ? u - 0.25 : u;
            if (eighth < 0.04) {
                noiseSeed = noiseSeed * 1103515245L + 12345L;
                double nz = ((noiseSeed >> 16) & 0x7FFF) / 16384.0 - 1.0;
                v += 0.07 * Math.exp(-eighth * 65.0) * nz;
            }
            // 2. 温暖分解木吉他和弦
            double[] ch = chords[bar];
            for (int k = 0; k < 3; k++) {
                double delay = k * 0.035;
                if (u >= delay) {
                    double cu = u - delay;
                    double ce = Math.min(1.0, cu / 0.008) * Math.exp(-cu * 4.5);
                    v += 0.22 * ce * (0.75 * Math.sin(2 * Math.PI * ch[k] * cu)
                            + 0.25 * Math.sin(2 * Math.PI * ch[k] * 2.0 * cu));
                }
            }
            put16(out, i, Math.tanh(v) * 22000);
        }
        return out;
    }

    /** K歌内置伴奏 2：流行抒情温暖电钢琴琶音（8.0 秒无缝循环，F - G - Em - Am） */
    private static byte[] synthPopBalladLoop(int rate) {
        double dur = 8.0;
        int n = (int) (rate * dur);
        byte[] out = new byte[n * 2];
        double[][] notes = {
            {174.61, 261.63, 349.23, 440.00}, // Fmaj7
            {196.00, 293.66, 392.00, 493.88}, // G6
            {164.81, 246.94, 329.63, 392.00}, // Em7
            {220.00, 261.63, 329.63, 440.00}  // Am
        };
        for (int i = 0; i < n; i++) {
            double t = i / (double) rate;
            int bar = Math.min(3, (int) (t / 2.0));
            double bt = t - bar * 2.0;
            double v = 0;
            double[] arp = notes[bar];
            for (int k = 0; k < 4; k++) {
                double st = k * 0.48;
                if (bt >= st) {
                    double u = bt - st;
                    double e = Math.min(1.0, u / 0.015) * Math.exp(-u * 2.4);
                    v += 0.28 * e * (0.82 * Math.sin(2 * Math.PI * arp[k] * u)
                            + 0.18 * Math.sin(2 * Math.PI * arp[k] * 2.0 * u));
                }
            }
            put16(out, i, Math.tanh(v) * 21500);
        }
        return out;
    }

    static Clip test() { return clip(testChimePcm()); }

    /** 通道自检专用：0.45 秒清脆双音测试提示 */
    private static byte[] testChimePcm() {
        int n = (int) (RATE * 0.45);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t < 0.18) {
                double env = env(t, 0.01, 0.18);
                v = env * (Math.sin(2 * Math.PI * 880 * t) + 0.3 * Math.sin(2 * Math.PI * 1760 * t));
            } else if (t >= 0.22 && t < 0.43) {
                double u = t - 0.22;
                double env = env(u, 0.01, 0.21);
                v = env * (Math.sin(2 * Math.PI * 1175 * u) + 0.25 * Math.sin(2 * Math.PI * 2350 * u));
            }
            put16(out, i, v * 21000);
        }
        return out;
    }

    /** 1. 叮咚提醒：温暖 E5(659Hz) → C5(523Hz) 衰减钟声 */
    private static byte[] dingDong() {
        int n = (int) (RATE * 1.15);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t < 0.55) {
                double e = Math.min(1.0, t / 0.012) * Math.exp(-t * 5.2);
                v += e * (0.78 * Math.sin(2 * Math.PI * 659.25 * t)
                        + 0.22 * Math.sin(2 * Math.PI * 1318.5 * t));
            }
            if (t >= 0.36) {
                double u = t - 0.36;
                double e = Math.min(1.0, u / 0.012) * Math.exp(-u * 4.2);
                v += e * (0.80 * Math.sin(2 * Math.PI * 523.25 * u)
                        + 0.20 * Math.sin(2 * Math.PI * 1046.5 * u));
            }
            put16(out, i, v * 26000);
        }
        return out;
    }

    /** 2. 三声轻提示：清脆礼貌三连嘀 */
    private static byte[] tripleBeep() {
        int n = (int) (RATE * 1.10);
        byte[] out = new byte[n * 2];
        double[] starts = {0.04, 0.34, 0.64};
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            for (double st : starts) {
                if (t >= st && t < st + 0.16) {
                    double u = t - st;
                    double e = env(u, 0.01, 0.16);
                    v = e * (0.82 * Math.sin(2 * Math.PI * 988 * u)
                            + 0.18 * Math.sin(2 * Math.PI * 1976 * u));
                }
            }
            put16(out, i, v * 24000);
        }
        return out;
    }

    /** 3. 倒车警示音：经典三声清晰倒车提醒 */
    private static byte[] reverseAlert() {
        int n = (int) (RATE * 2.05);
        byte[] out = new byte[n * 2];
        double[] starts = {0.05, 0.70, 1.35};
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            for (double st : starts) {
                if (t >= st && t < st + 0.36) {
                    double u = t - st;
                    double e = env(u, 0.012, 0.36);
                    v = e * (0.76 * Math.sin(2 * Math.PI * 1240 * u)
                            + 0.24 * Math.sin(2 * Math.PI * 2480 * u));
                }
            }
            put16(out, i, v * 25000);
        }
        return out;
    }

    /** 4. 礼让行人弦音：柔和上行 C5-E5-G5 和弦 */
    private static byte[] warmChord() {
        int n = (int) (RATE * 1.40);
        byte[] out = new byte[n * 2];
        double[] freqs = {523.25, 659.25, 783.99};
        double[] starts = {0.02, 0.16, 0.30};
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            for (int k = 0; k < 3; k++) {
                if (t >= starts[k]) {
                    double u = t - starts[k];
                    double e = Math.min(1.0, u / 0.018) * Math.exp(-u * 3.0);
                    v += e * 0.42 * (0.85 * Math.sin(2 * Math.PI * freqs[k] * u)
                            + 0.15 * Math.sin(2 * Math.PI * freqs[k] * 2.0 * u));
                }
            }
            put16(out, i, v * 25000);
        }
        return out;
    }

    /** 5. 双音气喇叭（短按）：400Hz + 500Hz 谐波双频厚重喇叭 */
    private static byte[] dualHorn() {
        int n = (int) (RATE * 0.90);
        byte[] out = new byte[n * 2];
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t >= 0.03 && t < 0.36) {
                v = hornTone(t - 0.03, 0.33);
            } else if (t >= 0.44 && t < 0.84) {
                v = hornTone(t - 0.44, 0.40);
            }
            put16(out, i, v * 27000);
        }
        return out;
    }

    private static double hornTone(double u, double dur) {
        double e = env(u, 0.015, dur);
        double a = Math.sin(2 * Math.PI * 410 * u) + 0.55 * Math.sin(2 * Math.PI * 820 * u)
                + 0.25 * Math.sin(2 * Math.PI * 1230 * u);
        double b = Math.sin(2 * Math.PI * 515 * u) + 0.50 * Math.sin(2 * Math.PI * 1030 * u)
                + 0.20 * Math.sin(2 * Math.PI * 1545 * u);
        return e * Math.tanh((a + b) * 0.45);
    }

    /** 6. 车队集合哨：两声户外清亮上扬哨音 */
    private static byte[] convoyWhistle() {
        int n = (int) (RATE * 1.25);
        byte[] out = new byte[n * 2];
        double ph = 0;
        for (int i = 0; i < n; i++) {
            double t = i / (double) RATE;
            double v = 0;
            if (t >= 0.04 && t < 0.42) {
                double u = t - 0.04;
                double f = 1450 + 550 * (u / 0.38);
                ph += 2 * Math.PI * f / RATE;
                v = env(u, 0.015, 0.38) * Math.sin(ph);
            } else if (t >= 0.54 && t < 1.14) {
                double u = t - 0.54;
                double f = 1600 + 450 * Math.sin(Math.PI * u / 0.60);
                ph += 2 * Math.PI * f / RATE;
                v = env(u, 0.015, 0.60) * (0.85 * Math.sin(ph) + 0.15 * Math.sin(ph * 1.5));
            }
            put16(out, i, v * 24000);
        }
        return out;
    }

    private static double env(double u, double atk, double dur) {
        double a = u < atk ? u / atk : 1.0;
        double rel = Math.min(0.03, dur * 0.25);
        double r = (dur - u) < rel ? Math.max(0, (dur - u) / rel) : 1.0;
        return a * r;
    }

    private static void put16(byte[] out, int idx, double v) {
        int s = (int) Math.round(v);
        if (s > 32767) s = 32767;
        else if (s < -32768) s = -32768;
        out[idx * 2] = (byte) (s & 0xFF);
        out[idx * 2 + 1] = (byte) ((s >> 8) & 0xFF);
    }
}
