package com.car.talk;

import com.car.talk.link.Trim;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Random;

/**
 * 实时喊话的闭环模拟：说话 → 车内麦克风 → 处理 → 车外喇叭 → 又传回麦克风。
 * 片的长短、上传要多久、说话声和底噪有多大，都照 2026-12-27 实车日志里的数；
 * 传回来的声音加了混响、喇叭失真、两边时钟的误差和启动时间的抖动。
 * 另外顺带查：有没有人在说话（Talking）、掐头去尾（Trim）、叫醒喇叭的低音（Outside）。
 */
public class LoopCheck {
    static final int R = 8000;
    static int bad = 0;

    static void check(boolean ok, String what) {
        System.out.println((ok ? "  通过  " : "  失败  ") + what);
        if (!ok) bad++;
    }

    interface Chain { byte[] piece(byte[] raw, long startMs); void played(byte[] pcm, long atMs); }

    /** 1.6.0 的处理 */
    static final class Old implements Chain {
        final StreamDsp d = new StreamDsp(R);
        final LiveLoud l = new LiveLoud(R);
        public byte[] piece(byte[] raw, long at) { return l.process(d.process(raw), 10); }
        public void played(byte[] pcm, long at) { }
    }

    static final class New implements Chain {
        final StreamDsp d = new StreamDsp(R);
        final LiveLoud l = new LiveLoud(R);
        final LiveGain g;
        final boolean blind;
        New(LiveGain before, boolean blind) {
            g = new LiveGain(R, before == null ? 0 : before.voice(), before);
            d.setCleaned(true);
            this.blind = blind;
        }
        public byte[] piece(byte[] raw, long at) {
            byte[] x = g.process(raw, at);
            d.rescale(g.changed());
            return l.process(d.process(x), 10);
        }
        public void played(byte[] pcm, long at) { if (!blind) g.played(pcm, at); }
    }

    /** 车外到麦克风这一路：低音强、高音弱；开着窗时更平也更响。后面拖一条混响 */
    static double[] path(double db500, boolean open) {
        int n = 128;
        double[][] pts = open ? new double[][]{{0, 0}, {100, 4}, {200, 6}, {500, 0}, {1000, -4}, {2000, -8}, {4000, -14}}
                : new double[][]{{0, 0}, {100, 8}, {200, 10}, {500, 0}, {1000, -14}, {2000, -24}, {4000, -34}};
        double[] mag = new double[n / 2 + 1], h = new double[n], t = new double[n + 1200], tail = new double[1200], wet = new double[1200];
        for (int k = 0; k <= n / 2; k++) {
            double f = k * (double) R / n;
            int j = 0;
            while (j < pts.length - 2 && f > pts[j + 1][0]) j++;
            mag[k] = Math.pow(10, (db500 + pts[j][1] + (f - pts[j][0]) / (pts[j + 1][0] - pts[j][0]) * (pts[j + 1][1] - pts[j][1])) / 20);
        }
        double hh = 0, tt = 0;
        for (int i = 0; i < n; i++) {
            double s = mag[0] + mag[n / 2] * Math.cos(Math.PI * (i - n / 2));
            for (int k = 1; k < n / 2; k++) s += 2 * mag[k] * Math.cos(2 * Math.PI * k * (i - n / 2) / n);
            t[i] = h[i] = s / n * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
            hh += h[i] * h[i];
        }
        Random r = new Random(11);
        for (int i = 0; i < 1200; i++) tail[i] = r.nextGaussian() * Math.pow(10, -i / 480.0);
        for (int i = 0; i < 1200; i++) {
            for (int k = 0; k < n && k <= i; k++) wet[i] += h[k] * tail[i - k];
            tt += wet[i] * wet[i];
        }
        for (int i = 0; i < 1200; i++) t[n / 2 + 20 + i] += wet[i] * Math.sqrt(hh / tt * 0.25);
        return t;
    }

    /** 跑一遍，返回 {车外的声音, 同一位置上的原声} */
    static double[][] run(Chain c, double[] speech, double noiseDb, double db500, boolean open, long seed) {
        int total = speech.length;
        double[] h = path(db500, open), out = new double[total + 4 * R], air = new double[out.length], src = new double[out.length], noise = noise(total, noiseDb, seed + 5);
        Random r = new Random(seed);
        long last = -1;
        int lastDur = 0;
        for (int at = 0, k = 0, len; at + (len = (c instanceof Old && k >= 2 ? 960 : LiveTalk.VOICE_MS) * R / 1000) <= total; at += len, k++) {
            double[] in = new double[len];
            for (int i = 0; i < len; i++) {
                int t = at + i;
                double e = 0;
                if (db500 > -100) for (int q = 0; q < h.length && q <= t; q++) e += h[q] * air[t - q];
                in[i] = Math.max(-1, Math.min(1, speech[t] + noise[t] + e));
            }
            byte[] y = c.piece(Rates.bytes(in), at * 1000L / R);
            long ready = (at + len) * 1000L / R + 270 + r.nextInt(80), launch = last < 0 ? ready + (c instanceof Old ? 0 : LiveTalk.CUSHION_MS) : Math.max(ready, last + lastDur);
            last = launch;
            lastDur = len * 1000 / R;
            c.played(y, launch);
            int st = (int) ((launch + 60 + r.nextInt(50)) * R / 1000);
            double[] yd = Rates.doubles(y);
            for (int i = 0; i + 1 < yd.length && st + i < out.length; i++) {
                double p = i * (1 + 40e-6), v = yd[Math.min(yd.length - 1, (int) p)] * (1 - p + Math.floor(p)) + yd[Math.min(yd.length - 1, (int) p + 1)] * (p - Math.floor(p));
                out[st + i] += v;
                src[st + i] += speech[at + i];
                if (st + i + 320 < air.length) air[st + i + 320] += Math.tanh(v * 1.5) / 1.5 * 1.15;
            }
        }
        return new double[][]{out, src};
    }

    static double[] noise(int n, double db, long seed) {
        Random r = new Random(seed);
        double[] x = new double[n];
        double lp = 0, s = 0;
        for (int i = 0; i < n; i++) {
            double w = r.nextGaussian();
            lp += 0.08 * (w - lp);
            x[i] = lp * 3 + 0.35 * w;
            s += x[i] * x[i];
        }
        double k = Math.pow(10, db / 20) / Math.sqrt(s / n);
        for (int i = 0; i < n; i++) x[i] *= k;
        return x;
    }

    static double db(double p) { return 10 * Math.log10(p + 1e-12); }

    static double[] env(double[] x) {
        double[] e = new double[x.length / 160];
        for (int i = 0; i < e.length; i++) {
            double s = 0;
            for (int k = 0; k < 160; k++) s += x[i * 160 + k] * x[i * 160 + k] / 160;
            e[i] = db(s);
        }
        return e;
    }

    /** 说话的时候有多响（只算响的那些格） */
    static double active(double[] x) {
        double top = -120, s = 0;
        int n = 0;
        double[] e = env(x);
        for (double v : e) top = Math.max(top, v);
        for (double v : e) if (v > top - 10) { s += Math.pow(10, v / 10); n++; }
        return db(s / Math.max(1, n));
    }

    /** {说话多响, 吞掉的 %, 安静时却在响的 %}。没有回声时放出来的样子当标准 */
    static double[] compare(double[][] ideal, double[][] real) {
        double[] a = env(ideal[0]), b = env(real[0]), s = env(real[1]);
        double talk = active(real[0]), top = -120;
        for (double v : s) top = Math.max(top, v);
        int on = 0, lost = 0, quiet = 0, loud = 0;
        for (int i = 8; i + 13 < a.length; i++) {
            if (s[i] > top - 18 && a[i] > talk - 12) { on++; if (b[i] < a[i] - 9) lost++; }
            boolean q = true;
            for (int k = -8; k < 13; k++) q &= s[i + k] < top - 45;
            if (!q) continue;
            quiet++;
            double e = 0;
            for (int k = 0; k < 5; k++) e += Math.pow(10, b[i + k] / 10) / 5;
            if (db(e) > talk - 20) loud++;
        }
        return new double[]{talk, 100.0 * lost / Math.max(1, on), 100.0 * loud / Math.max(1, quiet)};
    }

    public static void main(String[] args) throws Exception {
        byte[] w = Files.readAllBytes(Paths.get("test/say8k.wav"));
        double[] v = Rates.doubles(Arrays.copyOfRange(w, 44, w.length));
        double p = 0;
        for (double x : v) p = Math.max(p, Math.abs(x));
        for (int i = 0; i < v.length; i++) v[i] /= p;
        loop(v);
        talking(v);
        trim(v);
        hum();
        tune();
        System.exit(bad == 0 ? 0 : 1);
    }

    /** 说两秒半、停两秒、说四秒、停两秒 */
    static double[] script(double[] v, double db) {
        double k = Math.pow(10, db / 20);
        double[] x = new double[R * 14];
        for (int i = 0; i < 20000; i++) x[4000 + i] = v[i] * k;
        for (int i = 0; i < 34000 && i < v.length; i++) x[42000 + i] = v[i] * k;
        return x;
    }

    static void loop(double[] v) throws Exception {
        /* 麦克风里说话声多大、传回来多少（500 Hz）、开没开窗、底噪、最多吞几成、安静时最多响几成 */
        final double[][] all = {{-34, -52, 0, -65, 3, 8}, {-34, -44, 0, -65, 4, 10}, {-38, -48, 0, -65, 4, 12}, {-34, -36, 1, -65, 8, 12}, {-34, -48, 0, -57, 5, 16}, {-8, -24, 0, -50, 6, 10}};
        final String[] name = {"关着窗", "关着窗，传回来多一点", "说得轻", "开着窗", "车里吵", "麦克风灵敏的车"};
        final double[][] now = new double[all.length][], was = new double[all.length][];
        Thread[] ts = new Thread[all.length];
        for (int i = 0; i < all.length; i++) {
            final int k = i;
            (ts[i] = new Thread(() -> {
                double[] c = all[k], sp = script(v, c[0]);
                New a = new New(null, false), b = new New(null, true);
                now[k] = compare(run(b, sp, c[3], -200, false, 7), run(a, sp, c[3], c[1], c[2] > 0, 7));
                was[k] = compare(run(new Old(), sp, c[3], -200, false, 7), run(new Old(), sp, c[3], c[1], c[2] > 0, 7));
            })).start();
        }
        for (Thread t : ts) t.join();
        double[] mix = script(v, -34), nz = noise(mix.length, -65, 5);
        for (int i = 0; i < mix.length; i++) mix[i] += nz[i];
        double send = active(Rates.doubles(Render.out(new Clip(Trim.orAll(WavUtil.clean(Rates.bytes(Rates.convert(mix, R, 16000)), 16000), 16000), 16000, true), 10, R)));
        for (int i = 0; i < all.length; i++) {
            check(now[i][1] <= all[i][4] && now[i][2] <= all[i][5] && now[i][0] > send - 6.5,
                    String.format("%s：%.1f dB（1.6.0 是 %.1f，松手播出 %.1f），吞字 %.1f%%，停下来还在响 %.1f%%（1.6.0 是 %.1f%%）", name[i], now[i][0], was[i][0], send, now[i][1], now[i][2], was[i][2]));
        }
        check(now[0][0] > was[0][0] + 10, "说话声很小的麦克风，比 1.6.0 响 10 dB 以上");
    }

    static void talking(double[] v) {
        /* 边说边停十五秒：每半秒看一次，说着的时候隔多久没听出来 */
        for (double[] c : new double[][]{{-34, -74}, {-40, -74}, {-30, -52}, {-6, -45}}) {
            double[] x = noise(R * 16, c[1], 3);
            double k = Math.pow(10, c[0] / 20);
            for (int from : new int[]{16000, 60000}) for (int i = 0; i < v.length; i++) x[from + i] += v[i] * k;
            byte[] b = Rates.bytes(x);
            Talking t = new Talking(R);
            int wrong = 0, miss = 0, longest = 0;
            for (int at = 0; at + 7680 <= b.length; at += 7680) {
                boolean yes = t.feed(Arrays.copyOfRange(b, at, at + 7680), 7680);
                int s = at / 2;
                boolean in = s > 16000 && s + 3840 < 16000 + v.length || s > 60000 && s + 3840 < 60000 + v.length;
                boolean out = s + 3840 < 16000 || s > 16000 + v.length && s + 3840 < 60000 || s > 60000 + v.length;
                if (out && yes) wrong++;
                miss = in && !yes ? miss + 1 : 0;
                longest = Math.max(longest, miss);
            }
            check(wrong == 0 && longest <= 2, String.format("说话峰值 %.0f dB、底噪 %.0f dB：听得出什么时候在说（没人说时误判 %d 次，说着时最长 %.1f 秒没听出来）", c[0], c[1], wrong, longest * 0.48));
        }
        Talking z = new Talking(R);
        check(!z.feed(new byte[32000], 32000), "全是零的不算有人说话");
    }

    static void trim(double[] v) {
        /* 一个比后面轻 26 dB 的字起头，离正文 0.12 秒 */
        double[] x = noise(R * 8, -70, 4);
        double k = Math.pow(10, -34 / 20.0);
        for (int i = 0; i < 1200; i++) x[12000 + i] += Math.sin(2 * Math.PI * 420 * i / R) * k * 0.05 * Math.sin(Math.PI * i / 1200);
        for (int i = 0; i < 24000; i++) x[14160 + i] += v[i] * k;
        byte[] cut = Trim.speech(Rates.bytes(x), R), old = AudioDecoder.trimSilence(Rates.bytes(x), R);
        int first = 0;
        while (Math.abs(v[first]) < 0.02) first++;
        double all = (14160 + 24000 - 12000) / (double) R, sec = cut.length / 2.0 / R;
        check(sec >= all && sec < all + 0.7, String.format("轻声起头的字也留着：连它一共 %.2f 秒，剪完 %.2f 秒（原来的剪法 %.2f 秒）", all, sec, old.length / 2.0 / R));
        check(Trim.speech(Rates.bytes(noise(R * 3, -50, 9)), R) == null && Trim.speech(new byte[48000], R) == null, "只有底噪、全是静音的，知道里面没人说话");
    }

    /** 量喇叭多久才醒：放一声沙沙声，前面 cut 毫秒没响，麦克风里还有底噪 */
    static void tune() {
        StringBuilder all = new StringBuilder();
        boolean ok = true;
        /* 最后一项是声音晚到多少毫秒：2026-12-28 有辆车晚了 250 毫秒以上，那时算到一半就出错了 */
        for (double[] c : new double[][]{{-50, 0, -65, 900, 152}, {-54, 0, -68, 900, 152}, {-46, 0, -65, 450, 152}, {-36, 1, -57, 1300, 152}, {-50, 0, -65, 0, 152}, {-50, 0, -65, 1700, 152}, {-50, 0, -65, 900, 249}, {-50, 0, -65, 900, 262}, {-46, 0, -65, 450, 300}, {-50, 0, -65, 1300, 390}}) {
            double[] y = TuneCalc.hiss(R * 26 / 10), h = path(c[0], c[1] > 0), mic = noise(R * 6, c[2], 21), how = new double[2];
            int at = R + 1000, start = at + (int) (c[4] * 8), cut = (int) (c[3] * 8);
            for (int i = cut; i < y.length; i++) {
                double v = Math.tanh(y[i] * 1.5) / 1.5 * 1.15 * Math.min(1, (i - cut) / 200.0);
                for (int q = 0; q < h.length && start + i + q < mic.length; q++) mic[start + i + q] += h[q] * v;
            }
            int got = TuneCalc.missing(mic, y, at, how);
            ok &= Math.abs(got - c[3]) <= 45;
            all.append(String.format(" 缺 %.0f→量出 %d（对得上 %.0f%%）", c[3], got, how[0] * 100));
        }
        check(ok, "量喇叭多久才醒，误差不超过 45 毫秒：" + all.toString().trim());
        double[] how = new double[2];
        check(TuneCalc.missing(noise(R * 6, -60, 4), TuneCalc.hiss(R * 26 / 10), 9000, how) < 0, "车外根本没响，知道是没听清，不瞎报");
    }

    static void hum() {
        double[] h = Rates.doubles(Outside.hum(1000, R));
        double top = 0, hi = 0;
        double[] f = Loud.hp(R, 300), z1 = new double[2], z2 = new double[2];
        for (double s : h) { top = Math.max(top, Math.abs(s)); double y = Loud.biquad(Loud.biquad(s, f, z1), f, z2); hi = Math.max(hi, Math.abs(y)); }
        check(top > 0.04 && top < 0.06 && Math.abs(h[0]) < 0.001 && Math.abs(h[h.length - 1]) < 0.001 && hi < 0.0005, String.format("叫醒喇叭的低音：峰值 %.3f，两头是零，300 Hz 以上只有 %.0f dB", top, 20 * Math.log10(hi)));
        Outside.wakeMs = 1000;
        byte[] a = new byte[960 * 16], b = Outside.under(a, R);
        double[] y = Rates.doubles(b);
        check(Math.abs(y[0]) < 0.001 && Math.abs(y[y.length - 1]) < 0.003 && Outside.before(a, R, 600).length == a.length + 9600 && Outside.before(a, R, 0) == a, "没人说话的一片垫上低音，接缝处是零");
    }
}
