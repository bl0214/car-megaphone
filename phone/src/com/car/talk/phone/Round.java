package com.car.talk.phone;

/**
 * 声音是不是绕起圈来了：手机离车外喇叭太近，喇叭里放出来的又被手机听见、送出去、再放出来，没人说话也停不下来。
 *
 * 绕回来的，就是几秒前送出去的那一段又来了一遍。分两步认：先看响度，一会儿响一会儿轻的样子对得上，
 * 就知道大概隔了多久；再拿声音本身对一遍。人接着说别的话，响度偶尔会碰巧像，声音对不上。
 * 传回来小得多的不用管，{@link Gate} 自己就不会当成有人在说话。
 *
 * 喇叭、风声会把声音变得认不出来，隔得太久的也没有去找，所以还有两条不用认的：边说边播，车外半分钟没怎么停过；
 * 说完再播，车外一停就又有声音，连着好几回。这两样也可能是旁边开着广播，一样不能由着它响下去。
 */
final class Round {
    /** 从送出去到听见它回来，最短、最长多久；拿多长的一段来比（都是帧数，一帧 20 毫秒） */
    private static final int NEAR = 700 / 20, FAR = 4000 / 20, SPAN = 2400 / 20, KEEP = FAR + SPAN + 4;
    /** 隔几帧看一次；响度要像到什么程度、连着几次隔的时间都一样，才值得拿声音去对 */
    private static final int EVERY = 5, TIMES = 4;
    private static final double LIKE = 0.7;
    /** 响度起伏不到这么多分贝的不看：一直一样响，跟什么都像 */
    private static final double FLAT = 2;
    /** 声音对得上的程度，1 是一模一样。真绕起来的多半在 0.8 以上，人连着说话碰巧像的不到 0.55 */
    static final double SAME = 0.6;
    /** 对声音的时候用 8 kHz 就够：一帧多少个采样，拿最近几帧来对 */
    private static final int M = 160, WAVE = 1600 / 20;
    /** 往外送着的时候加，停着的时候减得快两倍，加到这么多毫秒就不再等了。说几秒、停两秒的加不到这么多，一口气说半分钟的会 */
    private static final int MOST = 30000;

    private final double[] sent = new double[KEEP];
    private final short[] wave = new short[KEEP * M];
    private long n;
    private int row, last, busy, tails;
    /** 上一次对声音的结果，记日志用 */
    double same;

    /**
     * @param pcm   这一帧，16 kHz
     * @param level 有多响，分贝
     * @param noise 环境底噪，分贝
     * @param out   这一帧往外送了没有
     * @return 绕起来了
     */
    boolean step(byte[] pcm, double level, double noise, boolean out) {
        int at = (int) (n++ % KEEP);
        double low = noise + 3;
        sent[at] = out ? Math.max(level, low) : low;
        for (int i = 0; i < M; i++) wave[at * M + i] = (short) (s(pcm, i * 2) + s(pcm, i * 2 + 1) >> 1);
        if (n < KEEP || n % EVERY != 0) return false;

        double best = 0;
        int lag = 0;
        double[] h = tail(0);
        if (h != null) for (int d = NEAR; d <= FAR; d++) {
            double[] s = tail(d);
            double c = 0;
            if (s != null) for (int i = 0; i < SPAN; i++) c += h[i] * s[i];
            if (c > best) { best = c; lag = d; }
        }
        row = best < LIKE ? 0 : row > 0 && Math.abs(lag - last) <= 2 ? row + 1 : 1;
        last = lag;
        if (row < TIMES) return false;
        row = 0;
        return (same = same(lag)) >= SAME;
    }

    /**
     * 每一帧叫一次。
     * @param out 这一帧往外送了没有。车机说的「车外在响」不能用：两句之间停几秒，那一场还开着，它也算在响
     * @return 响得太久，不管认不认得出来都该停了
     */
    boolean busy(boolean out) { return (busy = Math.max(0, busy + (out ? 20 : -60))) >= MOST; }

    /**
     * 说完再播，每一句开头叫一次。车外响着的时候不听，它一停、刚重新听就已经有声音，多半是喇叭的尾音，不是人又开口了。
     * @param ms 重新听了多久才有这一句
     * @return 连着四回都这样，自己跟自己接着说下去了
     */
    boolean tail(long ms) { return (tails = ms < 300 ? tails + 1 : 0) >= 4; }

    /** 重新听起 */
    void reset() { n = 0; row = busy = 0; }

    /** 到 back 帧以前为止的那一段，去掉平均、除以起伏。太平、没什么声音的返回 null */
    private double[] tail(int back) {
        double[] r = new double[SPAN];
        double m = 0, d = 0;
        for (int i = 0; i < SPAN; i++) m += r[i] = sent[(int) ((n - back - SPAN + i) % KEEP)];
        m /= SPAN;
        for (int i = 0; i < SPAN; i++) { r[i] -= m; d += r[i] * r[i]; }
        if (d < SPAN * FLAT * FLAT) return null;
        d = Math.sqrt(d);
        for (int i = 0; i < SPAN; i++) r[i] /= d;
        return r;
    }

    /** 刚听到的这一段，和大约 lag 帧以前的那一段，声音有多像。前后 40 毫秒里找最像的 */
    private double same(int lag) {
        int len = WAVE * M, room = 2 * M;
        double[] a = new double[len], b = new double[len + room * 2];
        copy(a, 0);
        copy(b, (lag - 2) * M);
        double pa = 1e-9, pb = 1e-9, top = 0;
        for (double v : a) pa += v * v;
        for (int i = 0; i < len; i++) pb += b[i] * b[i];
        for (int d = 0; d <= room * 2; d++) {
            double c = 0;
            for (int i = 0; i < len; i++) c += a[i] * b[d + i];
            top = Math.max(top, Math.abs(c) / Math.sqrt(pa * pb));
            if (d < room * 2) pb += b[d + len] * b[d + len] - b[d] * b[d];
        }
        return top;
    }

    /** 取出到 back 个采样以前为止的那些 */
    private void copy(double[] to, int back) {
        long end = n * M - back;
        for (int i = 0; i < to.length; i++) to[i] = wave[(int) ((end - to.length + i) % wave.length)];
    }

    private static int s(byte[] b, int i) { return (short) (b[i * 2] & 255 | b[i * 2 + 1] << 8); }
}
