package com.car.talk;

/**
 * 车内麦克风实时喊话的音量级：StreamDsp 之后、送去车外之前。
 *
 * 和 Loud 用同样的办法（分频段压平、限幅），但总放大倍数卡住不放：
 * 车外的声音会传回车内麦克风，放大过头就成了「重复的回音」。实车测过，
 * 传回来的主要是低音（500 Hz 约 -24 dB，200 Hz 以下还要强 10 dB，越往高越弱），
 * 所以 850 Hz 以下的放大倍数和原来一样，多出来的力气全给 850 Hz 以上——
 * 那里几乎传不回来，又正好是听清字音靠的频段。
 */
final class LiveLoud {
    /** 850~2300 Hz、2300 Hz 以上各比低音多放大几倍 */
    private static final double MID = 2.4, HIGH = 3.6;
    /** 低音的放大倍数只给原来的 65%，换来上面两段的余地。闭环仿真里回声比原来还低一点 */
    private static final double TOP = 0.65 * WavUtil.VOLUME_MAX_GAIN;
    /** 大声说话时总放大倍数回落，让最响处落在这个幅度附近（10 档时） */
    private static final double SPEAK = 2.0;

    private final Loud.Cross c1, c2;
    private final Loud.Band low, mid, high;
    private final Loud.Limiter out;
    private final double fall, rise;
    private double peak = 0, g = 0;

    LiveLoud(int rate) {
        c1 = new Loud.Cross(rate, 850);
        c2 = new Loud.Cross(rate, 2300);
        low = new Loud.Band(rate, 0.30, 1);
        mid = new Loud.Band(rate, 0.16, MID);
        high = new Loud.Band(rate, 0.10, HIGH);
        out = new Loud.Limiter(rate);
        fall = Math.exp(-1.0 / (rate * 1.2));
        rise = 1 - Math.exp(-1.0 / (rate * 0.004));
    }

    /** @param vol 音量档位 0~10 */
    byte[] process(byte[] pcm, int vol) {
        double[] x = Rates.doubles(pcm);
        double top = TOP * vol / 10.0, ceil = SPEAK * (0.45 + 0.055 * vol);
        for (int i = 0; i < x.length; i++) {
            double v = x[i], a = Math.abs(v);
            /* 按最近一两秒里最响的那下定总放大倍数：字与字之间不会忽然放大，回声就冒不出来 */
            peak = a > peak ? a : peak * fall;
            double want = peak < 0.002 ? 1 : Math.min(top, ceil / peak);
            g += rise * (want - g);
            c1.split(v * g);
            double l = c1.lo;
            c2.split(c1.hi);
            x[i] = out.step(Loud.soft(low.press(l) + mid.press(c2.lo) + high.press(c2.hi)));
        }
        return Rates.bytes(x);
    }
}
