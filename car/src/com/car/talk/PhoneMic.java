package com.car.talk;

import java.io.IOException;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * 手机当话筒：网络线程把收到的声音放进来，喊话线程取走。
 * 手机没人说话时不发声音，只在一句说完时发一个「歇一会儿」。
 */
final class PhoneMic implements Mic {
    private static final byte[] PAUSE = new byte[0];
    /** 正说着，这么久没有新声音 = 网络断了 */
    private static final int LOST_MS = 1500;
    /** 最多攒 20 秒没取走的（每包 20 毫秒） */
    private static final int MAX = 1000;

    private final LinkedBlockingQueue<byte[]> q = new LinkedBlockingQueue<byte[]>();
    private volatile boolean closed;
    private byte[] cur = PAUSE;
    private int at;
    private boolean paused;
    private long heard = System.currentTimeMillis();

    /** 收到的采样数；从哪个采样起、它是什么时刻说的 */
    private long got, from;
    private double base = Double.MAX_VALUE;

    /** 网络线程：来了一包声音 */
    void push(byte[] pcm) {
        if (closed || pcm.length < 2 || q.size() > MAX) return;
        synchronized (this) {
            got += pcm.length / 2;
            /* 网络忽快忽慢，按最快到的那一包算；每包放宽 20 微秒，跟得上两边时钟的快慢差 */
            double b = System.nanoTime() - (got - from) * 1e9 / RATE;
            base = b < base ? b : base + 20000;
        }
        q.offer(pcm);
    }

    /** 网络线程：手机那边这一句说完了 */
    void pause() {
        synchronized (this) { from = got; base = Double.MAX_VALUE; }
        q.offer(PAUSE);
    }

    @Override public int read(byte[] buf) throws IOException {
        if (at >= cur.length) {
            byte[] n;
            try { n = q.poll(100, TimeUnit.MILLISECONDS); }
            catch (InterruptedException e) { throw new IOException("已取消"); }
            long now = System.currentTimeMillis();
            if (n == null) {
                if (!paused && now - heard > LOST_MS) throw new IOException("手机的声音断了");
                return 0;
            }
            heard = now;
            paused = n.length == 0;
            if (paused) return GAP;
            cur = n;
            at = 0;
        }
        int n = Math.min(buf.length, cur.length - at) & ~1;
        System.arraycopy(cur, at, buf, 0, n);
        at += n;
        if (n == 0) at = cur.length;
        return n;
    }

    @Override public synchronized long nano(long frame, long read) {
        if (base == Double.MAX_VALUE) return System.nanoTime() - (read - frame) * 1000000000L / RATE;
        return (long) (base + (frame - from) * 1e9 / RATE);
    }

    /** 还有没有没取走的声音 */
    boolean drained() { return q.isEmpty() && at >= cur.length; }

    @Override public void close() { closed = true; }
}
