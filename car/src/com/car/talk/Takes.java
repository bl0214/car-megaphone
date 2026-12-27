package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 最近说过的 10 句。车机说的、手机说的，松手播出、边说边播、录音试听都算；第 11 句进来，最早的那句就没了。
 * 挑中哪句，点一下就存进行车语。只放在软件自己的目录里，不进日志包。
 */
final class Takes {
    static final int KEEP = 10;
    private static final String TAG = "Takes";

    private static Takes I;
    static synchronized Takes get(Context c) {
        if (I == null) I = new Takes(new File(c.getFilesDir(), "takes"));
        return I;
    }

    private static final class One {
        String id, from, name;
        long at;
        int ms, rate;
        JSONArray wave;
    }

    private final File dir;
    /** 新的在前 */
    private final List<One> list = new ArrayList<One>();
    /** 变一次加一，界面靠它知道该重拉了 */
    private volatile int seq;

    Takes(File dir) {
        this.dir = dir;
        dir.mkdirs();
        try {
            JSONArray a = new JSONArray(new String(read(new File(dir, "index.json")), "UTF-8"));
            for (int i = 0; i < a.length() && list.size() < KEEP; i++) {
                JSONObject o = a.getJSONObject(i);
                One t = new One();
                t.id = o.getString("id");
                if (!file(t.id).isFile()) continue;
                t.at = o.optLong("at");
                t.ms = o.optInt("ms");
                t.rate = o.optInt("rate", 16000);
                t.from = o.optString("from");
                t.name = o.optString("name");
                t.wave = o.optJSONArray("wave");
                list.add(t);
            }
        } catch (Exception e) { Log.i(TAG, "还没有最近说过的: " + e.getMessage()); }
        /* 存到一半断了电，会剩下没登记的 */
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) if (f.getName().endsWith(".pcm") && byId(f.getName().replace(".pcm", "")) == null) f.delete();
    }

    int seq() { return seq; }
    synchronized int size() { return list.size(); }

    /**
     * 收一句。
     * @param from 哪台手机说的，空 = 车里
     */
    synchronized void add(Clip c, String from) {
        One t = new One();
        t.at = System.currentTimeMillis();
        t.id = "t" + t.at + "_" + seq;
        t.ms = c.ms();
        t.rate = c.rate;
        t.from = from;
        t.name = "";
        t.wave = SoundLib.envelope(c.pcm, 64);
        try { write(file(t.id), c.pcm); }
        catch (IOException e) { Log.w(TAG, "这一句没留下来: " + e); return; }
        list.add(0, t);
        while (list.size() > KEEP) file(list.remove(list.size() - 1).id).delete();
        save();
    }

    synchronized Clip clip(String id) {
        One t = byId(id);
        if (t == null) return null;
        try { return new Clip(read(file(id)), t.rate, true); }
        catch (IOException e) { Log.w(TAG, "读不出这一句: " + e); return null; }
    }

    /** 已经存进行车语了，叫什么名字 */
    synchronized void saved(String id, String name) {
        One t = byId(id);
        if (t == null) return;
        t.name = name;
        save();
    }

    /** @param id 空 = 全部清掉 */
    synchronized void drop(String id) {
        for (int i = list.size() - 1; i >= 0; i--) if (id.length() == 0 || list.get(i).id.equals(id)) file(list.remove(i).id).delete();
        save();
    }

    synchronized JSONArray json() throws Exception {
        JSONArray a = new JSONArray();
        for (One t : list) a.put(new JSONObject().put("id", t.id).put("at", t.at).put("dur", t.ms).put("from", t.from).put("name", t.name).put("wave", t.wave));
        return a;
    }

    private One byId(String id) {
        for (One t : list) if (t.id.equals(id)) return t;
        return null;
    }

    private File file(String id) { return new File(dir, id.replaceAll("[^\\w]", "") + ".pcm"); }

    /** 先写临时文件再改名：车机随时可能断电 */
    private void save() {
        seq++;
        try {
            JSONArray a = new JSONArray();
            for (One t : list) a.put(new JSONObject().put("id", t.id).put("at", t.at).put("ms", t.ms).put("rate", t.rate).put("from", t.from).put("name", t.name).put("wave", t.wave));
            File tmp = new File(dir, "index.tmp");
            write(tmp, a.toString().getBytes("UTF-8"));
            if (!tmp.renameTo(new File(dir, "index.json"))) throw new IOException("改名失败");
        } catch (Exception e) { Log.w(TAG, "清单没存上: " + e); }
    }

    private static void write(File f, byte[] b) throws IOException {
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); }
    }

    private static byte[] read(File f) throws IOException {
        byte[] b = new byte[(int) f.length()];
        try (DataInputStream in = new DataInputStream(new FileInputStream(f))) { in.readFully(b); }
        return b;
    }
}
