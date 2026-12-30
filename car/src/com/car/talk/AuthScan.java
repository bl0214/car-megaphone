package com.car.talk;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * 车外系统要 root 密码时（坦克 500 这类车），在车主明确勾选并知道风险后，
 * 试几个固定的通用密码，看哪个能登录。
 *
 * 守着这些规矩：
 *  - 只试写死的小清单：空、root、qnxroot、tank。绝不含 VIN、车架号这类隐私。
 *  - 一个一个来，每个只试一次；两次之间停一下，不猛敲。
 *  - 一旦像是被锁了（提示里出现锁定字样，或先前能到登录、这次连不上了），立刻停。
 *  - 找到了只把密码放进运行时配置（{@link ChannelConfig#set}），由调用方存到本机；
 *    绝不写进可互传的车型配置，也绝不回传或打印密码本身。
 *  - 默认关闭，必须由界面明确发起。
 *
 * 不引安卓，单独编译，便于离线自检。
 */
public final class AuthScan {
    /** 候选：[密码, 给人看的名字]。写死，不猜 VIN/车架号。 */
    static final String[][] CANDS = {{"", "空密码"}, {"root", "root"}, {"qnxroot", "qnxroot"}, {"tank", "tank"}};
    private static final int CONNECT_MS = 900, READ_MS = 2000, GAP_MS = 700;

    private AuthScan() { }

    /** 一次尝试的结果 */
    enum Try { OK, WRONG, LOCKED, BUSY, DOWN }

    /** 这次结果 + 之前是否到过登录 → 要不要停、怎么说。返回 null 表示继续下一个。 */
    static String verdict(Try t, boolean reachedBefore) {
        switch (t) {
            case OK: return "hit";
            case LOCKED: return "locked";
            case BUSY: return "busy";
            case DOWN: return reachedBefore ? "locked" : "down";   // 先前能到登录、这次连不上 → 疑似被锁
            default: return null;                                   // WRONG：继续试下一个
        }
    }

    /** 试一轮候选密码。host/port/user 用当前通道的。只回类别，不回密码本身。 */
    public static JSONObject tryPasswords(String host, int port, String user) {
        JSONObject o = new JSONObject();
        boolean reached = false;
        int tried = 0;
        for (int k = 0; k < CANDS.length; k++) {
            if (k > 0) sleep(GAP_MS);
            Try t = attempt(host, port, user, CANDS[k][0]);
            tried++;
            if (t == Try.OK) {
                ChannelConfig.set(host, port, user, CANDS[k][0]);  // 运行时存，调用方负责落到本机
                return put(o, "hit", tried, CANDS[k][1]);
            }
            String stop = verdict(t, reached);
            if (stop != null) return put(o, stop, tried, "");
            reached = true;                                        // WRONG：到过登录，能接着试
        }
        return put(o, "none", tried, "");
    }

    private static JSONObject put(JSONObject o, String state, int tried, String which) {
        try {
            o.put("state", state);
            o.put("tried", tried);
            if (!which.isEmpty()) o.put("which", which);
        } catch (Exception ignore) { }
        return o;
    }

    /** 连一次、试一个密码。绝不保存/回显远端返回的文字。 */
    static Try attempt(String host, int port, String user, String pass) {
        Socket sock = null;
        try {
            sock = new Socket();
            sock.connect(new InetSocketAddress(host, port), CONNECT_MS);
            sock.setSoTimeout(250);
            InputStream in = sock.getInputStream();
            OutputStream out = sock.getOutputStream();
            ByteArrayOutputStream plain = new ByteArrayOutputStream();

            String banner = readUntil(in, out, plain, new String[]{"login:", "#"}, READ_MS);
            if (banner.contains("#")) return Try.OK;               // 不需要密码
            if (full(banner)) return Try.BUSY;
            if (locked(banner)) return Try.LOCKED;
            if (!banner.contains("login:")) return Try.DOWN;       // 连上了但没到登录

            writeLine(out, user);
            String afterUser = readUntil(in, out, plain, new String[]{"#", "Password:", "password:"}, READ_MS);
            if (afterUser.contains("#")) return Try.OK;            // 用户名直接进（无密码）
            if (full(afterUser)) return Try.BUSY;
            if (locked(afterUser)) return Try.LOCKED;
            if (!QnxClient.asksForAuth(afterUser)) return Try.WRONG;   // 没要密码也没进：当这个不行，继续

            writeLine(out, pass);
            String afterPass = readUntil(in, out, plain, new String[]{"#"}, READ_MS);
            if (afterPass.contains("#")) return Try.OK;
            if (locked(afterPass)) return Try.LOCKED;
            return Try.WRONG;                                      // 密码不对，很正常
        } catch (Throwable e) {
            return Try.DOWN;
        } finally {
            if (sock != null) try { sock.close(); } catch (IOException ignore) { }
        }
    }

    private static boolean full(String s) {
        return s.contains("All network ports in use") || s.contains("ports in use");
    }

    /** 像是被锁/被限的字样。普通的「Login incorrect」不算。 */
    static boolean locked(String s) {
        String t = s.toLowerCase(Locale.ROOT);
        return t.contains("locked") || t.contains("too many") || t.contains("maximum number")
                || t.contains("try again later") || t.contains("temporarily disabled") || t.contains("account disabled")
                || t.contains("exceeded")
                || s.contains("锁定") || s.contains("已禁用") || s.contains("请稍后") || s.contains("稍后再试");
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    // --- 自带最小 telnet 读写，和 ChannelProbe 一样全部拒绝协商，便于离线自检单独编译 ---
    private static final int IAC = 0xFF, DONT = 0xFE, DO = 0xFD, WONT = 0xFC, WILL = 0xFB, SB = 0xFA, SE = 0xF0;

    static String readUntil(InputStream in, OutputStream out, ByteArrayOutputStream plain,
                            String[] markers, int timeoutMs) throws IOException {
        long deadline = System.currentTimeMillis() + timeoutMs;
        byte[] buf = new byte[2048];
        while (System.currentTimeMillis() < deadline) {
            int n;
            try { n = in.read(buf); }
            catch (java.net.SocketTimeoutException e) { continue; }
            if (n < 0) break;
            int i = 0;
            while (i < n) {
                int b = buf[i] & 0xFF;
                if (b == IAC) {
                    if (i + 1 >= n) break;
                    int cmd = buf[i + 1] & 0xFF;
                    if (cmd == DO || cmd == DONT) {
                        if (i + 2 < n) { out.write(new byte[]{(byte) IAC, (byte) WONT, buf[i + 2]}); out.flush(); }
                        i += 3;
                    } else if (cmd == WILL || cmd == WONT) {
                        if (i + 2 < n) { out.write(new byte[]{(byte) IAC, (byte) DONT, buf[i + 2]}); out.flush(); }
                        i += 3;
                    } else if (cmd == SB) {
                        int j = i + 2;
                        while (j + 1 < n && !((buf[j] & 0xFF) == IAC && (buf[j + 1] & 0xFF) == SE)) j++;
                        i = j + 2;
                    } else if (cmd == IAC) {
                        plain.write(IAC); i += 2;
                    } else {
                        i += 2;
                    }
                } else {
                    plain.write(b); i++;
                }
            }
            String s = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
            for (String m : markers) if (s.contains(m)) return s;
        }
        return new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
    }

    static void writeLine(OutputStream out, String s) throws IOException {
        out.write((s + "\n").getBytes(StandardCharsets.ISO_8859_1));
        out.flush();
    }
}
