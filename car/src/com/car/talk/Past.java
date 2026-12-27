package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** 最近认出了哪些动作、响没响。锁了车屏幕就黑了，这个存在车机里，回来也查得到 */
final class Past {
    private static final int MAX = 40;

    private final SharedPreferences sp;
    /** 新的在前：{at, key, name, did} */
    private final List<JSONObject> all = new ArrayList<JSONObject>();

    Past(Context c) {
        sp = c.getSharedPreferences("past", Context.MODE_PRIVATE);
        try {
            JSONArray a = new JSONArray(sp.getString("list", "[]"));
            for (int i = 0; i < a.length(); i++) all.add(a.getJSONObject(i));
        } catch (JSONException ignore) { }
    }

    synchronized void add(String key, String name, String did) {
        try { all.add(0, new JSONObject().put("at", System.currentTimeMillis()).put("key", key).put("name", name).put("did", did)); }
        catch (JSONException ignore) { }
        while (all.size() > MAX) all.remove(all.size() - 1);
        save();
    }

    /** 刚才那一次后来怎么样了 */
    synchronized void did(String key, String text) {
        for (JSONObject o : all) {
            if (!o.optString("key").equals(key)) continue;
            try { o.put("did", text); } catch (JSONException ignore) { }
            save();
            return;
        }
    }

    synchronized void clear() {
        all.clear();
        save();
    }

    private void save() { sp.edit().putString("list", json().toString()).apply(); }

    synchronized JSONArray json() {
        JSONArray a = new JSONArray();
        for (JSONObject o : all) a.put(o);
        return a;
    }
}
