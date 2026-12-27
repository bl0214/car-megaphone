package com.car.talk;

import android.content.Context;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;

import com.car.talk.link.Log;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * 把音频文件解成单声道，采样率由调用的人定：音效存 24 kHz，歌曲直接 8 kHz。
 *
 * 边解边转换，几分钟的文件也不会把内存撑爆。WAV 自己解（各种位深都认），
 * 其余格式（MP3 / M4A / AAC / OGG / FLAC / AMR）交给系统解码器。
 * 抛出的说明都是能直接给用户看的话。
 */
final class AudioDecoder {
    private static final String TAG = "AudioDecoder";
    private static final int MAX_SEC = 300;

    /** 接收解出来的单声道；返回 false 表示不用再解了 */
    interface Sink { boolean put(byte[] pcm) throws IOException; }

    private AudioDecoder() { }

    /** 整段解出来，给音效用。本来就只有 8 kHz 的不往上转，白占地方 */
    static Clip decode(Context ctx, String name, byte[] raw, boolean voice) throws IOException {
        final int rate = isWav(raw) && raw.length > 28 && i32(raw, 24) == 8000 ? 8000 : Clip.MASTER;
        final ByteArrayOutputStream o = new ByteArrayOutputStream(1 << 17);
        Sink sink = new Sink() {
            @Override public boolean put(byte[] p) throws IOException {
                if (o.size() + p.length > MAX_SEC * 2 * rate) throw new IOException("太长了，一个音效最多 " + MAX_SEC / 60 + " 分钟");
                o.write(p, 0, p.length);
                return true;
            }
        };
        if (isWav(raw)) {
            wav(raw, rate, sink);
        } else {
            /* 有的解码器靠扩展名认格式 */
            String ext = name == null ? "" : name.replaceFirst("^.*(\\.[A-Za-z0-9]{1,5})$", "$1");
            File tmp = File.createTempFile("ct_dec_", ext.startsWith(".") ? ext : ".tmp", ctx.getCacheDir());
            try {
                FileOutputStream f = new FileOutputStream(tmp);
                try { f.write(raw); } finally { f.close(); }
                stream(tmp.getPath(), rate, false, sink);
            } finally {
                tmp.delete();
            }
        }
        if (o.size() < rate / 20) throw new IOException("这个文件里没有声音");
        return new Clip(o.toByteArray(), rate, voice);
    }

    /** 用系统解码器解一个文件。shape = 滤掉低频并拉齐响度（歌曲用） */
    static void stream(String path, int rate, boolean shape, Sink out) throws IOException {
        MediaExtractor ex = new MediaExtractor();
        MediaCodec codec = null;
        try {
            try { ex.setDataSource(path); }
            catch (IOException e) { throw new IOException("这个文件打不开，可能不是音频，或者没下载完整"); }
            MediaFormat fmt = null;
            for (int i = 0; i < ex.getTrackCount() && fmt == null; i++) {
                MediaFormat f = ex.getTrackFormat(i);
                String m = f.getString(MediaFormat.KEY_MIME);
                if (m != null && m.startsWith("audio/")) { ex.selectTrack(i); fmt = f; }
            }
            if (fmt == null) throw new IOException("这个文件里没有声音");
            codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));
            codec.configure(fmt, null, null, 0);
            codec.start();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            RateStream conv = null;
            boolean inEnd = false, isFloat = false;
            byte[] buf = new byte[16384];
            long moved = System.currentTimeMillis();
            while (true) {
                if (!inEnd) {
                    int ii = codec.dequeueInputBuffer(5000);
                    if (ii >= 0) {
                        ByteBuffer ib = codec.getInputBuffer(ii);
                        int n = ib == null ? -1 : ex.readSampleData(ib, 0);
                        inEnd = n < 0;
                        codec.queueInputBuffer(ii, 0, Math.max(0, n), inEnd ? 0 : ex.getSampleTime(), inEnd ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                        if (!inEnd) ex.advance();
                        moved = System.currentTimeMillis();
                    }
                }
                int oi = codec.dequeueOutputBuffer(info, 5000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    fmt = codec.getOutputFormat();       // HE-AAC 之类的真实采样率这时才知道
                    isFloat = fmt.containsKey("pcm-encoding") && fmt.getInteger("pcm-encoding") == 4;
                } else if (oi >= 0) {
                    moved = System.currentTimeMillis();
                    boolean more = true;
                    ByteBuffer ob = codec.getOutputBuffer(oi);
                    if (ob != null && info.size > 0) {
                        if (conv == null) conv = new RateStream(fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE), fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT), rate, shape);
                        int n = info.size;
                        if (buf.length < n) buf = new byte[n];
                        ob.position(info.offset);
                        ob.get(buf, 0, n);
                        if (isFloat) n = floatTo16(buf, n);
                        more = out.put(conv.feed(buf, n));
                    }
                    codec.releaseOutputBuffer(oi, false);
                    if (!more) return;
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
                }
                if (System.currentTimeMillis() - moved > 8000) throw new IOException("车机解码没有反应，请再试一次");
            }
            if (conv != null) out.put(conv.flush());
        } catch (RuntimeException e) {
            Log.w(TAG, "解码失败 " + path + ": " + e);
            throw new IOException("车机解不了这种格式，转成 MP3 再试");
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (RuntimeException ignore) { }
                codec.release();
            }
            ex.release();
        }
    }

    private static int floatTo16(byte[] b, int n) {
        ByteBuffer in = ByteBuffer.wrap(b.clone()).order(ByteOrder.LITTLE_ENDIAN), o = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
        for (int i = 0; i + 3 < n; i += 4) o.putShort((short) (Math.max(-1f, Math.min(1f, in.getFloat())) * 32767));
        return n / 2;
    }

    // ---------------------------------------------------------------- WAV

    static boolean isWav(byte[] b) {
        return b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'A' && b[10] == 'V' && b[11] == 'E';
    }

    /** 8 / 16 / 24 / 32 位整数和 32 位浮点 */
    static void wav(byte[] w, int outRate, Sink out) throws IOException {
        int kind = 1, ch = 1, rate = 0, bits = 16, off = -1, len = 0;
        for (int p = 12; p + 8 <= w.length; ) {
            int size = i32(w, p + 4);
            if (w[p] == 'f' && w[p + 1] == 'm' && w[p + 2] == 't' && p + 24 <= w.length) {
                kind = i16(w, p + 8);
                ch = i16(w, p + 10);
                rate = i32(w, p + 12);
                bits = i16(w, p + 22);
                if (kind == 0xFFFE && p + 34 <= w.length) kind = i16(w, p + 32);     // 扩展格式，真正的类型在后面
            } else if (w[p] == 'd' && w[p + 1] == 'a' && w[p + 2] == 't' && w[p + 3] == 'a') {
                off = p + 8;
                len = size <= 0 ? w.length - off : Math.min(size, w.length - off);   // 边录边写的文件长度可能没填
                break;
            }
            if (size < 0 || size > w.length) break;
            p += 8 + size + (size & 1);
        }
        int bytes = bits / 8;
        boolean ok = (kind == 1 && (bits == 8 || bits == 16 || bits == 24 || bits == 32)) || (kind == 3 && bits == 32);
        if (!ok || off < 0 || ch < 1 || ch > 8 || rate < 4000 || rate > 192000) throw new IOException("这种 WAV 放不了，转成 MP3 再试");
        int frames = len / (bytes * ch), chunk = 4096;
        RateStream conv = rate == outRate ? null : new RateStream(rate, 1, outRate, false);
        for (int f = 0; f < frames; f += chunk) {
            int n = Math.min(chunk, frames - f);
            byte[] mono = new byte[n * 2];
            for (int i = 0; i < n; i++) {
                double v = 0;
                for (int c = 0; c < ch; c++) v += sample(w, off + ((f + i) * ch + c) * bytes, bits, kind == 3);
                int s = (int) Math.max(-32768, Math.min(32767, Math.round(v / ch)));
                mono[i * 2] = (byte) s;
                mono[i * 2 + 1] = (byte) (s >> 8);
            }
            if (!out.put(conv == null ? mono : conv.feed(mono, mono.length))) return;
        }
        if (conv != null) out.put(conv.flush());
    }

    private static double sample(byte[] w, int p, int bits, boolean isFloat) {
        switch (bits) {
            case 8: return ((w[p] & 0xFF) - 128) * 256;
            case 16: return (short) i16(w, p);
            case 24: return (i16(w, p) | w[p + 2] << 16) / 256.0;
            default:
                if (!isFloat) return i32(w, p) / 65536.0;
                float f = Float.intBitsToFloat(i32(w, p));
                return Float.isNaN(f) ? 0 : Math.max(-1f, Math.min(1f, f)) * 32767.0;
        }
    }

    // ---------------------------------------------------------------- 小工具

    /** 裁掉开头结尾的安静部分，留一点余量。只给合成的语音用，麦克风录的用 {@link com.car.talk.link.Trim} */
    static byte[] trimSilence(byte[] pcm, int rate) {
        int n = pcm.length / 2, a = 0, b = n - 1, peak = 0;
        for (int i = 0; i < n; i++) peak = Math.max(peak, Math.abs((short) i16(pcm, i * 2)));
        int thr = Math.max(90, Math.min(380, peak / 25));
        while (a < n && Math.abs((short) i16(pcm, a * 2)) < thr) a++;
        while (b > a && Math.abs((short) i16(pcm, b * 2)) < thr) b--;
        if (a >= b) return pcm;
        a = Math.max(0, a - rate / 12);
        b = Math.min(n, b + rate / 12);
        byte[] r = java.util.Arrays.copyOfRange(pcm, a * 2, b * 2);
        /* 剪开的地方 8 毫秒内淡进淡出，免得「啪」一声 */
        int m = r.length / 2, f = Math.min(m / 2, rate / 125);
        for (int i = 0; i < f; i++) for (int k : new int[]{i, m - 1 - i}) {
            int v = (short) i16(r, k * 2) * (i + 1) / f;
            r[k * 2] = (byte) v;
            r[k * 2 + 1] = (byte) (v >> 8);
        }
        return r;
    }

    private static int i16(byte[] b, int p) { return (b[p] & 0xFF) | (b[p + 1] & 0xFF) << 8; }
    private static int i32(byte[] b, int p) { return i16(b, p) | i16(b, p + 2) << 16; }
}
