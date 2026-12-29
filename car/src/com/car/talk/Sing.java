package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTimestamp;
import android.media.AudioTrack;
import android.os.Process;
import android.os.SystemClock;

import com.car.talk.link.Beam;
import com.car.talk.link.Log;
import com.car.talk.link.Pair;
import com.car.talk.link.Wire;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * 车里 K 歌：几部手机当话筒，人声从车内音响出来，不往车外送。
 *   每支话筒一条自己的连接，认人和加密跟主连接一样（{@link PhoneLink}）；声音走 UDP（{@link Beam}），走不通就走这条连接。
 *   伴奏不归这里管：「唱歌」页放的、别的软件放的都行，所以不抢音频焦点。
 * 每 5 毫秒合一次：{@link SingIn} 接网络，{@link SingFx} 修人声。
 */
final class Sing {
    private static final String TAG = "Sing";
    static final int MOST = 4;
    private static final int RATE = SingIn.RATE, PART = RATE / 200;
    /** 手机每秒报一次平安，这么久没动静就当它走了 */
    private static final int QUIET_MS = 6000;

    private static volatile Sing I;
    static Sing get(Context c) {
        synchronized (Sing.class) {
            if (I == null) I = new Sing(c.getApplicationContext());
            return I;
        }
    }

    /** 一支话筒 */
    private static final class Mic {
        final Wire wire;
        final String id, name;
        final int no;
        final Beam beam;
        final SingIn in = new SingIn();
        final SingFx.Voice fx = new SingFx.Voice();
        /** 走 UDP 收到第几包了，-1 = 还没收到过 */
        volatile int got = -1;
        /** 手机录音慢多少、路上多少，毫秒；从嘴到喇叭一共多少 */
        volatile int age = 20, road = 5, ms;
        volatile float top;

        Mic(Wire w, Pair.Peer p, int no) throws IOException { wire = w; id = p.id; name = p.name; this.no = no; beam = new Beam(w.fast(), no); }

        /** @param b 前两个字节是录下来到发出来过了多久，0.1 毫秒 */
        void put(int n, byte[] b, int off) {
            age += (Math.min(3000, (b[off] & 255) << 8 | b[off + 1] & 255) - age * 10) / 40;
            in.put(n, b, off + 2);
        }
        /** 告诉手机为什么，再断开。网络卡住时发不出去，所以不在这里等 */
        void bye(final String why) {
            new Thread(new Runnable() {
                @Override public void run() {
                    try { wire.send(Wire.JSON, new JSONObject().put("t", "bye").put("why", why).toString()); } catch (Exception ignore) { }
                    wire.close();
                }
            }, "sing-bye").start();
        }
    }

    private final Context app;
    private final SharedPreferences sp;
    private final AudioManager am;
    private volatile Mic[] mics = new Mic[0];
    private int last;
    private DatagramSocket air;
    private volatile Thread mixer;
    private volatile int vol, echo, song, outMs;
    /** 上次够用的缓冲，下次直接从它开始 */
    private int room = RATE / 100;

    private Sing(Context c) {
        app = c;
        sp = c.getSharedPreferences("cartalk", Context.MODE_PRIVATE);
        am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        load();
    }

    void load() {
        vol = sp.getInt("sing_vol", 7);
        echo = sp.getInt("sing_echo", 4);
        song = sp.getInt("sing_song", 7);
    }

    // ---------------------------------------------------------------- 给界面用

    int count() { return mics.length; }
    /** 伴奏放多大声 */
    float songGain() { return SingFx.song(song); }

    /** 状态签名的一部分：话筒来了走了，界面就重拉 */
    int sig() {
        int r = 0;
        for (Mic m : mics) r = r * 31 + m.no;
        return r;
    }

    JSONObject json() throws JSONException {
        JSONArray a = new JSONArray();
        for (Mic m : mics) a.put(new JSONObject().put("id", m.id).put("name", m.name).put("on", m.fx.open).put("level", LiveMeter.height((int) (m.top * 32767))).put("ms", m.ms).put("hot", m.fx.howl.hot()));
        return new JSONObject().put("mics", a).put("most", MOST).put("vol", vol).put("echo", echo).put("song", song);
    }

    /** @return 没做成的原因 */
    String op(String op, int v, String id) {
        v = Math.max(0, Math.min(10, v));
        switch (op) {
            case "vol": sp.edit().putInt("sing_vol", vol = v).apply(); return null;
            case "echo": sp.edit().putInt("sing_echo", echo = v).apply(); return null;
            case "song": sp.edit().putInt("sing_song", song = v).apply(); MusicEngine.get(app).trim(); return null;
            case "drop":
                for (Mic m : mics) if (m.id.equals(id)) m.bye("车机关闭了这支话筒");
                return null;
            default: return "没有这个功能";
        }
    }

    /** 全都关掉 */
    void stop(String why) { for (Mic m : mics) m.bye(why); }

    // ---------------------------------------------------------------- 话筒来了

    /** 占着这条连接，直到话筒关掉 */
    void serve(Wire w, Pair.Peer p) throws Exception {
        final Mic m;
        final int port;
        synchronized (this) {
            for (Mic x : mics) if (x.id.equals(p.id)) { x.wire.close(); remove(x); }       // 断线重连，旧的那条不要了
            if (mics.length >= MOST) {
                w.send(Wire.JSON, new JSONObject().put("t", "bye").put("why", "最多 " + MOST + " 支话筒，请先关掉一支").toString());
                return;
            }
            m = new Mic(w, p, last = last % 255 + 1);
            Mic[] a = Arrays.copyOf(mics, mics.length + 1);
            a[a.length - 1] = m;
            open();
            port = air.getLocalPort();
            mics = a;
        }
        try {
            w.timeout(QUIET_MS);
            w.send(Wire.JSON, new JSONObject().put("t", "mic").put("id", m.no).put("port", port).toString());
            Log.w(TAG, "话筒接入：" + m.name + "，共 " + mics.length + " 支");
            Log.did("手机", "当话筒");
            TalkHost.get(app).notice("「" + m.name + "」的话筒已打开");
            while (true) {
                Wire.Msg g = w.read();
                if (g.type == Wire.AUDIO) {
                    if (g.data.length != 4 + Beam.SIZE) continue;
                    int no = 0;
                    for (int i = 0; i < 4; i++) no = no << 8 | g.data[i] & 255;
                    if (no >= 0) m.put(no, g.data, 4);
                } else if (g.type == Wire.JSON) {
                    JSONObject o = new JSONObject(g.text());
                    if (o.has("vol")) m.fx.gain = SingFx.volume(Math.max(0, Math.min(10, o.optInt("vol"))));
                    if (!"ping".equals(o.optString("t"))) continue;
                    if (o.has("rtt")) m.road = Math.max(0, Math.min(500, o.optInt("rtt") / 2));
                    w.send(Wire.JSON, new JSONObject().put("t", "pong").put("at", o.optLong("at")).put("got", m.got).put("on", m.fx.open).put("ms", m.ms).put("hot", m.fx.howl.hot()).toString());
                }
            }
        } finally {
            synchronized (this) { remove(m); }
            Log.w(TAG, "话筒走了：" + m.name + "，晚 " + m.ms + " 毫秒，丢 " + m.in.lost + " 晚 " + m.in.late + " 断 " + m.in.cuts + "，啸叫 " + m.fx.howl.count + " 次" + (m.got < 0 ? "，没走成 UDP" : ""));
        }
    }

    private void remove(Mic m) {
        List<Mic> a = new ArrayList<Mic>(Arrays.asList(mics));
        if (!a.remove(m)) return;
        mics = a.toArray(new Mic[0]);
        if (!a.isEmpty()) return;
        mixer = null;
        air.close();
        air = null;
    }

    /** 第一支话筒来了：开始收、开始合 */
    private void open() throws IOException {
        if (air != null) return;
        DatagramSocket s = new DatagramSocket(null);
        try { s.bind(new InetSocketAddress(Beam.UDP)); }
        catch (IOException e) { s.close(); s = new DatagramSocket(); }
        try { s.setReceiveBufferSize(1 << 18); } catch (IOException ignore) { }
        final DatagramSocket ds = air = s;
        new Thread(new Runnable() { @Override public void run() { listen(ds); } }, "sing-in").start();
        Thread t = new Thread(new Runnable() { @Override public void run() { mix(); } }, "sing-out");
        mixer = t;
        t.start();
    }

    private void listen(DatagramSocket s) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        byte[] b = new byte[2048], pcm = new byte[Beam.SIZE];
        DatagramPacket p = new DatagramPacket(b, b.length);
        while (!s.isClosed()) {
            try {
                p.setLength(b.length);
                s.receive(p);
            } catch (IOException e) {
                if (s.isClosed()) return;
                SystemClock.sleep(20);
                continue;
            }
            if (p.getLength() != Beam.SIZE + Beam.MORE) continue;
            for (Mic m : mics) {
                int no = m.no == (b[0] & 255) ? m.beam.open(b, p.getLength(), pcm) : -1;
                if (no < 0) continue;
                m.got = Math.max(m.got, no);
                m.put(no, pcm, 0);
            }
        }
    }

    // ---------------------------------------------------------------- 合在一起，从车内音响出来

    private AudioTrack speaker() {
        int min = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                .setBufferSizeInBytes(Math.max(min, RATE * 4 / 5)).setTransferMode(AudioTrack.MODE_STREAM)
                .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY).build();
        t.setBufferSizeInFrames(room);
        t.play();
        return t;
    }

    private void mix() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        AudioTrack t = null;
        SingFx.Mix fx = new SingFx.Mix();
        AudioTimestamp ts = new AudioTimestamp();
        float[] one = new float[PART], sum = new float[PART];
        short[] out = new short[PART * 2];
        long wrote = 0;
        int under = 0, bad = 0;
        boolean call = false;
        try {
            t = speaker();
            for (int turn = 1; mixer == Thread.currentThread(); turn++) {
                Arrays.fill(sum, 0);
                for (Mic m : mics) {
                    m.in.take(one, PART);
                    m.fx.run(one, PART);
                    m.top = Math.max(m.fx.top, m.top * 0.97f);
                    if (!call) for (int i = 0; i < PART; i++) sum[i] += one[i];
                }
                fx.run(sum, PART, SingFx.volume(vol), SingFx.echo(echo), out);
                if (t.write(out, 0, out.length) < 0) {              // 换了输出设备之类的，重开一个
                    if (++bad > 5) throw new IOException("写不进去");
                    t.release();
                    t = null;
                    SystemClock.sleep(200);
                    t = speaker();
                    wrote = under = 0;
                    continue;
                }
                wrote += PART;
                if (turn % 50 != 0) continue;
                /* 每四分之一秒：断过就多备一点；算一算晚多少；正在打电话就不出声 */
                if (t.getUnderrunCount() > under && wrote > RATE / 2) t.setBufferSizeInFrames(room = Math.min(t.getBufferCapacityInFrames(), room + RATE / 200));
                under = t.getUnderrunCount();
                if (t.getTimestamp(ts)) outMs = (int) Math.max(0, Math.min(2000, (wrote - ts.framePosition - (System.nanoTime() - ts.nanoTime) * 48e-6) / 48));
                for (Mic m : mics) m.ms += (m.age + m.road + m.in.depth() + outMs - m.ms) / (m.ms == 0 ? 1 : 4);
                call = am.getMode() != AudioManager.MODE_NORMAL;
            }
        } catch (Exception e) {
            Log.w(TAG, "车内音响打不开: " + e);
            if (mixer == Thread.currentThread()) { stop("车内音响打不开"); TalkHost.get(app).notice("车内音响打不开，话筒已关闭"); }
        } finally {
            if (t != null) t.release();
            Log.w(TAG, "不合音了：放了 " + wrote / RATE + " 秒，音响晚 " + outMs + " 毫秒，缓冲 " + room + "，断过 " + under + " 次");
        }
    }
}
