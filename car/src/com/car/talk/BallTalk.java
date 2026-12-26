package com.car.talk;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTimestamp;
import android.media.MediaRecorder;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 实时喊话：页面、悬浮球、方向盘语音键共用这一条通道。
 *
 * 麦克风由原生直接采集（不经过网页）：悬浮球喊话时 App 在后台，网页拿不到麦克风。
 * 采集用 16 kHz（车机麦克风在 16 k 更稳），推给车外前降到 8 kHz。
 *
 * 声音有两个去处，每一片都按当时的情况决定：
 *   · 车外没在放歌：LiveTalk 分片推过去，一秒左右车外出声；
 *   · 车外正在放歌：交给 MusicEngine，按说（唱）的那一刻叠到歌里，歌不断。
 */
final class BallTalk {

    private static final String TAG = "BallTalk";

    private static final int REC_RATE = TalkHost.PAGE_RATE;
    private static final int OUT_RATE = LiveTalk.SAMPLE_RATE;

    /** 首两片 480 ms，之后 960 ms：先出声再拉长，摊薄每片的固定开销 */
    private static final int FIRST_MS = 480;
    private static final int STD_MS = LiveTalk.CHUNK_MS;

    /** 当前正在进行的会话（同一时刻只允许一条） */
    static volatile BallTalk CURRENT;

    /** 按住说，松手停 */
    static final int HOLD = 0;
    /** 点一下开麦，再点一下关；一直没人说话会自己关 */
    static final int LATCH = 1;
    /** 跟着歌唱：歌不压低，停顿也不关麦 */
    static final int SING = 2;

    /** 状态回调。talking=true 表示已经真的开始推流 */
    interface Listener {
        void onTalkState(boolean talking, String msg);
    }

    private static final byte[] END = new byte[0];

    /** 不管松手事件丢没丢，麦克风都不允许无限开着 */
    private static final long[] MAX_MS = {60000, 600000, 1800000};
    /** 点按开麦时，这么久没人说话就自己关 */
    private static final long LATCH_IDLE_MS = 25000;

    private final Context app;
    /** 按住开始的，松手很快就转成「一直开着」 */
    private volatile int kind;
    /** 从哪里开始的：page / ball / key */
    private final String src;
    private volatile Listener listener;
    private final BlockingQueue<byte[]> queue = new ArrayBlockingQueue<byte[]>(LiveTalk.MAX_QUEUE);

    private final AtomicBoolean stopping = new AtomicBoolean();
    private volatile boolean stopFlag;
    private volatile boolean started;
    private volatile long downMs;
    private volatile StreamDsp dsp;
    private volatile VoiceFx fx;
    private volatile int fxMode;
    private volatile LiveTalk live;
    private volatile LocalSpeaker local;
    private volatile String fail = "";

    /* ---------- 松手事件拿不到时的自动收尾 ----------
       其它车机重启后 USB 调试是关的，LocalAdb 连不上 → 拿不到 InputService
       的 action=3（松开），喊话只能靠硬超时。这里用「说完停顿」兜底：
       连续 silenceStopMs 毫秒没有超过阈值的电平就自己收尾。
       松手监视在线时**不启用**（那时松开事件会即时到达，静音判决只会误杀
       说话中途的停顿）。 */
    private volatile int silenceStopMs;
    private long lastLoudAt;
    private int noiseMin = Integer.MAX_VALUE;
    private volatile boolean autoStopped;

    private Thread recThread, startThread, pipeThread;

    private BallTalk(Context c, Listener l, int kind, String src) {
        this.app = c.getApplicationContext();
        this.listener = l;
        this.kind = kind;
        this.src = src;
    }

    /** 从 Receiver 等外部收尾当前会话（没有实例引用时用） */
    static void endCurrent() {
        BallTalk t = CURRENT;
        if (t != null) t.end();
    }

    /** 是否真在喊话中。松手收尾是异步的（队列推完约几百毫秒），期间 CURRENT
     *  还没清空但 stopFlag 已置位——外部判断「再按一次=结束还是新开」必须看
     *  这个，看 CURRENT != null 会把收尾中的旧会话误判成正在喊话。 */
    static boolean isLive() {
        BallTalk t = CURRENT;
        return t != null && !t.stopFlag;
    }

    int kind() { return kind; }
    String src() { return src; }
    long elapsedMs() { return System.currentTimeMillis() - downMs; }
    /** 车外真的响起来了。在这之前麦克风已经在录，第一句不会丢 */
    boolean isStarted() {
        LiveTalk l = live;
        return started && (l == null || l.firstPlayMs() >= 0);
    }

    /**
     * 检查前置条件并开一条会话；失败会把原因交给 listener，不假装成功。
     * @param silenceAutoMs 松手监视离线时，静音这么久自动收尾（0=关闭）
     */
    static synchronized BallTalk begin(Context c, Listener l, int kind, int silenceAutoMs, String src) {
        BallTalk old = CURRENT;
        /* 上一轮如果已经在收尾（松手后还要把队列推完，约几百毫秒），
           再按住必须开新的会话，否则新声音会被旧会话的 stopFlag 直接吃掉 */
        if (old != null && !old.stopFlag) {
            /* 复用正在跑的会话时，让这一次的回调接管状态（旧 listener 会被
               FloatBallService 的代次校验挡掉，不更新它就会永远显示喊话中）。 */
            old.listener = l;
            old.kind = kind;
            old.silenceStopMs = silenceAutoMs;
            return old;
        }
        if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            l.onTalkState(false, "没有麦克风权限");
            return null;
        }
        if (WavUtil.effectiveLiveLevel() <= 0) {
            l.onTalkState(false, "喊话音量是 0，先调大");
            return null;
        }
        RecShout.interrupt();
        /* 只有用户真的按住 PTT 才起松手监视：进主界面/切开关都不碰系统连接。
           优先 Binder 直连（HardKeyService 推 action=3），不依赖
           ADB；Binder 不可用时才回退老的 adb logcat 流。 */
        if (kind == HOLD) HardKeyBinderMonitor.start(c.getApplicationContext());
        BallTalk t = new BallTalk(c, l, kind, src);
        CURRENT = t;
        t.silenceStopMs = silenceAutoMs;
        t.downMs = System.currentTimeMillis();
        t.lastLoudAt = t.downMs;
        t.go();
        return t;
    }

    private static MusicEngine song() {
        MusicEngine m = MusicEngine.peek();
        return m != null && m.claims() ? m : null;
    }

    private void go() {
        SharedPreferences sp = app.getSharedPreferences("cartalk", Context.MODE_PRIVATE);
        StreamDsp.NR_ON = sp.getBoolean("nr", false);
        StreamDsp.VB_ON = sp.getBoolean("vb", false);
        dsp = new StreamDsp(OUT_RATE);
        setFx(kind == SING && WavUtil.voiceMode == WavUtil.VOICE_NORMAL ? WavUtil.VOICE_KTV : WavUtil.voiceMode);

        /* 录音不等连接：连接要 1~2 秒，等它就会丢掉开口第一句 */
        recThread = new Thread(new Runnable() {
            @Override public void run() { recordLoop(); }
        }, "ball-rec");
        recThread.start();
        pipeThread = new Thread(new Runnable() {
            @Override public void run() { pipeLoop(); }
        }, "ball-pipe");
        pipeThread.start();

        /* 喊话优先：正在放的音效、场景音先停 */
        startThread = new Thread(new Runnable() {
            @Override public void run() {
                ExtPlayer.get().stop(400);
                if (song() != null) {
                    started = true;
                    listener.onTalkState(true, "正在歌上叠人声");
                } else {
                    connect();
                }
            }
        }, "ball-start");
        startThread.start();

        /* 硬超时兜底：每秒检查一次。end() 内部另起线程做队列排空，不会死锁 */
        new Thread(new Runnable() {
            @Override public void run() {
                while (!stopFlag && elapsedMs() < MAX_MS[kind]) {
                    try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
                    if (kind == LATCH && System.currentTimeMillis() - lastLoudAt > LATCH_IDLE_MS) break;
                }
                if (!stopFlag) {
                    Log.w(TAG, "自动关麦（" + (elapsedMs() < MAX_MS[kind] ? "一直没人说话" : "到时长上限") + "）");
                    autoStopped = true;
                    end();
                }
            }
        }, "ball-timeout").start();
    }

    private void setFx(int mode) {
        fxMode = mode;
        fx = new VoiceFx(OUT_RATE, mode);
    }

    /** 接通车外（或演练时的车内喇叭）。已经接通就直接返回 */
    private synchronized boolean connect() {
        if (live != null || local != null) return true;
        if (fail.length() > 0) return false;
        try {
            if (TalkHost.isSandbox()) {
                local = new LocalSpeaker(OUT_RATE);
            } else {
                LiveTalk s = new LiveTalk();
                s.start();
                /* 连接期间用户可能已经松手：第一句还在队列里，照样推完再停 */
                live = s;
            }
            started = true;
            listener.onTalkState(true, local != null ? "演练：只在车里响" : "车外正在响");
            return true;
        } catch (Exception e) {
            Log.w(TAG, "实时通道不可用: " + e.getMessage());
            fail = e instanceof QnxClient.Full ? e.getMessage() : "连不上车外喇叭";
            LiveTalk s = live;
            live = null;
            if (s != null) s.stop();
            return false;
        }
    }

    private synchronized void disconnect() {
        LiveTalk s = live;
        live = null;
        if (s != null) s.stop();
        LocalSpeaker spk = local;
        local = null;
        if (spk != null) spk.stop();
    }

    // ---------------------------------------------------------------- 采集

    private Down8k songConv;
    private long songBase;

    private void recordLoop() {
        AudioRecord rec = null;
        try {
            int bufSize = AudioRecord.getMinBufferSize(REC_RATE,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (bufSize <= 0) bufSize = 1280;
            rec = new AudioRecord(MediaRecorder.AudioSource.MIC, REC_RATE,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize * 4);
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) {
                Log.w(TAG, "AudioRecord 初始化失败");
                fail = "麦克风正被别的软件占用";
                end();
                return;
            }
            rec.startRecording();
            /* 一次读 20ms：音波才跟得上嘴，不会一顿一顿 */
            byte[] buf = new byte[REC_RATE / 50 * 2];
            ByteArrayOutputStream acc = new ByteArrayOutputStream();
            int pieces = 0;
            long frames = 0;          // 已经读到的采样数

            while (!stopFlag) {
                int n = rec.read(buf, 0, buf.length);
                if (n < 0) { fail = "麦克风中断了"; end(); break; }
                if (n == 0) continue;
                LiveMeter.push(buf, n, REC_RATE);
                acc.write(buf, 0, n);
                frames += n / 2;

                int needMs = pieces < 2 || song() != null ? FIRST_MS : STD_MS;
                int need = REC_RATE * needMs / 1000 * 2;
                while (acc.size() >= need) {
                    byte[] all = acc.toByteArray();
                    byte[] chunk = Arrays.copyOf(all, need);
                    acc.reset();
                    if (all.length > need) acc.write(all, need, all.length - need);
                    pieces++;
                    emit(chunk, frames - all.length / 2, rec, frames);
                }
            }

            /* 尾片补静音成完整片：不补的话最后半句会被丢掉 */
            if (acc.size() > 2) {
                int needMs = pieces < 2 || song() != null ? FIRST_MS : STD_MS;
                int need = REC_RATE * needMs / 1000 * 2;
                byte[] tail = Arrays.copyOf(acc.toByteArray(), Math.max(need, acc.size()));
                emit(tail, frames - acc.size() / 2, rec, frames);
            }
        } catch (Exception e) {
            Log.w(TAG, "录音异常 " + e);
            fail = "录音出错";
            end();
        } finally {
            if (rec != null) {
                try { rec.stop(); } catch (Exception ignore) { }
                rec.release();
            }
        }
    }

    private final AudioTimestamp ts = new AudioTimestamp();

    /** 第 frame 个采样进麦克风的时刻（System.nanoTime 时基） */
    private long captureNano(AudioRecord rec, long frame, long read) {
        if (rec.getTimestamp(ts, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS && ts.nanoTime > 0) {
            return ts.nanoTime + (frame - ts.framePosition) * 1000000000L / REC_RATE;
        }
        return System.nanoTime() - (read - frame) * 1000000000L / REC_RATE;
    }

    /**
     * 降采样 → 去噪、自动增益 → 声音效果 → 音量 → 送出
     * @param first 这一片第一个采样的序号；read = 目前总共读到多少采样
     */
    private void emit(byte[] pcm16k, long first, AudioRecord rec, long read) {
        MusicEngine m = song();
        byte[] raw;
        long nano = 0;
        if (m != null) {
            /* 叠到歌上的人声要一片接一片没有缝，用能跨片衔接的转换器 */
            if (songConv == null) {
                songConv = new Down8k(REC_RATE, 1, false);
                songBase = first;
                m.voiceStart();
            }
            long at = songBase + songConv.produced() * REC_RATE / OUT_RATE;
            raw = songConv.feed(pcm16k, pcm16k.length);
            nano = captureNano(rec, at, read);
        } else {
            songConv = null;
            raw = TalkHost.resample(pcm16k, REC_RATE, OUT_RATE);
        }
        int n = ++emitted;

        /* 静音判决看「进麦克风的原始电平」（DSP 之后有门控/增益，不适合当判据） */
        int pRaw = peak(raw);
        long nowTs = System.currentTimeMillis();
        /* 底噪取历史最小值：开口即说也不会把阈值抬到听不见 */
        if (pRaw < noiseMin) noiseMin = pRaw;
        int thr = Math.max(600, Math.min(4000, noiseMin * 2));
        if (pRaw > thr) lastLoudAt = nowTs;

        /* 说话中途换了声音效果，从下一片起生效 */
        int want = kind == SING && WavUtil.voiceMode == WavUtil.VOICE_NORMAL ? WavUtil.VOICE_KTV : WavUtil.voiceMode;
        if (want != fxMode) setFx(want);
        dsp.setMusicMode(kind == SING || want == WavUtil.VOICE_KTV);
        dsp.setContinuous(m != null);
        byte[] out = WavUtil.applyOutputVolume(fx.process(dsp.process(raw)));

        /* 逐片电平：采集是「进麦克风多少」，输出是「送去车外多少」。
           回声/啸叫在这两列上会表现为持续上升，门受压则表现为门值掉到 0.1 附近。 */
        Log.w(TAG, "片" + n + " 采集=" + TalkHost.dbfs(pRaw) + " 输出=" + TalkHost.dbfs(peak(out))
                + " 门=" + String.format(java.util.Locale.US, "%.2f", dsp.gate()) + (m != null ? " 叠到歌上" : ""));

        if (m != null) m.voice(out, raw, nano, kind != SING);
        else while (!queue.offer(out)) queue.poll();      // 队列满丢最旧，保实时不越拖越久

        /* 说完了停顿够久就自己收尾。任一松手监视在线时不猜——松开事件会即时到达，
           静音判决反而会切断说话停顿。两条监视都要判断，只看 ADB 会在 Binder 在线时误启用。 */
        boolean keyUpOnline = HardKeyBinderMonitor.isReady() || VrKeyUpMonitor.isOnline();
        if (silenceStopMs > 0 && !keyUpOnline
                && nowTs - lastLoudAt > silenceStopMs
                && nowTs - downMs > 1200 && !stopFlag) {
            Log.w(TAG, "静音 " + (nowTs - lastLoudAt) + "ms（阈值 " + thr + "）→ 自动收尾"
                    + "（两条松手监视都不可用：拿不到松开事件）");
            autoStopped = true;
            end();
        }
    }

    private int emitted;

    private static int peak(byte[] pcm) {
        int p = 0;
        for (int i = 0; i + 1 < pcm.length; i += 2) {
            int v = (short) ((pcm[i] & 0xFF) | (pcm[i + 1] << 8));
            if (v < 0) v = -v;
            if (v > p) p = v;
        }
        return p;
    }

    // ---------------------------------------------------------------- 送出

    private void pipeLoop() {
        while (true) {
            byte[] c;
            try { c = queue.poll(500, java.util.concurrent.TimeUnit.MILLISECONDS); }
            catch (InterruptedException e) { return; }
            if (c == null) {
                /* 说到一半开始放歌：之后都叠到歌上，把这条通道让出来 */
                if (live != null && song() != null) disconnect();
                continue;
            }
            if (c.length == 0) return;
            try {
                if (!connect()) { end(); return; }
                LiveTalk s = live;
                LocalSpeaker spk = local;
                if (s != null) s.push(c, OUT_RATE);
                else if (spk != null) spk.write(c);
            } catch (Exception e) {
                Log.w(TAG, "推流中断: " + e.getMessage());
                fail = "车外连接断了";
                end();
                return;
            }
        }
    }

    /** 松手：不再收新片，但已入队的推完再停（保住最后半句） */
    void end() {
        /* 不能和 connect() 抢同一把锁：连接要一两秒，松手会卡住界面 */
        if (!stopping.compareAndSet(false, true)) return;
        stopFlag = true;
        new Thread(new Runnable() {
            @Override public void run() {
                joinQuiet(recThread, 3000);
                joinQuiet(startThread, 6000);
                while (!queue.offer(END)) queue.poll();
                joinQuiet(pipeThread, 20000);
                LiveTalk s = live;
                String tail = s != null ? "已播" + s.playedCount() + "片 · 首片起播" + s.firstPlayMs() + "ms"
                        : local != null ? "车内演练" : fail.length() > 0 ? fail : "叠在歌上";
                disconnect();
                Log.w(TAG, "喊话结束 " + String.format(java.util.Locale.US, "%.1f", elapsedMs() / 1000.0) + "s · "
                        + tail + (autoStopped ? " · 自动关麦" : ""));
                /* 只清自己：收尾期间用户可能已经开了新会话，不能把新的顶掉 */
                if (CURRENT == BallTalk.this) CURRENT = null;
                listener.onTalkState(false, fail);
            }
        }, "ball-finish").start();
    }

    private static void joinQuiet(Thread t, long ms) {
        if (t == null || t == Thread.currentThread()) return;
        try { t.join(ms); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
