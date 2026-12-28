package com.car.talk;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * 车机同时有好几个局域网地址：热点一个、Wi-Fi 一个，还有一串是车里各个控制器之间用的，手机连不上。
 * 二维码只能写一个，所以从最像的排起；还是不对的话，界面上可以换下一个。只做判断，可以单独测试。
 */
final class Lan {
    private Lan() { }

    /** 网卡名和它的地址 */
    static final class Nic {
        final String name, ip;
        Nic(String name, String ip) { this.name = name == null ? "" : name.toLowerCase(java.util.Locale.US); this.ip = ip; }
        @Override public String toString() { return name + "=" + ip; }
    }

    /**
     * @param now 手机正连着的话，它是从车机的哪个地址连进来的；没有就是空
     * @param was 上一次连进来时用的是哪个
     * @return 地址，最像的在前，不重复
     */
    static List<String> order(final List<Nic> all, final String now, final String was) {
        List<Nic> l = new ArrayList<Nic>(all);
        Collections.sort(l, new Comparator<Nic>() {
            @Override public int compare(Nic a, Nic b) { return score(b, all, now, was) - score(a, all, now, was); }
        });
        List<String> r = new ArrayList<String>();
        for (Nic n : l) if (!r.contains(n.ip)) r.add(n.ip);
        return r;
    }

    private static int score(Nic n, List<Nic> all, String now, String was) {
        int s = n.ip.equals(now) ? 1000 : n.ip.equals(was) ? 500 : net(n.ip).equals(net(was)) ? 400 : 0;
        if (n.name.matches("(ap|swlan|softap|wlan|wigig|p2p).*")) s += 100;
        s += n.ip.startsWith("192.168.") ? 40 : n.ip.startsWith("10.") ? 20 : 0;
        /* 172.16.2.99、172.16.3.99、172.16.4.99……这样一串只差一段的，是车里自己用的 */
        int same = 0;
        for (Nic x : all) if (!x.ip.equals(n.ip) && twin(x.ip, n.ip)) same++;
        return same >= 2 ? s - 200 : s;
    }

    /** 前两段和最后一段一样，只有第三段不同 */
    private static boolean twin(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        return x.length == 4 && y.length == 4 && x[0].equals(y[0]) && x[1].equals(y[1]) && x[3].equals(y[3]) && !x[2].equals(y[2]);
    }

    private static String net(String ip) { int i = ip == null ? -1 : ip.lastIndexOf('.'); return i < 0 ? "?" : ip.substring(0, i); }
}
