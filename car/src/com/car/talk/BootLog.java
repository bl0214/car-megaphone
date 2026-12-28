package com.car.talk;

import android.content.Context;
import android.os.SystemClock;

import com.car.talk.link.Log;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 锁久了车机会整个断电，再开门时一切从头启动，解锁那一下没人听得到。
 * 这里留两样东西，导出日志时一起带上：上次锁车以后车机又醒了多久，这次开机时车外系统先后打了些什么。
 * 解锁音还能不能更早响，要靠它们看。只读，每次开机一回。
 */
final class BootLog {
    private static final String TAG = "BootLog";
    /** 开机后先忙场景音，过这么久再去问 */
    private static final int WAIT_MS = 60000;
    private static final long BEAT_MS = 15000;

    private final File f;
    private long from, last;

    BootLog(Context c) { f = new File(c.getNoBackupFilesDir(), "awake"); }

    /** 每秒来一次。锁着又断了电，就隔一会儿记一笔「还醒着」 */
    void beat(boolean parked, long now) {
        if (!parked) {
            if (from != 0) f.delete();
            from = 0;
            return;
        }
        if (from == 0) from = now;
        else if (now - last < BEAT_MS) return;
        last = now;
        try (FileWriter w = new FileWriter(f)) { w.write(from + " " + now); }
        catch (IOException ignore) { }
    }

    /** 开机以后头一回跑起来 */
    void booted() {
        String s = "开机 " + SystemClock.elapsedRealtime() / 1000 + " 秒后跑起来了";
        try (BufferedReader r = new BufferedReader(new FileReader(f))) {
            String[] p = r.readLine().split(" ");
            long a = Long.parseLong(p[0]), b = Long.parseLong(p[1]);
            s += "。上次锁车是 " + new SimpleDateFormat("MM-dd HH:mm:ss", Locale.US).format(new Date(a)) + "，那以后车机又醒了 " + (b - a) / 1000 + " 秒";
        } catch (IOException | RuntimeException ignore) { }
        f.delete();
        Log.i(TAG, s);
        final String head = s;
        new Thread(new Runnable() { @Override public void run() { ask(head); } }, "boot-log").start();
    }

    private void ask(String head) {
        SystemClock.sleep(WAIT_MS);
        if (TalkHost.isSandbox()) return;
        BlackBox box = new BlackBox(BlackBox.BOOT, "开机记录");
        box.mark(head);
        try { LockLog.ask(box, 0, CarLog.BOOT_ASK); }
        catch (IOException e) { Log.w(TAG, "没记成: " + e.getMessage()); }
        finally { box.close(); }
    }
}
