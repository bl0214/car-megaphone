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
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
    static final String REPO = "shimmerjordan/car-megaphone",
            API = "https://api.github.com/repos/" + REPO + "/",
            WEB = "https://github.com/" + REPO + "/",
            CNB = "https://cnb.cool/" + REPO + "/-/";

    /** 能直接给人看的原因 */
    static final class Bad extends IOException { Bad(String s) { super(s); } }

    /** 下了多少字节 */
    volatile long done;
    /** 不要了 */
    volatile boolean quit;
    private volatile HttpURLConnection conn;
    private volatile Down[] attempts;
    private static final Pattern RANGE = Pattern.compile("bytes ([0-9]+)-([0-9]+)/([0-9]+)");
    private static final long FALLBACK_MS = 900;

    void cancel() {
        quit = true;
        Down[] current = attempts;
        if (current != null) for (Down lane : current) lane.cancel();
        HttpURLConnection c = conn;
        if (c != null) c.disconnect();
    }

    static String say(IOException e) {
        if (e instanceof Bad) return e.getMessage();
        if (e instanceof SSLException) return "加密连接失败，请检查日期时间或换个网络";
        return "连不上 GitHub，请换个网络";
    }

    interface Request<T> { T read(Down lane, String address) throws IOException; }

    private static final class Attempt<T> implements Runnable {
        final Down lane;
        final String url;
        final Request<T> request;
        final LinkedBlockingQueue<Attempt<T>> results;
        T value;
        IOException error;
        Attempt(Down lane, String url, Request<T> request, LinkedBlockingQueue<Attempt<T>> results) {
            this.lane = lane;
            this.url = url;
            this.request = request;
            this.results = results;
        }
        @Override public void run() {
            try {
                value = Net.run(new Net.Job<T>() {
                    @Override public T run() throws IOException { return request.read(lane, url); }
                });
            } catch (IOException e) { error = e; }
            finally { results.offer(this); }
        }
    }

    /** 正常网络只发一个请求。首选入口失败或超过 900ms 还没读到有效内容才继续试后面的通道，只由胜出的连接写文件。 */
    <T> T first(final String primary, String other, final Request<T> request) throws IOException {
        return first(request, primary, other);
    }

    <T> T first(final Request<T> request, String... raw) throws IOException {
        if (quit) throw new Bad("");
        List<String> urls = new ArrayList<>();
        for (String u : raw) if (u != null && !u.isEmpty()) urls.add(u);
        if (urls.isEmpty()) throw new Bad("没有可用的下载地址");
        if (urls.size() == 1) {
            final String url = urls.get(0);
            return Net.run(new Net.Job<T>() {
                @Override public T run() throws IOException { return request.read(Down.this, url); }
            });
        }
        Down[] lanes = new Down[urls.size()];
        for (int i = 0; i < lanes.length; i++) lanes[i] = new Down();
        LinkedBlockingQueue<Attempt<T>> results = new LinkedBlockingQueue<>();
        attempts = lanes;
        Down winner = null;
        try {
            int started = 0, failed = 0;
            IOException lastError = null;
            while (!quit) {
                if (started < urls.size()) {
                    int idx = started++;
                    new Thread(new Attempt<>(lanes[idx], urls.get(idx), request, results), "download-" + (idx + 1)).start();
                }
                Attempt<T> result = null;
                if (started < urls.size()) {
                    for (int waited = 0; result == null && !quit && waited < FALLBACK_MS; waited += 100)
                        result = results.poll(100, TimeUnit.MILLISECONDS);
                } else {
                    while (result == null && !quit) result = results.poll(100, TimeUnit.MILLISECONDS);
                }
                if (quit) throw new Bad("");
                if (result == null) continue;
                if (result.error == null) {
                    winner = result.lane;
                    conn = winner.conn;
                    return result.value;
                }
                lastError = result.error;
                if (++failed >= urls.size()) throw lastError;
                while (!quit && started == urls.size()) {
                    result = results.poll(100, TimeUnit.MILLISECONDS);
                    if (result == null) continue;
                    if (result.error == null) {
                        winner = result.lane;
                        conn = winner.conn;
                        return result.value;
                    }
                    lastError = result.error;
                    if (++failed >= urls.size()) throw lastError;
                }
            }
            throw new Bad("");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Bad("");
        } finally {
            for (Down lane : lanes) if (lane != winner || quit) lane.cancel();
            attempts = null;
        }
    }

    /** 断点续传。连续没有进展才退避，多个入口轮换首选。 */
    void get(final String api, final String web, final File part, final long size) throws IOException {
        get(part, size, api, web);
    }

    void get(final File part, final long size, String... raw) throws IOException {
        if (size <= 0) throw new Bad("下载大小不对，请重新检查更新");
        List<String> urls = new ArrayList<>();
        for (String u : raw) if (u != null && !u.isEmpty()) urls.add(u);
        if (urls.isEmpty()) throw new Bad("没有可用的下载地址");
        if (part.length() > size && !part.delete()) throw new Bad("请检查存储空间");
        done = part.length();
        IOException last = null;
        for (int miss = 0; part.length() < size && miss < 3; ) {
            if (quit) throw new Bad("");
            final long had = part.length();
            final boolean restart = miss > 0;
            String[] order = new String[urls.size()];
            for (int i = 0; i < urls.size(); i++) order[i] = urls.get((i + miss) % urls.size());
            try {
                Body response = first(new Request<Body>() {
                    @Override public Body read(Down lane, String url) throws IOException {
                        return lane.body(url, had, size, restart);
                    }
                }, order);
                pull(response, part);
            } catch (IOException e) {
                last = e;
                if (!quit) Log.w(TAG, "下到 " + part.length() + " / " + size + " 断了: " + e.getClass().getSimpleName());
            }
            if (quit) throw new Bad("");
            if (part.length() > had) { miss = 0; continue; }
            if (++miss == 3) break;
            for (int i = 0; i < miss * 4 && !quit; i++) try { Thread.sleep(100); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new Bad(""); }
        }
        if (quit || part.length() != size) throw last == null ? new Bad("下载未完成，请重试") : last;
    }

    private static final class Body {
        final HttpURLConnection connection;
        final InputStream in;
        final int first;
        final long start, end;
        Body(HttpURLConnection c, long start, long end, long discard) throws IOException {
            connection = c;
            this.start = start;
            this.end = end;
            in = c.getInputStream();
            if (discard > 0) {
                /* 服务器只给整包时，先越过已存的部分。即使中间断开，也不截掉原文件。 */
                byte[] b = new byte[32768];
                while (discard > 0) {
                    int n = in.read(b, 0, (int) Math.min(discard, b.length));
                    if (n <= 0) throw new Bad("下载中断，已保留进度");
                    discard -= n;
                }
            }
            first = in.read();
            if (first < 0) throw new Bad("没有收到文件，请重新下载");
        }
    }

    /** 206 的首尾与文件总长都要相符。忽略 Range 的 200 先让给另一条，二者都不支持才从头下。 */
    private Body body(String url, long had, long size, boolean restart) throws IOException {
        HttpURLConnection c = open(this, url, "application/octet-stream", had);
        try {
            long start = 0, end = size;
            if (c.getResponseCode() == 206) {
                Matcher range = RANGE.matcher(String.valueOf(c.getHeaderField("Content-Range")));
                if (!range.matches() || number(range.group(1)) != had || number(range.group(3)) != size)
                    throw new Bad("续传位置不对，已保留进度");
                start = had;
                end = number(range.group(2)) + 1;
                if (end <= start || end > size) throw new Bad("续传长度不对，已保留进度");
            } else if (had > 0 && !restart) throw new Bad("暂时无法续传");
            String length = c.getHeaderField("Content-Length");
            if (length != null && number(length) != end - start) throw new Bad("下载的文件大小不对，请重试");
            return new Body(c, had, end, had - start);
        } catch (IOException | RuntimeException e) { c.disconnect(); throw e; }
    }

    private static long number(String s) {
        try { return Long.parseLong(s); } catch (NumberFormatException e) { return -1; }
    }

    private void pull(Body response, File part) throws IOException {
        try (InputStream in = response.in) {
            if (quit) return;
            try (OutputStream out = new FileOutputStream(part, response.start > 0)) {
                out.write(response.first);
                done = response.start + 1;
                byte[] b = new byte[32768];
                while (!quit && done < response.end) {
                    int n = in.read(b, 0, (int) Math.min(b.length, response.end - done));
                    if (n <= 0) throw new Bad("下载中断，请重试");
                    out.write(b, 0, n);
                    done += n;
                }
            }
        } finally { response.connection.disconnect(); }
    }

    /** 只连 GitHub 和 CNB 镜像自己的地址，转去别处的一律不跟 */
    static boolean ours(URL u) {
        String h = u.getHost();
        return "https".equals(u.getProtocol()) && u.getUserInfo() == null && (u.getPort() == -1 || u.getPort() == 443)
                && (h.equals("api.github.com") || h.equals("github.com") || h.endsWith(".githubusercontent.com")
                || h.equals("cnb.cool") || h.endsWith(".cnb.cool"));
    }

    /** @param who 谁要的，它能半路断掉；空 = 没有人会来断 */
    private static HttpURLConnection open(Down who, String url, String accept, long from) throws IOException {
        URL u = new URL(url);
        for (int hop = 0; hop < 6; hop++) {
            if (!ours(u)) throw new Bad("下载地址异常，已取消");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            if (who != null) {
                who.conn = c;
                if (who.quit) { c.disconnect(); throw new Bad(""); }
            }
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(8500);
            c.setReadTimeout(15000);
            c.setRequestProperty("User-Agent", "CarTalk");
            c.setRequestProperty("Accept", accept);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (from > 0) c.setRequestProperty("Range", "bytes=" + from + "-");
            int code;
            try { code = c.getResponseCode(); }
            catch (IOException | RuntimeException e) { c.disconnect(); throw e; }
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
    String text(String url) throws IOException {
        return text(this, url, url.startsWith(API) ? "application/vnd.github+json" : "application/json, text/plain, */*");
    }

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
