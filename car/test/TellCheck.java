package com.car.talk.link;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.Random;

/** 上报问题：在本机开一个假的收件服务，看发出去的对不对、那边说不行的时候怎么说 */
public class TellCheck {
    static int bad;
    static void check(boolean ok, String name) { if (!ok) bad++; System.out.println((ok ? "  通过  " : "  失败  ") + name); }

    static volatile int code = 200;
    static volatile String reply = "{\"ok\":true,\"id\":\"R1228-AB2C\"}", got = "";
    static volatile byte[] body;
    static volatile Map<String, java.util.List<String>> head;

    static String send(File f, JSONObject o) { try { return "编号 " + Tell.send(f, o); } catch (IOException e) { return e.getMessage(); } }

    public static void main(String[] a) throws Exception {
        System.out.println("== 上报问题");
        File zip = File.createTempFile("tell", ".zip"), big = File.createTempFile("tell", ".zip");
        byte[] x = new byte[300000];
        new Random(5).nextBytes(x);
        try (FileOutputStream o = new FileOutputStream(zip)) { o.write(x); }
        String text = "昨晚八点充电时响了三次\n第二行 \"引号\" 🚗";
        JSONObject say = new JSONObject().put("what", "不该响的响了").put("text", text).put("reach", "微信 abc").put("ver", AppVersion.NAME);

        if (Tell.URL.length() == 0) check(!Tell.on() && send(zip, say).contains("还没开通"), "地址空着：不发，说清楚还没开通");
        else check(Tell.URL.startsWith("https://"), "收件地址是 https");

        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", new HttpHandler() {
            @Override public void handle(HttpExchange e) throws IOException {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                InputStream in = e.getRequestBody();
                byte[] b = new byte[8192];
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                body = o.toByteArray();
                head = e.getRequestHeaders();
                got = e.getRequestMethod() + " " + e.getRequestURI();
                byte[] r = reply.getBytes("UTF-8");
                if (code == 302) e.getResponseHeaders().add("Location", "http://127.0.0.1:1/");
                e.sendResponseHeaders(code, r.length == 0 ? -1 : r.length);
                if (r.length > 0) e.getResponseBody().write(r);
                e.close();
            }
        });
        s.start();
        Tell.to = "http://127.0.0.1:" + s.getAddress().getPort() + "/r";

        check(send(zip, say).equals("编号 R1228-AB2C"), "收下了，拿到编号");
        JSONObject back = new JSONObject(new String(Base64.getUrlDecoder().decode(head.get("X-report").get(0)), "UTF-8"));
        check(got.equals("POST /r") && Arrays.equals(body, x) && head.get("Content-type").get(0).equals("application/zip"), "日志包一个字节都不差");
        check(back.getString("text").equals(text) && back.getString("reach").equals("微信 abc"), "写的话带着换行、引号、表情也原样送到");
        check(head.get("User-agent").get(0).equals("car-megaphone") && head.get("Authorization") == null, "不带密钥，也不带机型");

        code = 429; reply = "{\"error\":\"今天收得太多了，明天再试\"}";
        check(send(zip, say).equals("今天收得太多了，明天再试"), "那边说了为什么：照着说");
        reply = "";
        check(send(zip, say).contains("太勤"), "发得太勤，那边没说话");
        code = 502; reply = "<html>bad gateway</html>";
        check(send(zip, say).contains("502"), "那边坏了：说没收下");
        code = 200; reply = "<html>请先登录 Wi-Fi</html>";
        check(send(zip, say).contains("没收下"), "被 Wi-Fi 登录页拦住，不会当成发出去了");
        reply = "{\"ok\":true,\"id\":\"<b>x\"}";
        check(send(zip, say).contains("没收下"), "编号不像样，不当真");
        code = 302; reply = "";
        check(send(zip, say).contains("302"), "叫去别的地址：不跟着走，日志不会送到别处");
        s.stop(0);
        check(send(zip, say).contains("换个网络"), "连不上：叫人换个网络");

        /* 不等传完就回绝、直接断开 */
        final ServerSocket ss = new ServerSocket(0, 5, java.net.InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(new Runnable() { @Override public void run() {
            try { while (true) try (Socket c = ss.accept()) {
                c.getInputStream().read(new byte[2000]);
                c.setSoLinger(true, 0);
            } } catch (IOException ignore) { }
        } });
        t.setDaemon(true);
        t.start();
        Tell.to = "http://127.0.0.1:" + ss.getLocalPort() + "/r";
        try (RandomAccessFile r = new RandomAccessFile(big, "rw")) { r.setLength(12 << 20); }
        check(send(big, say).contains("换个网络"), "传到一半断了：说中文，不冒英文");
        try (RandomAccessFile r = new RandomAccessFile(big, "rw")) { r.setLength((20 << 20) + 1); }
        check(send(big, say).contains("太大"), "超过 20 MB 不发");
        big.delete();
        check(send(big, say).contains("不在了"), "日志包已经清掉了：叫人重新打包");
        zip.delete();
        System.out.println(bad == 0 ? "全部通过" : bad + " 项失败");
        System.exit(bad == 0 ? 0 : 1);
    }
}
