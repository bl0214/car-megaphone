package com.car.talk;

import java.util.Arrays;
import java.util.Map;

/**
 * 一个学会的信号，和它现在的样子。信号有哪几种写法见 SignalMatch。只做判断，不碰系统，可以单独测试。
 */
final class Sig {
    final String topic, key, off;
    /** 双闪可能要看两盏灯，一盏一份 */
    final String[] part, on;
    /** 一直在重复打印的：刚接上时读到的第一句是原来的样子，不算刚发生 */
    final boolean steady;
    /** 一闪一闪的、只在发生时打一行的：最后一次看到以后，过这么久（毫秒）才算没了。0 = 等它报出另一个值 */
    final int hold;
    /** 电量：读数乘以它就是百分之几 */
    final double scale;
    /** last 是最近的读数；lit 是最近一次亮着的时刻，since 是这一阵从什么时候开始的，beats 是闪了几下 */
    private final String[] last;
    private final long[] lit, since;
    private final int[] beats;
    /** 最近一次认得出的样子 */
    private Boolean is;
    private long lastAt;

    Sig(String topic, String key, String on, String off, boolean steady, int hold, double scale) {
        this.topic = topic;
        this.key = key;
        this.off = off;
        this.steady = steady;
        this.hold = hold;
        this.scale = scale;
        part = SignalMatch.parts(key);
        this.on = Arrays.copyOf(SignalMatch.parts(on), part.length);
        for (int i = 0; i < part.length; i++) if (this.on[i] == null) this.on[i] = "";
        last = new String[part.length];
        lit = new long[part.length];
        since = new long[part.length];
        beats = new int[part.length];
    }

    boolean log() { return key.startsWith("log:"); }
    /** 换成同样的一个，现在的样子不用丢 */
    boolean same(Sig x) { return x != null && x.key.equals(key) && Arrays.equals(x.on, on) && x.off.equals(off) && x.hold == hold && x.scale == scale; }
    boolean heard() { for (String v : last) if (v != null) return true; return false; }
    /** 最近的读数，还没听到过是 null */
    String now() { return last[0]; }
    String last() { return Arrays.toString(last); }
    boolean on(String v) { return on(0, v); }
    private boolean on(int i, String v) { return v != null && ("|" + on[i] + "|").contains("|" + v + "|"); }

    /** 第 i 份听到一个读数。@return 样子可能变了 */
    boolean set(int i, String v, long t) {
        lastAt = t;
        boolean bright = on(i, v), was = on(i, last[i]), same = v.equals(last[i]);
        last[i] = v;
        if (hold > 0) {
            if (!bright && !was) return false;
            if (bright && !active(i, t)) { since[i] = t; beats[i] = 0; }
            if (bright && (!was || t - lit[i] > 250)) beats[i]++;
            lit[i] = t;
            return true;
        }
        if (same) return false;
        if (part.length == 1) {
            if (bright) is = true;
            else if (v.equals(off)) is = false;
            else if (Topic.glass(topic)) is = true;            // 报的是开到哪里，不是全关就算开着
            return true;
        }
        boolean all = true;
        for (int j = 0; j < part.length; j++) all &= on(j, last[j]);
        is = all;
        return true;
    }
    private boolean active(int i, long t) { return lit[i] > 0 && t - lit[i] < hold; }

    /** 现在是不是做完第一个动作的样子；null = 还没听到过 */
    Boolean state(long t) {
        if (hold == 0) return is;
        if (!heard()) return null;
        long from = 0;
        for (int i = 0; i < part.length; i++) {
            if (!active(i, t)) return false;
            from = Math.max(from, since[i]);
        }
        return part.length == 1 || t - from >= SignalMatch.HAZARD_MS;
    }
    private static boolean yes(Sig x, long t) { return x != null && Boolean.TRUE.equals(x.state(t)); }

    /** 同上，但只在发生时才打一行的，没听到就是没发生 */
    Boolean known(long t) {
        Boolean b = state(t);
        return b == null && first() ? Boolean.FALSE : b;
    }

    /** 自学的开关可能只在切换时发一次。一直没有新读数，就不拿旧的「开」维持双闪音。 */
    boolean recent(long t) { return t >= lastAt && t - lastAt <= 90000; }

    /** 头一个读数就算一次动作：只在发生时才打一行的日志。属性和反复打印的，头一个是原来的样子 */
    boolean first() { return !steady && !key.startsWith("prop:") && !"screen".equals(key); }

    /** 停了的时候没有一行告诉我们，得自己接着看 */
    boolean live(long t) {
        for (long x : lit) if (hold > 0 && x > 0 && t - x < hold + 400) return true;
        return false;
    }

    void forget() {
        Arrays.fill(last, null);
        Arrays.fill(lit, 0);
        is = null;
    }

    // ---------------------------------------------------------------- 几个信号合起来看

    /** 左右两边都学过：一起亮够久就是双闪 */
    static boolean both(Sig l, Sig r, long t) {
        return yes(l, t) && yes(r, t) && t - Math.max(l.since[0], r.since[0]) >= SignalMatch.HAZARD_MS;
    }

    /**
     * 往哪边打：0 没打，1 右转，2 左转。左右至少学过一边。
     * @param own 别的来源看到的，-1 不知道
     * @param hazard 双闪开着
     */
    static int turn(Sig l, Sig r, int own, boolean hazard, long t) {
        boolean a = l != null ? yes(l, t) : own == 2, b = r != null ? yes(r, t) : own == 1;
        if (hazard || a == b) return 0;
        Sig x = a ? l : r;
        if (x != null && x.hold > 0) {
            if (t - x.since[0] < 200) return 0;                                        // 两边的灯不是同一毫秒亮的，等一下另一边
            if (own < 0 && (l == null || r == null) && x.beats[0] < 3) return 0;       // 另一边没学过：锁车时两边会一起闪一两下，多看几下
        }
        return a ? 2 : 1;
    }

    static final String[][] GEARS = {{SignalMatch.REVERSE, "R"}, {"neutral", "N"}, {"drive", "D"}};

    /**
     * P / R / N / D；- 是认得出不是 P、R，说不准是哪个；空 = 没学过，或者还没听到
     * @param guess 没专门学过的 N、D，要不要从倒挡的数字往后推
     */
    static String gear(Map<String, Sig> all, long t, boolean guess) {
        String best = "";
        int sure = -1;
        for (String[] k : GEARS) {
            Sig x = all.get(k[0]);
            if (x == null || !x.heard()) continue;
            String g = k[1];
            int w = 3;
            if (!SignalMatch.isGear(x.key)) {
                if (!yes(x, t)) { g = "-"; w = 0; }                                    // 倒车影像之类：没开不等于是 P
            } else if (!x.on(x.now())) {
                /* 挨着排的能推出 N、D，不如专门学过的准 */
                g = x.now().equals(x.off) ? "P" : guess && k[1].equals("R") ? CarLog.letter(x.now(), x.on[0], x.off) : "-";
                w = g.equals("-") ? 0 : g.equals("P") ? 1 : 2;
            }
            if (w > sure) { sure = w; best = g; }
        }
        return best;
    }
}
