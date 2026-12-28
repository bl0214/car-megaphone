package com.car.talk;

import android.os.SystemClock;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.Calendar;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 车门锁每动一下，不管响没响，把那前后车外系统打的有关的几行存下来，导出日志时一起带上。
 * 充电、开后备厢时锁怎么变，没有人录过；认错了一次，靠它就查得出是哪个信号。
 * 通电、断电时也记一回和充电有关的：插没插枪还没有现成的信号，要靠它找。只读，每次一两条命令。
 */
final class LockLog {
    private static final String TAG = "LockLog";
    /** 等这么久再去问，前后的都有了；太久以前的不要；一次运行最多记这么多回 */
    private static final int WAIT_MS = 4000, YOUNG_MS = 15000, MOST = 60;

    private BlackBox box;
    private int count;
    private final AtomicBoolean busy = new AtomicBoolean();

    /** @param what 认成了什么、响没响 */
    void happened(String what) { keep(what, true); }
    /** 通电了、断电了 */
    void power(String what) { keep(what, false); }

    private void keep(final String what, final boolean lock) {
        if (TalkHost.isSandbox() || !busy.compareAndSet(false, true)) return;
        if (count++ >= MOST) return;                   // 不放开 busy：以后都不记了
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    SystemClock.sleep(WAIT_MS);
                    if (box == null) box = new BlackBox(BlackBox.LOCK, "车门锁");
                    box.mark(what);
                    if (lock) ask(box, YOUNG_MS, CarLog.LOCK_ASK);
                    box.mark("和充电有关的");
                    ask(box, 0, CarLog.CHARGE_ASK);
                    box.mark("完");
                } catch (IOException e) {
                    Log.w(TAG, "没记成: " + e.getMessage());
                } finally { busy.set(false); }
            }
        }, "lock-log").start();
    }

    /** 问车外系统几句，原样记进黑匣子。@param young 只要这么久（毫秒）以内打的，0 = 都要 */
    static void ask(BlackBox box, long young, String... cmds) throws IOException {
        QnxClient q = new QnxClient();
        try {
            q.connect();
            for (String cmd : cmds) {
                String out = q.run(cmd, 20000);
                Calendar c = Calendar.getInstance();
                long day = ((c.get(Calendar.HOUR_OF_DAY) * 60L + c.get(Calendar.MINUTE)) * 60 + c.get(Calendar.SECOND)) * 1000 + c.get(Calendar.MILLISECOND);
                for (String l : out.split("[\r\n]+")) {
                    l = l.trim();
                    if (l.length() == 0 || l.contains("CT\"\"") || l.contains("slog2info")) continue;
                    if (young == 0 || CarLog.age(l, day) <= young) box.line(l);
                }
            }
        } finally { q.close(); }
    }
}
