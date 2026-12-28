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
import java.util.Base64;

/**
 * 上报问题：把日志包连同一句说明发给作者，换回一个编号。只在用户点了「发送」以后才发。
 *
 * 收的那一头是个小服务，怎么架见 docs/report.md。软件里只有它的地址，没有任何密钥：
 * 代码是公开的，写进来的密钥谁都拿得到。地址空着就是还没开通，界面上改成把日志包发给别人。
 */
public final class Tell {
    /** 收件的地址，https 开头 */
    static final String URL = "";
    /** 自检时换成本机的 */
    static volatile String to = URL;
    /** 再大多半不是日志了 */
    static final long MOST = 20 << 20;

    private Tell() { }

    public static boolean on() { return to.length() > 0; }

    /**
     * @param about 哪里不对、哪一版，会写进作者看到的那一条里：what text reach app ver car phone
     * @return 编号，用户拿它来问
     */
    public static String send(File zip, JSONObject about) throws IOException {
        if (!on()) throw new IOException("作者还没开通直接上报，先把日志包发给别人");
        if (zip == null || !zip.isFile()) throw new IOException("日志包不在了，重新打包一次");
        if (zip.length() > MOST) throw new IOException("日志包太大了，发给别人吧");
        HttpURLConnection c = (HttpURLConnection) new URL(to).openConnection();
        String why;
        try {
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000);
            c.setDoOutput(true);
            c.setInstanceFollowRedirects(false);
            c.setFixedLengthStreamingMode(zip.length());
            c.setRequestProperty("Content-Type", "application/zip");
            c.setRequestProperty("User-Agent", "car-megaphone");
            c.setRequestProperty("X-Report", Base64.getUrlEncoder().withoutPadding().encodeToString(about.toString().getBytes("UTF-8")));
            try (OutputStream o = c.getOutputStream(); InputStream in = new FileInputStream(zip)) {
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            } catch (IOException e) {
                Log.w("Tell", "没传完: " + e);           // 那边没等传完就回绝了，下面看它说什么
            }
            int code = c.getResponseCode();
            JSONObject r = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            String id = r.optString("id");
            if (code == 200 && id.matches("[A-Z0-9-]{4,20}")) return id;
            why = r.optString("error").length() > 0 ? r.optString("error") : code == 429 ? "发得太勤了，过几分钟再试" : "那边没收下（" + code + "），过一会儿再试";
        } catch (javax.net.ssl.SSLException e) {
            Log.w("Tell", "没连上: " + e);
            why = "没连上，看看时间对不对，或者换个网络再试";
        } catch (IOException e) {
            Log.w("Tell", "没传上去: " + e);
            why = "没传上去，换个网络再试";
        } finally { c.disconnect(); }
        throw new IOException(why);
    }

    private static JSONObject read(InputStream in) throws IOException {
        if (in == null) return new JSONObject();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[4096];
        for (int n; o.size() < 65536 && (n = in.read(b)) > 0; ) o.write(b, 0, n);
        in.close();
        try { return new JSONObject(o.toString("UTF-8")); } catch (JSONException e) { return new JSONObject(); }
    }
}
