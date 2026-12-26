package com.car.talk.link;

import java.io.IOException;
import java.io.OutputStream;
import java.net.Socket;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 有时限的网络发送。系统自己的发送没有时限：对方断电了、卡死了，又没来得及说一声断开，
 * 发的这头会一直等下去，十几分钟甚至永远。这里到点就把连接关掉，发的那头马上收到异常，照断线处理。
 */
public final class Guard {
    private static final ScheduledThreadPoolExecutor CLOCK = new ScheduledThreadPoolExecutor(1, new ThreadFactory() {
        @Override public Thread newThread(Runnable r) {
            Thread t = new Thread(r, "send-guard");
            t.setDaemon(true);
            return t;
        }
    });
    static { CLOCK.setRemoveOnCancelPolicy(true); }

    private Guard() { }

    /** 把这一段交给系统发出去，ms 毫秒还交不出去就断开 */
    public static void write(final Socket s, OutputStream out, byte[] b, int off, int len, int ms) throws IOException {
        final AtomicBoolean cut = new AtomicBoolean();
        Future<?> f = CLOCK.schedule(new Runnable() {
            @Override public void run() { cut.set(true); try { s.close(); } catch (IOException ignore) { } }
        }, ms, TimeUnit.MILLISECONDS);
        try { out.write(b, off, len); }
        catch (IOException e) { throw cut.get() ? new IOException("对方一直没反应，连接断开了") : e; }
        finally { f.cancel(false); }
    }
}
