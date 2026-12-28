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
        /* 信号来回跳时一连串都一样，只留一条，记上是第几次，别把有用的挤掉 */
        JSONObject top = all.isEmpty() ? null : all.get(0);
        if (top != null && top.optString("key").equals(key) && top.optString("did").replaceFirst("（连[着续] \\d+ 次）$", "").equals(did)) {
            int n = top.optInt("n", 1) + 1;
            try { top.put("at", System.currentTimeMillis()).put("n", n).put("did", did + "（连续 " + n + " 次）"); } catch (JSONException ignore) { }
            save();
            return;
        }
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
