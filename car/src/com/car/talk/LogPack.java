package com.car.talk;

import android.content.Context;
import android.os.Environment;

import com.car.talk.link.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Comparator;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** 排查问题用的一包：现在的检查结果、最近几天的运行记录、识别信号时的记录。手机来取时才现做 */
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
            File[] all = new File(Environment.getExternalStorageDirectory(), "CarTalk").listFiles();
            if (all == null) all = new File[0];
            Arrays.sort(all, new Comparator<File>() {
                @Override public int compare(File a, File b) { return Long.compare(b.lastModified(), a.lastModified()); }
            });
            int n = 0;
            for (File s : all) {
                if (!s.getName().matches("signal_log_\\w+\\.txt") || n++ >= 3) continue;
                z.putNextEntry(new ZipEntry("车机/" + s.getName()));
                InputStream in = new FileInputStream(s);
                try { byte[] b = new byte[16384]; for (int k; (k = in.read(b)) > 0; ) z.write(b, 0, k); } finally { in.close(); }
            }
        } finally { z.close(); }
        return f;
    }
}
