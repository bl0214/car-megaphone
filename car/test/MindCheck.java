package com.car.talk;

import com.car.talk.link.Book;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * 信号记忆库、识别时问 AI 的检查，用真的 JSON 库。和 AI 服务说话的那一半在 AiCheck。
 * 用法: java -cp <classes>;<android-json> com.car.talk.MindCheck book|ask <车机端目录>
 */
public class MindCheck {
    static int fails = 0;

    static void check(boolean ok, String what) {
        System.out.println((ok ? "  通过  " : "  失败  ") + what);
        if (!ok) fails++;
    }

    public static void main(String[] a) throws Exception {
        if (a[0].equals("book")) book(a[1]);
        if (a[0].equals("ask")) ask();
        System.out.println(fails == 0 ? "全部通过" : fails + " 项失败");
        System.exit(fails == 0 ? 0 : 1);
    }

    static JSONObject row(String topic, String key, String on, String off) throws Exception {
        return new JSONObject().put("topic", topic).put("key", key).put("on", on).put("off", off).put("car", "甲").put("from", "learn");
    }
    static String keys(List<JSONObject> l) {
        StringBuilder b = new StringBuilder();
        for (JSONObject o : l) b.append(b.length() > 0 ? " " : "").append(o.optString("key"));
        return b.toString();
    }
    static JSONObject at(JSONObject o, long at) throws Exception { return o.put("at", at); }

    // ---------------------------------------------------------------- 信号记忆库

    /** 2026-12-27 实车日志里的原话，自带的信号得认得出这些。中间是读数，还有那一刻是 on 还是 off：锁车时车门锁是 1 */
    private static final String[][] REAL = {
            {"lock", "1", "on", "Dec 27 14:09:01.500             avasSvr.1749122                 slog      0  [signalAdapter][1662]BCM3_DoorLockSts value:1"},
            {"power", "0", "on", "Dec 27 14:09:01.500             avasSvr.1749122                 slog      0  [signalAdapter][1032]PEPS2_SysPowerMod value:0"},
            {"power", "2", "off", "Dec 27 14:09:01.500             avasSvr.1749122                 slog      0  [signalAdapter][1032]PEPS2_SysPowerMod value:2"},
            {"left", "1", "on", "Dec 27 14:09:01.500             avasSvr.1749122                 slog      0  [signalAdapter][68]R_PBOX1_LTurnLmpSts_R_PBox value:1"},
            {"right", "0", "off", "Dec 27 14:09:01.500             avasSvr.1749122                 slog      0  [signalAdapter][75]R_PBOX1_RTurnLmpSts_R_PBox value:0"},
            {"belt", "3", "off", "Dec 27 14:09:01.500             HMI.11634                 HMI       0  [WarningPageCtr.cpp][364] doorWarn=1 seatWarn=1 m_doorWarn=1 m_seatWarn=0 value=3"},
            {"belt", "1", "on", "Dec 27 14:09:01.500             HMI.11634                 HMI       0  [WarningPageCtr.cpp][364] doorWarn=0 seatWarn=1 m_doorWarn=0 m_seatWarn=1 value=1"},
            {"door", "1", "on", "Dec 27 14:09:01.500             HMI.11634                 HMI       0  [WarningPageCtr.cpp][364] doorWarn=1 seatWarn=0 m_doorWarn=1 m_seatWarn=1 value=3"},
    };

    static void book(String car) throws Exception {
        System.out.println("== 信号记忆库");
        File dir = Files.createTempDirectory("ctbook").toFile(), f = new File(dir, "a/signals.json"), copy = new File(dir, "sd/signals.json");
        Book b = new Book(f, copy);
        String k1 = "log:avasSvr slog # Lock:#@1", k2 = "log:HMI HMI # lock cur=#@1", k3 = "prop:16200b02:1";
        b.put(row("lock", k1, "2", "1"));
        b.put(row("lock", k2, "1", "0").put("car", "乙"));
        b.put(row("lock", k3, "true", "false").put("car", "乙"));
        b.put(row("belt", k2, "1", "0"));
        b.hit("lock", k3);
        b.hit("lock", k3);
        check(keys(b.of("lock", "甲")).equals(k1 + " " + k3 + " " + k2), "同一种信号：这台车机上确认过的排前面，再按触发过的次数");
        check(keys(b.of("lock", "乙")).equals(k3 + " " + k2 + " " + k1), "换一台车机，顺序跟着换");
        b.mark("lock", k1, "bad");
        check(keys(b.of("lock", "甲")).equals(k3 + " " + k2) && b.about("lock").size() == 3 && b.get("lock", k1).optString("state").equals("bad"), "试过不对的不再拿来用，但是记着");
        b.put(row("lock", k1, "3", "1"));
        check(b.get("lock", k1).optString("state").isEmpty() && b.get("lock", k1).optString("on").equals("3"), "又识别到它，就改回好的，用新的值");
        int rev = b.rev();
        b.put(row("lock", "随便写的", "1", "0"));
        b.put(row("LOCK;", k1, "1", "0"));
        b.put(row("lock", k1.replace("Lock", new String(new char[500]).replace('\0', 'x')), "1", "0"));
        b.mark("lock", "没有这一条", "bad");
        b.hit("lock", "没有这一条");
        check(b.rev() == rev && b.about("lock").size() == 3, "写法不对的、没有的都不理会");

        Book again = new Book(f, copy);
        check(again.json().toString().equals(b.json().toString()) && again.json().length() == 4, "重新打开还在");
        check(f.delete() && new Book(f, copy).json().length() == 4, "主文件没了，从存储卡上那份找回来");
        Files.write(f.toPath(), "{坏了".getBytes("UTF-8"));
        check(new Book(f, copy).json().length() == 4 && new Book(f, null).json().length() == 4, "主文件坏了，也用存储卡上那份，顺便把主文件补好");
        Files.write(f.toPath(), "{坏了".getBytes("UTF-8"));
        Files.write(copy.toPath(), new byte[0]);
        check(new Book(f, copy).json().length() == 0, "两份都坏了就从头开始，不会打不开");

        /* 车机和手机各一份，合到一起 */
        Book p = new Book(new File(dir, "phone.json"), null), c = new Book(new File(dir, "car.json"), null);
        c.merge(new JSONArray().put(at(row("lock", k1, "2", "1"), 100).put("n", 5)).put(at(row("belt", k2, "1", "0"), 100)));
        p.merge(new JSONArray().put(at(row("lock", k1, "9", "1"), 50).put("n", 7)).put(at(row("door", k3, "1", "0"), 80)).put(at(row("belt", k2, "1", "0"), 200).put("state", "gone")));
        check(c.merge(p.json()) && p.merge(c.json()), "两边互相带来新的");
        check(c.get("lock", k1).optString("on").equals("2") && c.get("lock", k1).optInt("n") == 7 && c.get("door", k3) != null && c.of("belt", "甲").isEmpty() && c.about("belt").isEmpty(), "同一条以后定的为准，次数取多的，删掉的两边都没了");
        check(!c.merge(p.json()) && !p.merge(c.json()) && same(c, p), "再合一遍就没有变化了，两边一样");
        JSONArray many = new JSONArray();
        for (int i = 0; i < 400; i++) many.put(at(row("door", "log:x y door " + "abcdefghij".charAt(i % 10) + "abcdefghij".charAt(i / 10 % 10) + "abcdefghij".charAt(i / 100) + ":#@0", "1", "0"), 1000 + i).put("state", i % 4 == 0 ? "gone" : ""));
        c.merge(many);
        check(c.json().length() == 300 && c.get("lock", k1) != null | c.about("door").size() >= 290, "最多留 300 条，先扔删掉的记号：剩 " + c.json().length() + "，好的 " + c.about("door").size());

        /* 软件自带的 */
        JSONArray seeds = CarFile.read(new String(Files.readAllBytes(Paths.get(car, "assets/cars/tank400-hi4t-2024.json")), "UTF-8")).seeds(true);
        Book s = new Book(new File(dir, "seed.json"), null);
        s.seed(seeds);
        check(s.json().length() == seeds.length() && s.of("power", "noch sa8155_v35_p02").size() == 1, "自带的 " + seeds.length() + " 条都放进去了，写法都合规矩");
        String bad = "";
        List<String> seen = new ArrayList<String>();
        for (int i = 0; i < seeds.length(); i++) {
            JSONObject o = seeds.getJSONObject(i);
            if (Topic.of(o.getString("topic")) == null || o.optString("on").isEmpty() || o.optString("off").isEmpty() || o.optString("car").isEmpty() || !Arrays.asList("built", "seed").contains(o.optString("from"))) bad += "缺东西 " + o + "\n";
            for (String[] r : REAL) {
                if (!r[0].equals(o.getString("topic"))) continue;
                String v = SignalMatch.logValue(o.getString("key"), SignalMatch.splitLog(r[3]));
                if (!r[1].equals(v) || !v.equals(o.getString(r[2]))) bad += r[3] + " → " + v + "\n";
                seen.add(r[0]);
            }
        }
        check(bad.isEmpty() && seen.size() == REAL.length, "自带的每一条都对得上实车日志里的原话" + (bad.isEmpty() ? "" : "：\n" + bad));
        rev = s.rev();
        s.seed(seeds);
        check(s.rev() == rev, "每次打开都放一遍，没变就不动");
        String kp = seeds.getJSONObject(3).getString("key");
        s.hit("power", kp);
        s.seed(new JSONArray().put(new JSONObject(seeds.getJSONObject(3).toString()).put("on", "7")));
        check(s.get("power", kp).optString("on").equals("7") && s.get("power", kp).optInt("n") == 1, "自带的改了就跟着改，次数留着");
        s.seed(seeds);
        s.mark("power", kp, "bad");
        s.seed(seeds);
        check(s.get("power", kp).optString("state").equals("bad"), "用户说过不对的，不会被自带的盖回来");

        /* 自带的写反了，后来改正：1.8.0 头一次发的那版，锁车和解锁就是反的 */
        String kl = seeds.getJSONObject(0).getString("key");
        JSONArray wrong = new JSONArray().put(new JSONObject(seeds.getJSONObject(0).toString()).put("on", "2").put("off", "1"));
        Book x = new Book(new File(dir, "old car.json"), null), y = new Book(new File(dir, "old phone.json"), null);
        x.seed(wrong);
        x.hit("lock", kl);
        y.merge(x.json());
        x.mark("lock", kl, "bad");
        y.merge(x.json());
        x.seed(seeds);
        JSONObject now = x.get("lock", kl);
        check(now.optString("on").equals("1") && now.optString("off").equals(seeds.getJSONObject(0).getString("off")) && now.optString("state").isEmpty() && now.optInt("n") == 1, "自带的读数改正了，照着错的标的「不对」就不算了");
        check(!x.merge(y.json()) && y.merge(x.json()) && y.get("lock", kl).optString("on").equals("1") && y.get("lock", kl).optString("state").isEmpty(), "手机上旧的那份不会带回来，还会跟着换成新的");
        rev = x.rev();
        x.seed(seeds);
        x.put(row("lock", kl, "2", "1"));
        x.seed(seeds);
        check(x.rev() == rev + 1 && x.get("lock", kl).optString("on").equals("2"), "用户自己识别出来的，自带的不去改");
    }

    // ---------------------------------------------------------------- 识别时问 AI

    private static final long[] CUE = {12000, 22000, 32000, 42000, 52000};

    static void ask() throws Exception {
        System.out.println("== 识别时问 AI");
        List<SignalMatch.Ev> e = new ArrayList<SignalMatch.Ev>();
        for (int w = 0; w < 4; w++) {
            e.add(new SignalMatch.Ev(CUE[w] + 2000, "log:body slog # BCM#_VehLckSt value:#", "3," + (w % 2 == 0 ? 6 : 4)));
            e.add(new SignalMatch.Ev(CUE[w] + 2300, "log:audio slog # mute #", String.valueOf(w % 2 == 0 ? 1 : 0)));
        }
        e.add(new SignalMatch.Ev(26000, "log:x slog # door misc #", "5"));
        e.add(new SignalMatch.Ev(29000, "log:x slog # door misc #", "8"));
        for (int i = 0; i < 2; i++) e.add(new SignalMatch.Ev(27000 + i * 1000, "log:y slog # door from someone@example.com #", "/sdcard/Music/song" + i + ".mp3"));
        SignalAsk q = new SignalAsk(Topic.of("lock"), e, CUE, 0, null);
        List<JSONObject> known = new ArrayList<JSONObject>();
        known.add(row("lock", "log:old lock:#@0", "1", "0"));
        known.add(row("lock", "log:wrong:#@0", "1", "0").put("state", "bad"));
        JSONArray m = q.messages(known);
        String s = m.getJSONObject(1).getString("content");
        check(m.length() == 2 && m.getJSONObject(0).getString("role").equals("system") && !q.empty() && s.contains("12.0 秒锁车，22.0 秒解锁，32.0 秒锁车，42.0 秒解锁，52.0 秒结束")
                && s.contains("BCM#_VehLckSt value:#@1 | 14.0=6 24.0=4 34.0=6 44.0=4") && s.contains("以前确认过是它：log:old lock:#@0") && s.contains("以前试过，不对：log:wrong:#@0"), "问的话里有提示的时刻、每个信号什么时候变成多少、以前的经验");
        check(s.contains("log:y slog # door from （邮箱）") && !s.contains("someone") && !s.contains("song"), "日志里夹着的邮箱、文件名抹掉了再发");
        int lck = Integer.parseInt(s.replaceAll("(?s).*\n(\\d+) \\| log:body.*", "$1")), misc = Integer.parseInt(s.replaceAll("(?s).*\n(\\d+) \\| log:x.*", "$1"));
        List<SignalMatch.Hit> h = q.read("好的，结果是：\n```json\n{\"pick\":[{\"id\":" + lck + ",\"on\":\"6\",\"off\":\"4\",\"why\":\"LckSt 就是锁的状态\"},{\"id\":99,\"on\":\"1\",\"off\":\"0\"}],\"say\":\"找到了\"}\n```");
        check(h.size() == 1 && h.get(0).key.contains("VehLckSt") && h.get(0).on.equals("6") && h.get(0).off.equals("4") && h.get(0).why.contains("LckSt") && q.say.equals("找到了"), "看得懂它的回答，外面裹着别的字也行，编号不对的不要");
        h = q.read("{\"pick\":[{\"id\":" + lck + ",\"on\":\"4\",\"off\":\"6\"},{\"id\":" + misc + ",\"on\":\"5\",\"off\":\"8\"},{\"id\":" + misc + ",\"on\":\"7\",\"off\":\"8\"}]}");
        check(h.size() == 2 && h.get(0).on.equals("6") && h.get(0).off.equals("4") && h.get(1).on.equals("5") && h.get(1).why.length() > 0, "两个值说反了，照记录改正；记录里没出现过的值不认");
        check(q.read("{\"pick\":[],\"say\":\"都不像\"}").isEmpty() && q.say.equals("都不像"), "它说都不像，就是没有");
        check(q.read("{\"pick\":[{\"id\":" + misc + ",\"on\":\"7\",\"off\":\"9\"}],\"say\":\"找到了\"}").isEmpty() && q.say.contains("不符"), "它说找到了，记录里却没有这回事：说清楚没有用上");
        List<SignalMatch.Ev> gun = new ArrayList<SignalMatch.Ev>();
        gun.add(new SignalMatch.Ev(23700, "log:bcmd bcmd # [chrg][#]ChrgGunConnSts value:#", "7,8,3"));
        gun.add(new SignalMatch.Ev(41800, "log:bcmd bcmd # [chrg][#]ChrgGunConnSts value:#", "7,8,0"));
        SignalAsk g = new SignalAsk(Topic.of("charge"), gun, new long[]{20100, 39800, 58900, 79000, 99400}, 0, null);
        h = g.read("{\"pick\":[{\"id\":1,\"on\":\"0\",\"off\":\"3\"}],\"say\":\"找到了\"}");
        check(h.size() == 1 && h.get(0).on.equals("3") && h.get(0).off.equals("0") && g.say.equals("找到了"), "只做了一遍的也能挑，两个值说反了照先后改正");
        check(q.read("我觉得是第三个").isEmpty() && q.say.contains("格式不对") && q.read("").isEmpty() && q.read("}{").isEmpty() && q.read("{\"pick\":\"x\"}").isEmpty(), "没按要求回答的，不会出错");

        e.clear();
        e.add(new SignalMatch.Ev(0, "log:ev slog # BMS#_XSt value:#", "2,634"));
        e.add(new SignalMatch.Ev(0, "log:hmi slog # page #", "63"));
        q = new SignalAsk(Topic.of("low"), e, new long[5], 63, null);
        s = q.messages(new ArrayList<JSONObject>()).getJSONObject(1).getString("content");
        int bms = Integer.parseInt(s.replaceAll("(?s).*\n(\\d+) \\| log:ev.*", "$1"));
        h = q.read("{\"pick\":[{\"id\":" + bms + ",\"why\":\"BMS 是电池\"}],\"say\":\"这个是\"}");
        check(s.contains("电量 63%") && !s.contains("\"on\"") && h.size() == 1 && h.get(0).scale == 0.1 && SignalMatch.percent("587", h.get(0).scale) == 59, "找电量：给出仪表上的数，挑回来再换算一遍核对");
        check(new SignalAsk(Topic.of("lock"), new ArrayList<SignalMatch.Ev>(), CUE, 0, null).empty(), "什么都没记到就不用问了");
    }

    private static boolean same(Book a, Book b) throws Exception {
        if (a.json().length() != b.json().length()) return false;
        for (int i = 0; i < a.json().length(); i++) {
            JSONObject x = a.json().getJSONObject(i), y = b.get(x.optString("topic"), x.optString("key"));
            for (String k : new String[]{"on", "off", "at", "n", "state", "car", "from"}) if (y == null || !x.optString(k).equals(y.optString(k))) return false;
        }
        return true;
    }
}
