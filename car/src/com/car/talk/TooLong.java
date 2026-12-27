package com.car.talk;

/**
 * 车外喇叭是放提示音用的，长时间一直响会发热，有损坏的风险。连着响过 10 秒提醒一次，不打断。
 */
final class TooLong {
    static final int LIMIT_MS = 10000;
    /** 停了这么久才算歇过，重新数。循环播放每一遍之间停 0.8 秒，算连着 */
    private static final int REST_MS = 1500;

    private long since = -1, last;
    private boolean told;

    /** 每隔一会儿来问一次。@param loud 这一刻在响 @return 该提醒了：连着响一回只提醒一次 */
    boolean tick(boolean loud, long now) {
        if (!loud) return false;
        if (since < 0 || now - last > REST_MS) { since = now; told = false; }
        last = now;
        if (told || now - since < LIMIT_MS) return false;
        told = true;
        return true;
    }
}
