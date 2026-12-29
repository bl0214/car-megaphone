package com.car.talk;

import com.car.talk.link.Beam;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.PriorityQueue;
import java.util.Random;

/** K 歌话筒：包怎么加密、网络时快时慢时接得上吗、啸叫压不压得住、几个人一起唱破不破音 */
public class SingCheck {
    static final int RATE = SingIn.RATE, FRAME = SingIn.FRAME;
    static void check(boolean ok, String what) { PureCheck.check(ok, what); }

    public static void main(String[] a) throws Exception {
        beam();
        net();
        voice();
        howl();
        mix();
        System.out.println(PureCheck.fails == 0 ? "全部通过" : PureCheck.fails + " 项失败");
        System.exit(PureCheck.fails == 0 ? 0 : 1);
    }

    static void beam() throws Exception {
        System.out.println("--- K 歌：一包声音怎么加密");
        byte[] key = new byte[16], other = new byte[16], in = new byte[Beam.SIZE], pkt = new byte[Beam.SIZE + Beam.MORE], out = new byte[Beam.SIZE];
        new Random(1).nextBytes(key);
        new Random(2).nextBytes(in);
        Beam a = new Beam(key, 3), b = new Beam(key, 3);
        int n = a.seal(70000, in, in.length, pkt);
        check(n == pkt.length && b.open(pkt, n, out) == 70000 && Arrays.equals(in, out), "加密再解开，一样，包号也对");
        byte[] bad = pkt.clone();
        bad[40] ^= 1;
        byte[] no = pkt.clone();
        no[4] ^= 1;
        check(b.open(bad, n, out) == -1 && b.open(no, n, out) == -1 && new Beam(other, 3).open(pkt, n, out) == -1 && new Beam(key, 4).open(pkt, n, out) == -1 && b.open(pkt, 9, out) == -1, "改过的、密钥不对的、别的话筒的、太短的，都不收");
        check(n <= 1400, "一个包装得下，不会被拆开：" + n + " 字节");
    }

    // ---------------------------------------------------------------- 网络

    interface Way { /** 第 no 包路上走多少毫秒；负的 = 丢了 */ double ms(int no); }
    static final class Got { float[] pcm; double delay, worst; int cuts, lost, late, tail; }
    /** 车机一次连着取几回。有的音响一次要 20 毫秒 */
    static int burst = 1;

    /** 一支话筒唱一个 220 Hz 的音，过一个网络，车机 5 毫秒取一次 @param drift 手机的钟快多少 */
    static Got run(double sec, double drift, Way way) {
        final double[] when = new double[(int) (sec * 101)];
        PriorityQueue<Integer> q = new PriorityQueue<Integer>(16, new java.util.Comparator<Integer>() { @Override public int compare(Integer x, Integer y) { return Double.compare(when[x], when[y]); } });
        for (int i = 0; i < when.length; i++) {
            double w = way.ms(i);
            if (w < 0) continue;
            when[i] = (i + 1) * 10 / (1 + drift) + w;
            q.add(i);
        }
        SingIn in = new SingIn();
        int n = 240, all = (int) (sec * 1000 / 5);
        Got g = new Got();
        g.pcm = new float[all * n];
        float[] out = new float[n];
        byte[] p = new byte[FRAME * 2];
        double sum = 0;
        int m = 0;
        for (int t = 0; t < all; t++) {
            while (!q.isEmpty() && when[q.peek()] <= t / burst * burst * 5) {
                int no = q.poll();
                for (int i = 0; i < FRAME; i++) { int v = (int) (Math.sin(2 * Math.PI * 220 * (no * (double) FRAME + i) / RATE) * 12000); p[i * 2] = (byte) v; p[i * 2 + 1] = (byte) (v >> 8); }
                in.put(no, p, 0);
            }
            in.take(out, n);
            System.arraycopy(out, 0, g.pcm, t * n, n);
            if (t == all / 2) g.tail = -in.cuts - in.lost - in.late;
            if (t * 5 > 3000) { sum += in.depth(); m++; g.worst = Math.max(g.worst, in.depth()); }
        }
        g.delay = sum / Math.max(1, m);
        g.cuts = in.cuts; g.lost = in.lost; g.late = in.late;
        g.tail += in.cuts + in.lost + in.late;
        return g;
    }
    /** 相邻两个采样最多差多少。12000/32768 的 220 Hz 正弦本来是 0.0106 */
    static double jump(float[] x) { double m = 0; for (int i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; }
    /** 最长一段没有声音的，多少毫秒 */
    static double quiet(float[] x, int from) { int z = 0, most = 0; for (int i = from; i < x.length; i++) most = Math.max(most, z = Math.abs(x[i]) < 1e-6 ? z + 1 : 0); return most * 1000.0 / RATE; }
    static String say(Got g) { return String.format(java.util.Locale.US, "攒 %.1f 毫秒（最多 %.0f），丢 %d 晚 %d 断 %d，最大跳变 %.4f", g.delay, g.worst, g.lost, g.late, g.cuts, jump(g.pcm)); }

    static void net() {
        System.out.println("--- K 歌：网络时快时慢");
        Got g = run(20, 0, new Way() { @Override public double ms(int no) { return 3; } });
        check(g.delay < 22 && g.lost + g.late + g.cuts == 0 && jump(g.pcm) < 0.012 && quiet(g.pcm, RATE) < 1, "一直很稳：" + say(g));
        final Random r = new Random(7);
        g = run(40, 0, new Way() { @Override public double ms(int no) { return 3 + Math.abs(r.nextGaussian()) * 4; } });
        check(g.delay < 38 && g.cuts == 0 && g.lost < 40 && jump(g.pcm) < 0.02, "时快时慢，差十来毫秒：" + say(g));
        g = run(60, 0.0002, new Way() { @Override public double ms(int no) { return 4; } });
        check(g.delay < 22 && g.worst < 40 && g.lost + g.cuts == 0 && jump(g.pcm) < 0.012, "手机的钟快万分之二，一分钟也不越攒越多：" + say(g));
        g = run(60, -0.0002, new Way() { @Override public double ms(int no) { return 4; } });
        check(g.lost + g.cuts < 3 && jump(g.pcm) < 0.02, "慢万分之二，也不断：" + say(g));
        final Random d = new Random(3);
        g = run(30, 0, new Way() { @Override public double ms(int no) { return d.nextInt(50) == 0 ? -1 : 3; } });
        check(g.lost > 30 && g.lost < 100 && g.cuts < 4 && jump(g.pcm) < 0.03, "五十包丢一包，补得上，没有「啪」声：" + say(g));
        g = run(12, 0, new Way() { @Override public double ms(int no) { return no >= 500 && no < 540 ? 3 + (540 - no) * 10 : 3; } });
        check(g.cuts <= 2 && jump(g.pcm) < 0.03 && g.delay < 30, "网络卡住 0.4 秒再一起到：旧的不要，马上回到近处：" + say(g));
        burst = 4;
        g = run(30, 0.0001, new Way() { @Override public double ms(int no) { return 3; } });
        burst = 1;
        check(g.delay < 32 && g.lost + g.cuts == 0 && jump(g.pcm) < 0.012, "车机一次取 20 毫秒：" + say(g));
        for (final int part : new int[]{6, 10}) {
            g = run(30, 0, new Way() { @Override public double ms(int no) { return (part - 1 - no % part) * 10 + 3; } });
            check(g.delay < part * 10 + 5 && g.tail == 0 && jump(g.pcm) < 0.02, "Wi-Fi 省电，" + part * 10 + " 毫秒才来一批：很快就攒够，后面不再断：" + say(g));
        }
        g = run(40, 0, new Way() { @Override public double ms(int no) { int k = no % 500 - 300; return k >= 0 && k < 12 ? 3 + (12 - k) * 10 : 3; } });
        check(g.delay < 22 && g.cuts <= 8 && jump(g.pcm) < 0.02, "五秒卡一下、每次 0.12 秒：只断那一下，不为它一直晚着：" + say(g));
        SingIn in = new SingIn();
        float[] o = new float[240];
        in.take(o, 240);
        check(o[0] == 0 && in.depth() == 0, "一包都没有，就是静音");
    }

    // ---------------------------------------------------------------- 人声

    static double rms(float[] x, int a, int b) { double s = 0; for (int i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); }
    static double db(double v) { return 20 * Math.log10(Math.max(1e-9, v)); }
    /** 像人唱的：带泛音，音高会晃 */
    static float[] sing(double sec, double hz, double loud, long seed) {
        Random r = new Random(seed);
        float[] x = new float[(int) (sec * RATE)];
        double p = 0, wob = 0;
        for (int i = 0; i < x.length; i++) {
            wob += (r.nextGaussian() - wob * 0.02) * 0.02;
            p += 2 * Math.PI * hz * (1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * i / RATE) + 0.002 * wob) / RATE;
            double v = 0;
            for (int k = 1; k <= 8; k++) v += Math.sin(p * k) / k;
            x[i] = (float) (v * loud * 0.8);
        }
        return x;
    }
    static void block(SingFx.Voice v, float[] x) { float[] b = new float[240]; for (int i = 0; i + 240 <= x.length; i += 240) { System.arraycopy(x, i, b, 0, 240); v.run(b, 240); System.arraycopy(b, 0, x, i, 240); } }

    /** 循环到这么长，平均响度调到 level 分贝 */
    static float[] fit(float[] x, double sec, double level) {
        float[] y = new float[(int) (sec * RATE)];
        double g = Math.pow(10, level / 20) / rms(x, 0, x.length);
        for (int i = 0; i < y.length; i++) y[i] = (float) (x[i % x.length] * g);
        return y;
    }
    static float[] pcm(byte[] b, int off, int up) {
        int n = (b.length - off) / 2;
        float[] x = new float[n * up];
        for (int i = 0; i < x.length; i++) {
            int k = i / up, m = Math.min(n - 1, k + 1);
            float t = i % up / (float) up, a = (short) (b[off + k * 2] & 255 | b[off + 1 + k * 2] << 8), c = (short) (b[off + m * 2] & 255 | b[off + 1 + m * 2] << 8);
            x[i] = (a * (1 - t) + c * t) / 32768;
        }
        return x;
    }

    static void voice() throws Exception {
        System.out.println("--- K 歌：人声");
        float[] say = pcm(Files.readAllBytes(Paths.get("test/say8k.wav")), 44, 6), near = fit(say, 20, -10), far = fit(say, 20, -22);
        block(new SingFx.Voice(), near);
        block(new SingFx.Voice(), far);
        double a = db(rms(near, 10 * RATE, 20 * RATE)), b = db(rms(far, 10 * RATE, 20 * RATE));
        check(Math.abs(a - b) < 4 && a > -23 && a < -14, String.format(java.util.Locale.US, "离得近、离得远，差 12 dB 拉到差不多：%.1f 和 %.1f dB", a, b));
        /* 话筒一直听得到车里的歌：静 3 秒 → 只有歌 12 秒 → 唱 25 秒 → 只有歌 30 秒 → 唱 10 秒 */
        for (int id = 0; id < 2; id++) for (int loud = 0; loud < 2; loud++) {
            float[] song = fit(pcm(BuiltinSounds.bgmLoopPcm(id == 0 ? "bgm_pop" : "bgm_camp", RATE), 0, 1), 80, loud == 0 ? -33 : -28), v = fit(say, 80, -14), x = new float[80 * RATE];
            for (int i = 0; i < x.length; i++) { int s = i / RATE; x[i] = (s < 3 ? 0 : song[i]) + (s >= 15 && s < 40 || s >= 70 ? v[i] : 0); }
            SingFx.Voice f = new SingFx.Voice();
            float[] part = new float[240];
            int[] open = new int[4];
            for (int i = 0; i + 240 <= x.length; i += 240) {
                System.arraycopy(x, i, part, 0, 240);
                f.run(part, 240);
                System.arraycopy(part, 0, x, i, 240);
                int s = i / RATE;
                if (f.open) open[s < 15 ? 0 : s < 40 ? 1 : s < 70 ? 2 : 3]++;
            }
            double first = db(rms(x, 3 * RATE, 15 * RATE)), one = db(rms(x, 15 * RATE, 40 * RATE)), gap = db(rms(x, 41 * RATE, 70 * RATE)), two = db(rms(x, 70 * RATE, 80 * RATE));
            check(first < one - (loud == 0 ? 15 : 9) && gap < one - (loud == 0 ? 20 : 15) && Math.abs(one - two) < 3 && open[2] < 30 * 200 * 0.25 && open[1] > 25 * 200 * 0.6,
                    String.format(java.util.Locale.US, "没人唱就压下去，不把车里的歌又放一遍（歌%s）：开头 %.0f，唱 %.0f，停下 %.0f，再唱 %.0f dB", loud == 0 ? "一般响" : "很响", first, one, gap, two));
        }
        check(new SingFx.Voice().howl.count == 0 && count(sing(8, 440, 0.4, 2)) == 0 && count(sing(8, 880, 0.3, 3)) == 0, "人唱长音不会当成啸叫");
    }
    static int count(float[] x) { SingFx.Voice v = new SingFx.Voice(); block(v, x); return v.howl.count; }

    /** 话筒听得到喇叭：放出来的晚 120 毫秒、经过几个反射回到话筒。先唱一秒起个头，再看停不停得下来 */
    static double loop(double back, boolean guard, int[] times) {
        int all = 12 * RATE, late = RATE * 120 / 1000;
        float[] head = sing(1, 220, 0.3, 4), spk = new float[all + 240], b = new float[240];
        SingFx.Voice v = new SingFx.Voice();
        SingFx.Mix m = new SingFx.Mix();
        short[] o = new short[480];
        for (int t = 0; t + 240 <= all; t += 240) {
            for (int i = 0; i < 240; i++) {
                int k = t + i;
                double y = k < head.length ? head[k] : 0;
                for (int[] w : new int[][]{{0, 100}, {131, -55}, {367, 40}, {811, -30}}) if (k - late - w[0] >= 0) y += spk[k - late - w[0]] * back * w[1] / 100;
                b[i] = (float) Math.max(-1, Math.min(1, y));
            }
            v.run(b, 240);
            if (!guard) free(v.howl);
            m.run(b, 240, 1, 0.2f, o);
            for (int i = 0; i < 240; i++) spk[t + i] = o[i * 2] / 32768f;
        }
        times[0] = v.howl.count;
        return db(rms(spk, 9 * RATE, 12 * RATE));
    }

    /** 比较用：当它没有防啸叫 */
    static void free(SingFx.Howl h) {
        try {
            java.lang.reflect.Field cut = SingFx.Howl.class.getDeclaredField("cut"), duck = SingFx.Howl.class.getDeclaredField("duck");
            cut.setAccessible(true);
            duck.setAccessible(true);
            Arrays.fill((Object[]) cut.get(h), null);
            duck.setFloat(h, 1);
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    static void howl() {
        System.out.println("--- K 歌：啸叫");
        int[] n = new int[1];
        double safe = loop(0.3, true, n);
        check(safe < -50 && n[0] == 0, String.format(java.util.Locale.US, "离喇叭远，不啸叫，也不乱认：%.0f dB", safe));
        double wild = loop(0.7, false, n), near = loop(0.7, true, n);
        check(wild > -20 && near < -40 && n[0] > 0, String.format(java.util.Locale.US, "离喇叭近，不管它一直叫（%.0f dB），管了就压下去：认出 %d 次，最后 %.0f dB", wild, n[0], near));
        /* 一个很稳的纯音，四分之一秒多就要认出来 */
        float[] x = new float[RATE];
        for (int i = 0; i < x.length; i++) x[i] = (float) (0.3 * Math.sin(2 * Math.PI * 1234.5 * i / RATE));
        SingFx.Howl h = new SingFx.Howl();
        int at = 0;
        for (int i = 0; i < x.length; i++) { x[i] = h.run(x[i]); if (at == 0 && h.count > 0) at = i; }
        check(at > 0 && at < RATE * 4 / 10 && db(rms(x, RATE / 2, RATE)) < db(0.3 / Math.sqrt(2)) - 25, String.format(java.util.Locale.US, "一个纯音 %.2f 秒认出来，压低 %.0f dB", at / (double) RATE, db(0.3 / Math.sqrt(2)) - db(rms(x, RATE / 2, RATE))));
    }

    static void mix() {
        System.out.println("--- K 歌：合在一起");
        SingFx.Mix m = new SingFx.Mix();
        float[][] four = {sing(5, 220, 0.9, 1), sing(5, 262, 0.9, 2), sing(5, 330, 0.9, 3), sing(5, 440, 0.9, 4)};
        for (float[] x : four) block(new SingFx.Voice(), x);
        float[] dry = new float[240];
        short[] o = new short[480], all = new short[5 * RATE * 2];
        long t0 = System.nanoTime();
        for (int t = 0; t + 240 <= 5 * RATE; t += 240) {
            for (int i = 0; i < 240; i++) dry[i] = four[0][t + i] + four[1][t + i] + four[2][t + i] + four[3][t + i];
            m.run(dry, 240, SingFx.volume(10), SingFx.echo(10), o);
            System.arraycopy(o, 0, all, t * 2, 480);
        }
        int top = 0, flat = 0;
        for (int i = 2; i < all.length; i++) { top = Math.max(top, Math.abs(all[i])); if (Math.abs(all[i]) > 29000 && all[i] == all[i - 2]) flat++; }
        check(top <= 29500 && flat < all.length / 200, "四个人都开到最大，不破音：最高 " + top + "，削平的 " + flat);
        /* 混响：停下来以后一两秒散掉 */
        m = new SingFx.Mix();
        float[] x = Arrays.copyOf(sing(2, 330, 0.25, 6), 6 * RATE), w = new float[6 * RATE];
        for (int t = 0; t + 240 <= x.length; t += 240) {
            System.arraycopy(x, t, dry, 0, 240);
            m.run(dry, 240, 1, SingFx.echo(5), o);
            for (int i = 0; i < 240; i++) w[t + i] = o[i * 2] / 32768f - (t + i < 64 ? 0 : x[t + i - 64]);      // 限幅要晚 64 个采样
        }
        double in = db(rms(x, RATE, 2 * RATE)), wet = db(rms(w, RATE, 2 * RATE)), tail = db(rms(w, 2 * RATE + RATE / 4, 2 * RATE + RATE / 2)), gone = db(rms(w, 5 * RATE, 6 * RATE));
        check(wet < in - 5 && wet > in - 18 && tail < wet - 6 && tail > wet - 30 && gone < -65, String.format(java.util.Locale.US, "混响开一半：比人声小 %.0f dB，停下 0.3 秒后再小 %.0f dB，3 秒后没了（%.0f dB）", in - wet, wet - tail, gone));
        check(SingFx.volume(0) == 0 && SingFx.volume(7) == 1 && Math.abs(db(SingFx.volume(10)) - 6) < 0.1 && SingFx.song(10) == 1 && SingFx.song(0) == 0, "滑块：0 是关，人声 7 是原样，伴奏 10 是原样");
        System.out.printf(java.util.Locale.US, "    （算 5 秒的合成用了 %.0f 毫秒）%n", (System.nanoTime() - t0) / 1e6);
    }
}
