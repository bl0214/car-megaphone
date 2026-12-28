package com.car.talk;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Environment;

import com.car.talk.link.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.regex.Pattern;

/**
 * 把原厂锁车音文件换回去。
 *
 * 1.2.26 会改写车外系统里的原厂锁车音文件，改之前在本机留了备份。现在的锁车音由本软件自己播，
 * 不再碰原厂文件，这里只负责把备份放回原处；没有备份说明没改过，设置里也就不出现这一项。
 * 放回去以后不重启车外系统（会连带别的显示和声音），下次启动车辆自然用上。
 */
final class FactorySound {
    private static final String TAG = "FactorySound", DONE = "factory_back";
    private static final String NOBO = "/etc/nobo_audio/";
    /** 备份文件名、车外原来的位置 */
    private static final String[][] FILES = {
            {"Shut_mono.orig.wav", NOBO + "sound/chargeShut/Shut_mono.wav"},
            {"s_shut_mono_49.orig.bin", NOBO + "avas/sound_type_49/bin/s_shut_mono.bin"},
            {"s_shut_mono_50.orig.bin", NOBO + "avas/sound_type_50/bin/s_shut_mono.bin"},
    };

    private final Context app;
    private final SharedPreferences sp;
    private boolean busy;
    private String msg = "";

    FactorySound(Context c, SharedPreferences p) { app = c; sp = p; }

    /** 设置页要显示的内容；不需要换回时返回 null */
    synchronized JSONObject state() throws JSONException {
        if (msg.length() == 0) {
            if (sp.getBoolean(DONE, false)) return null;
            boolean any = false;
            for (String[] f : FILES) any |= backup(f[0]) != null;
            if (!any) return null;
        }
        return new JSONObject().put("busy", busy).put("msg", msg);
    }

    void restore() {
        synchronized (this) {
            if (busy) return;
            busy = true;
            msg = "正在换回…";
        }
        new Thread(new Runnable() {
            @Override public void run() {
                String r;
                QnxClient q = new QnxClient();
                try {
                    q.connect();
                    q.drainInput();
                    r = swap(q);
                } catch (Exception e) {
                    r = "没换成：" + (e.getMessage() == null ? e.toString() : e.getMessage());
                } finally { q.close(); }
                Log.w(TAG, r);
                synchronized (FactorySound.this) { busy = false; msg = r; }
            }
        }, "factory-sound").start();
    }

    /** 紧急恢复时用，换完才返回。@return 做成了什么；没换过原厂的文件就是空 */
    String now(QnxClient q) throws IOException {
        if (sp.getBoolean(DONE, false)) return "";
        for (String[] f : FILES) if (backup(f[0]) != null) return swap(q);
        return "";
    }

    private String swap(QnxClient q) throws IOException {
        int n = putBack(q);
        sp.edit().putBoolean(DONE, true).commit();
        return n == 0 ? "车里没有这个文件，不用换" : "已经换回原厂的，下次启动车辆后生效";
    }

    private int putBack(QnxClient q) throws IOException {
        int n = 0;
        String tmp = ChannelConfig.shareDir() + "ct_factory.bin";
        for (String[] f : FILES) {
            byte[] b = backup(f[0]);
            /* 车里本来没有的文件绝不新建 */
            if (b == null || !q.run("[ -f " + f[1] + " ] && echo CT\"\"HAS_", 3000).contains("CTHAS_")) continue;
            if (n == 0) q.run("mount -uw /", 5000);
            q.writeBlocks(b, tmp, -1, Math.max(6000, b.length / 8));
            if (!same(q, tmp, b)) throw new IOException("传到车外时出错，原来的文件没有动，请再试一次");
            q.run("cp -f " + tmp + " " + f[1] + "; sync", 8000);
            if (!same(q, f[1], b)) throw new IOException("写入后核对不一致，请再试一次");
            n++;
        }
        q.run("rm -f " + tmp, 3000);
        return n;
    }

    private static boolean same(QnxClient q, String path, byte[] b) throws IOException {
        return Pattern.compile("(^|\\s)" + QnxClient.posixCksum(b) + "\\s+" + b.length + "\\s")
                .matcher(q.run("cksum " + path, 6000)).find();
    }

    /** 读出一份内容完好的备份：先找软件自己的目录，再找存储卡（重装过软件的话只剩那里有） */
    private byte[] backup(String name) {
        File[] dirs = {new File(app.getFilesDir(), "lockchime"),
                new File(Environment.getExternalStorageDirectory(), "CarTalk/backup"), app.getExternalFilesDir("backup")};
        boolean wav = name.endsWith(".wav");
        for (File d : dirs) {
            File f = d == null ? null : new File(d, name);
            if (f == null || !f.isFile() || f.length() < 1000 || f.length() > 4 << 20) continue;
            byte[] b = new byte[(int) f.length()];
            try {
                DataInputStream in = new DataInputStream(new FileInputStream(f));
                try { in.readFully(b); } finally { in.close(); }
            } catch (IOException e) {
                continue;
            }
            if (new String(b, 0, 4, java.nio.charset.StandardCharsets.ISO_8859_1).equals(wav ? "RIFF" : "qspb")) return b;
        }
        return null;
    }
}
