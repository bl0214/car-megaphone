package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import com.car.talk.link.Log;
import com.car.talk.link.Own;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.CRC32;

/**
 * 手上有哪几份车型配置，正用着哪一份。自带的在安装包里，导入的在 files/cars。
 * 识别到的信号、改过的连接参数这些是跟着车走的：换一份就收起来，换回来还在。场景开关、声音、音量不动。
 */
final class Cars {
    private static final String TAG = "Cars", KEY = "car_file", MENDED = "car_mended", FITTED = "car_fitted";
    /** 没选过的用它，车机型号对得上别的，第一次打开时换过去，见 {@link #mend}；没有适配过的车用 OTHER */
    private static final String FIRST = CarFile.FIRST, OTHER = "stock";
    private static final String[] BUILT = {FIRST, "tank300-2025", "tank500-2023-2024", OTHER};
    private static final int MOST = 30;

    private static volatile CarFile now;

    private Cars() { }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("cartalk", Context.MODE_PRIVATE); }

    /** 正用着的这一份。读不出来就退回坦克 400 的，不能让软件打不开 */
    static CarFile now(Context c) {
        CarFile f = now;
        if (f != null) return f;
        synchronized (Cars.class) {
            if (now != null) return now;
            mend(c);
            String id = id(c);
            try { f = load(c, id); }
            catch (IOException e) {
                Log.w(TAG, "车型配置 " + id + " 读不出来，先用坦克 400 的: " + e);
                try { f = load(c, FIRST); }
                catch (IOException e2) { f = blank(); }
            }
            SignalMatch.spam = f.noise;
            Log.i(TAG, "车型配置：" + f.name + "，" + f.id + " " + f.rev);
            return now = f;
        }
    }
    private static CarFile blank() {
        try { return CarFile.read("{\"format\":1,\"id\":\"" + OTHER + "\",\"name\":\"其他车型\"}"); }
        catch (IOException e) { throw new IllegalStateException(e); }
    }
    private static String id(Context c) { return prefs(c).getString(KEY, FIRST); }
    /** 自带的里面，车机型号对得上的那一份。没有就是空 */
    private static String fit(Context c) {
        for (String id : BUILT) try { if (load(c, id).fits(Build.MODEL)) return id; } catch (IOException e) { Log.w(TAG, id + " 读不出来: " + e); }
        return "";
    }

    static boolean built(String id) { return Arrays.asList(BUILT).contains(id); }
    private static File dir(Context c) { return new File(c.getFilesDir(), "cars"); }
    private static File file(Context c, String id) throws IOException {
        if (!id.matches("[a-z0-9][a-z0-9-]{2,47}")) throw new IOException("没有这份配置");
        return new File(dir(c), id + ".json");
    }
    private static CarFile load(Context c, String id) throws IOException { return CarFile.read(built(id) ? Own.text("cars/" + id + ".json") : text(file(c, id))); }

    /** 一个配置文件里的字 */
    static String text(File f) throws IOException {
        if (!f.isFile()) throw new IOException("文件不存在，U 盘可能已拔出");
        if (f.length() > CarFile.MOST) throw new IOException("文件太大，不是车型配置");
        byte[] b = new byte[(int) f.length()];
        int n = 0;
        try (FileInputStream in = new FileInputStream(f)) { for (int k; n < b.length && (k = in.read(b, n, b.length - n)) > 0; ) n += k; }
        return new String(b, 0, n, "UTF-8");
    }

    /** 全部，自带的在前。坏了的不列 */
    private static List<CarFile> all(Context c) {
        List<CarFile> l = new ArrayList<CarFile>();
        List<String> ids = new ArrayList<String>(Arrays.asList(BUILT));
        String[] mine = dir(c).list();
        if (mine != null) {
            Arrays.sort(mine);
            for (String n : mine) if (n.endsWith(".json")) ids.add(n.substring(0, n.length() - 5));
        }
        for (String id : ids) try { l.add(load(c, id)); } catch (IOException e) { Log.w(TAG, id + " 读不出来: " + e); }
        return l;
    }

    static JSONObject list(Context c) throws JSONException {
        JSONArray a = new JSONArray();
        for (CarFile f : all(c)) a.put(card(f));
        return new JSONObject().put("now", now(c).id).put("model", Build.MODEL).put("list", a);
    }

    /** 给人看的几项。文件是别人写的，页面上要当普通的字来放 */
    private static JSONObject card(CarFile f) throws JSONException {
        return new JSONObject().put("id", f.id).put("name", f.name).put("author", f.author).put("note", f.note).put("rev", f.rev).put("built", built(f.id)).put("fits", f.fits(Build.MODEL))
                .put("knows", new JSONArray(f.knows())).put("speaker", f.host + ":" + f.port + (f.device.length() > 0 ? "，声卡 " + f.device : "")).put("ready", f.ready).put("locked", f.locked).put("wheel", f.wheel > 0);
    }

    /** 导入以前先看看里面是什么。@return have 手上已经有一份同样编号的，导入会换掉它 */
    static JSONObject look(Context c, String text) throws IOException, JSONException {
        CarFile f = CarFile.read(text);
        return card(f).put("built", false).put("have", !built(f.id) && file(c, f.id).isFile());
    }

    /** 收下一份。只存认得的项。@return 存成了哪个编号：和自带的重了要改一个 */
    static synchronized String add(Context c, String text) throws IOException, JSONException {
        CarFile f = CarFile.read(text);
        JSONObject o = f.json();
        String id = f.id;
        if (built(id)) o.put("id", id = id.substring(0, Math.min(id.length(), 42)) + "-" + mark(o.toString()));
        File to = file(c, id);
        String[] had = dir(c).list();
        if (!to.exists() && had != null && had.length >= MOST) throw new IOException("最多保存 " + MOST + " 份，请先删除几份");
        dir(c).mkdirs();
        File t = new File(to.getPath() + ".new");
        try (FileOutputStream out = new FileOutputStream(t)) { out.write(o.toString(1).getBytes("UTF-8")); }
        if (!t.renameTo(to)) throw new IOException("保存失败，请检查存储空间");
        Log.i(TAG, "收下了配置 " + f.name + "，" + id);
        return id;
    }

    /** 导入的才删得掉。正用着的先换别的 */
    static synchronized void drop(Context c, String id) throws IOException {
        if (built(id)) throw new IOException("自带配置不能删除");
        if (id.equals(now(c).id)) throw new IOException("正在使用，请先换成其他配置");
        file(c, id).delete();
        shelf(c, id).edit().clear().commit();
        Log.i(TAG, "删掉了配置 " + id);
    }

    // ---------------------------------------------------------------- 换一份

    /** 跟着车走的那些设置：怎么连车外、识别到的信号、这台车量出来的数 */
    private static final String[] MINE = {"wake_ms", "wake_hiss", "wake_said", "hd", "aec_delay", "mic_voice", "log_heard", "log_prnd", "saw_off", "log_from", "log_past", "low_seen"};
    private static List<String> mine() {
        List<String> l = new ArrayList<String>(Arrays.asList(MINE));
        l.addAll(Arrays.asList(ChannelStore.KEYS));
        l.addAll(CarState.kept());
        return l;
    }
    /** 没在用的那几款车，设置收在这里 */
    private static SharedPreferences shelf(Context c, String id) { return c.getSharedPreferences("car_" + id, Context.MODE_PRIVATE); }

    /** 换成这一份，马上存盘。要重启软件才算数：到处都拿着原来那份 */
    static synchronized void use(Context c, String id) throws IOException { move(c, now(c).id, id, load(c, id).name); }

    private static void move(Context c, String was, String id, String name) {
        SharedPreferences sp = prefs(c);
        SharedPreferences.Editor e = sp.edit();
        if (!was.equals(id)) {
            SharedPreferences.Editor old = shelf(c, was).edit().clear();
            Map<String, ?> all = sp.getAll(), back = shelf(c, id).getAll();
            for (String k : mine()) {
                put(old, k, all.get(k));
                e.remove(k);
            }
            old.commit();
            for (Map.Entry<String, ?> x : back.entrySet()) put(e, x.getKey(), x.getValue());
        }
        e.putString(KEY, id).commit();
        Log.i(TAG, "换成配置 " + name + "，" + id);
        Log.did("软件", "车型配置换成 " + id);
    }

    private static volatile String back = "";
    /**
     * 用着的不是这台车该用的那一份，换过去。每一份只换一次，以后自己再选就不动了。
     *
     * 坦克 400：1.9.1 里「其他车型」叫「原厂通用」，第一次打开又要人选，有的车主选了它，车外没声音，锁车、解锁也不响。
     * 车机型号对得上，或者以前用坦克 400 那份听到过信号的，换回去。
     * 有自己那一份的车：新装的直接用上；以前只能用别的，那份又没派上过用场，也换成自己的。派上过用场的不动，好几款车的车机型号是同一个。
     */
    private static void mend(Context c) {
        SharedPreferences sp = prefs(c);
        String was = id(c), to = fit(c);
        try {
            if (!sp.getBoolean(MENDED, false) && OTHER.equals(was) && (to.equals(FIRST) || to.length() == 0 && shelf(c, FIRST).getString("log_heard", "").length() > 0)) {
                CarFile f = load(c, FIRST);
                move(c, OTHER, FIRST, f.name);
                back = "车型配置已换回「" + f.name + "」";
            } else if (to.length() > 0 && !to.equals(FIRST) && !to.equals(was) && !to.equals(sp.getString(FITTED, "")) && !used(sp, load(c, was))) {
                CarFile f = load(c, to);
                move(c, was, to, f.name);
                if (sp.getBoolean("guided", false)) back = "车型配置已换成「" + f.name + "」";          // 新装的，引导里会说
            }
        } catch (IOException e) { Log.w(TAG, "换不过去: " + e); }
        if (!sp.getBoolean(MENDED, false) || !to.equals(sp.getString(FITTED, ""))) sp.edit().putBoolean(MENDED, true).putString(FITTED, to).commit();
    }
    /** 用着的 f 适合这台车，或者派上过用场：连上过车外、换过连接的地址、听到过信号、识别过 */
    private static boolean used(SharedPreferences sp, CarFile f) {
        if (f.fits(Build.MODEL) || ChannelStore.changed(sp, f) || sp.getBoolean(ChannelStore.K_OK, false) || sp.getString("log_heard", "").length() > 0) return true;
        for (String k : CarState.kept()) if (k.endsWith("_key") && sp.getString(k, "").length() > 0) return true;
        return false;
    }
    /** 这次启动自动换过配置，要告诉用户的一句话。只说一次，没有就是空 */
    static String mended() {
        String s = back;
        back = "";
        return s;
    }
    private static void put(SharedPreferences.Editor e, String k, Object v) {
        if (v instanceof String) e.putString(k, (String) v);
        else if (v instanceof Boolean) e.putBoolean(k, (Boolean) v);
        else if (v instanceof Integer) e.putInt(k, (Integer) v);
        else if (v instanceof Long) e.putLong(k, (Long) v);
        else if (v instanceof Float) e.putFloat(k, (Float) v);
    }

    /** 恢复默认设置时要留着的 */
    static final String[] KEYS = {KEY, MENDED, FITTED};

    // ---------------------------------------------------------------- 导出

    /**
     * 现在这台车的配置：在用的这一份，加上改过的连接参数和识别到的信号。
     * @param learned 识别到的，见 {@link CarState#learned}
     */
    static CarFile export(Context c, String name, JSONArray learned) throws IOException, JSONException {
        CarFile f = now(c);
        name = name.trim();
        if (name.length() == 0) throw new IOException("请填写车型");
        JSONObject speaker = new JSONObject().put("host", ChannelConfig.host()).put("port", ChannelConfig.port()).put("user", ChannelConfig.user()).put("device", ChannelConfig.device())
                .put("vol", ChannelConfig.hwVol()).put("frag", ChannelConfig.frag()).put("dir", ChannelConfig.shareDir()).put("wake", Outside.wakeMs).put("hd", ExtPlayer.hdWay).put("hiss", Outside.hiss)
                .put("locked", ChannelConfig.pass().length() > 0).put("ready", ChannelConfig.ready());
        String id = f.id.replaceFirst("(-[0-9a-f]{4})+$", "").replaceFirst("^(.{42}).*", "$1") + "-" + mark(PhoneLink.get(c).id() + name);
        return f.with(id, name, Integer.parseInt(new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date())), Build.MODEL, speaker, learned);
    }

    /** 四个字，拿来区分编号 */
    private static String mark(String s) throws IOException {
        CRC32 c = new CRC32();
        c.update(s.getBytes("UTF-8"));
        return String.format(Locale.US, "%04x", c.getValue() & 0xffff);
    }
}
