package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;

import com.car.talk.link.Log;

import org.json.JSONObject;

/**
 * 车外通道参数的持久化层（SharedPreferences + 页面 JSON）。
 * 纯值本体在 ChannelConfig，这样 QnxClient 可以离线编译测试。
 */
public final class ChannelStore {
    private static final String TAG = "ChannelStore";
    private static final String SP = "cartalk";
    private static final String K_HOST = "qnx_host";
    private static final String K_PORT = "qnx_port";
    private static final String K_USER = "qnx_user";
    private static final String K_PASS = "qnx_pass";
    private static final String K_DEV  = "qnx_device";
    private static final String K_VOL  = "qnx_hw_vol";
    private static final String K_FRAG = "qnx_frag";
    private static final String K_DIR  = "qnx_dir";
    private static final String K_CAR  = "qnx_car";

    /** 这几项是这台车的接法，不是用户的喜好：恢复默认设置、紧急恢复原厂都留着，清掉了别的车型就再也连不上。改乱了有单独的「恢复默认」 */
    static final String[] KEYS = {K_HOST, K_PORT, K_USER, K_PASS, K_DEV, K_VOL, K_FRAG, K_DIR, K_CAR};

    private ChannelStore() { }

    /** 进程/界面启动时调用一次：把已保存的通道参数装进 ChannelConfig */
    public static void init(Context c) {
        if (c == null) return;
        SharedPreferences sp = c.getApplicationContext()
                .getSharedPreferences(SP, Context.MODE_PRIVATE);
        ChannelConfig.set(
                sp.getString(K_HOST, ChannelConfig.DEFAULT_HOST),
                sp.getInt(K_PORT, ChannelConfig.DEFAULT_PORT),
                sp.getString(K_USER, ChannelConfig.DEFAULT_USER),
                sp.getString(K_PASS, ""));
        ChannelConfig.setAudio(
                sp.getString(K_DEV, ChannelConfig.DEFAULT_DEVICE),
                sp.getInt(K_VOL, ChannelConfig.DEFAULT_HW_VOL),
                sp.getInt(K_FRAG, ChannelConfig.DEFAULT_FRAG),
                sp.getString(K_DIR, ChannelConfig.DEFAULT_SHARE_DIR),
                sp.getString(K_CAR, ChannelConfig.DEFAULT_CAR));
    }

    public static void save(Context c, String h, int p, String u, String pw) {
        saveFull(c, h, p, u, pw,
                ChannelConfig.device(), ChannelConfig.hwVol(),
                ChannelConfig.frag(), ChannelConfig.shareDir(), ChannelConfig.car());
    }

    public static void saveFull(Context c, String h, int p, String u, String pw,
                                String dev, int hwVol, int frag, String dir, String car) {
        boolean connChanged = !ChannelConfig.host().equals(h == null || h.trim().isEmpty() ? ChannelConfig.DEFAULT_HOST : h.trim())
                || ChannelConfig.port() != (p <= 0 || p > 65535 ? ChannelConfig.DEFAULT_PORT : p)
                || !ChannelConfig.user().equals(u == null || u.trim().isEmpty() ? ChannelConfig.DEFAULT_USER : u.trim())
                || !ChannelConfig.pass().equals(pw == null ? "" : pw);
        ChannelConfig.set(h, p, u, pw);
        ChannelConfig.setAudio(dev, hwVol, frag, dir, car);
        if (c != null) {
            c.getApplicationContext().getSharedPreferences(SP, Context.MODE_PRIVATE)
                    .edit()
                    .putString(K_HOST, ChannelConfig.host())
                    .putInt(K_PORT, ChannelConfig.port())
                    .putString(K_USER, ChannelConfig.user())
                    .putString(K_PASS, ChannelConfig.pass() == null ? "" : ChannelConfig.pass())
                    .putString(K_DEV, ChannelConfig.device())
                    .putInt(K_VOL, ChannelConfig.hwVol())
                    .putInt(K_FRAG, ChannelConfig.frag())
                    .putString(K_DIR, ChannelConfig.shareDir())
                    .putString(K_CAR, ChannelConfig.car())
                    .apply();
        }
        if (connChanged) LiveTalk.invalidatePool();
        Log.i(TAG, "通道已保存: " + ChannelConfig.address()
                + " user=" + ChannelConfig.user()
                + " wave=" + ChannelConfig.waveArgs()
                + " dir=" + ChannelConfig.shareDir()
                + " car=" + ChannelConfig.car());
    }

    public static void saveHwVol(Context c, int hwVol) {
        ChannelConfig.setHwVol(hwVol);
        if (c != null) {
            c.getApplicationContext().getSharedPreferences(SP, Context.MODE_PRIVATE)
                    .edit().putInt(K_VOL, ChannelConfig.hwVol()).apply();
        }
    }

    public static void reset(Context c) {
        ChannelConfig.resetDefaults();
        LiveTalk.invalidatePool();
        if (c != null) {
            SharedPreferences.Editor e = c.getApplicationContext().getSharedPreferences(SP, Context.MODE_PRIVATE).edit();
            for (String k : KEYS) e.remove(k);
            e.apply();
        }
        Log.i(TAG, "通道已恢复默认: " + ChannelConfig.address());
    }

    public static JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("host", ChannelConfig.host());
            o.put("port", ChannelConfig.port());
            o.put("user", ChannelConfig.user());
            o.put("has_pass", ChannelConfig.pass() != null && !ChannelConfig.pass().isEmpty());
            o.put("device", ChannelConfig.device());
            o.put("hw_vol", ChannelConfig.hwVol());
            o.put("frag", ChannelConfig.frag());
            o.put("share_dir", ChannelConfig.shareDir());
            o.put("car", ChannelConfig.car());
            o.put("wave_args", ChannelConfig.waveArgs());
            o.put("hint", ChannelConfig.hint());
            o.put("is_default", ChannelConfig.isDefault());
        } catch (Exception ignore) { }
        return o;
    }
}
