package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;
import com.car.talk.link.Own;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 行车语：开车时常说的二十几句，一点就放。男声女声各一套，提前合成好放在 assets/say 里
 * （怎么合成的见 tools/make-phrases.py）。自己录的、打字转的在音效库里，编号 v 开头。
 * assets/say/cue 里是识别信号、试车时的提示音，只有女声。
 */
final class Phrases {
    private static final String DIR = "say/";
    private static JSONArray index;
    private static final Map<String, Clip> cache = new LinkedHashMap<String, Clip>(32, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Clip> e) { return size() > 24; }
    };

    /** f 女声 / m 男声 */
    static volatile String who = "f";

    private Phrases() { }

    /** [{id, name, text, group}] */
    static synchronized JSONArray list(Context c) {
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

    static Clip clip(Context c, String id) { return byId(c, id) == null ? null : load(c, who + "/" + id + ".ogg"); }
    static Clip cue(Context c, String id) { return load(c, "cue/" + id + ".ogg"); }

    private static Clip load(Context c, String f) {
        synchronized (cache) {
            Clip p = cache.get(f);
            if (p != null) return p;
            try {
                p = AudioDecoder.decode(c, f, read(c, f), true);
                p = new Clip(AudioDecoder.trimSilence(p.pcm, p.rate), p.rate, true);
                cache.put(f, p);
            } catch (IOException e) {
                Log.w("Phrases", "读不出 " + f + ": " + e);
            }
            return p;
        }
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
