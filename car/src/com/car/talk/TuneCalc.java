package com.car.talk;

import java.util.Arrays;
import java.util.Random;

/** 量喇叭多久才醒的计算部分，不碰系统，自检能单独跑。流程见 {@link Tune} */
final class TuneCalc {
    private static final int R = 8000;
    /** 放的那声的最后这么长，肯定已经醒了，拿来学「传进车里会变成什么样」 */
    private static final int LEARN = R * 14 / 10;

    private TuneCalc() {}

    /** 300~3000 Hz 的沙沙声，每次都一样 */
    static double[] hiss(int n) {
        Random r = new Random(20261227);
        double[] x = new double[n], f = Loud.hp(R, 300), z = new double[2];
        double lp = 0, top = 0;
        for (int i = 0; i < n; i++) {
            lp += 0.75 * (r.nextGaussian() - lp);
            x[i] = Math.max(-2.6, Math.min(2.6, Loud.biquad(lp, f, z)));
            top = Math.max(top, Math.abs(x[i]));
        }
        for (int i = 0; i < n; i++) x[i] *= 0.85 / top * Math.min(1, Math.min(i, n - 1 - i) / 40.0);
        return x;
    }

    /**
     * 纯计算：开头缺了多少毫秒，听不清返回 -1。
     * @param mic 麦克风录到的；at 是开始放的位置（采样，大概就行）
     * @param how 出参：对得上几成、传回来占放出去的多少分贝
     */
    static int missing(double[] mic, double[] y, int at, double[] how) {
        double[] f = Loud.hp(R, 280), z = new double[2], x = new double[mic.length];
        for (int i = 0; i < x.length; i++) x[i] = Loud.biquad(mic[i], f, z);
        /* 后面这段肯定已经醒了，拿它学时间差和传进来的样子 */
        int learn = Math.min(LEARN, y.length * 6 / 10), from = y.length - learn, base = -1;
        double[] tail = Arrays.copyOfRange(y, from, y.length);
        EchoPath p = null;
        for (int off : new int[]{0, -1600, 1600, 3200, 4800}) {
            int a = at + from + off;
            if (a < 0 || a + learn / 2 > x.length) continue;
            p = new EchoPath();
            p.played(tail, 100000);
            p.echo(Arrays.copyOfRange(x, a, Math.min(x.length, a + learn + R / 4)), 100000);
            if (p.found) { base = at + off; break; }
        }
        if (base < 0) return -1;
        int seg = R / 25, skip = p.lagMs() * R / 1000, n = y.length / seg;
        double[] want = p.expect(y, y.length + Math.max(R / 4, skip));      // 声音晚到多久，就得多算多久
        double[] g = new double[n];
        for (int k = 0; k < n; k++) {
            double c = 0, e = 1e-12;
            for (int i = skip + k * seg; i < skip + (k + 1) * seg; i++) {
                int m = base + i;
                if (m < 0 || m >= x.length || i >= want.length) continue;
                c += x[m] * want[i];
                e += want[i] * want[i];
            }
            g[k] = c / e;
        }
        double[] last = Arrays.copyOfRange(g, n - learn / seg / 2, n);
        Arrays.sort(last);
        double full = last[last.length / 2], c = 0, e = 0, s = 0;
        for (int i = skip + y.length - learn / 2; i < skip + y.length; i++) {
            if (base + i >= x.length) break;
            c += x[base + i] * want[i];
            e += want[i] * want[i];
            s += x[base + i] * x[base + i];
        }
        how[0] = c / Math.sqrt(e * s + 1e-20);
        how[1] = 20 * Math.log10(p.part + 1e-6);
        if (full <= 0.2 || how[0] < 0.2) return -1;
        for (int k = 0; k + 3 < n; k++) {
            if (g[k] > full * 0.5 && (g[k + 1] + g[k + 2] + g[k + 3]) / 3 > full * 0.6) {
                /* 这一小段是半路响起来的：按响了多少往前推 */
                return (int) Math.round(k * 40 + 40 * Math.max(0, 1 - g[k] / full));
            }
        }
        return -1;
    }
}
