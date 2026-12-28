package com.car.talk;

import android.os.Environment;

import com.car.talk.link.AppVersion;
import com.car.talk.link.Log;
import com.car.talk.link.Mind;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * 黑匣子：识别信号、试车、刚开机、车门锁动了的时候，把车外系统的日志（去掉刷屏的）一行行原样存成文件，
 * 中间插上提示过什么、认出了什么。认不出信号时全靠它分析，所以不改写、不归类，只抹掉蓝牙地址、车架号。
 */
final class BlackBox {
    /** 识别信号、试车、刚开机、车门锁动了一下 */
    static final String LEARN = "signal_log_", TRIAL = "car_log_", BOOT = "boot_log_", LOCK = "lock_log_";
    private static final long MAX = 3 << 20;
    private static final int KEEP = 5;

    private final SimpleDateFormat clock = new SimpleDateFormat("HH:mm:ss.SSS", Locale.US);
    private Writer out;
    private long size;
    private File file;
    private int count;

    BlackBox(String kind, String title) {
        try {
            File dir = dir();
            dir.mkdirs();
            List<File> old = list(kind);
            for (int i = KEEP - 1; i < old.size(); i++) old.get(i).delete();
            file = new File(dir, kind + new SimpleDateFormat("MMdd_HHmmss", Locale.US).format(new Date()) + ".txt");
            out = new BufferedWriter(new OutputStreamWriter(new FileOutputStream(file), "UTF-8"));
            mark(title + "，车外喊话 " + AppVersion.TEXT + "，系统 " + android.os.Build.DISPLAY + "，" + new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date()));
        } catch (IOException e) {
            Log.w("BlackBox", "记录存不了: " + e);
            close();
        }
    }

    /** 车外系统的一行日志 */
    synchronized void line(String s) {
        if (SignalMatch.spam(s) || size > MAX) return;
        count++;
        /* 进程名后面补了一长串空格对齐，压掉，省一半地方 */
        put(s.replaceAll(" {2,}", " "));
        if (size > MAX) mark("记满了，后面的不记了");
    }

    /** 我们自己的一句话，前面带 ## 和现在的时间 */
    synchronized void mark(String s) {
        put("## " + clock.format(new Date()) + " " + s);
        try { if (out != null) out.flush(); } catch (IOException ignore) { }
    }

    private void put(String s) {
        if (out == null) return;
        s = Mind.noId(s);
        try {
            out.write(s);
            out.write('\n');
            size += s.length() + 1;
        } catch (IOException e) { close(); }
    }

    synchronized int count() { return count; }
    synchronized String path() { return file == null ? "" : file.getAbsolutePath(); }

    synchronized void close() {
        try { if (out != null) out.close(); } catch (IOException ignore) { }
        out = null;
    }

    private static File dir() { return new File(Environment.getExternalStorageDirectory(), "CarTalk"); }

    /** 存着的记录，新的在前 */
    static List<File> list(final String kind) {
        File[] all = dir().listFiles();
        List<File> l = new ArrayList<File>();
        if (all != null) for (File f : Arrays.asList(all)) if (f.getName().matches(kind + "\\w+\\.txt")) l.add(f);
        Collections.sort(l, new Comparator<File>() {
            @Override public int compare(File a, File b) { return Long.compare(b.lastModified(), a.lastModified()); }
        });
        return l;
    }
}
