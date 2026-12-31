package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;

import com.car.talk.link.Log;

import org.json.JSONException;
import org.json.JSONObject;

/** 车外通道参数存盘。值本身在 {@link ChannelConfig}，没改过的项用这款车的配置（{@link Cars}） */
public final class ChannelStore {
    private static final String TAG = "ChannelStore";
    private static final String K_HOST = "qnx_host", K_PORT = "qnx_port", K_USER = "qnx_user", K_PASS = "qnx_pass", K_DEV = "qnx_device", K_VOL = "qnx_hw_vol", K_FRAG = "qnx_frag", K_DIR = "qnx_dir";
    /** 没适配过的车，连上过车外系统 */
    static final String K_OK = "qnx_ok";

    /**
     * 这几项是这台车的接法，不是用户的喜好：恢复默认设置、紧急恢复原厂都留着，清掉了有的车就再也连不上。改乱了有单独的「恢复默认」。
     * qnx_car 是 1.9.0 以前存的，没有用处
     */
    static final String[] KEYS = {K_HOST, K_PORT, K_USER, K_PASS, K_DEV, K_VOL, K_FRAG, K_DIR, K_OK, "qnx_car", UsbSpeaker.K_WAY, UsbSpeaker.K_DEV};

    private ChannelStore() { }

    private static SharedPreferences prefs(Context c) { return c.getApplicationContext().getSharedPreferences("cartalk", Context.MODE_PRIVATE); }

    /** 软件启动时叫一次 */
    public static void init(Context c) {
        ChannelConfig.base(Cars.now(c));
        SharedPreferences sp = prefs(c);
        ChannelConfig.set(sp.getString(K_HOST, ""), sp.getInt(K_PORT, 0), sp.getString(K_USER, ""), sp.getString(K_PASS, ""));
        /* 声卡存成空的，是 1.9.1 的「原厂通用」存下的，跟着存的周期也是 0：都当没存过 */
        int frag = "".equals(sp.getString(K_DEV, null)) ? ChannelConfig.frag() : sp.getInt(K_FRAG, ChannelConfig.frag());
        ChannelConfig.setAudio(sp.getString(K_DEV, ""), sp.getInt(K_VOL, ChannelConfig.hwVol()), frag, sp.getString(K_DIR, ""));
        if (sp.getBoolean(K_OK, false) || !ChannelConfig.isDefault()) ChannelConfig.ready(true);
    }

    /** 存着的地址和 f 里写的不一样。没改就点了保存的，不算换过 */
    static boolean changed(SharedPreferences sp, CarFile f) {
        return !sp.getString(K_HOST, f.host).equals(f.host) || sp.getInt(K_PORT, f.port) != f.port || !sp.getString(K_USER, f.user).equals(f.user) || sp.getString(K_PASS, "").length() > 0;
    }

    /** 没适配过的车连上了车外系统：记下来，下次打开直接当适配好的用 */
    static void found(Context c) {
        prefs(c).edit().putBoolean(K_OK, true).apply();
        Log.i(TAG, "车外系统连上了: " + about());
    }

    public static void save(Context c, String host, int port, String user, String pass, String device, int frag, String dir) {
        String was = ChannelConfig.address() + ChannelConfig.user() + ChannelConfig.pass();
        ChannelConfig.set(host, port, user, pass);
        ChannelConfig.setAudio(device, ChannelConfig.hwVol(), frag, dir);
        if (!ChannelConfig.isDefault()) ChannelConfig.ready(true);
        prefs(c).edit().putString(K_HOST, ChannelConfig.host()).putInt(K_PORT, ChannelConfig.port()).putString(K_USER, ChannelConfig.user()).putString(K_PASS, ChannelConfig.pass())
                .putString(K_DEV, ChannelConfig.device()).putInt(K_VOL, ChannelConfig.hwVol()).putInt(K_FRAG, ChannelConfig.frag()).putString(K_DIR, ChannelConfig.shareDir()).apply();
        if (!was.equals(ChannelConfig.address() + ChannelConfig.user() + ChannelConfig.pass())) LiveTalk.invalidatePool();
        Log.i(TAG, "通道已保存: " + about());
    }

    public static void reset(Context c) {
        ChannelConfig.reset();
        LiveTalk.invalidatePool();
        SharedPreferences.Editor e = prefs(c).edit();
        for (String k : KEYS) e.remove(k);
        e.apply();
        Log.i(TAG, "通道已恢复默认: " + about());
    }

    private static String about() { return ChannelConfig.address() + " user=" + ChannelConfig.user() + " wave=" + ChannelConfig.waveArgs() + " dir=" + ChannelConfig.shareDir(); }

    public static JSONObject toJson() {
        try {
            return new JSONObject().put("host", ChannelConfig.host()).put("port", ChannelConfig.port()).put("user", ChannelConfig.user()).put("has_pass", ChannelConfig.pass().length() > 0)
                    .put("device", ChannelConfig.device()).put("hw_vol", ChannelConfig.hwVol()).put("frag", ChannelConfig.frag()).put("share_dir", ChannelConfig.shareDir())
                    .put("wave_args", ChannelConfig.waveArgs()).put("hint", ChannelConfig.hint()).put("is_default", ChannelConfig.isDefault());
        } catch (JSONException e) { return new JSONObject(); }
    }
}
