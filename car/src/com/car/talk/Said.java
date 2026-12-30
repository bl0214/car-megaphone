package com.car.talk;

import java.util.ArrayDeque;

/**
 * 说的话一小片一小片地来，车外一次取一块。
 * 断过以后先攒一点点再接着放，不然一顿一顿的；攒多了（喇叭刚叫醒、刚连上），没人说话的就不放，追上来。
 * 8 kHz、16 位、单声道，1 毫秒 = 16 字节。
 */
final class Said {
    private static final int B = MixTrack.BYTES_PER_MS, WAIT_MS = 60, LAG = 250 * B, MOST = 8000 * B;
    private final ArrayDeque<byte[]> q = new ArrayDeque<byte[]>();
    private int have, used;
    private boolean on;
    private long since, last;
    private int wait = WAIT_MS, lastMs, cuts;

    /** @param voice 里面有人说话 @param now 毫秒 */
    synchronized void put(byte[] pcm, boolean voice, long now) {
        if (pcm.length == 0 || !voice && have > LAG) return;
        if (have == 0 && !on) {
            since = now;
            // 手机省电时，Wi-Fi 会把几包攒到一起送。只在刚断过时多等一点，不拖慢正常首句。
            long late = now - last - lastMs;
            if (lastMs > 0 && late > 0 && late < 350) {
                wait = Math.min(192, Math.max(wait + 24, (int) late + 24));
                cuts++;
            } else wait = WAIT_MS;
        }
        lastMs = pcm.length / B;
        last = now;
        q.add(pcm);
        have += pcm.length;
        while (have > MOST) drop();
    }
    private void drop() { have -= q.poll().length - used; used = 0; }

    /** 一直响着的只要最新的：还没开始取，留两小块；攒到四块就跳到最新 */
    private static final int KEEP = 2 * QnxClient.BLOCK, PILE = 4 * QnxClient.BLOCK, JOIN = 8 * B;

    /** 声浪从这里进。它没有停顿，晚了不会自己追上来，只能跳。接缝处揉 8 毫秒，不会「哒」一声。会改 pcm 里的数 */
    synchronized void latest(byte[] pcm, long now) {
        lastMs = 0;
        put(pcm, true, now);
        if (have <= (on ? PILE : KEEP)) return;
        byte[] was = q.peek();
        int at = used;
        while (have > KEEP && q.size() > 1) drop();
        byte[] b = q.peek();
        int n = on && b != was ? Math.min(JOIN, Math.min(was.length - at, b.length)) & ~1 : 0;
        for (int i = 0; i < n; i += 2) {
            int v = (one(was, at + i) * (n - i) + one(b, i) * i) / n;
            b[i] = (byte) v;
            b[i + 1] = (byte) (v >> 8);
        }
    }

    private static int one(byte[] b, int i) { return b[i] & 0xff | b[i + 1] << 8; }

    /** 取 n 个字节，没有就是空。后面不来了的，剩下的不满一块也给 */
    synchronized byte[] take(int n, long now) {
        if (!on && have > 0 && now - since >= wait && (have >= n || now - last > 150)) on = true;
        if (!on) return null;
        if (have == 0) { on = false; return null; }
        byte[] b = new byte[n];
        int got = 0;
        while (got < n && have > 0) {
            byte[] p = q.peek();
            int c = Math.min(n - got, p.length - used);
            System.arraycopy(p, used, b, got, c);
            got += c; used += c; have -= c;
            if (used == p.length) { q.poll(); used = 0; }
        }
        if (got < n) on = false;
        return b;
    }

    /** 还有多少毫秒没放 */
    synchronized int ms() { return have / B; }
    /** 正在放 */
    synchronized boolean on() { return on || have > 0; }
    synchronized int cuts() { return cuts; }
    synchronized void clear() { q.clear(); have = used = lastMs = 0; wait = WAIT_MS; on = false; }
    /** 剩下的都拿走 */
    synchronized byte[] rest() { on = have > 0; byte[] b = have > 0 ? take(have, 0) : new byte[0]; clear(); return b; }
}
