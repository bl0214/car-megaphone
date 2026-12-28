package com.car.talk.phone;

/** 「一直开着」什么时候自己关。忘了关的话，车里聊天、放广播的声音会一直往车外送。每 20 毫秒来问一次 */
final class Idle {
    /** 这么久没人说话就关；有人说话，最多也只开这么久 */
    static final int QUIET = 5 * 60 * 50, MOST = 30 * 60 * 50;
    private int still, all;

    /** @return 该关了，要跟人说的话；null = 接着开 */
    String step(boolean speaking) {
        still = speaking ? 0 : still + 1;
        if (++all >= MOST) return "开满半小时，自动关了。还要用就再点一下";
        return still >= QUIET ? "五分钟没人说话，自动关了。还要用就再点一下" : null;
    }
}
