package com.car.talk;

/**
 * 麦克风实时音波：每 20 毫秒一个高度（0~100），页面和悬浮球都从这里取。
 *
 * 高度按分贝算而不是按幅度算：车里轻声说话和大声喊相差几十倍，
 * 按幅度画的话轻声几乎是一条直线，看不出「有没有收到声音」。
 */
final class LiveMeter {
    private static final int N = 512;                    // 约 10 秒
    private static final int[] ring = new int[N];
    private static int seq = 0;
    private static int acc = 0, accN = 0;
    private static volatile int last = 0;
    private static volatile long lastAt = 0;

    private LiveMeter() { }

    /** 送入刚录到的 PCM16 单声道数据 */
    static synchronized void push(byte[] pcm, int len, int rate) {
        int step = Math.max(1, rate / 50);
        for (int i = 0; i + 1 < len; i += 2) {
            int v = Math.abs((short) ((pcm[i] & 0xFF) | (pcm[i + 1] << 8)));
            if (v > acc) acc = v;
            if (++accN >= step) {
                last = height(acc);
                ring[seq % N] = last;
                seq++;
                acc = 0;
                accN = 0;
            }
        }
        lastAt = System.currentTimeMillis();
    }

    /** -54dB 以下当作没声音，-6dB 以上到顶 */
    static int height(int peak) {
        if (peak <= 0) return 0;
        double db = 20 * Math.log10(peak / 32768.0);
        return (int) Math.max(0, Math.min(100, Math.round((db + 54) / 48 * 100)));
    }

    /** 当前高度 0~1；超过 300ms 没有新数据就归零 */
    static float level() {
        return System.currentTimeMillis() - lastAt > 300 ? 0f : last / 100f;
    }

    static synchronized int seq() { return seq; }

    /** 取 since 之后的新高度，格式「当前序号|h,h,h」。一次最多给 4 秒 */
    static synchronized String since(int since) {
        int from = Math.max(Math.max(0, seq - 200), Math.min(seq, since));
        StringBuilder sb = new StringBuilder().append(seq).append('|');
        for (int i = from; i < seq; i++) {
            if (i > from) sb.append(',');
            sb.append(ring[i % N]);
        }
        return sb.toString();
    }

    /** 整段录音的轮廓，n 个高度 */
    static int[] outline(byte[] pcm, int n) {
        int[] out = new int[n];
        int m = pcm.length / 2;
        for (int k = 0; k < n; k++) {
            int a = (int) ((long) k * m / n), b = Math.max(a + 1, (int) ((long) (k + 1) * m / n)), pk = 0;
            for (int i = a; i < b && i < m; i++) {
                pk = Math.max(pk, Math.abs((short) ((pcm[i * 2] & 0xFF) | (pcm[i * 2 + 1] << 8))));
            }
            out[k] = height(pk);
        }
        return out;
    }
}
