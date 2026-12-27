package com.car.talk;

import android.content.Context;
import android.os.Environment;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 手机传音频：手机连上车机热点（或同一个 Wi-Fi），扫码打开网页就能传。
 *
 *   GET  /                 网页（assets/ui/upload.html）
 *   GET  /api/list         已有的音效和传来的歌
 *   POST /up?name=         传一段音效，进音效库
 *   POST /up_song?name=    传一首歌，按原文件保存
 *   POST /del?id=          删音效
 *   POST /del_song?name=   删歌
 *   GET  /dl?id=           把音效存回手机
 *   GET  /app.apk          手机端安装包
 *
 * 平时不开：只在「手机传音频」那一页打开时运行，或者用户自己设成一直开着。
 */
public class UploadServer {

    private static final String TAG = "UploadServer";
    public static final int PORT = 8088;
    private static final long MAX_SOUND = 40L * 1024 * 1024, MAX_SONG = 400L * 1024 * 1024;

    private final Context ctx;
    private final SoundLib lib;
    private volatile boolean running = false;
    private volatile int got = 0;
    private volatile String last = "";
    private ServerSocket server;
    private ExecutorService pool;

    UploadServer(Context c, SoundLib lib) {
        this.ctx = c;
        this.lib = lib;
    }

    boolean isRunning() { return running; }
    /** 这次打开以来收到几个文件、最后一个叫什么 */
    int got() { return got; }
    String last() { return last; }

    synchronized void start() {
        if (running) return;
        try {
            final ServerSocket ss = new ServerSocket();
            ss.setReuseAddress(true);
            ss.bind(new InetSocketAddress(PORT));
            server = ss;
            pool = Executors.newFixedThreadPool(4);
            got = 0;
            last = "";
            running = true;
            Thread t = new Thread(new Runnable() {
                @Override public void run() { loop(ss); }
            }, "cartalk-upload");
            t.setDaemon(true);
            t.start();
            Log.w(TAG, "手机传音频已打开 " + url());
        } catch (Exception e) {
            running = false;
            Log.w(TAG, "手机传音频打不开: " + e);
        }
    }

    synchronized void stop() {
        if (!running) return;
        running = false;
        try { server.close(); } catch (Exception ignore) { }
        pool.shutdown();
        Log.w(TAG, "手机传音频已关闭");
    }

    private void loop(ServerSocket ss) {
        while (running && ss == server) {
            try {
                final Socket s = ss.accept();
                s.setSoTimeout(30000);
                pool.execute(new Runnable() {
                    @Override public void run() {
                        try { handle(s); }
                        catch (Exception e) { Log.w(TAG, "连接异常: " + e); }
                        finally { try { s.close(); } catch (Exception ignore) { } }
                    }
                });
            } catch (Exception e) {
                if (running && ss == server) Log.w(TAG, "accept 异常: " + e);
            }
        }
    }

    // ================================================================
    // HTTP 请求处理
    // ================================================================

    private void handle(Socket s) throws Exception {
        InputStream in = new BufferedInputStream(s.getInputStream(), 65536);
        OutputStream out = s.getOutputStream();

        String reqLine = readLine(in);
        if (reqLine == null) return;
        String[] parts = reqLine.split(" ");
        if (parts.length < 2) return;
        boolean post = "POST".equals(parts[0]);
        String path = parts[1], query = "", host = "", origin = "", line;
        long len = 0;
        while ((line = readLine(in)) != null && line.length() > 0) {
            int colon = line.indexOf(':');
            if (colon <= 0) continue;
            String k = line.substring(0, colon).trim().toLowerCase(), v = line.substring(colon + 1).trim();
            if (k.equals("content-length")) {
                try { len = Long.parseLong(v); } catch (NumberFormatException e) { len = -1; }
            } else if (k.equals("host")) host = v;
            else if (k.equals("origin")) origin = v;
        }
        int q = path.indexOf('?');
        if (q >= 0) { query = path.substring(q + 1); path = path.substring(0, q); }

        /* 手机上别的网页不能借用户的浏览器往车机里塞东西、删东西 */
        if (origin.length() > 0 && !origin.equals("http://" + host)) { fail(out, 403, "拒绝访问"); return; }

        if (!post) {
            if (path.equals("/")) send(out, 200, "text/html; charset=utf-8", asset("ui/upload.html"));
            else if (path.equals("/api/list")) json(out, list());
            else if (path.equals("/app.apk")) app(out);
            else if (path.equals("/dl")) download(out, param(query, "id"));
            else fail(out, 404, "没有这个页面");
            return;
        }
        String name = param(query, "name");
        try {
            if (path.equals("/up")) {
                if (len <= 0 || len > MAX_SOUND) throw new Exception("音效文件最大 40 MB，长的请当歌曲传");
                SoundLib.Sound snd = lib.add(name, readBody(in, (int) len));
                received(snd.name);
                json(out, TalkHost.ok().put("name", snd.name));
            } else if (path.equals("/up_song")) {
                if (len <= 0 || len > MAX_SONG) throw new Exception("歌曲文件最大 400 MB");
                File f = MusicLib.receive(ctx, name, in, len);
                MusicEngine.get(ctx).lib.scanAsync();
                received(f.getName());
                json(out, TalkHost.ok().put("name", f.getName()));
            } else if (path.equals("/del")) {
                lib.delete(param(query, "id"));
                json(out, TalkHost.ok());
            } else if (path.equals("/del_song")) {
                /* 只认目录里真实存在的文件名，带路径的一律找不到 */
                for (File f : songs()) if (f.getName().equals(name)) f.delete();
                MusicEngine.get(ctx).lib.scanAsync();
                json(out, TalkHost.ok());
            } else {
                fail(out, 404, "没有这个功能");
            }
        } catch (Exception e) {
            json(out, TalkHost.errObj(e.getMessage() == null ? "没传成功" : e.getMessage()));
            /* 连接里剩下的内容读掉一些，浏览器才收得到上面这句话 */
            s.setSoTimeout(1500);
            byte[] drop = new byte[65536];
            try { for (int i = 0; i < 4000 && in.read(drop) > 0; i++) { } } catch (Exception ignore) { }
        }
    }

    private void received(String name) {
        last = name;
        got++;
    }

    private File[] songs() {
        File[] a = MusicLib.uploadDir(ctx).listFiles();
        return a == null ? new File[0] : a;
    }

    private JSONObject list() throws Exception {
        JSONArray a = new JSONArray(), b = new JSONArray();
        for (SoundLib.Sound s : lib.all()) {
            a.put(new JSONObject().put("id", s.id).put("name", s.name).put("sec", Math.round(s.dur * 10) / 10.0));
        }
        for (File f : songs()) {
            if (!f.isFile() || !MusicLib.playable(f.getName())) continue;
            b.put(new JSONObject().put("name", f.getName()).put("mb", Math.round(f.length() / 104857.6) / 10.0));
        }
        return TalkHost.ok().put("sounds", a).put("songs", b).put("app", appSize());
    }

    /** 手机端安装包跟着车机端一起打包，手机扫码就能装，不用上网 */
    private static final String APP = "phone/CarTalkPhone.apk";

    private int appSize() {
        try {
            InputStream in = ctx.getAssets().open(APP);
            try { return in.available(); } finally { in.close(); }
        } catch (Exception e) { return 0; }
    }

    private void app(OutputStream out) throws Exception {
        if (appSize() == 0) { fail(out, 404, "这个版本里没有带手机端"); return; }
        byte[] b = asset(APP);
        head(out, 200, "application/vnd.android.package-archive", b.length, "Content-Disposition: attachment; filename=CarTalkPhone.apk\r\n");
        out.write(b);
        out.flush();
    }

    private void download(OutputStream out, String id) throws Exception {
        SoundLib.Sound s = lib.byId(id);
        Clip c = s == null ? null : lib.clip(s);
        if (c == null) { fail(out, 404, "这个音效已经不在了"); return; }
        byte[] wav = WavUtil.pcmToWav(c.pcm, c.rate);
        String n = java.net.URLEncoder.encode(s.name + ".wav", "UTF-8").replace("+", "%20");
        head(out, 200, "audio/wav", wav.length, "Content-Disposition: attachment; filename*=UTF-8''" + n + "\r\n");
        out.write(wav);
        out.flush();
    }

    private static String param(String query, String key) {
        if (query == null || query.length() == 0) return "";
        for (String kv : query.split("&")) {
            int eq = kv.indexOf('=');
            if (eq < 0) continue;
            if (!kv.substring(0, eq).equals(key)) continue;
            try { return URLDecoder.decode(kv.substring(eq + 1), "UTF-8"); }
            catch (Exception e) { return kv.substring(eq + 1); }
        }
        return "";
    }

    private static String readLine(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) >= 0) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 8192) break;
        }
        if (c < 0 && b.size() == 0) return null;
        return new String(b.toByteArray(), "UTF-8");
    }

    private static byte[] readBody(InputStream in, int len) throws Exception {
        byte[] out = new byte[len];
        int off = 0;
        while (off < len) {
            int r = in.read(out, off, len - off);
            if (r < 0) throw new Exception("没传完，网络断了");
            off += r;
        }
        return out;
    }

    private static void head(OutputStream out, int code, String mime, int len, String extra) throws Exception {
        out.write(("HTTP/1.1 " + code + (code == 200 ? " OK" : " Error") + "\r\n"
                + "Content-Type: " + mime + "\r\nContent-Length: " + len + "\r\n" + extra
                + "Cache-Control: no-store\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
    }

    private static void send(OutputStream out, int code, String mime, byte[] body) throws Exception {
        head(out, code, mime, body.length, "");
        out.write(body);
        out.flush();
    }

    private static void json(OutputStream out, JSONObject o) throws Exception {
        send(out, 200, "application/json; charset=utf-8", o.toString().getBytes("UTF-8"));
    }

    private static void fail(OutputStream out, int code, String text) throws Exception {
        send(out, code, "text/plain; charset=utf-8", text.getBytes("UTF-8"));
    }

    private byte[] asset(String path) throws Exception {
        InputStream in = ctx.getAssets().open(path);
        try {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) > 0) b.write(buf, 0, r);
            return b.toByteArray();
        } finally { in.close(); }
    }

    // ================================================================
    // 地址与二维码
    // ================================================================

    /** 返回所有可达的局域网私有 IPv4 地址（优先 wlan/ap/swlan 热点接口） */
    public static List<String> allLanIps() {
        List<String> preferred = new ArrayList<String>();
        List<String> others = new ArrayList<String>();
        try {
            List<NetworkInterface> nis = Collections.list(NetworkInterface.getNetworkInterfaces());
            for (NetworkInterface ni : nis) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String nm = ni.getName() == null ? "" : ni.getName().toLowerCase();
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String ip = a.getHostAddress();
                    if (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.")) {
                        if (nm.startsWith("wlan") || nm.startsWith("ap") || nm.startsWith("swlan")) {
                            preferred.add(ip);
                        } else {
                            others.add(ip);
                        }
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "取局域网地址失败: " + e);
        }
        Set<String> all = new LinkedHashSet<String>();
        all.addAll(preferred);
        all.addAll(others);
        return new ArrayList<String>(all);
    }

    public static String bestIp() {
        List<String> ips = allLanIps();
        return ips.isEmpty() ? "" : ips.get(0);
    }

    public static String url() {
        String ip = bestIp();
        return ip.length() == 0 ? "" : "http://" + ip + ":" + PORT;
    }

    public static byte[] qrPng(String text, int scale) {
        if (text == null || text.length() == 0) return null;
        try {
            boolean[][] m = QrCode.encode(text);
            int n = m.length;
            int quiet = 4;
            int w = (n + quiet * 2) * scale;
            int[] px = new int[w * w];
            java.util.Arrays.fill(px, 0xFFFFFFFF);
            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    if (!m[r][c]) continue;
                    int y0 = (r + quiet) * scale, x0 = (c + quiet) * scale;
                    for (int dy = 0; dy < scale; dy++) {
                        int base = (y0 + dy) * w + x0;
                        for (int dx = 0; dx < scale; dx++) px[base + dx] = 0xFF000000;
                    }
                }
            }
            android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(
                    w, w, android.graphics.Bitmap.Config.ARGB_8888);
            b.setPixels(px, 0, w, 0, 0, w, w);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, bo);
            b.recycle();
            return bo.toByteArray();
        } catch (Throwable t) {
            Log.w(TAG, "生成二维码失败: " + t);
            return null;
        }
    }

    // ================================================================
    // U 盘与车机本地音频扫描
    // ================================================================

    /** 挑文件用 */
    interface Want { boolean ok(String name); }
    static final Want SOUND = new Want() { @Override public boolean ok(String n) { return MusicLib.playable(n); } };
    static final Want PICTURE = new Want() { @Override public boolean ok(String n) { return n.toLowerCase().matches(".+\\.(jpe?g|png|webp|bmp|gif)"); } };

    public static JSONArray scanUsb(int maxDepth) {
        JSONArray out = new JSONArray();
        scanUsb(maxDepth, out, SOUND);
        return out;
    }

    static void scanUsb(int maxDepth, JSONArray out, Want want) {
        String[] roots = {"/storage", "/mnt/media_rw", "/mnt/usb", "/udisk"};
        for (String root : roots) {
            File d = new File(root);
            if (!d.isDirectory()) continue;
            File[] kids = d.listFiles();
            if (kids == null) continue;
            for (File k : kids) {
                String n = k.getName();
                if (n.equals("emulated") || n.equals("self") || n.equals("sdcard0")) continue;
                walk(k, 0, maxDepth, out, want);
            }
        }
    }

    /** 车机本地放音频的几个目录。App 自己存的音效不算，那些已经在音效页里了 */
    public static JSONArray scanLocalAudio() {
        JSONArray out = new JSONArray();
        File sd = Environment.getExternalStorageDirectory();
        String[] dirs = {"Download", "Music", "Recordings"};
        for (String d : dirs) walk(new File(sd, d), 0, 2, out);
        return out;
    }

    static void walk(File dir, int depth, int maxDepth, JSONArray out) { walk(dir, depth, maxDepth, out, SOUND); }

    static void walk(File dir, int depth, int maxDepth, JSONArray out, Want want) {
        if (depth > maxDepth || out.length() > 2000) return;
        File[] kids = dir.listFiles();
        if (kids == null) return;
        /* 先文件后文件夹，各按名字排 */
        java.util.Arrays.sort(kids, new java.util.Comparator<File>() {
            @Override public int compare(File x, File y) {
                boolean dx = x.isDirectory(), dy = y.isDirectory();
                return dx != dy ? (dx ? 1 : -1) : x.getName().compareToIgnoreCase(y.getName());
            }
        });
        for (File f : kids) {
            if (f.isDirectory()) {
                if (!f.getName().startsWith(".")) walk(f, depth + 1, maxDepth, out, want);
            } else {
                if (f.getName().startsWith(".") || !want.ok(f.getName())) continue;
                try {
                    out.put(new JSONObject().put("path", f.getAbsolutePath()).put("name", f.getName())
                            .put("dir", dir.getName()).put("size", f.length()));
                } catch (Exception ignore) { }
            }
        }
    }

    public static byte[] readFile(File f) throws Exception {
        if (f.length() > 40L * 1024 * 1024) throw new Exception("这个文件超过 40 MB，当音效太大了，先剪短再导入");
        byte[] out = new byte[(int) f.length()];
        InputStream in = new FileInputStream(f);
        try {
            int off = 0;
            while (off < out.length) {
                int r = in.read(out, off, out.length - off);
                if (r < 0) break;
                off += r;
            }
        } finally { in.close(); }
        return out;
    }
}
