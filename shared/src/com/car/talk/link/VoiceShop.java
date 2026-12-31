package com.car.talk.link;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.util.Iterator;
import java.util.LinkedHashSet;

/**
 * 网上的音色：GitHub 上标签是 voices 的那次发布，一个音色一个 zip，另有一个装着全部的 {@link #ALL}（发布见 tools/publish.sh）。
 * 有哪些音色，安装包里带着一份清单（assets/voices.json），不用上网就能列出来；点了才去下。
 * 没登录的一小时只让查 60 次，所以附件地址查到一次就记着；要全部时下那一整个，不一个一个下。
 */
public final class VoiceShop {
    private static final String TAG = "VoiceShop", RELEASE = "voices";
    /** 给人看的下载地址 */
    public static final String PAGE = Down.WEB + "releases/tag/" + RELEASE;
    /** 全部音色在一起的那个文件，也当作它的编号 */
    public static final String ALL = "all";

    public interface Ear {
        /** 开始下、有了结果时叫一声；进度让界面自己来问 */
        void changed();
        /** 下好了一个，核对过。用完就删 */
        void got(String id, File zip) throws IOException;
    }

    private final File dir;
    private final Ear ear;
    private Down net = new Down();
    private Thread job;
    /** 排着队的 */
    private final LinkedHashSet<String> line = new LinkedHashSet<String>();
    private String id = "", why = "";
    private long size;
    /** 附件名 → {name, size, sha, api} */
    private JSONObject shelf;
    private static JSONArray list;

    /** @param dir 下到一半的放这里 */
    public VoiceShop(File dir, Ear ear) { this.dir = dir; this.ear = ear; }

    /** 一共有哪些：[{id, name, place, who, sex, size, rev}]，普通话的不在里面 */
    public static synchronized JSONArray list() {
        if (list == null) {
            try { list = new JSONObject(Own.text("voices.json")).getJSONArray("list"); }
            catch (IOException | JSONException e) { Log.w(TAG, "清单读不出来: " + e); list = new JSONArray(); }
        }
        return list;
    }

    static String file(String id) { return id.equals(ALL) ? "car-megaphone-voices-all.zip" : "voice-" + id + ".zip"; }

    /**
     * {id 正在下哪个，空 = 没在下, wait 排队的, done, size, why 上次没成的原因, bad 没成的是哪个, want 下好了就换上的}
     * @param want 见 want，由用它的一方记着
     */
    public synchronized JSONObject json(String want) throws JSONException {
        return new JSONObject().put("id", job == null ? "" : id).put("wait", new JSONArray(line)).put("done", net.done).put("size", size).put("why", why)
                .put("bad", why.length() > 0 ? id : "").put("want", job == null ? "" : want);
    }
    public synchronized boolean busy() { return job != null; }

    /** 正在下别的就排队。@param id 一个音色的编号，或者 {@link #ALL} */
    public synchronized void get(String id) {
        why = "";
        if (job != null && (this.id.equals(id) || this.id.equals(ALL))) return;          // 全部里就有它
        if (id.equals(ALL)) line.clear();
        line.add(id);
        if (job == null) {
            job = new Thread(new Runnable() { @Override public void run() { work(); } }, "voice-get");
            job.start();
        }
        ear.changed();
    }

    public synchronized void cancel() {
        line.clear();
        why = "";
        net.cancel();
    }

    private synchronized Down next() {
        Iterator<String> i = line.iterator();
        if (!i.hasNext()) { job = null; return null; }
        id = i.next();
        i.remove();
        size = 0;
        return net = new Down();
    }

    private void work() {
        for (Down d; (d = next()) != null; ear.changed()) {
            try { fetch(d, id); }
            catch (IOException e) {
                Log.w(TAG, id + " 没成: " + e);
                shelf = null;               // 可能换过新的一份，下次重新查
                synchronized (this) { if (!d.quit) { line.clear(); why = e.getMessage() != null && e.getMessage().matches(".*[\\u4e00-\\u9fa5].*") ? e.getMessage() : Down.say(e); } }
            }
        }
        ear.changed();
    }

    private void fetch(Down d, String id) throws IOException {
        String n = file(id);
        JSONObject x = find(d, n);
        long all = x.optLong("size");
        synchronized (this) { size = all; }
        dir.mkdirs();
        if (dir.getUsableSpace() < all * 2 + (50 << 20)) throw new Down.Bad("存储空间不足，请先清理");
        File part = new File(dir, n + ".part"), f = new File(dir, n);
        String tail = "releases/download/" + RELEASE + "/" + n;
        d.get(part, all, Down.CNB + tail, x.optString("api"), Down.WEB + tail);
        try {
            if (x.optString("sha").length() > 0 && !x.optString("sha").equalsIgnoreCase(Down.sha(part))) throw new Down.Bad("文件校验失败，请重新下载");
            f.delete();
            if (!part.renameTo(f)) throw new Down.Bad("保存失败，请检查存储空间");
            Log.i(TAG, "下好了 " + n);
            ear.got(id, f);
        } finally { part.delete(); f.delete(); }
    }

    /** 这个附件在哪里、多大。只记这一回打开软件时查到的 */
    private JSONObject find(Down d, String name) throws IOException {
        JSONObject x = shelf == null ? null : shelf.optJSONObject(name);
        if (x != null) return x;
        try {
            try { shelf = new JSONObject(d.text(Down.CNB + "releases/download/" + RELEASE + "/voices.json")).getJSONObject("files"); }
            catch (IOException | JSONException e0) {
                if (d.quit) throw new Down.Bad("");
                try { shelf = fromApi(new JSONObject(d.text(Down.API + "releases/tags/" + RELEASE))); }
                catch (IOException | JSONException e) {
                    if (d.quit) throw new Down.Bad("");
                    Log.w(TAG, "接口查不到，换网页那条: " + e);
                    try { shelf = new JSONObject(d.text(Down.WEB + "releases/download/" + RELEASE + "/voices.json")).getJSONObject("files"); }
                    catch (IOException | JSONException e2) { throw e instanceof IOException ? (IOException) e : new Down.Bad("GitHub 返回异常，请稍后再试"); }
                }
            }
        } catch (IOException e) { shelf = null; throw e; }
        x = shelf.optJSONObject(name);
        if (x == null || x.optLong("size") <= 0) throw new Down.Bad("没有找到，可能还没发布");
        return x;
    }

    static JSONObject fromApi(JSONObject r) throws JSONException {
        JSONObject o = new JSONObject();
        JSONArray a = r.optJSONArray("assets");
        for (int i = 0; a != null && i < a.length(); i++) o.put(a.getJSONObject(i).optString("name"), Update.asset(a.getJSONObject(i)));
        return o;
    }
}
