package com.car.talk;

import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioTimestamp;
import android.media.AudioTrack;
import android.os.SystemClock;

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

    /** 给 USB 外接声卡开一路：直接指定首选 USB 输出设备，不申请车内媒体焦点，尽量不打断车内音乐。 */
    static AudioTrack openUsb(int rate, int mask, int ms, AudioDeviceInfo dev) {
        AudioTrack t = open(rate, mask, ms);
        if (dev != null) t.setPreferredDevice(dev);
        return t;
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
    private final int rate, frame;
    private final RateStream convert;
    private volatile boolean stopped;
    private long wrote;
    private int peak;

    LocalSpeaker(int rate) { this(rate, 140); }

    /** 兼容模式走 48 kHz 双声道媒体通道，分块转换，长录音也不会一次分配整段立体声。 */
    LocalSpeaker(int hz, int ms) {
        boolean stereo = CabinAudio.compatible();
        rate = stereo ? 48000 : hz;
        frame = stereo ? 4 : 2;
        convert = rate == hz ? null : new RateStream(hz, 1, rate, false);
        track = open(rate, stereo ? AudioFormat.CHANNEL_OUT_STEREO : AudioFormat.CHANNEL_OUT_MONO, ms);
        try {
            CabinAudio.attach(track);
            track.play();
        } catch (RuntimeException e) {
            CabinAudio.detach(track);
            track.release();
            throw e;
        }
    }

    static byte[] stereo(byte[] pcm) {
        byte[] b = new byte[pcm.length * 2];
        for (int i = 0; i + 1 < pcm.length; i += 2) {
            b[2 * i] = b[2 * i + 2] = pcm[i];
            b[2 * i + 1] = b[2 * i + 3] = pcm[i + 1];
        }
        return b;
    }

    void write(byte[] pcm) {
        if (pcm != null && pcm.length > 0 && !stopped) send(convert == null ? pcm : convert.feed(pcm, pcm.length));
    }

    private void send(byte[] mono) {
        for (int i = 1; i < mono.length; i += 2)
            peak = Math.max(peak, Math.abs((short) ((mono[i] << 8) | (mono[i - 1] & 255))));
        byte[] pcm = frame == 4 ? stereo(mono) : mono;
        int off = 0;
        while (off < pcm.length && !stopped) {
            int n = track.write(pcm, off, Math.min(4096, pcm.length - off));
            if (n <= 0) {
                if (!stopped) Log.w("LocalSpeaker", "写入中断 " + n);
                break;
            }
            off += n;
            wrote += n / frame;
        }
    }

    static long pad(long frames, int buffer) { return Math.max(0, buffer - frames); }

    /** 短音效可能填不满启动阈值。补足静音后按播放头等尾音，兼容播放头失效的车机。 */
    private void drain(CancelCheck cancel) {
        if (convert != null) send(convert.flush());
        long sound = wrote;
        int buffer = track.getBufferSizeInFrames();
        long need = pad(sound, buffer);
        if (need > 0 && need <= rate) send(new byte[(int) need * 2]);
        long until = SystemClock.elapsedRealtime() + Math.min(2000, 450 + buffer * 1000L / rate);
        while (!stopped && (track.getPlaybackHeadPosition() & 0xffffffffL) < sound && SystemClock.elapsedRealtime() < until) {
            if (cancel != null && cancel.isCancelled()) return;
            SystemClock.sleep(15);
        }
    }

    static void playOnce(byte[] pcm, int rate) { playOnce(pcm, rate, null); }

    interface CancelCheck { boolean isCancelled(); }

    static void playOnce(byte[] pcm, int rate, CancelCheck cancel) {
        if (pcm == null || pcm.length < 2 || (cancel != null && cancel.isCancelled())) return;
        LocalSpeaker s = null;
        try {
            s = new LocalSpeaker(rate);
            byte[] part = new byte[Math.min(2048, Math.max(2, (rate / 40) * 2))];
            for (int off = 0; off + 1 < pcm.length;) {
                if (cancel != null && cancel.isCancelled()) return;
                int size = Math.min(part.length, (pcm.length - off) & ~1);
                if (size < part.length) part = new byte[size];
                System.arraycopy(pcm, off, part, 0, size);
                s.write(part);
                off += size;
            }
            s.drain(cancel);
        } catch (RuntimeException e) {
            Log.w("LocalSpeaker", "车内播放失败 " + e.getClass().getSimpleName());
        } finally {
            if (s != null) s.stop();
        }
    }

    /** 正常松手要播完队列里的尾音，取消时立即停止。 */
    void finish(boolean drop) {
        try { if (!drop && !stopped && wrote > 0) drain(null); }
        catch (RuntimeException e) { Log.w("LocalSpeaker", "收尾失败 " + e.getClass().getSimpleName()); }
        finally { stop(); }
    }

    synchronized void stop() {
        if (stopped) return;
        stopped = true;
        try {
            String path = exit(track, "提示音、试听");
            Log.w("LocalSpeaker", path + " " + rate + "Hz×" + (frame / 2) + "，峰值 " + peak
                    + "，已播帧/写入帧 " + (track.getPlaybackHeadPosition() & 0xffffffffL) + "/" + wrote);
        } catch (RuntimeException ignore) { }
        try { track.pause(); track.flush(); } catch (RuntimeException ignore) { }
        CabinAudio.detach(track);
        try { track.release(); } catch (RuntimeException ignore) { }
    }
}
