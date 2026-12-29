package com.car.talk.link;

import java.io.BufferedInputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.Socket;
import java.security.GeneralSecurityException;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 车机和手机之间的一条连接，两个 App 共用这一份代码。
 *
 * 一帧 = 类型 1 字节 + 长度 3 字节 + 内容。认过人之后（见 {@link Pair}）每一帧都用 AES-GCM 加密：
 * 同一个 Wi-Fi 里的别人听不到喊话内容，也插不进来指挥车外喇叭。
 * 每个方向各用各的密钥，帧号当随机数，重放和调换顺序都会解不开。
 */
public final class Wire implements Closeable {
    /** 主连接和传文件用 TCP，找车用 UDP */
    public static final int TCP = 18288, UDP = 18287;
    public static final int VERSION = 1;

    /** 认人阶段的消息 / 请求、应答、事件 / 16 kHz 单声道 16 位的麦克风声音 / 文件内容 */
    public static final int HELLO = 'H', JSON = 'J', AUDIO = 'A', FILE = 'F';

    private static final int MAX = 4 << 20, TAG = 16;
    /** 一帧最多 64 KB，这么久还发不出去，对方已经不在了 */
    private static final int STUCK_MS = 20000;

    /** 一帧 */
    public static final class Msg {
        public final int type;
        public final byte[] data;
        Msg(int type, byte[] data) { this.type = type; this.data = data; }
        public String text() {
            try { return new String(data, "UTF-8"); } catch (IOException e) { return ""; }
        }
    }

    private final Socket sock;
    private final DataInputStream in;
    private final OutputStream out;
    private SecretKeySpec readKey, writeKey;
    private long readNo, writeNo;

    public Wire(Socket s) throws IOException {
        sock = s;
        s.setTcpNoDelay(true);
        s.setKeepAlive(true);
        in = new DataInputStream(new BufferedInputStream(s.getInputStream(), 65536));
        out = s.getOutputStream();
    }

    /** 对方是从这台设备的哪个地址连进来的 */
    public String here() {
        java.net.InetAddress a = sock.getLocalAddress();
        return a == null ? "" : a.getHostAddress();
    }

    /** 从这一刻起两边都加密。key 只有这两台设备知道 */
    void secure(byte[] key, boolean car) {
        SecretKeySpec down = new SecretKeySpec(Arrays.copyOf(Pair.mac(key, "car>phone"), 16), "AES");
        SecretKeySpec up = new SecretKeySpec(Arrays.copyOf(Pair.mac(key, "phone>car"), 16), "AES");
        synchronized (this) { writeKey = car ? down : up; writeNo = 0; }
        readKey = car ? up : down;
        readNo = 0;
        fast = Arrays.copyOf(Pair.mac(key, "phone>car fast"), 16);
    }
    private byte[] fast = new byte[16];
    /** 这次连接里给 {@link Beam} 用的密钥 */
    public byte[] fast() { return fast.clone(); }

    public void timeout(int ms) throws IOException { sock.setSoTimeout(ms); }
    /** 对方已经发来、还没读的字节数 */
    public int available() throws IOException { return in.available(); }
    public Socket socket() { return sock; }

    public void send(int type, String text) throws IOException {
        byte[] b = text.getBytes("UTF-8");
        send(type, b, b.length);
    }

    /** 可以从几个线程同时发，帧不会串 */
    public synchronized void send(int type, byte[] data, int len) throws IOException {
        int n = writeKey == null ? len : len + TAG;
        if (n > MAX) throw new IOException("一次发太多了");
        byte[] f = new byte[4 + n];
        f[0] = (byte) type;
        f[1] = (byte) (n >> 16);
        f[2] = (byte) (n >> 8);
        f[3] = (byte) n;
        if (writeKey == null) System.arraycopy(data, 0, f, 4, len);
        else crypt(Cipher.ENCRYPT_MODE, writeKey, writeNo++, f, data, 0, len, f, 4);
        Guard.write(sock, out, f, 0, f.length, STUCK_MS);
    }

    /** 等下一帧。对方断开会抛异常 */
    public Msg read() throws IOException {
        byte[] h = new byte[4];
        in.readFully(h);
        int n = (h[1] & 255) << 16 | (h[2] & 255) << 8 | h[3] & 255;
        if (n > MAX || readKey != null && n < TAG) throw new IOException("对方发来的内容不对");
        byte[] b = new byte[n];
        in.readFully(b);
        if (readKey == null) return new Msg(h[0] & 255, b);
        byte[] p = new byte[n - TAG];
        crypt(Cipher.DECRYPT_MODE, readKey, readNo++, h, b, 0, n, p, 0);
        return new Msg(h[0] & 255, p);
    }

    /** 帧头也一起校验，类型和长度改不了 */
    private static void crypt(int mode, SecretKeySpec key, long no, byte[] head, byte[] in, int at, int len, byte[] out, int to) throws IOException {
        byte[] iv = new byte[12];
        for (int i = 0; i < 8; i++) iv[11 - i] = (byte) (no >> 8 * i);
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(mode, key, new GCMParameterSpec(TAG * 8, iv));
            c.updateAAD(head, 0, 4);
            c.doFinal(in, at, len, out, to);
        } catch (GeneralSecurityException e) {
            throw new IOException("密钥对不上，要重新配对");
        }
    }

    @Override public void close() {
        try { sock.close(); } catch (IOException ignore) { }
    }
}
