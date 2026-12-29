package com.car.talk;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTimestamp;
import android.media.AudioTrack;
import android.media.MediaCodec;
import android.media.MediaCodecList;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.os.Process;

import com.car.talk.link.Log;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/**
 * 放一首歌：解码 → 去原唱、升降调（{@link SongPipe}）→ 车内音响；
 * 要在车外放的，转成车外那一份（{@link SongRing}），由 {@link MusicEngine} 送出去。两边只走一边。
 *
 * 一首歌一个，解码在自己的线程里；拖进度、换伴奏都是留个话，它看到了去做。
 */
final class Deck {
    private static final String TAG = "Deck";

    interface Ear {
        /** 车外那份从这个字节起重来了 */
        void redo(Deck d, int at);
        void over(Deck d);
        void bad(Deck d, String why);
    }

    /** 车外的那份比听到的早解码这么多；车内音响的缓冲 */
    private static final int AHEAD = 14000 * MixTrack.BYTES_PER_MS, ROOM_MS = 500;

    final String path;
    /** 车外放的那一份；空 = 在车里放 */
    final SongRing ring;
    /** 多长，毫秒；有几条声音；有没有画面 */
    final int durMs, voices;
    final boolean film;

    private final Ear ear;
    private final MediaExtractor ex = new MediaExtractor();
    private final List<Integer> sounds = new ArrayList<Integer>();
    private final Object gate = new Object();
    private volatile boolean closed, play, filled;
    private volatile float volume = 1;
    private volatile int mode, half, voice;
    /** 车外现在听到哪个字节，引擎告诉我 */
    private volatile int heard;

    /** 换位置。from = 从多少微秒起；at = 车外那份从哪个字节起重来，-1 = 整个换掉 */
    private static final class Jump {
        final long us;
        final int at;
        Jump(long us, int at) { this.us = us; this.at = at; }
    }
    private volatile Jump jump;

    /** @param durMs 不知道多长时用这个 */
    Deck(String path, boolean outside, int fromMs, int durMs, Ear ear) throws IOException {
        this.path = path;
        this.ear = ear;
        if (!new File(path).isFile()) throw new IOException("找不到歌曲文件，U 盘可能已拔出");
        long us = 0;
        boolean pic = false;
        try {
            ex.setDataSource(path);
            for (int i = 0; i < ex.getTrackCount(); i++) {
                MediaFormat f = ex.getTrackFormat(i);
                String m = String.valueOf(f.getString(MediaFormat.KEY_MIME));
                if (m.startsWith("audio/")) sounds.add(i);
                else if (m.startsWith("video/") && !m.contains("jpeg") && !m.contains("png")) pic = true;            // 封面图不算画面
                else continue;
                if (f.containsKey(MediaFormat.KEY_DURATION)) us = Math.max(us, f.getLong(MediaFormat.KEY_DURATION));
            }
        } catch (IOException e) {
            ex.release();
            throw new IOException(Formats.bad(path));
        } catch (RuntimeException e) {
            ex.release();
            throw new IOException(Formats.bad(path));
        }
        /* 好几条声音的，解不开的那几条不算 */
        if (sounds.size() > 1) for (int i = sounds.size() - 1; i >= 0 && sounds.size() > 1; i--) if (!knows(ex.getTrackFormat(sounds.get(i)))) sounds.remove(i);
        if (sounds.isEmpty()) { ex.release(); throw new IOException(Formats.mute(path)); }
        this.durMs = us > 0 ? (int) Math.min(Integer.MAX_VALUE / 32, us / 1000) : durMs;
        voices = sounds.size();
        film = pic;
        from = Math.max(0, fromMs) * 1000L;
        heard = fromMs * MixTrack.BYTES_PER_MS & ~1;
        ring = outside ? new SongRing(this.durMs, heard) : null;
        jump = new Jump(from, -1);
    }

    private static boolean knows(MediaFormat f) {
        try { return new MediaCodecList(MediaCodecList.REGULAR_CODECS).findDecoderForFormat(f) != null; }
        catch (RuntimeException e) { return true; }                 // 问不出来就当能放
    }

    void start() {
        Thread t = new Thread(new Runnable() { @Override public void run() { work(); } }, "deck");
        t.start();
    }

    // ---------------------------------------------------------------- 外面叫的

    void play() {
        synchronized (gate) {
            play = true;
            if (spk != null && !on) turnOn();
        }
    }
    void pause() {
        synchronized (gate) {
            play = false;
            if (spk == null || !on) return;
            held = played();
            on = false;
            try { spk.pause(); } catch (IllegalStateException ignore) { }
        }
    }
    void seek(int ms) {
        synchronized (gate) {
            from = Math.max(0, ms) * 1000L;
            jump = new Jump(from, -1);
            hush();
        }
    }
    void volume(float v) { volume = v; synchronized (gate) { if (spk != null) spk.setVolume(v); } }

    /**
     * @param mode {@link NoVoice} 的那几种 @param half 升降几个半音 @param voice 放第几条声音
     * @param at 车外：从那份的哪个字节起换；车里不用管
     */
    void tone(int mode, int half, int voice, int at) {
        voice = Math.max(0, Math.min(voices - 1, voice));
        synchronized (gate) {
            boolean swap = voice != this.voice;
            if (!swap && mode == this.mode && half == this.half) return;
            this.mode = mode;
            this.half = half;
            this.voice = voice;
            SongPipe p = pipe;
            /* 正要换位置的，换过去自然就是新的 */
            if (ring != null) { if ((p != null || swap) && (jump == null || jump.at >= 0)) jump = new Jump(0, at); }
            else {
                if (p != null) p.tone(mode, half);
                if (swap && jump == null) jump = new Jump(-1, 0);
            }
        }
    }

    /** 左右两边一模一样，消不了人声 */
    boolean mono() { SongPipe p = pipe; return p != null && p.cut.mono(); }
    /** 车外听到哪了 */
    void heard(int at) { heard = at; }
    /** 能响了 */
    boolean filled() { return filled; }

    /** 车里现在听到哪了，微秒 */
    long us() {
        synchronized (gate) {
            return spk == null || base < 0 ? from : (base + played()) * 1000000L / hz;
        }
    }

    void close() {
        closed = true;
        synchronized (gate) { if (spk != null && base >= 0) from = (base + played()) * 1000000L / hz; hush(); }
    }

    // ---------------------------------------------------------------- 车内音响

    private AudioTrack spk;
    private int hz;
    /** 从多少微秒开始的；这次清空以后写的第一帧是第几帧、写了多少；停着的时候停在哪 */
    private long from, base = -1, wrote, held, asked, began, mark, markAt;
    private boolean on, sure, drained;
    private final AudioTimestamp ts = new AudioTimestamp();

    private void turnOn() { on = true; sure = false; asked = 0; began = System.nanoTime(); spk.play(); }

    /** 不要了的声音马上停。清空了再用，有的机器报的位置会乱，所以下次另开一个。持有 gate 时叫 */
    private void hush() {
        final AudioTrack t = spk;
        spk = null;
        on = drained = false;
        base = -1;
        wrote = held = 0;
        if (t == null) return;
        try { t.pause(); t.flush(); } catch (IllegalStateException ignore) { }
        new Thread(new Runnable() { @Override public void run() { t.release(); } }, "deck-off").start();
    }

    /** 清空以后放了多少帧。持有 gate 时叫 */
    private long played() {
        if (!on) return held;
        long now = System.nanoTime();
        if (drained) return Math.min(wrote, held + (now - began) * hz / 1000000000L);          // 停了以后，系统报的位置是 0
        long head = spk.getPlaybackHeadPosition() & 0xFFFFFFFFL;
        if (now - asked > (sure ? 500000000L : 20000000L)) {
            asked = now;
            if (spk.getTimestamp(ts) && ts.nanoTime > began && ts.framePosition > 0) { mark = ts.framePosition; markAt = ts.nanoTime; sure = true; }
        }
        long p = sure ? mark + (now - markAt) * hz / 1000000000L : head - hz / 20;
        return Math.max(0, Math.min(p, Math.min(head, wrote)));
    }

    /** 后面没有了，剩下的放完。持有 gate 时叫 */
    private void drain() { held = played(); began = System.nanoTime(); drained = true; spk.stop(); }

    private void speaker() throws IOException {
        int size = Math.max(AudioTrack.getMinBufferSize(hz, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT), hz * 4 * ROOM_MS / 1000);
        AudioTrack t;
        try {
            t = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setAudioFormat(new AudioFormat.Builder().setSampleRate(hz).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                    .setBufferSizeInBytes(size).setTransferMode(AudioTrack.MODE_STREAM).build();
        } catch (RuntimeException e) {
            Log.w(TAG, "车内音响打不开 " + hz + " Hz: " + e);
            throw new IOException("车内音响打不开");
        }
        t.setVolume(volume);
        synchronized (gate) {
            if (jump != null && jump.at < 0 || closed) { t.release(); return; }
            hush();
            spk = t;
            if (play) turnOn();
        }
    }

    // ---------------------------------------------------------------- 解码的线程

    private MediaCodec codec;
    private volatile SongPipe pipe;
    private RateStream conv;
    private int chosen = -1, channels, coded, drop;
    private boolean inEnd, outEnd, fresh, ended;
    /** 换到哪里；接下来该来第几帧 */
    private long aimUs, at;
    private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
    private float[] flat = new float[0];
    private short[] wait = new short[0];
    private int waitAt, waitN;
    private long waitBase;

    private void work() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
        long moved = System.currentTimeMillis();
        try {
            while (!closed) {
                Jump j = jump;
                if (j != null) { go(j); moved = System.currentTimeMillis(); }
                if (ended) { if (ring == null && done()) { ear.over(this); return; } nap(20); continue; }
                if (outEnd) { if (sent()) finish(); else nap(10); continue; }
                boolean full = !sent();
                if (step(full)) moved = System.currentTimeMillis();
                else if (full) { moved = System.currentTimeMillis(); nap(10); }
                else if (System.currentTimeMillis() - moved > 8000) throw new IOException("车机解码超时，请重试");
            }
        } catch (IOException e) {
            if (!closed) ear.bad(this, e.getMessage());
        } catch (RuntimeException e) {
            Log.w(TAG, "放不了 " + path + ": " + e);
            if (!closed) ear.bad(this, new File(path).isFile() ? Formats.bad(path) : "找不到歌曲文件，U 盘可能已拔出");
        } finally {
            if (codec != null) { try { codec.stop(); } catch (RuntimeException ignore) { } codec.release(); }
            ex.release();
            synchronized (gate) {
                if (spk != null && base >= 0) from = (base + played()) * 1000000L / hz;
                hush();
            }
        }
    }

    /** 换位置、换一条声音、车外那份重来一截 */
    private void go(Jump j) throws IOException {
        synchronized (gate) {
            if (jump == j) jump = null;
            if (j.at < 0) { waitN = waitAt = 0; aimUs = j.us; }
            else if (ring != null) { waitN = waitAt = 0; ring.redo(j.at); aimUs = ring.ready() / 2 * 1000000L / LiveTalk.SAMPLE_RATE; }
            else if (!fresh && hz > 0) aimUs = pipe.due() * 1000000L / hz;                 // 只换一条声音：接着写到的地方
        }
        if (ring != null && j.at >= 0) ear.redo(this, ring.ready());
        int t = sounds.get(voice);
        if (t != chosen) {
            if (codec != null) { try { codec.stop(); } catch (RuntimeException ignore) { } codec.release(); codec = null; }
            if (chosen >= 0) ex.unselectTrack(chosen);
            ex.selectTrack(chosen = t);
            MediaFormat f = ex.getTrackFormat(t);
            codec = AudioDecoder.codec(f, path);
            codec.configure(f, null, null, 0);
            codec.start();
            shape(f);
        } else codec.flush();
        ex.seekTo(Math.max(0, aimUs - 200000 - SongPipe.EARLY * 1000000L / Math.max(8000, next)), MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
        inEnd = outEnd = ended = tail = false;
        fresh = true;
    }

    private void shape(MediaFormat f) {
        int rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE);
        channels = Math.max(1, f.getInteger(MediaFormat.KEY_CHANNEL_COUNT));
        coded = f.containsKey("pcm-encoding") ? f.getInteger("pcm-encoding") : AudioFormat.ENCODING_PCM_16BIT;
        if (rate == next) return;
        next = rate;
    }
    /** 解出来的采样率；和正在用的不一样就重开一套 */
    private int next;

    /** @param full 手里的还没送完，先别解新的 */
    private boolean step(boolean full) throws IOException {
        boolean moved = false;
        if (!inEnd) {
            int i = codec.dequeueInputBuffer(full ? 0 : 2000);
            if (i >= 0) {
                ByteBuffer b = codec.getInputBuffer(i);
                int n = b == null ? -1 : ex.readSampleData(b, 0);
                inEnd = n < 0;
                codec.queueInputBuffer(i, 0, Math.max(0, n), inEnd ? 0 : ex.getSampleTime(), inEnd ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                if (!inEnd) ex.advance();
                moved = true;
            }
        }
        if (full) return moved;
        int o = codec.dequeueOutputBuffer(info, 5000);
        if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { shape(codec.getOutputFormat()); return true; }
        if (o < 0) return moved;
        if (info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) take(codec.getOutputBuffer(o), info);
        codec.releaseOutputBuffer(o, false);
        if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outEnd = true;
        return true;
    }

    /** 解出来的一块：认清是第几帧，缺的补静音，多的不要 */
    private void take(ByteBuffer b, MediaCodec.BufferInfo k) throws IOException {
        if (b == null) return;
        if (next != hz) {
            if (!fresh) aimUs = pipe.due() * 1000000L / hz;
            SongPipe p = new SongPipe(next);
            synchronized (gate) { if (spk != null) { from = aimUs; hush(); } hz = next; pipe = p; }
            fresh = true;
        }
        if (ring == null && spk == null) speaker();
        int n = floats(b, k), skip = 0;
        long f = Math.round(k.presentationTimeUs * (double) hz / 1000000);
        boolean start = fresh;
        if (start) {
            long want = Math.round(aimUs * (double) hz / 1000000);
            if (ring != null) {
                /* 车外那份的采样要正好落在原来的格子上 */
                int s = ring.ready() / 2, down = hz / gcd(hz, LiveTalk.SAMPLE_RATE);
                want = Math.max(0, ((long) s * hz / LiveTalk.SAMPLE_RATE - hz / 10) / down * down);
                RateStream c = new RateStream(hz, 2, LiveTalk.SAMPLE_RATE, true);
                if (conv != null) c.like(conv);
                conv = c;
                drop = (int) (s - want * LiveTalk.SAMPLE_RATE / hz) * 2;
            }
            long begin = Math.max(0, want - SongPipe.EARLY);
            if (f + n <= begin) return;                      // 离要的地方还远
            if (f < begin) { skip = (int) (begin - f); f = begin; }
            begin = Math.min(f, want);                       // 这里还没有声音的话，补静音补到有为止
            if (f - want > hz * 60L && ring == null) begin = want = f;
            pipe.tone(mode, half);
            pipe.start(begin, want);
            at = begin;
            fresh = false;
        }
        long gap = f - at;
        if (gap > (start ? 0 : hz / 10)) {
            for (float[] zero = new float[8192]; gap > 0; ) { int c = (int) Math.min(gap, 4096); pipe.feed(zero, c); give(); gap -= c; at += c; }
        } else if (gap < -hz / 10) skip += (int) Math.min(n - skip, -gap);
        if (n - skip <= 0) return;
        if (skip > 0) System.arraycopy(flat, skip * 2, flat, 0, (n - skip) * 2);
        pipe.feed(flat, n - skip);
        at += n - skip;
        give();
    }
    private static int gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }

    /** 都变成左右两路。@return 几帧 */
    private int floats(ByteBuffer b, MediaCodec.BufferInfo k) {
        b.position(k.offset);
        b.limit(k.offset + k.size);
        b.order(ByteOrder.LITTLE_ENDIAN);
        boolean fine = coded == AudioFormat.ENCODING_PCM_FLOAT;
        int n = k.size / (fine ? 4 : 2) / channels;
        if (flat.length < n * 2) flat = new float[n * 2];
        for (int i = 0; i < n; i++) {
            float l = 0, r = 0;
            for (int c = 0; c < channels; c++) {
                float v = fine ? b.getFloat() : b.getShort() / 32768f;
                if (channels == 1) l = r = v;
                else if (channels == 2) { if (c == 0) l = v; else r = v; }
                else if (c == 0) l += v * 0.6f;                    // 5.1：左 右 中 低音 左后 右后
                else if (c == 1) r += v * 0.6f;
                else if (c == 2) { l += v * 0.42f; r += v * 0.42f; }
                else if (c > 3) { if ((c & 1) == 0) l += v * 0.42f; else r += v * 0.42f; }
            }
            flat[i * 2] = l;
            flat[i * 2 + 1] = r;
        }
        return n;
    }

    /** 处理好的，放进要送的那一堆 */
    private void give() {
        int n = pipe.frames;
        if (n == 0) return;
        if (waitAt == waitN) { waitAt = waitN = 0; waitBase = pipe.first; }
        if (wait.length < (waitN + n) * 2) wait = java.util.Arrays.copyOf(wait, (waitN + n) * 3);
        for (int i = 0; i < n * 2; i++) wait[waitN * 2 + i] = (short) (Math.max(-1, Math.min(1, pipe.out[i])) * 32767);
        waitN += n;
    }

    /** 手里的往外送。@return 送完了 */
    private boolean sent() throws IOException {
        if (waitAt == waitN) return ring == null || ring.ready() - heard < AHEAD;
        if (ring != null) {
            byte[] b = new byte[(waitN - waitAt) * 4];
            ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(wait, waitAt * 2, (waitN - waitAt) * 2);
            waitAt = waitN;
            out(conv.feed(b, b.length));
            return ring.ready() - heard < AHEAD;
        }
        synchronized (gate) {
            if (closed || spk == null) { waitAt = waitN = 0; return false; }
            int n = spk.write(wait, waitAt * 2, (waitN - waitAt) * 2, AudioTrack.WRITE_NON_BLOCKING);
            if (n < 0) {                                       // 换了输出设备之类的，重开一个
                Log.w(TAG, "车内音响写不进去: " + n);
                if (++broken > 5) throw new IOException("车内音响打不开");
                if (base >= 0) from = (base + played()) * 1000000L / hz;
                jump = new Jump(from, -1);
                hush();
                return false;
            }
            if (n > 0) { if (base < 0) base = waitBase + waitAt; filled = true; wrote += n / 2; }
            waitAt += n / 2;
            return waitAt == waitN;
        }
    }
    private int broken;

    private void out(byte[] pcm) {
        int skip = Math.min(drop, pcm.length);
        drop -= skip;
        ring.put(pcm, skip);
        filled = true;
    }

    /** 整首都解完了 */
    private void finish() throws IOException {
        if (!tail) {
            tail = true;
            if (pipe != null && !fresh) { pipe.flush(); give(); }
            if (waitAt < waitN) return;
        }
        tail = false;
        ended = true;
        if (at * 1000L / Math.max(1, hz) < durMs - 5000 && !new File(path).isFile()) throw new IOException("找不到歌曲文件，U 盘可能已拔出");
        if (hz == 0) throw new IOException(Formats.bad(path));
        if (ring != null) { if (conv != null) out(conv.flush()); ring.end(); return; }
        synchronized (gate) { if (spk != null && on) drain(); }
    }
    private boolean tail;

    /** 车里的都放出来了 */
    private boolean done() {
        synchronized (gate) {
            if (spk == null || wrote == 0) return jump == null;
            if (!play) return false;
            if (!on) { turnOn(); drain(); }                      // 停在最后不到半秒的地方，又接着放
            return System.nanoTime() - began > (wrote - held) * 1000000000L / hz + 150000000L;
        }
    }

    private static void nap(int ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
}
