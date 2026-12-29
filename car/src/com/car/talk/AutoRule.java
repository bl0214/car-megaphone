package com.car.talk;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 自动播放里的一条：上车时还是到达地点、哪几天几点到几点、放什么、放多久、在车里还是车外。
 * 只做判断，不碰系统，可以单独测试。真去放的是 {@link AutoPlay}。
 */
final class AutoRule {
    static final String START = "start", PLACE = "place", RADIO = "radio", POD = "pod", SOUND = "sound";
    /** 最多存几条 */
    static final int MOST = 12;
    /** 离开过再回来才算到；同一处这么久内只算一次 */
    static final long AGAIN = 1800000;

    /** when 上车 / 到达    what 电台 / 播客 / 自己的声音 */
    final String id, when, what, src, name, place;
    final boolean on, out;
    /** days 的最低一位是周一；from、to 是半夜起的第几分钟，一样就是全天；r 半径，米；min 放多少分钟，0 = 到熄火，-1 = 一期 */
    final int days, from, to, r, min;
    /** 没选地点是 NaN */
    final double lat, lng;

    private AutoRule(JSONObject o) throws IOException {
        id = o.optString("id");
        on = o.optBoolean("on", true);
        when = PLACE.equals(o.optString("when")) ? PLACE : START;
        days = (o.optInt("days", 127) & 127) == 0 ? 127 : o.optInt("days", 127) & 127;
        from = limit(o.optInt("from"), 0, 1440) % 1440;
        to = limit(o.optInt("to"), 0, 1440) % 1440;
        lat = o.optDouble("lat");
        lng = o.optDouble("lng");
        r = limit(o.optInt("r", 300), 50, 5000);
        place = cut(o.optString("place"), 20);
        what = Arrays.asList(RADIO, POD).contains(o.optString("what")) ? o.optString("what") : SOUND;
        src = o.optString("src");
        name = cut(o.optString("name"), 60);
        min = limit(o.optInt("min", 30), POD.equals(what) ? -1 : 0, 600);
        out = o.optBoolean("out") && SOUND.equals(what);          // 电台、播客一放就是半小时，车外喇叭受不了
        if (!id.matches("[a-z0-9]{1,20}")) throw new IOException("这一条的内容不对");
        if (src.length() == 0) throw new IOException("还没有选放什么");
        if (!(SOUND.equals(what) ? src.matches("(say|lib|chime):\\S{1,80}") : Radio.good(src))) throw new IOException("地址不对，要用 https:// 开头的");
        if (PLACE.equals(when) && !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new IOException("还没有选地点，到了那里点「用现在的位置」");
    }

    /** @throws IOException 说明能直接给人看 */
    static AutoRule of(JSONObject o) throws IOException { return new AutoRule(o); }

    /** 存着的几条，坏的跳过 */
    static List<AutoRule> list(String text) {
        List<AutoRule> l = new ArrayList<AutoRule>();
        try {
            JSONArray a = new JSONArray(text);
            for (int i = 0; i < a.length() && l.size() < MOST; i++) try { l.add(of(a.getJSONObject(i))); } catch (IOException | JSONException ignore) { }
        } catch (JSONException ignore) { }
        return l;
    }

    JSONObject json() {
        try {
            JSONObject o = new JSONObject().put("id", id).put("on", on).put("when", when).put("days", days).put("from", from).put("to", to).put("r", r).put("place", place)
                    .put("what", what).put("src", src).put("name", name).put("min", min).put("out", out);
            return lat == lat && lng == lng ? o.put("lat", lat).put("lng", lng) : o;
        } catch (JSONException e) { return new JSONObject(); }
    }

    private static int limit(int v, int lo, int hi) { return Math.max(lo, Math.min(hi, v)); }
    private static String cut(String s, int most) { return s.length() > most ? s.substring(0, most) : s; }

    /** 这个时候该不该放。22 点到 2 点这样过半夜的，后半夜算前一天的。@param day 0 = 周一 @param minute 半夜起的第几分钟 */
    boolean time(int day, int minute) {
        if (from == to) return day(day);
        if (from < to) return day(day) && minute >= from && minute < to;
        return minute >= from ? day(day) : minute < to && day((day + 6) % 7);
    }
    private boolean day(int d) { return (days >> d & 1) == 1; }

    /** 这一刻要放哪几条：短的声音都放，电台和播客只放排在前面的一条，放在短的后面 */
    static List<AutoRule> pick(List<AutoRule> all, int day, int minute) {
        List<AutoRule> l = new ArrayList<AutoRule>();
        AutoRule long1 = null;
        for (AutoRule a : all) {
            if (!a.on || !a.time(day, minute)) continue;
            if (SOUND.equals(a.what)) l.add(a); else if (long1 == null) long1 = a;
        }
        if (long1 != null) l.add(long1);
        return l;
    }

    // ---------------------------------------------------------------- 到没到

    /** 两点相距多少米 */
    static double far(double lat, double lng, double lat2, double lng2) {
        double a = Math.toRadians(lat), b = Math.toRadians(lat2), h = Math.sin((b - a) / 2), w = Math.sin(Math.toRadians(lng2 - lng) / 2);
        return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h * h + Math.cos(a) * Math.cos(b) * w * w)));
    }

    /** 记着每个地点现在在里面还是外面 */
    static final class Near {
        private final Map<String, Boolean> in = new HashMap<String, Boolean>();
        private final Map<String, Long> last = new HashMap<String, Long>();

        /** 新的位置来了。@param acc 误差多少米 @return 刚到的几条。头一次知道位置时已经在里面的不算到 */
        synchronized List<AutoRule> move(List<AutoRule> all, double lat, double lng, float acc, long now) {
            List<AutoRule> l = new ArrayList<AutoRule>();
            for (AutoRule a : all) {
                if (!PLACE.equals(a.when) || acc > Math.max(100, a.r)) continue;
                String k = a.id + " " + a.lat + " " + a.lng + " " + a.r;               // 改过地点的重新算
                double d = far(lat, lng, a.lat, a.lng);
                Boolean was = in.get(k);
                if (d <= a.r) {
                    in.put(k, true);
                    if (!Boolean.FALSE.equals(was)) continue;
                    Long t = last.get(k);
                    if (t != null && now - t < AGAIN) continue;
                    last.put(k, now);
                    l.add(a);
                } else if (was == null || d > a.r * 1.3 + 50) in.put(k, false);        // 在边上来回晃的不算离开
            }
            return l;
        }
    }
}
