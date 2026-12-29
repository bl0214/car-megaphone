package com.car.talk;

import android.content.Context;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.os.Environment;
import android.provider.MediaStore;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 伴奏曲库：把车机里能直接打开的歌找出来。
 *
 * 来源依次是：手机传来的（CarTalk/music）、系统媒体库、U 盘、常见下载目录。
 * QQ 音乐等软件的加密缓存（.mflac/.qmc 等）打不开，不会列出来。
 */
final class MusicLib {
    private static final String TAG = "MusicLib";
    private static final int MAX = 600;
    static final String CAMP = "bgm_camp", POP = "bgm_pop";

    static final class Track {
        String id, path, title, artist = "", from;
        int durMs;
        JSONObject json() throws Exception {
            return new JSONObject().put("id", id).put("title", title).put("artist", artist)
                    .put("dur", durMs).put("from", from);
        }
    }

    private final Context app;
    private volatile List<Track> tracks = new ArrayList<Track>();
    private volatile boolean scanning;
    private volatile long scannedAt;

    MusicLib(Context c) { app = c.getApplicationContext(); }

    static File uploadDir(Context c) {
        try {
            File d = new File(Environment.getExternalStorageDirectory(), "CarTalk/music");
            if ((d.isDirectory() || d.mkdirs()) && d.canWrite()) return d;
        } catch (Throwable ignore) { }
        File d = c.getExternalFilesDir("music");
        if (d == null) d = new File(c.getFilesDir(), "music");
        d.mkdirs();
        return d;
    }

    /** 手机传来的歌按原文件边收边存，车内听到的是原音质。车机放不了的当场说，不留着 */
    static File receive(Context c, String name, InputStream in, long len) throws IOException {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_").replaceAll("^[. ]+", "").trim();
        String no = Formats.no(n);
        if (no.length() > 0) throw new IOException(no);
        int dot = n.lastIndexOf('.');
        String base = n.substring(0, Math.min(dot, 80)), ext = n.substring(dot);
        File dir = uploadDir(c);
        if (dir.getUsableSpace() < len + 50L * 1024 * 1024) throw new IOException("车机存储空间不足");
        File part = new File(dir, "." + System.nanoTime() + ".part"), f = new File(dir, base + ext);
        try {
            FileOutputStream o = new FileOutputStream(part);
            try {
                byte[] buf = new byte[65536];
                long left = len;
                while (left > 0) {
                    int r = in.read(buf, 0, (int) Math.min(buf.length, left));
                    if (r < 0) throw new IOException("传输中断，请重试");
                    o.write(buf, 0, r);
                    left -= r;
                }
            } finally { o.close(); }
            /* AIFF 之类播放器不认、我们读得了的，换成 WAV 存 */
            File wav = new File(dir, part.getName() + ".wav");
            try {
                if (PcmFile.toWav(part, wav)) {
                    ext = ".wav";
                    len = wav.length();
                    f = new File(dir, base + ext);
                    if (!wav.renameTo(part)) throw new IOException("保存失败");
                }
            } finally { wav.delete(); }
            /* 同名但不是同一个文件时另起一个名字，不覆盖 */
            for (int i = 2; f.isFile() && f.length() != len; i++) f = new File(dir, base + " " + i + ext);
            f.delete();
            if (!part.renameTo(f)) throw new IOException("保存失败");
            try { AudioDecoder.check(f.getPath()); } catch (IOException e) { f.delete(); throw e; }
        } finally {
            part.delete();
        }
        return f;
    }

    boolean scanning() { return scanning; }
    boolean everScanned() { return scannedAt > 0; }

    Track find(String id) {
        for (Track t : tracks) if (t.id.equals(id)) return t;
        for (Track t : builtins()) if (t.id.equals(id)) return t;
        return null;
    }

    /** 列表里的上一首 / 下一首；到头绕回 */
    Track step(String id, int d) {
        List<Track> all = all();
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).id.equals(id)) return all.get((i + d + all.size()) % all.size());
        }
        return all.isEmpty() ? null : all.get(0);
    }

    List<Track> all() {
        List<Track> a = new ArrayList<Track>(tracks);
        a.addAll(builtins());
        return a;
    }

    JSONArray json() {
        JSONArray a = new JSONArray();
        for (Track t : all()) try { a.put(t.json()); } catch (Exception ignore) { }
        return a;
    }

    void scanAsync() {
        synchronized (this) {
            if (scanning) return;
            scanning = true;
        }
        new Thread(new Runnable() {
            @Override public void run() {
                try { tracks = scan(); }
                catch (Throwable t) { Log.w(TAG, "找歌失败: " + t); }
                finally { scannedAt = System.currentTimeMillis(); scanning = false; }
            }
        }, "music-scan").start();
    }

    private List<Track> scan() throws Exception {
        Map<String, Track> known = fromMediaStore();
        List<Track> out = new ArrayList<Track>();
        Set<String> seen = new HashSet<String>();
        File sd = Environment.getExternalStorageDirectory();
        addDir(out, seen, known, uploadDir(app), 1, "手机传来");
        addJson(out, seen, known, UploadServer.scanUsb(4), "U 盘");
        String[] dirs = {"Music", "Download", "netease/cloudmusic/Music", "qqmusic/song", "kgmusic/download", "kuwo/music", "Movies"};
        for (String d : dirs) addDir(out, seen, known, new File(sd, d), 3, "车机本地");
        for (Track t : known.values()) {
            if (out.size() >= MAX) break;
            if (t.path.contains("/CarTalk/sounds/")) continue;
            if (seen.add(canon(t.path))) out.add(t);
        }
        /* 音效、提示音这类很短的不算歌 */
        List<Track> songs = new ArrayList<Track>();
        for (Track t : out) if (t.durMs == 0 || t.durMs >= 30000) songs.add(t);
        Log.w(TAG, "找到 " + songs.size() + " 首歌");
        return songs;
    }

    private Map<String, Track> fromMediaStore() {
        Map<String, Track> m = new HashMap<String, Track>();
        Cursor c = null;
        try {
            c = app.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                    new String[]{MediaStore.Audio.Media.DATA, MediaStore.Audio.Media.TITLE,
                            MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.DURATION},
                    null, null, MediaStore.Audio.Media.TITLE);
            while (c != null && c.moveToNext()) {
                String p = c.getString(0);
                if (p == null || !new File(p).isFile()) continue;
                Track t = make(p, "车机本地");
                if (c.getString(1) != null) t.title = c.getString(1);
                String ar = c.getString(2);
                if (ar != null && !"<unknown>".equals(ar)) t.artist = ar;
                t.durMs = c.getInt(3);
                m.put(canon(p), t);
            }
        } catch (Throwable t) {
            Log.w(TAG, "读系统媒体库失败（可能没有存储权限）: " + t);
        } finally {
            if (c != null) c.close();
        }
        return m;
    }

    private void addDir(List<Track> out, Set<String> seen, Map<String, Track> known, File dir, int depth, String from) {
        JSONArray a = new JSONArray();
        if (dir != null && dir.isDirectory()) UploadServer.walk(dir, 0, depth, a);
        addJson(out, seen, known, a, from);
    }

    private void addJson(List<Track> out, Set<String> seen, Map<String, Track> known, JSONArray a, String from) {
        for (int i = 0; i < a.length() && out.size() < MAX; i++) {
            String p = a.optJSONObject(i) == null ? "" : a.optJSONObject(i).optString("path", "");
            /* 不到 60 KB 的装不下一首歌：没下完的、改了后缀的都在这里滤掉 */
            if (p.length() == 0 || a.optJSONObject(i).optLong("size") < 60000 || p.contains("/CarTalk/sounds/") || !seen.add(canon(p))) continue;
            Track t = known.get(canon(p));
            if (t == null) { t = make(p, from); readTags(t); }
            t.from = from;
            out.add(t);
        }
    }

    private static Track make(String path, String from) {
        Track t = new Track();
        t.path = path;
        t.id = "m" + Integer.toHexString(path.hashCode());
        String n = new File(path).getName();
        int dot = n.lastIndexOf('.');
        t.title = dot > 0 ? n.substring(0, dot) : n;
        t.from = from;
        return t;
    }

    private static void readTags(Track t) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(t.path);
            String s = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            if (s != null && s.trim().length() > 0) t.title = s.trim();
            s = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            if (s != null) t.artist = s.trim();
            s = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (s != null) t.durMs = Integer.parseInt(s);
        } catch (Throwable ignore) {
        } finally {
            try { r.release(); } catch (Throwable ignore) { }
        }
    }

    private static String canon(String p) {
        try { return new File(p).getCanonicalPath(); } catch (IOException e) { return p; }
    }

    // ---------------------------------------------------------------- 自带节拍

    private List<Track> builtins() {
        List<Track> a = new ArrayList<Track>();
        a.add(builtin(CAMP, "露营节拍"));
        a.add(builtin(POP, "慢歌和弦"));
        return a;
    }

    private Track builtin(String id, String title) {
        Track t = new Track();
        t.id = id;
        t.title = title;
        t.from = "自带";
        t.durMs = 176000;
        t.path = new File(app.getCacheDir(), id + "_v2.wav").getAbsolutePath();
        return t;
    }

    /** 自带节拍第一次用时才生成文件（8 秒一段循环 22 遍） */
    static void materialize(Track t) throws IOException {
        if (!t.id.startsWith("bgm_")) return;
        File f = new File(t.path);
        int rate = 22050;
        byte[] loop = null;
        long want = 44L + 22L * 8 * rate * 2;
        if (f.length() == want) return;
        loop = BuiltinSounds.bgmLoopPcm(t.id, rate);
        FileOutputStream o = new FileOutputStream(f);
        try {
            o.write(WavUtil.wavHeader(22 * 8 * rate * 2, rate));
            for (int i = 0; i < 22; i++) o.write(loop, 0, 8 * rate * 2);
        } finally { o.close(); }
    }
}
