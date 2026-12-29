package com.car.talk;

import java.util.Arrays;

/**
 * 一支 K 歌话筒传来的声音，先攒一点点再放：网络时快时慢，不攒就断断续续，攒多了人声就晚。
 *   攒多少看最近 20 秒的包到得多不整齐：够每一段里最晚的那包赶上就行，偶尔卡一下的不算；
 *   要多攒、少攒，趁停顿的时候一下子调好，正唱着就放慢、放快一点点，最多百分之一，听不出来；
 *   手机和车机的钟不会一样快，也是这样跟上的；
 *   该放的包没到，就把前面的倒着放、渐弱补上，接得住，不会「啪」一声。
 * 收的线程用 put，放的线程用 take。位置都按采样算，第 no 包从 no * FRAME 开始。
 */
final class SingIn {
    static final int RATE = 48000, FRAME = 480;
    private static final int N = 64, MS = RATE / 1000;
    /** 最晚的包到了以后还剩这么多；再不整齐也只攒这么多 */
    private static final int SPARE = 2 * MS, MOST = 120 * MS;
    /** 20 包（0.2 秒）算一段，记最近 100 段 */
    private static final int PART = 20, PARTS = 100;

    private final float[] ring = new float[N * FRAME], pad = new float[FRAME];
    /** 每一格里是第几包、有多响 */
    private final int[] who = new int[N];
    private final float[] pow = new float[N];
    private float loud;
    private int head = -1, cur = -1;
    private double at, step = 1;
    /** 正在放；不然就是在攒 */
    private boolean live;
    /** 已经连着补了几包；补的还剩多少没放；放补的时候，后面的也一起放（换到新位置） */
    private int hollow = 2, left;
    private boolean over;
    /** 渐强：还剩多少、一共多少 */
    private int rise, rises = 1;

    /** 一共取走了多少采样。包到的时候，它的位置减去这个数，就是它到得有多早 */
    private long taken;
    private final double[] low = new double[PARTS], high = new double[PARTS], sort = new double[PARTS + 1];
    private int parts, got;
    private double min, max;

    /** 一共丢了几包、晚到几包、断过几次 */
    int lost, late, cuts;

    SingIn() { Arrays.fill(who, -1); }

    /** 换了个地方放：以前攒的、记的都不算了 */
    synchronized void reset() {
        head = cur = -1;
        live = false;
        hollow = 2;
        left = rise = parts = got = 0;
        taken = 0;
    }

    /** 第 no 包到了。@param p 16 位的声音，从 off 开始 */
    synchronized void put(int no, byte[] p, int off) {
        if (head < 0 || no - head > N / 2) {                    // 刚开始，或者断了很久
            Arrays.fill(who, -1);
            head = cur = no - 1;
            live = false;
            hollow = 2;
            left = 0;
        }
        if (taken > 0) note((double) no * FRAME - taken);
        if (no <= cur) { late++; return; }
        int g = no % N, s = g * FRAME;
        float e = 0;
        for (int i = 0; i < FRAME; i++) { float v = ring[s + i] = (short) (p[off + i * 2] & 255 | p[off + i * 2 + 1] << 8) / 32768f; e += v * v; }
        who[g] = no;
        pow[g] = e;
        loud = Math.max(e, loud * 0.997f);
        head = Math.max(head, no);
    }

    private void note(double early) {
        min = got == 0 ? early : Math.min(min, early);
        max = got == 0 ? early : Math.max(max, early);
        if (++got < PART) return;
        got = 0;
        low[parts % PARTS] = min;
        high[parts++ % PARTS] = max;
        if (parts < 6) return;
        /* 这一秒里一直早得多：网络好转了，或者放的那头停过一下。以前的不算了 */
        double m = 1e30;
        for (int i = 1; i <= 5; i++) m = Math.min(m, low[(parts - i) % PARTS]);
        if (m < rank(low) + 40 * MS) return;
        for (int i = 0; i < 5; i++) { sort[i] = low[(parts - 5 + i) % PARTS]; }
        System.arraycopy(sort, 0, low, 0, 5);
        for (int i = 0; i < 5; i++) { sort[i] = high[(parts - 5 + i) % PARTS]; }
        System.arraycopy(sort, 0, high, 0, 5);
        parts = 5;
    }

    /** 从小到大排，偶尔的一两段不看 */
    private double rank(double[] of) {
        int n = Math.min(parts, PARTS);
        System.arraycopy(of, 0, sort, 0, n);
        if (got > 0) sort[n++] = of == low ? min : max;
        Arrays.sort(sort, 0, n);
        return sort[of == high ? n / 2 : n > 50 ? 2 : n > 10 ? 1 : 0];
    }

    /** 现在放到哪里正好：再往前，就有包赶不上 */
    private double goal() {
        int n = Math.min(parts, PARTS);
        if (n == 0 && got == 0) return end() - 13 * MS;
        return taken + Math.max(rank(low), rank(high) - MOST) - SPARE - Math.max(0, 8 - n) * MS;      // 刚开始，还不知道网络怎么样，多留一点
    }

    /** 收到哪里了 */
    private double end() { return (head + 1.0) * FRAME; }

    /** 取 n 个采样，没有就给静音 */
    synchronized void take(float[] out, int n) {
        Arrays.fill(out, 0, n, 0);
        taken += n;
        if (live && head - cur > N - 2) { live = false; hollow = 2; left = 0; cur = head - 1; }         // 放的那头停了一阵，前面的已经盖掉了
        if (head < 0 || !live && !begin(n)) return;
        for (int i = 0; i < n; i++) {
            if (left > 0 && !over) { out[i] = pad[FRAME - left--]; continue; }
            long k = (long) at;
            int g = (int) ((k + 2) / FRAME);
            if (g > cur) {
                if (!enter(g, k)) {
                    if (!live) return;
                    i--;
                    continue;
                }
                k = (long) at;                               // enter 可能往前跳了一截
            }
            float t = (float) (at - k), a = s(k - 1), b = s(k), c = s(k + 1), d = s(k + 2);
            float v = b + 0.5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
            if (rise > 0) v *= 1 - rise-- / (float) rises;
            out[i] = left > 0 ? v + pad[FRAME - left--] : v;
            at += step;
        }
    }
    private float s(long k) { return ring[(int) ((k + ring.length) % ring.length)]; }

    /** 攒够了就从正好的地方开始放 */
    private boolean begin(int n) {
        int g = cur + 1;
        while (g < head && who[g % N] != g) g++;
        double from = goal();
        if (g > head || from < (double) g * FRAME || end() < from + n + 4) return false;
        at = Math.floor(from);
        cur = (int) (at / FRAME) - 1;
        live = true;
        hollow = 1;
        left = 0;
        step = 1;
        return true;
    }

    /** 马上放到第 g 包了：到了就放，没到就补。@return false = 先放补的；live 也没了就是停下来重新攒 */
    private boolean enter(int g, long k) {
        double more = goal() - at;                           // 攒多了多少，负的就是攒少了
        step = 1 + Math.max(-0.01, Math.min(0.01, more / RATE));
        if (who[g % N] == g) {
            if (hollow > 0) {
                rise = rises = FRAME / 4;
                hollow = 0;
            } else if (more > FRAME) {
                int j = (int) (more / FRAME), quiet = 0;
                while (quiet < j && soft(g + quiet)) quiet++;
                if (more < 50 * MS) j = quiet;               // 不算太多，等停顿的时候再跳
                while (j > 0 && who[(g + j) % N] != g + j) j--;
                if (j > 0) {
                    patch(k, true);
                    rise = rises = FRAME;
                    at += (double) j * FRAME;
                    g += j;
                }
            } else if (more < -FRAME && soft(g)) {
                patch(k, false);
                hollow = 1;
                return false;
            }
            cur = g;
            return true;
        }
        if (g > head && hollow > 0) {
            live = false;
            cuts++;
            hollow = 2;
            return false;
        }
        patch(k, false);
        hollow++;
        if (g > head) return false;                          // 多半是晚了，补完了再看一眼
        lost++;
        cur = g;
        at += FRAME;
        return false;
    }
    /** 这一包是停顿：比唱的时候小很多 */
    private boolean soft(int g) { return who[g % N] == g && pow[g % N] < Math.max(loud * 0.003f, FRAME * 1e-6f); }

    /** 把刚放过的倒着放一遍，渐弱 */
    private void patch(long k, boolean with) {
        for (int i = 0; i < FRAME; i++) pad[i] = hollow > 0 ? 0 : s(k - i) * (1 - (i + 1f) / FRAME);
        left = FRAME;
        over = with;
    }

    /** 现在攒着多少毫秒 */
    synchronized int depth() { return live ? (int) Math.max(0, (end() - at) / MS) : 0; }
}
