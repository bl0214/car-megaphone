package com.car.talk;

import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;

/**
 * 演练模式的车内扬声器播放（2026-12-07）。
 *
 * 与车外通道互斥：切到演练只走这里（车内响、车外不响），
 * 切到车外只走 QnxClient（车外响、车内不响）。
 */
final class LocalSpeaker {
    private final AudioTrack track;
    private volatile boolean stopped = false;

    LocalSpeaker(int rate) { this(rate, 500); }

    /** @param ms 缓冲多少毫秒：攒满了才出声，越大越稳、越晚 */
    LocalSpeaker(int rate, int ms) {
        int min = AudioTrack.getMinBufferSize(rate,
                AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (min <= 0) min = rate / 2;
        track = new AudioTrack(AudioManager.STREAM_MUSIC, rate,
                AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT,
                Math.max(min, rate * 2 * ms / 1000), AudioTrack.MODE_STREAM, 0);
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

    /** 一次性播完整段 PCM（预设音效演练），支持外部中断停止 */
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

    /** 车里的提醒：放的时候让正在放的音乐小声一点 */
    static void remind(Context c, byte[] pcm, int rate, CancelCheck cancel) {
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        AudioManager.OnAudioFocusChangeListener l = new AudioManager.OnAudioFocusChangeListener() { @Override public void onAudioFocusChange(int f) { } };
        am.requestAudioFocus(l, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        try { playOnce(pcm, rate, cancel); } finally { am.abandonAudioFocus(l); }
    }

    void stop() {
        stopped = true;
        try { track.pause(); } catch (Throwable ignore) { }
        try { track.flush(); } catch (Throwable ignore) { }
        try { track.stop(); } catch (Throwable ignore) { }
        try { track.release(); } catch (Throwable ignore) { }
    }
}
