package com.car.talk.link;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * 一份滚动的记录，每行带时间，写满了丢最旧的。只写在本机。
 * 另开一个线程写，调用的线程不等磁盘；同一句反复来只记次数。
 */
public final class Journal {
    private static final int QUEUE = 4000;

    private final LinkedBlockingQueue<Line> q = new LinkedBlockingQueue<Line>(QUEUE);
    private final SimpleDateFormat day = new SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US);
    private final File dir;
    private final int each, keep;
    private OutputStream out;
    private long size;
    private String last = "";
    private long lastAt;
    private int more;

    /** 最多占 keep × each 字节 */
    public Journal(File dir, int each, int keep) {
        this.dir = dir;
        this.each = each;
        this.keep = keep;
        Thread t = new Thread(new Runnable() { @Override public void run() { work(); } }, "journal");
        t.setDaemon(true);
        t.start();
    }

    /** 积压太多就丢掉，不拖住别人 */
    public void put(long at, String text) { q.offer(new Line(at, text)); }
    public void put(String text) { put(System.currentTimeMillis(), text); }

    /** 等前面的都写进文件 */
    public void flush(long ms) {
        Line mark = new Line(0, null);
        try { if (q.offer(mark, ms, TimeUnit.MILLISECONDS)) mark.done.await(ms, TimeUnit.MILLISECONDS); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    /** 全部记录，从旧到新 */
    public void copy(OutputStream to) throws IOException {
        flush(1500);
        byte[] b = new byte[16384];
        for (int i = keep - 1; i >= 0; i--) {
            File f = file(i);
            if (!f.isFile()) continue;
            try (InputStream in = new FileInputStream(f)) { for (int n; (n = in.read(b)) > 0; ) to.write(b, 0, n); }
        }
    }

    /** 第几个文件，0 是正在写的 */
    File file(int i) { return new File(dir, i + ".txt"); }

    private static final class Line {
        final long at;
        final String text;
        final CountDownLatch done = new CountDownLatch(1);
        Line(long at, String text) { this.at = at; this.text = text; }
    }

    private void work() {
        while (true) {
            Line l;
            try { l = q.take(); } catch (InterruptedException e) { return; }
            try {
                if (l.text == null) { repeats(); if (out != null) out.flush(); }
                else if (l.text.equals(last)) { more++; lastAt = l.at; }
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
            file(keep - 1).delete();
            for (int i = keep - 1; i > 0; i--) file(i - 1).renameTo(file(i));
        }
        out = new FileOutputStream(file(0), true);
        size = file(0).length();
    }
}
