package com.car.talk.phone;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.RouteInfo;

import com.car.talk.link.Log;
import com.car.talk.link.Wire;

import org.json.JSONObject;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * 在局域网里找车机。手机连着车机的热点、车机连着手机的热点、两边在同一个 Wi-Fi，三种都要找得到：
 *   1. 喊一声（UDP 广播），车机会应；同时直接敲上次的地址和网关（车机开热点时网关就是车机）；
 *   2. 有的热点不转发广播，还没找到就把同网段的地址挨个敲一遍。
 *
 * 车机热点往往上不了网，这时手机默认走流量，不把连接绑到 Wi-Fi 上就到不了车机。
 */
final class Finder {
    private static final String TAG = "Finder";

    static final class Car {
        String id = "", name = "", host = "";
        int port = Wire.TCP;
        boolean known;
        String key() { return id.length() > 0 ? id : host + ":" + port; }
    }

    /** 手机所在的一个网络。net 为空 = 手机自己开的热点，不用绑 */
    private static final class Lan {
        Network net;
        InetAddress me, gate;
        int bits;
        boolean has(InetAddress a) {
            byte[] x = a.getAddress(), y = me.getAddress();
            if (x.length != y.length) return false;
            for (int i = 0; i < bits; i++) if ((x[i / 8] >> 7 - i % 8 & 1) != (y[i / 8] >> 7 - i % 8 & 1)) return false;
            return true;
        }
        InetAddress cast() throws IOException {
            byte[] b = me.getAddress();
            for (int i = bits; i < 32; i++) b[i / 8] |= 1 << 7 - i % 8;
            return InetAddress.getByAddress(b);
        }
    }

    interface Found { void on(Car c); }

    private Finder() { }

    private static List<Lan> lans(Context c) {
        List<Lan> r = new ArrayList<Lan>();
        ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
        try {
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities k = cm.getNetworkCapabilities(n);
                LinkProperties p = cm.getLinkProperties(n);
                if (k == null || p == null || k.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) || k.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue;
                for (LinkAddress a : p.getLinkAddresses()) {
                    if (!(a.getAddress() instanceof Inet4Address) || a.getAddress().isLoopbackAddress()) continue;
                    Lan l = new Lan();
                    l.net = n;
                    l.me = a.getAddress();
                    l.bits = a.getPrefixLength();
                    for (RouteInfo x : p.getRoutes()) if (x.isDefaultRoute() && x.getGateway() instanceof Inet4Address && !x.getGateway().isAnyLocalAddress()) l.gate = x.getGateway();
                    r.add(l);
                }
            }
        } catch (Exception e) { Log.w(TAG, "看不到网络: " + e); }
        try {
            for (NetworkInterface i : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                /* 移动网络的网卡名各家不同，都不是对外能连的局域网 */
                if (!i.isUp() || i.isLoopback() || i.isPointToPoint() || i.getName().matches("(rmnet|ccmni|pdp|tun|ppp|clat|v4-|dummy|seth).*")) continue;
                for (InterfaceAddress a : i.getInterfaceAddresses()) {
                    if (!(a.getAddress() instanceof Inet4Address) || !a.getAddress().isSiteLocalAddress()) continue;
                    boolean seen = false;
                    for (Lan l : r) seen |= l.me.equals(a.getAddress());
                    if (seen) continue;
                    Lan l = new Lan();
                    l.me = a.getAddress();
                    l.bits = a.getNetworkPrefixLength();
                    r.add(l);
                }
            }
        } catch (Exception e) { Log.w(TAG, "看不到网卡: " + e); }
        return r;
    }

    /** 手机有没有在任何局域网里 */
    static boolean anyLan(Context c) { return !lans(c).isEmpty(); }

    /** 连过去。先走那个网络，不行再按系统默认的路走（开着 VPN 的手机有时不让绑） */
    static Socket dial(Context c, String host, int port, int ms) throws IOException {
        InetAddress to = InetAddress.getByName(host);
        IOException last = null;
        for (Lan l : lans(c)) {
            if (l.net == null || !l.has(to)) continue;
            Socket s = new Socket();
            try {
                l.net.bindSocket(s);
                s.connect(new InetSocketAddress(to, port), ms);
                return s;
            } catch (IOException e) {
                last = e;
                s.close();
                if (e instanceof SocketTimeoutException) throw e;
            }
        }
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(to, port), ms);
            return s;
        } catch (IOException e) {
            s.close();
            throw last == null ? e : last;
        }
    }

    /** K 歌话筒的声音走 UDP，也要从通车机的那个网络出去。路由器认得这个标记的，会先送它 */
    static DatagramSocket fast(Context c, String host) throws IOException {
        InetAddress to = InetAddress.getByName(host);
        DatagramSocket s = new DatagramSocket();
        for (Lan l : lans(c)) {
            if (l.net == null || !l.has(to)) continue;
            try { l.net.bindSocket(s); break; } catch (IOException e) { Log.w(TAG, "UDP 绑不到这个网络: " + e); }
        }
        try { s.setTrafficClass(0xB8); } catch (IOException ignore) { }
        return s;
    }

    /**
     * 找一轮，最多四五秒。每找到一个就回调一次；认识的那台一找到就提前结束。
     * @param known 配对过的车
     */
    static List<Car> search(final Context c, final List<Car> known, final Found cb) {
        final List<Lan> lans = lans(c);
        final Map<String, Car> got = Collections.synchronizedMap(new LinkedHashMap<String, Car>());
        final CountDownLatch hit = new CountDownLatch(1);
        final Found put = new Found() {
            @Override public void on(Car x) {
                for (Car k : known) if (x.id.length() > 0 ? k.id.equals(x.id) : k.host.equals(x.host) && k.port == x.port) {
                    x.known = true;
                    if (x.id.length() == 0) { x.id = k.id; x.name = k.name; }
                }
                synchronized (got) {
                    for (Car o : got.values()) if (o.host.equals(x.host) && o.port == x.port && (o.id.length() > 0 || x.id.length() == 0)) return;
                    for (java.util.Iterator<Car> i = got.values().iterator(); i.hasNext(); ) { Car o = i.next(); if (o.host.equals(x.host) && o.id.length() == 0) i.remove(); }
                    got.put(x.key(), x);
                }
                cb.on(x);
                if (x.known) hit.countDown();
            }
        };
        final ExecutorService pool = Executors.newCachedThreadPool();
        try {
            final List<InetAddress> doors = new ArrayList<InetAddress>();
            for (final Car k : known) pool.execute(new Runnable() { @Override public void run() { knock(c, k.host, k.port, 1500, put); } });
            for (final Lan l : lans) {
                if (l.gate != null) doors.add(l.gate);
                pool.execute(new Runnable() { @Override public void run() { shout(l, l.gate, 1500, put); } });
                if (l.gate != null) pool.execute(new Runnable() { @Override public void run() { knock(c, l.gate.getHostAddress(), Wire.TCP, 1000, put); } });
            }
            if (hit.await(1600, TimeUnit.MILLISECONDS) || !got.isEmpty()) return new ArrayList<Car>(got.values());
            /* 挨个敲：只敲自己所在的那 254 个地址 */
            final ExecutorService many = Executors.newFixedThreadPool(48);
            for (final Lan l : lans) {
                if (l.bits < 16) continue;
                final byte[] b = l.me.getAddress();
                for (int i = 1; i < 255; i++) {
                    if ((b[3] & 255) == i) continue;
                    final String host = (b[0] & 255) + "." + (b[1] & 255) + "." + (b[2] & 255) + "." + i;
                    if (!l.has(InetAddress.getByName(host))) continue;
                    many.execute(new Runnable() { @Override public void run() {
                        if (hit.getCount() > 0 && knock(c, host, Wire.TCP, 400, put)) shout(l, address(host), 500, put);
                    } });
                }
            }
            many.shutdown();
            for (int i = 0; i < 40 && !many.isTerminated() && hit.getCount() > 0; i++) many.awaitTermination(100, TimeUnit.MILLISECONDS);
            many.shutdownNow();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException e) {
            Log.w(TAG, "找车出错: " + e);
        } finally { pool.shutdown(); }
        synchronized (got) { return new ArrayList<Car>(got.values()); }
    }

    private static InetAddress address(String host) {
        try { return InetAddress.getByName(host); } catch (IOException e) { return null; }
    }

    /** 敲一个地址，开着门就算找到 */
    private static boolean knock(Context c, String host, int port, int ms, Found cb) {
        try { dial(c, host, port, ms).close(); }
        catch (Exception e) { return false; }
        Car x = new Car();
        x.host = host;
        x.port = port;
        cb.on(x);
        return true;
    }

    /** 在一个网络里喊三声，听谁应 */
    private static void shout(Lan l, InetAddress also, int ms, Found cb) {
        DatagramSocket s = null;
        try {
            s = new DatagramSocket(0, l.me);
            s.setBroadcast(true);
            if (l.net != null) try { l.net.bindSocket(s); } catch (IOException ignore) { }
            s.setSoTimeout(150);
            byte[] ask = "cartalk?".getBytes("UTF-8"), b = new byte[512];
            long t0 = System.currentTimeMillis(), next = 0;
            int left = 3;
            while (System.currentTimeMillis() - t0 < ms) {
                if (left > 0 && System.currentTimeMillis() - t0 >= next) {
                    left--;
                    next += 350;
                    for (InetAddress to : new InetAddress[]{l.bits < 31 ? l.cast() : null, InetAddress.getByName("255.255.255.255"), also}) {
                        if (to != null) try { s.send(new DatagramPacket(ask, ask.length, to, Wire.UDP)); } catch (IOException ignore) { }
                    }
                }
                DatagramPacket p = new DatagramPacket(b, b.length);
                try { s.receive(p); } catch (SocketTimeoutException e) { continue; }
                String r = new String(p.getData(), 0, p.getLength(), "UTF-8");
                if (!r.startsWith("cartalk!")) continue;
                JSONObject o = new JSONObject(r.substring(8));
                Car x = new Car();
                x.id = o.optString("id");
                x.name = o.optString("name");
                x.host = p.getAddress().getHostAddress();
                x.port = o.optInt("port", Wire.TCP);
                if (x.id.length() > 0) cb.on(x);
            }
        } catch (Exception e) {
            Log.w(TAG, "喊车出错: " + e);
        } finally { if (s != null) s.close(); }
    }
}
