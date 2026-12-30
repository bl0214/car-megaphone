package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;

import com.car.talk.link.AppVersion;
import com.car.talk.link.Log;
import com.car.talk.link.Own;
import com.car.talk.link.Pack;
import com.car.talk.link.VoiceShop;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * 行车语的音色。普通话女声、男声（f、m）在安装包里，别的一个音色一个包（{@link Pack}），放在 files/voices/编号.zip，从这几处来：
 *   GitHub（{@link VoiceShop}）、U 盘和 Download 里的文件、手机传来、带全部音色的安装包。
 * 包里没有的句子，用普通话女声或男声。
 */
final class Voices {
    private static final String TAG = "Voices";
    private static Voices I;
    static synchronized Voices get(Context c) {
        if (I == null) I = new Voices(c.getApplicationContext());
        return I;
    }

    /** 有变化了叫一声 */
    interface Ear {
        void changed();
        /** 点了一个还没有的，现在下好了 */
        void ready(String id);
    }

    private final SharedPreferences sp;
    private final File dir;
    /** 手上有的：编号 → 见 {@link Pack#head} */
    private final Map<String, JSONObject> have = new TreeMap<String, JSONObject>();
    private final VoiceShop shop;
    volatile Ear ear;
    /** 下好了就换上的那个 */
    private volatile String want = "";

    private Voices(Context c) {
        sp = c.getSharedPreferences("cartalk", Context.MODE_PRIVATE);
        dir = new File(c.getFilesDir(), "voices");
        shop = new VoiceShop(new File(c.getCacheDir(), "voices"), new VoiceShop.Ear() {
            @Override public void changed() { tell(); }
            @Override public void got(String id, File zip) throws IOException {
                put(zip);
                String w = want;
                if (w.length() == 0 || !has(w)) return;
                want = "";
                Ear e = ear;
                if (e != null) e.ready(w);
            }
        });
        look();
    }

    private void tell() { Ear e = ear; if (e != null) e.changed(); }

    // ---------------------------------------------------------------- 有哪些

    /** 清单里有的看文件名就够了，不用一个个打开：几十个都打开，软件启动会慢 */
    private synchronized void look() {
        have.clear();
        Map<String, JSONObject> known = new TreeMap<String, JSONObject>();
        JSONArray a = VoiceShop.list();
        for (int i = 0; i < a.length(); i++) known.put(a.optJSONObject(i).optString("id") + ".zip", a.optJSONObject(i));
        File[] all = dir.listFiles();
        for (File f : all == null ? new File[0] : all) {
            if (f.getName().endsWith(".part")) { f.delete(); continue; }
            JSONObject v = known.get(f.getName());
            if (v == null) {
                Pack.Look k = Pack.look(f);
                v = k.kind.equals(Pack.VOICE) ? k.voices.get(0) : null;
            }
            if (v != null && f.getName().equals(v.optString("id") + ".zip")) have.put(v.optString("id"), v);
        }
    }

    private File file(String id) { return new File(dir, id + ".zip"); }
    synchronized boolean has(String id) { return have.containsKey(id); }

    /** 能用的音色编号。没有这个就用普通话女声 */
    String sure(String id) { return "m".equals(id) || has(id) ? id : "f"; }

    /** 这个音色是女声还是男声：f / m。旧的手机端只认这两个，包里没有的句子也用它 */
    synchronized String sex(String id) {
        JSONObject v = have.get(id);
        return "m".equals(v == null ? id : v.optString("sex")) ? "m" : "f";
    }

    /**
     * {list: [{id, name, place, who, sex, size, have, own 清单里没有的，自己导入的}], now 正在用哪个, shop 正在下什么，见 {@link VoiceShop#json}}
     * 普通话的两个不在 list 里
     */
    synchronized JSONObject json() throws JSONException {
        JSONArray a = new JSONArray(), all = VoiceShop.list();
        Set<String> seen = new HashSet<String>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            String id = o.optString("id");
            seen.add(id);
            a.put(new JSONObject(o.toString()).put("have", have.containsKey(id)));
        }
        for (JSONObject o : have.values()) if (!seen.contains(o.optString("id"))) a.put(new JSONObject(o.toString()).put("size", file(o.optString("id")).length()).put("have", true).put("own", true));
        return new JSONObject().put("list", a).put("now", Phrases.who).put("shop", shop.json(want));
    }

    /** 换了音色、多了少了一个，这一串就变：界面看到变了再来问 */
    synchronized String mark() { return Phrases.who + " " + have.size(); }

    // ---------------------------------------------------------------- 放

    /** 这个音色的这一句，包里没有返回 null */
    Clip clip(Context c, String id, String say) throws IOException {
        File f = file(id);
        if (!f.isFile()) return null;
        try (ZipFile z = new ZipFile(f)) {
            ZipEntry e = Pack.clips(z).get(say);
            return e == null ? null : AudioDecoder.decode(c, e.getName(), Pack.bytes(z, e, 8 << 20), true);
        }
    }

    /** 这个音色每一句说的是什么：编号 → 文字。各地的说法不一样 */
    JSONObject words(String id) {
        try (ZipFile z = new ZipFile(file(id))) { return Pack.words(z); }
        catch (IOException e) { Log.w(TAG, id + " 打不开: " + e); return new JSONObject(); }
    }

    // ---------------------------------------------------------------- 换、下、删

    /** 换成这个音色。@return 手上还没有，已经去下了，下好叫 {@link Ear#ready} */
    boolean use(String id) throws IOException {
        want = "";
        if (id.equals("f") || id.equals("m") || has(id)) {
            sp.edit().putString("say_who", id).apply();
            Phrases.who = id;
            return false;
        }
        want = id;
        fetch(id);
        return true;
    }

    /** @param id 一个音色，或者 {@link VoiceShop#ALL} */
    void fetch(String id) throws IOException {
        boolean ok = id.equals(VoiceShop.ALL);
        JSONArray a = VoiceShop.list();
        for (int i = 0; i < a.length() && !ok; i++) ok = id.equals(a.optJSONObject(i).optString("id"));
        if (!ok) throw new IOException("没有这个音色");
        shop.get(id);
    }
    void cancel() { want = ""; shop.cancel(); }

    void drop(String id) {
        if (!has(id)) return;
        String sex = sex(id);
        file(id).delete();
        synchronized (this) { have.remove(id); }
        if (id.equals(Phrases.who)) { sp.edit().putString("say_who", sex).apply(); Phrases.who = sex; }
        Phrases.forget();
        tell();
    }

    // ---------------------------------------------------------------- 收、交

    /** 收下一个包，音色包、声音包都行。@return 告诉用户的一句话 */
    String take(File f, SoundLib lib) throws IOException {
        Pack.Look k = Pack.look(f);
        if (k.kind.length() == 0) throw new IOException("这不是音色包或声音包");
        if (k.kind.equals(Pack.SOUNDS)) {
            int n = lib.take(f);
            return n == 0 ? "里面的声音都已经有了" : "已导入 " + n + " 段声音";
        }
        List<JSONObject> got = put(f);
        return got.size() == 1 ? "已导入音色：" + got.get(0).optString("name") : "已导入 " + got.size() + " 个音色";
    }

    private List<JSONObject> put(File f) throws IOException {
        List<JSONObject> got = Pack.put(f, dir);
        synchronized (this) { for (JSONObject v : got) have.put(v.optString("id"), v); }
        Phrases.forget();
        Log.w(TAG, "收下 " + got.size() + " 个音色，共 " + have.size() + " 个");
        tell();
        return got;
    }

    /**
     * 打成一个文件交出去。
     * @param what 一个音色的编号 / all 手上全部的音色 / mine 自己的行车语和音效
     * @param to 放进哪个文件夹
     */
    File give(String what, SoundLib lib, File to) throws IOException {
        to.mkdirs();
        String name;
        if (what.equals("mine")) name = "我的声音";
        else if (what.equals(VoiceShop.ALL)) name = "音色";
        else synchronized (this) {
            if (!have.containsKey(what)) throw new IOException("没有这个音色");
            name = have.get(what).optString("name").replaceAll("[\\\\/:*?\"<>|\\s]+", "");
        }
        File f = new File(to, "车外喊话_" + name + ".zip"), part = new File(to, "." + System.nanoTime() + ".part");
        try {
            if (what.equals("mine")) lib.give(part);
            else {
                List<File> a = new ArrayList<File>();
                synchronized (this) { for (String id : have.keySet()) if (what.equals(VoiceShop.ALL) || what.equals(id)) a.add(file(id)); }
                if (a.isEmpty()) throw new IOException("还没有下载或导入的音色");
                if (a.size() > 1) Pack.wrap(a, part);
                else try (InputStream in = new java.io.FileInputStream(a.get(0)); FileOutputStream o = new FileOutputStream(part)) { Pack.copy(in, o, Pack.ONE); }
            }
            if (!part.renameTo(f)) throw new IOException("保存失败，请检查存储空间");
            return f;
        } finally { part.delete(); }
    }

    /** 装的是带全部音色的安装包：每一版第一次打开时取出来放好，以后换成不带的也还在。用户删掉的，同一版里不再放回来 */
    void unpack() {
        List<String> a = Own.list("voices");
        String mark = AppVersion.CODE + " " + a.size();
        if (a.isEmpty() || mark.equals(sp.getString("voices_from", ""))) return;
        dir.mkdirs();
        int n = 0;
        for (String f : a) {
            if (!f.endsWith(".zip")) continue;
            File part = new File(dir, "." + f + ".part");
            try (InputStream in = Own.open("voices/" + f); FileOutputStream o = new FileOutputStream(part)) { Pack.copy(in, o, Pack.ONE); n++; }
            catch (IOException e) { Log.w(TAG, f + " 没取出来: " + e); part.delete(); return; }          // 多半是没地方了，下次再试
            part.renameTo(new File(dir, f));
        }
        sp.edit().putString("voices_from", mark).apply();
        look();
        Phrases.forget();
        Log.w(TAG, "安装包里带着 " + n + " 个音色，都放好了");
        tell();
    }
}
