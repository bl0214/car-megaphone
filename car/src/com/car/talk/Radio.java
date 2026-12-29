package com.car.talk;

import com.car.talk.link.Log;
import com.car.talk.link.Net;
import com.car.talk.link.Own;
import com.car.talk.link.Update;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Reader;
import java.net.HttpURLConnection;
import java.net.ProtocolException;
import java.net.URL;
import java.net.URLEncoder;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 网上的电台和播客，都不用注册、不用密钥。
 *   自带一张单子（assets/radio.json），地址失效了改仓库里的那份就行，车机一天取一次；
 *   找电台用 Radio Browser（大家一起维护的电台目录），找播客用苹果的公开搜索，节目从播客自己的 RSS 里取。
 * 只用 https 的：系统不让这个软件连没加密的地址。抛出的说明都能直接给人看。
 */
final class Radio {
    private static final String TAG = "Radio", LIST = "radio.json";
    /** 目录有好几台服务器，一台不行换下一台 */
    private static final String[] DIRS = {"de1", "fi1", "de2", "at1"};
    private static final int MOST = 40;

    private Radio() { }

    /** 存着的来处：自带单子里的编号 id:xxx，或者 https 地址 */
    static boolean good(String src) { return src.matches("id:[a-z0-9-]{2,30}") || src.length() < 1000 && src.matches("https://[^/\\s]+\\.[^/\\s]+/\\S*"); }

    // ---------------------------------------------------------------- 自带的单子

    private static JSONObject book;
    private static File kept(File dir) { return new File(dir, LIST); }

    /** 仓库里取来的比安装包里的新就用它 */
    private static synchronized JSONObject book(File dir) {
        if (book != null) return book;
        JSONObject a = new JSONObject(), b = a;
        try { a = new JSONObject(Own.text(LIST)); } catch (IOException | JSONException e) { Log.w(TAG, "自带的单子读不出来: " + e); }
        try (InputStream in = new FileInputStream(kept(dir))) { b = new JSONObject(read(in, 1 << 18)); } catch (IOException | JSONException ignore) { }
        return book = b.optInt("rev") > a.optInt("rev") ? b : a;
    }

    private static long asked;
    /** 去仓库看看单子改过没有，一天最多一次，下次用的时候就是新的。没取到就还用手里的 */
    static synchronized void fresh(File dir) {
        final File f = kept(dir);
        long now = System.currentTimeMillis();
        if (Math.abs(now - Math.max(asked, f.lastModified())) < 86400000L) return;
        asked = now;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    JSONObject o = new JSONObject(Update.repo("car/assets/" + LIST));
                    if (list(o, "radio").length() == 0) return;
                    try (FileOutputStream w = new FileOutputStream(f)) { w.write(o.toString().getBytes("UTF-8")); }
                    synchronized (Radio.class) { book = null; }
                } catch (IOException | JSONException e) { Log.i(TAG, "没取到新的单子: " + e); }
            }
        }, "radio-list").start();
    }

    /** 自带的，给界面看。@param kind radio / pod */
    static JSONArray list(File dir, String kind) { return list(book(dir), kind); }
    static JSONArray list(JSONObject book, String kind) {
        JSONArray a = book.optJSONArray(kind), r = new JSONArray();
        for (int i = 0; a != null && i < a.length() && i < MOST; i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && o.optString("id").matches("[a-z0-9-]{2,30}") && o.optJSONArray("urls") != null) r.put(item("id:" + o.optString("id"), o.optString("name"), o.optString("note")));
        }
        return r;
    }

    /** 这个来处有哪几个地址可以试，前面的不行就用后面的 */
    static List<String> urls(File dir, String src) { return urls(book(dir), src); }
    static List<String> urls(JSONObject book, String src) {
        List<String> l = new ArrayList<String>();
        if (!src.startsWith("id:")) { l.add(src); return l; }
        for (String kind : new String[]{"radio", "pod"}) {
            JSONArray a = book.optJSONArray(kind);
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                JSONArray u = o == null || !src.equals("id:" + o.optString("id")) ? null : o.optJSONArray("urls");
                for (int k = 0; u != null && k < u.length(); k++) if (good(u.optString(k))) l.add(u.optString(k));
            }
        }
        return l;
    }

    private static JSONObject item(String src, String name, String note) {
        try { return new JSONObject().put("src", src).put("name", cut(name.trim(), 60)).put("note", cut(note.trim(), 60)); }
        catch (JSONException e) { return new JSONObject(); }
    }
    private static String cut(String s, int most) { return s.length() > most ? s.substring(0, most) : s; }

    // ---------------------------------------------------------------- 找

    /** @param kind radio / pod @param q 名字，或者自己填的 https 地址 */
    static JSONArray find(String kind, String q) throws IOException {
        q = q.trim();
        if (q.length() == 0) throw new IOException("请输入名字");
        if (q.matches("(?i)https?://.*")) return own(kind, q);
        String k = URLEncoder.encode(cut(q, 40), "UTF-8");
        if (AutoRule.POD.equals(kind)) return shows(text("https://itunes.apple.com/search?media=podcast&entity=podcast&country=cn&limit=" + MOST + "&term=" + k, 1 << 20));
        IOException bad = null;
        for (String d : DIRS) {
            try { return stations(text("https://" + d + ".api.radio-browser.info/json/stations/search?hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=" + MOST + "&name=" + k, 1 << 20)); }
            catch (IOException e) { bad = e; }
        }
        throw bad;
    }

    /** 自己填的地址：播客的看看叫什么，电台的看看通不通 */
    private static JSONArray own(String kind, String q) throws IOException {
        String u = q.replaceFirst("(?i)^http://", "https://");
        if (!good(u)) throw new IOException("地址不对，要用 https:// 开头的");
        if (AutoRule.POD.equals(kind)) {
            Show s = show(u);
            return new JSONArray().put(item(u, s.name.length() > 0 ? s.name : host(u), "最近一期：" + s.list.get(0).name));
        }
        final String to = u;
        String type = Net.run(new Net.Job<String>() {
            @Override public String run() throws IOException {
                HttpURLConnection c = open(to);
                try { return String.valueOf(c.getContentType()); } finally { c.disconnect(); }
            }
        });
        if (type.contains("html")) throw new IOException("这是网页，不是电台的播放地址");
        return new JSONArray().put(item(u, host(u), "自己填的地址"));
    }
    private static String host(String u) { return u.split("/")[2].replaceFirst("^www\\.", ""); }

    /** 目录回来的电台。同名的只留点得最多的那个 */
    static JSONArray stations(String text) throws IOException {
        try {
            JSONArray a = new JSONArray(text), r = new JSONArray();
            List<String> seen = new ArrayList<String>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String u = o.optString("url_resolved"), n = o.optString("name").trim();
                if (u.length() == 0) u = o.optString("url");
                if (!good(u) || n.length() == 0 || seen.contains(n)) continue;
                seen.add(n);
                r.put(item(u, n, o.optString("state").length() > 0 ? o.optString("state") : o.optString("country").replace("China", "中国")));
            }
            return r;
        } catch (JSONException e) { throw new IOException("电台目录读取失败，请稍后再试"); }
    }

    /** 搜到的播客，最近更新过的在前 */
    static JSONArray shows(String text) throws IOException {
        try {
            JSONArray a = new JSONObject(text).getJSONArray("results"), r = new JSONArray();
            List<JSONObject> l = new ArrayList<JSONObject>();
            for (int i = 0; i < a.length(); i++) if (good(feed(a.getJSONObject(i)))) l.add(a.getJSONObject(i));
            Collections.sort(l, new Comparator<JSONObject>() {
                @Override public int compare(JSONObject x, JSONObject y) { return y.optString("releaseDate").compareTo(x.optString("releaseDate")); }
            });
            for (JSONObject o : l) {
                String d = o.optString("releaseDate");
                r.put(item(feed(o), o.optString("collectionName"), o.optString("artistName") + (d.length() >= 10 ? "，更新到 " + d.substring(0, 10) : "")));
            }
            return r;
        } catch (JSONException e) { throw new IOException("播客目录读取失败，请稍后再试"); }
    }
    private static String feed(JSONObject o) { return o.optString("feedUrl").replaceFirst("^http://", "https://"); }

    // ---------------------------------------------------------------- 播客

    static final class Episode {
        final String url, name;
        final long at;
        Episode(String url, String name, long at) { this.url = url; this.name = name; this.at = at; }
    }
    static final class Show {
        String name = "";
        /** 新的在前 */
        final List<Episode> list = new ArrayList<Episode>();
    }

    /** 取一个播客最近的几期 */
    static Show show(final String url) throws IOException {
        Show s = Net.run(new Net.Job<Show>() {
            @Override public Show run() throws IOException {
                HttpURLConnection c = open(url);
                try (InputStream in = c.getInputStream()) { return rss(new InputStreamReader(in, "UTF-8")); } finally { c.disconnect(); }
            }
        });
        if (s.list.isEmpty()) throw new IOException("这个地址里没有节目");
        return s;
    }

    private static final Pattern ENCLOSURE = Pattern.compile("<enclosure\\b[^>]*?\\burl\\s*=\\s*[\"']([^\"']+)"), PUB = Pattern.compile("<pubDate>\\s*([^<]+?)\\s*</pubDate>"),
            TITLE = Pattern.compile("<title>\\s*(?:<!\\[CDATA\\[)?(.*?)(?:]]>)?\\s*</title>", Pattern.DOTALL);
    /** 看这么多期就够了；有的把几年的节目全列上，好几 MB */
    private static final int LOOK = 30, ROOM = 12 << 20;

    /** 边读边拆。多数是新的在前，看够了、日子是往前走的，就不往下读了 */
    static Show rss(Reader in) throws IOException {
        Show s = new Show();
        StringBuilder b = new StringBuilder();
        char[] c = new char[16384];
        boolean head = true;
        int all = 0;
        for (int n; (n = in.read(c)) > 0 && all < ROOM; ) {
            all += n;
            b.append(c, 0, n);
            if (head) {
                int i = item(b, 0);
                if (i < 0) continue;
                Matcher t = TITLE.matcher(b.substring(0, i));
                if (t.find()) s.name = plain(t.group(1));
                head = false;
            }
            for (int from, to; (from = item(b, 0)) >= 0 && (to = b.indexOf("</item>", from)) >= 0; b.delete(0, to + 7)) {
                String x = b.substring(from, to);
                Matcher e = ENCLOSURE.matcher(x), t = TITLE.matcher(x), p = PUB.matcher(x);
                if (e.find()) s.list.add(new Episode(plain(e.group(1)).replaceFirst("^http://", "https://"), t.find() ? plain(t.group(1)) : "", p.find() ? day(p.group(1)) : 0));
            }
            int k = s.list.size();
            if (k >= LOOK && s.list.get(0).at > 0 && s.list.get(0).at >= s.list.get(k - 1).at) break;
        }
        Collections.sort(s.list, new Comparator<Episode>() { @Override public int compare(Episode x, Episode y) { return Long.compare(y.at, x.at); } });
        while (s.list.size() > LOOK) s.list.remove(s.list.size() - 1);
        return s;
    }
    private static int item(StringBuilder b, int from) {
        int i = b.indexOf("<item>", from), k = b.indexOf("<item ", from);
        return i < 0 ? k : k < 0 ? i : Math.min(i, k);
    }

    private static long day(String s) {
        for (String f : new String[]{"EEE, d MMM yyyy HH:mm:ss Z", "EEE, d MMM yyyy HH:mm:ss zzz", "d MMM yyyy HH:mm:ss Z", "yyyy-MM-dd'T'HH:mm:ssXXX"}) {
            try { return new SimpleDateFormat(f, Locale.US).parse(s).getTime(); } catch (ParseException ignore) { }
        }
        return 0;
    }

    /** 去掉转义 */
    static String plain(String s) {
        Matcher m = Pattern.compile("&#(x?)([0-9a-fA-F]{1,6});").matcher(s);
        StringBuffer b = new StringBuffer();
        while (m.find()) {
            int v = 0;
            try { v = Integer.parseInt(m.group(2), m.group(1).length() > 0 ? 16 : 10); } catch (NumberFormatException ignore) { }
            m.appendReplacement(b, Matcher.quoteReplacement(v > 0 && v <= 0x10FFFF ? new String(Character.toChars(v)) : ""));
        }
        return m.appendTail(b).toString().replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&nbsp;", " ").replace("&amp;", "&").trim();
    }

    /** 放哪一期：没听过的里面最新的，听了一半的也算没听过；都听过了就放最新的 */
    static Episode pick(List<Episode> l, Collection<String> heard) {
        for (Episode e : l) if (!heard.contains(e.url)) return e;
        return l.get(0);
    }

    // ---------------------------------------------------------------- 上网

    /** 一路跟到底，只走 https */
    private static HttpURLConnection open(String url) throws IOException {
        URL u = new URL(url);
        try {
            for (int hop = 0; hop < 6; hop++) {
                if (!"https".equals(u.getProtocol())) break;
                HttpURLConnection c = (HttpURLConnection) u.openConnection();
                c.setInstanceFollowRedirects(false);
                c.setUseCaches(false);
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                c.setRequestProperty("User-Agent", "CarTalk");
                int code = c.getResponseCode();
                if (code == 200) return c;
                String to = c.getHeaderField("Location");
                c.disconnect();
                if (code / 100 == 3 && to != null) { u = new URL(u, to.replaceFirst("^http://", "https://")); continue; }
                Log.w(TAG, u.getHost() + " 回了 " + code);
                throw new IOException(code == 404 || code == 410 ? "这个地址已经失效" : "对方网站出错（" + code + "），请稍后再试");
            }
        } catch (ProtocolException e) {
            throw e;                                  // 可能是缓冲坏了，Net 会重来
        } catch (IOException e) {
            if (String.valueOf(e.getMessage()).matches("(?s).*[\\u4e00-\\u9fa5].*")) throw e;          // 上面自己抛的
            Log.w(TAG, u.getHost() + " 连不上: " + e);
            throw new IOException("连不上网络，请稍后再试");
        }
        throw new IOException("这个地址打不开");
    }

    private static String text(final String url, final int most) throws IOException {
        return Net.run(new Net.Job<String>() {
            @Override public String run() throws IOException {
                HttpURLConnection c = open(url);
                try (InputStream in = c.getInputStream()) { return read(in, most); }
                catch (IOException e) { throw new IOException("网络中断，请重试"); }
                finally { c.disconnect(); }
            }
        });
    }
    private static String read(InputStream in, int most) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0 && o.size() < most; ) o.write(b, 0, n);
        return o.toString("UTF-8");
    }
}
