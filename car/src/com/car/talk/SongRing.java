package com.car.talk;

import java.io.IOException;

/**
 * 车外放的那一份（8 kHz 单声道）：只留最近二十秒，一边解码一边放，转着圈用。
 * 换调、换伴奏时从还没播到的地方重来一遍，新的没到之前先用旧的，车外不会断。
 */
final class SongRing implements MixTrack.Source {
    static final int SIZE = 20000 * MixTrack.BYTES_PER_MS;
    private final byte[] ring = new byte[SIZE];
    /** 整首多长；写到哪了；最远写到过哪 */
    private int total, ready, top;
    /** 重来的开头这么多字节，旧的渐弱、新的渐强，换过去没有响声 */
    private static final int LAP = 30 * MixTrack.BYTES_PER_MS;
    private int lap;

    /** @param ms 整首多长 @param at 从哪个字节开始放 */
    SongRing(int ms, int at) { total = Math.max(2000, ms) * MixTrack.BYTES_PER_MS; ready = top = at & ~1; }

    @Override public synchronized int bytes() { return total; }
    @Override public synchronized int ready() { return ready; }

    /** 接在后面 */
    synchronized void put(byte[] pcm, int from) {
        for (; lap > 0 && from + 1 < pcm.length; from += 2, lap -= 2, ready += 2) {
            int at = ready % SIZE, old = ready < top ? get(ring, at) : 0, v = old + (get(pcm, from) - old) * (LAP - lap) / LAP;
            ring[at] = (byte) v;
            ring[at + 1] = (byte) (v >> 8);
        }
        for (int i = from; i < pcm.length; ) {
            int at = ready % SIZE, n = Math.min(pcm.length - i, SIZE - at);
            System.arraycopy(pcm, i, ring, at, n);
            i += n;
            ready += n;
        }
        top = Math.max(top, ready);
        total = Math.max(total, ready);
    }

    /** 从这里起重来 */
    synchronized void redo(int at) {
        int to = Math.max(top - SIZE, Math.min(ready, at & ~1));
        if (to < ready) lap = LAP;
        ready = to;
    }
    private static int get(byte[] b, int i) { return (short) (b[i] & 255 | b[i + 1] << 8); }

    /** 歌放完了，后面没有了 */
    synchronized void end() { total = top = ready = Math.max(2, ready); }

    @Override public synchronized void read(int off, byte[] dst, int dstOff, int len) throws IOException {
        int a = Math.max(off, top - SIZE), b = Math.min(off + len, top);
        while (a < b) {
            int at = a % SIZE, n = Math.min(b - a, SIZE - at);
            System.arraycopy(ring, at, dst, dstOff + a - off, n);
            a += n;
        }
    }
}
