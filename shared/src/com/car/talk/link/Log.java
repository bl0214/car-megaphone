package com.car.talk.link;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * 运行记录。用法和 android.util.Log 一样，另外在软件自己的目录里留一份，「导出日志」时用。
 *
 * 车机上开不了 USB 调试，问题又常常是「昨天锁车那一下没响」，所以要在本机留得住几天。
 * 只写在本机，不会自己发到任何地方。最多占 4 × 512 KB，写满了丢最旧的。
 * 另开一个线程写，喊话的线程不等磁盘。
 */
public final class Log {
    private static final int EACH = 512 * 1024, KEEP = 4, QUEUE = 4000;
    private static volatile Writer writer;

    private Log() { }

    public static int d(String tag, String msg) { put('D', tag, msg); return android.util.Log.d(tag, msg); }
    public static int i(String tag, String msg) { put('I', tag, msg); return android.util.Log.i(tag, msg); }
    public static int w(String tag, String msg) { put('W', tag, msg); return android.util.Log.w(tag, msg); }
    public static int e(String tag, String msg) { put('E', tag, msg); return android.util.Log.e(tag, msg); }

    private static void put(char level, String tag, String msg) {
        Writer w = writer;
        if (w != null) w.q.offer(new Line(System.currentTimeMillis(), level + " " + tag + ": " + msg));      // 积压太多就丢掉，不拖住别人
    }

    /** 软件一启动就调。hello = 开头那一行，写明是哪一版、什么机器 */
    public static synchronized void open(File dir, String hello) {
        if (writer != null) return;
        start(dir, EACH);
        i("Log", hello);
        final Thread.UncaughtExceptionHandler old = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread t, Throwable e) {
                StringWriter s = new StringWriter();
                e.printStackTrace(new PrintWriter(s));
                put('E', "闪退", "线程 " + t.getName() + "\n" + s);
                flush(800);
                if (old != null) old.uncaughtException(t, e);
            }
        });
    }

    /** 平时由 open 调；自检时直接指定目录 */
    public static void start(File dir, int each) {
        Writer w = new Writer(dir, each);
        w.setDaemon(true);
        w.start();
        writer = w;
    }

    /** 等前面的都写进文件 */
    public static void flush(long ms) {
        Writer w = writer;
        if (w == null) return;
        Line mark = new Line(0, null);
        try { if (w.q.offer(mark, ms, TimeUnit.MILLISECONDS)) mark.done.await(ms, TimeUnit.MILLISECONDS); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    /** 全部记录，从旧到新 */
    public static void copy(OutputStream out) throws IOException {
        flush(1500);
        Writer w = writer;
        if (w == null) return;
        byte[] b = new byte[16384];
        for (int i = KEEP - 1; i >= 0; i--) {
            File f = w.file(i);
            if (!f.isFile()) continue;
            InputStream in = new FileInputStream(f);
            try { for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n); } finally { in.close(); }
        }
    }

    private static final class Line {
        final long at;
        final String text;
        final CountDownLatch done = new CountDownLatch(1);
        Line(long at, String text) { this.at = at; this.text = text; }
    }

    private static final class Writer extends Thread {
        final LinkedBlockingQueue<Line> q = new LinkedBlockingQueue<Line>(QUEUE);
        private final SimpleDateFormat day = new SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US);
        private final File dir;
        private final int each;
        private OutputStream out;
        private long size;
        private String last = "";
        private long lastAt;
        private int more;

        Writer(File dir, int each) { super("log"); this.dir = dir; this.each = each; }

        File file(int i) { return new File(dir, i + ".txt"); }

        @Override public void run() {
            while (true) {
                Line l;
                try { l = q.take(); } catch (InterruptedException e) { return; }
                try {
                    if (l.text == null) { repeats(); if (out != null) out.flush(); }
                    else if (l.text.equals(last)) { more++; lastAt = l.at; }          // 同一句反复来，只数次数
                    else { repeats(); last = l.text; write(l.at, l.text); }
                } catch (IOException e) {
                    try { if (out != null) out.close(); } catch (IOException ignore) { }
                    out = null;                 // 存储满了之类：这几行不要了，下一行再试着打开
                }
                l.done.countDown();
            }
        }

        private void repeats() throws IOException {
            if (more == 0) return;
            int n = more;
            more = 0;
            last = "";
            write(lastAt, "  上一句又出现了 " + n + " 次");
        }

        private void write(long at, String text) throws IOException {
            if (out == null || size > each) roll();
            byte[] b = (day.format(new Date(at)) + " " + text + "\n").getBytes("UTF-8");
            out.write(b);
            size += b.length;
        }

        private void roll() throws IOException {
            if (out != null) out.close();
            out = null;
            dir.mkdirs();
            if (file(0).length() > each) {
                file(KEEP - 1).delete();
                for (int i = KEEP - 1; i > 0; i--) file(i - 1).renameTo(file(i));
            }
            out = new FileOutputStream(file(0), true);
            size = file(0).length();
        }
    }
}
