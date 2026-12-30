package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;
import com.car.talk.link.Own;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 行车语：开车时常说的二十几句，一点就放。普通话男声女声各一套，提前合成好放在 assets/say 里
 * （怎么合成的见 tools/make-phrases.py），各地口音见 {@link Voices}。自己录的、打字转的在音效库里，编号 v 开头。
 * assets/say/cue 里是识别信号、试车时的提示音，只有普通话女声。
 */
final class Phrases {
    private static final String DIR = "say/";
    private static JSONArray index, local;
    /** local 是照哪个音色写的 */
    private static String of = "";
    private static final Map<String, Clip> cache = new LinkedHashMap<String, Clip>(32, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Clip> e) { return size() > 24; }
    };

    /** 用哪个音色：f 普通话女声 / m 普通话男声 / 别的是 {@link Voices} 里的编号 */
    static volatile String who = "f";

    private Phrases() { }

    /** [{id, name, text, group}]，text 是现在这个音色说的话 */
    static synchronized JSONArray list(Context c) {
        JSONArray a = plain(c);
        String w = who;
        if (w.length() == 1) return a;
        if (w.equals(of)) return local;
        JSONObject say = Voices.get(c).words(w);
        JSONArray r = new JSONArray();
        try {
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = new JSONObject(a.getJSONObject(i).toString());
                r.put(o.put("text", say.optString(o.optString("id"), o.optString("text"))));
            }
        } catch (JSONException e) { return a; }
        of = w;
        return local = r;
    }

    private static synchronized JSONArray plain(Context c) {
        if (index == null) {
            try { index = new JSONArray(new String(read(c, "index.json"), "UTF-8")); }
            catch (Exception e) {
                Log.w("Phrases", "行车语清单读不出来: " + e);
                index = new JSONArray();
            }
        }
        return index;
    }

    static JSONObject byId(Context c, String id) {
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i).optString("id").equals(id)) return a.optJSONObject(i);
        return null;
    }

    static Clip clip(Context c, String id) {
        if (byId(c, id) == null) return null;
        String w = who;
        Clip p = w.length() == 1 ? null : load(c, w, id);
        return p != null ? p : load(c, "", (w.length() == 1 ? w : Voices.get(c).sex(w)) + "/" + id + ".ogg");
    }
    static Clip cue(Context c, String id) { return load(c, "", "cue/" + id + ".ogg"); }

    /** @param pack 哪个音色包里的哪一句，空的就是安装包里的文件 */
    private static Clip load(Context c, String pack, String f) {
        String key = pack + ":" + f;
        synchronized (cache) {
            Clip p = cache.get(key);
            if (p != null) return p;
            try {
                p = pack.length() > 0 ? Voices.get(c).clip(c, pack, f) : AudioDecoder.decode(c, f, read(c, f), true);
                if (p == null) return null;
                p = new Clip(AudioDecoder.trimSilence(p.pcm, p.rate), p.rate, true);
                cache.put(key, p);
            } catch (IOException e) {
                Log.w("Phrases", "读不出 " + key + ": " + e);
            }
            return p;
        }
    }

    /** 音色包换过、删过，读过的不算数了 */
    static void forget() {
        synchronized (Phrases.class) { of = ""; }
        synchronized (cache) { cache.clear(); }
    }

    private static byte[] read(Context c, String name) throws IOException {
        InputStream in = Own.open(DIR + name);
        try {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toByteArray();
        } finally {
            in.close();
        }
    }
}
