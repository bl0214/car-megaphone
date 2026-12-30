package com.car.talk.link;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/**
 * 音色包和声音包，都是 zip，车机和手机都看得懂。写法见 docs/voices.md。
 *   音色包  一个音色：voice.json，加上每句一个声音文件，文件名是那一句的编号（assets/say/index.json 里的 id）
 *   一整套  几个音色包再装进一个 zip
 *   声音包  自己录的行车语和音效：sounds.json，加上每段一个声音文件。没有 sounds.json、只有声音文件的 zip，里面的都当音效
 *
 * 文件可能是别人做的：名字、个数、大小都先核对；解开时只按编号取，包里写的路径一概不用。
 */
public final class Pack {
    public static final String VOICE = "voice", VOICES = "voices", SOUNDS = "sounds";
    private static final long MB = 1024 * 1024;
    /** 一个音色、一整个文件、包里的一段声音，最大多少 */
    public static final long ONE = 40 * MB, ALL = 600 * MB, CLIP = 40 * MB;
    /** 一整套里最多几个音色，声音包里最多几段 */
    public static final int MOST = 200, MANY = 1000;

    private static final String HEAD = "voice.json", LIST = "sounds.json";
    private static final Pattern ID = Pattern.compile("[a-z0-9][a-z0-9-]{1,31}"), SAY = Pattern.compile("(?i)([a-z0-9_]{1,40})\\.(?:ogg|oga|opus|mp3|m4a|aac|wav|flac|amr)"), TONE = Pattern.compile("(?i)(.+)\\.(?:ogg|oga|opus|mp3|m4a|aac|wav|flac|amr)");

    private Pack() { }

    /** 看过一个文件以后知道的 */
    public static final class Look {
        /** {@link #VOICE} / {@link #VOICES} / {@link #SOUNDS} / 空 = 都不是 */
        public String kind = "";
        /** 里面的音色，见 {@link #head} */
        public final List<JSONObject> voices = new ArrayList<JSONObject>();
        /** 里面有几段自己的声音 */
        public int sounds;

        /** 给人看的一句话 */
        public String text() {
            if (kind.equals(SOUNDS)) return "声音包，" + sounds + " 段";
            if (voices.isEmpty()) return "";
            return kind.equals(VOICE) ? "音色包，" + voices.get(0).optString("name") : "音色包，" + voices.size() + " 个音色";
        }
    }

    public static boolean good(String id) { return ID.matcher(id).matches(); }

    // ---------------------------------------------------------------- 看

    /** 这个文件是不是音色包、声音包。不是的话 kind 是空的，不抛错 */
    public static Look look(File f) {
        Look k = new Look();
        if (!f.isFile() || f.length() > ALL) return k;
        try (ZipFile z = new ZipFile(f)) {
            JSONObject v = head(z);
            if (v != null) { k.kind = VOICE; k.voices.add(v); return k; }
            for (ZipEntry e : inner(z)) {
                JSONObject o = peek(z, e);
                if (o != null) k.voices.add(o);
            }
            if (!k.voices.isEmpty()) { k.kind = VOICES; return k; }
            k.sounds = sounds(z).length();
            if (k.sounds > 0) k.kind = SOUNDS;
        } catch (IOException | RuntimeException e) { Log.w("Pack", f.getName() + " 看不懂: " + e); }          // 有的坏文件会抛 IllegalArgumentException
        return k;
    }

    /** @return {id, name, place 哪里的话, who 女声/男声, sex f/m, rev 第几版}，不是音色包返回 null */
    public static JSONObject head(ZipFile z) throws IOException {
        ZipEntry e = find(z, HEAD);
        if (e == null || clips(z).isEmpty()) return null;
        return clean(new String(bytes(z, e, 65536), "UTF-8"));
    }

    private static JSONObject clean(String text) {
        try {
            JSONObject o = new JSONObject(text);
            String id = o.optString("id"), name = cut(o.optString("name"), 16);
            if (!good(id) || name.length() == 0) return null;
            return new JSONObject().put("id", id).put("name", name).put("place", cut(o.optString("place", name), 10)).put("who", cut(o.optString("who"), 6)).put("sex", "m".equals(o.optString("sex")) ? "m" : "f").put("rev", o.optInt("rev"));
        } catch (JSONException e) { return null; }
    }
    /** 每一句说的是什么：编号 → 文字。没写的不在里面 */
    public static JSONObject words(ZipFile z) throws IOException {
        JSONObject r = new JSONObject();
        ZipEntry e = find(z, HEAD);
        try {
            JSONObject a = e == null ? null : new JSONObject(new String(bytes(z, e, 65536), "UTF-8")).optJSONObject("say");
            for (java.util.Iterator<String> i = a == null ? null : a.keys(); i != null && i.hasNext(); ) { String k = i.next(); if (a.optString(k).length() > 0) r.put(k, cut(a.optString(k), 60)); }
        } catch (JSONException x) { Log.w("Pack", "每句的文字看不懂: " + x); }
        return r;
    }

    private static String cut(String s, int most) {
        s = s.replaceAll("[\\x00-\\x1f<>]+", " ").trim();
        return s.length() > most ? s.substring(0, most) : s;
    }

    /** 一整套里的一个：不解开，顺着读到 voice.json 为止 */
    private static JSONObject peek(ZipFile z, ZipEntry e) throws IOException {
        try (java.util.zip.ZipInputStream in = new java.util.zip.ZipInputStream(z.getInputStream(e))) {
            int n = 0;
            for (ZipEntry x; (x = in.getNextEntry()) != null && n++ < 400; ) {
                if (x.getName().endsWith("/") || !base(x.getName()).equals(HEAD)) continue;
                return clean(new String(bytes(in, 65536), "UTF-8"));
            }
            return null;
        }
    }

    private static List<ZipEntry> inner(ZipFile z) {
        List<ZipEntry> a = new ArrayList<ZipEntry>();
        for (Enumeration<? extends ZipEntry> i = z.entries(); i.hasMoreElements() && a.size() < MOST; ) {
            ZipEntry e = i.nextElement();
            if (real(e) && e.getName().toLowerCase(Locale.US).endsWith(".zip")) a.add(e);
        }
        return a;
    }

    /** 每一句在包里是哪个文件：编号 → 条目。文件夹整个压进来的，多一层目录也认 */
    public static Map<String, ZipEntry> clips(ZipFile z) {
        Map<String, ZipEntry> a = new LinkedHashMap<String, ZipEntry>();
        int n = 0;
        for (Enumeration<? extends ZipEntry> i = z.entries(); i.hasMoreElements() && n++ < 2000; ) {
            ZipEntry e = i.nextElement();
            String b = base(e.getName());
            Matcher m = SAY.matcher(b);
            if (real(e) && m.matches()) a.put(m.group(1).toLowerCase(Locale.US), e);
        }
        return a;
    }

    /** 声音包里有哪些：[{file, name, voice 是不是说话声}] */
    public static JSONArray sounds(ZipFile z) throws IOException {
        JSONArray r = new JSONArray();
        ZipEntry e = find(z, LIST);
        try {
            if (e != null) {
                JSONArray a = new JSONObject(new String(bytes(z, e, 1 << 20), "UTF-8")).getJSONArray("list");
                for (int i = 0; i < a.length() && r.length() < MANY; i++) {
                    JSONObject o = a.optJSONObject(i);
                    if (o != null && o.optString("name").length() > 0 && find(z, base(o.optString("file"))) != null) r.put(o);
                }
                return r;
            }
            for (Enumeration<? extends ZipEntry> i = z.entries(); i.hasMoreElements() && r.length() < MANY; ) {
                e = i.nextElement();
                Matcher m = TONE.matcher(base(e.getName()));
                if (real(e) && m.matches()) r.put(new JSONObject().put("file", m.group()).put("name", m.group(1)));
            }
        } catch (JSONException x) { Log.w("Pack", "清单看不懂: " + x); }
        return r;
    }

    /** 苹果电脑压缩时会多塞一堆没用的 */
    private static boolean real(ZipEntry e) { return !e.isDirectory() && !e.getName().startsWith("__MACOSX") && !base(e.getName()).startsWith("."); }
    private static String base(String n) { return n.substring(Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\')) + 1); }

    /** 按文件名找，不管在哪一层 */
    public static ZipEntry find(ZipFile z, String name) {
        ZipEntry e = z.getEntry(name);
        if (e != null || name.length() == 0) return e;
        int n = 0;
        for (Enumeration<? extends ZipEntry> i = z.entries(); i.hasMoreElements() && n++ < 2000; ) {
            e = i.nextElement();
            if (real(e) && base(e.getName()).equals(name)) return e;
        }
        return null;
    }

    /** 读出一个条目。包里写的大小可以是假的，所以边读边数 */
    public static byte[] bytes(ZipFile z, ZipEntry e, long most) throws IOException {
        try (InputStream in = z.getInputStream(e)) { return bytes(in, most); }
    }
    private static byte[] bytes(InputStream in, long most) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        copy(in, o, most);
        return o.toByteArray();
    }
    public static void copy(InputStream in, OutputStream o, long most) throws IOException {
        byte[] b = new byte[65536];
        long all = 0;
        for (int n; (n = in.read(b)) > 0; ) {
            if ((all += n) > most) throw new IOException("包里的文件太大");
            o.write(b, 0, n);
        }
    }

    // ---------------------------------------------------------------- 收

    /**
     * 把文件里的音色都放进 dir，一个音色一个「编号.zip」，已经有的换掉。
     * @return 放进去的那几个，见 {@link #head}
     */
    public static List<JSONObject> put(File from, File dir) throws IOException {
        List<JSONObject> got = new ArrayList<JSONObject>();
        dir.mkdirs();
        try (ZipFile z = new ZipFile(from)) {
            if (head(z) != null) {
                try (InputStream in = new FileInputStream(from)) { add(in, dir, got); }
                return got;
            }
            String bad = "";
            for (ZipEntry e : inner(z)) try (InputStream in = z.getInputStream(e)) { add(in, dir, got); }
            catch (Odd x) { bad = x.getMessage(); }          // 坏了一个，别的照收
            if (got.isEmpty()) throw new Odd(bad.length() > 0 ? bad : "这不是音色包");
            return got;
        } catch (IllegalArgumentException | java.util.zip.ZipException e) { throw new IOException("文件已损坏，请重新下载"); }
    }

    /** 内容不对，能直接给人看 */
    private static final class Odd extends IOException { Odd(String s) { super(s); } }

    private static void add(InputStream in, File dir, List<JSONObject> got) throws IOException {
        File part = new File(dir, "." + System.nanoTime() + ".part");
        try {
            try (FileOutputStream o = new FileOutputStream(part)) { copy(in, o, ONE); o.getFD().sync(); }
            JSONObject v;
            try (ZipFile z = new ZipFile(part)) { v = head(z); } catch (IllegalArgumentException | java.util.zip.ZipException e) { v = null; }
            if (v == null) throw new Odd("这不是音色包，或者已损坏");
            File to = new File(dir, v.optString("id") + ".zip");
            if (!part.renameTo(to)) throw new IOException("保存失败，请检查存储空间");
            got.add(v);
        } finally { part.delete(); }
    }

    // ---------------------------------------------------------------- 打包

    /** 几个文件原样装进一个 zip，不再压缩：里面本来就是 zip */
    public static void wrap(Collection<File> files, File to) throws IOException {
        try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(to))) {
            for (File f : files) {
                CRC32 c = new CRC32();
                byte[] b = new byte[65536];
                try (InputStream in = new FileInputStream(f)) { for (int n; (n = in.read(b)) > 0; ) c.update(b, 0, n); }
                ZipEntry e = new ZipEntry(f.getName());
                e.setMethod(ZipEntry.STORED);
                e.setSize(f.length());
                e.setCompressedSize(f.length());
                e.setCrc(c.getValue());
                z.putNextEntry(e);
                try (InputStream in = new FileInputStream(f)) { for (int n; (n = in.read(b)) > 0; ) z.write(b, 0, n); }
                z.closeEntry();
            }
        }
    }

    /** 做声音包时，一段声音从哪里来 */
    public interface Tape {
        int count();
        /** {name, voice} */
        JSONObject about(int i) throws JSONException;
        /** 一整个 WAV 文件 */
        byte[] wav(int i) throws IOException;
    }

    public static void sounds(Tape t, File to) throws IOException {
        try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(to))) {
            JSONArray a = new JSONArray();
            for (int i = 0; i < t.count(); i++) {
                byte[] b = t.wav(i);
                if (b == null) continue;
                String f = (i + 1) + ".wav";
                a.put(t.about(i).put("file", f));
                z.putNextEntry(new ZipEntry(f));
                z.write(b);
                z.closeEntry();
            }
            if (a.length() == 0) throw new IOException("还没有自己的声音");
            z.putNextEntry(new ZipEntry(LIST));
            z.write(new JSONObject().put("list", a).toString(1).getBytes("UTF-8"));
            z.closeEntry();
        } catch (JSONException e) { throw new IOException(e); }
    }
}
