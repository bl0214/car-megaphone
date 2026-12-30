package com.car.talk;

import org.json.*;

import java.io.IOException;
import java.nio.file.*;
import java.util.*;

/** 车型配置：读得懂、挡得住写坏的、导出再导入一样、换一款车照样认。用法: FileCheck <仓库目录> */
public class FileCheck {
    static int fails = 0;

    static void check(boolean ok, String what) {
        System.out.println((ok ? "  通过  " : "  失败  ") + what);
        if (!ok) fails++;
    }
    static String text(Path p) throws IOException { return new String(Files.readAllBytes(p), "UTF-8"); }

    public static void main(String[] a) throws Exception {
        Path root = Paths.get(a[0]).toAbsolutePath().normalize();
        String tank = text(root.resolve("car/assets/cars/tank400-hi4t-2024.json")), stock = text(root.resolve("car/assets/cars/stock.json"));
        CarFile raw = CarFile.read(text(root.resolve("car/assets/cars/tank300-2025.json")));
        built(CarFile.read(tank), CarFile.read(stock));
        ready(CarFile.read(tank), raw, CarFile.read(stock));
        CarFile five = CarFile.read(text(root.resolve("car/assets/cars/tank500-2023-2024.json")));
        check(five.fits("noch sa8155_v35_p03") && !five.fits("noch sa8155_v35_p02") && !five.fits("TANK")
                && !five.ready && five.locked && five.rules.isEmpty() && same(five, CarFile.read(five.json().toString())), "坦克 500 的试配模板不借用 400 的信号");
        check(QnxClient.asksForAuth("Password for example: ") && QnxClient.asksForAuth("password:") && !QnxClient.asksForAuth("password expired")
                && !QnxClient.asksForAuth("No password for example\nok:") && !QnxClient.asksForAuth("login:"), "识别认证提示，不误判普通文字");
        check("hit".equals(AuthScan.verdict(AuthScan.Try.OK, false)) && "locked".equals(AuthScan.verdict(AuthScan.Try.LOCKED, false))
                && "busy".equals(AuthScan.verdict(AuthScan.Try.BUSY, false)) && AuthScan.verdict(AuthScan.Try.WRONG, false) == null
                && "locked".equals(AuthScan.verdict(AuthScan.Try.DOWN, true)) && "down".equals(AuthScan.verdict(AuthScan.Try.DOWN, false)),
                "试密码：先前到过登录又连不上算疑似锁，一开始就连不上只是地址问题");
        check(AuthScan.locked("Maximum number of login attempts exceeded") && AuthScan.locked("account is locked") && AuthScan.locked("请稍后再试")
                && !AuthScan.locked("Login incorrect") && !AuthScan.locked("login:"), "只把锁定字样当锁定，密码错不算");
        check(AuthScan.CANDS.length == 4 && AuthScan.CANDS[0][0].isEmpty()
                && !java.util.Arrays.deepToString(AuthScan.CANDS).toUpperCase().contains("VIN"), "候选是写死的小清单，不含隐私");
        check(HeadUnit.exterior("BUS16_AVAS") && HeadUnit.exterior("bus_exterior_output") && !HeadUnit.exterior("BUS08_CHIME_TTS")
                && !HeadUnit.exterior("BUS00_MEDIA") && !HeadUnit.exterior("external") && !HeadUnit.exterior("NAVAS"), "只将明确的车外音频总线列为候选");
        ChannelConfig.record(ChannelConfig.Result.AUTH, 42);
        check(ChannelConfig.needsAuth() && ChannelConfig.history().contains("42 ms"), "需要认证时暂停后台重试");
        ChannelConfig.reset();
        check(!ChannelConfig.needsAuth() && !ChannelConfig.history().contains("认证"), "更换设置后清除旧状态");
        unit();
        lines();
        logs(CarFile.read(tank), CarFile.read(stock));
        trace();
        settings();
        other();
        bad(tank);
        fuzz(tank);
        export(CarFile.read(tank), CarFile.read(stock));
        shop(root);
        System.out.println(fails == 0 ? "全部通过" : fails + " 项失败");
        System.exit(fails == 0 ? 0 : 1);
    }

    static boolean same(CarFile a, CarFile b) { return a.json().toString().equals(b.json().toString()) && a.sources.equals(b.sources) && Arrays.equals(a.past, b.past); }

    static void built(CarFile t, CarFile s) throws Exception {
        System.out.println("== 自带的两份");
        check(t.id.equals(CarFile.FIRST) && t.brief.equals("坦克 400") && t.fits("noch sa8155_v35_p02") && !t.fits("别的") && t.rev > 20261200, "坦克 400：" + t.name + "，" + t.rules.size() + " 条规则");
        check(t.host.equals("193.18.1.200") && t.port == 23 && t.user.equals("root") && t.device.equals("0:4") && t.vol == 100 && t.frag == 768 && t.dir.equals("/usr/nfs_share/common/") && t.wake == 1000 && t.wheel == 1005 && !t.locked, "连接参数和以前写在代码里的一样");
        check(t.ask == LockRule.ASK && t.flash == LockRule.FLASH && t.dark == 1200 && t.hazard == 2500, "快慢也一样");
        check(t.sources.equals("avasSvr,HMI,WARNING,PRO,GAUGE") && t.also.equals("CLST"), "要听的程序：" + t.sources + "，只拿来看的：" + t.also);
        check(t.past[0].equals("DoorLockSts|SysPowerMod|TGS_LEVER|lock cur=|AntitheftSts|OBC_ConnectSts|DoorSts|TrunkSts|65578") && t.past[1].equals("TurnLmpSts|AVAS-OTHER|seatWarn="), "旧日志里找的词：" + t.past[0] + " 和 " + t.past[1]);
        check(t.knows().toString().equals("[车门锁, 电源, 挡位, 转向灯, 车速, 安全带, 车门, 防盗, 充电枪, 后备箱, 电量]"), "不用识别就认得：" + t.knows());
        boolean all = true;
        String need = "";
        for (Topic k : Topic.ALL) {
            all &= t.covers(k.id) == t.has(k.id) && !s.has(k.id);
            if (!t.has(k.id)) need += k.name + " ";
        }
        check(all && need.equals("引擎盖 主驾车窗 副驾车窗 左后车窗 右后车窗 天窗 "), "坦克 400 只有这几种要识别：" + need + "；其他车型都要");
        check(t.json().optInt("format") == 2 && s.json().optInt("format") == 1 && t.ajar == SceneLogic.AJAR, "用到了四个门、后备箱的写成新格式，旧版会提示先更新；没用到的旧版照样能用");
        check(s.name.equals("其他车型") && s.rules.isEmpty() && s.signals.length() == 0 && s.sources.isEmpty() && s.knows().isEmpty(), "其他车型：什么车的信号都不带");
        check(s.host.equals(t.host) && s.port == t.port && s.user.equals(t.user) && s.device.equals(t.device) && s.vol == t.vol && s.frag == t.frag && s.dir.equals(t.dir) && s.wake == t.wake, "其他车型：车外喇叭先按坦克 400 的接，选错了也有声音");
        for (CarFile f : new CarFile[]{t, s}) check(same(f, CarFile.read(f.json().toString())), f.name + "：写出去再读回来，一样");
        ChannelConfig.base(s);
        String w = ChannelConfig.waveArgs();
        ChannelConfig.base(t);
        check(w.equals("-a0:4 -p100 -f 768") && ChannelConfig.waveArgs().equals(w) && ChannelConfig.isDefault() && ChannelConfig.shareDir().equals("/usr/nfs_share/common/"), "两份都写明放到哪个声卡：" + w);
        /* 不写声卡，wave 不报错，可是车外没声音 */
        String no = "";
        for (String k : new String[]{"", ",\"speaker\":{}", ",\"speaker\":{\"device\":\"\"}", ",\"speaker\":{\"device\":\" \",\"dir\":\"/tmp/\"}"}) {
            ChannelConfig.base(CarFile.read("{\"format\":1,\"id\":\"abc\",\"name\":\"n\"" + k + "}"));
            if (!ChannelConfig.waveArgs().equals(w)) no += k + " → " + ChannelConfig.waveArgs() + "\n";
        }
        check(no.isEmpty(), "配置里没写声卡、写成空的，用坦克 400 的声卡 " + no);
        ChannelConfig.base(CarFile.read("{\"format\":1,\"id\":\"abc\",\"name\":\"n\",\"speaker\":{\"device\":\"0:2\",\"frag\":0,\"vol\":80,\"dir\":\"/tmp\"}}"));
        check(ChannelConfig.waveArgs().equals("-a0:2 -p80") && ChannelConfig.shareDir().equals("/tmp/"), "别的车写了就照写的来：" + ChannelConfig.waveArgs());
        ChannelConfig.base(t);
        ChannelConfig.setAudio("0:2; reboot", 100, 768, "/tmp/$(reboot)");
        check(ChannelConfig.isDefault(), "页面上乱填的声卡、目录不收，还用配置里的");
        ChannelConfig.reset();
    }

    /** 车外喇叭还没适配的车：声音先在车里放，哪天连上了就当适配好的用 */
    static void ready(CarFile t, CarFile r, CarFile s) throws Exception {
        System.out.println("== 还没适配的车");
        check(r.id.equals("tank300-2025") && r.brief.equals("坦克 300") && r.fits("TANK") && !r.fits("noch sa8155_v35_p02") && !t.fits("TANK") && r.name.contains("适配中"), "坦克 300：" + r.name);
        check(!r.ready && !s.ready && t.ready && r.rules.isEmpty() && r.signals.length() == 0 && r.wheel == 1005 && r.host.equals(t.host) && r.port == t.port && r.device.equals(t.device) && r.frag == t.frag && r.dir.equals(t.dir), "没有信号，车外喇叭先按坦克 400 的试");
        check(same(r, CarFile.read(r.json().toString())) && !CarFile.read(r.json().toString()).ready && !t.json().toString().contains("ready") && r.json().optInt("format") == 1, "没适配好的写出去也写明");
        final int[] n = {0};
        ChannelConfig.found = new Runnable() { @Override public void run() { synchronized (n) { n[0]++; n.notifyAll(); } } };
        ChannelConfig.base(t);
        ChannelConfig.worked();
        check(ChannelConfig.ready(), "坦克 400 本来就能用");
        ChannelConfig.base(r);
        boolean was = ChannelConfig.ready();
        ChannelConfig.worked();
        ChannelConfig.worked();
        synchronized (n) { if (n[0] == 0) n.wait(3000); }
        Thread.sleep(50);
        check(!was && ChannelConfig.ready() && n[0] == 1, "第一次连上就能用了，只说一次");
        ChannelConfig.reset();
        check(!ChannelConfig.ready(), "恢复默认就回到没适配");
        ChannelConfig.found = null;
        ChannelConfig.base(t);
    }

    /** 上报时带的车机情况：和车、声音有关的属性才要，看得出是哪一台、是谁的不要 */
    static void unit() {
        System.out.println("== 车机情况");
        String s = HeadUnit.props("[ro.product.model]: [TANK]\r\n[ro.build.display.id]: [R11]\n[ro.serialno]: [abc123]\n[ro.boot.product.hardware.sku]: [x1]\n[persist.vendor.gwm.vin]: [LTEST4A50NF123456]\n[vendor.gwm.cfg.audio.speaker.type]: [3]\n"
                + "[persist.gwm.account]: [x]\n[gsm.operator.alpha]: [中国移动]\n[vendor.audio.car.name]: [小王]\n[dhcp.wlan0.gateway]: [192.168.1.1]\n[persist.gwm.car.id]: [123456789012345]\n[ro.gwm.device_id]: [12]\n[ro.build.version.release]: [11]\n");
        check(s.equals("ro.product.model = TANK\nro.build.display.id = R11\nvendor.gwm.cfg.audio.speaker.type = 3\nro.build.version.release = 11\n"), "挑出来的：" + s.replace('\n', ' '));
    }

    static String read(String form, String s) throws Exception { String[] v = new CarFile.Line(form).read(s); return v == null ? "-" : String.join(",", v[0], String.valueOf(v[1]), String.valueOf(v[2]), String.valueOf(v[3])).replace(",null", ""); }

    static void lines() throws Exception {
        System.out.println("== 一行日志怎么对");
        String s = "Jan 01 00:00:01.000 avasSvr.123 slog* 0 [writeData][358][AVAS-OTHER]receive mode:2, gear:3, speed:12.50, speedValid:1, power mode:2";
        check(read("gear:{v}, speed:", s).equals("3") && read("speed:{v}, speedValid:{a}", s).equals("12.50,1") && read("[AVAS-OTHER]*power mode:{v}$", s).equals("2"), "取得出中间的、带小数的、最后的数");
        check(read("gear:{v}, speed:{a}, speedValid:{b}", s).equals("3,12.50,1") && read("mode:#, gear:{v}", s).equals("3"), "一次取几个，# 是随便一个数");
        check(read("speedValid:{v}$", s).equals("-") && read("geer:{v}", s).equals("-") && read("power mode:{v}$", s + " 完").equals("-"), "对不上的不认，$ 后面不能还有字");
        check(read("temp {v} C", "temp -12.5 C").equals("-12.5") && read("ver 1.{v}.x", "ver 1.23.x").equals("23") && read("temp {v} C", "temp - C").equals("-"), "负数、夹在字里的数");
        check(read("door{v}", "door7 door8").equals("7") && read("door#*door{v}$", "door7 door8 door9").equals("9") && read("{v} doors", "12 doors").equals("12") && read("{v} doors", "a12 doors").equals("12"), "有好几处就认头一处，要到末尾的就接着往后找");
        CarFile.Some x = new CarFile.Some("0, 2-4,9+");
        check(x.has("0") && !x.has("1") && x.has("2") && x.has("3.5") && x.has("4") && !x.has("5") && x.has("900") && !x.has("") && !x.has("x"), "一组数：0,2-4,9+");
        /* 故意写得很绕的，也得马上有结果 */
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 20000; i++) b.append("aaaa1");
        long t = System.nanoTime();
        for (String form : new String[]{"aaaa#*aaaa#*aaaa#*aaaa#*aaaa#*aaaa#*aaaa{v}$", "aaaa#aaaa#aaaa#aaaa#aaaa#aaaa{v}b$", "#aaaa#aaaa#aaaa#aaaa{v}c$"}) new CarFile.Line(form).read(b.toString());
        t = (System.nanoTime() - t) / 1000000;
        check(t < 1500, "十万个字的一行，写得再绕也不卡：" + t + " ms");
    }

    static String raw(String prog, String s) { return "Dec 28 17:34:05.825 " + prog + " slog 0 " + s; }
    static final String GAUGE = "ProcessNewEnergy energyPre.PowerPointer 100 energyPre.AvailPower 0 energyPre.PowerBattery_Status 1 energyPre.PowerBattery_Percent %d energyPre.ChrgTime_Hour 254";

    static void logs(CarFile tank, CarFile stock) throws Exception {
        System.out.println("== 照配置听日志");
        CarLog c = new CarLog(tank);
        check(c.line(raw("GAUGE.123", String.format(GAUGE, 98)), 1000) && c.battery == 98 && c.heard.contains("battery") && !c.line(raw("GAUGE.123", String.format(GAUGE, 98)), 2000), "电量 98%，没变就不用再看一遍");
        check(!c.line(raw("GAUGE.123", String.format(GAUGE, 0)), 3000) && c.battery == 98 && !c.line(raw("GAUGE.123", String.format(GAUGE, 255)), 3000) && c.battery == 98, "刚开机时的 0、没有信号时的 255 不当数");
        for (int n : new int[]{6, 61438}) c.line(raw("GAUGE.123", "ProcessNewEnergy energyPre.ChrgTime_Min 29 energyPre.ChargeCurrent 19 energyPre.ChargePower " + n + " energyPre.ChargeStatus 1"), 4000);
        c.line(raw("CLST.77", "[BroadcastTPMS][667]ClusterBaseServer: FL: 1, 0, 276, 1, 0, 54, 0"), 5000);
        c.line(raw("HMI.9", "[AlwaysOnCtrl.cpp][1216] TC dte 510"), 6000);
        for (String x : new String[]{"7340033,0 348.250000", "3997716,0 -21.200000", "7012365,0 139", "9999999,0 5"}) c.line(raw("PRO.1634418", "broadcast " + x + " ;"), 6500);
        String shown = "";
        for (Object[] o : c.shown()) shown += o[0] + "=" + o[1] + o[2] + " ";
        check(shown.contains("左前胎压=276kPa") && shown.contains("充电功率=6kW") && shown.contains("续航=510km") && shown.contains("剩余充电时间=254小时") && shown.contains("右后胎压=kPa") && shown.contains("电池电压=348.25V 电池电流=-21.2A 小电瓶电压=13.9V"), "只拿来看的：" + shown);
        check(CarFile.neat("0.500000", 1).equals("0.5") && CarFile.neat("100", 1).equals("100") && CarFile.neat("100", 0.1).equals("10") && CarFile.neat("-0.001", 1).equals("0") && CarFile.neat("300", 10).equals("3000"), "给人看的数最多两位小数");
        check(!c.line(raw("OTHER.9", "[signalAdapter][1]BCM3_DoorLockSts value:1"), 7000) && c.locked == null, "同样的字，别的程序打的不算");
        c.line(raw("avasSvr.1749122", "[signalAdapter][222]ESP_FD2_VehSpd value:0.000000"), 7100);
        check(c.paced() && !c.line(raw("avasSvr.1749122", "[signalAdapter][222]ESP_FD2_VehSpd value:7.143750"), 7200) && Math.abs(c.pace - 7.14f) < 0.01 && c.kmh == c.pace, "实时车速一秒几十次，不用每次都判断场景；到判断的时候用最新的：" + c.pace);
        /* 声浪跟着实车时还用得上的：刹车、变速箱在几挡 */
        String gears = "" + c.foot + c.cog;
        for (int v : new int[]{0, 1, 5, 7, 8, 9, 10, 15}) { c.line(raw("PRO.1634418", "broadcast 4259841,0 " + v + " ;"), 7300); gears += " " + c.cog; }
        c.line(raw("avasSvr.1749122", "[signalAdapter][222]BCM1_BrkPedalSts_BCM value:1"), 7400);
        int down = c.foot;
        c.line(raw("avasSvr.1749122", "[signalAdapter][222]BCM1_BrkPedalSts_BCM value:0"), 7500);
        check(c.tells("brake") && c.tells("gear") && c.tells("speed") && gears.equals("-1-1 0 1 5 7 " + CarLog.BACK + " 8 9 -1") && down == 1 && c.foot == 0, "刹车、实际挡位读得出，8 是倒挡：" + gears);
        c.line(raw("avasSvr.1", "[signalAdapter][1]DCT5_TGS_LEVER value:8"), 7510);
        c.line(raw("avasSvr.1", "[AVAS-OTHER]gear:3, speed:5, speedValid:1"), 7520);
        check(c.manual && c.lever().equals("D") && c.kmh > 7, "手动挡仍按前进挡处理，低频摘要不覆盖当前挡杆和更近的车速");
        for (int g = 1; g <= 9; g++) check(CarLog.numbered(16 << (g - 1)) == g, "安卓实际挡位 " + g);
        check(CarLog.selected(8, 64) == 8 && CarLog.forward(8, 64) == 3 && CarLog.numbered(8) < 0, "自动挡三挡保持 D3，不误报 M3");
        check(CarLog.selected(64, 64) == 64 && CarLog.forward(4096, 0) == 9, "挡杆选了 M3 或 M9，变速箱还没报也能读出来");
        check(CarLog.selected(4, 64) == 4 && CarLog.forward(2, 64) < 0 && CarLog.forward(1, 64) < 0, "P、R、N 不延用先前的前进挡");
        check(CarLog.numbered(8) < 0 && CarLog.numbered(48) < 0 && CarLog.numbered(8192) < 0, "D、混杂、超出九挡都不当成实测挡位");
        c.line(raw("avasSvr.1", "[signalAdapter][1]ABM2_VehLgtAccel value:22"), 7530);
        check(c.pedal(true, 7530) < 0, "纵向加速度不是油门");
        c.line(raw("avasSvr.1", "[signalAdapter][1]ECU_AccelPedalPosPct value:31.5"), 7540);
        check(c.pedal(true, 7550) == 32 && c.pedal(true, 10000) == -1, "只用新鲜的踏板百分比");
        c.line(raw("avasSvr.1", "[signalAdapter][1]ECU_AccelPedalPosPct value:255"), 7560);
        check(c.pedal(true, 7600) == -1, "踏板越界值不当作满油门");
        CarFile direct = CarFile.read("{\"format\":1,\"id\":\"test\",\"name\":\"test\",\"lines\":[{\"show\":\"挡\",\"prog\":\"tcm\",\"line\":\"mode M{v}$\",\"live\":\"manual\"},{\"show\":\"刹\",\"prog\":\"tcm\",\"line\":\"brake raw {v}$\",\"live\":\"brakePct\",\"scale\":0.1}]}");
        CarLog other = new CarLog(direct);
        other.line(raw("tcm.1", "mode M8"), 7600);
        other.line(raw("tcm.1", "brake raw 288"), 7610);
        check(other.manual && other.cog == 8 && other.pedal(false, 7700) == 29, "明确的 M8 和刹车开度按车型规则换算");
        c.line(raw("avasSvr.1", "[signalAdapter][1]PEPS1_SysPowerMod value:0"), 7620);
        check(!c.manual && c.foot < 0 && c.cog < 0 && c.pace == 0, "断电清掉上一趟的挡位和踏板");
        c.line(raw("avasSvr.1", "[AVAS-OTHER]gear:5, speed:56.925, speedValid:1"), 10000);
        check(Math.abs(c.pace - 56.925f) < .01 && c.speedAt == 10000, "匀速时状态摘要也更新跟车车速");
        c.line(raw("avasSvr.1", "[signalAdapter][1]BCM1_BrkPedalSts_BCM value:1"), 54000);
        c.line(raw("avasSvr.1", "[signalAdapter][1]ESP_FD2_VehSpd value:999"), 55000);
        check(!CarLog.recent(c.speedAt, 55001, 45000), "踏板和无效速度不能延长跟车的有效期");
        c.lost();
        check(!c.manual && c.cog < 0 && c.foot < 0 && c.liveAt == 0 && c.speedAt == 0, "通道断开，不沿用上一次挡位和速度");
        String asked = "";
        for (CarFile.Rule r : CarFile.read(tank.json().toString()).rules) if (r.live.length() > 0) asked += r.show + "=" + r.live + " ";
        check(asked.equals("刹车踏板=brake 油门踏板=gas 实际挡位=gear 实时车速=speed ") && tank.json().toString().contains("\"live\":true"), "导出再导入还在，车速照旧写 true，旧版也认得：" + asked);
        CarFile odd = CarFile.read("{\"format\":1,\"id\":\"abc\",\"name\":\"n\",\"lines\":[{\"show\":\"a\",\"prog\":\"prog\",\"line\":\"throttle pos {v}\",\"live\":\"throttle\"},{\"what\":\"lock\",\"prog\":\"prog\",\"line\":\"central lock {v}\",\"on\":\"1\",\"off\":\"0\",\"live\":\"gear\"}]}");
        check(odd.rules.get(0).live.isEmpty() && odd.rules.get(1).live.isEmpty(), "以后的版本多写的、写错地方的，当没写");
        CarLog n = new CarLog(stock);
        check(!n.paced() && !n.tells("brake") && !n.tells("gear"), "没写实时车速的车，用不了「跟随车速」");
        check(!n.line(raw("avasSvr.1", "[signalAdapter][1]BCM3_DoorLockSts value:1"), 1) && n.heard.isEmpty() && n.shown().isEmpty() && n.lever().isEmpty(), "其他车型什么都不认");
        check("R".equals(tank.says("gear", "log:avasSvr slog # [signalAdapter][#]DCT#_TGS_LEVER value:#@3", "7")) && "D".equals(tank.says("gear", "log:avasSvr slog # [signalAdapter][#]DCT#_TGS_LEVER value:#@3", "5"))
                && tank.says("gear", "log:WARNING WARNING # [callbackchimeData][#]CChimeClient: Gear P status #@2", "0") == null, "识别出来的倒挡和换挡杆是不是同一行，分得清");
        String page = "log:HMI HMI # [WarningPageCtr.cpp][#] doorWarn=# seatWarn=# m_doorWarn=# m_seatWarn=# value=#@", lever = "log:avasSvr slog # [signalAdapter][#]DCT#_TGS_LEVER value:#@";
        check("off".equals(tank.says("belt", page + 6, "3")) && "on".equals(tank.says("belt", page + 6, "1|4")) && tank.says("belt", page + 3, "1") == null && tank.says("belt", "log:X HMI # doorWarn=# seatWarn=#@2", "1") == null
                && "R".equals(tank.says("gear", "log:avasSvr slog # [signalAdapter][#]TCU#_TGS_LEVER value:#@3", "7")), "识别出来的和规则是同一行，看得出来");
        check(tank.same("belt", page + 6, "1") && !tank.same("belt", page + 6, "3") && !tank.same("belt", page + 5, "1") && !tank.same("belt", page + 3, "0") && tank.same("door", page + 2, "1") && !tank.same("door", page + 4, "1"), "同一行里只有写着的那个数算，旁边的不算");
        check(tank.same("reverse", lever + 3, "7") && !tank.same("reverse", lever + 3, "5") && tank.same("drive", lever + 3, "5") && tank.same("neutral", lever + 3, "6") && !tank.same("drive", lever + 2, "5")
                && tank.same("reverse", "log:WARNING WARNING # [callbackchimeData][#]CChimeClient: Gear P status #@2", "0") == null && tank.same("low", "log:GAUGE GAUGE # energyPre.PowerBattery_Percent #@1", "20") == null, "几个挡位各认各的数；「在不在 P 挡」那行规则不认得");
        /* 1.9.1 上识别充电枪，多半认到这一行，也有人认成仪表的提示音，那是另一行 */
        String gun = "log:WARNING WARNING # [callbackchimeData][#]CChimeClient:";
        check("on".equals(tank.says("charge", gun + "OBC#_# CAN timeoutflag:#, sts_flag:#, OBC_ConnectSts:# !@6", "1")) && "off".equals(tank.says("charge", gun + "OBC#_# CAN timeoutflag:#, sts_flag:#, OBC_ConnectSts:# !@6", "0"))
                && tank.says("charge", gun + "charge connect sound result = # !||ANIMAI ANIMAI # [onBroadcast][#]Received the adas popup count is #.", "锁车") == null, "以前识别的充电枪是不是这一行，也看得出来");
    }

    /** 流水账：哪些行要记，个人信息去掉没有 */
    static void trace() {
        System.out.println("== 车辆信号的流水");
        CarTrace t = new CarTrace();
        String angle = "[signalAdapter][58]CSA2_SteerWheelAng value:";
        check(t.take(raw("avasSvr.1736797", angle + "0.500000"), 1000).equals("avasSvr " + angle + "0.500000") && t.take(raw("avasSvr.1736797", angle + "0.500000"), 1100).isEmpty(), "记程序名和内容，数字没变的不再记");
        int n = 0;
        for (int i = 0; i < 1200; i++) if (!t.take(raw("avasSvr.1736797", angle + i + ".5"), 2000 + i * 100).isEmpty()) n++;
        check(n >= 15 && n <= 18, "一直在变的，两分钟 1200 行记 " + n + " 行");
        n = 0;
        for (int i = 0; i < 200; i++) if (!t.take(raw("PRO.1634418", "broadcast " + (4259841 + i) + ",0 " + i + " ;"), 200000).isEmpty()) n++;
        check(n == 200 && t.take(raw("PRO.1634418", "broadcast 4259841,0 8 ;"), 200100).equals("PRO broadcast 4259841,0 8 ;") && t.take(raw("PRO.1634418", "onClientRecvSignalsMulti 38084352,0X5643 ;"), 200200).isEmpty(), "信号总线按编号分开记，收到的原样不记");
        check(t.take(raw("npa_drv.36876", "/bin/wave -a0:4"), 1).isEmpty(), "我们自己放声音打的不记");
        String keep = "", lost = "";
        for (String s : new String[]{"avasSvr [signalAdapter][1662]BCM3_DoorLockSts value:3", "HMI [WarningPageCtr.cpp][88] doorWarn=1 seatWarn=0", "GAUGE energyPre.PowerPointer 100 energyPre.PowerBattery_Percent 97", "PRO broadcast 3276821,133 -0.078060 ;",
                "CLST [BroadcastTripComputer][769]TC data: 570, 28395, 4, 6", "WARNING CChimeClient: allocation 3", "avasSvr VehLgtSpd immedia 12.5", "CLST contactor status 1", "HMI ObjRLMidlAr1 value:7", "BMS cell 3.3051 V 25.12 C"}) if (!CarTrace.clean(s).equals(s)) lost += s + " | ";
        for (String s : new String[]{"BT phone number 13812345678", "HMI incoming_call", "HMI dial 10086", "SMS from 10086", "HMI song name", "Media title x", "NAVI next road", "HMI poi_name x", "gps 116.397128 39.916527", "loc 116.3971281,39.9165279", "wifi ssid home", "TSP token 123", "vin LTEST7A50"}) if (!CarTrace.clean(s).isEmpty()) keep += s + " | ";
        check(lost.isEmpty() && keep.isEmpty(), "车的行一字不差留下，电话、短信、歌曲、导航、位置、账号的整行不要" + (lost.isEmpty() ? "" : "；多去掉了 " + lost) + (keep.isEmpty() ? "" : "；没去掉 " + keep));
        check(CarTrace.clean("HMI show 你好吗 num 13812345678 raw 01 02 03 04 05 06 07 08 09 0a 0b 0c 0d end").equals("HMI show … num … raw …end") && CarTrace.clean("LTEST7A58PH123456 speed 3").contains("speed 3") && !CarTrace.clean("LTEST7A58PH123456 speed 3").contains("PH123456"), "混在行里的字、手机号、车架号、长串字节打掉：" + CarTrace.clean("LTEST7A58PH123456 speed 3"));
    }

    /** 听不到车外日志的车，系统设置、系统广播的变化也记 */
    static void settings() {
        CarTrace t = new CarTrace();
        check(t.take("set:global/car.door", "1", 1000).equals("set:global/car.door = 1") && t.take("set:global/car.door", "1", 1100).isEmpty() && t.take("set:global/car.door", "0", 1200).equals("set:global/car.door = 0")
                && t.take("set:system/gwm_login_id", "abc", 1300).isEmpty() && t.take("set:system/seat_memory_1", "小王", 1400).isEmpty(), "系统设置变了也记，看得出是谁的不记");
    }

    /** 编一款别的车：程序名、写法、数字都不一样 */
    static final String OTHER = "{\"format\":1,\"id\":\"some-car\",\"name\":\"某款车\",\"speaker\":{\"host\":\"172.16.0.2\",\"user\":\"qnx\",\"device\":\"0:1\"},\"lines\":["
            + "{\"what\":\"lock\",\"prog\":\"bcmd\",\"line\":\"central lock state={v};\",\"on\":\"0\",\"off\":\"1-3\"},"
            + "{\"what\":\"gear\",\"prog\":\"tcu\",\"line\":\"Gear -> {v} (raw\",\"P\":\"1\",\"R\":\"2\",\"N\":\"3\",\"D\":\"4-9\"},"
            + "{\"what\":\"speed\",\"prog\":\"tcu\",\"line\":\"v10={v} ok={a}\",\"scale\":0.1,\"if\":{\"a\":\"1\"}},"
            + "{\"what\":\"charge\",\"prog\":\"obc\",\"line\":\"plug {v}$\",\"on\":\"1+\",\"off\":\"0\"},"
            + "{\"what\":\"battery\",\"prog\":\"bms\",\"line\":\"soc_x10 {v}\",\"scale\":0.1}],"
            + "\"signals\":[{\"topic\":\"door\",\"key\":\"log:bcmd bcm # door fl=#@1\",\"on\":\"1\",\"off\":\"0\",\"from\":\"built\"}]}";

    static void other() throws Exception {
        System.out.println("== 换一款车");
        CarFile f = CarFile.read(OTHER);
        CarLog c = new CarLog(f);
        check(f.sources.equals("bcmd,tcu,obc,bms") && f.brief.equals("某款车") && f.port == 23 && f.dir.equals("/usr/nfs_share/common/") && f.frag == 768 && f.wheel == 0, "没写的用一般的值；没写方向盘键的就不接");
        c.line(raw("bcmd.5", "central lock state=2;"), 1);
        boolean open = Boolean.FALSE.equals(c.locked);
        c.line(raw("bcmd.5", "central lock state=0;"), 2);
        check(open && Boolean.TRUE.equals(c.locked), "0 是锁着、1 到 3 是开着的车，也认得");
        c.line(raw("tcu.6", "Gear -> 2 (raw 0x20)"), 3);
        String g = c.lever();
        c.line(raw("tcu.6", "Gear -> 6 (raw 0x60)"), 3);
        c.line(raw("tcu.6", "v10=655 ok=1"), 4);
        c.line(raw("tcu.6", "v10=9999 ok=0"), 4);
        check(g.equals("R") && c.lever().equals("D") && Math.abs(c.kmh - 65.5) < 0.01, "挡位和车速，车速要乘 0.1，无效的不要：" + c.kmh);
        check(c.line(raw("obc.7", "plug 1"), 5) && Boolean.TRUE.equals(c.charge) && c.heard.contains("charge") && c.line(raw("bms.8", "soc_x10 455"), 6) && c.battery == 46, "充电枪、电量也能写");
        JSONObject seed = f.seeds(false).getJSONObject(0);
        check(seed.getString("from").equals("seed") && seed.getString("cfg").equals("some-car") && !f.foreign(seed) && CarFile.read(OTHER.replace("some-car", "other-car")).foreign(seed), "带的信号只给用着这份配置的车");
        check(!f.covers("door") && f.has("door") && f.covers("charge") && f.covers("low") && f.covers("park") == f.covers("nothing") && !f.has("belt"), "哪些要靠带的信号，哪些根本没写");
        check(new CarFile.Line("a door {v}").has("v") && f.foreign(new JSONObject().put("from", "built")) && !f.foreign(new JSONObject().put("from", "learn")), "1.9.0 自带的算坦克 400 的，自己识别的哪份都能用");
    }

    static String wrong(String s) {
        try { CarFile.read(s); return ""; }
        catch (IOException e) { return e.getMessage(); }
        catch (Throwable t) { return "!!" + t; }
    }

    static void bad(String tank) throws Exception {
        System.out.println("== 写坏的、使坏的都不收");
        String head = "{\"format\":1,\"id\":\"abc\",\"name\":\"x\"", lock = "{\"what\":\"lock\",\"prog\":\"p1\",\"line\":\"lock is {v}\",\"on\":\"1\",\"off\":\"0\"}";
        check(wrong(head + "}").isEmpty() && wrong(head + ",\"lines\":[" + lock + "]}").isEmpty() && wrong("\ufeff" + tank).isEmpty(), "最少只要写编号和名字；记事本存的也读得了");
        Map<String, String> m = new LinkedHashMap<>();
        m.put("不是 JSON", "hello");
        m.put("别的 JSON", "{\"a\":1}");
        m.put("新版的格式", head.replace("1", "3") + "}");
        m.put("没名字", "{\"format\":1,\"id\":\"abc\"}");
        m.put("编号像路径", "{\"format\":1,\"id\":\"../../x\",\"name\":\"x\"}");
        m.put("太大", head + ",\"note\":\"" + new String(new char[70000]).replace('\0', 'x') + "\"}");
        for (String h : new String[]{"8.8.8.8", "example.com", "193.18.1.200;reboot", "1.2.3.999", "172.15.0.1", "192.169.0.1"}) m.put("地址 " + h, head + ",\"speaker\":{\"host\":\"" + h + "\"}}");
        m.put("登录名带命令", head + ",\"speaker\":{\"user\":\"root; reboot\"}}");
        m.put("声卡带命令", head + ",\"speaker\":{\"device\":\"0:4 $(reboot)\"}}");
        for (String d : new String[]{"/tmp/../etc", "/", "/etc/", "/tmp/a b", "/tmp/`id`", "tmp"}) m.put("目录 " + d, head + ",\"speaker\":{\"dir\":\"" + d + "\"}}");
        String[][] rule = {{"程序名带命令", "\"p1\"", "\"p1 -W;id\""}, {"找的词带引号", "\"on\"", "\"find\":\"a'b\",\"on\""}, {"不认得的一样", "\"lock\"", "\"horn\""}, {"没有 {v}", "{v}", "#"}, {"字太少", "lock is {v}", "a {v} b"}, {"两个数挨着", "{v}", "#{v}"},
                {"大括号里乱写", "{v}", "{v}{x}"}, {"没写 off", ",\"off\":\"0\"", ""}, {"数写错", "\"on\":\"1\"", "\"on\":\"yes\""}, {"if 没对上", "\"on\"", "\"if\":{\"b\":\"1\"},\"on\""}, {"倍数是 0", "\"on\"", "\"scale\":0,\"on\""}};
        for (String[] r : rule) m.put(r[0], head + ",\"lines\":[" + lock.replace(r[1], r[2]) + "]}");
        StringBuilder many = new StringBuilder(lock);
        for (int i = 0; i < 64; i++) many.append(',').append(lock);
        m.put("规则太多", head + ",\"lines\":[" + many + "]}");
        StringBuilder far = new StringBuilder(lock);
        for (int i = 0; i < 12; i++) far.append(',').append(lock.replace("p1", "a_very_long_program_name" + i));
        m.put("程序太多，一条命令写不下", head + ",\"lines\":[" + far + "]}");
        for (String k : new String[]{"rm -rf /", "log:x", "act:a b", "set:other/x", "log:a b\\u0007cccc@1"}) m.put("信号 " + k, head + ",\"signals\":[{\"topic\":\"lock\",\"key\":\"" + k + "\",\"on\":\"1\",\"off\":\"0\"}]}");
        m.put("信号的种类", head + ",\"signals\":[{\"topic\":\"horn\",\"key\":\"screen\"}]}");
        m.put("刷屏的词", head + ",\"noise\":[\"a\"]}");
        String no = "";
        for (Map.Entry<String, String> e : m.entrySet()) {
            String w = wrong(e.getValue());
            if (w.isEmpty() || w.startsWith("!!") || !w.matches("(?s).*[\\u4e00-\\u9fff].*")) no += e.getKey() + " → " + w + "\n";
        }
        check(no.isEmpty(), m.size() + " 种都挡住了，还说得出为什么" + (no.isEmpty() ? "" : "：\n" + no));
        String j = CarFile.read(head + ",\"cmd\":\"reboot\",\"speaker\":{\"pass\":\"abc123\",\"locked\":true},\"lines\":[" + lock.replace("\"on\"", "\"shell\":\"id\",\"on\"") + "]}").json().toString();
        check(!j.contains("reboot") && !j.contains("abc123") && !j.contains("shell") && j.contains("\"locked\":true"), "不认得的项丢掉，密码不会跟着传");
    }

    /** 随便改坏几千遍：要么说出哪里不对，要么读得通，不会抛别的 */
    static void fuzz(String tank) throws Exception {
        Random r = new Random(7);
        int ok = 0, no = 0;
        String odd = "";
        for (int i = 0; i < 4000 && odd.isEmpty(); i++) {
            JSONObject o = new JSONObject(tank);
            for (int k = 0; k < 1 + r.nextInt(3); k++) spoil(o, r, 0);
            try { CarFile f = CarFile.read(o.toString()); ok++; if (!same(f, CarFile.read(f.json().toString()))) odd = "读回来不一样 " + f.id; new CarLog(f).line(raw("avasSvr.1", "[signalAdapter][1]BCM3_DoorLockSts value:1"), 1); }
            catch (IOException e) { no++; }
            catch (Throwable t) { odd = t + "\n" + o; }
        }
        check(odd.isEmpty() && ok > 500 && no > 500, "随便改坏 4000 遍：读得通 " + ok + "，挡住 " + no + " " + odd);
    }
    static void spoil(Object x, Random r, int deep) throws Exception {
        Object[] junk = {JSONObject.NULL, "", "x", -1, 1e300, true, new JSONArray(), new JSONObject(), "{v}", "9999999999", "\u0000"};
        if (x instanceof JSONObject) {
            JSONObject o = (JSONObject) x;
            List<String> k = new ArrayList<>();
            for (Iterator<?> i = o.keys(); i.hasNext(); ) k.add((String) i.next());
            if (k.isEmpty()) return;
            String n = k.get(r.nextInt(k.size()));
            Object v = o.get(n);
            if ((v instanceof JSONObject || v instanceof JSONArray) && r.nextInt(4) > 0) spoil(v, r, deep + 1);
            else if (r.nextInt(3) == 0) o.remove(n); else o.put(n, junk[r.nextInt(junk.length)]);
        } else {
            JSONArray a = (JSONArray) x;
            if (a.length() == 0) return;
            int n = r.nextInt(a.length());
            Object v = a.get(n);
            if ((v instanceof JSONObject || v instanceof JSONArray) && r.nextInt(6) > 0) spoil(v, r, deep + 1); else a.put(n, junk[r.nextInt(junk.length)]);
        }
    }

    static void export(CarFile tank, CarFile stock) throws Exception {
        System.out.println("== 导出给别人");
        JSONObject sp = new JSONObject().put("host", "172.16.0.2").put("port", 2323).put("user", "qnx").put("device", "0:1").put("vol", 80).put("frag", 0).put("dir", "/tmp/").put("wake", 600).put("hd", 1).put("hiss", true).put("locked", true);
        CarFile f = tank.with("tank400-hi4t-2024-1a2b", tank.name, 20270101, "某种车机", sp, new JSONArray());
        check(f.rules.size() == tank.rules.size() && f.host.equals("172.16.0.2") && f.port == 2323 && f.wake == 600 && f.hd == 1 && f.hiss && f.locked && f.models.toString().equals("[某种车机]") && f.rev == 20270101 && f.brief.equals("坦克 400"), "什么都没识别过：规则照旧，连接参数是现在的");
        check(tank.with("a-1a2b", "甲", 1, " <b>x\n&\"y ", sp, new JSONArray()).models.toString().equals("[b x y]") && tank.with("a-1a2b", "甲", 1, "", sp, new JSONArray()).models.isEmpty(), "车机型号里有怪字符、没有型号，也导得出来");
        JSONArray mine = new JSONArray().put(new JSONObject().put("topic", "lock").put("key", "log:bcmd bcm # lock=#@1").put("on", "1").put("off", "0"))
                .put(new JSONObject().put("topic", "left").put("key", "log:bcmd bcm # turn l=#@1").put("on", "1").put("off", "0").put("hold", 900).put("steady", true)).put(new JSONObject().put("topic", "low").put("key", "prop:11600309").put("on", "57").put("off", "").put("scale", 0.1));
        f = tank.with("x-car-1a2b", "另一款车", 20270101, "m", sp, mine);
        Set<String> has = new HashSet<>();
        for (CarFile.Rule r : f.rules) has.add(r.what);
        check(!has.contains("lock") && !has.contains("left") && !has.contains("battery") && has.contains("right") && has.contains("gear") && has.contains("guard"), "自己识别过的，原来的规则就不带了");
        Map<String, JSONObject> s = new HashMap<>();
        for (int i = 0; i < f.signals.length(); i++) s.put(f.signals.getJSONObject(i).getString("topic"), f.signals.getJSONObject(i));
        check(s.size() == f.signals.length() && s.get("lock").getString("key").startsWith("log:bcmd") && s.get("left").getInt("hold") == 900 && s.get("low").getDouble("scale") == 0.1 && s.containsKey("door"), "识别到的带上了，一种一条");
        check(!f.covers("lock") && f.covers("belt") && f.note.contains("坦克 400") && f.brief.equals("另一款车") && same(f, CarFile.read(f.json().toString(1))), "别人导入以后，锁车照识别的来");
        f = stock.with("stock-1a2b", "我的车", 20270101, "m", sp, mine.put(new JSONObject().put("topic", "reverse").put("key", "log:tcu t # gear=#@1").put("on", "2").put("off", "1")));
        check(f.rules.isEmpty() && f.signals.length() == 4 && f.knows().toString().equals("[车门锁, 转向灯, 电量, 挡位]"), "从「其他车型」开始适配的车：" + f.knows());
        check(tank.with("tank-1a2b", tank.name, 1, "m", sp, new JSONArray().put(new JSONObject().put("topic", "reverse").put("key", "log:tcu t # gear=#@1").put("on", "2").put("off", "1"))).rules.stream().noneMatch(r -> r.what.equals("gear")), "识别过倒挡的，挡位的规则都不带");
    }

    /** 仓库里给大家取的那些 */
    static void shop(Path root) throws Exception {
        System.out.println("== 仓库 cars 文件夹");
        Path dir = root.resolve("cars");
        JSONArray a = new JSONArray(text(dir.resolve("index.json")));
        Set<String> listed = new TreeSet<>(), there = new TreeSet<>();
        String bad = "";
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            listed.add(o.getString("id") + ".json");
            try {
                CarFile f = CarFile.read(text(dir.resolve(o.getString("id") + ".json")));
                if (!f.id.equals(o.getString("id")) || !f.name.equals(o.getString("name")) || f.rev != o.getInt("rev") || !new JSONArray(f.models).toString().equals(o.getJSONArray("models").toString())) bad += f.id + " 和目录里写的不一样\n";
            } catch (IOException e) { bad += o + " " + e.getMessage() + "\n"; }
        }
        for (java.io.File f : dir.toFile().listFiles()) if (f.getName().endsWith(".json") && !f.getName().equals("index.json")) there.add(f.getName());
        check(bad.isEmpty() && listed.equals(there) && listed.size() == a.length(), "目录和文件对得上，每一份都读得通：" + listed + bad);
        check(text(dir.resolve("tank400-hi4t-2024.json")).equals(text(root.resolve("car/assets/cars/tank400-hi4t-2024.json"))), "坦克 400 那份和软件自带的一样");
    }
}
