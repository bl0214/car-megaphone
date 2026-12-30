package com.car.talk.link;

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

import javax.net.ssl.SSLException;

/**
 * 从 GitHub 上取东西：安装包（{@link Update}）、音色（{@link VoiceShop}）、仓库里的文字文件。
 *
 * 照着上游 car-outward-speaker 在坦克 400 上试出来的走：
 *   系统的下载管理器在这台车机上永远不开始，所以自己下；
 *   github.com 的下载地址在车上连不通，api.github.com 连得通，所以先走接口给的附件地址，不行再换网页那条。
 */
final class Down {
    private static final String TAG = "Down";
    static final String REPO = "shimmerjordan/car-megaphone", API = "https://api.github.com/repos/" + REPO + "/", WEB = "https://github.com/" + REPO + "/";

    /** 能直接给人看的原因 */
    static final class Bad extends IOException { Bad(String s) { super(s); } }

    /** 下了多少字节 */
    volatile long done;
    /** 不要了 */
    volatile boolean quit;
    private volatile HttpURLConnection conn;

    void cancel() {
        quit = true;
        HttpURLConnection c = conn;
        if (c != null) c.disconnect();
    }

    static String say(IOException e) {
        if (e instanceof Bad) return e.getMessage();
        if (e instanceof SSLException) return "加密连接失败，请检查日期时间或换个网络";
        return "连不上 GitHub，请换个网络";
    }

    /**
     * 下到 part 里，断过就接着下，两个地址轮着来。
     * @param api 接口给的附件地址，没有就是空  @param web 网页那条
     */
    void get(String api, String web, final File part, final long size) throws IOException {
        if (part.length() > size) part.delete();
        done = part.length();
        String[] from = {api, web};
        IOException last = null;
        for (int miss = 0, turn = from[0].length() > 0 ? 0 : 1; part.length() < size && miss < 6; ) {
            long had = part.length();
            final String url = from[turn];
            try { Net.run(new Net.Job<Void>() { @Override public Void run() throws IOException { pull(url, part, size); return null; } }); }
            catch (IOException e) { last = e; Log.w(TAG, "下到 " + part.length() + " / " + size + " 断了: " + e); }
            if (quit) throw new Bad("");
            if (part.length() > had) { miss = 0; continue; }       // 有进展就接着下
            miss++;
            if (from[0].length() > 0) turn = 1 - turn;
            for (int i = 0; i < miss * 10 && !quit; i++) try { Thread.sleep(100); } catch (InterruptedException e) { throw new Bad(""); }
        }
        if (part.length() != size) throw last == null ? new Bad("下载未完成，请重试") : last;
    }

    private void pull(String url, File part, long size) throws IOException {
        long had = part.length();
        HttpURLConnection c = open(this, url, "application/octet-stream", had);
        try {
            boolean more = c.getResponseCode() == 206 && String.valueOf(c.getHeaderField("Content-Range")).startsWith("bytes " + had + "-");
            if (had > 0 && !more) { part.delete(); had = 0; if (c.getResponseCode() == 206) return; }
            done = had;
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(part, more)) {
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) > 0; ) {
                    if (quit) return;
                    if (done + n > size) { part.delete(); throw new Bad("下载的文件大小不对，请重试"); }
                    o.write(b, 0, n);
                    done += n;
                }
            }
        } finally { c.disconnect(); }
    }

    /** 只连 GitHub 自己的地址，转去别处的一律不跟 */
    static boolean ours(URL u) {
        String h = u.getHost();
        return "https".equals(u.getProtocol()) && (h.equals("api.github.com") || h.equals("github.com") || h.endsWith(".githubusercontent.com"));
    }

    /** @param who 谁要的，它能半路断掉；空 = 没有人会来断 */
    private static HttpURLConnection open(Down who, String url, String accept, long from) throws IOException {
        URL u = new URL(url);
        for (int hop = 0; hop < 6; hop++) {
            if (!ours(u)) throw new Bad("下载地址异常，已取消");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            if (who != null) who.conn = c;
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
            throw new Bad(code == 404 ? "没有找到，可能还没发布" : code == 403 || code == 429 ? "查询太频繁，请一小时后再试" : "GitHub 出错（" + code + "），请稍后再试");
        }
        throw new Bad("GitHub 跳转次数过多，请稍后再试");
    }

    /** 一段文字。@param who 见 {@link #open} */
    static String text(final Down who, final String url, final String accept) throws IOException {
        return Net.run(new Net.Job<String>() { @Override public String run() throws IOException { return text(open(who, url, accept, 0)); } });
    }
    String text(String url) throws IOException { return text(this, url, "application/vnd.github+json"); }

    private static String text(HttpURLConnection c) throws IOException {
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0 && o.size() < 1 << 20; ) o.write(b, 0, n);
            return o.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    static String sha(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n);
            return Pair.hex(d.digest());
        } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
    }
}
