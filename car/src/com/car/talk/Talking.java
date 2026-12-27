package com.car.talk;

import java.util.Arrays;

/**
 * 有没有人在说话。只拿来判断「一直没人说话就关麦」「说得太久提醒一下」，不改声音。
 *
 * 原来是看峰值过没过一个固定的数（600，约 -35 dB）。坦克400 的麦克风离得远，正常说话的峰值就在 -34 dB 上下，
 * 于是边说边被当成没人说话。现在跟底噪比：比最近几秒里最安静的时候响两倍，就是在说。
 */
final class Talking {
    private static final int MS = 20;
    /** 再安静的环境，也要有这么响才算（约 -65 dB） */
    private static final double LEAST = 0.00055;
    private static final double OVER = 2;

    private final int frame;
    private final double[] hp, z = new double[2];
    /** 每 0.2 秒里最安静的 60 毫秒，留最近 3 秒 */
    private final double[] lows = new double[15];
    private final double[] three = new double[3];
    private int lowAt = 0, inLow = 0, at = 0, run = 0;
    private double low = 1, sum = 0;
    private int n = 0;

    Talking(int rate) {
        frame = rate * MS / 1000;
        hp = Loud.hp(rate, 280);
        Arrays.fill(lows, 1);
    }

    /** 这一截里有没有人说话。每次送来多长都行 */
    boolean feed(byte[] pcm, int len) {
        boolean yes = false;
        for (int i = 0; i + 1 < len; i += 2) {
            double v = Loud.biquad((short) ((pcm[i] & 0xFF) | (pcm[i + 1] << 8)) / 32768.0, hp, z);
            sum += v * v;
            if (++n == frame) { yes |= frame(Math.sqrt(sum / n)); n = 0; sum = 0; }
        }
        return yes;
    }

    private boolean frame(double e) {
        if (e < 1e-6) { run = 0; return false; }        // 全是零：麦克风还没真正打开，或者手机那边没发
        double floor = 1;
        for (double l : lows) floor = Math.min(floor, l);
        floor = Math.min(floor, low);
        /* 刚打开的 0.2 秒还不知道底噪有多大，先不判断 */
        run = lowAt > 0 && e > Math.max(LEAST, floor * OVER) ? run + 1 : 0;
        three[at++ % 3] = e;
        if (at >= 3) low = Math.min(low, (three[0] + three[1] + three[2]) / 3);
        if (++inLow == 10) { lows[lowAt++ % lows.length] = low; low = 1; inLow = 0; }
        return run >= 3;                                // 60 毫秒以上，磕碰一下不算
    }
}
