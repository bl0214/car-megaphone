package com.car.talk.phone;

import android.content.SharedPreferences;

import com.car.talk.link.Book;
import com.car.talk.link.Log;
import com.car.talk.link.Mind;
import com.car.talk.link.Update;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * 车机和手机各有一份的两样东西，连上以后对一对：
 *   信号记忆库  自己就合到一起，两边都不会少；
 *   AI 设置     里面有密钥，要用户在哪一边点过「也给那边用」才带过去，之后这边改了、删了，那边跟着。
 * 总是手机来问车机（车机改了会喊一声），车机那一头见 PhoneLink.meet。
 */
final class Twin {
    interface Ear {
        void changed();
        void toast(String text);
    }

    private final SharedPreferences sp;
    private final CarLink link;
    private final Mind mind;
    private final Book book;
    private final Ear ear;
    /** 车机那份 AI 设置是什么样（没有密钥）。没连着、车机端太旧就是 null */
    private volatile JSONObject card;

    Twin(SharedPreferences sp, CarLink link, Mind mind, Book book, Ear ear) {
        this.sp = sp;
        this.link = link;
        this.mind = mind;
        this.book = book;
        this.ear = ear;
    }

    /** 车机端从 1.8 起才有这两样 */
    boolean can() { return link.on() && !Update.newer("1.8.0", link.version); }

    /** 刚连上 */
    void met() {
        card = null;
        book();
        sync();
    }

    // ---------------------------------------------------------------- 信号记忆库

    /** 手机的送过去，车机合好再送回来 */
    void book() {
        if (!can()) return;
        try {
            link.call("book", new JSONObject().put("op", "merge").put("list", book.json()), new CarLink.Reply() {
                @Override public void on(JSONObject d) { if (d != null && d.optBoolean("ok")) book.merge(d.optJSONArray("list")); }
            });
        } catch (JSONException ignore) { }
    }

    // ---------------------------------------------------------------- AI 设置

    private Set<String> cars() { return new HashSet<String>(sp.getStringSet("mind_cars", new HashSet<String>())); }
    private void agree(boolean yes) {
        Finder.Car c = link.car;
        if (c == null || c.id == null) return;
        Set<String> l = cars();
        if (yes ? l.add(c.id) : l.remove(c.id)) sp.edit().putStringSet("mind_cars", l).apply();
    }
    private boolean agreed() { Finder.Car c = link.car; return c != null && cars().contains(c.id); }

    private void call(final JSONObject b, final CarLink.Reply r) throws JSONException {
        link.call("mind", b.put("card", mind.card()), new CarLink.Reply() {
            @Override public void on(JSONObject d) {
                if (d != null && d.optBoolean("ok")) { card = d; ear.changed(); }
                if (r != null) r.on(d == null ? new JSONObject() : d);
            }
        });
    }

    /** 报上自己这份，看看那边的。点过「也给车机用」的，这边改了就带过去 */
    void sync() {
        if (!can()) return;
        try {
            call(new JSONObject().put("op", "sync"), new CarLink.Reply() {
                @Override public void on(JSONObject d) {
                    if (!d.optBoolean("ok") || !agreed()) return;
                    try {
                        String what = mind.meet(d);
                        if (what.length() > 0) Log.i("Twin", "AI 设置和车机的不一样，" + what);
                        if (what.equals("push")) call(new JSONObject().put("op", "take").put("cfg", mind.whole()), null);
                        else if (what.equals("drop")) call(new JSONObject().put("op", "drop").put("by", d.optString("by")), null);
                        else if (what.equals("model")) mind.follow(d);
                    } catch (JSONException ignore) { }
                }
            });
        } catch (JSONException ignore) { }
    }

    /**
     * 用户点了「也给车机用」。会等车机回话，不能在主线程上用。
     * @return 没成的原因，成了是空
     */
    String give() throws JSONException {
        if (!mind.on()) return "先把手机上的填好";
        if (!link.on()) return "先连上车机，再点一次";
        if (!can()) return "车机端太旧，更新到 1.8 以后才能收";
        final CountDownLatch over = new CountDownLatch(1);
        final JSONObject[] got = {new JSONObject()};
        call(new JSONObject().put("op", "take").put("cfg", mind.whole()).put("force", true), new CarLink.Reply() {
            @Override public void on(JSONObject d) { got[0] = d; over.countDown(); }
        });
        try { over.await(8, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        if (!got[0].optBoolean("took")) return got[0].optString("error", "").length() > 0 ? got[0].optString("error") : "车机没有回应，再点一次";
        agree(true);
        return "";
    }

    /** 车机送来的：cfg = 用户在车机上点了「也给手机用」，或者点过以后又改了；drop = 车机上删掉了；都没有 = 只是说一声它改过了 */
    void told(JSONObject o) {
        JSONObject c = o.optJSONObject("cfg");
        if (c != null) {
            boolean force = o.optBoolean("force"), took = mind.take(c, force);
            if (took) agree(true);
            if (took && force) ear.toast("车机上的 AI 设置也给手机用了");
        } else if (o.has("drop")) mind.drop(o.optString("drop"));
        sync();
    }

    /** 界面上「也给车机用」那一行：has 车机有自己的，same 和手机的是同一份，old 车机端太旧。没连着就是 null */
    JSONObject json() throws JSONException {
        JSONObject c = card;
        if (!link.on()) return null;
        if (!can()) return new JSONObject().put("old", true);
        return c == null ? null : new JSONObject().put("has", c.optBoolean("on")).put("same", Mind.same(c, mind.card()));
    }

    /** 问车机现在的情况，最多等 4 秒。@return 没问到就写明为什么 */
    String facts() {
        if (!link.on()) return "手机没连上车机，看不到车机的情况。\n";
        if (!can()) return "车机端是 " + link.version + "，太旧，取不到它的情况。\n";
        final CountDownLatch over = new CountDownLatch(1);
        final String[] got = {""};
        try {
            link.call("mind", new JSONObject().put("op", "facts"), new CarLink.Reply() {
                @Override public void on(JSONObject d) { got[0] = d == null ? "" : d.optString("text"); over.countDown(); }
            });
            over.await(4, TimeUnit.SECONDS);
        } catch (JSONException ignore) { }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return got[0].length() == 0 ? "车机没有回应，看不到它的情况。\n" : got[0];
    }
}
