package com.car.talk;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 从一段记录里认出「锁车」「安全带」「倒挡」的信号。
 *
 * 做法：用声音提示着做两遍，锁车、解锁、再锁车、再解锁（安全带是系上、解开，倒挡是挂上、挂回 P）。
 * 真正的信号每做一步变一次，两遍的值一样；一直在跳的读数碰巧对上四次的机会很小。
 * 只做了一遍的，就找「变过去又变回来」的那一个，没那么准。
 * 纯计算，可以单独测试。
 */
final class SignalMatch {
    /** 找哪一种信号 */
    static final String LOCK = "lock", BELT = "belt", REVERSE = "reverse";

    static final class Ev {
        final long t; final String key, val;
        Ev(long t, String key, String val) { this.t = t; this.key = key; this.val = val; }
    }

    /** lock、unlock 是前后两个动作时的值；找安全带时就是系上、解开，找倒挡时是挂上、挂回 P */
    static final class Hit {
        String key, lock, unlock;
        long lockAt, gapMs;
        int changes;
        /** 这种日志总共出现了几次；一直在重复打印的，刚连上时读到的第一句不算事件 */
        int seen;
        double score;
    }

    private SignalMatch() { }

    /**
     * 按提示做了两遍的记录。
     * @param cue 四次提示和收尾的时刻，和 Ev.t 用同一个钟
     */
    static List<Hit> match(List<Ev> evs, String topic, long[] cue) {
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Hit> out = new ArrayList<Hit>();
        for (Map.Entry<String, List<Ev>> en : by.entrySet()) {
            String[] v = new String[4];
            int moves = 0;
            for (Ev e : en.getValue()) {
                if (e.t >= cue[0]) moves++;
                for (int w = 0; w < 4; w++) if (e.t < cue[w + 1]) v[w] = e.val;       // 每一步结束时的样子
            }
            /* 开始时就已经锁着的话，第一步没有动静 */
            if (v[1] == null || !v[1].equals(v[3]) || v[2].equals(v[3]) || v[0] != null && !v[0].equals(v[2])) continue;
            Hit h = new Hit();
            h.key = en.getKey();
            h.lock = v[2];
            h.unlock = v[3];
            h.lockAt = cue[2];
            h.gapMs = cue[3] - cue[2];
            h.changes = moves;
            h.score = 100 - 6.0 * Math.max(0, moves - 4) + hint(h.key, topic) - (v[0] == null ? 10 : 0) - (counts(h.lock, h.unlock) ? 40 : 0);
            List<Ev> raw = logs.get(line(h.key));
            if (raw != null) h.seen = raw.size();
            if (h.score > 50) out.add(h);
        }
        /* 两个动作各打一句不同的：一句只在第 1、3 步出现，另一句只在第 2、4 步出现 */
        List<Ev> one = new ArrayList<Ev>(), two = new ArrayList<Ev>();
        for (List<Ev> l : logs.values()) {
            int in = 0;
            for (Ev e : l) for (int w = 0; w < 4; w++) in |= e.t < cue[0] ? 16 : e.t >= cue[w] && e.t < cue[w + 1] ? 1 << w : 0;
            if (in == 5) one.add(l.get(0));
            if (in == 10) two.add(l.get(0));
        }
        List<Hit> couples = new ArrayList<Hit>();
        for (Ev a : one) for (Ev b : two) {
            Hit h = couple(a, b, topic);
            h.score = 70 + (hint(a.key, topic) + hint(b.key, topic)) / 2 + (twins(a.key, b.key, topic) ? 25 : 0);
            couples.add(h);
        }
        Collections.sort(couples, BEST);
        out.addAll(couples.size() > 2 ? couples.subList(0, 2) : couples);
        return best(out);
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

    static List<Hit> rank(List<Ev> evs, String topic) {
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>(), logs = new HashMap<String, List<Ev>>();
        spread(evs, by, logs);
        List<Hit> out = pairs(logs, topic);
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
                            + (back ? 25 : 0) + hint(en.getKey(), topic) - (counts(a.val, b.val) ? 60 : 0);
                    if (best == null || s > best.score) {
                        best = new Hit();
                        best.key = en.getKey();
                        best.lock = a.val;
                        best.unlock = b.val;
                        best.lockAt = a.t;
                        best.gapMs = gap;
                        best.changes = moves;
                        best.score = s;
                    }
                }
            }
            if (best == null || best.score <= 20) continue;
            List<Ev> raw = logs.get(line(best.key));
            if (raw != null) best.seen = raw.size();
            out.add(best);
        }
        return best(out);
    }

    /** 去掉「第几个数」，剩下的是哪一句日志 */
    private static String line(String key) { return key.replaceFirst("@\\d+$", ""); }

    private static List<Hit> best(List<Hit> out) {
        Collections.sort(out, BEST);
        /* 同一句日志里只留最像的那个数，别让人在流水号里挑 */
        List<Hit> top = new ArrayList<Hit>();
        java.util.Set<String> seen = new java.util.HashSet<String>();
        for (Hit h : out) if (top.size() < 6 && seen.add(line(h.key))) top.add(h);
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

    /** 前后两个动作各打一句不同的日志（「locked」/「unlocked」）：两句配成一对，值记作「锁车」「解锁」 */
    private static List<Hit> pairs(Map<String, List<Ev>> logs, String topic) {
        List<Ev> once = new ArrayList<Ev>();
        for (List<Ev> l : logs.values()) {
            Ev a = l.get(0), z = l.get(l.size() - 1);
            if (z.t - a.t < 1500 && l.size() <= 4) once.add(a);
        }
        List<Hit> out = new ArrayList<Hit>();
        for (Ev a : once) for (Ev b : once) {
            long gap = b.t - a.t;
            if (gap < 3000 || gap > 90000) continue;
            Hit h = couple(a, b, topic);
            h.score = 25 - Math.abs(gap - 10000) / 1500.0 + (twins(a.key, b.key, topic) ? 60 : 0) + hint(a.key, topic) / 2;
            if (h.score > 20) out.add(h);
        }
        Collections.sort(out, BEST);
        return out.size() > 2 ? new ArrayList<Hit>(out.subList(0, 2)) : out;
    }

    private static Hit couple(Ev a, Ev b, String topic) {
        Hit h = new Hit();
        h.key = a.key + "||" + b.key.substring(4);
        h.lock = "锁车";
        h.unlock = "解锁";
        h.lockAt = a.t;
        h.gapMs = b.t - a.t;
        h.changes = 2;
        return h;
    }

    /** 「locked」和「unlocked」、「enter reverse」和「exit reverse」这样的一对 */
    private static boolean twins(String a, String b, String topic) {
        String x = a.toLowerCase(), y = b.toLowerCase();
        for (String w : BELT.equals(topic) ? new String[]{"buckle", "fasten"} : new String[]{"lock"}) if (!x.contains("un" + w) && x.contains(w) && y.contains("un" + w)) return true;
        return REVERSE.equals(topic) && Pattern.compile("enter|start|open|show").matcher(x).find() && Pattern.compile("exit|stop|close|hide|leave").matcher(y).find();
    }

    /**
     * 一行日志对某个已识别的信号来说是什么值；和它无关返回 null。
     * @param key log:样子@第几个数，或 log:锁车那句||解锁那句
     */
    static String logValue(String key, String[] line) {
        String k = key.substring(4);
        int bar = k.indexOf("||");
        if (bar >= 0) return line[0].equals(k.substring(0, bar)) ? "锁车" : line[0].equals(k.substring(bar + 2)) ? "解锁" : null;
        int at = k.lastIndexOf('@');
        if (at < 0 || !line[0].equals(k.substring(0, at))) return null;
        String[] n = line[1].split(",");
        int i = Integer.parseInt(k.substring(at + 1));
        return i < n.length ? n[i] : null;
    }

    private static final Comparator<Hit> BEST = new Comparator<Hit>() {
        @Override public int compare(Hit a, Hit b) { return Double.compare(b.score, a.score); }
    };

    /** 一看就是它的字、沾点边的字。clock、block 里也有 lock，不算 */
    private static final Pattern[] LOCKS = {Pattern.compile("(?<![cb])lock"), Pattern.compile("door")},
            BELTS = {Pattern.compile("belt|buckle|seatwarn"), Pattern.compile("seat|sbr")},
            GEARS = {Pattern.compile("gear|prnd|shi?ft|lvr|lever|reverse"), Pattern.compile("rvs|rvc|avm|camera")};
    /** 名字里写着「上一次的」 */
    private static final Pattern OLD = Pattern.compile("(?<![a-z])(m_|pre|old|last)");

    private static double hint(String key, String topic) {
        String k = key.toLowerCase();
        boolean belt = BELT.equals(topic), gear = REVERSE.equals(topic);
        if (k.startsWith(belt ? "prop:15200b82" : gear ? "prop:1140040" : "prop:16200b02")) return 60;      // 标准的安全带、挡位、车门锁属性
        Pattern[] w = belt ? BELTS : gear ? GEARS : LOCKS;
        double s = k.startsWith("prop:") ? 15 : k.startsWith("set:") ? 8 : 0;
        s += w[0].matcher(k).find() ? 30 : w[1].matcher(k).find() ? 12 : 0;
        /* 一句日志里有好几个数，看紧挨着它前面写的是什么 */
        String near = near(k);
        return s + (w[0].matcher(near).find() ? 15 : 0) - (OLD.matcher(near).find() ? 12 : 0);
    }

    /** 日志信号的那个数字前面写的字：log:… gear:#, speed:#@3 的第 3 个数前面是 gear: */
    static String near(String key) {
        int at = key.lastIndexOf('@');
        if (!key.startsWith("log:") || at < 0) return "";
        String[] part = key.substring(0, at).split("#", -1);
        int i = Integer.parseInt(key.substring(at + 1));
        return i < part.length - 1 ? part[i] : "";
    }
    /** 这个信号直接就是挡位的数字，不是「倒车影像开了」之类 */
    static boolean isGear(String key) { return key.startsWith("prop:1140040") || Pattern.compile("gear|prnd|shi?ft|lvr|lever").matcher(near(key).toLowerCase()).find(); }

    /** 刷屏的：加速度、总线心跳、连不上的调试服务 */
    private static final Pattern SPAM = Pattern.compile("VehLgtAccel|onBroadcast msg_code|feedbackSignalStatus|cmd_mutex|QPST|connect(?: ret)? error");
    /** 我们自己放声音、听日志弄出来的动静，和车的状态无关 */
    private static final Pattern OURS = Pattern.compile("-ONLINE-|warnchime|AudioEngine|ExtAudioDriver|slog2info|telnetd|(?<![a-z])wave(?![a-z])|(?<![a-z])ftp");
    static boolean spam(String line) { return SPAM.matcher(line).find(); }
    static boolean noise(String line) { return spam(line) || OURS.matcher(line).find(); }

    /** 时间 来源.进程号 缓冲区 内容（QNX slog2info 的格式；星号只表示这条最旧，不能算进内容） */
    private static final Pattern LOG = Pattern.compile("^\\s*\\S+\\s+\\d+\\s+[\\d:.]+\\s+(\\S+?)\\.\\d+\\S*\\s+(\\S+?)\\*?\\s+(.*)$");
    private static final Pattern NUM = Pattern.compile("0x[0-9a-fA-F]+|\\d+");

    /**
     * 日志行拆成「去掉数字的样子」和「其中的数字」，数字变了才算信号变了。
     * 样子的第一个词是日志来源，原样留着，之后可以只听它的；认不出来源时写成 -。
     */
    static String[] splitLog(String line) {
        Matcher h = LOG.matcher(line);
        String from = "-", s;
        if (h.matches()) { from = h.group(1); s = h.group(2) + " " + h.group(3); }
        else s = line.replaceFirst("^\\s*(\\S+\\s+\\d+\\s+[\\d:.]+|[\\d:./T-]+(\\s+[\\d:.]+)?)\\s+", "");
        s = s.replaceAll("\\s+", " ").trim();
        StringBuilder num = new StringBuilder();
        Matcher m = NUM.matcher(s);
        while (m.find()) { if (num.length() > 0) num.append(','); num.append(m.group()); }
        String k = from + " " + NUM.matcher(s).replaceAll("#");
        return new String[]{k.length() > 120 ? k.substring(0, 120) : k, num.toString()};
    }

    /** 这些日志信号来自哪几个程序，逗号隔开；有一个名字不规矩就返回空，表示全听 */
    static String logSource(String... keys) {
        StringBuilder sb = new StringBuilder();
        for (String key : keys) if (key.startsWith("log:")) for (String one : key.substring(4).split("\\|\\|")) {
            String s = one.substring(0, Math.max(0, one.indexOf(' ')));
            if (!s.matches("[A-Za-z0-9_.-]{2,64}")) return "";
            if (("," + sb + ",").contains("," + s + ",")) continue;
            sb.append(sb.length() > 0 ? "," : "").append(s);
        }
        return sb.toString();
    }

    /** 给人看的日志名：去掉来源、缓冲区和数字，只留内容里的字 */
    static String logText(String key) {
        StringBuilder sb = new StringBuilder();
        for (String one : key.substring(4).replaceFirst("@\\d+$", "").split("\\|\\|")) {
            String s = one.replaceFirst("^\\S+ \\S+ # ", "").replaceFirst("^(\\[[^\\]]*\\])+", "").replaceAll("[#=:,*]+", " ").replaceAll("\\s+", " ").trim();
            sb.append(sb.length() > 0 ? " / " : "").append(s.length() > 32 ? s.substring(0, 31) + "…" : s);
        }
        return sb.toString();
    }
}
