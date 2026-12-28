package com.car.talk.link;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 信号记忆库：哪一行日志、哪个读数就是锁车、倒挡……，在哪种车机上确认过，触发过几次，哪些试过不对。
 * 只存在本机的一个文件里，车机和手机各有一份，连上时合到一起：车机恢复出厂、换了车机，手机上那份还能带回去。
 *
 * 一条的样子（格式也写在 docs/development.md，车型配置里的 signals 也是这种写法）：
 *   topic  哪一种信号        key 信号的写法，见车机端的 SignalMatch
 *   on off 两个动作做完时的值  hold 隔多久没出现算停了（毫秒）  scale 电量乘以多少是百分比  steady 一直在重复打印
 *   car    车机型号          from built 软件自带 / seed 别的车主认出来的 / learn 跟着提示认出来的 / pick 自己挑的 / ai AI 挑的
 *   cfg    跟着哪一份车型配置来的
 *   at     什么时候定的       n 靠它触发过几次
 *   state  空 = 好的，bad = 试过不对，gone = 删掉了（留个记号，合并时才不会又冒出来）
 */
public final class Book {
    private static final int MAX = 300;
    private static final long LAZY_MS = 60000;
    private static final Pattern KEY = Pattern.compile("(?s)(?:log:|prop:|set:|act:).{3,400}|screen"), TOPIC = Pattern.compile("[a-z]{2,12}");

    private final File file, copy;
    private final Map<String, JSONObject> all = new LinkedHashMap<String, JSONObject>();
    private long savedAt;
    /** 每改一次加一，看一眼就知道要不要再同步 */
    private volatile int rev;

    /** @param copy 另存一份的地方，主文件没了就从那里找回来；可以是 null */
    public Book(File file, File copy) {
        this.file = file;
        this.copy = copy;
        if (load(file) || copy == null || !load(copy)) return;
        Log.i("Book", "记忆库从存储卡上找回来了，" + all.size() + " 条");
        save();
    }

    private boolean load(File f) {
        if (!f.isFile()) return false;
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0 && o.size() < 1 << 20; ) o.write(b, 0, n);
            blend(new JSONObject(o.toString("UTF-8")).getJSONArray("list"));
            return true;
        } catch (IOException | JSONException e) {
            Log.w("Book", "记忆库读不出来 " + f.getName() + ": " + e);
            return false;
        }
    }

    /** 先写到旁边再换过去：写到一半断电，原来那份还在 */
    public synchronized void save() {
        savedAt = System.currentTimeMillis();
        byte[] b;
        try { b = text().getBytes("UTF-8"); } catch (IOException e) { return; }
        for (File f : new File[]{file, copy}) {
            if (f == null) continue;
            File t = new File(f.getPath() + ".new");
            try {
                if (f.getParentFile() != null) f.getParentFile().mkdirs();
                try (FileOutputStream o = new FileOutputStream(t)) { o.write(b); }
                if (!t.renameTo(f)) { f.delete(); t.renameTo(f); }
            } catch (IOException e) {
                if (f == file) Log.w("Book", "记忆库存不下来: " + e);          // 存储卡上那份可能是没给权限，不用提
            }
        }
    }

    private static String id(String topic, String key) { return topic + "|" + key; }

    private static boolean fine(JSONObject o) {
        return o != null && TOPIC.matcher(o.optString("topic")).matches() && KEY.matcher(o.optString("key")).matches() && o.optString("on").length() <= 80 && o.optString("off").length() <= 80;
    }

    // ---------------------------------------------------------------- 查

    /** 这一种信号里能用的，这台车机上确认过的、触发得多的在前 */
    public synchronized List<JSONObject> of(String topic, final String car) {
        List<JSONObject> l = new ArrayList<JSONObject>();
        for (JSONObject o : all.values()) if (o.optString("topic").equals(topic) && o.optString("state").length() == 0) l.add(o);
        Collections.sort(l, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) {
                boolean x = a.optString("car").equals(car), y = b.optString("car").equals(car);
                return x != y ? x ? -1 : 1 : a.optInt("n") != b.optInt("n") ? b.optInt("n") - a.optInt("n") : Long.compare(b.optLong("at"), a.optLong("at"));
            }
        });
        return l;
    }

    /** 这一种信号的全部，好的和试过不对的，删掉的不算 */
    public synchronized List<JSONObject> about(String topic) {
        List<JSONObject> l = new ArrayList<JSONObject>();
        for (JSONObject o : all.values()) if (o.optString("topic").equals(topic) && !o.optString("state").equals("gone")) l.add(o);
        return l;
    }

    /** 没有就是 null；试过不对的、删掉的也会返回 */
    public synchronized JSONObject get(String topic, String key) { return all.get(id(topic, key)); }

    public int rev() { return rev; }

    /** 全部，连删掉的记号一起，同步和存盘用 */
    public synchronized JSONArray json() {
        JSONArray a = new JSONArray();
        for (JSONObject o : all.values()) a.put(o);
        return a;
    }

    /** 存盘的那个样子，导出日志时也放一份 */
    public synchronized String text() {
        try { return new JSONObject().put("list", json()).toString(1); } catch (JSONException e) { return ""; }
    }

    // ---------------------------------------------------------------- 记

    /** 记下来，或者把以前记的改成好的。触发次数留着 */
    public synchronized void put(JSONObject o) {
        if (!fine(o)) return;
        try {
            JSONObject c = new JSONObject(o.toString()), was = all.get(id(o.optString("topic"), o.optString("key")));
            c.put("at", System.currentTimeMillis()).put("state", "").put("n", was == null ? 0 : was.optInt("n"));
            all.put(id(c.optString("topic"), c.optString("key")), c);
        } catch (JSONException ignore) { }
        rev++;
        save();
    }

    /** @param state 空 = 是好的，bad = 不对，gone = 删掉 */
    public synchronized void mark(String topic, String key, String state) {
        JSONObject o = all.get(id(topic, key));
        if (o == null || o.optString("state").equals(state)) return;
        try { o.put("state", state).put("at", System.currentTimeMillis()); } catch (JSONException ignore) { }
        rev++;
        save();
    }

    /** 靠它触发了一次。经常来，不用每次都存盘 */
    public synchronized void hit(String topic, String key) {
        JSONObject o = all.get(id(topic, key));
        if (o == null) return;
        try { o.put("n", o.optInt("n") + 1); } catch (JSONException ignore) { }
        rev++;
        if (System.currentTimeMillis() - savedAt > LAZY_MS) save();
    }

    /** 软件自带的：自带的那份改了就跟着改，用户自己识别出来的不覆盖、标过的记号留着 */
    public synchronized void seed(JSONArray a) {
        boolean more = false;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (!fine(o)) continue;
            JSONObject was = all.get(id(o.optString("topic"), o.optString("key")));
            if (was != null && !was.optString("from").matches("built|seed")) continue;
            /* 读数改了，是自带的以前写错了：照着错的标的「不对」也不算了。时间写成现在，手机上那份才会跟着换 */
            boolean fixed = was != null && !(was.optString("on").equals(o.optString("on")) && was.optString("off").equals(o.optString("off")));
            try {
                JSONObject c = new JSONObject(o.toString()).put("at", was == null ? 0 : fixed ? Math.max(System.currentTimeMillis(), was.optLong("at") + 1) : was.optLong("at"))
                        .put("n", was == null ? 0 : was.optInt("n")).put("state", was == null || fixed ? "" : was.optString("state"));
                if (c.optString("from").length() == 0) c.put("from", "seed");
                if (was != null && was.toString().equals(c.toString())) continue;
                all.put(id(c.optString("topic"), c.optString("key")), c);
                more = true;
            } catch (JSONException ignore) { }
        }
        if (more) { rev++; save(); }
    }

    /**
     * 和另一份合到一起：同一条以后定的为准，触发次数取多的。
     * @return 有没有变
     */
    public synchronized boolean merge(JSONArray a) {
        if (!blend(a)) return false;
        rev++;
        save();
        return true;
    }

    private boolean blend(JSONArray a) {
        boolean more = false;
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (!fine(o)) continue;
            String id = id(o.optString("topic"), o.optString("key"));
            JSONObject was = all.get(id);
            int n = Math.max(o.optInt("n"), was == null ? 0 : was.optInt("n"));
            boolean newer = was == null || o.optLong("at") > was.optLong("at");
            if (!newer && n == was.optInt("n")) continue;
            try {
                if (newer) all.put(id, new JSONObject(o.toString()).put("n", n)); else was.put("n", n);
                more = true;
            } catch (JSONException ignore) { }
        }
        if (all.size() > MAX) thin();
        return more;
    }

    /** 太多了：先扔删掉的记号，再扔试过不对的，都是旧的先走 */
    private void thin() {
        for (String s : new String[]{"gone", "bad", ""}) {
            List<Map.Entry<String, JSONObject>> l = new ArrayList<Map.Entry<String, JSONObject>>();
            for (Map.Entry<String, JSONObject> e : all.entrySet()) if (e.getValue().optString("state").equals(s)) l.add(e);
            Collections.sort(l, new Comparator<Map.Entry<String, JSONObject>>() {
                @Override public int compare(Map.Entry<String, JSONObject> x, Map.Entry<String, JSONObject> y) { return Long.compare(x.getValue().optLong("at"), y.getValue().optLong("at")); }
            });
            List<String> old = new ArrayList<String>();
            for (Map.Entry<String, JSONObject> e : l) if (all.size() - old.size() > MAX) old.add(e.getKey());
            for (String k : old) all.remove(k);
        }
    }
}
