package com.car.talk;

import android.content.Context;

import com.car.talk.link.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** 排查问题用的一包：现在的检查结果、最近几天的运行记录、识别信号和试车时的黑匣子、信号记忆库。手机来取时才现做 */
final class LogPack {
    private LogPack() { }

    /** 要十来秒，车外系统要一条条问 */
    static synchronized File make(Context c) throws IOException {
        File f = new File(c.getCacheDir(), "logs.zip");
        ZipOutputStream z = new ZipOutputStream(new FileOutputStream(f));
        try {
            z.putNextEntry(new ZipEntry("车机/检查结果.txt"));
            z.write(Diag.text(c).getBytes("UTF-8"));
            z.putNextEntry(new ZipEntry("车机/运行记录.txt"));
            Log.copy(z);
            z.putNextEntry(new ZipEntry("车机/信号记忆库.json"));
            z.write(Scenes.get(c).book().text().getBytes("UTF-8"));
            List<File> all = new ArrayList<File>(BlackBox.list(BlackBox.LEARN));
            all.addAll(BlackBox.list(BlackBox.TRIAL));
            for (File s : all) {
                z.putNextEntry(new ZipEntry("车机/" + s.getName()));
                InputStream in = new FileInputStream(s);
                try { byte[] b = new byte[16384]; for (int k; (k = in.read(b)) > 0; ) z.write(b, 0, k); } finally { in.close(); }
            }
        } finally { z.close(); }
        return f;
    }
}
