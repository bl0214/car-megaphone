package com.car.talk;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** 声浪：自带的发动机、转速怎么变、声音对不对、车外的样子 */
public class RoarCheck {
    static final int HZ = Roar.RATE, PART = 240;
    static synchronized void check(boolean ok, String what) { PureCheck.check(ok, what); }
    static String f(String s, Object... a) { return String.format(Locale.US, s, a); }

    public static void main(String[] a) throws Exception {
        list();
        sound();
        drive();
        again();
        follow();
        horn();
        System.out.println(PureCheck.fails == 0 ? "全部通过" : PureCheck.fails + " 项失败");
        System.exit(PureCheck.fails == 0 ? 0 : 1);
    }

    /** 边改油门边算，把声音和转速都记下来 */
    static final class Run {
        final Roar r;
        final float[] l = new float[PART], q = new float[PART];
        final List<float[]> out = new ArrayList<float[]>();
        final List<double[]> log = new ArrayList<double[]>();
        double t;
        Run(Motor m) { r = new Roar(m); }
        Run go(double sec, double gas, double brake) {
            r.revs.gas = gas;
            r.revs.brake = brake;
            for (int i = 0; i < Math.round(sec * HZ / PART); i++) step();
            return this;
        }
        void step() {
            r.render(l, q, PART);
            float[] b = new float[PART * 2];
            for (int i = 0; i < PART; i++) { b[i * 2] = l[i]; b[i * 2 + 1] = q[i]; }
            out.add(b);
            t += PART / (double) HZ;
            log.add(new double[]{t, r.revs.rpm, r.revs.kmh, r.revs.gear});
        }
        /** 从 a 秒到 b 秒的声音，两边合成一路 */
        double[] mono(double a, double b) {
            int i = (int) (a * HZ / PART), j = Math.min(out.size(), (int) (b * HZ / PART));
            double[] x = new double[(j - i) * PART];
            for (int k = i; k < j; k++) for (int n = 0; n < PART; n++) x[(k - i) * PART + n] = (out.get(k)[n * 2] + out.get(k)[n * 2 + 1]) * 0.5;
            return x;
        }
        double[] side(double a, double b, int c) {
            int i = (int) (a * HZ / PART), j = Math.min(out.size(), (int) (b * HZ / PART));
            double[] x = new double[(j - i) * PART];
            for (int k = i; k < j; k++) for (int n = 0; n < PART; n++) x[(k - i) * PART + n] = out.get(k)[n * 2 + c];
            return x;
        }
        double avg(double a, double b, int col) { double s = 0; int n = 0; for (double[] p : log) if (p[0] > a && p[0] <= b) { s += p[col]; n++; } return s / Math.max(1, n); }
        double max(double a, double b, int col) { double s = -1; for (double[] p : log) if (p[0] > a && p[0] <= b) s = Math.max(s, p[col]); return s; }
        double min(double a, double b, int col) { double s = 1e9; for (double[] p : log) if (p[0] > a && p[0] <= b) s = Math.min(s, p[col]); return s; }
    }

    static double rms(double[] x) { double s = 0; for (double v : x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)); }
    /** 按 BS.1770 加权的响度，两边相加 */
    static double loud(Run r, double a, double b) {
        double s = 0;
        for (int c = 0; c < 2; c++) {
            double[] x = r.side(a, b, c), z = new double[2], y = new double[2];
            double[] hi = {1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585}, lo = {1, -2, 1, -1.99004745483398, 0.99007225036621};
            double e = 0;
            for (double v : x) { v = Loud.biquad(Loud.biquad(v, hi, z), lo, y); e += v * v; }
            s += e / x.length;
        }
        return -0.691 + 10 * Math.log10(s + 1e-12);
    }
    /** 隔这么多采样以后还像不像自己，1 = 一模一样 */
    static double like(double[] x, double lag) {
        double ab = 0, aa = 0, bb = 0;
        for (int i = 0; i + lag + 1 < x.length; i++) {
            int k = (int) lag;
            double g = lag - k, y = x[i + k] * (1 - g) + x[i + k + 1] * g;
            ab += x[i] * y; aa += x[i] * x[i]; bb += y * y;
        }
        return ab / Math.sqrt(aa * bb + 1e-12);
    }

    // ---------------------------------------------------------------- 名单

    static void list() {
        System.out.println("— 自带的发动机");
        Set<String> ids = new HashSet<String>(), names = new HashSet<String>(), groups = new HashSet<String>();
        StringBuilder bad = new StringBuilder();
        for (Motor m : Engines.ALL) {
            if (!ids.add(m.id) || !names.add(m.name)) bad.append(m.id).append(" 重名 ");
            groups.add(m.group);
            if (!m.id.matches("[a-z0-9]{2,12}") || m.name.length() > 16 || m.brief.length() == 0 || m.brief.length() > 16) bad.append(m.id).append(" 名字 ");
            if (m.idle >= m.red || m.red >= m.cut || m.cut > m.red * 1.09) bad.append(m.id).append(" 转速 ");
            for (int i = 1; i < m.top.length; i++) if (m.top[i] <= m.top[i - 1]) bad.append(m.id).append(" 挡位 ");
            if (m.hum == null) {
                if (m.at.length != m.side.length || m.at.length != m.far.length) bad.append(m.id).append(" 点火 ");
                for (int i = 0; i < m.at.length; i++) if (m.at[i] < 0 || m.at[i] >= m.cycle || i > 0 && m.at[i] <= m.at[i - 1]) bad.append(m.id).append(" 点火顺序 ");
            }
            if (m.trim == 0.4) bad.append(m.id).append(" 没量过响度 ");
        }
        check(bad.length() == 0, Engines.ALL.size() + " 台，名字、转速、挡位、点火顺序都写对了" + (bad.length() > 0 ? "：" + bad : ""));
        check(Engines.ALL.size() >= 20 && groups.size() >= 5, "至少 20 台，分成 " + groups);
        check(ids.containsAll(Arrays.asList("hellcat", "rx7", "r35", "r34")), "有地狱猫、转子、GT-R");
        check(Engines.of("没有这台").id.equals(Engines.FIRST), "认不得的用第一台");
    }

    // ---------------------------------------------------------------- 声音

    static void sound() throws Exception {
        System.out.println("— 每一台都响一遍");
        ExecutorService ex = Executors.newFixedThreadPool(Math.max(2, Runtime.getRuntime().availableProcessors() - 2));
        final List<Future<double[]>> all = new ArrayList<Future<double[]>>();
        for (final Motor m : Engines.ALL) all.add(ex.submit(new Callable<double[]>() { @Override public double[] call() { return one(m); } }));
        double lo = 1e9, hi = -1e9, ilo = 1e9, ihi = -1e9;
        for (int i = 0; i < all.size(); i++) {
            double[] v = all.get(i).get();
            lo = Math.min(lo, v[0]); hi = Math.max(hi, v[0]);
            if (Engines.ALL.get(i).hum == null) { ilo = Math.min(ilo, v[1]); ihi = Math.max(ihi, v[1]); }
        }
        ex.shutdown();
        check(hi - lo < 1.5, f("全油门时一样响：%.1f 到 %.1f LUFS", lo, hi));
        check(ihi - ilo < 3, f("怠速时一样响：%.1f 到 %.1f LUFS", ilo, ihi));
    }

    static double[] one(Motor m) {
        Run r = new Run(m);
        long at = System.nanoTime();
        r.r.revs.ignite();
        r.go(3, 0, 0);                              // 点火、怠速
        r.go(1.2 + m.up, 1, 0);                     // 空挡踩到底
        double t1 = r.t;
        r.go(3.5 + m.down, 0, 0);
        r.r.revs.mode = Revs.AUTO;
        r.r.revs.eager = 2;
        double t2 = r.t;
        r.go(9, 1, 0);
        double t3 = r.t;
        r.go(1.5, 0, 0);
        r.r.revs.kill();
        r.go(7, 0, 0);
        double ms = (System.nanoTime() - at) / 1e6 / r.t;
        StringBuilder bad = new StringBuilder();
        double peak = 0, dc = 0;
        for (double v : r.side(0, r.t, 0)) { if (Double.isNaN(v)) { bad.append("算出了 NaN "); break; } peak = Math.max(peak, Math.abs(v)); dc += v; }
        if (peak > 1) bad.append(f("爆音 %.2f ", peak));
        if (Math.abs(dc) / r.t / HZ > 0.01) bad.append("有直流 ");
        double idle = r.avg(2, 3, 1);
        if (m.hum == null && Math.abs(idle / m.idle - 1) > 0.08) bad.append(f("怠速 %.0f 不是 %d ", idle, m.idle));
        if (r.max(t1 - 0.5, t1, 1) < m.cut * 0.97 || r.max(0, r.t, 1) > m.cut * 1.04) bad.append(f("红线 %.0f ", r.max(t1 - 0.5, t1, 1)));
        if (r.min(t1 - 0.4, t1, 1) < m.cut * 0.8) bad.append(f("断油掉到 %.0f ", r.min(t1 - 0.4, t1, 1)));
        if (r.avg(t2 - 0.3, t2, 1) > Math.max(m.idle, 200) * 1.2) bad.append(f("松开没落回怠速 %.0f ", r.avg(t2 - 0.3, t2, 1)));
        if (r.max(t2, t3, 3) < 2 && m.top.length > 1) bad.append("没换挡 ");
        double end = rms(r.mono(r.t - 0.3, r.t));
        if (r.r.revs.rpm > 0 || end > 0.002) bad.append(f("熄火以后还有声音 %.4f ", end));
        /* 稳住转速：一个工作循环以后声音和自己像，音高才是跟着转速走的 */
        double sure = 1;
        if (m.hum == null) {
            double[] x = null;
            double lag = 0;
            Run s = new Run(m);
            s.r.revs.ignite();
            s.go(1, 0, 0);
            s.r.revs.mode = Revs.FOLLOW;
            s.r.revs.road = 60;
            s.go(4, 0, 0);
            x = s.mono(4, 4.8);
            double rpm = s.avg(4, 4.8, 1);
            sure = -1;
            for (double k = 0.985; k < 1.016; k += 0.001) { lag = m.cycle / 6 / (rpm * k) * HZ; sure = Math.max(sure, like(x, lag)); }
            if (sure < 0.55) bad.append(f("音高没跟着转速 %.2f ", sure));
        }
        if (ms > 400) bad.append(f("算得太慢 %.0f ", ms));
        double full = loud(r, t2 + 1, t3), low = loud(r, 1.8, 2.9);
        check(bad.length() == 0, f("%s：%.1f LUFS，怠速 %.1f，像自己 %.2f，算一秒用 %.0f 毫秒", m.name, full, low, sure, ms) + (bad.length() > 0 ? "　" + bad : ""));
        return new double[]{full, low};
    }

    // ---------------------------------------------------------------- 开起来

    /** 熄火以后能再点着。刚按下启动、还没开始算，不能当成熄着火 */
    static void again() {
        Revs v;
        Run r = new Run(Engines.of("hellcat"));
        v = r.r.revs;
        boolean ok = v.off();
        for (int i = 0; i < 3; i++) {
            v.ignite();
            ok &= !v.off();
            r.go(3, 0, 0);
            ok &= v.state == Revs.ON && !v.off();
            v.kill();
            r.go(5, 0, 0);
            ok &= v.off() && v.rpm == 0;
        }
        v.ignite();
        v.kill();
        r.go(0.1, 0, 0);
        check(ok && v.off(), "熄火以后能再点着，来回三次");
    }

    static void drive() {
        System.out.println("— 油门、换挡");
        Motor m = Engines.of("f458");
        Run r = new Run(m);
        r.r.revs.ignite();
        r.r.revs.mode = Revs.AUTO;
        r.r.revs.eager = 2;
        r.go(2, 0, 0);
        double t = r.t;
        while (r.r.revs.kmh < 100 && r.t < t + 20) r.go(0.05, 1, 0);
        check(r.t - t > 2 && r.t - t < 6, f("全油门 %.1f 秒到 100 km/h", r.t - t));
        r.go(20, 1, 0);
        check(r.r.revs.kmh > m.top[m.top.length - 1] * 0.8 && r.r.revs.kmh <= m.top[m.top.length - 1] * 1.03, f("一直踩能到 %.0f km/h", r.r.revs.kmh));
        t = r.t;
        while (r.r.revs.kmh > 1 && r.t < t + 20) r.go(0.05, 0, 1);
        check(r.t - t < 12 && r.r.revs.gear == 1, f("踩死刹车 %.1f 秒停住，退回 1 挡", r.t - t));
        r.go(1, 0, 1);
        check(r.r.revs.kmh == 0 && Math.abs(r.r.revs.rpm / m.idle - 1) < 0.1, f("停着不自己往前走，怠速 %.0f", r.r.revs.rpm));

        /* 弹射：刹车油门一起踩，转速停在半截，松开刹车才走 */
        r.go(1.5, 1, 1);
        double held = r.avg(r.t - 0.5, r.t, 1);
        check(Math.abs(held / (m.red * m.launch) - 1) < 0.08 && r.r.revs.kmh < 1, f("刹车油门一起踩，停在 %.0f 转", held));
        r.go(1, 1, 0);
        check(r.r.revs.kmh > 30, f("松开刹车一秒到 %.0f km/h", r.r.revs.kmh));

        /* 半油门匀速：不来回跳挡 */
        r.r.revs.eager = 1;
        r.go(25, 0.3, 0);
        int jumps = 0;
        double g = -1;
        for (double[] p : r.log) if (p[0] > r.t - 12) { if (g >= 0 && p[3] != g) jumps++; g = p[3]; }
        check(jumps <= 3, "踩住三成油门 12 秒，换了 " + jumps + " 次挡");

        /* 手动 */
        r = new Run(m);
        r.r.revs.ignite();
        r.r.revs.mode = Revs.MANUAL;
        r.go(1.5, 0, 0);
        r.go(4, 1, 0);
        check(r.r.revs.gear == 1 && r.min(r.t - 1, r.t, 1) > m.red * 0.93, "手动挡不升挡就顶在红线，还是 1 挡");
        r.r.revs.paddle(1);
        r.go(1, 1, 0);
        check(r.r.revs.gear == 2, "点一下升到 2 挡");
        r.go(2, 1, 0);
        r.r.revs.paddle(-1);
        r.go(0.3, 1, 0);
        check(r.r.revs.gear == 2, "2 挡红线附近不让退 1 挡，免得超转");
        r.r.revs.paddle(1);
        r.go(8, 0, 0.35);
        check(r.r.revs.gear == 1, "慢下来带不动了自己退挡");
        check(r.r.revs.shots > 0, "收油时放过炮，仪表能跟着闪");

        /* 关掉回火、泄气 */
        Run on = new Run(Engines.of("evo")), off = new Run(Engines.of("evo"));
        on.r.pops = on.r.turbo = 2;
        off.r.pops = off.r.turbo = 0;
        for (Run x : new Run[]{on, off}) { x.r.revs.ignite(); x.go(1.5, 0, 0); x.go(1.5, 1, 0); x.go(0.6, 0, 0); }
        double a = rms(on.mono(3, 3.6)), b = rms(off.mono(3, 3.6));
        check(a > b * 1.15, f("收油时有回火、泄气的更响：%.3f 对 %.3f", a, b));

        /* 换一台，车还在跑 */
        Run x = new Run(Engines.of("m3"));
        x.r.revs.ignite();
        x.r.revs.mode = Revs.AUTO;
        x.go(1.5, 0, 0);
        x.go(5, 0.8, 0);
        Run y = new Run(Engines.of("superbike"));
        y.r.revs.like(x.r.revs);
        double v = x.r.revs.kmh;
        y.go(0.2, 0.8, 0);
        check(y.r.revs.state == Revs.ON && Math.abs(y.r.revs.kmh - v) < 12, f("换一台接着跑：%.0f → %.0f km/h", v, y.r.revs.kmh));
    }

    // ---------------------------------------------------------------- 跟着真的车速

    static void follow() {
        System.out.println("— 跟随车速");
        Motor m = Engines.of("hellcat");
        Run r = new Run(m);
        r.r.revs.mode = Revs.FOLLOW;
        r.r.revs.road = 0;
        r.r.revs.ignite();
        r.go(3, 0, 0);
        check(Math.abs(r.avg(2.5, 3, 1) / m.idle - 1) < 0.1, f("停着是怠速 %.0f", r.avg(2.5, 3, 1)));
        /* 车外十分之一秒报一次，一格 0.06 km/h：8 秒到 60，匀速 6 秒，6 秒停下 */
        double t0 = r.t;
        int gears = 0;
        double g = 0, rough = 0;
        for (int i = 0; i < 200; i++) {
            double t = i * 0.1, v = t < 8 ? t * 7.5 : t < 14 ? 60 : Math.max(0, 60 - (t - 14) * 10);
            r.r.revs.road = Math.round(v / 0.05625) * 0.05625;
            r.go(0.1, 0, 0);
            if (r.r.revs.gear > g) gears++;
            g = r.r.revs.gear;
        }
        check(r.max(t0, t0 + 8, 1) > m.red * 0.4, f("加速时最高 %.0f 转", r.max(t0, t0 + 8, 1)));
        check(gears >= 2 && gears <= 6, "到 60 km/h 升了 " + gears + " 次挡");
        for (int i = 1; i < r.log.size(); i++) { double[] p = r.log.get(i); if (p[0] > t0 + 11 && p[0] < t0 + 13.8) rough = Math.max(rough, Math.abs(p[1] - r.log.get(i - 1)[1])); }
        check(rough < m.red * 0.004, f("匀速时转速不抖，5 毫秒最多差 %.1f 转", rough));
        r.r.revs.road = 0;
        r.go(3, 0, 0);
        check(r.r.revs.kmh < 0.5 && Math.abs(r.r.revs.rpm / m.idle - 1) < 0.12, f("停下来回到怠速 %.0f", r.r.revs.rpm));
        r.r.revs.gas = 1;
        r.go(1, 1, 0);
        check(r.r.revs.rpm < m.idle * 1.2, "跟随车速时屏幕上的油门没用");
    }

    // ---------------------------------------------------------------- 车外的样子

    static void horn() {
        System.out.println("— 车外喇叭放的");
        for (String id : new String[]{"hellcat", "f458", "harley"}) {
            Motor m = Engines.of(id);
            Roar r = new Roar(m);
            Horn h = new Horn();
            r.revs.ignite();
            float[] l = new float[PART], q = new float[PART];
            byte[][] part = new byte[1600][];
            int n = 0;
            for (int i = 0; i < 1600; i++) {
                r.revs.gas = i > 700 && i < 1500 ? 1 : 0;
                r.render(l, q, PART);
                part[i] = h.feed(l, q, PART, 1);
                n += part[i].length / 2;
            }
            double[] low = zone(part, 400, 700), high = zone(part, 1000, 1480);
            check(Math.abs(n - 1600 * PART / 6) < 40, m.name + f("：8 kHz，%d 个采样", n));
            check(high[2] < 0.99 && high[0] > 0.17, f("　全油门 %.1f dB，最高 %.2f", 20 * Math.log10(high[0]), high[2]));
            check(high[1] < high[0] * 0.32, f("　喇叭放不出的低音只剩 %.0f%%", 100 * high[1] / high[0]));
            check(20 * Math.log10(high[0] / low[0]) < 12, f("　怠速轻 %.1f dB", 20 * Math.log10(high[0] / low[0])));
        }
    }
    /** 平均多响、200 赫兹以下多响、最高 */
    static double[] zone(byte[][] p, int a, int b) {
        double s = 0, w = 0, top = 0, z = 0, z2 = 0;
        int n = 0;
        for (int i = a; i < b; i++) for (int k = 0; k + 1 < p[i].length; k += 2) {
            double v = (short) (p[i][k] & 255 | p[i][k + 1] << 8) / 32768.0;
            z += 0.13 * (v - z);
            z2 += 0.13 * (z - z2);
            s += v * v; w += z2 * z2; n++;
            top = Math.max(top, Math.abs(v));
        }
        return new double[]{Math.sqrt(s / n), Math.sqrt(w / n), top};
    }
}
