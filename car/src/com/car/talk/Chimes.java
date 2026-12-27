package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;
import com.car.talk.link.Own;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** 随软件带的提示音：锁车、解锁、倒车这些场景能直接选用。48 kHz 单声道 16 位。 */
final class Chimes {
    static final int RATE = 48000;
    private static final String DIR = "lockchime/";

    private Chimes() { }

    static JSONArray list(Context c) {
        JSONArray out = new JSONArray();
        try {
            JSONArray src = new JSONArray(new String(read(c, "index.json"), StandardCharsets.UTF_8));
            for (int i = 0; i < src.length(); i++) {
                JSONObject o = src.getJSONObject(i);
                out.put(new JSONObject().put("name", o.getString("name")).put("file", o.getString("file"))
                        .put("dur", o.optDouble("dur", 0)));
            }
        } catch (Exception e) {
            Log.w("Chimes", "提示音清单读不出来: " + e);
        }
        return out;
    }

    static byte[] pcm(Context c, String file) throws IOException {
        if (file == null || !file.matches("b\\d{2}\\.pcm")) throw new IOException("没有这个提示音");
        return read(c, file);
    }

    private static byte[] read(Context c, String name) throws IOException {
        InputStream in = Own.open(DIR + name);
        try {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return o.toByteArray();
        } finally {
            in.close();
        }
    }
}
