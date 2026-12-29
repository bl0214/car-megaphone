package com.car.talk.link;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.MalformedURLException;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.SSLException;

/**
 * 和一个「兼容 OpenAI 接口」的 AI 服务说话：硅基流动、DeepSeek、阿里百炼、智谱、Kimi、豆包、OpenAI，或者自己电脑上跑的。
 * 只用大家都认的那几样：GET /models、POST /chat/completions 加流式返回。别的参数一概不带，带了有的服务会报错。
 * 密钥只放在请求头里，不写进日志，服务报错时说的话里要是带着它也抹掉。
 *
 * 一个对象问一次，问完就扔。都会卡住等网络，不能在主线程上用。
 */
public final class Ai {
    /** 连哪里、用哪把钥匙、用哪个模型 */
    public static final class Site {
        final String url, key, model;
        public Site(String url, String key, String model) { this.url = url; this.key = key; this.model = model; }
    }

    /** 能直接给用户看的原因 */
    public static final class Bad extends IOException {
        /** 服务回的数字，0 = 不是服务说的 */
        final int code;
        Bad(String s) { this(0, s); }
        Bad(int code, String s) { super(s); this.code = code; }
    }

    public interface Ear {
        /** 又来了一截。think = 这是它在琢磨，不是答案 */
        void more(String text, boolean think);
    }

    private static final int CONNECT_MS = 10000, MOST = 12000, BODY = 2 << 20;
    /** 隔这么久一个字都没有、一共说了这么久，就不等了 */
    static int READ_MS = 90000, LONG_MS = 180000;

    private final Site site;
    private volatile Closeable line;
    private volatile boolean off;

    public Ai(Site site) { this.site = site; }

    /** 不等了。断开连接有时要卡一下，不能让点停的人跟着等 */
    public void stop() {
        off = true;
        final Closeable c = line;
        if (c != null) new Thread(new Runnable() { @Override public void run() { shut(c); } }, "ai-stop").start();
    }
    /** 点停的和正在读的会同时来关，慢一步的那个可能抛空指针 */
    private static void shut(Closeable c) { if (c != null) try { c.close(); } catch (IOException | RuntimeException ignore) { } }

    // ---------------------------------------------------------------- 地址

    private static final Pattern IP = Pattern.compile("(\\d{1,3})\\.(\\d{1,3})\\.\\d{1,3}\\.\\d{1,3}");

    /** 自己家里、车里网络上的地址，用不着加密 */
    static boolean home(String host) {
        Matcher m = IP.matcher(host);
        if (!m.matches()) return !host.contains(".") && host.length() > 0 || host.endsWith(".local") || host.endsWith(".lan");
        int a = Integer.parseInt(m.group(1)), b = Integer.parseInt(m.group(2));
        return a == 10 || a == 127 || a == 192 && b == 168 || a == 172 && b >= 16 && b <= 31 || a == 169 && b == 254 || a == 100 && b >= 64 && b <= 127;
    }

    /** 用户填的地址收拾一下：全角符号改过来，去掉多余的尾巴，没写 https 的补上，没写 /v1 的补上 */
    public static String url(String s) throws Bad {
        s = s.replaceAll("[\\s\\u3000]+", "").replace('。', '.').replace('：', ':').replace('／', '/').replaceFirst("(?i)(/chat/completions|/completions|/models)?/*$", "");
        if (s.matches("(?i)(https?:?)?")) throw new Bad("请填写接口地址");
        try {
            if (!s.contains("://")) s = (home(new URL("http://" + s).getHost()) ? "http://" : "https://") + s;
            URL u = new URL(s);
            String host = u.getHost();
            boolean safe = u.getProtocol().equalsIgnoreCase("https");
            if (!safe && !u.getProtocol().equalsIgnoreCase("http") || !host.matches("[A-Za-z0-9._-]+") || u.getUserInfo() != null || u.getQuery() != null || u.getRef() != null) throw new Bad("地址格式不对，例如 https://api.siliconflow.cn/v1");
            if (!safe && !home(host)) throw new Bad("公网地址必须用 https，http 只能用于局域网");
            return u.getPath().length() == 0 && !host.equals("api.deepseek.com") ? s + "/v1" : s;
        } catch (MalformedURLException e) { throw new Bad("地址格式不对，例如 https://api.siliconflow.cn/v1"); }
    }
    static String host(String url) {
        try { return new URL(url).getHost(); } catch (MalformedURLException e) { return ""; }
    }

    // ---------------------------------------------------------------- 有哪些模型

    /** 不是拿来聊天的 */
    private static final Pattern OTHER = Pattern.compile("(?i)embed|rerank|bge-|whisper|tts|speech|voice|audio|asr|image|video|flux|diffusion|wan\\d|ocr|moderation|dall|sora|realtime|transcri|translat|(?<![a-z])mt(?![a-z])");
    /** 便宜又快的，聊天、看日志够用了。靠前的先挑 */
    private static final String[] LIKE = {"deepseek.*flash", "qwen.*flash", "glm.*flash", "doubao.*(flash|turbo|lite)", "qwen.*(turbo|plus)", "deepseek-(chat|v\\d)", "kimi|moonshot", "gpt.*mini", "glm", "qwen", "gpt"};

    /** 能聊天的模型。服务不给这个清单的话是空的；密钥不对会直接说 */
    public List<String> models() throws IOException {
        List<String> l = new ArrayList<String>();
        Reply r = open("/models" + (host(site.url).contains("siliconflow") ? "?sub_type=chat" : ""), null);
        try {
            String s = all(r.in);
            if (r.code == 401 || r.code == 402 || r.code == 403) throw bad(r.code, s);
            if (r.code != 200) return l;
            JSONObject o = new JSONObject(s);
            JSONArray a = o.optJSONArray("data");
            if (a == null) a = o.optJSONArray("models");
            for (int i = 0; a != null && i < a.length() && l.size() < 400; i++) {
                JSONObject m = a.optJSONObject(i);
                String id = m == null ? a.optString(i) : text(m, "id").length() > 0 ? text(m, "id") : text(m, "name");
                if (id.length() > 0 && id.length() <= 100 && !OTHER.matcher(id).find() && !l.contains(id)) l.add(id);
            }
        } catch (JSONException ignore) {
        } catch (IOException e) { throw tell(e); }
        finally { r.close(); }
        Collections.sort(l, String.CASE_INSENSITIVE_ORDER);
        return l;
    }

    /** 替用户挑一个。Pro/ 开头的在硅基流动上要充值才能用，放后面 */
    public static String pick(List<String> ids) {
        for (int round = 0; round < 2; round++) for (String like : LIKE) {
            Pattern p = Pattern.compile("(?i)" + like);
            for (int i = ids.size() - 1; i >= 0; i--) if (p.matcher(ids.get(i)).find() && ids.get(i).startsWith("Pro/") == (round == 1)) return ids.get(i);      // 从后往前：版本号大的在后面
        }
        return ids.isEmpty() ? "" : ids.get(0);
    }

    // ---------------------------------------------------------------- 问一次

    /** @return 整段回答，不含它琢磨的过程 */
    public String ask(JSONArray messages, Ear ear) throws IOException {
        long end = System.currentTimeMillis() + LONG_MS;
        Reply r;
        try { r = open("/chat/completions", new JSONObject().put("model", site.model).put("messages", messages).put("stream", true).toString().getBytes("UTF-8")); }
        catch (JSONException e) { throw new Bad("请求生成失败"); }
        try {
            if (r.code != 200) throw bad(r.code, all(r.in));
            Talk t = new Talk(ear);
            StringBuilder rest = new StringBuilder();
            for (String s; (s = line(r.in)) != null; ) {
                if (off) throw new Bad("已停止");
                if (System.currentTimeMillis() > end || t.out.length() > MOST) { t.finish = "length"; break; }
                if (s.startsWith("data:")) {
                    s = s.substring(5).trim();
                    if (s.equals("[DONE]")) break;
                    if (s.length() > 0) t.take(s);
                } else if (t.quiet && !s.startsWith(":") && !s.startsWith("event:") && rest.length() < BODY) rest.append(s).append('\n');      // 有的服务不会一截一截给，一次给完
            }
            if (off) throw new Bad("已停止");
            if (t.quiet && rest.toString().trim().length() > 0) t.take(rest.toString());
            return t.end();
        } catch (JSONException e) {
            throw new Bad("返回内容无法识别，服务可能不兼容 OpenAI 接口");
        } catch (IOException e) { throw tell(e); }
        finally { r.close(); }
    }

    /** 把一截一截的回答拼起来。思考过程有的放在 reasoning_content 里，有的写在 <think> 里 */
    private final class Talk {
        final Ear ear;
        final StringBuilder out = new StringBuilder();
        String finish = "", hold = "";
        /** 还没来过一截 */
        boolean quiet = true, inside, thought;

        Talk(Ear ear) { this.ear = ear; }

        void take(String json) throws JSONException, Bad {
            JSONObject o = new JSONObject(json);
            JSONArray a = o.optJSONArray("choices");
            if (!o.isNull("error") || a == null && (o.has("message") || o.has("msg"))) throw bad(o.optInt("status", o.optInt("code")), json);
            quiet = false;
            if (a == null || a.length() == 0) return;             // 末尾只报用量的那一截
            JSONObject c = a.getJSONObject(0), d = c.optJSONObject("delta");
            if (d == null) d = c.optJSONObject("message");
            if (d != null) {
                tell(text(d, "reasoning_content"), true);
                tell(text(d, "reasoning"), true);
                say(text(d, "content"));
            }
            if (!c.isNull("finish_reason")) finish = c.optString("finish_reason");
        }

        private void say(String s) {
            hold += s;
            while (hold.length() > 0) {
                String tag = inside ? "</think>" : "<think>";
                int i = hold.indexOf(tag);
                if (i >= 0) {
                    tell(hold.substring(0, i), inside);
                    hold = hold.substring(i + tag.length());
                    inside = !inside;
                    continue;
                }
                int keep = Math.min(tag.length() - 1, hold.length());        // 标记可能只来了半截，留着等下一截
                while (keep > 0 && !tag.startsWith(hold.substring(hold.length() - keep))) keep--;
                tell(hold.substring(0, hold.length() - keep), inside);
                hold = hold.substring(hold.length() - keep);
                return;
            }
        }

        private void tell(String s, boolean think) {
            if (s.length() == 0) return;
            if (think) thought = true; else out.append(s);
            if (ear != null) ear.more(s, think);
        }

        String end() throws Bad {
            tell(hold, inside);
            String s = out.toString().trim();
            if (s.length() == 0) throw new Bad(finish.matches("content_filter|sensitive") ? "服务拒绝回答，请换个说法" : thought ? "没有给出答案，请重试或换个模型" : "回答为空，请重试或换个模型");
            return finish.equals("length") ? s + "……（内容过长，已截断）" : s;
        }
    }

    /** 可能是字，可能是 null，也可能是 [{type:text, text:…}] */
    private static String text(JSONObject o, String k) {
        if (o.isNull(k)) return "";
        JSONArray a = o.optJSONArray(k);
        if (a == null) return o.optString(k);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i) != null) b.append(text(a.optJSONObject(i), "text"));
        return b.toString();
    }

    // ---------------------------------------------------------------- 没成的原因

    private Bad bad(int code, String body) {
        String m = "";
        try {
            JSONObject o = new JSONObject(body), e = o.optJSONObject("error");
            for (JSONObject x : new JSONObject[]{e, o}) for (String k : new String[]{"message", "msg", "error", "detail"}) if (m.length() == 0 && x != null && x.optJSONObject(k) == null) m = text(x, k);
        } catch (JSONException e) { m = body.trim().startsWith("<") ? "" : body; }
        m = clean(m);
        String why = code == 400 || code == 422 ? "请求有误，模型名可能不对" : code == 401 ? "密钥不对或已失效" : code == 402 ? "账户余额不足"
                : code == 403 ? "密钥没有权限，可能需要实名或充值" : code == 404 ? "模型或接口地址不存在" : code == 413 ? "内容过长"
                : code == 429 ? "请求太频繁或额度已用完，请稍后再试" : code >= 500 && code < 600 ? "服务繁忙或故障，请稍后再试" : code >= 300 && code < 400 ? "地址会跳转，请填写跳转后的地址" : "服务返回错误";
        Log.w("Ai", "服务回了 " + code + "：" + m);
        return new Bad(code, why + (m.length() > 0 ? "（" + m + "）" : ""));
    }

    private String clean(String s) {
        if (site.key.length() > 3) s = s.replace(site.key, "…");
        s = s.replaceAll("\\s+", " ").replaceAll("sk-[A-Za-z0-9_-]{4,}", "sk-…").replaceAll("^\"|\"$", "").trim();
        return s.length() > 120 ? s.substring(0, 119) + "…" : s;
    }

    private Bad tell(IOException e) {
        if (off) return new Bad("已停止");
        if (e instanceof Bad) return (Bad) e;
        Log.w("Ai", "没连成: " + e);
        return new Bad(e instanceof UnknownHostException ? "找不到这个地址，请检查网络和地址" : e instanceof SocketTimeoutException ? "响应超时，请检查网络或稍后再试"
                : e instanceof SSLException ? "加密连接失败，请检查日期时间或换个网络" : e instanceof java.net.ConnectException || e instanceof java.net.NoRouteToHostException ? "连不上这个地址" : "网络中断，请重试");
    }

    // ---------------------------------------------------------------- 收发

    private static final class Reply {
        int code;
        InputStream in;
        Closeable line;
        void close() { shut(line); }
    }

    /** @param body null = 只是取东西 */
    private Reply open(String path, final byte[] body) throws IOException {
        if (off) throw new Bad("已停止");
        try {
            final URL u = new URL(site.url + path);
            if (!u.getProtocol().equalsIgnoreCase("https")) return plain(u, body);
            return Net.run(new Net.Job<Reply>() { @Override public Reply run() throws IOException { if (off) throw new Bad("已停止"); return safe(u, body); } });
        } catch (IOException e) {
            shut(line);
            throw tell(e);
        }
    }

    private Reply safe(URL u, byte[] body) throws IOException {
        final HttpURLConnection c = (HttpURLConnection) u.openConnection();
        Reply r = new Reply();
        line = r.line = new Closeable() { @Override public void close() { c.disconnect(); } };
        c.setConnectTimeout(CONNECT_MS);
        c.setReadTimeout(READ_MS);
        c.setInstanceFollowRedirects(false);          // 别把密钥带到别处去
        c.setUseCaches(false);
        for (String[] h : head(body)) c.setRequestProperty(h[0], h[1]);
        if (body != null) {
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(body.length);
            try (OutputStream o = c.getOutputStream()) { o.write(body); }
        }
        r.code = c.getResponseCode();
        InputStream in = r.code >= 400 ? c.getErrorStream() : c.getInputStream();
        r.in = in == null ? new ByteArrayInputStream(new byte[0]) : new BufferedInputStream(in);
        return r;
    }

    private String[][] head(byte[] body) {
        List<String[]> l = new ArrayList<String[]>();
        if (site.key.length() > 0) l.add(new String[]{"Authorization", "Bearer " + site.key});
        l.add(new String[]{"User-Agent", "Mozilla/5.0 (Android)"});   // 系统默认的会带上车机、手机的型号。也不用说是哪个软件在问
        l.add(new String[]{"Accept", body == null ? "application/json" : "text/event-stream, application/json"});
        l.add(new String[]{"Accept-Encoding", "identity"});           // 压缩了就不是一截一截来的了
        if (body != null) l.add(new String[]{"Content-Type", "application/json; charset=utf-8"});
        return l.toArray(new String[0][]);
    }

    /** 自己家里的服务多半没有 https，而系统不让软件用它自带的那套去连 http，所以自己收发 */
    private Reply plain(URL u, byte[] body) throws IOException {
        final Socket s = new Socket();
        Reply r = new Reply();
        line = r.line = s;
        int port = u.getPort() < 0 ? 80 : u.getPort();
        s.connect(new InetSocketAddress(u.getHost(), port), CONNECT_MS);
        s.setSoTimeout(READ_MS);
        StringBuilder h = new StringBuilder(body == null ? "GET " : "POST ").append(u.getFile()).append(" HTTP/1.1\r\nHost: ").append(u.getHost()).append(':').append(port).append("\r\nConnection: close\r\n");
        for (String[] x : head(body)) h.append(x[0]).append(": ").append(x[1]).append("\r\n");
        if (body != null) h.append("Content-Length: ").append(body.length).append("\r\n");
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(h.append("\r\n").toString().getBytes("UTF-8"));
        if (body != null) o.write(body);
        s.getOutputStream().write(o.toByteArray());

        final InputStream in = new BufferedInputStream(s.getInputStream());
        Matcher m = Pattern.compile("HTTP/1\\.\\d (\\d{3}).*").matcher(String.valueOf(line(in)));
        if (!m.matches()) throw new Bad("这个地址不是 AI 服务");
        r.code = Integer.parseInt(m.group(1));
        boolean pieces = false;
        long size = -1;
        for (String x; (x = line(in)) != null && x.length() > 0; ) {
            String k = x.toLowerCase(java.util.Locale.US);
            if (k.startsWith("transfer-encoding:")) pieces = k.contains("chunked");
            if (k.startsWith("content-length:")) size = Long.parseLong(k.substring(15).trim());
        }
        r.in = new Body(in, pieces, size);
        return r;
    }

    /** HTTP 回答的正文：一块一块的、写明长度的、一直到断开的，都读成一整条 */
    private static final class Body extends InputStream {
        private final InputStream in;
        private final boolean pieces;
        /** 这一块还剩多少，-1 = 一直读到断开 */
        private long left;
        private boolean first = true, over;

        Body(InputStream in, boolean pieces, long size) { this.in = in; this.pieces = pieces; left = pieces ? 0 : size; }

        @Override public int read() throws IOException {
            if (pieces && left == 0 && !over) {
                if (!first) line(in);                         // 上一块末尾的换行
                first = false;
                String n = line(in);
                try { left = n == null ? 0 : Long.parseLong(n.replaceFirst(";.*", "").trim(), 16); }
                catch (NumberFormatException e) { throw new IOException("块的长度不对"); }
                over = left == 0;
            }
            if (over || left == 0) return -1;
            int b = in.read();
            if (b >= 0 && left > 0) left--;
            return b;
        }
    }

    /** 读一行，去掉行尾。按字节切开再当成 UTF-8，汉字不会被截成两半 */
    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) >= 0 && b != '\n') if (o.size() < BODY) o.write(b);
        if (b < 0 && o.size() == 0) return null;
        String s = o.toString("UTF-8");
        return s.endsWith("\r") ? s.substring(0, s.length() - 1) : s;
    }

    private static String all(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (int b; (b = in.read()) >= 0 && o.size() < BODY; ) o.write(b);
        return o.toString("UTF-8");
    }
}
