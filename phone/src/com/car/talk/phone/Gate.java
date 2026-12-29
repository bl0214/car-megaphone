package com.car.talk.phone;

import java.io.ByteArrayOutputStream;

/**
 * 听有没有人在对着手机说话，决定哪些声音送去车外。每次喂 20 毫秒，只看响度。
 *
 *   · 比环境底噪高出一截才算说话。底噪一直在跟，路噪大了门槛自己抬高；
 *   · 车外正在响的时候，传回车里的声音也会进话筒。它比贴着手机说的话小得多，所以这时还要求
 *     不比刚才说话的声音低太多——不然车外的声音会被当成有人在说，一遍一遍放下去；
 *   · 说完停一小会儿才算一句结束，中间换气不会断开；开头往前补 0.3 秒，第一个字不会丢。
 *     边说边播的只补 0.2 秒：补多少，这一句在车外就晚多少。
 */
final class Gate {
    /** 20 毫秒，16 kHz */
    static final int FRAME = 320;

    /** 没人说就不送 / 按住：一直送，只把停顿压低 / 唱歌：一直送，压得更宽松 */
    static final int AUTO = 0, HOLD = 1, SING = 2;
    /** step 的结果：没人说话、这一句开始、正在说、这一句刚结束 */
    static final int QUIET = 0, BEGIN = 1, TALK = 2, END = 3;

    /** 灵敏度 0 只认贴近说的 / 1 正常 / 2 小声也播：要比底噪高多少、车外在响时允许比说话声低多少（分贝） */
    private static final double[] ABOVE = {13, 9, 6}, BELOW = {6, 10, 14};
    /** 比这还小的不会是对着手机说话 */
    private static final double FLOOR = -56;
    private static final int PRE = 15, BUCKET = 10, BUCKETS = 15;

    /** 上次的底噪，下次一打开就能用 */
    private static double lastNoise = -48;

    private final int kind, sense, hang, delay, pre;
    private final double down;

    /** 最近 0.3 秒的声音，按先后转圈存 */
    private final byte[][] ring = new byte[PRE + 1][];
    private long n;
    private int hits, still = 9999, keep;
    private boolean open;
    private double gain = 1, voice = -99, noise = lastNoise;

    /** 底噪：每 0.2 秒记一个最小值，取最近 3 秒里最小的 */
    private final double[] low = new double[BUCKETS];
    private double lowNow = 0;
    private int lowAt, lowSeen, age;
    private final double[] power = new double[5];

    private final ByteArrayOutputStream out = new ByteArrayOutputStream();
    /** 整段播的：停了 0.3 秒以上先攒着，接着说就补发，真说完了就不要，免得车外最后空放一秒 */
    private final ByteArrayOutputStream wait = new ByteArrayOutputStream();
    private final boolean lazy;

    /** 这一帧有多响，分贝，去掉了低频的路噪 */
    double level = -90;

    /**
     * @param soft 停顿的地方要不要压低。录下来整段播的不用，车机会整理
     * @param hangMs 停多久算一句说完
     */
    Gate(int kind, int sense, boolean soft, int hangMs) {
        this.kind = kind;
        this.sense = sense;
        hang = hangMs / 20;
        delay = !soft ? 0 : kind == SING ? 2 : 3;
        pre = soft ? 10 : PRE;
        down = !soft ? 1 : kind == SING ? 0.25 : 0.08;
        lazy = !soft && kind == AUTO;
        /* 按下去多半马上就说，先当成有人在说 */
        if (kind != AUTO) { open = true; still = 0; keep = 25 + delay; }
    }

    /** 这一步该送出去的声音，可能没有，也可能是补上的开头 */
    byte[] out() { return out.toByteArray(); }
    double noise() { return noise; }
    double voice() { return voice; }

    /**
     * @param pcm 20 毫秒，16 位小端
     * @param echo 车外正在响，或者刚响完
     */
    int step(byte[] pcm, boolean echo) {
        out.reset();
        double p = measure(pcm);
        level = db(p);
        power[(int) (n % power.length)] = p;
        double avg = 0;
        for (double x : power) avg += x / power.length;
        avg = db(avg);
        learn(avg);

        double need = Math.max(FLOOR, noise + ABOVE[sense] - (open ? 3 : 0));
        if (echo && voice > -90) need = Math.max(need, voice - BELOW[sense] - (kind == SING ? 6 : 0));
        boolean loud = level > need;
        hits = (hits << 1 | (loud ? 1 : 0)) & 31;
        boolean speech = Integer.bitCount(hits) >= 3;

        ring[(int) (n % ring.length)] = pcm.clone();
        n++;

        int r;
        if (speech) {
            keep = delay + (kind == SING ? 25 : 12);
            if (avg > voice) voice += voice < -90 ? avg - voice : 0.3 * (avg - voice);
        } else {
            keep--;
        }
        voice = Math.max(-99, voice - (open ? 0.01 : 0.002));
        still = speech ? 0 : still + 1;

        if (kind != AUTO) r = TALK;
        else if (!open && speech) { open = true; r = BEGIN; }
        else if (open && still > hang) { open = false; r = END; }
        else r = open ? TALK : QUIET;

        if (r == BEGIN) {
            /* 往前补：从圈里最老的开始，头上 20 毫秒慢慢放出来，免得「啪」一声 */
            gain = 0;
            for (int i = pre; i >= delay; i--) emit(i, 1);
        } else if (r == TALK) {
            emit(delay, keep > 0 ? 1 : down);
        } else if (r == END) {
            emit(delay, 0);
        }
        if (lazy && r != QUIET) {
            wait.write(out.toByteArray(), 0, out.size());
            out.reset();
            if (r == END) wait.reset();
            else if (still <= 15) {
                out.write(wait.toByteArray(), 0, wait.size());
                wait.reset();
            }
        }
        return r;
    }

    /** 松手了：把还压在手里的几帧拿出来 */
    byte[] flush() {
        out.reset();
        if (open) for (int i = delay - 1; i >= 0; i--) emit(i, i == 0 ? 0 : keep > 0 ? 1 : down);
        open = false;
        return out.toByteArray();
    }

    /** 车外在放别的，这段时间话筒里的都不要 */
    void mute() {
        java.util.Arrays.fill(ring, null);
        open = kind != AUTO;
        hits = 0;
        still = 9999;
        out.reset();
        wait.reset();
    }

    /** 送出倒数第 back 帧，音量在这 20 毫秒里从上一帧的过渡到 to */
    private void emit(int back, double to) {
        if (n - 1 - back < 0) return;
        byte[] f = ring[(int) ((n - 1 - back) % ring.length)];
        if (f == null) return;
        if (gain == 1 && to == 1) { out.write(f, 0, f.length); return; }
        byte[] o = new byte[f.length];
        int m = f.length / 2;
        for (int i = 0; i < m; i++) {
            double g = gain + (to - gain) * (i + 1) / m;
            int v = (int) Math.round(((short) (f[i * 2] & 255 | f[i * 2 + 1] << 8)) * g);
            o[i * 2] = (byte) v;
            o[i * 2 + 1] = (byte) (v >> 8);
        }
        gain = to;
        out.write(o, 0, o.length);
    }

    private void learn(double avg) {
        if (++age < power.length) return;
        lowNow = Math.min(lowNow, avg);
        if (age % BUCKET == 0) {
            low[lowAt] = lowNow;
            lowAt = (lowAt + 1) % BUCKETS;
            lowSeen = Math.min(BUCKETS, lowSeen + 1);
            lowNow = 0;
        }
        double m = lowNow < 0 ? lowNow : avg;
        for (int i = 0; i < lowSeen; i++) m = Math.min(m, low[i]);
        /* 刚打开这一秒，先信上次的底噪：可能一打开就在说话，这时最小值也是说话声 */
        noise = age < 60 ? Math.min(m + 2, lastNoise) : m + 2;
        if (age >= 60) lastNoise = Math.max(-70, Math.min(-25, noise));
    }

    /* 200 Hz 以下是路噪和发动机，不看 */
    private static final double[] HP;
    static {
        double w = 2 * Math.PI * 200 / 16000, a = Math.sin(w) / Math.sqrt(2), c = Math.cos(w), a0 = 1 + a;
        HP = new double[]{(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - a) / a0};
    }
    private double x1, x2, y1, y2;

    private double measure(byte[] pcm) {
        double s = 0;
        int m = pcm.length / 2;
        for (int i = 0; i < m; i++) {
            double x = ((short) (pcm[i * 2] & 255 | pcm[i * 2 + 1] << 8)) / 32768.0;
            double y = HP[0] * x + HP[1] * x1 + HP[2] * x2 - HP[3] * y1 - HP[4] * y2;
            x2 = x1; x1 = x; y2 = y1; y1 = y;
            s += y * y;
        }
        return s / Math.max(1, m);
    }

    private static double db(double p) { return 10 * Math.log10(p + 1e-9); }
}
