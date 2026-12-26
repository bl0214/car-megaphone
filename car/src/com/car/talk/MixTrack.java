package com.car.talk;

import java.io.IOException;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/**
 * 一首曲子，加上叠在它上面的人声和提示音。
 *
 * 所有位置都是「曲子里的第几个字节」（8kHz / 16bit / 单声道，1 毫秒 = 16 字节），
 * 与它最终以什么方式送到车外无关：整条连续播放（ExtStream）和分片播放（PieceOut）
 * 都从这里取混好的声音，所以两种方式的音量平衡、压低音乐的手感完全一致。
 *
 * 纯计算，不碰 Android 与网络，可以在普通 JVM 里单独测试。
 */
final class MixTrack {
    static final int BYTES_PER_MS = 16;
    /** 人声按页存放（每页 64ms），播过去的页可以随时丢掉，长时间唱也不涨内存 */
    static final int PAGE = 512;
    /** 有喊话或提示音时把音乐压到这个比例，保证听得清人说话 */
    static final double DUCK = 0.34;

    interface Source {
        /** 总字节数。边解码边播时是按时长估的，实际多出来的部分是静音 */
        int bytes();
        /** 目前已经能读到哪个字节 */
        int ready();
        /** 读出 len 字节放进 dst；超出 ready 的部分必须填 0 */
        void read(int off, byte[] dst, int dstOff, int len) throws IOException;
    }

    private final Source src;
    private final Map<Integer, short[]> voice = new HashMap<Integer, short[]>();
    private final Map<Integer, Boolean> ducked = new HashMap<Integer, Boolean>();
    private volatile double gain;

    MixTrack(Source src, double gain) {
        this.src = src;
        this.gain = gain;
    }

    int bytes() { return src.bytes(); }
    int ready() { return src.ready(); }
    double gain() { return gain; }
    void setGain(double g) { gain = Math.max(0, Math.min(2.0, g)); }

    /**
     * 叠一段声音。重叠的部分相加。
     * @param duck true = 这段期间把音乐压低（喊话、提示音）；唱歌传 false
     */
    synchronized void add(byte[] pcm, int atByte, boolean duck) {
        if (pcm == null) return;
        int at = atByte / 2, n = pcm.length / 2;
        for (int i = 0; i < n; i++) {
            int pos = at + i;
            if (pos < 0) continue;
            int key = pos / PAGE;
            short[] page = voice.get(key);
            if (page == null) {
                page = new short[PAGE];
                voice.put(key, page);
            }
            int v = page[pos % PAGE] + (short) ((pcm[i * 2] & 0xFF) | (pcm[i * 2 + 1] << 8));
            page[pos % PAGE] = (short) Math.max(-32768, Math.min(32767, v));
        }
        if (duck && n > 0) {
            for (int k = Math.max(0, at / PAGE); k <= (at + n - 1) / PAGE; k++) ducked.put(k, Boolean.TRUE);
        }
    }

    /** 取出 [fromByte, fromByte+len) 混好的声音；曲子范围以外是静音 */
    synchronized byte[] render(int fromByte, int len) throws IOException {
        byte[] out = new byte[len];
        int total = src.bytes();
        int a = Math.max(0, fromByte), b = Math.min(total, fromByte + len);
        if (b > a) src.read(a, out, a - fromByte, b - a);
        double g = gain;
        int first = fromByte / 2, n = len / 2;
        int curPage = Integer.MIN_VALUE;
        short[] page = null;
        double d0 = 1, d1 = 1;
        for (int i = 0; i < n; i++) {
            int pos = first + i;
            if (pos < 0) continue;
            int key = pos / PAGE;
            if (key != curPage) {
                curPage = key;
                page = voice.get(key);
                /* 每页内从上一页的压低程度线性过渡到本页，进出都不会有「咔」的一下 */
                d0 = ducked.containsKey(key - 1) ? DUCK : 1;
                d1 = ducked.containsKey(key) ? DUCK : 1;
            }
            double t = (pos % PAGE) / (double) PAGE;
            double m = (short) ((out[i * 2] & 0xFF) | (out[i * 2 + 1] << 8));
            double v = m * g * (d0 + (d1 - d0) * t);
            if (page != null) v += page[pos % PAGE];
            int s = limit(v);
            out[i * 2] = (byte) (s & 0xFF);
            out[i * 2 + 1] = (byte) ((s >> 8) & 0xFF);
        }
        return out;
    }

    /** 丢掉已经播过去的人声 */
    synchronized void dropBefore(int byteOff) {
        int key = byteOff / 2 / PAGE - 1;
        for (Iterator<Integer> it = voice.keySet().iterator(); it.hasNext(); ) if (it.next() < key) it.remove();
        for (Iterator<Integer> it = ducked.keySet().iterator(); it.hasNext(); ) if (it.next() < key) it.remove();
    }

    /** 从某个位置起，去掉叠加的声音，只剩原来的曲子 */
    synchronized void clearFrom(int byteOff) {
        int key = byteOff / 2 / PAGE;
        for (Iterator<Integer> it = voice.keySet().iterator(); it.hasNext(); ) if (it.next() >= key) it.remove();
        for (Iterator<Integer> it = ducked.keySet().iterator(); it.hasNext(); ) if (it.next() >= key) it.remove();
    }

    synchronized int pages() { return voice.size(); }

    /** 音乐与人声相加后可能超过满幅：0.8 以上平滑压住，不硬削 */
    static int limit(double v) {
        final double knee = 0.80 * 32767, span = 0.18 * 32767;
        if (v > knee) v = knee + span * Math.tanh((v - knee) / span);
        else if (v < -knee) v = -knee - span * Math.tanh((-v - knee) / span);
        return (int) Math.round(v);
    }

    /** 内存里的一段 PCM */
    static final class Mem implements Source {
        private final byte[] pcm;
        Mem(byte[] pcm) { this.pcm = pcm; }
        @Override public int bytes() { return pcm.length & ~1; }
        @Override public int ready() { return pcm.length & ~1; }
        @Override public void read(int off, byte[] dst, int dstOff, int len) {
            int n = Math.min(len, pcm.length - off);
            if (n > 0) System.arraycopy(pcm, off, dst, dstOff, n);
        }
    }
}
