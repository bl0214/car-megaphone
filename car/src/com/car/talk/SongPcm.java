package com.car.talk;

import com.car.talk.link.Log;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;

/**
 * 一首歌的车外版（8kHz 单声道）。边解码边用：解出前几秒就能开始播，剩下的在后台继续。
 * 解好的结果留在缓存里，同一首歌第二次点立刻就能放。
 */
final class SongPcm implements MixTrack.Source {
    private static final String TAG = "SongPcm";
    static final int MAX_MS = 15 * 60 * 1000;
    private static final int KEEP = 40;

    private final File file, mark;
    private final String path;
    private final RandomAccessFile raf;
    private volatile int total, ready;
    private volatile boolean closed;
    private volatile String error;

    /** @param durMs 曲目时长；解码完成前用它估算总长度 */
    SongPcm(File cacheDir, String path, int durMs) throws IOException {
        this.path = path;
        File src = new File(path);
        if (!src.isFile()) throw new IOException("找不到这首歌的文件，可能 U 盘已拔出");
        File dir = new File(cacheDir, "song8k");
        dir.mkdirs();
        String key = Integer.toHexString(path.hashCode()) + "_" + src.length() + "_" + src.lastModified() / 1000;
        file = new File(dir, key + ".pcm");
        mark = new File(dir, key + ".ok");
        boolean cached = mark.isFile() && file.length() > 0;
        if (!cached) {
            mark.delete();
            file.delete();
            prune(dir);
        }
        raf = new RandomAccessFile(file, "rw");
        if (cached) {
            total = ready = (int) (file.length() & ~1L);
            mark.setLastModified(System.currentTimeMillis());
            return;
        }
        total = Math.max(2000, Math.min(MAX_MS, durMs)) * MixTrack.BYTES_PER_MS;
        Thread t = new Thread(new Runnable() {
            @Override public void run() { decode(); }
        }, "song-decode");
        t.setPriority(Thread.NORM_PRIORITY - 1);
        t.start();
    }

    @Override public int bytes() { return total; }
    @Override public int ready() { return ready; }
    String error() { return error; }

    @Override public void read(int off, byte[] dst, int dstOff, int len) throws IOException {
        int n = Math.min(len, ready - off);
        if (n <= 0) return;
        synchronized (raf) {
            if (closed) return;
            raf.seek(off);
            raf.readFully(dst, dstOff, n);
        }
    }

    void close() {
        closed = true;
        synchronized (raf) { try { raf.close(); } catch (IOException ignore) { } }
    }

    private void append(byte[] pcm) throws IOException {
        if (pcm.length == 0) return;
        synchronized (raf) {
            if (closed) return;
            raf.seek(ready);
            raf.write(pcm);
            int now = ready + pcm.length;
            if (now > total) total = now;
            ready = now;
        }
    }

    private void decode() {
        long t0 = System.currentTimeMillis();
        try {
            AudioDecoder.stream(path, LiveTalk.SAMPLE_RATE, true, new AudioDecoder.Sink() {
                @Override public boolean put(byte[] p) throws IOException {
                    append(p);
                    return !closed && ready <= MAX_MS * MixTrack.BYTES_PER_MS;
                }
            });
            if (closed) return;
            if (ready < 1600) throw new IOException("这个文件里没有声音");
            total = ready;
            if (!mark.createNewFile()) mark.setLastModified(System.currentTimeMillis());
            Log.w(TAG, "解码完成 " + ready / 16000 + "s 用时 " + (System.currentTimeMillis() - t0) + "ms");
        } catch (Throwable e) {
            if (closed) return;
            error = e.getMessage() == null ? "这首歌解不出声音" : e.getMessage();
            Log.w(TAG, path + " 解码失败: " + e);
            total = Math.max(ready, 2);
        }
    }

    /** 只留最近用过的几十首 */
    private static void prune(File dir) {
        File[] fs = dir.listFiles(new java.io.FilenameFilter() {
            @Override public boolean accept(File d, String n) { return n.endsWith(".pcm"); }
        });
        if (fs == null || fs.length < KEEP) return;
        java.util.Arrays.sort(fs, new java.util.Comparator<File>() {
            @Override public int compare(File a, File b) { return Long.compare(when(a), when(b)); }
        });
        for (int i = 0; i <= fs.length - KEEP; i++) {
            fs[i].delete();
            markOf(fs[i]).delete();
        }
    }

    private static File markOf(File pcm) { return new File(pcm.getPath().replaceAll("\\.pcm$", ".ok")); }
    private static long when(File pcm) { return Math.max(pcm.lastModified(), markOf(pcm).lastModified()); }
}
