package com.car.talk.link;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;

/**
 * 网上的车型配置：仓库里的 cars 文件夹，一款车一个文件，index.json 是目录（写法见 docs/cars.md）。车机和手机都能去取。
 * 只在用户点了的时候去查：没登录的一小时只让查 60 次。
 */
public final class CarShop {
    private static final int MOST = 200;

    private CarShop() { }

    /** 目录，这种车机用过的排在前面。@param model 车机的 Build.MODEL */
    public static JSONArray list(String model) throws IOException { return sort(Update.repo("cars/index.json"), model); }

    /** 目录是网上来的：编号不规矩的不要，别的只取认得的几项 */
    static JSONArray sort(String text, String model) throws IOException {
        JSONArray a, fit = new JSONArray(), rest = new JSONArray();
        try {
            a = new JSONArray(text);
            for (int i = 0; i < a.length() && i < MOST; i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null || !good(o.optString("id")) || o.optString("name").length() == 0) continue;
                JSONArray m = o.optJSONArray("models");
                boolean fits = false;
                for (int k = 0; m != null && k < m.length(); k++) fits |= model.length() > 0 && model.equals(m.optString(k));
                (fits ? fit : rest).put(new JSONObject().put("id", o.optString("id")).put("name", cut(o.optString("name"), 40)).put("author", cut(o.optString("author"), 30)).put("note", cut(o.optString("note"), 300)).put("rev", o.optInt("rev")).put("fits", fits));
            }
            for (int i = 0; i < rest.length(); i++) fit.put(rest.get(i));
            return fit;
        } catch (JSONException e) { throw new IOException("在线目录读取失败，请稍后再试"); }
    }

    /** 一份配置的内容，还没核对过 */
    public static String get(String id) throws IOException {
        if (!good(id)) throw new IOException("没有这份配置");
        return Update.repo("cars/" + id + ".json");
    }

    private static boolean good(String id) { return id.matches("[a-z0-9][a-z0-9-]{2,47}"); }
    private static String cut(String s, int most) { return s.length() > most ? s.substring(0, most) : s; }
}
