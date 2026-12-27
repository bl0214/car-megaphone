package com.car.talk;

import java.util.regex.Pattern;

/**
 * 能识别的信号，一种一行：让人做哪两个动作、怎么念提示、日志里多半叫什么。
 * 场景有十五个，信号只有十二种：锁车和解锁看的是同一个，启动和熄火也是。
 * 只是一张表，可以单独测试。
 */
final class Topic {
    final String id, name;
    /** 两个动作。电量没有动作，是照仪表上的数去找 */
    final String one, two;
    /** 念哪两句提示（assets/say/cue），第二遍后面加个 2 */
    final String cueOne, cueTwo;
    /** 开始后多久提示第一步，每一步留多久（毫秒） */
    final int first, gap;
    /** 车外也念：人可能下了车，断了电的车里也没有声音 */
    final boolean outside;
    /** 灯是一闪一闪的 */
    final boolean blinks;
    /** 标准车辆属性的编号；一看就是它的字、沾点边的字、看着像其实不是的字（都是小写） */
    final Pattern prop, sure, near, not;

    private Topic(String id, String name, String one, String two, String cueOne, String cueTwo, int first, int gap, boolean outside, boolean blinks,
                  String prop, String sure, String near, String not) {
        this.id = id; this.name = name; this.one = one; this.two = two; this.cueOne = cueOne; this.cueTwo = cueTwo;
        this.first = first; this.gap = gap; this.outside = outside; this.blinks = blinks;
        this.prop = Pattern.compile("prop:" + prop); this.sure = Pattern.compile(sure); this.near = Pattern.compile(near); this.not = Pattern.compile(not);
    }

    private static final String GEAR = "gear|prnd|shi?ft|lvr|lever", TURN = "turn|blink|winker|indicat", NONE = "(?!)",
            SIDE = "turn_?(?:sig(?:nal)?|ind|lamp|lmp|light)?_?";
    static final Pattern LEFT = Pattern.compile("lturn|left|lft|" + SIDE + "l(?![a-z])"), RIGHT = Pattern.compile("rturn|right|rgt|" + SIDE + "r(?![a-z])");

    static final Topic[] ALL = {
            /* clock、block 里也有 lock，不算；方向盘锁、儿童锁会跟着一起动 */
            new Topic(SignalMatch.LOCK, "车门锁", "锁车", "解锁", "lock", "unlock", 12000, 10000, true, false,
                    "16200b02", "(?<![cb])lock", "door", "steer|escl|child|window"),
            new Topic(SignalMatch.BELT, "安全带", "系上", "解开", "belt", "unbelt", 2500, 8000, false, false,
                    "15200b82", "belt|buckle|seatwarn", "seat|sbr", NONE),
            new Topic(SignalMatch.REVERSE, "倒挡", "挂倒挡", "挂回 P 挡", "reverse", "park", 2500, 9000, false, false,
                    "1140040[01]", GEAR + "|reverse", "rvs|rvc|avm|camera", NONE),
            new Topic("drive", "前进挡", "挂 D 挡", "挂回 P 挡", "drive", "park", 2500, 9000, false, false,
                    "1140040[01]", GEAR, "drive(?!r)", "mode|reverse"),
            new Topic("neutral", "空挡", "挂 N 挡", "挂回 P 挡", "neutral", "park", 2500, 9000, false, false,
                    "1140040[01]", GEAR, "neutral", "mode|reverse"),
            new Topic("left", "左转灯", "打开左转灯", "关掉", "left", "unturn", 2500, 8000, false, true,
                    "11400408", TURN, "lamp|lmp|light|flash|left", RIGHT.pattern()),
            new Topic("right", "右转灯", "打开右转灯", "关掉", "right", "unturn", 2500, 8000, false, true,
                    "11400408", TURN, "lamp|lmp|light|flash|right", LEFT.pattern()),
            new Topic("hazard", "双闪", "打开双闪", "关掉双闪", "hazard", "unhazard", 2500, 9000, false, true,
                    "11400e[01]3", "hazard|hzrd|emerg|double_?flash|warn(?:ing)?_?(?:lamp|lmp|light|flash)", TURN + "|lamp|lmp|flash", LEFT.pattern() + "|" + RIGHT.pattern()),
            new Topic("door", "车门", "打开主驾车门", "关上车门", "door", "undoor", 2500, 9000, false, false,
                    "16400b0", "door|ajar", "open|latch", "lock|trunk|tail|window|hood"),
            /* 先断电再通电：识别的时候车本来就通着电 */
            new Topic("power", "电源", "熄火断电", "启动通电", "poweroff", "poweron", 4000, 12000, true, false,
                    "11400409", "power_?mod|pwr_?mod|power_?(?:sts|state|on|off)|ignit|(?<![a-z])ign(?!or)|kl_?15|key_?sts", "power|pwr|start|eng|(?<![a-z])acc(?![a-z])", "amp|window|presleep"),
            new Topic("charge", "充电枪", "插上充电枪", "拔下充电枪", "charge", "uncharge", 20000, 15000, true, false,
                    "1120030b", "charg|chrg|plug|(?<![a-z])chg|(?<![a-z])gun|obc", "connect|cable|(?<![a-z])[ad]c(?![a-z])", "chargeshut|wireless|phone"),
            new Topic("low", "电量", "", "", "", "", 0, 0, false, false,
                    "11600309", "soc(?!ket)|batt|(?<![a-z])bat(?![a-z])|energy|percent|elec", "remain|power|level|hev|bms", "socket|12v|low_?batt|phone|volt|temp"),
    };

    /** 没有这一种就返回 null */
    static Topic of(String id) {
        for (Topic t : ALL) if (t.id.equals(id)) return t;
        return null;
    }

    /** 这个场景靠哪一种信号。每个场景都有 */
    static String ofScene(String scene) {
        return "unlock".equals(scene) ? SignalMatch.LOCK : "park".equals(scene) ? "drive" : "start".equals(scene) || "off".equals(scene) ? "power" : scene;
    }

    /** 照着仪表上的数去找，不用做动作 */
    boolean number() { return one.length() == 0; }
    /** 只报「发生了」、不报「结束了」的也能用：响一次就行的场景。锁车、安全带、电源两头都得知道 */
    boolean once() { return !number() && !id.equals(SignalMatch.LOCK) && !id.equals(SignalMatch.BELT) && !id.equals("power"); }
    /** 三种挡位看的多半是同一个数 */
    static boolean gear(String id) { return SignalMatch.REVERSE.equals(id) || "drive".equals(id) || "neutral".equals(id); }
}
