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
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/** 上报问题：在本机开一个假的云存储，看发出去的对不对、那边说不行的时候怎么说 */
public class TellCheck {
    static int bad;
    static void check(boolean ok, String name) { if (!ok) bad++; System.out.println((ok ? "  通过  " : "  失败  ") + name); }

    /** 照着回什么。@ = 收下了，回的 key 就是送来的那个 */
    static final List<String> replies = new ArrayList<String>();
    static final List<Map<String, byte[]>> got = new ArrayList<Map<String, byte[]>>();
    static volatile Map<String, List<String>> head;
    static volatile String line = "";

    static String send(File f) { try { return "编号 " + Tell.send(f); } catch (IOException e) { return e.getMessage(); } }
    static String send(File f, String... say) { replies.clear(); replies.addAll(Arrays.asList(say)); got.clear(); return send(f); }

    /** 照表单的规矩拆开：每一段的名字和内容 */
    static Map<String, byte[]> parts(byte[] b, String cut) throws IOException {
        Map<String, byte[]> r = new HashMap<String, byte[]>();
        String s = new String(b, "ISO-8859-1");
        if (!s.endsWith("\r\n--" + cut + "--\r\n")) return r;
        for (String p : s.substring(0, s.length() - cut.length() - 8).split("\r\n?--" + cut + "\r\n|^--" + cut + "\r\n")) {
            int i = p.indexOf("\r\n\r\n");
            if (i < 0) continue;
            String h = p.substring(0, i);
            r.put(h.replaceAll("(?s).*; name=\"([^\"]*)\".*", "$1"), p.substring(i + 4).getBytes("ISO-8859-1"));
            if (h.contains("filename=")) r.put("filename", h.replaceAll("(?s).*filename=\"([^\"]*)\".*", "$1").getBytes("UTF-8"));
        }
        return r;
    }

    public static void main(String[] a) throws Exception {
        System.out.println("== 上报问题");
        File zip = File.createTempFile("tell", ".zip"), big = File.createTempFile("tell", ".zip");
        byte[] x = new byte[300000];
        new Random(5).nextBytes(x);
        try (FileOutputStream o = new FileOutputStream(zip)) { o.write(x); }

        if (Tell.URL.length() == 0) check(!Tell.on() && Tell.PASS.length() == 0 && send(zip).contains("还没开通"), "地址空着：不发，说清楚还没开通");
        else {
            String[] p = Tell.PASS.split(":");
            JSONObject o = p.length == 3 ? new JSONObject(new String(Base64.getUrlDecoder().decode(p[2]), "UTF-8")) : new JSONObject();
            check(Tell.URL.startsWith("https://") && o.optInt("insertOnly") == 1 && o.optInt("isPrefixalScope") == 1 && o.optString("scope").endsWith(":r/") && o.optLong("fsizeLimit") == Tell.MOST, "凭证只能往 r/ 里添新文件，大小有限");
            check(o.optLong("deadline") > System.currentTimeMillis() / 1000 + 60 * 86400, "凭证至少还能用两个月，快到期了要换一张：python tools/report/box.py open");
        }

        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", new HttpHandler() {
            @Override public void handle(HttpExchange e) throws IOException {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                InputStream in = e.getRequestBody();
                byte[] b = new byte[8192];
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                head = e.getRequestHeaders();
                line = e.getRequestMethod() + " " + e.getRequestURI();
                Map<String, byte[]> m = parts(o.toByteArray(), head.get("Content-type").get(0).replaceAll(".*boundary=", ""));
                got.add(m);
                String r = replies.size() > 1 ? replies.remove(0) : replies.get(0);
                int code = Integer.parseInt(r.substring(0, 3));
                byte[] t = r.substring(3).trim().replace("@", "{\"hash\":\"Fh8xVqod2MQ1mocfI4S4KpRL6D98\",\"key\":\"" + new String(m.get("key"), "UTF-8") + "\"}").getBytes("UTF-8");
                if (code == 302) e.getResponseHeaders().add("Location", "http://127.0.0.1:1/");
                e.sendResponseHeaders(code, t.length == 0 ? -1 : t.length);
                if (t.length > 0) e.getResponseBody().write(t);
                e.close();
            }
        });
        s.start();
        Tell.to = "http://127.0.0.1:" + s.getAddress().getPort() + "/";
        Tell.pass = "ak:sign_-=:policy==";

        String no = send(zip, "200 @").replace("编号 ", "");
        Map<String, byte[]> m = got.get(0);
        check(no.matches("R\\d{4}-[A-Z2-9]{4}"), "收下了，拿到编号 " + no);
        check(line.equals("POST /") && Arrays.equals(m.get("file"), x) && new String(m.get("filename")).equals(no + ".zip"), "日志包一个字节都不差");
        check(new String(m.get("key")).matches("r/20\\d{6}/" + no + "\\.zip") && new String(m.get("token")).equals("ak:sign_-=:policy=="), "放在当天的文件夹里，文件名就是编号，带着上传凭证");
        check(head.get("User-agent").get(0).equals("car-megaphone") && head.get("Authorization") == null, "请求头里不带机型");

        no = send(zip, "614 {\"error\":\"file exists\"}", "200 @");
        check(no.startsWith("编号") && got.size() == 2 && !Arrays.equals(got.get(0).get("key"), got.get(1).get("key")), "编号撞上了：换一个再传");
        check(send(zip, "614 {\"error\":\"file exists\"}").contains("没收下") && got.size() == 3, "老是撞上：试三次就算了");
        check(send(zip, "401 {\"error\":\"token out of date\"}").contains("更新到最新版") && got.size() == 1, "凭证过期：叫人更新软件，不冒英文");
        check(send(zip, "413 {\"error\":\"request entity too large\"}").contains("太大"), "那边嫌大：照着说");
        check(send(zip, "502 <html>bad gateway</html>").contains("502"), "那边坏了：说没收下");
        check(send(zip, "200 <html>请先登录 Wi-Fi</html>").contains("没收下"), "被 Wi-Fi 登录页拦住，不会当成发出去了");
        check(send(zip, "200 {\"key\":\"r/别的.zip\"}").contains("没收下"), "回的不是这一份，不当真");
        check(send(zip, "302 ").contains("302"), "叫去别的地址：不跟着走，日志不会送到别处");
        s.stop(0);
        check(send(zip).contains("换个网络"), "连不上：叫人换个网络");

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
        Tell.to = "http://127.0.0.1:" + ss.getLocalPort() + "/";
        try (RandomAccessFile r = new RandomAccessFile(big, "rw")) { r.setLength(7 << 20); }
        check(send(big).contains("换个网络"), "传到一半断了：说中文，不冒英文");
        try (RandomAccessFile r = new RandomAccessFile(big, "rw")) { r.setLength((8 << 20) + 1); }
        check(send(big).contains("太大"), "超过 8 MB 不发");
        big.delete();
        check(send(big).contains("不在了"), "日志包已经清掉了：叫人重新打包");
        zip.delete();
        System.out.println(bad == 0 ? "全部通过" : bad + " 项失败");
        System.exit(bad == 0 ? 0 : 1);
    }
}
