package com.car.talk.link;

import java.io.IOException;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.LinkedHashMap;
import java.util.Map;

import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * 认人：连上以后先弄清楚对面是谁，再开始加密。
 *
 * 第一次（配对）：两边现场各造一对椭圆曲线密钥，换公钥算出同一个密钥，再由它算出 4 位数字。
 *   人看一眼车机和手机上的数字是不是一样，一样才点允许——中间有人冒充的话，数字对不上。
 *   手机先交出自己公钥的指纹、车机亮出公钥之后手机才亮，所以冒充的人没法凑出相同的数字。
 * 以后（登录）：两边互相证明手里有配对时算出的那个密钥，密钥本身从不在网上传。
 */
public final class Pair {
    private Pair() { }

    /** 认出来的对方 */
    public static final class Peer {
        public final String id, name;
        public final byte[] token;
        /** 刚刚新配对的，要存下来 */
        public final boolean fresh;
        Peer(String id, String name, byte[] token, boolean fresh) { this.id = id; this.name = name; this.token = token; this.fresh = fresh; }
    }

    /** 对方明确拒绝了，原因可以直接给人看 */
    public static final class Refused extends IOException {
        Refused(String why) { super(why); }
    }

    /** 本机认识谁；第一次见面时怎么问用户 */
    public interface Book {
        /** 不认识返回 null */
        byte[] token(String id);
        /**
         * 把数字亮给用户看。车机这边由用户决定，手机那边只是显示。
         * 手机这边，数字还没算出来时会先用空的 code 问一次：愿不愿意和这台车配对。
         * @return 还没决定返回 0，允许返回 1，不允许返回 -1。会反复调用直到有结果
         */
        int show(String id, String name, String code);
    }

    private static final int STEP = 200, GONE = 6000, WAIT = 90000;
    /** 对方不认识这台设备，或者记的密钥对不上 */
    public static final String NEW = "要重新配对";

    // ---------------------------------------------------------------- 车机

    public static Peer car(Wire w, String myId, String myName, Book book) throws IOException {
        w.timeout(8000);
        Map<String, String> hi = get(w);
        String id = need(hi, "id"), name = clip(need(hi, "name")), np = need(hi, "n"), nc = hex(random(16));
        if (Integer.parseInt(need(hi, "v")) > Wire.VERSION) { put(w, "err", "手机端比车机端新，先更新车机上的「车外喊话」"); throw new Refused("手机端版本太新"); }
        byte[] token = book.token(id);
        if (token != null) put(w, "v", "" + Wire.VERSION, "id", myId, "name", myName, "n", nc, "mac", hex(mac(token, "car|" + np + "|" + nc)));
        else put(w, "v", "" + Wire.VERSION, "id", myId, "name", myName, "n", nc);

        Map<String, String> r = get(w);
        if (r.containsKey("mac")) {
            if (token == null || !same(unhex(r.get("mac")), mac(token, "phone|" + nc + "|" + np))) { put(w, "err", NEW); throw new Refused("登录没通过"); }
            put(w, "ok", "1");
            w.secure(mac(token, "key|" + np + "|" + nc), true);
            return new Peer(id, name, token, false);
        }

        String commit = need(r, "commit");
        KeyPair me = keys();
        byte[] rc = random(16), pc = me.getPublic().getEncoded();
        put(w, "pub", hex(pc), "r", hex(rc));
        r = get(w);
        byte[] pp = unhex(need(r, "pub")), rp = unhex(need(r, "r"));
        if (!commit.equals(hex(sha(pp, rp)))) throw new Refused("配对信息不对");
        byte[] all = join(pp, pc, rp, rc);
        token = mac(agree(me, pp), "token", all);

        /* 等用户点。手机那边每秒报一次平安，走开了就不用再等 */
        String code = code(all);
        long since = System.currentTimeMillis(), heard = since;
        int say;
        while ((say = book.show(id, name, code)) == 0) {
            long now = System.currentTimeMillis();
            if (w.available() > 0) { get(w); heard = now; continue; }
            if (now - heard > GONE) throw new Refused("手机那边取消了");
            if (now - since > WAIT) { put(w, "err", "车机上一直没有人点允许"); throw new Refused("没有人点允许"); }
            pause(STEP);
        }
        if (say < 0) { put(w, "err", "车机上点了不允许"); throw new Refused("用户不允许"); }
        put(w, "ok", "1");
        while (true) {          // 点允许之前路上的平安消息读掉，手机收到 ok 后会回一个 done
            Map<String, String> m = get(w);
            if (m.containsKey("done")) break;
        }
        w.secure(mac(token, "key", all), true);
        return new Peer(id, name, token, true);
    }

    // ---------------------------------------------------------------- 手机

    public static Peer phone(Wire w, String myId, String myName, Book book) throws IOException {
        w.timeout(8000);
        String np = hex(random(16));
        put(w, "v", "" + Wire.VERSION, "id", myId, "name", myName, "n", np);
        Map<String, String> hi = ok(get(w));
        String id = need(hi, "id"), name = clip(need(hi, "name")), nc = need(hi, "n");
        byte[] token = book.token(id);
        if (token != null && hi.containsKey("mac")) {
            if (!same(unhex(hi.get("mac")), mac(token, "car|" + np + "|" + nc))) throw new IOException("这不是配对过的那台车");
            put(w, "mac", hex(mac(token, "phone|" + nc + "|" + np)));
            ok(get(w));
            w.secure(mac(token, "key|" + np + "|" + nc), false);
            return new Peer(id, name, token, false);
        }

        if (book.show(id, name, "") < 0) throw new Refused(NEW);
        KeyPair me = keys();
        byte[] rp = random(16), pp = me.getPublic().getEncoded();
        put(w, "commit", hex(sha(pp, rp)));
        Map<String, String> r = ok(get(w));
        byte[] pc = unhex(need(r, "pub")), rc = unhex(need(r, "r"));
        put(w, "pub", hex(pp), "r", hex(rp));
        byte[] all = join(pp, pc, rp, rc);
        token = mac(agree(me, pc), "token", all);
        String code = code(all);
        for (long beat = 0; ; pause(STEP)) {
            if (book.show(id, name, code) < 0) throw new Refused("已取消");
            if (w.available() > 0) { ok(get(w)); break; }
            if (System.currentTimeMillis() - beat > 1000) { beat = System.currentTimeMillis(); put(w, "wait", "1"); }
        }
        put(w, "done", "1");
        w.secure(mac(token, "key", all), false);
        return new Peer(id, name, token, true);
    }

    // ---------------------------------------------------------------- 小工具

    /** 认人阶段的消息：k=v&k=v，不依赖 JSON 库，电脑上也能测 */
    private static void put(Wire w, String... kv) throws IOException {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < kv.length; i += 2) s.append(i > 0 ? "&" : "").append(kv[i]).append('=').append(URLEncoder.encode(kv[i + 1], "UTF-8"));
        w.send(Wire.HELLO, s.toString());
    }

    private static Map<String, String> get(Wire w) throws IOException {
        Wire.Msg m = w.read();
        if (m.type != Wire.HELLO || m.data.length > 4096) throw new IOException("对方不是「车外喊话」");
        Map<String, String> r = new LinkedHashMap<String, String>();
        for (String p : m.text().split("&")) {
            int i = p.indexOf('=');
            if (i > 0) r.put(p.substring(0, i), URLDecoder.decode(p.substring(i + 1), "UTF-8"));
        }
        return r;
    }

    private static Map<String, String> ok(Map<String, String> m) throws IOException {
        if (m.containsKey("err")) throw new Refused(m.get("err"));
        return m;
    }

    private static String need(Map<String, String> m, String k) throws IOException {
        String v = m.get(k);
        if (v == null || v.length() == 0) throw new IOException("对方发来的内容不全");
        return v;
    }

    private static String clip(String s) { return s.length() > 24 ? s.substring(0, 24) : s; }

    public static byte[] random(int n) {
        byte[] b = new byte[n];
        new SecureRandom().nextBytes(b);
        return b;
    }

    private static KeyPair keys() throws IOException {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
            g.initialize(new ECGenParameterSpec("secp256r1"));
            return g.generateKeyPair();
        } catch (GeneralSecurityException e) { throw new IOException("造不出密钥：" + e.getMessage()); }
    }

    private static byte[] agree(KeyPair me, byte[] other) throws IOException {
        try {
            KeyAgreement a = KeyAgreement.getInstance("ECDH");
            a.init(me.getPrivate());
            a.doPhase(KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(other)), true);
            return a.generateSecret();
        } catch (GeneralSecurityException e) { throw new IOException("配对信息不对"); }
    }

    static byte[] mac(byte[] key, String text, byte[]... more) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(key, "HmacSHA256"));
            m.update(text.getBytes("UTF-8"));
            for (byte[] b : more) m.update(b);
            return m.doFinal();
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    private static byte[] sha(byte[]... parts) {
        try {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            for (byte[] p : parts) d.update(p);
            return d.digest();
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    private static String code(byte[] all) {
        byte[] h = sha("code".getBytes(), all);
        int v = (h[0] & 127) << 24 | (h[1] & 255) << 16 | (h[2] & 255) << 8 | h[3] & 255;
        return String.format("%04d", v % 10000);
    }

    private static boolean same(byte[] a, byte[] b) { return MessageDigest.isEqual(a, b); }

    private static byte[] join(byte[]... parts) {
        int n = 0;
        for (byte[] p : parts) n += p.length;
        byte[] r = new byte[n];
        n = 0;
        for (byte[] p : parts) { System.arraycopy(p, 0, r, n, p.length); n += p.length; }
        return r;
    }

    public static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(Character.forDigit(x >> 4 & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }

    public static byte[] unhex(String s) throws IOException {
        byte[] r = new byte[s.length() / 2];
        for (int i = 0; i < r.length; i++) {
            int a = Character.digit(s.charAt(i * 2), 16), b = Character.digit(s.charAt(i * 2 + 1), 16);
            if (a < 0 || b < 0) throw new IOException("对方发来的内容不对");
            r[i] = (byte) (a << 4 | b);
        }
        return r;
    }

    private static void pause(long ms) throws IOException {
        try { Thread.sleep(ms); } catch (InterruptedException e) { throw new IOException("已取消"); }
    }
}
