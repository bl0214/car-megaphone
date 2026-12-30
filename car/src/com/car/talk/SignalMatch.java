package com.car.talk;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 从一段记录里认出某一种信号，有哪些种见 Topic。
 *
 * 做法：用声音提示着做两遍，锁车、解锁、再锁车、再解锁（左转灯是打开、关掉，倒挡是挂上、挂回 P）。
 * 真正的信号两遍都对得上；一直在跳的读数碰巧对上四次的机会很小。对得上的样子有这几种：
 *   做一步变一次，做完就不动了               门锁、挡位、电源
 *   做完第一个动作一直在闪，做完第二个就停了    转向灯、双闪
 *   两个动作各打一句不同的                    「locked」和「unlocked」
 *   只在做第一个动作的那一下打一行             有的车门、充电枪
 * 只做了一遍的，就找「变过去又变回来」的那一个，没那么准。
 * 纯计算，可以单独测试。
 *
 * 信号的写法：prop:编号:分区、set:表/名字、act:动作、screen，或者日志里的
 *   log:样子@第几个数      那个数是多少（样子里的数字都换成了 #）
 *   log:样子@*            有这么一行就算
 *   log:这句||那句         两个动作各一句
 *   一个&&另一个           两个都在才算，双闪就是左右两盏灯一起闪
 */
final class SignalMatch {
    static final String LOCK = "lock", BELT = "belt", REVERSE = "reverse";
    /** 两个动作各一句的，前后两句的值；存在设置里，不能改 */
    private static final String ONE = "锁车", TWO = "解锁";
    static final String AND = "&&";
    /** 两边的灯一起亮这么久才算双闪；锁车、解锁时也会两边一起闪一两下 */
    static final int HAZARD_MS = 2500;

    static final class Ev {
        final long t; final String key, val;
        Ev(long t, String key, String val) { this.t = t; this.key = key; this.val = val; }
    }

    static final class Hit {
        /** on、off 是两个动作做完时的值。on 可能有几个，用 | 隔开 */
        String key, on = "", off = "";
        long at, gapMs;
        int changes;
        /** 这种日志总共出现了几次；一直在重复打印的，刚连上时读到的第一句不算事件 */
        int seen;
        /** 一闪一闪的、只在发生时打一行的：最后一次看到以后，过这么久（毫秒）才算没了。0 = 等它报出另一个值 */
        int hold;
        /** 电量：读数乘以它就是百分之几 */
        double scale = 1;
        double score;
        /** 两遍都对得上，可以直接用；false = 只能列出来让人挑 */
        boolean sure;
        /** AI 说的理由；不是 AI 挑的就是空 */
        String why = "";
    }

    /** 以前的经验：确认过的好信号加分，试过不对的减分，别的动作正用着的不要 */
    interface Memory { double of(String topic, Hit h); }

    private SignalMatch() { }

    // ---------------------------------------------------------------- 按提示做了两遍的

    /**
     * @param cue 四次提示和收尾的时刻，和 Ev.t 用同一个钟
     * @param mem 可以是 null
     */
    static List<Hit> match(List<Ev> evs, String topic, long[] cue, Memory mem) {
        List<Hit> out = new ArrayList<Hit>();
        for (Hit h : all(evs, topic, cue, mem)) if (h.score > 50 && out.size() < 6) out.add(h);
        return out;
    }

    /** 沾得上边的全列出来，像的在前。同一句日志只留最像的那个数，别让人在流水号里挑 */
    static List<Hit> all(List<Ev> evs, String topic, long[] cue, Memory mem) {
        Topic t = Topic.of(topic);
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Hit> out = new ArrayList<Hit>();
        for (Map.Entry<String, List<Ev>> en : by.entrySet()) {
            String k = en.getKey();
            List<Ev> raw = logs.get(line(k));
            Hit h = steps(en.getValue(), cue, Topic.glass(topic) || topic.equals("trunk"));
            /* 闪着的灯，每一步结束时正好亮着还是灭着是碰运气的，不能按「变一次」算 */
            Hit b = h != null && h.changes <= 8 ? null : beats(raw == null ? en.getValue() : raw, raw == null ? -2 : Integer.parseInt(k.substring(k.lastIndexOf('@') + 1)), en.getValue(), t, cue);
            if (b != null || h != null) add(out, b != null ? b : h, k, raw, t);
        }
        /* 只在第 1、3 步出现的，和只在第 2、4 步出现的 */
        List<Ev> one = new ArrayList<Ev>(), two = new ArrayList<Ev>();
        for (Map.Entry<String, List<Ev>> en : logs.entrySet()) {
            List<Ev> l = en.getValue();
            int in = 0;
            for (Ev e : l) for (int w = 0; w < 4; w++) in |= e.t < cue[0] ? 16 : e.t >= cue[w] && e.t < cue[w + 1] ? 1 << w : 0;
            if (in == 5) one.add(l.get(0));
            if (in == 10) two.add(l.get(0));
            Hit h = beats(l, -1, l, t, cue);
            if (h == null && in == 5 && t.once() && l.size() <= 6) {
                h = new Hit();
                h.on = "*";
                h.hold = 3000;
                h.changes = l.size();
                h.sure = true;
                h.score = 35;                  // 只说「发生了」：名字得像，才自己用上
            }
            if (h != null) add(out, h, en.getKey() + "@*", l, t);
        }
        List<Hit> couples = new ArrayList<Hit>();
        for (Ev a : one) for (Ev b : two) {
            if (!mates(a.key, b.key, t)) continue;
            Hit h = couple(a, b);
            h.score = 70 + (hint(a.key, t) + hint(b.key, t)) / 2 + (twins(a.key, b.key, t) ? 25 : 0);
            couples.add(h);
        }
        Collections.sort(couples, BEST);
        out.addAll(couples.size() > 2 ? couples.subList(0, 2) : couples);
        if (t.id.equals("hazard")) both(out);
        for (Hit h : out) {
            h.at = cue[2];
            h.gapMs = cue[3] - cue[2];
            if (mem != null) h.score += mem.of(topic, h);
            h.sure &= h.score >= 70;
        }
        return best(out);
    }

    private static void add(List<Hit> out, Hit h, String key, List<Ev> raw, Topic t) {
        h.key = key;
        h.score += hint(key, t);
        if (raw != null) h.seen = raw.size();
        out.add(h);
    }

    /**
     * 做一步变一次，做完就不动了
     * @param slides 车窗、电动后备箱报的可能是开到哪里，一路在变：看它来回了几趟，不看变了几次；两回开得不一样大也行
     */
    private static Hit steps(List<Ev> l, long[] cue, boolean slides) {
        String[] v = new String[4];
        int moves = 0, runs = slides ? runs(l, cue[0]) : -1;
        for (Ev e : l) {
            if (e.t >= cue[0]) moves++;
            for (int w = 0; w < 4; w++) if (e.t < cue[w + 1]) v[w] = e.val;       // 每一步结束时的样子
        }
        if (v[1] == null || !v[1].equals(v[3]) || v[2].equals(v[3])) return null;
        Hit h = new Hit();
        h.on = v[2];
        h.off = v[3];
        h.changes = moves;
        h.sure = true;
        if (runs >= 0) h.changes = runs;
        h.score = 100 - 6.0 * Math.max(0, h.changes - 4) - (runs < 0 && counts(h.on, h.off) ? 40 : 0);
        if (runs >= 0 && v[0] != null && !v[0].equals(v[3])) { if (!v[0].equals(v[2])) h.on = v[0] + "|" + v[2]; }
        else if (v[0] == null) h.score -= 10;      // 开始时就已经锁着的话，第一步没有动静
        else if (v[0].equals(v[3])) {              // 第一遍没看到动静，只有一遍作数：名字得像
            h.score -= 65;
            h.sure = false;
        } else if (!v[0].equals(v[2])) {           // 两遍的数不一样：遥控锁的是 2，按键锁的是 3。也得名字像
            h.on = v[0] + "|" + v[2];
            h.score -= 65;
        }
        return h;
    }

    /** 从 from 起，数值来回了几趟：升到底算一趟，降到底又算一趟。有不是数字的返回 -1 */
    private static int runs(List<Ev> l, long from) {
        int n = 0, way = 0;
        double was = Double.NaN;
        for (Ev e : l) {
            double x;
            try { x = e.val.startsWith("0x") ? Long.decode(e.val) : Double.parseDouble(e.val); } catch (NumberFormatException bad) { return -1; }
            int to = e.t >= from && x != was && was == was ? x > was ? 1 : -1 : 0;
            if (to != 0 && to != way) { n++; way = to; }
            was = x;
        }
        return n;
    }

    /**
     * 做完第一个动作一直在闪，做完第二个就停了。
     * @param at 第几个数；-1 = 有这么一行就算，-2 = 不是日志
     */
    private static Hit beats(List<Ev> raw, int at, List<Ev> moves, Topic t, long[] cue) {
        String rest = null;
        Set<String> seen = new LinkedHashSet<String>();
        if (at == -1) seen.add("*");
        else {
            for (Ev e : moves) if (e.t < cue[4]) rest = e.val;             // 收尾时灯是灭的，那个值就是灭
            for (Ev e : raw) if (e.t >= cue[0] && e.t < cue[1] && seen.size() < 6) seen.add(value(e, at));
        }
        for (String x : seen) {
            if (x == null || x.equals(rest)) continue;
            int hold = beat(raw, at, x, cue);
            if (hold < 0) continue;
            Hit h = new Hit();
            h.on = x;
            h.off = rest == null ? "" : rest;
            h.hold = hold;
            h.changes = moves.size();
            h.sure = true;
            h.score = (t.blinks ? 90 : 55) - (at == -1 ? 5 : 0) - (at >= 0 && counts(x, "0") ? 40 : 0);
            return h;
        }
        return null;
    }

    private static String value(Ev e, int at) {
        if (at == -1) return "*";
        if (at == -2) return e.val;
        String[] n = e.val.split(",");
        return at < n.length ? n[at] : null;
    }

    /** x 是不是在第 1、3 步里一直有，第 2、4 步做完就没有了。@return 隔多久没出现就算停了，-1 = 不是这样 */
    private static int beat(List<Ev> raw, int at, String x, long[] cue) {
        int[] n = new int[4];
        long[] last = new long[4];
        long gap = 0;
        for (Ev e : raw) {
            if (!x.equals(value(e, at))) continue;
            if (e.t >= cue[0] - 1500 && e.t < cue[0]) return -1;           // 还没让他打开就在闪
            for (int w = 0; w < 4; w++) {
                if (e.t < cue[w] || e.t >= cue[w + 1]) continue;
                if (w % 2 == 1 && e.t >= cue[w + 1] - 3000) return -1;     // 关掉以后还在闪
                if (w % 2 == 0 && n[w] > 0) gap = Math.max(gap, e.t - last[w]);
                n[w]++;
                last[w] = e.t;
            }
        }
        for (int w = 0; w < 4; w += 2) if (n[w] < 3 || cue[w + 1] - last[w] > Math.max(2500, gap * 2)) return -1;
        return (int) Math.min(4000, Math.max(1200, gap * 2));
    }

    /** 双闪：没有哪一行直接写着双闪的话，就看左右两盏灯是不是一起在闪。只看一盏的话，打转向灯也会当成双闪 */
    private static void both(List<Hit> out) {
        Hit l = null, r = null, a = null, b = null;
        for (Hit h : out) {
            if (h.key.contains("||")) continue;
            String s = says(h.key);
            boolean left = Topic.LEFT.matcher(s).find(), right = Topic.RIGHT.matcher(s).find();
            if (left && !right && (l == null || h.score > l.score)) l = h;
            if (right && !left && (r == null || h.score > r.score)) r = h;
            /* 名字里分不出左右的：最像的两盏 */
            if (h.hold == 0 || left || right || !Topic.of("hazard").near.matcher(h.key.toLowerCase()).find()) continue;
            if (a == null || h.score > a.score) { b = a; a = h; }
            else if (b == null || h.score > b.score) b = h;
        }
        if (l == null || r == null || l.hold > 0 != r.hold > 0) { l = a; r = b; }
        if (l == null || r == null) return;
        Hit h = new Hit();
        h.key = l.key + AND + r.key;
        h.on = l.on + AND + r.on;
        h.off = l.off + AND + r.off;
        h.hold = Math.max(l.hold, r.hold);
        h.changes = l.changes;
        h.seen = l.seen;
        h.sure = l.sure && r.sure;
        h.score = Math.max(l.score, r.score) + 40;
        out.add(h);
    }

    /** 每种读数按先后排好；日志里的数字一个个拆开看 */
    private static void spread(List<Ev> evs, Map<String, List<Ev>> by, Map<String, List<Ev>> logs) {
        for (Ev e : evs) {
            if (!e.key.startsWith("log:")) { put(by, e, true); continue; }
            put(logs, e, false);
            /* 日志里常带流水号，每行都不同；拆开一个数一个数地看，才认得出 0/1 的那个 */
            String[] n = e.val.split(",");
            for (int i = 0; i < n.length && i < 8; i++) put(by, new Ev(Math.max(1, e.t), e.key + "@" + i, n[i]), true);
        }
    }

    // ---------------------------------------------------------------- 没做完两遍的

    static List<Hit> rank(List<Ev> evs, String topic, Memory mem) {
        Topic t = Topic.of(topic);
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Hit> out = pairs(logs, t);
        for (Map.Entry<String, List<Ev>> en : by.entrySet()) {
            Hit best = null;
            List<Ev> l = en.getValue();
            /* 一开始就有的读数（t=0）是「没锁」时的样子，不算变化 */
            int moves = 0;
            for (Ev e : l) if (e.t > 0) moves++;
            for (int i = 0; i < l.size(); i++) {
                Ev a = l.get(i);
                if (a.t <= 0) continue;
                for (int j = i + 1; j < l.size(); j++) {
                    Ev b = l.get(j);
                    long gap = b.t - a.t;
                    if (gap < 3000 || gap > 90000 || a.val.equals(b.val)) continue;
                    boolean back = i > 0 && l.get(i - 1).val.equals(b.val);
                    double s = 60 - 7.0 * Math.max(0, moves - 2) - Math.abs(gap - 10000) / 1500.0
                            + (back ? 25 : 0) + hint(en.getKey(), t) - (counts(a.val, b.val) ? 60 : 0);
                    if (best == null || s > best.score) {
                        best = new Hit();
                        best.key = en.getKey();
                        best.on = a.val;
                        best.off = b.val;
                        best.at = a.t;
                        best.gapMs = gap;
                        best.changes = moves;
                        best.score = s;
                    }
                }
            }
            if (best == null) continue;
            List<Ev> raw = logs.get(line(best.key));
            if (raw != null) best.seen = raw.size();
            out.add(best);
        }
        List<Hit> top = new ArrayList<Hit>();
        for (Hit h : out) if (mem != null) h.score += mem.of(topic, h);
        for (Hit h : best(out)) if (h.score > 20 && top.size() < 6) top.add(h);
        return top;
    }

    /** 去掉「第几个数」，剩下的是哪一句日志 */
    private static String line(String key) { return key.replaceFirst("@(\\d+|\\*)$", ""); }

    private static List<Hit> best(List<Hit> out) {
        Collections.sort(out, BEST);
        List<Hit> top = new ArrayList<Hit>();
        Set<String> seen = new HashSet<String>();
        for (Hit h : out) if (seen.add(line(h.key))) top.add(h);
        return top;
    }

    private static void put(Map<String, List<Ev>> m, Ev e, boolean changesOnly) {
        List<Ev> l = m.get(e.key);
        if (l == null) m.put(e.key, l = new ArrayList<Ev>());
        if (!changesOnly || l.isEmpty() || !l.get(l.size() - 1).val.equals(e.val)) l.add(e);
    }

    /** 大于 9 的数字变了，多半是流水号、时间或编号，不是开关状态 */
    private static boolean counts(String a, String b) {
        try { return Math.max(Long.decode(a), Long.decode(b)) > 9; }
        catch (NumberFormatException e) { return false; }
    }

    /** 前后两个动作各打一句不同的日志（「locked」/「unlocked」）：两句配成一对 */
    private static List<Hit> pairs(Map<String, List<Ev>> logs, Topic t) {
        List<Ev> once = new ArrayList<Ev>();
        for (List<Ev> l : logs.values()) {
            Ev a = l.get(0), z = l.get(l.size() - 1);
            if (z.t - a.t < 1500 && l.size() <= 4) once.add(a);
        }
        List<Hit> out = new ArrayList<Hit>();
        for (Ev a : once) for (Ev b : once) {
            long gap = b.t - a.t;
            if (gap < 3000 || gap > 90000 || !mates(a.key, b.key, t)) continue;
            Hit h = couple(a, b);
            h.sure = false;                    // 只做了一遍，不替人做主
            h.score = 25 - Math.abs(gap - 10000) / 1500.0 + (twins(a.key, b.key, t) ? 60 : 0) + hint(a.key, t) / 2;
            if (h.score > 20) out.add(h);
        }
        Collections.sort(out, BEST);
        return out.size() > 2 ? new ArrayList<Hit>(out.subList(0, 2)) : out;
    }

    private static Hit couple(Ev a, Ev b) {
        Hit h = new Hit();
        h.key = a.key + "||" + b.key.substring(4);
        h.on = ONE;
        h.off = TWO;
        h.at = a.t;
        h.gapMs = b.t - a.t;
        h.changes = 2;
        h.sure = true;
        return h;
    }

    private static final Pattern START = Pattern.compile("enter|start|open|show|connect|plug|insert|(?<![a-z])on(?![a-z])"), STOP = Pattern.compile("exit|stop|clos|hide|leave|disconnect|unplug|remov|shut|(?<![a-z])off(?![a-z])");
    /** 「locked」和「unlocked」、「enter reverse」和「exit reverse」这样的一对 */
    private static boolean twins(String a, String b, Topic t) {
        String x = a.toLowerCase(), y = b.toLowerCase();
        for (String w : BELT.equals(t.id) ? new String[]{"buckle", "fasten"} : LOCK.equals(t.id) ? new String[]{"lock"} : new String[0]) if (!x.contains("un" + w) && x.contains(w) && y.contains("un" + w)) return true;
        if (LOCK.equals(t.id) || BELT.equals(t.id)) return false;
        if (!a.split(" ")[0].equals(b.split(" ")[0])) return false;          // 一个程序的开始、另一个程序的结束，不是一对
        /* 断电、通电是反着做的 */
        return t.id.equals("power") ? STOP.matcher(x).find() && START.matcher(y).find() : START.matcher(x).find() && !STOP.matcher(x).find() && STOP.matcher(y).find();
    }

    /**
     * 两句日志能不能配成一对：正好一开一关，或者名字都像。
     * 日志有几千种，没关系的两句碰巧跟提示对上是常事：心跳和总线的两句，就这么被当成过锁车、解锁。
     */
    private static boolean mates(String a, String b, Topic t) {
        return twins(a, b, t) || t.sure.matcher(a.toLowerCase()).find() && t.sure.matcher(b.toLowerCase()).find();
    }
    /** 以前凑错的一对。1.10.2 和更早的版本会自己用上，再碰到不能用 */
    static boolean odd(String topic, String key) {
        int bar = key.indexOf("||");
        return bar > 0 && !mates(key.substring(0, bar), "log:" + key.substring(bar + 2), Topic.of(topic));
    }

    // ---------------------------------------------------------------- 给 AI 挑

    /** 沾得上边的信号，一个一条 {信号, 什么时候变成多少}，像的在前；名字像、只是对不上提示的也带上 */
    static List<String[]> brief(List<Ev> evs, String topic, long[] cue, Memory mem, int max) {
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Hit> l = cue[4] > 0 && cue[3] > 0 ? all(evs, topic, cue, mem) : rank(evs, topic, mem);
        Set<String> had = new HashSet<String>();
        for (Hit h : l) for (String k : parts(h.key)) had.add(line(k));
        List<Hit> more = new ArrayList<Hit>();
        for (Map.Entry<String, List<Ev>> en : by.entrySet()) {
            int n = 0;
            for (Ev e : en.getValue()) if (e.t > 0) n++;
            if (n < (en.getKey().startsWith("log:") ? 2 : 1) || n > 60 || had.contains(line(en.getKey()))) continue;
            Hit h = new Hit();
            h.key = en.getKey();
            h.score = hint(h.key, Topic.of(topic)) - n;
            more.add(h);
        }
        l.addAll(best(more));
        List<String[]> out = new ArrayList<String[]>();
        for (Hit h : l) {
            if (out.size() >= max) break;
            if (h.key.contains(AND)) continue;             // 两盏灯各自都在单子里
            List<Ev> v = by.get(h.key);
            out.add(new String[]{h.key, v != null ? story(v) : story(logs, h.key)});
        }
        return out;
    }

    private static String story(List<Ev> l) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < l.size() && i < 9; i++) b.append(i > 0 ? " " : "").append(String.format(java.util.Locale.US, "%.1f", l.get(i).t / 1000.0)).append('=').append(l.get(i).val);
        return b.append(l.size() > 9 ? " …共变了 " + l.size() + " 次" : "").toString();
    }
    /** 有没有这一行才算数的：写出现的时刻 */
    private static String story(Map<String, List<Ev>> logs, String key) {
        StringBuilder b = new StringBuilder();
        String[] two = key.substring(4).split("\\|\\|");
        for (int i = 0; i < two.length; i++) {
            List<Ev> l = logs.get("log:" + line("log:" + two[i]).substring(4));
            if (l == null) continue;
            b.append(two.length == 1 ? "出现在" : i == 0 ? "前一句出现在" : "，后一句出现在");
            for (int j = 0; j < l.size() && j < 8; j++) b.append(' ').append(String.format(java.util.Locale.US, "%.1f", l.get(j).t / 1000.0));
            if (l.size() > 8) b.append(" …共 ").append(l.size()).append(" 次");
        }
        return b.toString();
    }

    /**
     * AI 挑的这一个，拿记录再核一遍。对得上提示的，用我们自己算的值；对不上的，至少得真的变成过 on、又变成过 off。
     * @return null = 记录里没有这回事
     */
    static Hit check(List<Ev> evs, String topic, long[] cue, Memory mem, String key, String on, String off) {
        if (cue[3] > 0) for (Hit h : all(evs, topic, cue, mem)) if (h.key.equals(key)) { h.sure = h.score > 20; return h; }
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Ev> l = by.get(key);
        if (l == null || on.length() == 0 || on.equals(off)) return null;
        Hit h = turned(l, on, off);
        if (h == null && off.length() > 0) h = turned(l, off, on);          // 两个值说反了：先出现的才是先做的那个动作
        if (h == null) return null;
        h.key = key;
        List<Ev> raw = logs.get(line(key));
        if (raw != null) h.seen = raw.size();
        return h;
    }

    /** 先变成 on、后来又变成 off。@return null = 没有过 */
    private static Hit turned(List<Ev> l, String on, String off) {
        Hit h = new Hit();
        h.on = on;
        h.off = off;
        for (Ev e : l) {
            if (e.t <= 0) continue;
            h.changes++;
            if (h.at == 0) { if (e.val.equals(on)) h.at = e.t; }
            else if (h.gapMs == 0 && e.val.equals(off)) h.gapMs = e.t - h.at;
        }
        return h.gapMs == 0 ? null : h;
    }

    // ---------------------------------------------------------------- 电量：照仪表上的数去找

    /** 仪表上写着百分之 n：哪些读数正好是它。有的报 63，有的报 632、0.63 */
    static List<Hit> number(List<Ev> evs, int n, Memory mem) {
        Topic t = Topic.of("low");
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Hit> out = new ArrayList<Hit>();
        for (Map.Entry<String, List<Ev>> en : by.entrySet()) {
            List<Ev> l = en.getValue();
            String v = last(l);
            double k = scale(v, n);
            if (k == 0) continue;
            Hit h = new Hit();
            h.on = v;
            h.scale = k;
            h.changes = l.size();
            h.score = 40 + (k == 1 ? 10 : 0) - 8.0 * Math.max(0, l.size() - 2) - (n < 10 ? 20 : 0);
            add(out, h, en.getKey(), logs.get(line(en.getKey())), t);
            if (mem != null) h.score += mem.of("low", h);
        }
        List<Hit> top = new ArrayList<Hit>();
        for (Hit h : best(out)) if (h.score > 20 && top.size() < 8) top.add(h);
        /* 名字也像、而且只有它像的，直接用 */
        if (!top.isEmpty()) top.get(0).sure = top.get(0).score >= 80 && (top.size() == 1 || top.get(0).score - top.get(1).score >= 20);
        return top;
    }

    /** 电量变过了再找一次：上次那个数对得上、这次的也对得上的，就是它。@param was 上次对得上的那些 */
    static List<Hit> again(List<Hit> l, List<String> was) {
        int n = 0;
        for (Hit h : l) if (was.contains(h.key)) { h.score += 40; n++; }
        if (n == 0) return l;
        Collections.sort(l, BEST);
        l.get(0).sure = n == 1 || l.get(0).score - l.get(1).score >= 20;
        return l;
    }

    /** 给 AI 挑电量：对得上仪表的在前，名字像的也带上。一个一条 {信号, 现在的读数} */
    static List<String[]> brief(List<Ev> evs, int n, Memory mem, int max) {
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>();
        spread(evs, by, new HashMap<String, List<Ev>>());
        List<String> keys = new ArrayList<String>();
        for (Hit h : number(evs, n, mem)) keys.add(h.key);
        List<Hit> more = new ArrayList<Hit>();
        for (String k : by.keySet()) {
            Hit h = new Hit();
            h.key = k;
            h.score = hint(k, Topic.of("low")) + (scale(last(by.get(k)), n) > 0 ? 20 : 0);
            if (h.score > 12 && !keys.contains(k)) more.add(h);
        }
        Collections.sort(more, BEST);
        for (Hit h : more) keys.add(h.key);
        List<String[]> out = new ArrayList<String[]>();
        for (String k : keys) if (out.size() < max) out.add(new String[]{k, last(by.get(k))});
        return out;
    }
    private static String last(List<Ev> l) { return l.get(l.size() - 1).val; }

    /** AI 挑的电量再核一遍：现在的读数得换算得出仪表上的数 */
    static Hit check(List<Ev> evs, int n, String key) {
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>();
        spread(evs, by, new HashMap<String, List<Ev>>());
        List<Ev> l = by.get(key);
        double k = l == null ? 0 : scale(last(l), n);
        if (k == 0) return null;
        Hit h = new Hit();
        h.key = key;
        h.on = last(l);
        h.scale = k;
        h.changes = l.size();
        return h;
    }

    /** 这个读数乘以多少等于百分之 n；对不上是 0 */
    static double scale(String v, int n) {
        double x;
        try { x = v.startsWith("0x") ? Long.decode(v) : Double.parseDouble(v); }
        catch (NumberFormatException e) { return 0; }
        if (Math.abs(x - n) < 1) return 1;
        if (n > 0 && Math.abs(x / 10 - n) < 1) return 0.1;
        if (n > 0 && Math.abs(x / 100 - n) < 1) return 0.01;
        return x > 0 && x <= 1 && v.contains(".") && Math.abs(x * 100 - n) < 1 ? 100 : 0;
    }

    /** 读数换成百分之几，不像话的是 -1 */
    static int percent(String v, double scale) {
        try {
            double x = (v.startsWith("0x") ? Long.decode(v) : Double.parseDouble(v)) * scale;
            return x >= 0 && x <= 100.5 ? (int) Math.round(Math.min(100, x)) : -1;
        } catch (NumberFormatException e) { return -1; }
    }

    // ---------------------------------------------------------------- 一行日志对上哪个信号

    /**
     * 一行日志对某个已识别的信号来说是什么值；和它无关返回 null。
     * @param key 一个信号，不带 &&
     */
    static String logValue(String key, String[] line) {
        String k = key.substring(4);
        int bar = k.indexOf("||");
        if (bar >= 0) return line[0].equals(k.substring(0, bar)) ? ONE : line[0].equals(k.substring(bar + 2)) ? TWO : null;
        int at = k.lastIndexOf('@');
        if (at < 0 || !line[0].equals(k.substring(0, at))) return null;
        if (k.endsWith("@*")) return "*";
        String[] n = line[1].split(",");
        int i = Integer.parseInt(k.substring(at + 1));
        return i < n.length ? n[i] : null;
    }
    static String[] parts(String key) { return key.split(AND); }

    private static final Comparator<Hit> BEST = new Comparator<Hit>() {
        @Override public int compare(Hit a, Hit b) { return a.score != b.score ? Double.compare(b.score, a.score) : a.key.compareTo(b.key); }
    };

    // ---------------------------------------------------------------- 名字像不像

    /** 名字里写着「上一次的」 */
    private static final Pattern OLD = Pattern.compile("(?<![a-z])(m_|pre|old|last)");

    private static double hint(String key, Topic t) {
        String k = key.toLowerCase();
        if (t.prop.matcher(k).lookingAt()) return 60;          // 标准的车门锁、安全带、挡位属性
        double s = k.startsWith("prop:") ? 15 : k.startsWith("set:") ? 8 : 0;
        boolean sure = t.sure.matcher(k).find(), by = t.near.matcher(k).find();
        s += (sure ? 30 : 0) + (by ? sure ? 6 : 12 : 0);
        /* 一句日志里有好几个数，看紧挨着它前面写的是什么 */
        String near = near(k);
        return s + (t.sure.matcher(near).find() ? 15 : 0) - (OLD.matcher(near).find() ? 20 : 0) - (t.not.matcher(says(k)).find() ? 25 : 0);
    }

    /** 说的是什么：紧挨着前面有字就看那几个字，没有就看整句 */
    private static String says(String key) {
        String k = key.toLowerCase(), near = near(k);
        return Pattern.compile("[a-z]{3}").matcher(near).find() ? near : k.startsWith("log:") ? k.replaceFirst("^log:\\S+ \\S+ ", "") : k;
    }

    /** 日志信号的那个数字前面写的字：log:… gear:#, speed:#@3 的第 3 个数前面是 gear: */
    static String near(String key) {
        int at = key.lastIndexOf('@');
        if (!key.startsWith("log:") || at < 0 || key.endsWith("*")) return "";
        String[] part = key.substring(0, at).split("#", -1);
        int i = Integer.parseInt(key.substring(at + 1));
        return i < part.length - 1 ? part[i] : "";
    }
    /** 这个信号直接就是挡位的数字，不是「倒车影像开了」之类 */
    static boolean isGear(String key) { return Topic.of(REVERSE).prop.matcher(key).lookingAt() || Pattern.compile("gear|prnd|shi?ft|lvr|lever").matcher(near(key).toLowerCase()).find(); }

    /** 刷屏的：连不上的调试服务。每款车自己的写在车型配置里 */
    private static final Pattern SPAM = Pattern.compile("cmd_mutex|QPST|connect(?: ret)? error");
    static volatile List<String> spam = Collections.emptyList();
    /** 我们自己放声音、听日志弄出来的动静，和车的状态无关 */
    private static final Pattern OURS = Pattern.compile("-ONLINE-|warnchime|AudioEngine|ExtAudioDriver|slog2info|telnetd|(?<![a-z])wave(?![a-z])|(?<![a-z])ftp");
    static boolean spam(String line) {
        for (String s : spam) if (line.contains(s)) return true;
        return SPAM.matcher(line).find();
    }
    static boolean noise(String line) { return spam(line) || OURS.matcher(line).find(); }

    /** 时间 来源.进程号 缓冲区 内容（QNX slog2info 的格式；星号只表示这条最旧，不能算进内容） */
    private static final Pattern LOG = Pattern.compile("^\\s*\\S+\\s+\\d+\\s+[\\d:.]+\\s+(\\S+?)\\.\\d+\\S*\\s+(\\S+?)\\*?\\s+(.*)$");
    private static final Pattern NUM = Pattern.compile("0x[0-9a-fA-F]+|\\d+");
    /** 长城 8155 车机的信号总线：broadcast 编号,分区 数值。一个编号一种信号，编号要原样留着 */
    private static final Pattern BUS = Pattern.compile("^(\\S+ \\d+ broadcast )(\\d+,\\d+)(?= )");
    /** 总线上的是哪个编号，不是总线信号返回空 */
    static String bus(String key) {
        Matcher m = Pattern.compile("^log:\\S+ \\S+ # broadcast (\\d+,\\d+) ").matcher(key);
        return m.find() ? m.group(1) : "";
    }

    /**
     * 日志行拆成「去掉数字的样子」和「其中的数字」，数字变了才算信号变了。
     * 样子的第一个词是日志来源，原样留着，之后可以只听它的；认不出来源时写成 -。
     */
    static String[] splitLog(String line) {
        Matcher h = LOG.matcher(line);
        String from = "-", s;
        if (h.matches()) { from = h.group(1); s = h.group(2) + " " + h.group(3); }
        else s = line.replaceFirst("^\\s*(\\S+\\s+\\d+\\s+[\\d:.]+|[\\d:./T-]+(\\s+[\\d:.]+)?)\\s+", "");
        s = s.replaceAll("\\s+", " ").replace(AND, "&").trim();
        Matcher bus = BUS.matcher(s);
        String id = bus.find() ? bus.group(2) : "";
        if (id.length() > 0) s = bus.group(1) + s.substring(bus.end());
        StringBuilder num = new StringBuilder();
        Matcher m = NUM.matcher(s);
        while (m.find()) { if (num.length() > 0) num.append(','); num.append(m.group()); }
        String k = from + " " + NUM.matcher(s).replaceAll("#");
        if (id.length() > 0) k = k.replaceFirst(" broadcast ", " broadcast " + id);
        return new String[]{k.length() > 120 ? k.substring(0, 120) : k, num.toString()};
    }

    /** 这些日志信号来自哪几个程序，逗号隔开；有一个名字不规矩就返回空，表示全听 */
    static String logSource(String... keys) {
        StringBuilder sb = new StringBuilder();
        for (String all : keys) for (String key : parts(all)) if (key.startsWith("log:")) for (String one : key.substring(4).split("\\|\\|")) {
            String s = one.substring(0, Math.max(0, one.indexOf(' ')));
            if (!s.matches("[A-Za-z0-9_.-]{2,64}")) return "";
            if (("," + sb + ",").contains("," + s + ",")) continue;
            sb.append(sb.length() > 0 ? "," : "").append(s);
        }
        return sb.toString();
    }

    /** 说不清是什么的词：单独拿来当名字没有用，带上它前面那个 */
    private static final Pattern VAGUE = Pattern.compile("(?i)val(?:ue)?|data|cur(?:rent)?|pre|now|new|old|last|state|status|sts|is|to|from|type|flag|on|off|id"), WORD = Pattern.compile("[A-Za-z_][\\w#]*");

    /** 给人看的日志名：看的是哪个数，就用它前面的那个词，像 BCM_DoorLockSts、seatWarn；没指明哪个数的，用整句 */
    static String logName(String key) {
        StringBuilder sb = new StringBuilder();
        for (String k : parts(key)) sb.append(sb.length() > 0 ? "、" : "").append(name(k));
        return sb.toString();
    }
    private static String name(String key) {
        String id = bus(key);
        if (id.length() > 0) return "信号 " + id.replaceFirst(",0$", "");
        Matcher m = Pattern.compile("(?s)log:\\S+ \\S+ (# (?:\\[[^\\]]*\\])*)(.*)@(\\d+)").matcher(key);
        if (!m.matches()) return logText(key);
        int n = Integer.parseInt(m.group(3)) - m.group(1).replaceAll("[^#]", "").length(), at = -1;
        String s = m.group(2);
        for (int i = 0; i <= n; i++) if ((at = s.indexOf('#', at + 1)) < 0) break;
        if (n < 0 || at < 0) return logText(key);
        List<String> w = new ArrayList<String>();
        for (Matcher x = WORD.matcher(s.substring(0, at)); x.find(); ) w.add(x.group().replace("#", "").replaceAll("^_+|_+$", ""));
        int last = w.size() - 1;
        if (last < 0) return logText(key);
        String a = w.get(last), b = last > 0 ? w.get(last - 1) : "";
        return !VAGUE.matcher(a).matches() || b.length() == 0 ? a : a.matches("(?i)val(?:ue)?|data") ? b : b + " " + a;
    }

    /** 日志里的字：去掉来源、缓冲区和数字 */
    static String logText(String key) {
        StringBuilder sb = new StringBuilder();
        for (String k : parts(key)) for (String one : line(k).replaceFirst("^log:", "").split("\\|\\|")) {
            String s = one.replaceFirst("^\\S+ \\S+ # ", "").replaceFirst("^(\\[[^\\]]*\\])+", "").replaceAll("[#=:,*]+", " ").replaceAll("\\s+", " ").trim();
            sb.append(sb.length() > 0 ? " / " : "").append(s.length() > 32 ? s.substring(0, 31) + "…" : s);
        }
        return sb.toString();
    }
}
