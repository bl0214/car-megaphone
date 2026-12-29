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
 * 边解边转换，几分钟的文件也不会把内存撑爆。没压缩的自己读（WAV、AIFF 等，见 {@link PcmFile}），
 * 其余的交给系统解码器：有哪些格式见 {@link Formats}，视频只取里面的声音。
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
        PcmFile pcm = PcmFile.open(raw, raw.length);
        final int rate = pcm != null && pcm.rate == 8000 ? 8000 : Clip.MASTER;
        final ByteArrayOutputStream o = new ByteArrayOutputStream(1 << 17);
        Sink sink = new Sink() {
            @Override public boolean put(byte[] p) throws IOException {
                if (o.size() + p.length > MAX_SEC * 2 * rate) throw new IOException("音效最长 " + MAX_SEC / 60 + " 分钟");
                o.write(p, 0, p.length);
                return true;
            }
        };
        if (pcm != null && pcm.ok()) {
            read(pcm, raw, rate, sink);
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
        if (o.size() < rate / 20) throw new IOException("文件里没有声音");
        return new Clip(o.toByteArray(), rate, voice);
    }

    /** 用系统解码器解一个文件。shape = 滤掉低频并拉齐响度（歌曲用） */
    static void stream(String path, int rate, boolean shape, Sink out) throws IOException {
        MediaExtractor ex = new MediaExtractor();
        MediaCodec codec = null;
        try {
            MediaFormat fmt = open(ex, path);
            codec = codec(fmt, path);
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
                if (System.currentTimeMillis() - moved > 8000) throw new IOException("车机解码超时，请重试");
            }
            if (conv != null) out.put(conv.flush());
        } catch (RuntimeException e) {
            Log.w(TAG, "解码失败 " + path + ": " + e);
            throw new IOException(Formats.bad(path));
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (RuntimeException ignore) { }
                codec.release();
            }
            ex.release();
        }
    }

    /** 打开，选中里面的声音 */
    private static MediaFormat open(MediaExtractor ex, String path) throws IOException {
        try { ex.setDataSource(path); }
        catch (IOException e) { throw new IOException(Formats.bad(path)); }
        for (int i = 0; i < ex.getTrackCount(); i++) {
            MediaFormat f = ex.getTrackFormat(i);
            String m = f.getString(MediaFormat.KEY_MIME);
            if (m != null && m.startsWith("audio/")) { ex.selectTrack(i); return f; }
        }
        throw new IOException(Formats.mute(path));
    }
    private static MediaCodec codec(MediaFormat f, String path) throws IOException {
        String m = f.getString(MediaFormat.KEY_MIME);
        try { return MediaCodec.createDecoderByType(m); }
        catch (Exception e) {
            Log.w(TAG, "没有 " + m + " 的解码器: " + e);
            throw new IOException(Formats.bad(path));
        }
    }

    /** 这台车机放得了这个文件吗。放不了就抛出说明 */
    static void check(String path) throws IOException {
        MediaExtractor ex = new MediaExtractor();
        try { codec(open(ex, path), path).release(); }
        catch (RuntimeException e) { throw new IOException(Formats.bad(path)); }
        finally { ex.release(); }
    }

    /** 这台车机的系统解码器都认哪些声音，导出日志时写一行 */
    static String knows() {
        java.util.Set<String> s = new java.util.TreeSet<String>();
        try {
            for (android.media.MediaCodecInfo c : new android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
                if (!c.isEncoder()) for (String t : c.getSupportedTypes()) if (t.startsWith("audio/")) s.add(t.substring(6));
            }
        } catch (RuntimeException e) { return "查不到：" + e; }
        return s.toString().replaceAll("[\\[\\]]", "");
    }

    private static int floatTo16(byte[] b, int n) {
        ByteBuffer in = ByteBuffer.wrap(b.clone()).order(ByteOrder.LITTLE_ENDIAN), o = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
        for (int i = 0; i + 3 < n; i += 4) o.putShort((short) (Math.max(-1f, Math.min(1f, in.getFloat())) * 32767));
        return n / 2;
    }

    // ---------------------------------------------------------------- 没压缩的

    /** 读不了就抛出说明 */
    static void wav(byte[] w, int outRate, Sink out) throws IOException {
        PcmFile f = PcmFile.open(w, w.length);
        if (f == null || !f.ok()) throw new IOException("不支持这种 WAV，请转成 MP3");
        read(f, w, outRate, out);
    }
    private static void read(PcmFile f, byte[] w, int outRate, final Sink out) throws IOException {
        if (f.rate == outRate) { f.read(w, true, out); return; }
        final RateStream conv = new RateStream(f.rate, 1, outRate, false);
        f.read(w, true, new Sink() { @Override public boolean put(byte[] p) throws IOException { return out.put(conv.feed(p, p.length)); } });
        out.put(conv.flush());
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
}
