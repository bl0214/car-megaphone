package com.car.talk;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * WAV 封装、录音降噪、实时喊话的音量。
 *
 * 录音降噪是通用的信号处理做法（高通 + 谱减），自己写的，没有用任何第三方代码。
 */
public class WavUtil {

    /** 标准 44 字节 WAV 头（16bit 单声道） */
    public static byte[] wavHeader(int dataLen, int sampleRate) { return wavHeader(dataLen, sampleRate, 1); }
    static byte[] wavHeader(int dataLen, int sampleRate, int channels) { return pcmToWav(new byte[0], sampleRate, dataLen, channels); }

    /** 把 PCM 16bit 单声道封成标准 44 字节 WAV */
    public static byte[] pcmToWav(byte[] pcm, int sampleRate) {
        return pcmToWav(pcm, sampleRate, pcm.length, 1);
    }

    private static byte[] pcmToWav(byte[] pcm, int sampleRate, int dataLen, int channels) {
        int bits = 16;
        int byteRate = sampleRate * channels * bits / 8;
        int blockAlign = channels * bits / 8;
        ByteBuffer bb = ByteBuffer.allocate(44 + pcm.length).order(ByteOrder.LITTLE_ENDIAN);
        putAscii(bb, "RIFF");
        bb.putInt(36 + dataLen);
        putAscii(bb, "WAVE");
        putAscii(bb, "fmt ");
        bb.putInt(16);
        bb.putShort((short) 1);
        bb.putShort((short) channels);
        bb.putInt(sampleRate);
        bb.putInt(byteRate);
        bb.putShort((short) blockAlign);
        bb.putShort((short) bits);
        putAscii(bb, "data");
        bb.putInt(dataLen);
        bb.put(pcm);
        return bb.array();
    }

    /** 整段录音去低频隆隆声、去底噪。响度留给 Loud 做，这里不动 */
    static byte[] clean(byte[] pcm, int rate) {
        double[] x = Rates.doubles(pcm);
        highpass2(x, rate, 120);
        denoise(x, rate);
        return Rates.bytes(x);
    }

    /** 二阶 Butterworth 高通，就地处理 */
    private static void highpass2(double[] x, double rate, double fc) {
        double w = 2 * Math.PI * fc / rate;
        double cos = Math.cos(w), alpha = Math.sin(w) / (2 * 0.707);
        double a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
        double b0 = (1 + cos) / 2, b1 = -(1 + cos), b2 = (1 + cos) / 2;
        biquad(x, b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0);
    }

    /** Direct Form II transposed 二阶节 */
    private static void biquad(double[] x, double b0, double b1, double b2, double a1, double a2) {
        double z1 = 0, z2 = 0;
        for (int i = 0; i < x.length; i++) {
            double in = x[i];
            double out = b0 * in + z1;
            z1 = b1 * in - a1 * out + z2;
            z2 = b2 * in - a2 * out;
            x[i] = out;
        }
    }

    /**
     * 降底噪：先把每个频点的能量按时间抹平（约 80 毫秒），取抹平以后的最低值当底噪，再逐帧减掉。
     * 拿单帧的最低值当底噪会估得太低（随机噪声总有一帧碰巧很小），路噪几乎减不下去。
     *
     * 减得多少看录音有多吵：人声只比底噪高 18 dB 以内时全力减；高 24 dB 以上时只清停顿的地方，
     * 人声原样留着（本来就清楚，再减反而伤字音）。
     */
    private static void denoise(double[] s, double rate) {
        final int N = rate > 12000 ? 512 : 256, HOP = N / 2, SKIP = 6;
        final double SILENT = 1e-6;
        /* 前后各垫半个窗的静音，让每个采样都被两帧盖住。不垫的话头尾只有窗口边缘那一点点权重，
           除回去时会放大成一个尖峰，听起来「啪」一声，还会让掐头去尾找不到真正的结尾 */
        int frames = (s.length + HOP - 1) / HOP + 1;
        double[] x = new double[(frames - 1) * HOP + N];
        System.arraycopy(s, 0, x, HOP, s.length);
        /* 没垫静音的完整帧是 1..last。太短的录音看不出哪里是底噪，原样留着 */
        int last = s.length / HOP - 1;
        if (last < SKIP * 2) return;

        double[] win = new double[N];
        for (int i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));

        double[][] psd = new double[frames][N / 2 + 1];
        double[] power = new double[frames];
        double[] low = new double[N / 2 + 1], even = null, re = new double[N], im = new double[N];
        java.util.Arrays.fill(low, Double.MAX_VALUE);
        int seen = 0;
        for (int f = 0; f < frames; f++) {
            spectrum(x, f * HOP, win, re, im);
            for (int k = 0; k <= N / 2; k++) power[f] += psd[f][k] = re[k] * re[k] + im[k] * im[k];
            /* 麦克风刚打开时常有一小段全零，那不是底噪 */
            if (f < 1 || f > last || power[f] < SILENT) continue;
            if (even == null) even = psd[f].clone();
            boolean settled = ++seen >= SKIP;
            for (int k = 0; k <= N / 2; k++) {
                even[k] = 0.8 * even[k] + 0.2 * psd[f][k];
                if (settled) low[k] = Math.min(low[k], even[k]);
            }
        }
        if (seen < SKIP) return;
        double[] noise = new double[N / 2 + 1];
        double hush = 0, least = Double.MAX_VALUE;
        for (int k = 0; k <= N / 2; k++) {
            int a = Math.max(0, k - 2), b = Math.min(N / 2, k + 2);
            for (int j = a; j <= b; j++) noise[k] += low[j] * 1.7 / (b - a + 1);      // 最低值比平均值小，补回来
            hush += noise[k];
        }
        /* 底噪不可能比全段最安静的一刻还大。没怎么停顿的录音，估出来的其实是人声里轻的部分，要压回去。
           刚开麦那 0.13 秒常常还没稳，不看 */
        for (int f = SKIP + 4; f < last; f++) {
            if (Math.min(power[f], Math.min(power[f - 1], power[f + 1])) >= SILENT) least = Math.min(least, (power[f - 1] + power[f] + power[f + 1]) / 3);
        }
        double fit = Math.min(1, least / hush * 2);
        hush *= fit;
        for (int k = 0; k <= N / 2; k++) noise[k] = 1.3 * Math.sqrt(noise[k] * fit);     // 再多减三成
        double top = 0, talk = 0;
        int talking = 0, resting = 0;
        for (double v : power) top = Math.max(top, v);
        for (double v : power) if (v > top * 0.1) { talk += v; talking++; }
        for (int f = 2; f < last; f++) if (power[f - 1] + power[f] + power[f + 1] < 6 * hush) resting++;
        /* 停顿加起来不到 0.1 秒的短句，估得再像也信不过，人声照样留着 */
        double keep = Math.max(ramp(10 * Math.log10(talk / talking / hush), 18, 24), 1 - ramp(resting, 6, 12));

        double[] acc = new double[x.length], wsum = new double[x.length], gain = new double[N / 2 + 1];
        java.util.Arrays.fill(gain, 0.06);
        for (int f = 0; f < frames; f++) {
            int off = f * HOP;
            spectrum(x, off, win, re, im);
            int b4 = Math.max(0, f - 1), next = Math.min(frames - 1, f + 1);
            double[] p = psd[b4], q = psd[f], r = psd[next];
            double voice = keep * ramp(10 * Math.log10((power[b4] + power[f] + power[next]) / 3 / hush), 3, 9);
            for (int k = 0; k <= N / 2; k++) {
                /* 和前后两帧一起看，偶尔冒出来的一格噪声不会漏过去变成「叮叮」声 */
                double mag = Math.sqrt(Math.max(q[k] * 0.5, (p[k] + q[k] + r[k]) / 3));
                double g = Math.max(0.06, mag > noise[k] ? 1 - noise[k] / mag : 0);
                gain[k] = 0.4 * gain[k] + 0.6 * (g + voice * (1 - g));
                re[k] *= gain[k];
                im[k] *= gain[k];
            }
            for (int k = 1; k < N / 2; k++) { re[N - k] = re[k]; im[N - k] = -im[k]; }
            fft(re, im, true);
            for (int i = 0; i < N; i++) {
                acc[off + i] += re[i] * win[i];
                wsum[off + i] += win[i] * win[i];
            }
        }
        for (int i = 0; i < s.length; i++) s[i] = acc[HOP + i] / wsum[HOP + i];
    }

    /** a 以下是 0，b 以上是 1，中间直线过渡 */
    private static double ramp(double v, double a, double b) {
        return Math.max(0, Math.min(1, (v - a) / (b - a)));
    }

    private static void spectrum(double[] x, int off, double[] win, double[] re, double[] im) {
        for (int i = 0; i < win.length; i++) { re[i] = x[off + i] * win[i]; im[i] = 0; }
        fft(re, im, false);
    }

    /** 原地 FFT / IFFT（迭代 cooley-tukey，N 必须为 2 的幂） */
    private static void fft(double[] re, double[] im, boolean inverse) {
        int n = re.length;
        for (int i = 1, j = 0; i < n; i++) {
            int bit = n >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) {
                double tr = re[i]; re[i] = re[j]; re[j] = tr;
                double ti = im[i]; im[i] = im[j]; im[j] = ti;
            }
        }
        for (int len = 2; len <= n; len <<= 1) {
            double ang = (inverse ? 2 : -2) * Math.PI / len;
            double wr = Math.cos(ang), wi = Math.sin(ang);
            for (int i = 0; i < n; i += len) {
                double cr = 1, ci = 0;
                for (int j = 0; j < len / 2; j++) {
                    int u = i + j, v = u + len / 2;
                    double tr = re[v] * cr - im[v] * ci;
                    double ti = re[v] * ci + im[v] * cr;
                    re[v] = re[u] - tr; im[v] = im[u] - ti;
                    re[u] += tr;        im[u] += ti;
                    double ncr = cr * wr - ci * wi;
                    ci = cr * wi + ci * wr;
                    cr = ncr;
                }
            }
        }
        if (inverse) {
            for (int i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
        }
    }

    /* ================================================================
       车外输出音量：三条播放链共用的单一数据源（2026-11-29 建，2026-12-05 修订）
       ----------------------------------------------------------------
       原实现解决的是「/api/volume 只写 sp、实时/悬浮球两条链不读」的断链。
       2026-12-05 用户实车反馈「车外音量调到 10，喊话仍明显比音效库预设
       音效小非常多」。落盘 PCM 量测（out/diag/rec_out.pcm）：
         实时喊话   峰值 -7.07dBFS、整体 RMS -36.25dBFS、crest 29dB
         预设音效   10 档 normalize 到峰值 0dBFS，压缩音频 RMS 约 -12dBFS
       差 7~24dB，根因两层：
         ① 原来「乘 outputGain 后按整片峰值等比回收到 0.94」——只要放大后
            峰值过线，回收系数 k 就把 g 抵消掉；DSP 输出偏大时 5→10 档
            几乎听不出变化，档位形同虚设。
         ② 等比缩放不改变 crest factor。实时语音经 280Hz 高通 / 门 / AGC
            后峰均比 20dB+，平均响度天然远低于压制过的预设音效。
       现在改成「档位线性增益 + 峰值自适应 + tanh 软限幅」：
         · VOLUME_MAX_GAIN 4.0 → 8.0。实测（真实落盘 PCM，10 档）整体 RMS
           +5.2dB、有声帧 +3.9dB；5/7/10 档 RMS -30.2/-27.5/-25.0dBFS，
           档位 5→10 有约 6dB 真实变化。
         · 不再整片等比回收：超过 knee(0.72 满幅) 的波峰由 tanh 平滑压平到
           0.98 满幅，压低 crest、抬高平均响度，且不硬削波破音。
         · byPeak 让「允许放大后的峰值」随档位从 0.55 到 1.5 满幅：小声片
           用满档位增益，大声片自动回落到约 1.7 倍，绝不把正常说话压成方波。
         · 纯静音片(peak<64) 原样返回，绝不把底噪/门内残响抬到满幅。
       闭环安全性：原上限 4.0 来自「AGC_MAX=3 恒定」的最坏估算
       0.063×3×4=0.756。但 AGC 与门互斥——门全开时人声接近满幅、AGC 的
       want=TARGET/rms≈1；AGC 能给到 3 时信号弱，门 40ms 内压到 0.02。
       实际稳态环路 ≈ C(0.063) × 1 × G，G=8 时 0.50，仍有 6dB 余量；
       且 byPeak 只让弱片用满 8 倍。万一实车出现回音，把音量档位调低即可
       （G 与档位严格线性）。预设音效不形成闭环，仍走
       TalkHost.normalize(pcm, level/10) 峰值归一化，两条链 10 档峰值一致。
       ================================================================ */
    public static final int VOLUME_DEFAULT = 7;
    /** 预设音效独立默认音量（0~10 档）：与实时喊话分开调节，避免音效过响或喊话过轻 */
    public static final int SFX_VOLUME_DEFAULT = 7;
    /** 0~10 档 → 线性增益 0~8.0。10 档正好是上限，不留「后几档没变化」的死区。 */
    public static final double VOLUME_MAX_GAIN = 8.0;
    /** 0~10 档（实时喊话音量）。TalkHost 在 loadSettings()/api/volume 里读写，其它链只读。 */
    public static volatile int volumeLevel = VOLUME_DEFAULT;
    /** 0~10 档（音效库/TTS 播放音量），与喊话音量独立可调。 */
    public static volatile int sfxVolumeLevel = SFX_VOLUME_DEFAULT;
    /** 实时喊话声线模式：0=原声（默认） 1=扩音穿透 2=电台对讲 3=低沉男声 4=K歌混响 */
    public static final int VOICE_NORMAL = 0;
    public static final int VOICE_MEGAPHONE = 1;
    public static final int VOICE_RADIO = 2;
    public static final int VOICE_DEEP = 3;
    public static final int VOICE_KTV = 4;
    public static volatile int voiceMode = VOICE_NORMAL;

    public static int effectiveLiveLevel() { return volumeLevel; }
    public static int effectiveSfxLevel() { return sfxVolumeLevel; }

    /** 0~10 档 → 线性增益 0~8.0 */
    public static double outputGain() {
        int lv = effectiveLiveLevel();
        double g = VOLUME_MAX_GAIN * lv / 10.0;
        if (g < 0) return 0;
        return g > VOLUME_MAX_GAIN ? VOLUME_MAX_GAIN : g;
    }

    /** 软限幅拐点与上限（满幅的倍数），公开给离线自检断言 */
    public static final double LIMIT_KNEE = 0.72 * 32767.0;
    public static final double LIMIT_CEIL = 0.98 * 32767.0;

    /**
     * DSP 之后统一套用户音量。实时喊话 / 悬浮球 / 方向盘语音键三条链共用。
     * 只对等比放大后的波峰做软限幅，不按整片峰值缩回，档位才真正生效。
     */
    public static byte[] applyOutputVolume(byte[] pcm) {
        int n = pcm.length / 2;
        if (n <= 0) return pcm;
        int lv = effectiveLiveLevel();
        if (lv <= 0) return new byte[pcm.length];

        int peak = 0;
        for (int i = 0; i < n; i++) {
            int v = (short) ((pcm[i * 2] & 0xFF) | (pcm[i * 2 + 1] << 8));
            if (v < 0) v = -v;
            if (v > peak) peak = v;
        }
        if (peak < 64) return pcm;      // 纯静音/底噪片：原样，绝不抬起来

        double frac = lv / 10.0;
        double g = outputGain();
        // 允许放大后的峰值（×满幅）随档位 0.55→1.5；大声片自动回落，防压成方波
        double ceil = 0.55 + 0.95 * frac;
        double byPeak = ceil * 32767.0 / peak;
        if (g > byPeak) g = byPeak;

        double knee = LIMIT_KNEE, span = LIMIT_CEIL - LIMIT_KNEE;
        byte[] out = new byte[pcm.length];
        for (int i = 0; i < n; i++) {
            int v = (short) ((pcm[i * 2] & 0xFF) | (pcm[i * 2 + 1] << 8));
            double a = v * g;
            if (a > knee)       a = knee + span * Math.tanh((a - knee) / span);
            else if (a < -knee) a = -knee - span * Math.tanh((-a - knee) / span);
            int s = (int) Math.round(a);
            if (s > 32767) s = 32767;
            else if (s < -32768) s = -32768;
            out[i * 2] = (byte) (s & 0xFF);
            out[i * 2 + 1] = (byte) ((s >> 8) & 0xFF);
        }
        return out;
    }

    private static void putAscii(ByteBuffer bb, String s) {
        for (int i = 0; i < s.length(); i++) bb.put((byte) s.charAt(i));
    }
}
