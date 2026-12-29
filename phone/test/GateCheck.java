package com.car.talk.phone;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Random;

/**
 * 常开时听不听得出有人在说话：用真人声、合成的路噪、车外传回来的回声来试。
 * 用法：java GateCheck <car/test 目录>
 */
public class GateCheck {
    static int bad;
    static void check(boolean ok, String name) { if (!ok) bad++; System.out.println((ok ? "  通过  " : "  失败  ") + name); }

    static final int RATE = 16000, F = Gate.FRAME;

    /** 8 kHz 的录音插成 16 kHz，调到指定响度（有声音的部分的平均值，分贝） */
    static double[] speech(String dir, double db) throws Exception {
        byte[] w = Files.readAllBytes(new File(dir, "say8k.wav").toPath());
        int n = (w.length - 44) / 2;
        double[] x = new double[n * 2];
        for (int i = 0; i < n; i++) x[i * 2] = ((short) (w[44 + i * 2] & 255 | w[45 + i * 2] << 8)) / 32768.0;
        for (int i = 1; i + 1 < x.length; i += 2) x[i] = (x[i - 1] + x[i + 1]) / 2;
        return scale(x, db);
    }
    static double[] scale(double[] x, double db) {
        double peak = 0, s = 0; int k = 0;
        for (double v : x) peak = Math.max(peak, Math.abs(v));
        for (double v : x) if (Math.abs(v) > peak * 0.05) { s += v * v; k++; }
        double g = Math.pow(10, db / 20) / Math.sqrt(s / k);
        double[] r = new double[x.length];
        for (int i = 0; i < x.length; i++) r[i] = x[i] * g;
        return r;
    }
    /** 路噪：低频重，往上每倍频程少 6 分贝左右，加一点慢慢起伏 */
    static double[] road(double sec, double db, long seed) {
        Random r = new Random(seed);
        double[] x = new double[(int) (sec * RATE)];
        double a = 0, b = 0, s = 0;
        for (int i = 0; i < x.length; i++) {
            a += 0.06 * (r.nextGaussian() - a);
            b += 0.4 * (r.nextGaussian() - b);
            x[i] = (a + 0.12 * b) * (1 + 0.15 * Math.sin(i / 9000.0) + 0.1 * Math.sin(i / 2100.0));
            s += x[i] * x[i];
        }
        double g = Math.pow(10, db / 20) / Math.sqrt(s / x.length);
        for (int i = 0; i < x.length; i++) x[i] *= g;
        return x;
    }
    static void mix(double[] to, double[] x, double at) { int o = (int) (at * RATE); for (int i = 0; i < x.length && o + i < to.length; i++) to[o + i] += x[i]; }
    static byte[] frame(double[] x, int f) {
        byte[] b = new byte[F * 2];
        for (int i = 0; i < F; i++) { int v = (int) Math.max(-32768, Math.min(32767, Math.round(x[f * F + i] * 32767))); b[i * 2] = (byte) v; b[i * 2 + 1] = (byte) (v >> 8); }
        return b;
    }
    static double rms(byte[] b, int from, int len) {
        double s = 0;
        for (int i = from; i < from + len; i++) { double v = (short) (b[i * 2] & 255 | b[i * 2 + 1] << 8) / 32768.0; s += v * v; }
        return 10 * Math.log10(s / len + 1e-12);
    }

    /** 跑一遍：开了几次、结束几次、总共送了多少秒、第一次开在第几秒、最后一次关在第几秒 */
    static class Run {
        int begins, ends;
        double sent, first = -1, last = -1;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
    }
    static Run run(Gate g, double[] x, boolean echo) {
        Run r = new Run();
        for (int f = 0; f < x.length / F; f++) {
            int s = g.step(frame(x, f), echo);
            double t = f * 0.02;
            if (s == Gate.BEGIN) { r.begins++; if (r.first < 0) r.first = t; }
            if (s == Gate.END) { r.ends++; r.last = t; }
            byte[] o = g.out();
            r.out.write(o, 0, o.length);
            r.sent += o.length / 2.0 / RATE;
        }
        return r;
    }

    /** 再说一遍：快慢不一样，中间也时快时慢，音高跟着变。人学不来两遍一模一样的 */
    static double[] again(double[] x, Random rnd) {
        double k = 0.86 + rnd.nextDouble() * 0.3, sway = 0.04 + rnd.nextDouble() * 0.04, turn = RATE * (0.3 + rnd.nextDouble() * 0.4), at = rnd.nextDouble() * 6.28;
        double[] r = new double[(int) (x.length / k * 1.1)];
        int n = 0;
        for (double p = 0; p < x.length - 1 && n < r.length; p += k * (1 + sway * Math.sin(at + n / turn * 6.28))) { int j = (int) p; r[n++] = x[j] + (x[j + 1] - x[j]) * (p - j); }
        return Arrays.copyOf(r, n);
    }

    /**
     * 手机和车外喇叭绕成一圈：送出去的过 delay 秒从喇叭里出来，传回手机里比说话声大 db 分贝。
     * @param rule 车外在响的时候门槛抬高
     * @param stop 0 = 一直送；1 = 认出绕圈就不再送；2 = 声音变得认不出来，只看车外响了多久
     * @return 开了几次、最后一次往外送在第几秒、第几秒认出绕圈（没有是 -1）
     */
    static double[] circle(double[] say, double at, double sec, double db, double delay, boolean rule, int stop) {
        double[] mic = road(sec, -58, 6), back = new double[mic.length + RATE * 7];
        mix(mic, say, at);
        Gate g = new Gate(Gate.AUTO, 1, rule, 800);
        Round round = new Round();
        double begins = 0, lastOut = 0, hit = -1, env = 1e-3;
        for (int f = 0; f < mic.length / F; f++) {
            for (int i = 0; i < F; i++) mic[f * F + i] += back[f * F + i];
            byte[] in = frame(mic, f);
            int s = g.step(in, rule && f * 0.02 > at + 0.5);
            boolean out = s == Gate.BEGIN || s == Gate.TALK;
            if (stop > 0 && round.busy(out) || stop == 1 && round.step(in, g.level, g.noise(), out)) { hit = f * 0.02; break; }
            if (s == Gate.BEGIN) begins++;
            byte[] b = g.out();
            int m = b.length / 2, base = f * F + F - m;
            for (int i = 0; i < m; i++) {
                double v = (short) (b[i * 2] & 255 | b[i * 2 + 1] << 8) / 32768.0;
                env = Math.max(Math.abs(v), env * 0.99995);
                double loud = v / Math.max(env, 0.03) * 0.5;       // 车机的自动音量：推到差不多响，最多放大 30 分贝
                int o = base + i + (int) (delay * RATE);
                if (o >= 0 && o < back.length) back[o] += loud * Math.pow(10, (-24 + db + 6) / 20.0);
            }
            if (m > 0 && rms(b, 0, m) > -50) lastOut = f * 0.02;
        }
        return new double[]{begins, lastOut, hit};
    }

    public static void main(String[] a) throws Exception {
        String dir = a[0];
        double[] say = speech(dir, -24);
        double len = say.length / (double) RATE;
        System.out.println("== 常开时听有没有人说话");

        double[] x = road(30, -62, 1);
        mix(x, say, 3); mix(x, say, 13); mix(x, say, 22);
        Run r = run(new Gate(Gate.AUTO, 1, true, 800), x, false);
        check(r.begins == 3 && r.ends == 3, "安静的车里说三次，正好开三次，句子中间不断（" + r.begins + " 次）");
        check(r.first < 3.4 && r.sent < 3 * (len + 1.3), String.format("开口 %.2f 秒后认出来，一共送了 %.1f 秒（说了 %.1f 秒）", r.first - 3, r.sent, 3 * len));

        /* 送出去的和原声对一遍：开头补全了没有 */
        double[] one = road(9, -75, 2);
        mix(one, say, 2);
        Gate g = new Gate(Gate.AUTO, 1, true, 800);
        r = run(g, one, false);
        byte[] o = r.out.toByteArray();
        int on = 0;
        double top = 0;
        for (double v : say) top = Math.max(top, Math.abs(v));
        while (Math.abs(say[on]) < top * 0.03) on++;
        int best = -1; double c = -1;
        for (int d = 0; d < RATE; d += 1) {         // 送出去的那段从原声的哪里开始
            double s = 0, p = 0, q = 0;
            for (int i = RATE / 2; i < RATE / 2 + 4000; i++) { double u = (short) (o[i * 2] & 255 | o[i * 2 + 1] << 8), v = one[2 * RATE - RATE / 2 + d + i]; s += u * v; p += u * u; q += v * v; }
            double k = s / Math.sqrt(p * q + 1e-9);
            if (k > c) { c = k; best = d; }
        }
        double head = (2 * RATE + on - (2 * RATE - RATE / 2 + best)) / 16.0;
        check(c > 0.99 && head > 20, String.format("开头往前补了 %.0f 毫秒，第一个字不丢（和原声相似 %.3f）", head, c));

        /* 说完再播：中间停顿 0.6 秒照样完整，最后那一秒空白不送 */
        double[] two = road(16, -62, 7);
        mix(two, say, 2); mix(two, say, 2 + len + 0.6);
        r = run(new Gate(Gate.AUTO, 1, false, 1000), two, false);
        check(r.begins == 1 && r.sent > 2 * len + 0.6 && r.sent < 2 * len + 0.6 + 0.7, String.format("说完再播：两句连着说算一段，送 %.1f 秒（说了 %.1f 秒），最后不带空白", r.sent, 2 * len + 0.6));

        for (double db : new double[]{-50, -40, -32}) {
            x = road(40, db, 3);
            r = run(new Gate(Gate.AUTO, 1, true, 800), x, false);
            double[] y = road(30, db, 4);
            double[] s = speech(dir, Math.max(-24, db + 12));
            mix(y, s, 4); mix(y, s, 16);
            Run t = run(new Gate(Gate.AUTO, 1, true, 800), y, false);
            check((r.begins == 0 || r.last < 3) && t.begins - (t.first < 3 ? 1 : 0) == 2, String.format("路噪 %.0f 分贝：四十秒不说话误开 %d 次；说两次都认出来（%d 次）", db, r.begins, t.begins));
        }

        /* 踩油门：十秒里路噪大了 14 分贝 */
        x = road(40, -50, 5);
        for (int i = 0; i < x.length; i++) { double t = i / (double) RATE; x[i] *= Math.pow(10, 14 * Math.max(0, Math.min(1, (t - 12) / 10)) / 20); }
        r = run(new Gate(Gate.AUTO, 1, true, 800), x, false);
        check(r.begins <= 1 && r.sent < 5, String.format("加速时路噪越来越大，误开 %d 次、一共 %.1f 秒", r.begins, r.sent));

        /* 声音绕一圈回来：车外 1.2 秒后响，传回手机里比说话声小 12 分贝，车机又会把小声推大一些 */
        double[] k = circle(say, 3, 30, -12, 1.2, true, 0);
        check(k[0] == 1 && k[1] < 3 + len + 1.6, String.format("车外的声音传回来不会被当成有人说话：说完 %.1f 秒后就安静了", k[1] - 3 - len));
        k = circle(say, 3, 30, -12, 1.2, false, 0);
        System.out.println(String.format("        （不加这条规矩的话：开了 %.0f 次，说完 %.1f 秒后还有声音）", k[0], k[1] - 3 - len));

        /* 手机就在车外喇叭旁边：传回来的和说话声差不多响、甚至更响，那条规矩拦不住，会一直绕下去 */
        int loops = 0, caught = 0, near = 0, blind = 0;
        double slow = 0, late = 0;
        for (double db : new double[]{-4, 0, 6, 12}) for (double delay : new double[]{0.9, 1.3, 1.8, 2.4, 3.5, 5.0}) {
            k = circle(say, 3, 60, db, delay, true, 0);
            if (k[1] < 3 + len + 20) continue;          // 自己停下来的不算
            loops++;
            k = circle(say, 3, 40, db, delay, true, 1);
            if (delay < 4 && k[2] > 0 && k[1] <= k[2]) { caught++; slow = Math.max(slow, k[2] - 3 - len); }
            k = circle(say, 3, 60, db, delay, true, delay < 4 ? 2 : 1);
            if (db > 0) near++;
            if (db > 0 && k[2] > 0) { blind++; late = Math.max(late, k[2] - 3 - len); }
        }
        check(loops >= 6 && caught >= 8 && slow < 9, String.format("手机贴着车外喇叭，放出来的又被听见：%d 次绕起圈来，认出 %d 次，最慢说完 %.1f 秒后停下", loops, caught, slow));
        check(near >= 10 && blind == near && late < 32, String.format("隔 5 秒才传回来的、声音变得认不出来的，只要一直响：%d 次都停下，最慢说完 %.1f 秒", blind, late));

        /* 只看车外响了多久：一直响的半分钟就停；人说话有停顿，说多久都不算 */
        Round only = new Round();
        int f0 = 1;
        while (!only.busy(true)) f0++;
        check(f0 == 1500, "一口气往外送满半分钟，认不出来也停");
        only.reset();
        boolean cut = false;
        for (int f = 0; f < 50 * 600; f++) cut |= only.busy(f % 1400 < 1000);
        double[] chat = road(600, -58, 21), three = Arrays.copyOf(say, RATE * 3);
        for (double t = 2; t < 595; t += 5) mix(chat, three, t);
        g = new Gate(Gate.AUTO, 1, true, 800);
        for (int f = 0; f < chat.length / F; f++) { int s = g.step(frame(chat, f), false); cut |= only.busy(s == Gate.BEGIN || s == Gate.TALK); }
        check(!cut, "说三秒停两秒、连着说二十秒再停八秒，各来十分钟，都不关");
        check(!only.tail(80) && !only.tail(100) && !only.tail(60) && only.tail(120), "说完再播：车外一停就有声音，连着四回就停");
        cut = false;
        for (int i = 0; i < 100; i++) cut |= only.tail(i % 4 == 0 ? 700 : 100);
        check(!cut, "说完再播：中间隔一会儿才开口的，不算");

        /* 一个人连着喊五分钟，翻来覆去就那半句，快慢高低不一样：不是绕圈 */
        double[] half = Arrays.copyOf(say, RATE * 5 / 2);
        Random rnd = new Random(12);
        double[] many = road(300, -58, 13);
        double at = 3;
        int times = 0;
        while (at < 292) {
            double[] one1 = again(half, rnd);
            mix(many, scale(one1, -24 + rnd.nextGaussian() * 2), at);
            at += one1.length / (double) RATE + 0.1 + rnd.nextDouble() * 0.9;
            times++;
        }
        g = new Gate(Gate.AUTO, 1, true, 800);
        Round round = new Round();
        int wrong = 0;
        long t1 = System.nanoTime();
        for (int f = 0; f < many.length / F; f++) { byte[] b1 = frame(many, f); int s1 = g.step(b1, false); if (round.step(b1, g.level, g.noise(), s1 == Gate.BEGIN || s1 == Gate.TALK)) wrong++; }
        check(wrong == 0, String.format("同一句话快快慢慢连着喊 %d 遍，没有一次当成绕圈，五分钟一共算了 %.1f 秒", times, (System.nanoTime() - t1) / 1e9));

        /* 忘了关 */
        Idle idle = new Idle();
        int n = 0;
        while (idle.step(false) == null) n++;
        check(n / 50 == 299, "五分钟没人说话，自己关");
        idle = new Idle();
        for (n = 0; idle.step(n % 5000 < 100) == null; n++) { }
        check(n / 50 == 1799, "一直有人说话，半小时也关");

        /* 小声说、灵敏度 */
        x = road(16, -52, 7);
        mix(x, speech(dir, -41), 4);
        int[] hit = new int[3];
        double[] sent = new double[3];
        for (int s = 0; s < 3; s++) { Run t = run(new Gate(Gate.AUTO, s, true, 800), x, false); hit[s] = t.begins; sent[s] = t.sent; }
        check(sent[2] >= sent[1] && sent[1] >= sent[0] && hit[2] >= 1, String.format("灵敏度越高，小声说话送得越全：%.1f / %.1f / %.1f 秒", sent[0], sent[1], sent[2]));

        /* 按住说：一个采样都不少 */
        x = road(8, -60, 8);
        mix(x, say, 0.1);
        g = new Gate(Gate.HOLD, 1, true, 800);
        r = run(g, x, false);
        byte[] rest = g.flush();
        check(r.out.size() + rest.length == x.length / F * F * 2, "按住说：送出去的长度和说的一样长");
        double keep = rms(r.out.toByteArray(), RATE / 2, RATE), quiet = rms(r.out.toByteArray(), (int) (6.5 * RATE), RATE), in = 0;
        for (int i = (int) (6.5 * RATE) - 1600; i < 7.5 * RATE - 1600; i++) in += x[i] * x[i];
        in = 10 * Math.log10(in / RATE);
        check(keep > -32 && quiet < in - 15, String.format("说话时原样送，停顿的地方压低 %.0f 分贝", in - quiet));

        /* 车外在放别的 */
        g = new Gate(Gate.AUTO, 1, true, 800);
        x = road(6, -60, 9);
        mix(x, say, 1);
        int got = 0;
        for (int f = 0; f < x.length / F; f++) { if (f * 0.02 < 3) { g.step(frame(x, f), true); g.mute(); } else if (g.step(frame(x, f), false) == Gate.BEGIN) got++; }
        check(got == 1, "车外在响的那几秒不听，响完马上接着听");

        long t0 = System.nanoTime();
        g = new Gate(Gate.AUTO, 1, true, 800);
        x = road(60, -50, 10);
        run(g, x, false);
        check(System.nanoTime() - t0 < 1500e6, String.format("一分钟的声音算 %.0f 毫秒，不费电", (System.nanoTime() - t0) / 1e6));
        System.out.println(bad == 0 ? "全部通过" : bad + " 项失败");
        System.exit(bad == 0 ? 0 : 1);
    }
}
