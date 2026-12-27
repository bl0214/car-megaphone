package com.car.talk.link;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;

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
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.SSLException;

/**
 * 在线更新，两个 App 共用。新版发在 GitHub Releases，一次发布里同时有车机端和手机端，版本号一样。
 *
 * 照着上游 car-outward-speaker 在坦克 400 上试出来的走：
 *   系统的下载管理器在这台车机上永远不开始，所以自己下；
 *   github.com 的下载地址在车上连不通，api.github.com 连得通，所以先走接口给的附件地址，不行再换网页那条；
 *   安装器读不了软件自己的目录，要靠 {@link Give} 递过去。
 *
 * 装之前核对三样：文件的 SHA-256、包名、签名和现在装着的是不是同一把密钥。
 */
public final class Update {
    private static final String TAG = "Update", TYPE = "application/vnd.android.package-archive";
    private static final String REPO = "shimmerjordan/car-megaphone";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String WEB = "https://github.com/" + REPO + "/releases/latest/download/";
    private static final Pattern NAME = Pattern.compile("CarTalk-(car|phone)-(\\d+(?:\\.\\d+)+)\\.apk");
    /** 自动查的间隔；没查成的话隔多久再试 */
    private static final long EVERY = 12 * 3600000L, AGAIN = 600000L;

    /** 开始查、开始下、有了结果时叫一声；进度让界面自己来问 */
    public interface Ear { void changed(); }

    /** 能直接给人看的原因 */
    private static final class Bad extends IOException { Bad(String s) { super(s); } }

    /** 从「安装未知应用」那一页回来时的编号 */
    public static final int ASK = 71;

    private final Context app;
    private final SharedPreferences sp;
    private final String who, pkg;
    private final boolean self;
    private final Ear ear;
    /** 空 / check 正在查 / get 正在下 / bad 没成，原因在 why */
    private volatile String state = "", why = "";
    private volatile long done;
    private volatile boolean quit;
    private volatile HttpURLConnection conn;
    private Thread job;

    /** @param who 管哪一个安装包：car 车机端 / phone 手机端。手机也能替车机下载 */
    public Update(Context c, String who, Ear ear) {
        app = c.getApplicationContext();
        sp = app.getSharedPreferences("update", Context.MODE_PRIVATE);
        this.who = who;
        this.ear = ear;
        pkg = "car".equals(who) ? "com.car.talk" : "com.car.talk.phone";
        self = pkg.equals(app.getPackageName());
    }

    // ---------------------------------------------------------------- 给界面

    /** 现在装着的是哪一版 */
    public static String version(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; }
        catch (PackageManager.NameNotFoundException e) { return ""; }
    }

    /** @param now 对方现在是哪一版。ver 不为空 = 有新版；state 比上面多一个 ready = 下好了 */
    public JSONObject json(String now) {
        JSONObject o = new JSONObject(), r = release(), p = r.optJSONObject(who);
        String v = r.optString("ver");
        boolean has = p != null && now.length() > 0 && newer(v, now);
        try {
            o.put("now", now).put("ver", has ? v : "").put("notes", has ? r.optString("notes") : "").put("at", sp.getLong("at", 0))
                    .put("state", state.length() > 0 ? state : has && whole(p) ? "ready" : "").put("why", why)
                    .put("size", has ? p.optLong("size") : 0).put("done", done);
        } catch (JSONException ignore) { }
        return o;
    }

    private JSONObject release() {
        try { return new JSONObject(sp.getString("release", "{}")); } catch (JSONException e) { return new JSONObject(); }
    }
    private File file(JSONObject p) { return new File(Give.dir(app), p.optString("name")); }
    private boolean whole(JSONObject p) { File f = file(p); return f.isFile() && f.length() == p.optLong("size"); }

    /** 下好、核对过的安装包；没有就是 null */
    public File ready() {
        JSONObject p = release().optJSONObject(who);
        return p != null && whole(p) ? file(p) : null;
    }

    /** a 比 b 新。一段一段按数字比，1.10.0 比 1.9.9 新 */
    public static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int m = part(x, i), n = part(y, i);
            if (m != n) return m > n;
        }
        return false;
    }
    private static int part(String[] a, int i) {
        try { return i < a.length ? Integer.parseInt(a[i].replaceAll("\\D.*$", "")) : 0; } catch (NumberFormatException e) { return 0; }
    }

    // ---------------------------------------------------------------- 查、下

    /** 查有没有新版。quiet = 打开软件时顺便查：半天内查过就算了，没查成也不出声 */
    public void check(final boolean quiet) {
        long now = System.currentTimeMillis();
        if (quiet && (Math.abs(now - sp.getLong("at", 0)) < EVERY || Math.abs(now - sp.getLong("tried", 0)) < AGAIN)) return;
        sp.edit().putLong("tried", now).apply();
        run("check", quiet, new Work() { @Override public void go() throws IOException { look(); } });
    }

    /** 下载，下完核对。断过就接着下 */
    public void get() {
        run("get", false, new Work() { @Override public void go() throws IOException { fetch(); } });
    }

    public void cancel() {
        quit = true;
        HttpURLConnection c = conn;
        if (c != null) c.disconnect();
    }

    private interface Work { void go() throws IOException; }

    private synchronized void run(String what, final boolean quiet, final Work w) {
        if (job != null) return;
        quit = false;
        why = "";
        if (!quiet) state = what;
        job = new Thread(new Runnable() {
            @Override public void run() {
                String bad = "";
                try { w.go(); }
                catch (IOException e) {
                    Log.w(TAG, "没成: " + e);
                    bad = quit ? "" : say(e);
                }
                synchronized (Update.this) {
                    job = null;
                    conn = null;
                    why = quiet ? "" : bad;
                    state = why.length() > 0 ? "bad" : "";
                }
                ear.changed();
            }
        }, "update");
        job.start();
        ear.changed();
    }

    private static String say(IOException e) {
        if (e instanceof Bad) return e.getMessage();
        if (e instanceof SSLException) return "安全连接没建起来，看看日期和时间对不对，再换个网络试试";
        return "连不上 GitHub，换个网络再试";
    }

    private void look() throws IOException {
        JSONObject r;
        try { r = fromApi(new JSONObject(text(API))); }
        catch (IOException | JSONException e) {
            if (quit) throw new Bad("");
            Log.w(TAG, "接口查不到，换网页那条: " + e);
            try { r = fromWeb(new JSONObject(text(WEB + "update.json"))); }
            catch (IOException | JSONException e2) {
                Log.w(TAG, "网页那条也不行: " + e2);
                throw e instanceof IOException ? (IOException) e : new Bad("GitHub 的回答看不懂，过一会儿再试");
            }
        }
        String v = r.optString("ver");
        if (v.length() == 0) throw new Bad("GitHub 上还没有发布过版本");
        Log.i(TAG, "GitHub 上最新是 " + v);
        sp.edit().putString("release", r.toString()).putLong("at", System.currentTimeMillis()).apply();
        clean();
    }

    /** 接口的回答里只挑我们要的 */
    static JSONObject fromApi(JSONObject r) throws JSONException {
        JSONObject o = new JSONObject().put("ver", r.optString("tag_name").replaceFirst("^v", "")).put("notes", r.optString("body").trim());
        JSONArray a = r.optJSONArray("assets");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject x = a.getJSONObject(i);
            Matcher m = NAME.matcher(x.optString("name"));
            if (!m.matches()) continue;
            String d = x.optString("digest");
            o.put(m.group(1), new JSONObject().put("name", m.group()).put("size", x.optLong("size")).put("sha", d.startsWith("sha256:") ? d.substring(7) : "")
                    .put("api", x.optString("url")));
        }
        return o;
    }

    /** 发布时附带的 update.json，内容一样，只是没有接口地址 */
    static JSONObject fromWeb(JSONObject r) throws JSONException {
        JSONObject o = new JSONObject().put("ver", r.optString("ver")).put("notes", r.optString("notes"));
        for (String k : new String[]{"car", "phone"}) {
            JSONObject x = r.optJSONObject(k);
            if (x != null && NAME.matcher(x.optString("name")).matches()) o.put(k, x);
        }
        return o;
    }

    private void fetch() throws IOException {
        JSONObject r = release(), p = r.optJSONObject(who);
        if (p == null) throw new Bad("先检查一下有没有新版");
        File f = file(p), part = new File(f.getPath() + ".part");
        long size = p.optLong("size");
        if (whole(p)) { verify(f, p); return; }
        if (part.length() > size) part.delete();
        done = part.length();
        if (f.getParentFile().getUsableSpace() < size * 3 + (50 << 20)) throw new Bad("存储空间不够了，先清出一些");
        String[] from = {p.optString("api"), "https://github.com/" + REPO + "/releases/download/v" + r.optString("ver") + "/" + p.optString("name")};
        IOException last = null;
        for (int miss = 0, turn = from[0].length() > 0 ? 0 : 1; part.length() < size && miss < 6; ) {
            long had = part.length();
            try { pull(from[turn], part, size); }
            catch (IOException e) { last = e; Log.w(TAG, "下到 " + part.length() + " / " + size + " 断了: " + e); }
            if (quit) throw new Bad("");
            if (part.length() > had) { miss = 0; continue; }       // 有进展就接着下
            miss++;
            if (from[0].length() > 0) turn = 1 - turn;
            for (int i = 0; i < miss * 10 && !quit; i++) try { Thread.sleep(100); } catch (InterruptedException e) { throw new Bad(""); }
        }
        if (part.length() != size) throw last == null ? new Bad("没下完，再试一次") : last;
        f.delete();
        if (!part.renameTo(f)) throw new Bad("存不下来，看看存储空间");
        verify(f, p);
        Log.i(TAG, "下好了 " + f.getName());
    }

    private void pull(String url, File part, long size) throws IOException {
        long had = part.length();
        HttpURLConnection c = open(url, "application/octet-stream", had);
        try {
            boolean more = c.getResponseCode() == 206 && String.valueOf(c.getHeaderField("Content-Range")).startsWith("bytes " + had + "-");
            if (had > 0 && !more) { part.delete(); had = 0; if (c.getResponseCode() == 206) return; }
            done = had;
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(part, more)) {
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) > 0; ) {
                    if (quit) return;
                    if (done + n > size) { part.delete(); throw new Bad("下载下来的大小不对，再试一次"); }
                    o.write(b, 0, n);
                    done += n;
                }
            }
        } finally { c.disconnect(); }
    }

    // ---------------------------------------------------------------- 上网

    /** 只连 GitHub 自己的地址，转去别处的一律不跟 */
    private static boolean ours(URL u) {
        String h = u.getHost();
        return "https".equals(u.getProtocol()) && (h.equals("api.github.com") || h.equals("github.com") || h.endsWith(".githubusercontent.com"));
    }

    private HttpURLConnection open(String url, String accept, long from) throws IOException {
        URL u = new URL(url);
        for (int hop = 0; hop < 6; hop++) {
            if (!ours(u)) throw new Bad("下载地址不是 GitHub 的，没有下载");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            conn = c;
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(25000);
            c.setRequestProperty("User-Agent", "CarTalk");
            c.setRequestProperty("Accept", accept);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (from > 0) c.setRequestProperty("Range", "bytes=" + from + "-");
            int code = c.getResponseCode();
            if (code == 200 || code == 206) return c;
            String to = c.getHeaderField("Location");
            c.disconnect();
            if (code / 100 == 3 && to != null) { u = new URL(u, to); continue; }
            Log.w(TAG, u.getHost() + " 回了 " + code);
            throw new Bad(code == 404 ? "GitHub 上没有找到，可能还没发布" : code == 403 || code == 429 ? "GitHub 嫌这个网络查得太勤，过一小时再试" : "GitHub 出错了（" + code + "），过一会儿再试");
        }
        throw new Bad("GitHub 把地址转来转去，过一会儿再试");
    }

    private String text(String url) throws IOException {
        HttpURLConnection c = open(url, "application/vnd.github+json", 0);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0 && o.size() < 1 << 20; ) o.write(b, 0, n);
            return o.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    // ---------------------------------------------------------------- 核对、安装

    @SuppressWarnings("deprecation")
    private PackageInfo verify(File f, JSONObject p) throws IOException {
        try {
            String want = p == null ? "" : p.optString("sha");
            if (want.length() > 0 && !want.equalsIgnoreCase(sha(f))) throw new Bad("下载下来的文件不对，再下一次");
            PackageManager pm = app.getPackageManager();
            PackageInfo i = pm.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
            if (i == null) throw new Bad("安装包是坏的，再下一次");
            if (!pkg.equals(i.packageName)) throw new Bad("这不是「车外喊话」的安装包");
            PackageInfo me = pm.getPackageInfo(app.getPackageName(), PackageManager.GET_SIGNATURES);
            if (i.signatures == null || i.signatures.length == 0 || !Arrays.equals(i.signatures, me.signatures)) throw new Bad("安装包的签名和现在用的不一样，没有安装");
            if (self && i.versionCode <= me.versionCode) throw new Bad("这个安装包不比现在的新");
            return i;
        } catch (PackageManager.NameNotFoundException e) { throw new Bad("读不到自己的版本"); }
        catch (Bad e) { f.delete(); throw e; }
    }

    private static String sha(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n);
            return Pair.hex(d.digest());
        } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
    }

    /** 别处拿来的安装包（手机传给车机的）：核对好，当成已经下好的新版 */
    public String take(File part) throws IOException {
        PackageInfo i = verify(part, null);
        String name = "CarTalk-" + who + "-" + i.versionName + ".apk";
        if (!NAME.matcher(name).matches()) { part.delete(); throw new Bad("看不懂这个安装包的版本"); }
        cancel();
        File f = new File(Give.dir(app), name);
        f.delete();
        if (!part.renameTo(f)) throw new Bad("存不下来，看看存储空间");
        JSONObject r = release();
        try {
            if (!i.versionName.equals(r.optString("ver"))) r = new JSONObject().put("ver", i.versionName).put("notes", "");
            r.put(who, new JSONObject().put("name", name).put("size", f.length()).put("sha", sha(f)));
        } catch (JSONException e) { throw new IOException(e); }
        sp.edit().putString("release", r.toString()).apply();
        ear.changed();
        return i.versionName;
    }

    /**
     * 交给系统安装器，最后一步要用户在它的画面上点。
     * 没允许过「安装未知应用」就先打开那一页；用户回来时界面收到 {@link #ASK}，再调一次。
     * @param back 刚从那一页回来
     * @return 没开成的原因；开了返回 null
     */
    public String install(Activity a, boolean back) {
        File f = ready();
        if (f == null) return "安装包不在了，重新下载一次";
        try { verify(f, release().optJSONObject(who)); } catch (IOException e) { ear.changed(); return say(e); }
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            Log.w(TAG, back ? "回来了，还是没允许安装" : "先去允许安装未知应用");
            if (back) return "还没有允许安装";
            try {
                a.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())), ASK);
                return null;
            } catch (Exception e) { Log.w(TAG, "没有那一页，直接试安装器: " + e); }
        }
        try {
            Uri u = Give.uri(a, f);
            Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, TYPE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            /* 有的系统不认上面那个标志，再点名给安装器一次 */
            try { a.grantUriPermission("com.android.packageinstaller", u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (RuntimeException ignore) { }
            a.startActivity(i);
            Log.i(TAG, "交给安装器了 " + f.getName());
            return null;
        } catch (Exception e) {
            Log.w(TAG, "安装器打不开: " + e);
            return "系统的安装器打不开";
        }
    }

    /** 用不着的安装包删掉：装完了的、不是最新那一版的。下好了还没装的留着 */
    public void clean() {
        JSONObject r = release();
        String now = version(app);
        File[] all = Give.dir(app).listFiles();
        for (File f : all == null ? new File[0] : all) {
            Matcher m = NAME.matcher(f.getName().replaceFirst("\\.part$", ""));
            if (!m.matches()) continue;
            boolean mine = m.group(1).equals("com.car.talk".equals(app.getPackageName()) ? "car" : "phone");
            if (!m.group(2).equals(r.optString("ver")) || mine && !newer(m.group(2), now)) Log.i(TAG, "清掉 " + f.getName() + (f.delete() ? "" : "，没删掉"));
        }
    }
}
