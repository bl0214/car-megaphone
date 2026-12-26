package com.car.talk.phone;

/** 音波：麦克风每 20 毫秒推一个 0~100 的高度，界面每帧来取新的 */
final class Meter {
    private static final int[] ring = new int[256];
    private static long seq;

    private Meter() { }

    static synchronized void push(byte[] pcm, int n) {
        int top = 0;
        for (int i = 0; i + 1 < n; i += 2) top = Math.max(top, Math.abs((short) (pcm[i] & 255 | pcm[i + 1] << 8)));
        ring[(int) (seq++ % ring.length)] = height(top);
    }

    /** 和车机上画的一个尺度：-54 分贝以下当作没声音，-6 分贝到顶 */
    static int height(int peak) {
        if (peak <= 0) return 0;
        return (int) Math.round(Math.max(0, Math.min(100, (20 * Math.log10(peak / 32768.0) + 54) / 48 * 100)));
    }

    /** 「到第几个了|这之后的新数据」 */
    static synchronized String since(long from) {
        StringBuilder s = new StringBuilder().append(seq).append('|');
        long a = Math.max(from > seq ? 0 : from, Math.max(0, seq - 200));
        for (long i = a; i < seq; i++) s.append(i > a ? "," : "").append(ring[(int) (i % ring.length)]);
        return s.toString();
    }

    /** 整段录音的样子 */
    static int[] outline(byte[] pcm, int points) {
        int[] r = new int[points];
        int n = pcm.length / 2, top = 1;
        for (int i = 0; i < n; i++) {
            int k = (int) ((long) i * points / n);
            r[k] = Math.max(r[k], Math.abs((short) (pcm[i * 2] & 255 | pcm[i * 2 + 1] << 8)));
        }
        for (int v : r) top = Math.max(top, v);
        for (int i = 0; i < points; i++) r[i] = Math.max(3, (int) Math.round(100.0 * r[i] / top));
        return r;
    }
}
