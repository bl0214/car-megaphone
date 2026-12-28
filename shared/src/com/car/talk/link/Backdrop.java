package com.car.talk.link;

import android.content.ContentResolver;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.SurfaceTexture;
import android.media.ExifInterface;
import android.media.MediaCodec;
import android.media.MediaCodecList;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.webkit.WebResourceResponse;
import android.widget.FrameLayout;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.concurrent.locks.ReentrantLock;

/**
 * 软件的背景：用户自己的图片或短视频，铺在界面下面，界面（网页）这时是透明的。车机端和手机端共用。
 * 没换过的，铺自带的那张：雾里的山，白天夜里各一张，是 tools/make-back.py 画的。说了不用背景，就什么都不铺。
 *
 * 视频用系统的播放器放，不用网页的 video：车机的网页控件是 2018 年的，手机拍的视频（H.265）它多半放不了。
 * 挑好的文件先收拾一遍：图片转正、缩到够用；视频只留画面，声音不要，免得占着车机的音频，最多取前 60 秒。
 * 取好景、点了「用这个」才换上，在那之前原来的背景不受影响。
 */
public final class Backdrop {
    private static final String TAG = "Backdrop";
    /** 图片最长的一边留这么多像素：车机屏幕宽 2880，放大一点取景也还清楚 */
    private static final int MOST = 3200, STILL = 1200, SOFT = 200;
    private static final long LONGEST_US = 60000000L, FATTEST = 300L << 20;

    public interface Ear {
        /** 换了背景、调了位置 */
        void changed();
        /** 正在喊话、录音：视频先停住，把力气留给声音 */
        boolean busy();
    }

    private final Context app;
    private final String key;
    /** 铺满整个窗口，状态栏、导航栏底下也有 */
    private final boolean whole;
    private final File now, fresh, plain;
    /** 没换过的时候，有没有自带的可铺。替车机收拾背景的那一份没有 */
    private final boolean stock;
    private final Ear ear;
    private final Handler main = new Handler(Looper.getMainLooper());
    /** 正在收拾一个文件。收拾视频要好几秒，这期间界面照样要能问「现在是什么背景」，所以和 this 分开锁 */
    private final ReentrantLock taking = new ReentrantLock();
    /** 只整个换掉，不在原来的上面改 */
    private volatile JSONObject meta;
    /** 用户说了不用背景（plain 这个文件记着） */
    private volatile boolean bare;
    private int seq;
    private volatile Under under;
    private volatile boolean dark = true;

    /**
     * @param key   放在哪个目录，也是界面取小图的地址
     * @param stock 没换过就铺自带的
     */
    public Backdrop(Context c, String key, boolean whole, boolean stock, Ear ear) {
        app = c.getApplicationContext();
        this.key = key;
        this.whole = whole;
        this.stock = stock;
        this.ear = ear;
        File d = new File(app.getFilesDir(), key);
        now = new File(d, "now");
        fresh = new File(d, "new");
        plain = new File(d, "plain");
        wipe(fresh);
        meta = read(now);
        bare = plain.exists();
    }

    public boolean on() { return meta != null || stock && !bare; }

    /** 铺着的是哪一个：用户自己的，没有就是自带的。不用背景就是空 */
    private JSONObject cur() {
        JSONObject m = meta;
        return m != null ? m : on() ? own(dark) : null;
    }

    /** 自带的那张，和用户自己的写成一个样子。时间写成 1 和 2，两张分得开就行 */
    private static JSONObject own(boolean dark) {
        String f = "ui/back-" + (dark ? "dark" : "light") + ".webp";
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = Own.open(f)) {
            BitmapFactory.decodeStream(in, null, o);
            return new JSONObject().put("own", true).put("kind", "pic").put("file", f).put("name", "自带的").put("at", dark ? 1 : 2).put("w", o.outWidth).put("h", o.outHeight)
                    .put("auto", dark ? "#101214" : "#E9EBEE").put("cx", 0.5).put("cy", 0.5).put("z", 1).put("fill", "soft").put("color", "").put("show", 10);
        } catch (IOException | JSONException e) { Log.w(TAG, "自带的背景读不出来: " + e); return null; }
    }

    // ---------------------------------------------------------------- 给界面

    /** 现在铺着的。没有背景就只有 on = false、画面多大、有没有自带的可用 */
    public synchronized JSONObject json() throws JSONException {
        JSONObject m = cur(), o = m == null ? new JSONObject() : show(m, "now");
        return o.put("on", m != null).put("stock", stock).put("frame", frame());
    }

    /** 每次状态都带着的那一点：有没有、换过没有、画面多大 */
    public synchronized JSONObject brief() throws JSONException { return new JSONObject().put("on", on()).put("seq", seq).put("frame", frame()); }

    private org.json.JSONArray frame() throws JSONException {
        android.util.DisplayMetrics m = app.getResources().getDisplayMetrics();
        View v = under == null ? null : whole ? under.getRootView() : under;
        boolean laid = v != null && v.getWidth() > 0;
        return new org.json.JSONArray().put(laid ? v.getWidth() : m.widthPixels).put(laid ? v.getHeight() : m.heightPixels);
    }

    private JSONObject show(JSONObject m, String which) throws JSONException {
        if (m.optBoolean("own")) { String u = Own.BASE + m.getString("file"); return m.put("still", u).put("soft", u); }
        String at = Own.BASE + key + "/" + which + "/";
        return new JSONObject(m.toString()).put("still", at + "still.jpg?" + m.optLong("at")).put("soft", at + "soft.jpg?" + m.optLong("at"));
    }

    /** 界面要的小图。不归这里管的地址返回空 */
    public WebResourceResponse serve(String url) {
        String at = Own.BASE + key + "/";
        if (!url.startsWith(at)) return null;
        String f = url.substring(at.length()).replaceFirst("[?#].*$", "");
        File from = f.startsWith("new/") ? fresh : now;
        String n = f.substring(f.indexOf('/') + 1);
        InputStream in = new ByteArrayInputStream(new byte[0]);
        boolean ok = false;
        if (n.equals("still.jpg") || n.equals("soft.jpg")) try { in = new FileInputStream(new File(from, n)); ok = true; } catch (IOException e) { Log.w(TAG, "没有这张小图: " + f); }
        return new WebResourceResponse("image/jpeg", null, ok ? 200 : 404, ok ? "OK" : "Not Found", Collections.singletonMap("Cache-Control", "no-store"), in);
    }

    // ---------------------------------------------------------------- 收进来、用上

    /**
     * 收拾好一个文件，等着取景。要解码，别在界面线程调。
     * @return 取景要用的：多大、小图在哪
     */
    public JSONObject take(Uri u, String name) throws IOException, JSONException {
        taking.lock();
        try { return sort(u, name); } finally { taking.unlock(); }
    }

    private JSONObject sort(Uri u, String name) throws IOException, JSONException {
        wipe(fresh);
        if (!fresh.mkdirs()) throw new IOException("存储空间不够了");
        JSONObject was = meta;
        ContentResolver cr = app.getContentResolver();
        String type = cr.getType(u);
        if (type == null) type = "";
        boolean vid = type.startsWith("video/") || !type.startsWith("image/") && video(name);
        JSONObject m = new JSONObject();
        try {
            Bitmap still = vid ? film(u, m) : photo(u, m);
            keep(fit(still, STILL), new File(fresh, "still.jpg"));
            keep(soft(still), new File(fresh, "soft.jpg"));
            m.put("name", name).put("at", System.currentTimeMillis()).put("auto", edge(still)).put("cx", 0.5).put("cy", 0.5).put("z", 1).put("fill", "soft").put("color", "")
                    .put("show", was == null ? 6 : was.optInt("show", 6));
            write(fresh, m);
            return show(m, "new").put("frame", frame());
        } catch (IOException | RuntimeException | OutOfMemoryError e) {
            Log.w(TAG, "收不下「" + name + "」: " + e);
            wipe(fresh);
            String why = e instanceof IOException ? e.getMessage() : null;          // 系统自己报的是英文，只留在日志里
            throw new IOException(why != null && why.matches("(?s).*[\\u4e00-\\u9fa5].*") ? why : vid ? "这个视频放不了，换一个 MP4 试试" : "这张图打不开，换一张 JPG 或 PNG");
        }
    }

    public static boolean video(String name) { return name.toLowerCase().matches(".+\\.(mp4|m4v|mov|3gp|webm|mkv)"); }
    public static boolean photo(String name) { return name.toLowerCase().matches(".+\\.(jpe?g|png|webp|bmp|gif|heic|heif)"); }

    /**
     * 用上，或者调一调。
     * @param g fresh = 换成刚收进来的那个，没写就是调现在这个；
     *          cx、cy、z、fill（soft 模糊 / color 纯色 / stretch 拉伸）、color、show，没写的不变
     */
    public void set(JSONObject g) throws IOException, JSONException {
        boolean swap = g.optBoolean("fresh");
        if (swap) taking.lock();
        try { put(g, swap); } finally { if (swap) taking.unlock(); }
        tell();
    }

    private void put(JSONObject g, boolean swap) throws IOException, JSONException {
        synchronized (this) {
            JSONObject m = swap ? read(fresh) : meta == null ? null : new JSONObject(meta.toString());
            if (m == null) throw new IOException(swap ? "重新选一次" : "还没选图片");
            if (swap) {
                wipe(now);
                if (!fresh.renameTo(now)) throw new IOException("没存上，再试一次");
                bare(false);
            }
            for (String k : new String[]{"cx", "cy"}) if (g.has(k)) m.put(k, Math.max(-50, Math.min(50, g.optDouble(k, 0.5))));       // 图缩得很小、放在边上时，会超出 0~1
            if (g.has("z")) m.put("z", Math.max(0.02, Math.min(8, g.optDouble("z", 1))));
            if (g.has("show")) m.put("show", Math.max(1, Math.min(10, g.optInt("show", 6))));
            if (g.has("fill")) m.put("fill", g.optString("fill").matches("color|stretch") ? g.optString("fill") : "soft");
            if (g.has("color")) m.put("color", g.optString("color").matches("#[0-9a-fA-F]{6}") ? g.optString("color") : "");
            write(now, m);
            meta = m;
            seq++;
        }
    }

    /** 用户自己的不用了。own = 换回自带的，不然就什么都不铺 */
    public void clear(boolean own) {
        synchronized (this) { wipe(now); meta = null; bare(!own); seq++; }
        tell();
    }

    private void bare(boolean yes) {
        bare = yes;
        if (!yes) plain.delete();
        else try { plain.getParentFile().mkdirs(); new FileOutputStream(plain).close(); } catch (IOException e) { Log.w(TAG, "没记住不用背景: " + e); }
    }

    /** 替车机挑的背景，收拾好、取好景了：要传过去的文件 */
    public File ready() {
        JSONObject m = read(fresh);
        return m == null ? null : new File(fresh, m.optString("file"));
    }

    private void tell() {
        final Under u = under;
        if (u != null) main.post(new Runnable() { @Override public void run() { u.load(); } });
        if (ear != null) ear.changed();
    }

    // ---------------------------------------------------------------- 图片

    private Bitmap photo(Uri u, JSONObject m) throws IOException, JSONException {
        ContentResolver cr = app.getContentResolver();
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = cr.openInputStream(u)) { BitmapFactory.decodeStream(in, null, o); }
        if (o.outWidth < 32 || o.outHeight < 32) throw new IOException("这张图打不开，换一张 JPG 或 PNG");
        int turn;
        try (InputStream in = cr.openInputStream(u)) { turn = turn(in); }
        o.inJustDecodeBounds = false;
        for (o.inSampleSize = 1; Math.max(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= MOST; ) o.inSampleSize *= 2;
        Bitmap b;
        try (InputStream in = cr.openInputStream(u)) { b = BitmapFactory.decodeStream(in, null, o); }
        if (b == null) throw new IOException("这张图打不开，换一张 JPG 或 PNG");
        b = upright(fit(b, MOST), turn);
        String file = b.hasAlpha() ? "pic.png" : "pic.jpg";
        try (OutputStream out = new FileOutputStream(new File(fresh, file))) { b.compress(b.hasAlpha() ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 92, out); }
        m.put("kind", "pic").put("file", file).put("w", b.getWidth()).put("h", b.getHeight());
        return b;
    }

    /** 拍的时候手机是横是竖，照片里记着：要转多少度才是正的 */
    private static int turn(InputStream in) {
        try {
            int r = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 0);
            return r == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : r == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : r == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        } catch (Exception e) { return 0; }           // 不是每种图都有拍摄信息
    }

    private static Bitmap upright(Bitmap b, int turn) {
        if (turn == 0) return b;
        Matrix t = new Matrix();
        t.setRotate(turn);
        return Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), t, true);
    }

    private static Bitmap fit(Bitmap b, int most) {
        float k = most / (float) Math.max(b.getWidth(), b.getHeight());
        return k >= 1 ? b : Bitmap.createScaledBitmap(b, Math.max(1, Math.round(b.getWidth() * k)), Math.max(1, Math.round(b.getHeight() * k)), true);
    }

    private static void keep(Bitmap b, File f) throws IOException {
        Bitmap flat = b;
        if (b.hasAlpha()) {                 // JPG 没有透明，透明的地方垫成黑的
            flat = Bitmap.createBitmap(b.getWidth(), b.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(flat);
            c.drawColor(Color.BLACK);
            c.drawBitmap(b, 0, 0, null);
        }
        try (OutputStream out = new FileOutputStream(f)) { flat.compress(Bitmap.CompressFormat.JPEG, 88, out); }
    }

    /** 模糊的一小张，放大了垫在四边 */
    private static Bitmap soft(Bitmap from) {
        Bitmap b = fit(from, SOFT).copy(Bitmap.Config.ARGB_8888, true);
        int w = b.getWidth(), h = b.getHeight(), r = Math.max(2, Math.max(w, h) / 22);
        int[] p = new int[w * h], q = new int[w * h];
        b.getPixels(p, 0, w, 0, 0, w, h);
        for (int i = 0; i < 3; i++) { blur(p, q, w, h, r); blur(q, p, h, w, r); }
        b.setPixels(p, 0, w, 0, 0, w, h);
        return b;
    }

    /** 横着抹一遍，顺手把行和列对调；做两次就是横竖都抹了 */
    private static void blur(int[] a, int[] to, int w, int h, int r) {
        for (int y = 0; y < h; y++) {
            int sr = 0, sg = 0, sb = 0;
            for (int x = -r; x <= r; x++) { int c = a[y * w + Math.max(0, Math.min(w - 1, x))]; sr += c >> 16 & 255; sg += c >> 8 & 255; sb += c & 255; }
            for (int x = 0; x < w; x++) {
                int n = 2 * r + 1;
                to[x * h + y] = 0xFF000000 | sr / n << 16 | sg / n << 8 | sb / n;
                int in = a[y * w + Math.min(w - 1, x + r + 1)], out = a[y * w + Math.max(0, x - r)];
                sr += (in >> 16 & 255) - (out >> 16 & 255);
                sg += (in >> 8 & 255) - (out >> 8 & 255);
                sb += (in & 255) - (out & 255);
            }
        }
    }

    /** 图四边的平均颜色：纯色填边时默认用它，接得最自然 */
    private static String edge(Bitmap from) {
        Bitmap b = fit(from, 64);
        int w = b.getWidth(), h = b.getHeight(), n = 0;
        long r = 0, g = 0, l = 0;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            if (x > 1 && y > 1 && x < w - 2 && y < h - 2) continue;
            int c = b.getPixel(x, y);
            r += Color.red(c); g += Color.green(c); l += Color.blue(c); n++;
        }
        return String.format("#%02X%02X%02X", r / n, g / n, l / n);
    }

    /** 挑背景时的缩略图：JPG，最长 360 像素 */
    public static byte[] thumb(String path) throws IOException {
        Bitmap b;
        if (video(path)) {
            MediaMetadataRetriever r = new MediaMetadataRetriever();
            try { r.setDataSource(path); b = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC); }
            catch (RuntimeException e) { b = null; }
            finally { try { r.release(); } catch (Exception ignore) { } }
        } else {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(path, o);
            o.inJustDecodeBounds = false;
            for (o.inSampleSize = 1; Math.max(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= 360; ) o.inSampleSize *= 2;
            b = BitmapFactory.decodeFile(path, o);
            if (b != null) try (InputStream in = new FileInputStream(path)) { b = upright(fit(b, 360), turn(in)); }
        }
        if (b == null) throw new IOException("打不开 " + path);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        fit(b, 360).compress(Bitmap.CompressFormat.JPEG, 80, out);
        return out.toByteArray();
    }

    // ---------------------------------------------------------------- 视频

    private Bitmap film(Uri u, JSONObject m) throws IOException, JSONException {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        Bitmap b;
        try {
            r.setDataSource(app, u);
            b = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
        } catch (RuntimeException e) { Log.w(TAG, "视频打不开: " + e); b = null; }
        finally { try { r.release(); } catch (Exception ignore) { } }
        File f = new File(fresh, "vid.mp4");
        strip(u, f);
        if (b == null) throw new IOException("这个视频放不了，换一个 MP4 试试");
        if (f.length() > FATTEST) throw new IOException("这个视频太大了，先剪短一点");
        m.put("kind", "vid").put("file", f.getName()).put("w", b.getWidth()).put("h", b.getHeight());
        return b;
    }

    /** 只留画面，不重新压缩。有的格式装不进 MP4，就整个抄过来，放的时候静音 */
    private void strip(Uri u, File to) throws IOException {
        MediaExtractor x = new MediaExtractor();
        MediaMuxer out = null;
        try {
            x.setDataSource(app, u, null);
            MediaFormat f = null;
            for (int i = 0; i < x.getTrackCount() && f == null; i++) {
                MediaFormat t = x.getTrackFormat(i);
                if (!t.getString(MediaFormat.KEY_MIME).startsWith("video/")) continue;
                x.selectTrack(i);
                f = t;
            }
            if (f == null) throw new IOException("这个文件里没有画面");
            Log.i(TAG, "视频 " + f);
            String no = playable(f);
            if (no.length() > 0) throw new IOException(no);
            out = new MediaMuxer(to.getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            if (f.containsKey(MediaFormat.KEY_ROTATION)) out.setOrientationHint(f.getInteger(MediaFormat.KEY_ROTATION));
            int track = out.addTrack(f);
            out.start();
            ByteBuffer b = ByteBuffer.allocateDirect(Math.max(4 << 20, f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE) ? f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) : 0));
            MediaCodec.BufferInfo k = new MediaCodec.BufferInfo();
            long from = -1, bytes = 0;
            for (int n; (n = x.readSampleData(b, 0)) >= 0; x.advance()) {
                long t = x.getSampleTime();
                if (from < 0) from = t;
                if (t - from > LONGEST_US) break;
                if ((bytes += n) > FATTEST) throw new IOException("这个视频太大了，先剪短一点");
                k.set(0, n, Math.max(0, t - from), (x.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0 ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
                out.writeSampleData(track, b, k);
            }
            out.stop();
        } catch (IllegalStateException | IllegalArgumentException e) {
            Log.w(TAG, "只留画面没成，整个抄过来: " + e);
            to.delete();
            try (InputStream in = app.getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(to)) {
                byte[] b = new byte[65536];
                long all = 0;
                for (int n; (n = in.read(b)) > 0; o.write(b, 0, n)) if ((all += n) > FATTEST) throw new IOException("这个视频太大了，先剪短一点");
            }
        } finally {
            if (out != null) try { out.release(); } catch (RuntimeException ignore) { }
            x.release();
        }
    }

    /** 这台机器的解码器放不放得了这么大的 */
    private static String playable(MediaFormat f) {
        try {
            int w = f.getInteger(MediaFormat.KEY_WIDTH), h = f.getInteger(MediaFormat.KEY_HEIGHT);
            MediaFormat ask = MediaFormat.createVideoFormat(f.getString(MediaFormat.KEY_MIME), w, h);
            if (new MediaCodecList(MediaCodecList.REGULAR_CODECS).findDecoderForFormat(ask) != null) return "";
            return Math.max(w, h) > 1920 ? "这个视频太清晰了，这里放不动。先在手机上转成 1080p" : "这种视频这里放不了，换一个 MP4（H.264）试试";
        } catch (RuntimeException e) { return ""; }           // 问不出来就当能放
    }

    // ---------------------------------------------------------------- 存着的

    private static JSONObject read(File d) {
        try (FileInputStream in = new FileInputStream(new File(d, "meta.json"))) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            JSONObject m = new JSONObject(o.toString("UTF-8"));
            return new File(d, m.getString("file")).isFile() && m.getInt("w") > 0 && m.getInt("h") > 0 ? m : null;
        } catch (Exception e) { return null; }
    }

    private static void write(File d, JSONObject m) throws IOException {
        File t = new File(d, "meta.tmp");
        try (FileOutputStream o = new FileOutputStream(t)) { o.write(m.toString().getBytes("UTF-8")); }
        if (!t.renameTo(new File(d, "meta.json"))) throw new IOException("没存上，再试一次");
    }

    private static void wipe(File d) {
        File[] a = d.listFiles();
        if (a != null) for (File f : a) f.delete();
        d.delete();
    }

    // ---------------------------------------------------------------- 铺在界面下面

    /** 铺背景的那一层，放在网页下面。只在界面线程用 */
    public View view(Context activity) { return under = new Under(activity); }
    public void drop(View v) { if (under == v) { under.stop(); under = null; } }
    /** 界面看得见了 / 看不见了：看不见时不放视频 */
    public void seen(boolean yes) { Under u = under; if (u != null) { u.seen = yes; if (yes) u.play(); else u.stop(); } }
    /** 跟着界面的深浅色压暗或者提亮。自带的白天夜里各一张，跟着换 */
    public void dark(boolean d) {
        boolean swap = d != dark && meta == null && on();
        dark = d;
        if (swap) synchronized (this) { seq++; }
        Under u = under;
        if (u != null) { if (swap) u.load(); else u.tint(); }
    }

    private final class Under extends FrameLayout implements TextureView.SurfaceTextureListener {
        private final Paint smooth = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
        private final View shade;
        private JSONObject m;
        private Bitmap pic, soft;
        private TextureView screen;
        private MediaPlayer mp;
        private Surface out;
        private boolean seen;
        private int turn;

        Under(Context c) {
            super(c);
            setWillNotDraw(false);
            shade = new View(c);
            addView(shade, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
            load();
        }

        /** 换了背景、调了位置 */
        void load() {
            final JSONObject n = cur();
            final int me = ++turn;
            if (n == null) { stop(); m = null; pic = soft = null; tint(); invalidate(); return; }
            if (m != null && m.optLong("at") == n.optLong("at")) { m = n; tint(); place(); invalidate(); return; }
            new Thread(new Runnable() {
                @Override public void run() {
                    boolean vid = "vid".equals(n.optString("kind"));
                    Bitmap p = null, s = null;
                    try {
                        if (n.optBoolean("own")) try (InputStream in = Own.open(n.optString("file"))) { p = BitmapFactory.decodeStream(in); }
                        else {
                            p = BitmapFactory.decodeFile(new File(now, vid ? "still.jpg" : n.optString("file")).getPath());
                            s = BitmapFactory.decodeFile(new File(now, "soft.jpg").getPath());
                        }
                    } catch (OutOfMemoryError e) { Log.w(TAG, "背景图太大，内存不够: " + e); }
                    catch (IOException e) { Log.w(TAG, "自带的背景读不出来: " + e); }
                    final Bitmap a = p, b = s;
                    main.post(new Runnable() {
                        @Override public void run() {
                            if (me != turn) return;
                            stop();
                            m = n;
                            pic = a;
                            soft = b;
                            if (a != null) a.setHasMipMap(true);
                            tint();
                            invalidate();
                            play();
                        }
                    });
                }
            }, "backdrop").start();
        }

        void tint() {
            int a = m == null ? 0 : Math.round((10 - m.optInt("show", 6)) * 255 * 0.085f);
            shade.setBackgroundColor(a << 24 | (dark ? 0x101214 : 0xE9EBEE));
        }

        private float[] spot() {
            float W = getWidth(), H = getHeight();
            float[] p = Fit.place(m.optInt("w"), m.optInt("h"), W, H, (float) m.optDouble("cx"), (float) m.optDouble("cy"), (float) m.optDouble("z"));
            return "stretch".equals(m.optString("fill")) && Fit.gap(p, W, H) ? new float[]{0, 0, W, H} : p;
        }

        @Override protected void onDraw(Canvas c) {
            if (m == null) { if (on()) c.drawColor(dark ? 0xFF101214 : 0xFFE9EBEE); return; }          // 图还在读，先垫上底色，别闪一下白的
            if (getWidth() == 0) return;
            float[] p = spot();
            float W = getWidth(), H = getHeight();
            if (Fit.gap(p, W, H) || pic == null || pic.hasAlpha()) {
                if ("color".equals(m.optString("fill")) || soft == null) {
                    String own = m.optString("color");
                    c.drawColor(Color.parseColor(own.length() == 7 ? own : m.optString("auto", "#101214")));
                } else {
                    float[] s = Fit.place(soft.getWidth(), soft.getHeight(), W, H, 0.5f, 0.5f, 1.06f);
                    c.drawBitmap(soft, null, new RectF(s[0], s[1], s[0] + s[2], s[1] + s[3]), smooth);
                }
            }
            if (pic != null) c.drawBitmap(pic, null, new RectF(p[0], p[1], p[0] + p[2], p[1] + p[3]), smooth);
        }

        @Override protected void onSizeChanged(int w, int h, int ow, int oh) { super.onSizeChanged(w, h, ow, oh); place(); }

        /** 视频放在和图片一样的位置 */
        private void place() {
            if (screen == null || m == null || getWidth() == 0) return;
            float[] p = spot();
            Matrix t = new Matrix();
            t.setScale(p[2] / getWidth(), p[3] / getHeight());
            t.postTranslate(p[0], p[1]);
            screen.setTransform(t);
        }

        void play() {
            if (!seen || m == null || !"vid".equals(m.optString("kind")) || mp != null) return;
            if (screen == null) {
                screen = new TextureView(getContext());
                screen.setOpaque(false);
                screen.setSurfaceTextureListener(this);
                addView(screen, 0, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
                place();
            }
            if (!screen.isAvailable()) return;
            final MediaPlayer x = mp = new MediaPlayer();
            try {
                x.setDataSource(new File(now, m.optString("file")).getPath());
                x.setSurface(out = new Surface(screen.getSurfaceTexture()));
                x.setLooping(true);
                x.setVolume(0, 0);
                x.setOnPreparedListener(new MediaPlayer.OnPreparedListener() { @Override public void onPrepared(MediaPlayer p) { if (mp == p) { place(); p.start(); main.removeCallbacks(rest); main.postDelayed(rest, 300); } } });
                x.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                    @Override public boolean onError(MediaPlayer p, int a, int b) { Log.w(TAG, "视频放不了，用第一帧代替: " + a + "/" + b); if (mp == p) stop(); return true; }
                });
                x.prepareAsync();
            } catch (Exception e) { Log.w(TAG, "视频打不开，用第一帧代替: " + e); stop(); }
        }

        /** 说话时停住，说完接着放 */
        private final Runnable rest = new Runnable() {
            @Override public void run() {
                if (mp == null) return;
                try {
                    boolean busy = ear != null && ear.busy();
                    if (busy == mp.isPlaying()) { if (busy) mp.pause(); else mp.start(); }
                    main.postDelayed(this, 300);
                } catch (IllegalStateException e) { stop(); }          // 播放器坏了，剩第一帧
            }
        };

        void stop() {
            if (mp != null) { mp.release(); mp = null; }
            if (out != null) { out.release(); out = null; }
            if (screen != null) { removeView(screen); screen = null; }
        }

        @Override public void onSurfaceTextureAvailable(SurfaceTexture t, int w, int h) { play(); }
        @Override public void onSurfaceTextureSizeChanged(SurfaceTexture t, int w, int h) { place(); }
        @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture t) {
            if (mp != null) { mp.release(); mp = null; }
            if (out != null) { out.release(); out = null; }
            return true;
        }
        @Override public void onSurfaceTextureUpdated(SurfaceTexture t) { }
    }
}
