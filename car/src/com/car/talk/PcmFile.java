package com.car.talk;

import java.io.ByteArrayInputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;

/**
 * 没压缩、或者只简单压过的声音文件：WAV、AIFF、CAF、AU。自己读：
 * 后三种系统解码器不认，WAV 里的几种老压缩它也不认。
 */
final class PcmFile {
    /** 数据是哪一种，用的是 WAV 里的编号 */
    static final int INT = 1, MS = 2, FLOAT = 3, ALAW = 6, ULAW = 7, IMA = 17;

    int kind = INT, ch = 1, rate, bits = 16, block;
    /** 声音从哪开始、有多长 */
    long off = -1, len;
    /** 高位在前；8 位的带正负号（只有 WAV 的不带） */
    boolean big, signed = true;

    private PcmFile() { }

    /** @param b 文件开头一段  @param size 整个文件多长  @return 不是这几种文件就是 null */
    static PcmFile open(byte[] b, long size) {
        PcmFile f = new PcmFile();
        if (is(b, 0, "RIFF") && is(b, 8, "WAVE")) f.wav(b, size);
        else if (is(b, 0, "FORM") && (is(b, 8, "AIFF") || is(b, 8, "AIFC"))) f.aiff(b, size);
        else if (is(b, 0, "caff")) f.caf(b, size);
        else if (is(b, 0, ".snd") && b.length >= 24) f.au(b, size);
        else return null;
        return f;
    }

    /** 这一种读得了 */
    boolean ok() {
        boolean known = kind == INT ? bits == 8 || bits == 16 || bits == 24 || bits == 32 : kind == FLOAT ? bits == 32 || bits == 64
                : kind == ALAW || kind == ULAW ? bits == 8 : (kind == IMA || kind == MS) && bits == 4 && ch <= 2 && block >= 8 * ch && block <= 65536;
        return known && off > 0 && ch >= 1 && ch <= 8 && rate >= 4000 && rate <= 192000;
    }
    /** 系统自带的播放器也放得了 */
    boolean plain() { return !big && !signed && (kind == INT || kind == FLOAT && bits == 32); }

    private void wav(byte[] b, long size) {
        signed = false;
        for (int p = 12; p + 8 <= b.length; ) {
            int n = i32(b, p + 4);
            if (is(b, p, "fmt ") && p + 24 <= b.length) {
                kind = i16(b, p + 8);
                ch = i16(b, p + 10);
                rate = i32(b, p + 12);
                block = i16(b, p + 20);
                bits = i16(b, p + 22);
                if (kind == 0xFFFE && p + 34 <= b.length) kind = i16(b, p + 32);     // 扩展格式，真正的类型在后面
            } else if (is(b, p, "data")) {
                off = p + 8;
                len = n <= 0 ? size - off : Math.min(n, size - off);                 // 边录边写的文件长度可能没填
                return;
            }
            if (n < 0 || n > size) return;
            p += 8 + n + (n & 1);
            if (p < 0) return;
        }
    }

    private void aiff(byte[] b, long size) {
        big = true;
        for (int p = 12; p + 8 <= b.length; ) {
            int n = b32(b, p + 4);
            if (n < 0 || n > size) return;
            if (is(b, p, "COMM") && p + 26 <= b.length) {
                ch = b16(b, p + 8);
                bits = (b16(b, p + 14) + 7) / 8 * 8;
                /* 采样率是 80 位的浮点数 */
                int e = (b16(b, p + 16) & 0x7FFF) - 16383;
                rate = e < 0 || e > 30 ? 0 : (int) ((b32(b, p + 18) & 0xFFFFFFFFL) >>> 31 - e);
                String how = n >= 22 && p + 30 <= b.length ? text(b, p + 26) : "NONE";
                if (how.equals("sowt")) big = false;
                else if (how.equalsIgnoreCase("fl32")) { kind = FLOAT; bits = 32; }
                else if (how.equalsIgnoreCase("fl64")) { kind = FLOAT; bits = 64; }
                else if (how.equalsIgnoreCase("ulaw")) { kind = ULAW; bits = 8; }
                else if (how.equalsIgnoreCase("alaw")) { kind = ALAW; bits = 8; }
                else if (!how.matches("NONE|twos|in24|in32")) kind = -1;
            } else if (is(b, p, "SSND") && p + 16 <= b.length) {
                off = p + 16 + b32(b, p + 8);
                len = Math.min(n - 8, size - off);
                if (rate > 0) return;
            }
            p += 8 + n + (n & 1);
            if (p < 0) return;
        }
    }

    private void caf(byte[] b, long size) {
        big = true;
        for (long p = 8; p + 12 <= b.length; ) {
            int q = (int) p;
            long n = (long) b32(b, q + 4) << 32 | b32(b, q + 8) & 0xFFFFFFFFL;
            if (is(b, q, "desc") && q + 44 <= b.length) {
                rate = (int) Double.longBitsToDouble((long) b32(b, q + 12) << 32 | b32(b, q + 16) & 0xFFFFFFFFL);
                String how = text(b, q + 20);
                int flags = b32(b, q + 24);
                ch = b32(b, q + 36);
                bits = b32(b, q + 40);
                if (how.equals("lpcm")) { kind = (flags & 1) != 0 ? FLOAT : INT; big = (flags & 2) == 0; }
                else { kind = how.equals("ulaw") ? ULAW : how.equals("alaw") ? ALAW : -1; bits = 8; }
            } else if (is(b, q, "data")) {
                off = p + 16;
                len = n <= 4 ? size - off : Math.min(n - 4, size - off);
                return;
            }
            if (n < 0 || n > size) return;
            p += 12 + n;
        }
    }

    private void au(byte[] b, long size) {
        big = true;
        off = b32(b, 4) & 0xFFFFFFFFL;
        long n = b32(b, 8) & 0xFFFFFFFFL;
        len = Math.min(n == 0 ? 0xFFFFFFFFL : n, size - off);
        int how = b32(b, 12);
        rate = b32(b, 16);
        ch = b32(b, 20);
        kind = how == 1 ? ULAW : how == 27 ? ALAW : how >= 2 && how <= 5 ? INT : how == 6 || how == 7 ? FLOAT : -1;
        bits = how == 1 || how == 27 || how == 2 ? 8 : how == 3 ? 16 : how == 4 ? 24 : how == 7 ? 64 : 32;
    }

    // ---------------------------------------------------------------- 读出来

    /** 一段段读成 16 位。@param in 从 off 开始  @param mono 几个声道合成一个 */
    void read(InputStream in, boolean mono, AudioDecoder.Sink out) throws IOException {
        boolean packed = kind == IMA || kind == MS;
        int frame = packed ? block : ch * bits / 8, most = packed ? 1 : 4096, to = mono ? 1 : ch;
        byte[] b = new byte[frame * most];
        for (long left = len; left > 0; ) {
            int got = fill(in, b, (int) Math.min(b.length, left));
            left -= Math.max(got, 1);
            short[] x = packed ? unpack(b, got) : null;
            int n = packed ? x.length / ch : got / frame;
            if (n == 0) return;
            byte[] o = new byte[n * to * 2];
            for (int i = 0; i < n; i++) {
                double sum = 0;
                for (int c = 0; c < ch; c++) {
                    double v = packed ? x[i * ch + c] : sample(b, i * frame + c * bits / 8);
                    sum += v;
                    if (!mono) put(o, i * ch + c, v);
                }
                if (mono) put(o, i, sum / ch);
            }
            if (!out.put(o)) return;
        }
    }
    void read(byte[] whole, boolean mono, AudioDecoder.Sink out) throws IOException {
        read(new ByteArrayInputStream(whole, (int) off, (int) Math.max(0, Math.min(len, whole.length - off))), mono, out);
    }

    private static void put(byte[] o, int i, double v) {
        int s = (int) Math.max(-32768, Math.min(32767, Math.round(v)));
        o[i * 2] = (byte) s;
        o[i * 2 + 1] = (byte) (s >> 8);
    }

    private static int fill(InputStream in, byte[] b, int n) throws IOException {
        int at = 0;
        while (at < n) {
            int r = in.read(b, at, n - at);
            if (r < 0) break;
            at += r;
        }
        return at;
    }

    private double sample(byte[] b, int p) {
        if (kind == ULAW) {
            int u = ~b[p] & 0xFF, t = ((u & 15) << 3) + 132 << (u >> 4 & 7);
            return (u & 128) != 0 ? 132 - t : t - 132;
        }
        if (kind == ALAW) {
            int a = (b[p] ^ 0x55) & 0xFF, s = a >> 4 & 7, t = ((a & 15) << 4) + (s == 0 ? 8 : 264) << Math.max(0, s - 1);
            return (a & 128) != 0 ? t : -t;
        }
        long v = 0;
        int n = bits / 8;
        for (int i = 0; i < n; i++) v = v << 8 | b[big ? p + i : p + n - 1 - i] & 0xFF;
        if (kind == FLOAT) {
            double f = bits == 64 ? Double.longBitsToDouble(v) : Float.intBitsToFloat((int) v);
            return Double.isNaN(f) ? 0 : Math.max(-1, Math.min(1, f)) * 32767;
        }
        if (bits == 8 && !signed) return (v - 128) * 256;
        v = v << 64 - bits >> 64 - bits;
        return bits <= 16 ? v * (1 << 16 - bits) : v / (double) (1 << bits - 16);
    }

    private static final int[] STEP = {7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307,
            337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630,
            9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767};
    private static final int[] NEXT = {-1, -1, -1, -1, 2, 4, 6, 8}, ADAPT = {230, 230, 230, 230, 307, 409, 512, 614, 768, 614, 512, 409, 307, 230, 230, 230},
            C1 = {256, 512, 0, 192, 240, 460, 392}, C2 = {0, -256, 0, 64, 0, -208, -232};

    /** 解开 WAV 里的一块 ADPCM，几个声道交错着放 */
    private short[] unpack(byte[] b, int n) {
        int head = (kind == IMA ? 4 : 7) * ch;
        if (n < head) return new short[0];
        if (kind == IMA) {
            int groups = (n - head) / (4 * ch);
            short[] x = new short[(1 + groups * 8) * ch];
            for (int c = 0; c < ch; c++) {
                int v = (short) i16(b, c * 4), at = Math.min(88, b[c * 4 + 2] & 0xFF);
                x[c] = (short) v;
                for (int g = 0; g < groups; g++) for (int k = 0; k < 8; k++) {
                    int q = b[head + (g * ch + c) * 4 + k / 2] >> (k & 1) * 4 & 15, s = STEP[at], d = s >> 3;
                    if ((q & 4) != 0) d += s;
                    if ((q & 2) != 0) d += s >> 1;
                    if ((q & 1) != 0) d += s >> 2;
                    v = Math.max(-32768, Math.min(32767, (q & 8) != 0 ? v - d : v + d));
                    at = Math.max(0, Math.min(88, at + NEXT[q & 7]));
                    x[(1 + g * 8 + k) * ch + c] = (short) v;
                }
            }
            return x;
        }
        int[] f = new int[ch], delta = new int[ch], one = new int[ch], two = new int[ch];
        short[] x = new short[2 * ch + (n - head) * 2];
        for (int c = 0; c < ch; c++) {
            f[c] = Math.min(6, b[c] & 0xFF);
            delta[c] = (short) i16(b, ch + c * 2);
            x[ch + c] = (short) (one[c] = (short) i16(b, ch * 3 + c * 2));
            x[c] = (short) (two[c] = (short) i16(b, ch * 5 + c * 2));
        }
        for (int i = 0; i < (n - head) * 2; i++) {
            int c = i % ch, q = b[head + i / 2] >> (1 - (i & 1)) * 4 & 15;
            int v = (one[c] * C1[f[c]] + two[c] * C2[f[c]] >> 8) + (q > 7 ? q - 16 : q) * delta[c];
            v = Math.max(-32768, Math.min(32767, v));
            two[c] = one[c];
            one[c] = v;
            delta[c] = Math.max(16, ADAPT[q] * delta[c] >> 8);
            x[2 * ch + i] = (short) v;
        }
        return x;
    }

    // ---------------------------------------------------------------- 存成一般的 WAV

    /** 系统播放器放不了、但是我们读得了的，换成 16 位的 WAV 存到 to。@return false = 不用换，或者读不了 */
    static boolean toWav(File from, File to) throws IOException {
        byte[] b = new byte[(int) Math.min(from.length(), 1 << 20)];
        FileInputStream in = new FileInputStream(from);
        try {
            if (fill(in, b, b.length) < b.length) throw new EOFException();
        } finally { in.close(); }
        PcmFile f = open(b, from.length());
        if (f == null || !f.ok() || f.plain()) return false;
        in = new FileInputStream(from);
        try {
            for (long left = f.off; left > 0; ) { long n = in.skip(left); if (n <= 0) throw new EOFException(); left -= n; }
            final FileOutputStream o = new FileOutputStream(to);
            try {
                o.write(new byte[44]);
                f.read(in, false, new AudioDecoder.Sink() { @Override public boolean put(byte[] p) throws IOException { o.write(p); return true; } });
            } finally { o.close(); }
        } finally { in.close(); }
        RandomAccessFile h = new RandomAccessFile(to, "rw");
        try { h.write(WavUtil.wavHeader((int) (to.length() - 44), f.rate, f.ch)); } finally { h.close(); }
        return true;
    }

    // ---------------------------------------------------------------- 小工具

    private static boolean is(byte[] b, int p, String s) {
        if (p + s.length() > b.length) return false;
        for (int i = 0; i < s.length(); i++) if (b[p + i] != s.charAt(i)) return false;
        return true;
    }
    private static String text(byte[] b, int p) { return "" + (char) b[p] + (char) b[p + 1] + (char) b[p + 2] + (char) b[p + 3]; }
    private static int i16(byte[] b, int p) { return b[p] & 0xFF | (b[p + 1] & 0xFF) << 8; }
    private static int i32(byte[] b, int p) { return i16(b, p) | i16(b, p + 2) << 16; }
    private static int b16(byte[] b, int p) { return (b[p] & 0xFF) << 8 | b[p + 1] & 0xFF; }
    private static int b32(byte[] b, int p) { return b16(b, p) << 16 | b16(b, p + 2); }
}
