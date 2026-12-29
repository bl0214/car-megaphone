package com.car.talk.link;

import java.io.IOException;
import java.security.GeneralSecurityException;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * K 歌话筒的声音走的近路：一个 UDP 包装 10 毫秒，丢了不补，晚到的声音没有用。
 * 和主连接一样加密，密钥从 {@link Wire#fast} 来，每次连接都不同；包号当随机数，不会重复。
 *
 * 一包 = 几号话筒 1 字节 + 第几包 4 字节 + 加密的内容。两头各用一个，一个只给一条线程用。
 */
public final class Beam {
    /** 车机先占这个端口，占不到就随便用一个，连上时告诉手机 */
    public static final int UDP = 18289;
    /** 比内容多出来的字节 */
    public static final int MORE = 5 + 16;
    /** 声音的样子：48 kHz 单声道 16 位，一包 480 个采样。前面两个字节是录下来到发出去过了多久，单位 0.1 毫秒 */
    public static final int RATE = 48000, FRAME = 480, SIZE = 2 + FRAME * 2;

    private final SecretKeySpec key;
    private final int id;
    private final Cipher c;

    public Beam(byte[] key, int id) throws IOException {
        this.key = new SecretKeySpec(key, "AES");
        this.id = id;
        try { c = Cipher.getInstance("AES/GCM/NoPadding"); } catch (GeneralSecurityException e) { throw new IOException("这台设备不支持加密"); }
    }

    private void init(int mode, byte[] head) throws GeneralSecurityException {
        byte[] iv = new byte[12];
        System.arraycopy(head, 0, iv, 7, 5);
        c.init(mode, key, new GCMParameterSpec(128, iv));
        c.updateAAD(head, 0, 5);
    }

    /** @param out 至少 len + MORE @return 整包多长 */
    public int seal(int no, byte[] in, int len, byte[] out) throws IOException {
        out[0] = (byte) id;
        for (int i = 0; i < 4; i++) out[1 + i] = (byte) (no >> 24 - i * 8);
        try {
            init(Cipher.ENCRYPT_MODE, out);
            return 5 + c.doFinal(in, 0, len, out, 5);
        } catch (GeneralSecurityException e) { throw new IOException("加密失败"); }
    }

    /** @param out 至少 len - MORE @return 第几包；-1 = 不是这支话筒的，或者被改过 */
    public int open(byte[] in, int len, byte[] out) {
        if (len < MORE || in[0] != (byte) id || out.length < len - MORE) return -1;
        try {
            init(Cipher.DECRYPT_MODE, in);
            c.doFinal(in, 5, len - 5, out, 0);
        } catch (GeneralSecurityException e) { return -1; }
        int no = 0;
        for (int i = 0; i < 4; i++) no = no << 8 | in[1 + i] & 255;
        return no < 0 ? -1 : no;
    }
}
