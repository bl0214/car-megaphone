package com.car.talk.link;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 上报问题：把日志包直接传进作者的云存储空间，换回一个编号。只在用户点了「发送」以后才发。
 *
 * 代码是公开的，写进来的东西谁都拿得到，所以这里没有密钥，只有一张上传凭证：
 * 只能往那一个空间里添新文件，看不到、改不了、删不掉里面的任何东西，一份最大 8 MB。
 * 地址和凭证由 tools/report/box.py 填，见 docs/report.md。空着就是还没开通，界面上改成把日志包发给别人。
 */
public final class Tell {
    /** 收件的地址，https 开头 */
    static final String URL = "";
    /** 上传凭证 */
    static final String PASS = "";
    /** 自检时换成本机的 */
    static volatile String to = URL, pass = PASS;
    /** 再大多半不是日志了。凭证里写的也是这个数 */
    static final long MOST = 8 << 20;
    /** 没有容易看混的字，念得出来、抄得下来 */
    private static final String ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    private Tell() { }

    public static boolean on() { return to.length() > 0; }

    /** @return 编号，像 R1228-7KQM，用户拿它来问 */
    public static String send(File zip) throws IOException {
        if (!on()) throw new IOException("作者还没开通直接上报，先把日志包发给别人");
        if (zip == null || !zip.isFile()) throw new IOException("日志包不在了，重新打包一次");
        if (zip.length() > MOST) throw new IOException("日志包太大了，发给别人吧");
        for (int i = 0; i < 3; i++) {
            Date now = new Date();
            String id = "R" + new SimpleDateFormat("MMdd", Locale.US).format(now) + "-" + four();
            if (put(zip, id, "r/" + new SimpleDateFormat("yyyyMMdd", Locale.US).format(now) + "/" + id + ".zip")) return id;
        }
        throw new IOException("那边没收下，过一会儿再试");
    }

    private static String four() {
        SecureRandom r = new SecureRandom();
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 4; i++) s.append(ABC.charAt(r.nextInt(ABC.length())));
        return s.toString();
    }

    /** @return false = 这个编号有人用了，换一个 */
    private static boolean put(File zip, String id, String key) throws IOException {
        String cut = "----carmegaphone" + id;
        byte[] head = (field(cut, "key", key) + field(cut, "token", pass) + "--" + cut + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + id + ".zip\"\r\nContent-Type: application/zip\r\n\r\n").getBytes("UTF-8");
        byte[] tail = ("\r\n--" + cut + "--\r\n").getBytes("UTF-8");
        HttpURLConnection c = (HttpURLConnection) new URL(to).openConnection();
        int code;
        String key2, why;
        try {
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000);
            c.setDoOutput(true);
            c.setInstanceFollowRedirects(false);
            c.setFixedLengthStreamingMode(head.length + zip.length() + tail.length);
            c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + cut);
            c.setRequestProperty("User-Agent", "car-megaphone");
            try (OutputStream o = c.getOutputStream(); InputStream in = new FileInputStream(zip)) {
                byte[] b = new byte[16384];
                o.write(head);
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                o.write(tail);
            } catch (IOException e) {
                Log.w("Tell", "没传完: " + e);           // 那边没等传完就回绝了，下面看它说什么
            }
            code = c.getResponseCode();
            JSONObject r = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            key2 = r.optString("key");
            why = r.optString("error");
        } catch (javax.net.ssl.SSLException e) {
            Log.w("Tell", "没连上: " + e);
            throw new IOException("没连上，看看时间对不对，或者换个网络再试");
        } catch (IOException e) {
            Log.w("Tell", "没传上去: " + e);
            throw new IOException("没传上去，换个网络再试");
        } finally { c.disconnect(); }
        if (code == 200 && key2.equals(key)) return true;          // 被 Wi-Fi 登录页拦住也是 200，要看它是不是真收下了
        Log.w("Tell", "没收下: " + code + " " + why);
        if (code == 614) return false;
        throw new IOException(code == 401 ? "收件的凭证过期了，先把软件更新到最新版" : code == 413 ? "日志包太大了，发给别人吧" : "那边没收下（" + code + "），过一会儿再试");
    }

    private static String field(String cut, String name, String v) { return "--" + cut + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n" + v + "\r\n"; }

    private static JSONObject read(InputStream in) throws IOException {
        if (in == null) return new JSONObject();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[4096];
        for (int n; o.size() < 65536 && (n = in.read(b)) > 0; ) o.write(b, 0, n);
        in.close();
        try { return new JSONObject(o.toString("UTF-8")); } catch (JSONException e) { return new JSONObject(); }
    }
}
