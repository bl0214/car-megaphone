package com.car.talk.phone;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTimestamp;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Process;
import android.os.SystemClock;

import com.car.talk.link.Beam;
import com.car.talk.link.Log;
import com.car.talk.link.Wire;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * 手机当 K 歌话筒，和喊话（{@link Talker}）是两回事。声音从哪里出来有两种：
 *   in    总从车内音响出来；
 *   song  跟着车机的歌：歌在车内放就从车内出来，在车外放就从车外出来。
 * 自己开一条连接，别的手机占着车机时也能用（见 {@link CarLink#GUEST}）。
 * 越快越好：10 毫秒一包，走 UDP（{@link Beam}）；车机说没收到，就改走这条连接。人声怎么修都在车机那头。
 */
final class Singer {
    private static final String TAG = "Singer";
    private static final int RATE = Beam.RATE, FRAME = Beam.FRAME;
    /** 这么久没人唱就关 */
    private static final int QUIET_MS = 10 * 60000;

    interface Ear { void changed(); void toast(String text); void warn(String text); }

    private final Context app;
    private final CarLink link;
    private final Ear ear;
    private final SharedPreferences sp;
    private volatile Thread work;
    private volatile Wire wire;
    private volatile boolean ready, hot;
    private volatile String to = "song";
    /** 车机说：这支话筒正从车外出来。车机 1.10.2 以前总在车里 */
    private volatile boolean far;
    private volatile int ms;
    private long since;
    /** 车机说收到了 UDP：这条连接上不用再送声音 */
    private volatile boolean fast;
    private volatile long heard;

    Singer(Context c, CarLink link, Ear ear) {
        app = c;
        this.link = link;
        this.ear = ear;
        sp = c.getSharedPreferences("phone", Context.MODE_PRIVATE);
    }

    boolean on() { return work != null; }
    long since() { return since; }

    JSONObject json() throws JSONException {
        return new JSONObject().put("on", on()).put("ready", ready).put("ms", ms).put("hot", hot).put("to", to).put("far", far).put("vol", sp.getInt("sing_vol", 7));
    }

    synchronized void vol(int v) {
        sp.edit().putInt("sing_vol", Math.max(0, Math.min(10, v))).apply();
        told();
    }
    /** 音量、去处改了，告诉车机 */
    private void told() {
        final Wire w = wire;
        if (w != null) new Thread(new Runnable() { @Override public void run() { try { tell(w); } catch (Exception ignore) { } } }, "sing-vol").start();
    }
    private void tell(Wire w) throws Exception { w.send(Wire.JSON, new JSONObject().put("to", to).put("vol", sp.getInt("sing_vol", 7)).toString()); }

    /** @param where in 或 song */
    synchronized void open(String where) {
        if (!where.equals(to)) { to = where; told(); }
        on(true);
    }

    synchronized void on(boolean yes) {
        if (yes == on()) return;
        if (yes) {
            since = heard = System.currentTimeMillis();
            work = new Thread(new Runnable() { @Override public void run() { loop(); } }, "sing");
            work.start();
        } else {
            work = null;
            Wire w = wire;
            if (w != null) w.close();
        }
        ready = hot = far = false;
        ms = 0;
        MicService.sing(app, yes, false);
        Log.did("手机", yes ? "打开 K 歌话筒，" + ("in".equals(to) ? "从车内出来" : "跟着歌走") : "关闭 K 歌话筒");
        ear.changed();
    }

    private boolean mine() { return work == Thread.currentThread(); }

    /** 车机不要这支话筒了，或者麦克风坏了：不用再连 */
    private static final class Over extends Exception { Over(String why) { super(why); } }

    private void loop() {
        long bad = 0;
        String last = "";
        while (mine()) {
            String why;
            try { once(); return; }
            catch (Over e) { why = e.getMessage(); }
            catch (Exception e) {
                if (!last.equals(last = "话筒断了: " + e)) Log.w(TAG, last);
                long now = SystemClock.elapsedRealtime();
                if (ready) bad = 0;
                if (bad == 0) bad = now;
                ready = false;
                ear.changed();
                /* 车机端更新、信号断一下，半分钟里会自己接上 */
                if (now - bad < 30000) { SystemClock.sleep(700); continue; }
                why = "没连上车机，话筒已关闭";
            }
            if (!mine()) return;
            on(false);
            if (why.length() > 0) ear.toast(why);
            return;
        }
    }

    /** 连一次，唱到断开为止 */
    private void once() throws Exception {
        final Wire w = link.second("mic");
        DatagramSocket air = null;
        AudioRecord r = null;
        final boolean[] end = new boolean[1];
        final String[] bye = new String[1];
        final ArrayBlockingQueue<byte[]> slow = new ArrayBlockingQueue<byte[]>(12);
        try {
            if (!mine()) return;
            wire = w;
            w.timeout(6000);
            JSONObject hi = new JSONObject(w.read().text());
            if ("bye".equals(hi.optString("t"))) throw new Over(hi.optString("why"));
            if (!"mic".equals(hi.optString("t"))) throw new Over("车机端版本太旧，请先更新");
            String host = link.car.host;
            int id = hi.optInt("id");
            Beam beam = new Beam(w.fast(), id);
            DatagramPacket pack = new DatagramPacket(new byte[Beam.SIZE + Beam.MORE], Beam.SIZE + Beam.MORE, InetAddress.getByName(host), hi.optInt("port"));
            air = Finder.fast(app, host);
            fast = false;
            tell(w);
            r = open();
            r.startRecording();
            new Thread(new Runnable() { @Override public void run() { listen(w, end, bye); } }, "sing-ear").start();
            new Thread(new Runnable() { @Override public void run() { send(w, end, slow); } }, "sing-tcp").start();
            ready = true;
            Log.i(TAG, "话筒接上了，" + id + " 号，录音来源 " + r.getAudioSource());
            ear.changed();
            stream(r, air, beam, pack, slow, end);
            if (bye[0] != null) throw new Over(bye[0]);
            if (mine()) throw new IOException("连接断开");
        } finally {
            end[0] = true;
            wire = null;
            w.close();
            if (air != null) air.close();
            if (r != null) { try { r.stop(); } catch (Exception ignore) { } r.release(); }
        }
    }

    /** 「现场演唱」这一路录得最快，也不修声音；没有的手机用「语音识别」那一路 */
    private AudioRecord open() throws Over {
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        for (int from : Build.VERSION.SDK_INT >= 29 ? new int[]{MediaRecorder.AudioSource.VOICE_PERFORMANCE, MediaRecorder.AudioSource.VOICE_RECOGNITION} : new int[]{MediaRecorder.AudioSource.VOICE_RECOGNITION}) {
            try {
                AudioRecord r = new AudioRecord.Builder().setAudioSource(from)
                        .setAudioFormat(new AudioFormat.Builder().setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                        .setBufferSizeInBytes(Math.max(min, RATE * 2 / 5)).build();
                if (r.getState() == AudioRecord.STATE_INITIALIZED) return r;
                r.release();
            } catch (Exception e) { Log.w(TAG, "这一路录不了 " + from + ": " + e); }
        }
        throw new Over("麦克风打不开");
    }

    private void stream(AudioRecord r, DatagramSocket air, Beam beam, DatagramPacket pack, ArrayBlockingQueue<byte[]> slow, boolean[] end) throws Exception {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        AudioTimestamp ts = new AudioTimestamp();
        byte[] b = new byte[Beam.SIZE], meter = new byte[FRAME * 4];
        long done = 0;
        int age = 200, zeros = 0;
        for (int no = 0; mine() && !end[0]; no++) {
            for (int n = 2; n < b.length; ) {
                int k = r.read(b, n, b.length - n);
                if (k <= 0) throw new Over("麦克风被其他软件占用");
                n += k;
            }
            /* 这一包的第一个采样进麦克风，到现在过了多久 */
            if (no % 20 == 0 && r.getTimestamp(ts, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS) {
                age = (int) Math.max(100, Math.min(3000, (System.nanoTime() - ts.nanoTime - (done - ts.framePosition) * 1e9 / RATE) / 1e5));
            }
            done += FRAME;
            b[0] = (byte) (age >> 8);
            b[1] = (byte) age;
            beam.seal(no, b, b.length, pack.getData());
            try { air.send(pack); } catch (IOException ignore) { }        // 网络一时不通，丢了就丢了
            if (!fast) {
                byte[] c = new byte[4 + b.length];
                for (int i = 0; i < 4; i++) c[i] = (byte) (no >> 24 - i * 8);
                System.arraycopy(b, 0, c, 4, b.length);
                while (!slow.offer(c)) slow.poll();         // 攒着没送出去的不要了，晚到没有用
            }
            System.arraycopy(b, 2, meter, no % 2 * FRAME * 2, FRAME * 2);
            if (no % 2 == 1) Meter.push(meter, meter.length);
            boolean dead = true;
            for (int i = 2; dead && i < b.length; i += 16) dead = b[i] == 0;
            zeros = dead ? zeros + 1 : 0;
            if (zeros == 300) ear.toast("麦克风没有声音，可能被电话或其他软件占用");
            if (System.currentTimeMillis() - heard > QUIET_MS) throw new Over("10 分钟没人唱，话筒已关闭");
        }
    }

    /** 车机每秒回一次：晚多少、有没有啸叫、UDP 收到第几包 */
    private void listen(Wire w, boolean[] end, String[] bye) {
        int got = -1, still = 0;
        try {
            while (!end[0]) {
                JSONObject o = new JSONObject(w.read().text());
                if ("bye".equals(o.optString("t"))) { bye[0] = o.optString("why"); break; }
                if (!"pong".equals(o.optString("t"))) continue;
                rtt = (int) (SystemClock.elapsedRealtime() - o.optLong("at"));
                int now = o.optInt("got", -1);
                still = now > got ? 0 : still + 1;
                got = now;
                if (fast != (now >= 0 && still < 2)) { fast = !fast; Log.i(TAG, fast ? "声音走 UDP" : "UDP 走不通，声音走 TCP"); }
                if (o.optBoolean("on")) heard = System.currentTimeMillis();
                boolean h = o.optBoolean("hot"), f = o.optBoolean("far");
                if (h && !hot) ear.warn("有啸叫，请让手机离喇叭远一点");
                if (f != far) out(f, end);
                if (h != hot || Math.abs(o.optInt("ms") - ms) > 9) { hot = h; ms = o.optInt("ms"); ear.changed(); }
            }
        } catch (Exception ignore) { }
        end[0] = true;
    }
    private volatile int rtt = 10;

    /** 车机上换了一边：从车外出来的时候要让人知道 */
    private void out(boolean f, boolean[] end) {
        synchronized (this) {
            if (!on() || end[0]) return;
            far = f;
            MicService.sing(app, true, f);
        }
        Log.i(TAG, f ? "从车外出来了" : "从车里出来了");
        if (f) ear.warn("人声从车外喇叭播放，音量不要超过 8");
        ear.changed();
    }

    private void send(Wire w, boolean[] end, ArrayBlockingQueue<byte[]> slow) {
        long ping = 0;
        try {
            while (!end[0]) {
                byte[] c = slow.poll(100, TimeUnit.MILLISECONDS);
                if (c != null) w.send(Wire.AUDIO, c, c.length);
                long now = SystemClock.elapsedRealtime();
                if (now - ping < 1000) continue;
                ping = now;
                w.send(Wire.JSON, new JSONObject().put("t", "ping").put("at", now).put("rtt", rtt).toString());
            }
        } catch (Exception ignore) { end[0] = true; }
    }
}
