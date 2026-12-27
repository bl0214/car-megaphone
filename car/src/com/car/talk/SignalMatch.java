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
 * 从一段记录里认出「锁车」或「安全带」信号。
 *
 * 做法：让人锁车、等十秒、再解锁（安全带是系上、等十秒、再解开）。真正的信号会在这两个时刻各变一次，
 * 变过去又变回来；其它信号要么不变，要么一直在变，要么只变一次。
 * 纯计算，可以单独测试。
 */
final class SignalMatch {
    /** 找哪一种信号 */
    static final String LOCK = "lock", BELT = "belt";

    static final class Ev {
        final long t; final String key, val;
        Ev(long t, String key, String val) { this.t = t; this.key = key; this.val = val; }
    }

    /** lock、unlock 是前后两个动作时的值；找安全带时就是系上、解开 */
    static final class Hit {
        String key, lock, unlock;
        long lockAt, gapMs;
        int changes;
        /** 这种日志总共出现了几次；一直在重复打印的，刚连上时读到的第一句不算事件 */
        int seen;
        double score;
    }

    private SignalMatch() { }

    static List<Hit> rank(List<Ev> evs, String topic) {
        Map<String, List<Ev>> by = new HashMap<String, List<Ev>>();
        Map<String, List<Ev>> logs = new HashMap<String, List<Ev>>();
        for (Ev e : evs) {
            if (!e.key.startsWith("log:")) { put(by, e, true); continue; }
            put(logs, e, false);
            /* 日志里常带流水号，每行都不同；拆开一个数一个数地看，才认得出 0/1 的那个 */
            String[] n = e.val.split(",");
            for (int i = 0; i < n.length && i < 8; i++) put(by, new Ev(Math.max(1, e.t), e.key + "@" + i, n[i]), true);
        }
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
            List<Ev> raw = logs.get(best.key.substring(0, Math.max(0, best.key.lastIndexOf('@'))));
            if (raw != null) best.seen = raw.size();
            out.add(best);
        }
        Collections.sort(out, BEST);
        /* 同一句日志里只留最像的那个数，别让人在流水号里挑 */
        List<Hit> top = new ArrayList<Hit>();
        java.util.Set<String> seen = new java.util.HashSet<String>();
        for (Hit h : out) if (top.size() < 6 && seen.add(h.key.replaceFirst("@\\d+$", ""))) top.add(h);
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
            String x = a.key.toLowerCase(), y = b.key.toLowerCase();
            boolean twin = false;
            for (String w : BELT.equals(topic) ? new String[]{"buckle", "fasten"} : new String[]{"lock"}) twin |= !x.contains("un" + w) && x.contains(w) && y.contains("un" + w);
            Hit h = new Hit();
            h.key = a.key + "||" + b.key.substring(4);
            h.lock = "锁车";
            h.unlock = "解锁";
            h.lockAt = a.t;
            h.gapMs = gap;
            h.changes = 2;
            h.score = 25 - Math.abs(gap - 10000) / 1500.0 + (twin ? 60 : 0) + hint(a.key, topic) / 2;
            if (h.score > 20) out.add(h);
        }
        Collections.sort(out, BEST);
        return out.size() > 2 ? new ArrayList<Hit>(out.subList(0, 2)) : out;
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

    /** clock、block 里也有 lock，不算 */
    private static final Pattern LOCKS = Pattern.compile("(?<![cb])lock");

    private static double hint(String key, String topic) {
        String k = key.toLowerCase();
        boolean belt = BELT.equals(topic);
        if (k.startsWith(belt ? "prop:15200b82" : "prop:16200b02")) return 60;      // 标准的安全带、车门锁属性
        double s = k.startsWith("prop:") ? 15 : k.startsWith("set:") ? 8 : 0;
        if (belt) return s + (k.contains("belt") || k.contains("buckle") ? 30 : k.contains("seat") || k.contains("sbr") ? 12 : 0);
        return s + (LOCKS.matcher(k).find() ? 30 : k.contains("door") ? 12 : 0);
    }

    private static final String LOCK_WORDS = "(?<![cb])lock|door|shut|chime|avas|welcome|remote|key|sleep|wake|peps|fob|bcm|theft|alarm|(?<![a-z])rke";
    private static final String BELT_WORDS = "belt|buckle|fasten|seat|sbr|srs|airbag|restraint|telltale|tell_tale|chime|bcm";
    private static final Pattern ABOUT_LOCK = Pattern.compile(LOCK_WORDS, Pattern.CASE_INSENSITIVE), ABOUT_BELT = Pattern.compile(BELT_WORDS, Pattern.CASE_INSENSITIVE),
            ABOUT_ANY = Pattern.compile(LOCK_WORDS + "|" + BELT_WORDS, Pattern.CASE_INSENSITIVE);
    /** 时间 来源.进程号 缓冲区 内容（QNX slog2info 的格式；星号只表示这条最旧，不能算进内容） */
    private static final Pattern LOG = Pattern.compile("^\\s*\\S+\\s+\\d+\\s+[\\d:.]+\\s+(\\S+)\\.\\d+\\s+(\\S+?)\\*?\\s+(.*)$");
    private static final Pattern NUM = Pattern.compile("0x[0-9a-fA-F]+|\\d+");

    /** 这行日志像不像和要找的有关。topic 空 = 两种都算 */
    static boolean about(String line, String topic) {
        return (LOCK.equals(topic) ? ABOUT_LOCK : BELT.equals(topic) ? ABOUT_BELT : ABOUT_ANY).matcher(line).find();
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
            String s = one.replaceFirst("^\\S+ \\S+ # ", "").replaceAll("[#=:,*]+", " ").replaceAll("\\s+", " ").trim();
            sb.append(sb.length() > 0 ? " / " : "").append(s.length() > 32 ? s.substring(0, 31) + "…" : s);
        }
        return sb.toString();
    }
}
