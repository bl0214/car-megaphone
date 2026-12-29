package com.car.talk;

import org.json.JSONArray;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 歌词：歌旁边同名的 .lrc，没有就看歌曲文件里带没带（MP3、FLAC、M4A）。
 * 带时间的跟着歌走，不带时间的整篇给人看。
 */
final class Lyrics {
    /** 歌词文件、歌里带的歌词最多这么大；最多这么多行 */
    static final int MOST = 512 * 1024, LINES = 1000;
    private static final Pattern TIME = Pattern.compile("\\[(\\d{1,3}):(\\d{1,2})(?:[.:](\\d{1,3}))?\\]"), WORD = Pattern.compile("<\\d{1,3}:\\d{1,2}(?:[.:]\\d{1,3})?>"),
            TAG = Pattern.compile("^\\[([a-zA-Z#]+)\\s*:([^\\]]*)\\]\\s*$");

    /** 每一行从多少毫秒开始唱，-1 = 没有时间 */
    final List<Integer> at = new ArrayList<Integer>();
    final List<String> text = new ArrayList<String>();
    boolean timed;

    private Lyrics() { }

    /** @return 没有歌词就是 null */
    static Lyrics of(File song) {
        try {
            File f = beside(song);
            if (f != null) { Lyrics l = parse(decode(head(f, MOST))); if (l != null) return l; }
            return parse(inside(song));
        } catch (Exception e) { return null; }
    }

    /** 歌旁边同名的 .lrc，或者放在旁边 lyrics、歌词 文件夹里的 */
    static File beside(File song) {
        String n = song.getName(), base = (n.contains(".") ? n.substring(0, n.lastIndexOf('.')) : n) + ".lrc";
        File dir = song.getParentFile();
        if (dir == null) return null;
        for (String sub : new String[]{"", "lyrics", "Lyrics", "lyric", "Lyric", "lrc", "歌词"}) {
            File f = sub.length() == 0 ? new File(dir, base) : new File(new File(dir, sub), base);
            if (f.isFile()) return f;
        }
        String[] all = dir.list();
        if (all != null) for (String s : all) if (s.equalsIgnoreCase(base)) return new File(dir, s);
        return null;
    }

    static Lyrics parse(String s) {
        if (s == null) return null;
        Lyrics l = new Lyrics();
        final List<Object[]> rows = new ArrayList<Object[]>();
        List<String> plain = new ArrayList<String>();
        int shift = 0;
        for (String row : s.replace("\u0000", "").split("\r\n|\r|\n")) {
            row = row.trim();
            Matcher t = TAG.matcher(row);
            if (t.matches()) {
                if (t.group(1).equalsIgnoreCase("offset")) try { shift = Integer.parseInt(t.group(2).trim().replace("+", "")); } catch (NumberFormatException ignore) { }
                continue;
            }
            Matcher m = TIME.matcher(row);
            List<Integer> when = new ArrayList<Integer>();
            int end = 0;
            while (m.find() && m.start() == end) {
                String f = m.group(3) == null ? "0" : m.group(3);
                when.add((Integer.parseInt(m.group(1)) * 60 + Integer.parseInt(m.group(2))) * 1000 + Integer.parseInt((f + "00").substring(0, 3)));
                end = m.end();
            }
            String words = WORD.matcher(row.substring(end)).replaceAll("").trim();
            if (when.isEmpty()) plain.add(words);
            else for (int w : when) rows.add(new Object[]{w, words});
        }
        l.timed = rows.size() > 1;
        if (l.timed) {
            Collections.sort(rows, new Comparator<Object[]>() { @Override public int compare(Object[] a, Object[] b) { return (Integer) a[0] - (Integer) b[0]; } });
            for (Object[] r : rows) {
                int w = Math.max(0, (Integer) r[0] - shift), n = l.at.size();
                /* 同一时刻的两行是原文和翻译，放在一起 */
                if (n > 0 && l.at.get(n - 1) == w && l.text.get(n - 1).length() > 0 && ((String) r[1]).length() > 0) l.text.set(n - 1, l.text.get(n - 1) + "\n" + r[1]);
                else if (n < LINES) { l.at.add(w); l.text.add((String) r[1]); }
            }
        } else for (String p : plain) if (l.text.size() < LINES && (p.length() > 0 || !l.text.isEmpty())) { l.at.add(-1); l.text.add(p); }
        for (String x : l.text) if (x.length() > 0) return l;
        return null;
    }

    JSONArray json() {
        JSONArray a = new JSONArray();
        for (int i = 0; i < text.size(); i++) a.put(new JSONArray().put(at.get(i)).put(text.get(i)));
        return a;
    }

    /** 网上下的歌词什么编码都有 */
    static String decode(byte[] b) {
        if (b.length >= 2 && (b[0] == (byte) 0xFF && b[1] == (byte) 0xFE || b[0] == (byte) 0xFE && b[1] == (byte) 0xFF)) return new String(b, StandardCharsets.UTF_16);
        int from = b.length >= 3 && b[0] == (byte) 0xEF && b[1] == (byte) 0xBB && b[2] == (byte) 0xBF ? 3 : 0;
        try { return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b, from, b.length - from)).toString(); }
        catch (CharacterCodingException e) { return new String(b, Charset.forName("GB18030")); }
    }

    private static byte[] head(File f, int most) throws IOException {
        RandomAccessFile r = new RandomAccessFile(f, "r");
        try { return cut(r, 0, Math.min(most, r.length())); } finally { r.close(); }
    }
    private static byte[] cut(RandomAccessFile r, long at, long n) throws IOException {
        byte[] b = new byte[(int) Math.max(0, Math.min(n, r.length() - at))];
        r.seek(at);
        r.readFully(b);
        return b;
    }

    // ---------------------------------------------------------------- 歌曲文件里带的

    private static String inside(File song) throws IOException {
        RandomAccessFile r = new RandomAccessFile(song, "r");
        try {
            byte[] h = cut(r, 0, 12);
            if (h.length < 12) return null;
            String m = new String(h, StandardCharsets.ISO_8859_1);
            if (m.startsWith("ID3")) return id3(r, h);
            if (m.startsWith("fLaC")) return flac(r);
            if (m.startsWith("ftyp", 4)) return mp4(r, 0, r.length(), 0);
            return null;
        } finally { r.close(); }
    }

    private static int be(byte[] b, int i, int bits) { return (b[i] & 255) << 3 * bits | (b[i + 1] & 255) << 2 * bits | (b[i + 2] & 255) << bits | b[i + 3] & 255; }
    private static int le(byte[] b, int i) { return b[i] & 255 | (b[i + 1] & 255) << 8 | (b[i + 2] & 255) << 16 | (b[i + 3] & 255) << 24; }

    private static String id3(RandomAccessFile r, byte[] h) throws IOException {
        int ver = h[3], old = ver == 2 ? 6 : 10;
        long at = 10, end = 10 + (long) be(h, 6, 7);
        if ((h[5] & 0x40) != 0 && ver > 2) { byte[] x = cut(r, 10, 4); at += ver == 4 ? be(x, 0, 7) : be(x, 0, 8) + 4; }
        while (at + old < end) {
            byte[] f = cut(r, at, old);
            if (f.length < old || f[0] == 0) return null;
            String id = new String(f, 0, ver == 2 ? 3 : 4, StandardCharsets.ISO_8859_1);
            long n = ver == 2 ? (f[3] & 255) << 16 | (f[4] & 255) << 8 | f[5] & 255 : be(f, 4, ver == 4 ? 7 : 8);
            if (n <= 0 || at + old + n > end + 10) return null;
            boolean words = id.equals("USLT") || id.equals("ULT"), any = id.equals("TXXX") || id.equals("TXX");
            if ((words || any) && n < MOST) {
                byte[] b = cut(r, at + old, n);
                if (ver != 2 && ver != 4 && (h[5] & 0x80) != 0 || ver == 4 && (f[9] & 2) != 0) b = resync(b);
                int from = words ? 4 : 1, wide = b.length > 0 && (b[0] == 1 || b[0] == 2) ? 2 : 1, e = from;
                /* 先是一段说明，零结尾，后面才是歌词 */
                while (e + wide <= b.length && (b[e] != 0 || wide == 2 && b[e + 1] != 0)) e += wide;
                String name = text(b, from, Math.min(e, b.length), b[0]);
                if (e + wide < b.length && (words || name.toUpperCase(Locale.US).contains("LYRICS"))) {
                    String s = text(b, e + wide, b.length, b[0]);
                    if (s.trim().length() > 0) return s;
                }
            }
            at += old + n;
        }
        return null;
    }
    private static byte[] resync(byte[] b) {
        byte[] o = new byte[b.length];
        int n = 0;
        for (int i = 0; i < b.length; i++) { o[n++] = b[i]; if (b[i] == (byte) 0xFF && i + 1 < b.length && b[i + 1] == 0) i++; }
        return java.util.Arrays.copyOf(o, n);
    }
    private static String text(byte[] b, int from, int to, int kind) {
        byte[] x = java.util.Arrays.copyOfRange(b, from, Math.max(from, to));
        if (kind == 1) return new String(x, x.length > 1 && (x[0] == (byte) 0xFF || x[0] == (byte) 0xFE) ? StandardCharsets.UTF_16 : StandardCharsets.UTF_16LE);
        return kind == 2 ? new String(x, StandardCharsets.UTF_16BE) : decode(x);           // 标着西文、其实是中文的很多
    }

    private static String flac(RandomAccessFile r) throws IOException {
        long at = 4;
        for (int i = 0; i < 64; i++) {
            byte[] h = cut(r, at, 4);
            if (h.length < 4) return null;
            int n = (h[1] & 255) << 16 | (h[2] & 255) << 8 | h[3] & 255;
            if ((h[0] & 127) == 4) {
                byte[] b = cut(r, at + 4, n);
                int p = 4 + le(b, 0), many = le(b, p);
                p += 4;
                for (int k = 0; k < many && p + 4 <= b.length; k++) {
                    int len = le(b, p);
                    if (len < 0 || p + 4 + len > b.length) return null;
                    String s = new String(b, p + 4, len, StandardCharsets.UTF_8);
                    int eq = s.indexOf('=');
                    if (eq > 0 && s.substring(0, eq).toUpperCase(Locale.US).endsWith("LYRICS") && eq + 1 < s.length()) return s.substring(eq + 1);
                    p += 4 + len;
                }
                return null;
            }
            if (h[0] < 0) return null;
            at += 4 + n;
        }
        return null;
    }

    /** moov / udta / meta / ilst / ©lyr / data */
    private static String mp4(RandomAccessFile r, long at, long end, int deep) throws IOException {
        String[] way = {"moov", "udta", "meta", "ilst", "\u00a9lyr", "data"};
        for (int i = 0; i < 400 && at + 8 <= end; i++) {
            byte[] h = cut(r, at, 16);
            if (h.length < 8) return null;
            long n = be(h, 0, 8) & 0xFFFFFFFFL, head = 8;
            if (n == 1 && h.length == 16) { n = (be(h, 8, 8) & 0xFFFFFFFFL) << 32 | be(h, 12, 8) & 0xFFFFFFFFL; head = 16; }
            if (n == 0) n = end - at;
            if (n < head) return null;
            if (new String(h, 4, 4, StandardCharsets.ISO_8859_1).equals(way[deep])) {
                if (deep == 5) return n > 16 && n < MOST ? new String(cut(r, at + 16, n - 16), StandardCharsets.UTF_8) : null;
                return mp4(r, at + head + (deep == 2 ? 4 : 0), Math.min(end, at + n), deep + 1);
            }
            at += n;
        }
        return null;
    }
}
