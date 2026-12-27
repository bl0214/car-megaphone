package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.nio.charset.StandardCharsets;

/**
 * 让车外系统自己来取声音文件（车外那边用系统自带的 ftp 命令走 http 下载）。
 *
 * 比从终端一个字一个字传快得多，高清声音（48 kHz，每秒 96 KB）靠它才来得及。
 * 只在取的那几百毫秒里开一个端口：只听连着车外的那个地址，只认车外那台主机，路径随机。
 */
final class Feed {
    private static final String TAG = "Feed";
    /** 车外防火墙可能只放行部分端口，这一段在同门的长城车型上能用 */
    private static final int FIRST = 18200, LAST = 18211;

    private Feed() { }

    /** 把 data 存成车外的 remote。返回以后要自己核对内容；命令没回来会抛异常，那条连接就不能再用了 */
    static void send(QnxClient q, final byte[] data, String remote) throws IOException {
        InetAddress me = q.localAddress();
        final InetAddress it = q.peerAddress();
        if (me == null || it == null) throw new IOException("没有连上车外");
        final ServerSocket ss = open(me);
        final String path = "/" + Long.toHexString(new java.security.SecureRandom().nextLong()) + ".wav";
        Thread t = new Thread(new Runnable() {
            @Override public void run() { serve(ss, it, path, data); }
        }, "feed");
        t.start();
        try {
            /* 标准输入要接空：它会吃掉后面发给 shell 的命令 */
            q.run("ftp -o " + remote + " http://" + me.getHostAddress() + ":" + ss.getLocalPort() + path
                    + " </dev/null >/dev/null 2>&1", 3000 + data.length / 400);
        } finally {
            ss.close();
        }
    }

    private static ServerSocket open(InetAddress me) throws IOException {
        for (int p = FIRST; p <= LAST; p++) {
            ServerSocket s = new ServerSocket();
            try {
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(me, p), 4);
                return s;
            } catch (IOException e) {
                s.close();
            }
        }
        throw new IOException("端口都被占了");
    }

    private static void serve(ServerSocket ss, InetAddress peer, String path, byte[] data) {
        while (!ss.isClosed()) {
            Socket c = null;
            try {
                c = ss.accept();
                if (!peer.equals(c.getInetAddress())) continue;
                c.setSoTimeout(3000);
                String first = request(c.getInputStream());
                boolean head = first.startsWith("HEAD "), ok = (head || first.startsWith("GET ")) && first.contains(path + " ");
                OutputStream o = c.getOutputStream();
                o.write(((ok ? "HTTP/1.1 200 OK\r\nContent-Type: audio/wav\r\nContent-Length: " + data.length
                        : "HTTP/1.1 404 Not Found\r\nContent-Length: 0") + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                if (ok && !head) o.write(data);
                o.flush();
                c.shutdownOutput();
            } catch (SocketException e) {
                if (!ss.isClosed()) Log.w(TAG, "取文件中断: " + e.getMessage());
            } catch (IOException e) {
                Log.w(TAG, "取文件出错: " + e.getMessage());
            } finally {
                if (c != null) try { c.close(); } catch (IOException ignore) { }
            }
        }
    }

    /** 读完请求头，返回第一行 */
    private static String request(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        while (b.length() < 4096 && b.indexOf("\r\n\r\n") < 0) {
            int c = in.read();
            if (c < 0) break;
            b.append((char) c);
        }
        int e = b.indexOf("\r\n");
        return e < 0 ? "" : b.substring(0, e);
    }
}
