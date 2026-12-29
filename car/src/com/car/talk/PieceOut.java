package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;

/**
 * 分片播放伴奏和长音频：每 0.96 秒一片，沿用实时喊话那条已经在实车上验证过的通道。
 *
 * 只在 ExtStream 用不了时才用（换了车型、共享目录不支持改写、车外存储快满了）。
 * 片与片之间会有很轻微的停顿，但人声照样能叠进去。
 */
final class PieceOut implements MusicOut {
    private static final String TAG = "PieceOut";
    private static final int PIECE_MS = 960;
    /** 一片要提前这么久送出去，才赶得上接着播 */
    static final int PUSH_LEAD_MS = 900;

    private final MixTrack track;
    private final int startByte;
    private final LiveTalk live = new LiveTalk(false);        // 响了多久由放的那边记
    private volatile long launchAt = 0;
    private volatile int next;
    private volatile boolean stopped, dead;
    private Thread thread;

    PieceOut(MixTrack track, int startByte) {
        this.track = track;
        this.startByte = Math.max(0, startByte) & ~1;
        this.next = this.startByte;
    }

    @Override public void open() throws IOException { live.start(); }

    @Override public void launch() {
        launchAt = System.currentTimeMillis() + PUSH_LEAD_MS;
        thread = new Thread(new Runnable() {
            @Override public void run() { loop(); }
        }, "piece-music");
        thread.start();
    }

    private void loop() {
        final int len = PIECE_MS * MixTrack.BYTES_PER_MS;
        while (!stopped && next < track.bytes()) {
            long due = launchAt + (next - startByte) / MixTrack.BYTES_PER_MS - PUSH_LEAD_MS;
            long wait = due - System.currentTimeMillis();
            if (wait > 0) { sleep(Math.min(wait, 40)); continue; }
            try {
                int at = next;
                next = at + len;
                byte[] pcm = track.render(at, len);
                edgeFade(pcm);
                live.push(pcm);
                track.dropBefore(next - 32000);
            } catch (IOException e) {
                if (stopped) return;
                Log.w(TAG, "伴奏分片失败: " + e.getMessage());
                dead = true;
                return;
            }
        }
    }

    /** 每片两端 4ms 渐变，接缝处不会「哒」一下 */
    private static void edgeFade(byte[] pcm) {
        int n = pcm.length / 2, f = 32;
        for (int i = 0; i < f && i < n; i++) {
            scale(pcm, i, i / (double) f);
            scale(pcm, n - 1 - i, i / (double) f);
        }
    }

    private static void scale(byte[] pcm, int i, double g) {
        int v = (int) ((short) ((pcm[i * 2] & 0xFF) | (pcm[i * 2 + 1] << 8)) * g);
        pcm[i * 2] = (byte) (v & 0xFF);
        pcm[i * 2 + 1] = (byte) ((v >> 8) & 0xFF);
    }

    @Override public int heardByte() {
        if (launchAt == 0) return startByte;
        long ms = Math.max(0, System.currentTimeMillis() - launchAt);
        return (int) Math.min(track.bytes(), startByte + ms * MixTrack.BYTES_PER_MS);
    }

    @Override public int earliestByte() { return next; }

    @Override public int overlay(byte[] pcm, int atByte, boolean duck) {
        if (stopped || pcm == null) return 0;
        int late = Math.min(pcm.length, Math.max(0, next - atByte));
        if (late < pcm.length) track.add(pcm, atByte, duck);
        return late / MixTrack.BYTES_PER_MS;
    }

    @Override public void clearOverlay() { track.clearFrom(next); }
    @Override public void setGain(double gain) { track.setGain(gain); }
    @Override public void redo(int atByte) { }                  // 到了才取，自然就是新的
    @Override public boolean checkAlive() { return !stopped && !dead; }

    @Override public void stop() {
        if (stopped) return;
        stopped = true;
        if (thread != null) {
            thread.interrupt();
            try { thread.join(3000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        }
        live.stop();
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
