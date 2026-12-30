package com.car.talk;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTimestamp;
import android.media.AudioTrack;

import com.car.talk.link.Log;

/**
 * 车内音响。车里响的都从 {@link #open} 开：试听、提示音、歌（{@link Deck}）、声浪（{@link Howl}）、K 歌的人声（{@link Sing}）。
 *
 * 演练模式也走这里，与车外通道互斥：切到演练只走这里（车内响、车外不响），
 * 切到车外只走 QnxClient（车外响、车内不响）。
 */
final class LocalSpeaker {
    /**
     * 开一路，还没开始放。和车机上放歌走同一个出口。
     * 不能要低延迟（PERFORMANCE_MODE_LOW_LATENCY）：坦克 400 上那种走另一个出口，写得进去，车里听不到（R1230-P88R）。
     * 缓冲不能小于 100 毫秒，小了系统就不当成放歌。要晚得少，开好以后再用 setBufferSizeInFrames 调小
     * @param mask 声道，CHANNEL_OUT_MONO 或 CHANNEL_OUT_STEREO
     */
    static AudioTrack open(int rate, int mask, int ms) {
        int min = AudioTrack.getMinBufferSize(rate, mask, AudioFormat.ENCODING_PCM_16BIT);
        return new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate).setChannelMask(mask).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                .setBufferSizeInBytes(Math.max(min, rate * Math.max(ms, 100) / 1000 * 2 * Integer.bitCount(mask))).setTransferMode(AudioTrack.MODE_STREAM).build();
    }

    /** 立体声的缓冲从多少帧试起：系统说的最少的一半，不到 20 毫秒按 20 毫秒。断了再加 */
    static int least(int rate) { return Math.max(rate / 50, AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT) / 4 / 2); }

    private static volatile String door = "";
    /** 正在放的这一路从哪个出口出去。和上一次不一样就记进日志：各处走得不一样，看日志就知道 */
    static String exit(AudioTrack t, String who) {
        String d;
        try { d = HeadUnit.name(t.getRoutedDevice()); } catch (RuntimeException e) { d = "读不到"; }
        if (!d.equals(door)) Log.w("LocalSpeaker", who + "从「" + (door = d) + "」出去");
        return d;
    }

    /** 现在写进去的，过多少毫秒才响。48 千赫的才对；读不到返回 -1 */
    static int late(AudioTrack t, AudioTimestamp ts, long wrote) {
        return t.getTimestamp(ts) ? (int) Math.max(0, Math.min(2000, (wrote - ts.framePosition - (System.nanoTime() - ts.nanoTime) * 48e-6) / 48)) : -1;
    }

    private final AudioTrack track;
    private volatile boolean stopped = false;

    LocalSpeaker(int rate) { this(rate, 500); }

    /** @param ms 缓冲多少毫秒：攒满了才出声，越大越稳、越晚 */
    LocalSpeaker(int rate, int ms) {
        track = open(rate, AudioFormat.CHANNEL_OUT_MONO, ms);
        track.play();
    }

    /** 流式分片：AudioTrack.write 是阻塞写，正好当背压，别丢片 */
    void write(byte[] pcm) {
        if (pcm == null || pcm.length == 0 || stopped) return;
        int off = 0;
        while (off < pcm.length && !stopped) {
            int n = track.write(pcm, off, Math.min(2048, pcm.length - off));
            if (n <= 0) break;
            off += n;
        }
    }

    /**
     * 一次性播完整段 PCM（试听、场景提示音），支持外部中断停止。
     * 不申请音频焦点，和正在放的音乐一起响：坦克 400 上一申请，音乐就被停掉，放完也不会接着放（R1230-ZQ9Q）。
     */
    static void playOnce(byte[] pcm, int rate) {
        playOnce(pcm, rate, null);
    }

    interface CancelCheck { boolean isCancelled(); }

    static void playOnce(byte[] pcm, int rate, CancelCheck cancel) {
        if (pcm == null || pcm.length == 0) return;
        LocalSpeaker s = new LocalSpeaker(rate);
        try {
            int off = 0;
            while (off < pcm.length) {
                if (cancel != null && cancel.isCancelled()) return;
                int len = Math.min(2048, pcm.length - off);
                int n = s.track.write(pcm, off, len);
                if (n <= 0) break;
                off += n;
            }
            // 等待尾音播完，期间每 60ms 响应一次取消请求
            int remain = Math.min(400, Math.max(60, pcm.length * 1000 / (rate * 2)));
            long endAt = System.currentTimeMillis() + remain;
            while (System.currentTimeMillis() < endAt) {
                if (cancel != null && cancel.isCancelled()) return;
                try { Thread.sleep(50); } catch (InterruptedException ignore) { break; }
            }
        } finally {
            s.stop();
        }
    }

    void stop() {
        if (!stopped) exit(track, "提示音、试听");
        stopped = true;
        try { track.pause(); } catch (Throwable ignore) { }
        try { track.flush(); } catch (Throwable ignore) { }
        try { track.stop(); } catch (Throwable ignore) { }
        try { track.release(); } catch (Throwable ignore) { }
    }
}
