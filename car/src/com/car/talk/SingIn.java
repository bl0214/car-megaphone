package com.car.talk;

import java.util.Arrays;

/**
 * 一支 K 歌话筒传来的声音，先攒一点点再放：网络时快时慢，不攒就断断续续，攒多了人声就晚。
 *   攒多少自己看着办：来不及就多攒点，一直来得及就慢慢少攒；
 *   手机和车机的钟不会一样快，靠放快、放慢一点点跟上，最多百分之一，听不出来；
 *   丢了一包，就把前一包倒着放、渐弱补上，接得住，不会「啪」一声。
 * 收的线程用 put，放的线程用 take。
 */
final class SingIn {
    static final int RATE = 48000, FRAME = 480;
    private static final int N = 64, MS = RATE / 1000;
    /** 放完手头这一段，至少还要剩这么多采样。车机 5 毫秒取一次，比这还少就会时有时无 */
    private static final double LEAST = 6 * MS, MOST = 80 * MS;

    private final float[] ring = new float[N * FRAME];
    /** 每一格里是第几包 */
    private final int[] who = new int[N];
    private int head = -1, cur = -1;
    private double at, step = 1, keep = 8 * MS, low;
    /** 正在放；不然就是在攒 */
    private boolean live, hop;
    /** 已经连着补了几包 */
    private int hollow = 2;
    private int span, calm;
    /** 一共丢了几包、晚到几包、断过几次 */
    int lost, late, cuts;

    SingIn() { Arrays.fill(who, -1); }

    /** 第 no 包到了。@param p 16 位的声音，从 off 开始 */
    synchronized void put(int no, byte[] p, int off) {
        if (head < 0 || no - head > N / 2) {                    // 刚开始，或者断了很久
            Arrays.fill(who, -1);
            head = cur = no - 1;
            live = false;
            hollow = 2;
        }
        if (no <= cur) {
            late++;
            if (cur - no < 4) keep = Math.min(MOST, keep + 2.5 * MS);
            calm = 0;
            return;
        }
        int s = no % N * FRAME;
        for (int i = 0; i < FRAME; i++) ring[s + i] = (short) (p[off + i * 2] & 255 | p[off + i * 2 + 1] << 8) / 32768f;
        who[no % N] = no;
        head = Math.max(head, no);
    }

    /** 收到哪里了 */
    private double end() { return (head + 1.0) * FRAME; }

    /** 取 n 个采样，没有就给静音 */
    synchronized void take(float[] out, int n) {
        Arrays.fill(out, 0, n, 0);
        if (head < 0) return;
        if (!live) {
            if ((head - cur) * FRAME < keep + n + 4) return;
            int g = Math.max(cur + 1, (int) ((end() - keep - n) / FRAME));      // 攒多了的不要，从近处开始
            at = (double) g * FRAME;
            cur = g - 1;
            int s = (g - 1 + N) % N * FRAME;
            Arrays.fill(ring, s + FRAME - 4, s + FRAME, 0);                     // 前一包早就过时了
            live = true;
            step = 1;
            low = 1e9;
            span = 0;
        }
        for (int i = 0; i < n; i++, at += step) {
            long k = (long) at;
            int g = (int) ((k + 2) / FRAME);
            if (g > cur && !enter(g)) return;
            k = (long) at;                                   // enter 可能往前跳了一截
            float t = (float) (at - k), a = s(k - 1), b = s(k), c = s(k + 1), d = s(k + 2);
            out[i] = b + 0.5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
        }
        low = Math.min(low, end() - at);
        if ((span += n) >= RATE / 2) tune();
    }
    private float s(long k) { return ring[(int) ((k + ring.length) % ring.length)]; }

    /** 马上放到第 g 包了：到了就放，没到就补。@return false = 连着没有，停下来重新攒 */
    private boolean enter(int g) {
        int s = g % N * FRAME, was = (g - 1 + N) % N * FRAME;
        if (hop) {                                           // 攒得太多，跳到近处，这一包里换过去
            hop = false;
            int to = (int) ((end() - keep) / FRAME) - 1;
            if (to > g && who[to % N] == to) {
                int d = to % N * FRAME;
                for (int i = 0; i < FRAME; i++) { float w = (i + 1f) / FRAME; ring[d + i] = ring[d + i] * w + ring[was + FRAME - 1 - i] * (1 - w); }
                for (int i = 1; i <= 4; i++) ring[(to - 1) % N * FRAME + FRAME - i] = ring[was + FRAME - i];      // 接缝前几个采样还没放完
                at += (double) (to - g) * FRAME;
                cur = to;
                return true;
            }
        }
        cur = g;
        if (who[g % N] == g) {
            if (hollow > 0) for (int i = 0; i < FRAME / 4; i++) ring[s + i] *= (i + 1f) / (FRAME / 4);
            hollow = 0;
            return true;
        }
        if (hollow > 0 && g > head) {
            live = false;
            cuts++;
            hollow = 2;
            return false;
        }
        for (int i = 0; i < FRAME; i++) ring[s + i] = hollow > 0 ? 0 : ring[was + FRAME - 1 - i] * (1 - (i + 1f) / FRAME);
        hollow++;
        lost++;
        return true;
    }

    /** 半秒看一次：剩得多就放快点，剩得少就放慢点 */
    private void tune() {
        double over = low - keep;
        if (over > 50 * MS) hop = true;
        else step = 1 + Math.max(-0.006, Math.min(0.01, over / RATE));
        if (++calm > 10 && keep > LEAST) keep = Math.max(LEAST, keep - 0.25 * MS);
        low = 1e9;
        span = 0;
    }

    /** 现在攒着多少毫秒 */
    synchronized int depth() { return live ? (int) Math.max(0, (end() - at) / MS) : 0; }
}
