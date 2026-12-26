package com.car.talk.phone;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Log;
import android.webkit.MimeTypeMap;

import com.car.talk.link.Wire;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** 和车机互传文件：一个一个传，走单独的连接，不影响喊话。另一头是车机端的 PhoneFiles.java */
final class Files {
    private static final String TAG = "Files";
    private static final int PIECE = 64 * 1024;

    interface Ear { void changed(); }

    /** 排着队的一个文件 */
    static final class Job {
        int id;
        boolean up;
        String kind = "", name = "", soundId = "", state = "wait", why = "";
        Uri uri;
        long size = -1, done;
        volatile boolean quit;
    }

    private final Context app;
    private final CarLink link;
    private final Ear ear;
    private final List<Job> jobs = new ArrayList<Job>();
    private final List<Job> picked = new ArrayList<Job>();
    private Thread worker;
    /** 正在传的那条连接 */
    private volatile Wire wire;
    private int no;

    Files(Context c, CarLink link, Ear ear) { app = c; this.link = link; this.ear = ear; }

    // ---------------------------------------------------------------- 挑文件

    /** 用户挑好了，等他说放到哪 */
    synchronized JSONArray pick(List<Uri> uris) {
        picked.clear();
        JSONArray r = new JSONArray();
        ContentResolver cr = app.getContentResolver();
        for (Uri u : uris) {
            Job j = new Job();
            j.id = ++no;
            j.up = true;
            j.uri = u;
            String type = cr.getType(u);
            try (Cursor c = cr.query(u, null, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    int a = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), b = c.getColumnIndex(OpenableColumns.SIZE);
                    if (a >= 0 && !c.isNull(a)) j.name = c.getString(a);
                    if (b >= 0 && !c.isNull(b)) j.size = c.getLong(b);
                }
            } catch (Exception e) { Log.w(TAG, "看不到文件信息: " + e); }
            if (j.name.length() == 0) j.name = u.getLastPathSegment() == null ? "文件" : u.getLastPathSegment().replaceAll(".*/", "");
            if (j.name.lastIndexOf('.') < 0 && type != null) {
                String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
                if (ext != null) j.name += "." + ext;
            }
            picked.add(j);
            try { r.put(new JSONObject().put("id", j.id).put("name", j.name).put("size", j.size).put("type", type == null ? "" : type)); } catch (JSONException ignore) { }
        }
        return r;
    }

    /** 挑好的都放到 kind 那里去 */
    synchronized void send(String kind) {
        for (Job j : picked) { j.kind = kind; jobs.add(j); }
        picked.clear();
        run();
    }

    synchronized void get(String kind, String name, String soundId, long size) {
        Job j = new Job();
        j.id = ++no;
        j.kind = kind;
        j.name = name;
        j.soundId = soundId;
        j.size = size;
        jobs.add(j);
        run();
    }

    /** 正在传的停下来，排队的、传完的拿掉 */
    synchronized void cancel(int id) {
        for (int i = jobs.size() - 1; i >= 0; i--) {
            Job j = jobs.get(i);
            if (j.id != id) continue;
            if (!"run".equals(j.state)) { jobs.remove(i); continue; }
            j.quit = true;
            Wire w = wire;
            if (w != null) w.close();           // 可能正卡在发送或者等车机答话上，断开才停得下来
        }
        ear.changed();
    }

    synchronized boolean busy() { return worker != null; }

    synchronized JSONArray json() throws JSONException {
        JSONArray r = new JSONArray();
        for (Job j : jobs) r.put(new JSONObject().put("id", j.id).put("up", j.up).put("kind", j.kind).put("name", j.name).put("size", j.size).put("done", j.done)
                .put("state", j.state).put("why", j.why).put("open", j.uri != null && !j.up && Build.VERSION.SDK_INT >= 29));
        return r;
    }

    // ---------------------------------------------------------------- 传

    private void run() {
        ear.changed();
        if (worker != null) return;
        worker = new Thread(new Runnable() { @Override public void run() { work(); } }, "files");
        worker.start();
        MicService.files(app, true);
    }

    private synchronized Job next() {
        for (Job j : jobs) if ("wait".equals(j.state)) { j.state = "run"; return j; }
        worker = null;
        return null;
    }

    private void work() {
        Wire w = null;
        for (Job j, was = null; (j = next()) != null; was = j) {
            if (was != null && was.quit && w != null) { w.close(); w = null; }      // 上一个刚好传完时被取消，连接已经断了
            ear.changed();
            try {
                if (w == null) { wire = w = link.second("file"); w.timeout(60000); }
                if (j.up) put(w, j); else fetch(w, j);
                j.state = "ok";
                j.done = j.size;
            } catch (Exception e) {
                Log.w(TAG, "传「" + j.name + "」: " + e);
                j.state = "bad";
                j.why = j.quit ? "已取消" : e instanceof Said ? e.getMessage() : link.on() ? e instanceof IOException && e.getMessage() != null && e.getMessage().matches(".*[\\u4e00-\\u9fa5].*") ? e.getMessage() : "没传完，网络断了" : "没连上车机";
                if (!(e instanceof Said) && w != null) { w.close(); w = null; }      // 传到一半的连接不能接着用
            }
            ear.changed();
        }
        if (w != null) w.close();
        wire = null;
        MicService.files(app, false);
        ear.changed();
    }

    /** 车机那边说的原因，连接还是好的 */
    private static final class Said extends IOException { Said(String s) { super(s); } }

    private static JSONObject reply(Wire w) throws IOException, JSONException {
        Wire.Msg m = w.read();
        JSONObject o = new JSONObject(m.text());
        if (!o.optBoolean("ok")) throw new Said(o.optString("error", "车机没有接受"));
        return o;
    }

    private void put(Wire w, Job j) throws IOException, JSONException {
        File copy = null;
        try (InputStream in = open(j)) {
            if (j.size > 0) { push(w, j.kind, j.name, in, j.size, j); return; }
            copy = new File(app.getCacheDir(), "send-" + j.id + ".tmp");        // 有的来源不说多大，先存一份量一量
            try (OutputStream o = new FileOutputStream(copy)) { byte[] b = new byte[PIECE]; for (int k; !j.quit && (k = in.read(b)) > 0; ) o.write(b, 0, k); }
            catch (IOException e) { throw new Said("读不出这个文件，也可能是手机存储满了"); }
            if (j.quit) throw new Said("已取消");
            j.size = copy.length();
            if (j.size == 0) throw new Said("这是个空文件");
            try (InputStream c = new FileInputStream(copy)) { push(w, j.kind, j.name, c, j.size, j); }
        } finally { if (copy != null) copy.delete(); }
    }

    /** 打开要传的文件，顺便量准大小：有的来源报的数不对，照着传会少一截 */
    private InputStream open(Job j) throws Said {
        try {
            AssetFileDescriptor f = app.getContentResolver().openAssetFileDescriptor(j.uri, "r");
            if (f == null) throw new IOException();
            if (f.getLength() >= 0) j.size = f.getLength();
            return f.createInputStream();
        } catch (IOException | RuntimeException e) { Log.w(TAG, "打不开「" + j.name + "」: " + e); throw new Said("手机读不到这个文件，重新选一次"); }
    }

    private JSONObject push(Wire w, String kind, String name, InputStream in, long size, Job j) throws IOException, JSONException {
        w.send(Wire.JSON, new JSONObject().put("op", "put").put("kind", kind).put("name", name).put("size", size).toString());
        reply(w);
        byte[] b = new byte[PIECE];
        long told = 0;
        for (long left = size; left > 0; ) {
            int k;
            try { k = in.read(b, 0, (int) Math.min(b.length, left)); } catch (IOException e) { k = -1; }
            if (k < 0) throw new IOException("文件读到一半，读不出来了");
            w.send(Wire.FILE, b, k);
            left -= k;
            if (j == null) continue;
            if (j.quit) throw new IOException("已取消");
            j.done = size - left;
            if (System.currentTimeMillis() - told > 200) { told = System.currentTimeMillis(); ear.changed(); }
        }
        return reply(w);
    }

    private void fetch(Wire w, Job j) throws IOException, JSONException {
        w.send(Wire.JSON, new JSONObject().put("op", "get").put("kind", j.kind).put("name", j.name).put("id", j.soundId).toString());
        JSONObject o = reply(w);
        j.name = o.optString("name", j.name);
        j.size = o.optLong("size");
        Saver s = new Saver(app, j.name);
        boolean ok = false;
        try {
            long told = 0;
            for (long left = j.size; left > 0; ) {
                Wire.Msg m = w.read();
                if (m.type != Wire.FILE || m.data.length == 0 || m.data.length > left) throw new IOException("车机中途停了");
                s.out.write(m.data);
                left -= m.data.length;
                if (j.quit) throw new IOException("已取消");
                j.done = j.size - left;
                if (System.currentTimeMillis() - told > 200) { told = System.currentTimeMillis(); ear.changed(); }
            }
            ok = true;
        } finally { s.done(ok); }
        j.uri = s.uri;
    }

    /** 传完的文件用手机上的软件打开 */
    synchronized Intent view(int id) {
        for (Job j : jobs) if (j.id == id && j.uri != null) {
            String type = app.getContentResolver().getType(j.uri);
            return new Intent(Intent.ACTION_VIEW).setDataAndType(j.uri, type == null ? "*/*" : type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        return null;
    }

    // ---------------------------------------------------------------- 一问一答

    /** 看车机里有什么、删一个 */
    JSONObject ask(JSONObject o) {
        Wire w = null;
        try {
            w = link.second("file");
            w.timeout(15000);
            w.send(Wire.JSON, o.toString());
            return reply(w);
        } catch (Exception e) { return CarLink.err(e instanceof Said ? e.getMessage() : "没连上车机"); }
        finally { if (w != null) w.close(); }
    }

    /** 一小段声音，马上传过去：kind = play 直接播 / voice 存进行车语 */
    JSONObject blob(String kind, String name, byte[] wav) {
        Wire w = null;
        try {
            w = link.second("file");
            w.timeout(30000);
            return push(w, kind, name, new java.io.ByteArrayInputStream(wav), wav.length, null);
        } catch (Exception e) { return CarLink.err(e instanceof Said ? e.getMessage() : "没传过去，看看还连着车机没有"); }
        finally { if (w != null) w.close(); }
    }

    /** 存进手机的「下载」 */
    private static final class Saver {
        final OutputStream out;
        final Uri uri;
        private final Context c;
        private final File part, file;

        Saver(Context c, String name) throws IOException {
            this.c = c;
            int dot = name.lastIndexOf('.');
            String mime = dot < 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1).toLowerCase());
            if (Build.VERSION.SDK_INT >= 29) {
                part = file = null;
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime == null ? "application/octet-stream" : mime);
                v.put(MediaStore.Downloads.IS_PENDING, 1);
                uri = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                OutputStream o = uri == null ? null : c.getContentResolver().openOutputStream(uri);
                if (o == null) throw new Said("手机不让存文件");
                out = o;
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                dir.mkdirs();
                String ext = dot > 0 ? name.substring(dot) : "", base = name.substring(0, name.length() - ext.length());
                File f = new File(dir, name);
                for (int i = 2; f.exists(); i++) f = new File(dir, base + " " + i + ext);
                file = f;
                part = new File(dir, "." + System.nanoTime() + ".part");
                try { out = new FileOutputStream(part); } catch (IOException e) { throw new Said("没有存储权限，存不进手机"); }
                uri = Uri.fromFile(f);
            }
        }

        void done(boolean ok) throws IOException {
            out.close();
            if (Build.VERSION.SDK_INT >= 29) {
                if (ok) { ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.IS_PENDING, 0); c.getContentResolver().update(uri, v, null, null); }
                else c.getContentResolver().delete(uri, null, null);
            } else if (!ok || !part.renameTo(file)) {
                part.delete();
                if (ok) throw new Said("存不进手机");
            }
        }
    }
}
