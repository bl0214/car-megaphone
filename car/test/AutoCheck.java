package com.car.talk;

import com.car.talk.link.Net;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.io.StringReader;
import java.net.ProtocolException;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** 自动播放：几点放哪一条、到没到地点、电台和播客的目录怎么读。不上网 */
public class AutoCheck {
    static void check(boolean ok, String what) { PureCheck.check(ok, what); }

    public static void main(String[] a) throws Exception {
        rules();
        places();
        lists(new JSONObject(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8")));
        shows();
        net();
        System.out.println(PureCheck.fails == 0 ? "全部通过" : PureCheck.fails + " 项失败");
        System.exit(PureCheck.fails == 0 ? 0 : 1);
    }

    /** 安卓 9 的网络缓冲会被系统播放器弄坏，见 Net */
    static void net() throws Exception {
        System.out.println("--- 网络缓冲坏了，重来");
        final int[] n = {0};
        check(Net.run(new Net.Job<String>() { @Override public String run() throws IOException { if (++n[0] < 4) throw new ArrayIndexOutOfBoundsException(8192); return "好"; } }).equals("好") && n[0] == 4, "坏了三块，第四次就好");
        n[0] = 0;
        check(why(new Net.Job<String>() { @Override public String run() throws IOException { n[0]++; throw new ProtocolException("看不懂"); } }).equals("网络出错，请重试") && n[0] == 9, "一直坏，说明一下，不会没完没了");
        n[0] = 0;
        check(why(new Net.Job<String>() { @Override public String run() throws IOException { n[0]++; throw new IOException("连不上"); } }).equals("连不上") && n[0] == 1, "真的连不上，不重来");
    }
    static String why(Net.Job<String> j) { try { return Net.run(j); } catch (IOException e) { return e.getMessage(); } }

    static JSONObject item(String id, Object... kv) throws Exception {
        JSONObject o = new JSONObject().put("id", id).put("on", true).put("when", "start").put("what", "radio").put("src", "id:zgzs").put("name", id);
        for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
        return o;
    }
    static AutoRule rule(String id, Object... kv) throws Exception { return AutoRule.of(item(id, kv)); }
    static String bad(String id, Object... kv) throws Exception {
        try { rule(id, kv); return "收下了"; } catch (IOException e) { return e.getMessage(); }
    }
    static String ids(List<AutoRule> l) {
        StringBuilder b = new StringBuilder();
        for (AutoRule r : l) b.append(r.id).append(' ');
        return b.toString().trim();
    }

    static void rules() throws Exception {
        System.out.println("--- 自动播放：什么时候放");
        AutoRule am = rule("am", "days", 31, "from", 300, "to", 600), night = rule("night", "days", 1 << 4, "from", 1320, "to", 120), all = rule("all");
        check(am.time(0, 300) && am.time(4, 599) && !am.time(4, 600) && !am.time(5, 400) && !am.time(0, 299), "工作日 5 点到 10 点：周末不放，到点就不放");
        check(night.time(4, 1330) && night.time(5, 60) && !night.time(4, 60) && !night.time(5, 1330) && !night.time(5, 120), "周五 22 点到 2 点：周六的后半夜算，周五的后半夜不算");
        check(all.time(6, 0) && all.time(3, 1439), "没选时间就是全天");
        List<AutoRule> l = Arrays.asList(rule("off", "on", false), rule("say", "what", "sound", "src", "say:off"), am, rule("pod", "what", "pod", "src", "https://a.b/c.xml"), rule("ding", "what", "sound", "src", "chime:a.ogg"));
        check(ids(AutoRule.pick(l, 1, 400)).equals("say ding am") && ids(AutoRule.pick(l, 6, 400)).equals("say ding pod"), "短的声音都放，电台和播客只放排在前面的一条，放在后面");
        AutoRule back = AutoRule.of(rule("x", "when", "place", "lat", 39.9, "lng", 116.4, "r", 100, "place", "公司", "min", 60).json());
        check(back.when.equals("place") && back.lat == 39.9 && back.lng == 116.4 && back.r == 100 && back.place.equals("公司") && back.min == 60 && all.json().toString().indexOf("lat") < 0, "存下来再读，一样");
        check(bad("a", "src", "").contains("还没有选") && bad("a", "src", "http://a.b/c").contains("https") && bad("a", "src", "file:///etc/hosts").contains("地址") && bad("a", "what", "sound", "src", "https://a.b/c").contains("地址")
                && bad("a", "when", "place").contains("还没有选地点") && bad("../a").contains("不对"), "少了东西、地址不对的不收，说明原因");
        check(!rule("a", "out", true).out && rule("a", "what", "sound", "src", "say:off", "out", true).out, "电台和播客不能放到车外");
        check(rule("a", "min", -1).min == 0 && rule("a", "what", "pod", "min", -1).min == -1, "只有播客能选「一期」");
        JSONArray many = new JSONArray().put("坏的").put(item("好的的")).put(item("ok1"));
        for (int i = 0; i < 20; i++) many.put(item("m" + i));
        check(AutoRule.list(many.toString()).size() == AutoRule.MOST && AutoRule.list(many.toString()).get(0).id.equals("ok1") && AutoRule.list("不是 JSON").isEmpty(), "存着的里面有坏的就跳过，最多 " + AutoRule.MOST + " 条");
    }

    static void places() throws Exception {
        System.out.println("--- 自动播放：到没到地点");
        check(Math.abs(AutoRule.far(39.9, 116.4, 39.9, 116.4117) - 998) < 5 && AutoRule.far(39.9, 116.4, 39.9, 116.4) == 0, "两点相距多少米");
        double m = 1 / 111195.0;                     // 往北一米是多少度
        List<AutoRule> l = Arrays.asList(rule("work", "when", "place", "lat", 39.9, "lng", 116.4, "r", 300), rule("up"));
        AutoRule.Near n = new AutoRule.Near();
        check(n.move(l, 39.9, 116.4, 10, 0).isEmpty(), "一开始就停在那里，不算到");
        check(n.move(l, 39.9 + 380 * m, 116.4, 10, 1000).isEmpty() && n.move(l, 39.9 + 290 * m, 116.4, 10, 2000).isEmpty(), "在边上来回晃，不算离开过");
        check(n.move(l, 39.9 + 2000 * m, 116.4, 10, 3000).isEmpty() && ids(n.move(l, 39.9 + 250 * m, 116.4, 10, 4000)).equals("work"), "走远了再回来，算到了");
        check(n.move(l, 39.9 + 100 * m, 116.4, 10, 5000).isEmpty(), "已经到了，不会一直报");
        n.move(l, 39.9 + 2000 * m, 116.4, 10, 6000);
        check(n.move(l, 39.9, 116.4, 10, 7000).isEmpty(), "半小时内又回来，不再算");
        n.move(l, 39.9 + 2000 * m, 116.4, 10, 8000);
        check(ids(n.move(l, 39.9, 116.4, 10, 4000 + AutoRule.AGAIN)).equals("work"), "过了半小时，再算");
        AutoRule.Near o = new AutoRule.Near();
        o.move(l, 39.95, 116.4, 10, 0);
        check(o.move(l, 39.9, 116.4, 900, 1000).isEmpty() && ids(o.move(l, 39.9, 116.4, 20, 2000)).equals("work"), "定位误差太大的不看");
        List<AutoRule> moved = Arrays.asList(rule("work", "when", "place", "lat", 39.95, "lng", 116.4, "r", 300));
        check(o.move(moved, 39.95, 116.4, 10, 3000).isEmpty(), "刚把地点改成现在的位置，不算到");
    }

    static void lists(JSONObject book) throws Exception {
        System.out.println("--- 自动播放：自带的电台和播客");
        List<String> bad = new ArrayList<String>();
        for (String kind : new String[]{"radio", "pod"}) {
            JSONArray a = Radio.list(book, kind);
            if (a.length() != book.getJSONArray(kind).length() || a.length() < 5) bad.add(kind + " 少了");
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                List<String> u = Radio.urls(book, o.getString("src"));
                if (u.isEmpty() || u.size() != book.getJSONArray(kind).getJSONObject(i).getJSONArray("urls").length() || o.getString("note").isEmpty()) bad.add(o.toString());
                if (!rule("a", "what", kind, "src", o.getString("src")).src.equals(o.getString("src"))) bad.add(o.toString());
            }
        }
        check(bad.isEmpty() && book.getInt("rev") > 20261200, "单子里每一条都有名字、说明和 https 地址 " + bad);
        check(Radio.urls(book, "https://a.b/c").equals(Arrays.asList("https://a.b/c")) && Radio.urls(book, "id:nothing").isEmpty(), "自己填的地址照用；单子里删掉的，找不到地址");

        String st = "[{\"name\":\" 北京交通广播 \",\"url\":\"http://x/1\",\"url_resolved\":\"https://a.b/1.m3u8\",\"state\":\"Beijing\"},{\"name\":\"北京交通广播\",\"url\":\"https://a.b/2\"},{\"name\":\"没加密\",\"url\":\"http://a.b/3\"},{\"name\":\"\",\"url\":\"https://a.b/4\"},{\"name\":\"B\",\"url\":\"https://a.b/5\",\"country\":\"China\"}]";
        JSONArray s = Radio.stations(st);
        check(s.length() == 2 && s.getJSONObject(0).getString("src").equals("https://a.b/1.m3u8") && s.getJSONObject(0).getString("name").equals("北京交通广播") && s.getJSONObject(1).getString("note").equals("中国"), "搜到的电台：同名的留一个，没加密的不要");
        String pod = "{\"results\":[{\"collectionName\":\"旧的\",\"artistName\":\"甲\",\"feedUrl\":\"https://a.b/old\",\"releaseDate\":\"2025-01-01T00:00:00Z\"},{\"collectionName\":\"没有订阅地址\"},{\"collectionName\":\"新的\",\"artistName\":\"乙\",\"feedUrl\":\"http://a.b/new\",\"releaseDate\":\"2026-12-28T00:00:00Z\"}]}";
        JSONArray p = Radio.shows(pod);
        check(p.length() == 2 && p.getJSONObject(0).getString("name").equals("新的") && p.getJSONObject(0).getString("src").equals("https://a.b/new") && p.getJSONObject(0).getString("note").equals("乙，更新到 2026-12-28"), "搜到的播客：最近更新的在前");
        String why = "";
        try { Radio.stations("<html>"); } catch (IOException e) { why = e.getMessage(); }
        check(why.contains("读取失败"), "目录回来的不对，说明原因");
    }

    static String ep(int n, String day) { return "<item><title><![CDATA[第 " + n + " 期 &amp; 完]]></title><enclosure length=\"1\" type=\"audio/mpeg\" url=\"http://a.b/" + n + ".mp3?x=1&amp;y=2\"/><pubDate>" + day + "</pubDate></item>"; }

    static void shows() throws Exception {
        System.out.println("--- 自动播放：播客放哪一期");
        String head = "<?xml version=\"1.0\"?><rss><channel><title>早&#26032;&#x95FB;</title><image><title>别的</title></image>";
        Radio.Show s = Radio.rss(new StringReader(head + ep(3, "Mon, 28 Dec 2026 23:00:00 GMT") + "<item><title>没有声音</title></item>" + ep(2, "Sun, 27 Dec 2026 23:00:00 +0800") + ep(1, "Sat, 26 Dec 2026 07:00:00 GMT") + "</channel></rss>"));
        check(s.name.equals("早新闻") && s.list.size() == 3 && s.list.get(0).name.equals("第 3 期 & 完") && s.list.get(0).url.equals("https://a.b/3.mp3?x=1&y=2"), "读得出名字和每一期，没有声音的跳过");
        s = Radio.rss(new StringReader(head + ep(1, "Sat, 26 Dec 2026 07:00:00 GMT") + ep(2, "Sun, 27 Dec 2026 23:00:00 +0800") + ep(3, "Mon, 28 Dec 2026 23:00:00 GMT")));
        check(s.list.get(0).url.contains("/3.mp3"), "旧的排在前面的，也找得到最新一期");
        StringBuilder big = new StringBuilder(head);
        for (int i = 400; i > 0; i--) big.append(ep(i, String.format("%02d %s 2026 07:00:00 GMT", i % 28 + 1, i > 200 ? "Dec" : "Jan")));
        final int[] got = new int[1];
        s = Radio.rss(new StringReader(big.toString()) { @Override public int read(char[] c, int o, int n) throws IOException { int k = super.read(c, o, Math.min(n, 4000)); got[0] += Math.max(0, k); return k; } });
        check(s.list.size() == 30 && got[0] < big.length() / 3, "几百期的不用全读完，读了 " + got[0] * 100 / big.length() + "%");
        List<Radio.Episode> l = Arrays.asList(new Radio.Episode("c", "", 3), new Radio.Episode("b", "", 2), new Radio.Episode("a", "", 1));
        check(Radio.pick(l, new ArrayList<String>()).url.equals("c") && Radio.pick(l, Arrays.asList("c")).url.equals("b") && Radio.pick(l, Arrays.asList("a", "b", "c")).url.equals("c"), "先放没听过的里面最新的，都听过了放最新的");
    }
}
