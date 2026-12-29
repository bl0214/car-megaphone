package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.MediaTimestamp;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;

import com.car.talk.link.Log;

import org.json.JSONObject;

import java.io.IOException;

/**
 * 伴奏引擎。默认只在车里放，给 K 歌当伴奏（人声见 {@link Sing}）；
 * 打开「放歌和唱歌」以后，车里放原音质，车外同步放一份，麦克风的声音叠进车外那份里。
 *
 * 怎么做到合拍：
 *   车里比车外早放两秒多。唱的人跟着车里的歌唱，人声带着「唱的那一刻歌放到哪」的位置，
 *   等车外放到同一个位置时，人声已经提前写进去了。所以传输慢一点、快一点都不影响合拍，
 *   只影响车外比车里晚多少。
 *   功放和麦克风本身的延迟由 AlignFinder 从拾到的歌里量出来，自动扣掉。
 */
final class MusicEngine {
    private static final String TAG = "MusicEngine";
    private static final int B = MixTrack.BYTES_PER_MS;
    private static volatile MusicEngine I;

    static MusicEngine get(Context c) {
        synchronized (MusicEngine.class) {
            if (I == null) I = new MusicEngine(c.getApplicationContext());
            return I;
        }
    }
    static MusicEngine peek() { return I; }

    final MusicLib lib;
    private final Context app;
    private final SharedPreferences sp;
    private final Handler h;
    private final AudioManager am;
    private Object focusReq;
    private boolean pausedByFocus;
    /** 只在车里放时，车机的麦克风一开就先停住，说完接着放 */
    private boolean hush;

    private volatile MusicLib.Track track;
    private volatile MediaPlayer mp;
    private volatile SongPcm pcm;
    private volatile MixTrack mix;
    private volatile MusicOut out;
    private volatile boolean playing, loading, ending, outOn;
    /** 这首歌车外也放 */
    private volatile boolean outside;
    private volatile int pausedMs, durMs;
    private volatile String error = "", outError = "";
    /** 每次换歌、暂停、拖动加一；旧的车外任务发现号码变了就自己收尾 */
    private volatile int gen = 0;
    private volatile boolean restart;
    private volatile int lagMs = 0;
    private final Object outLock = new Object();

    /** 车外最多连着放多久；停下来歇够这么久，才重新算起 */
    static int MOST_MS = 1800000, REST_MS = 120000;
    /** 车外从什么时候起一直在放、最近一次停下来是什么时候，Fuse.now 的钟 */
    private volatile long loudAt, quietAt;

    private volatile int level;
    private volatile int userAlignMs, extraLeadMs;

    /** 人声比歌晚多少毫秒。车机麦克风和手机差得多，各量各的 */
    private static final class Lag {
        final String key;
        final AlignFinder finder = new AlignFinder();
        volatile int ms;
        volatile boolean known;
        Lag(String key, int ms) { this.key = key; this.ms = ms; }
    }
    private final Lag carLag, phoneLag;
    private volatile Lag lag;
    private int voiceNext = -1, lateRow = 0;

    private volatile Thread probing;

    private MusicEngine(Context c) {
        app = c;
        sp = c.getSharedPreferences("cartalk", Context.MODE_PRIVATE);
        am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        lib = new MusicLib(c);
        level = sp.getInt("music_level", WavUtil.VOLUME_DEFAULT);
        userAlignMs = sp.getInt("music_align", 0);
        lag = carLag = new Lag("music_lag_auto", sp.getInt("music_lag_auto", 0));
        phoneLag = new Lag("music_lag_phone", sp.getInt("music_lag_phone", carLag.ms + 90));    // 手机话筒、预读、网络加起来大约晚这么多，唱两句会自己校准
        extraLeadMs = sp.getInt("music_lead_extra", 0);
        HandlerThread t = new HandlerThread("music");
        t.start();
        h = new Handler(t.getLooper());
    }

    // ---------------------------------------------------------------- 对外

    boolean playing() { return playing; }

    /** 车外这会儿归伴奏用：喊话、音效都要叠到歌上，不能另起一路 */
    boolean claims() { return outside && (playing || loading || ending) && outError.length() == 0 && !TalkHost.isSandbox(); }

    void play(final String id) {
        h.post(new Runnable() {
            @Override public void run() {
                MusicLib.Track t = lib.find(id);
                if (t == null) { error = "歌曲不在列表里，请重新扫描"; return; }
                open(t, 0);
            }
        });
    }

    void toggle() {
        h.post(new Runnable() {
            @Override public void run() {
                pausedByFocus = false;
                if (playing) doPause();
                else if (track != null) open(track, pausedMs);
                else {
                    MusicLib.Track t = lib.find(sp.getString("music_last", ""));
                    if (t == null && !lib.all().isEmpty()) t = lib.all().get(0);
                    if (t != null) open(t, 0);
                }
            }
        });
    }

    void pause() {
        h.post(new Runnable() { @Override public void run() { pausedByFocus = hush = false; if (playing || loading || ending) doPause(); } });
    }

    void step(final int d) {
        h.post(new Runnable() {
            @Override public void run() {
                MusicLib.Track t = track;
                /* 放了一会儿再点上一首，先回到这首开头，和一般播放器一样 */
                if (d < 0 && t != null && posMs() > 4000) { open(t, 0); return; }
                t = lib.step(t == null ? "" : t.id, d);
                if (t != null) open(t, 0);
            }
        });
    }

    void seek(final int ms) {
        h.post(new Runnable() {
            @Override public void run() {
                if (track == null) return;
                int to = Math.max(0, Math.min(Math.max(0, durMs - 1500), ms));
                if (playing) open(track, to);
                else pausedMs = to;
            }
        });
    }

    int level() { return level; }
    void setLevel(int lv) {
        level = Math.max(0, Math.min(10, lv));
        sp.edit().putInt("music_level", level).apply();
        MusicOut o = out;
        if (o != null) o.setGain(gain());
    }

    /** 人声相对伴奏再往后挪多少毫秒（负数往前） */
    void setAlign(int ms) {
        userAlignMs = Math.max(-400, Math.min(400, ms));
        sp.edit().putInt("music_align", userAlignMs).apply();
        voiceNext = -1;
    }

    int posMs() {
        MediaPlayer p = mp;
        if (!playing || p == null) return pausedMs;
        try { return p.getCurrentPosition(); } catch (IllegalStateException e) { return pausedMs; }
    }

    JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            MusicLib.Track t = track;
            if (t == null) t = lib.find(sp.getString("music_last", ""));
            o.put("track", t == null ? JSONObject.NULL : t.json());
            o.put("playing", playing);
            o.put("loading", loading);
            o.put("pos", posMs());
            o.put("dur", durMs > 0 ? durMs : t == null ? 0 : t.durMs);
            o.put("error", error);
            o.put("out", !wide() ? "in" : TalkHost.isSandbox() ? "sandbox" : outError.length() > 0 ? "error"
                    : outOn ? "on" : playing ? "opening" : "off");
            o.put("out_error", outError);
            o.put("lag", outOn ? lagMs : 0);
            o.put("level", level);
            o.put("align", userAlignMs);
            o.put("aligned", lag.known);
            o.put("scanning", lib.scanning());
        } catch (Exception ignore) { }
        return o;
    }

    // ---------------------------------------------------------------- 车里

    private boolean wide() { return sp.getBoolean("music_on", false); }

    /** 只在车里放时，伴奏的音量自己调；往车外放时车里保持原样 */
    void trim() {
        MediaPlayer p = mp;
        float v = outside ? 1 : Sing.get(app).songGain();
        if (p != null) try { p.setVolume(v, v); } catch (IllegalStateException ignore) { }
    }

    private void open(MusicLib.Track t, int fromMs) {
        gen++;
        hush = false;
        outside = wide();
        ending = false;
        playing = false;
        error = "";
        outError = "";
        long rest = !outside || quietAt - loudAt < MOST_MS || TalkHost.isSandbox() ? 0 : quietAt + REST_MS - Fuse.now();
        if (rest > 0) {
            error = "连续播放太久，请 " + (rest + 999) / 1000 + " 秒后再放";
            return;
        }
        loading = true;
        boolean same = track != null && t.id.equals(track.id) && mp != null;
        track = t;
        pausedMs = fromMs;
        try {
            if (!same) {
                releasePlayer();
                MusicLib.materialize(t);
                final MediaPlayer p = new MediaPlayer();
                p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
                p.setDataSource(t.path);
                p.prepare();
                p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                    @Override public void onCompletion(MediaPlayer x) { songEnd(p); }
                });
                p.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                    @Override public boolean onError(MediaPlayer x, int what, int extra) {
                        if (p != mp) return true;
                        error = Formats.bad(track.path);
                        doPause();
                        releasePlayer();
                        return true;
                    }
                });
                mp = p;
                durMs = Math.max(0, p.getDuration());
                pcm = new SongPcm(app.getCacheDir(), t.path, durMs);
                sp.edit().putString("music_last", t.id).apply();
            }
            trim();
            requestFocus();
            if (Math.abs(mp.getCurrentPosition() - fromMs) > 30) {
                mp.setOnSeekCompleteListener(new MediaPlayer.OnSeekCompleteListener() {
                    @Override public void onSeekComplete(MediaPlayer x) {
                        x.setOnSeekCompleteListener(null);
                        if (x == mp && loading) begin();
                    }
                });
                if (Build.VERSION.SDK_INT >= 26) mp.seekTo(fromMs, MediaPlayer.SEEK_CLOSEST);
                else mp.seekTo(fromMs);
            } else {
                begin();
            }
        } catch (Exception e) {
            Log.w(TAG, "打不开 " + t.path + ": " + e);
            loading = false;
            error = e instanceof IOException && e.getMessage() != null && e.getMessage().contains("找不到")
                    ? e.getMessage() : new java.io.File(t.path).isFile() ? Formats.bad(t.path) : "找不到歌曲文件，U 盘可能已拔出";
            releasePlayer();
        }
    }

    private void begin() {
        MediaPlayer p = mp;
        if (p == null) return;
        int from = p.getCurrentPosition();
        p.start();
        loading = false;
        playing = true;
        voiceNext = -1;
        if (outside) { startOutside(from * B & ~1, System.currentTimeMillis() + leadMs()); return; }
        h.removeCallbacks(polite);
        h.postDelayed(polite, 300);
    }

    private final Runnable polite = new Runnable() {
        @Override public void run() {
            if (outside || !playing && !hush) return;
            boolean mic = TalkHost.get(app).micBusy();
            if (mic && playing) { doPause(); hush = true; }
            else if (!mic && hush) { open(track, pausedMs); return; }
            h.postDelayed(this, 300);
        }
    };

    private void doPause() {
        MediaPlayer p = mp;
        if (p != null) {
            try {
                if (playing) pausedMs = p.getCurrentPosition();
                p.pause();
            } catch (IllegalStateException ignore) { }
        }
        playing = false;
        loading = false;
        ending = false;
        gen++;
    }

    private void songEnd(MediaPlayer p) {
        if (p != mp || !playing) return;
        ending = true;
        playing = false;
        pausedMs = 0;
        final int g = gen;
        final MusicLib.Track t = track;
        /* 车外比车里晚，等它也放完再换下一首 */
        h.postDelayed(new Runnable() {
            @Override public void run() {
                if (g != gen) return;
                ending = false;
                MusicLib.Track n = t.id.startsWith("bgm_") ? t : lib.step(t.id, 1);
                if (n != null) open(n, 0); else gen++;
            }
        }, (outOn ? lagMs : 0) + 400);
    }

    private void releasePlayer() {
        MediaPlayer p = mp;
        mp = null;
        if (p != null) p.release();
        SongPcm s = pcm;
        pcm = null;
        if (s != null) s.close();
        durMs = 0;
    }

    private void requestFocus() {
        AudioManager.OnAudioFocusChangeListener l = new AudioManager.OnAudioFocusChangeListener() {
            @Override public void onAudioFocusChange(int c) {
                if (c == AudioManager.AUDIOFOCUS_GAIN) {
                    if (pausedByFocus && track != null && !playing) open(track, pausedMs);
                    pausedByFocus = false;
                } else if (c == AudioManager.AUDIOFOCUS_LOSS || c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                    boolean was = playing;
                    if (was) doPause();
                    pausedByFocus = was && c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT;
                }
            }
        };
        if (focusReq != null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            AudioFocusRequest r = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setOnAudioFocusChangeListener(l, h).build();
            am.requestAudioFocus(r);
            focusReq = r;
        } else {
            am.requestAudioFocus(l, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            focusReq = l;
        }
    }

    // ---------------------------------------------------------------- 车外

    private double gain() { return level * 0.16; }

    private int leadMs() {
        return (Boolean.FALSE.equals(ExtStream.rewriteOk) ? 2600 : ExtStream.leadMs()) + extraLeadMs;
    }

    /** @param startByte 车外从曲子哪里开始放；at = 计划开声的时刻 */
    private void startOutside(final int startByte, final long at) {
        final int g = gen;
        outOn = false;
        restart = false;
        if (TalkHost.isSandbox()) return;
        final SongPcm src = pcm;
        final MixTrack m = new MixTrack(src, gain());
        mix = m;
        new Thread(new Runnable() {
            @Override public void run() { session(g, m, startByte, at); }
        }, "music-out").start();
    }

    /** 一次车外播放从连接到收尾都在这一条线程里，不会和下一次交错 */
    private void session(int g, MixTrack m, int startByte, long at) {
        synchronized (outLock) {
            if (g != gen) return;
            for (int tries = 0; g == gen; tries++) {
                MusicOut o = null;
                long up = 0;
                try {
                    waitProbe();
                    o = openOut(m, startByte);
                    if (g != gen) break;
                    out = o;
                    while (g == gen && System.currentTimeMillis() < at) sleep(Math.min(20, Math.max(1, at - System.currentTimeMillis())));
                    if (g != gen) break;
                    o.launch();
                    up = System.currentTimeMillis();
                    if (loudAt == 0 || Fuse.now() - quietAt > REST_MS) loudAt = Fuse.now();
                    lagMs = Math.max(0, posMs() - o.heardByte() / B);
                    outOn = true;
                    Log.w(TAG, "车外开始放，比车里晚 " + lagMs + "ms");
                    if (watch(g, o, m)) return;
                    Log.w(TAG, restart ? "人声总是来不及，加大提前量重开" : "车外播放中断，重开");
                    if (o instanceof ExtStream && ((ExtStream) o).full()) ExtStream.rewriteOk = Boolean.FALSE;
                } catch (IOException e) {
                    Log.w(TAG, "车外放歌失败: " + e.getMessage());
                    /* 整首放不下就一片一片放，每片只占几十 KB */
                    if (e instanceof QnxClient.NotWritten && !Boolean.FALSE.equals(ExtStream.rewriteOk)) ExtStream.rewriteOk = Boolean.FALSE;
                    else if (g == gen && tries >= 1) { outError = "车外没有声音：" + TalkHost.plain(e, "连接断开"); return; }
                } finally {
                    outOn = false;
                    out = null;
                    if (o != null) o.stop();
                    if (up > 0) quietAt = Fuse.now();
                }
                if (g != gen || !playing) return;
                /* 连着断三次就不再试，车里照常放 */
                if (up > 0 && System.currentTimeMillis() - up > 30000) tries = 0;
                if (tries >= 3) { outError = "车外喇叭被占用，只在车里播放"; return; }
                restart = false;
                int lead = leadMs(), ahead = Math.max(lead, 2600);
                at = System.currentTimeMillis() + ahead;
                startByte = Math.max(0, posMs() + ahead - lead) * B & ~1;
                m = new MixTrack(pcm, gain());
                mix = m;
                voiceNext = -1;
            }
        }
    }

    /** 盯着播放进程；正常放完或被换掉返回 true，需要重开返回 false */
    private boolean watch(int g, MusicOut o, MixTrack m) {
        long check = System.currentTimeMillis() + 1000;
        while (g == gen) {
            sleep(20);
            if (restart) return false;
            if (o.heardByte() >= m.bytes()) { sleep(300); return true; }
            if (System.currentTimeMillis() < check) continue;
            check = System.currentTimeMillis() + 4000;
            if (Fuse.now() - loudAt > MOST_MS) {
                Log.w(TAG, "车外连着放歌到头了，停");
                pause();
                TalkHost.get(app).warn("已连续放歌 " + MOST_MS / 60000 + " 分钟，自动停止。请过一会儿再放");
                return true;
            }
            if (playing) lagMs = Math.max(0, posMs() - o.heardByte() / B);
            if (!o.checkAlive() && g == gen) return false;
        }
        return true;
    }

    private MusicOut openOut(MixTrack m, int startByte) throws IOException {
        MusicOut o = Boolean.FALSE.equals(ExtStream.rewriteOk) ? new PieceOut(m, startByte) : new ExtStream(m, startByte);
        try {
            o.open();
            return o;
        } catch (IOException e) {
            o.stop();
            throw e;
        }
    }

    /** 「唱歌」页开着时提前把连接和自检做掉，点播放就能马上开始。连接正用着就不去添乱 */
    void warm() { if (!claims() && BallTalk.CURRENT == null) probe(); }

    private void probe() {
        LiveTalk.warmup();
        synchronized (this) {
            if (ExtStream.rewriteOk != null || probing != null || TalkHost.isSandbox()) return;
            probing = new Thread(new Runnable() {
                @Override public void run() {
                    QnxClient q = null;
                    try {
                        q = LiveTalk.take(0);
                        ExtStream.rewriteOk = ExtStream.selfTest(q);
                        if (ExtStream.rewriteOk && !ExtPlayer.get().busy() && !BallTalk.isLive()) ExtStream.probeShortBuffer(q);
                    } catch (QnxClient.NotWritten e) {
                        ExtStream.rewriteOk = Boolean.FALSE;
                    } catch (IOException e) {
                        Log.w(TAG, "车外自检没做成，播放时再说: " + e.getMessage());
                    } finally {
                        LiveTalk.giveBack(q, 0);
                        probing = null;
                    }
                }
            }, "music-probe");
            probing.start();
        }
    }

    private void waitProbe() {
        if (ExtStream.rewriteOk == null) probe();
        Thread t = probing;
        if (t != null) try { t.join(9000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    /** 换了车外通道：之前的自检结论作废 */
    void channelChanged() {
        ExtStream.rewriteOk = null;
        ExtStream.shortBuffer = null;
        pause();
    }

    // ---------------------------------------------------------------- 人声

    /** 某个时刻（System.nanoTime 时基）车里的歌放到了第几个字节；没在放返回 -1 */
    private int songByteAt(long nano) {
        MediaPlayer p = mp;
        if (!playing || p == null) return -1;
        try {
            double us;
            MediaTimestamp ts = p.getTimestamp();
            if (ts != null && ts.getMediaClockRate() > 0) {
                us = ts.getAnchorMediaTimeUs() + (nano - ts.getAnchorSytemNanoTime()) / 1000.0 * ts.getMediaClockRate();
            } else {
                us = p.getCurrentPosition() * 1000.0 - (System.nanoTime() - nano) / 1000.0;
            }
            return us < 0 ? -1 : (int) (us * B / 1000) & ~1;
        } catch (IllegalStateException e) {
            return -1;
        }
    }

    /** 开麦或换了一次开麦时调用：下一段人声重新对位置 */
    /** 开始往歌上叠一段新的人声。phone = 声音从手机来 */
    void voiceStart(boolean phone) {
        voiceNext = -1;
        lateRow = 0;
        micLen = 0;
        lag = phone ? phoneLag : carLag;
    }

    /**
     * 麦克风的一段声音，叠到「唱它的那一刻」歌放到的位置。
     * @param voice 处理好、准备播出去的 8kHz 声音
     * @param raw   没处理过的同一段，用来量延迟
     * @param nano  第一个采样进麦克风的时刻
     * @param duck  喊话时把歌压低；唱歌不压
     */
    void voice(byte[] voice, byte[] raw, long nano, boolean duck) {
        int pos = songByteAt(nano);
        if (pos < 0) { voiceNext = -1; return; }
        measure(raw, pos);
        int at = pos + (userAlignMs - lag.ms) * B;
        /* 时间戳每次有几毫秒的抖动，跟着它走会在接缝处听到咔嗒声；偏得不多就紧接着上一段放 */
        if (voiceNext >= 0 && Math.abs(at - voiceNext) < 60 * B) at = voiceNext;
        voiceNext = at + voice.length;
        MusicOut o = out;
        MixTrack m = mix;
        if (o == null) { if (m != null) m.add(voice, at, duck); return; }
        int late = o.overlay(voice, at, duck);
        lateRow = late > 60 ? lateRow + 1 : 0;
        if (lateRow >= 3 && extraLeadMs < 2400 && outOn) {
            lateRow = 0;
            extraLeadMs += 800;
            sp.edit().putInt("music_lead_extra", extraLeadMs).apply();
            restart = true;
        }
    }

    private final byte[] micBuf = new byte[AlignFinder.WIN * 2];
    private int micLen = 0, micAt = 0;
    private volatile boolean measuring;

    private void measure(byte[] raw, int pos) {
        final Lag l = lag;
        if (l.known || measuring || raw == null) return;
        if (micLen > 0 && Math.abs(pos - (micAt + micLen)) > 30 * B) micLen = 0;
        if (micLen == 0) micAt = pos;
        int n = Math.min(raw.length, micBuf.length - micLen);
        System.arraycopy(raw, 0, micBuf, micLen, n);
        micLen += n;
        if (micLen < micBuf.length) return;
        micLen = 0;
        measuring = true;
        final short[] mic = shorts(micBuf);
        final int from = micAt - AlignFinder.MAX_LAG * 2;
        final SongPcm s = pcm;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    byte[] seg = new byte[(AlignFinder.WIN + AlignFinder.MAX_LAG - AlignFinder.MIN_LAG) * 2];
                    int skip = Math.max(0, -from);
                    if (s != null && skip < seg.length) s.read(from + skip, seg, skip, seg.length - skip);
                    AlignFinder.Hit hit = l.finder.add(mic, shorts(seg));
                    Log.w(TAG, "量到车里的歌晚 " + hit.ms() + "ms 可信度 " + Math.round(hit.score));
                    if (l.finder.trusted(hit)) {
                        l.ms = hit.ms();
                        l.known = true;
                        voiceNext = -1;
                        sp.edit().putInt(l.key, l.ms).apply();
                        Log.w(TAG, "人声自动对齐：提前 " + l.ms + "ms");
                    }
                } catch (Exception e) {
                    Log.w(TAG, "量延迟失败: " + e);
                } finally {
                    measuring = false;
                }
            }
        }, "music-align").start();
    }

    private static short[] shorts(byte[] b) {
        short[] s = new short[b.length / 2];
        for (int i = 0; i < s.length; i++) s[i] = (short) ((b[i * 2] & 0xFF) | (b[i * 2 + 1] << 8));
        return s;
    }

    // ---------------------------------------------------------------- 音效叠在歌上

    /** 歌在车外响着的时候，音效和场景音叠在歌上放，歌自动压低。返回 false 表示歌没在放 */
    boolean playOver(ExtPlayer.Job j, byte[] clip) {
        for (int i = 0; i < 200 && claims() && !outOn && !j.stop; i++) sleep(20);
        MusicOut o = out;
        if (!claims() || o == null) return false;
        int at = o.earliestByte() + 40 * B;
        o.overlay(clip, at, true);
        j.startAt = System.currentTimeMillis() + Math.max(0, at - o.heardByte()) / B;
        j.sounding = true;
        long end = j.startAt + j.durMs + 60;
        while (!j.stop && System.currentTimeMillis() < end && out == o) {
            if (j.hold != null && !j.hold.ok()) j.stop = true;
            else sleep(20);
        }
        if (System.currentTimeMillis() < end && out == o) o.clearOverlay();
        return true;
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
