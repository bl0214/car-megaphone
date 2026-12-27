package com.car.talk;

import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 车外系统日志里现成的车辆信号，装上就认得，不用教。只做判断，不碰系统，可以单独测试。
 *
 * 坦克 400 的标准车辆属性全是系统自带的样板数据（厂牌写着 Toy Vehicle），永远不变。
 * 真的信号在车外系统的日志里，变一次打一行，比如
 *   avasSvr … [signalAdapter][1662]BCM3_DoorLockSts value:1
 * 下面这些行都来自 2026-12-27 的实车日志。
 */
final class CarLog {
    /** 只听这两个程序：车身信号在 avasSvr，仪表是 HMI */
    static final String SOURCES = "avasSvr,HMI";
    /** 刚接上时，从已有的日志里找出这几种，补上错过的 */
    static final String PAST = "DoorLockSts|SysPowerMod|TurnLmpSts|AVAS-OTHER|seatWarn=|lock cur=";

    /** 转向灯是闪的，灭了这么久才算关掉 */
    private static final long DARK_MS = 1200;
    /** 两边一起亮这么久才算双闪；锁车、解锁时也会两边一起闪一两下 */
    private static final long HAZARD_MS = 2500;

    private static final Pattern SIGNAL = Pattern.compile("\\](\\w+) value:(\\d+)\\s*$"),
            AVAS = Pattern.compile("gear:(\\d+), speed:(\\d+(?:\\.\\d+)?), speedValid:(\\d+)"),
            WARN = Pattern.compile("(?<!m_)doorWarn=(\\d+) seatWarn=(\\d+)"),
            HMI_LOCK = Pattern.compile("lock cur=(\\d+),\\s*pre=\\d+");

    /** 空 = 还没听到过。belted、door 来自仪表的警告灯 */
    volatile Boolean locked, belted, door;
    /** 0 断电，1 ACC，2 通电；-1 = 还没听到过 */
    volatile int power = -1;
    /** 挡位的数字，原样；空 = 还没听到过 */
    volatile String gear = "";
    volatile float kmh = -1;
    /** 开起来看出来的：停着时是 0、跑起来是 3，那就是 P R N D 按 0 1 2 3 排 */
    volatile boolean prnd;
    /** 听懂过哪几种 */
    final Set<String> heard = new TreeSet<String>();

    /** 车门锁自己报过开着，两个方向就都报得出了，仪表转述的不用再听 */
    private boolean direct;
    private boolean zeroStill;
    private final Lamp left = new Lamp(), right = new Lamp();

    /** 喂一行日志。@return 听没听懂 */
    synchronized boolean line(String s, long now) {
        Matcher m;
        if (s.contains("signalAdapter")) {
            m = SIGNAL.matcher(s);
            if (!m.find()) return false;
            String name = m.group(1), v = m.group(2);
            if (name.endsWith("_DoorLockSts")) return lock(number(v));
            if (name.endsWith("_SysPowerMod")) {
                power = Math.min(2, number(v));
                if (power == 0) { kmh = 0; belted = null; }      // 仪表灭了，下一趟重新听
                return know("power");
            }
            if (name.contains("_LTurnLmpSts")) { left.set(!v.equals("0"), now); return know("turn"); }
            if (name.contains("_RTurnLmpSts")) { right.set(!v.equals("0"), now); return know("turn"); }
            return false;
        }
        if (s.contains("[AVAS-OTHER]")) {
            m = AVAS.matcher(s);
            if (!m.find()) return false;
            gear = m.group(1);
            if (!m.group(3).equals("0")) {
                kmh = Float.parseFloat(m.group(2));
                zeroStill |= kmh == 0 && gear.equals("0");
                prnd |= zeroStill && kmh > 20 && gear.equals("3");
                know("speed");
            }
            return know("gear");
        }
        if (s.contains("seatWarn=")) {
            m = WARN.matcher(s);
            if (!m.find()) return false;
            door = !m.group(1).equals("0");
            belted = m.group(2).equals("0");
            return know("belt") | know("door");
        }
        if (!direct && s.contains("lock cur=")) {
            m = HMI_LOCK.matcher(s);
            if (!m.find()) return false;
            locked = m.group(1).equals("0");            // 和一般想的相反：锁上时是 0
            return know("lock");
        }
        return false;
    }

    /** 1 是锁着，2 以上是开着；0 多半是「不知道」，不理 */
    private boolean lock(int v) {
        if (v == 0) return false;
        locked = v == 1;
        direct |= v > 1;
        return know("lock");
    }

    /** 学会的锁车信号和上面认的是同一行：TRUE 方向也一样，FALSE 正好相反，null 说不上 */
    static Boolean agrees(String key, String on, String off) {
        if (!key.contains("_DoorLockSts value:#@")) return null;
        return on.equals("1") && !off.equals("0") ? Boolean.TRUE : off.equals("1") ? Boolean.FALSE : null;
    }

    private boolean know(String what) { heard.add(what); return true; }

    private static int number(String v) { return v.length() > 6 ? 0 : Integer.parseInt(v); }

    /** 换成标准的电源状态：1 断电，3 ACC，4 通电，-1 不知道 */
    int ignition() { return power < 0 ? -1 : power == 0 ? 1 : power == 1 ? 3 : 4; }

    /** -1 没听到过，0 没打，1 右转，2 左转 */
    synchronized int turn(long now) {
        if (!heard.contains("turn")) return -1;
        if (left.active(now) && right.quiet(now) && now - left.since >= 200) return 2;
        if (right.active(now) && left.quiet(now) && now - right.since >= 200) return 1;
        return 0;
    }

    synchronized Boolean hazard(long now) {
        if (!heard.contains("turn")) return null;
        return left.active(now) && right.active(now) && now - Math.max(left.since, right.since) >= HAZARD_MS;
    }

    /** 灯还在闪：没有新的一行也要接着看，才知道什么时候关的 */
    synchronized boolean flashing(long now) { return !left.quiet(now) || !right.quiet(now); }

    /** 连接断过，灯灭了那一行可能没听到 */
    synchronized void lost() { left.clear(); right.clear(); }

    private static final class Lamp {
        boolean on;
        long since, offAt;

        void set(boolean v, long now) {
            if (v && !active(now)) since = now;
            if (!v && on) offAt = now;
            on = v;
        }
        boolean active(long now) { return on || offAt > 0 && now - offAt < DARK_MS; }
        /** 彻底灭了。比 active 多等一会：两边的灯不是同一毫秒灭的 */
        boolean quiet(long now) { return !on && (offAt == 0 || now - offAt >= DARK_MS + 400); }
        void clear() { on = false; offAt = 0; }
    }

    // ---------------------------------------------------------------- 挡位

    /** 挡位数字的意思。@param r 倒挡的数字 @param p 停车挡的数字；两个紧挨着，就是按 P R N D 排的 */
    static String letter(String now, String r, String p) {
        if (now.length() == 0) return "";
        if (now.equals(r)) return "R";
        if (now.equals(p)) return "P";
        try {
            int d = Integer.parseInt(now) - Integer.parseInt(p);
            if (Integer.parseInt(r) - Integer.parseInt(p) == 1) return d == 2 ? "N" : d > 2 ? "D" : "-";
        } catch (NumberFormatException ignore) { }
        return "-";           // 不是 R 也不是 P，别的不敢说
    }

    /** 这一行打印的时刻离现在多久（毫秒），用来分辨已有日志里哪些是刚发生的。认不出时间返回 -1 */
    static long age(String s, long nowOfDay) {
        Matcher m = CLOCK.matcher(s);
        if (!m.find()) return -1;
        long t = ((Long.parseLong(m.group(1)) * 60 + Long.parseLong(m.group(2))) * 60 + Long.parseLong(m.group(3))) * 1000 + Long.parseLong(m.group(4));
        long a = (nowOfDay - t + 86400000) % 86400000;
        return a > 43200000 ? 0 : a;           // 比现在还晚一点：两边的钟差几毫秒
    }
    private static final Pattern CLOCK = Pattern.compile("(\\d\\d):(\\d\\d):(\\d\\d)\\.(\\d{3})");
}
