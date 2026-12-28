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
    /** 只听这几个程序：车身信号在 avasSvr，仪表是 HMI，原厂的提示音在 WARNING（放锁车音要看防盗，每次都打出来） */
    static final String SOURCES = "avasSvr,HMI,WARNING";
    /** 刚接上时，从已有的日志里找出这几种，补上错过的。很少打的和一直在打的分开找，不然翻出来的全是后一种 */
    static final String[] PAST = {"AntitheftSts|DoorLockSts|SysPowerMod|lock cur=", "TurnLmpSts|AVAS-OTHER|seatWarn="};
    /** 开机记录：车外系统几点起来的，那以后和锁、门、电源有关的头一百来行 */
    static final String[] BOOT_ASK = {
            "date; pidin info 2>/dev/null | grep -i boot",
            "slog2info 2>/dev/null | grep -iE 'LockSts|LockCar|lock cur|doorWarn|DoorSts|SysPowerMod|Antitheft|welcome|wakeup|keyless' | head -n 120"};
    /** 车门锁动了一下，前后还有哪些信号跟着动 */
    static final String[] LOCK_ASK = {"slog2info 2>/dev/null | grep -iE 'lock|theft|door|PowerMod|charg|gun|plug|trunk|tail|wake|sleep|keyless|TurnLmp' | tail -n 160"};

    /** 转向灯是闪的，灭了这么久才算关掉 */
    private static final long DARK_MS = 1200;
    /** 两边一起亮这么久才算双闪；锁车、解锁时也会两边一起闪一两下，这么久以内的都不算 */
    private static final long HAZARD_MS = 2500, SHAKE_MS = 5000;

    private static final Pattern SIGNAL = Pattern.compile("\\](\\w+) value:(\\d+)\\s*$"),
            AVAS = Pattern.compile("gear:(\\d+), speed:(\\d+(?:\\.\\d+)?), speedValid:(\\d+)(?:.*power mode:(\\d+), powermodValid:([1-9]))?"),
            WARN = Pattern.compile("(?<!m_)doorWarn=(\\d+) seatWarn=(\\d+)"),
            HMI_LOCK = Pattern.compile("lock cur=(\\d+),\\s*pre=\\d+"),
            GUARD = Pattern.compile("(?:timeoutflag:(\\d+), AntitheftSts_flag:(\\d+), )?AntitheftSts:(\\d+)");

    /** 空 = 还没听到过。belted、door 来自仪表的警告灯 */
    volatile Boolean locked, belted, door;
    /** 防盗设着没有，空 = 还没听到过；最近一次听到是什么时候 */
    volatile Boolean guard;
    volatile long guardAt;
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
    /** 电源自己报过，30 秒一次的那一行里写的就不用了 */
    private boolean powered;
    private boolean zeroStill;
    /** 双闪正开着；最近一次锁车、解锁、防盗变了是什么时候 */
    private boolean both;
    private long shook = -SHAKE_MS;
    private final Lamp left = new Lamp(), right = new Lamp();

    /** 喂一行日志。@return 听没听懂 */
    synchronized boolean line(String s, long now) {
        Matcher m;
        if (s.contains("signalAdapter")) {
            m = SIGNAL.matcher(s);
            if (!m.find()) return false;
            String name = m.group(1), v = m.group(2);
            if (name.endsWith("_DoorLockSts")) return lock(number(v), now);
            if (name.endsWith("_SysPowerMod")) {
                powered = true;
                return power(number(v));
            }
            if (name.contains("_LTurnLmpSts")) { left.set(!v.equals("0"), now); return know("turn"); }
            if (name.contains("_RTurnLmpSts")) { right.set(!v.equals("0"), now); return know("turn"); }
            return false;
        }
        if (s.contains("[AVAS-OTHER]")) {
            m = AVAS.matcher(s);
            if (!m.find()) return false;
            gear = m.group(1);
            /* 这一行 30 秒才来一次，车速、挡位都可能是半分钟前的；电源另有一变就报的一行，这里是给半路重启的软件补上 */
            if (m.group(4) != null && !powered) power(number(m.group(4)));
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
        if (s.contains("AntitheftSts:")) {
            m = GUARD.matcher(s);
            /* 前面两个数不是 0，是信号断了；0 解除、2 设上，别的数字没见过，都不当数 */
            if (!m.find() || m.group(1) != null && !(m.group(1) + m.group(2)).matches("0+")) return false;
            int v = number(m.group(3));
            if (v != 0 && v != 2) return false;
            if (guard != null && guard != (v == 2)) shook = now;
            guard = v == 2;
            guardAt = now;
            if (v == 2) know("guard");
            return true;
        }
        if (!direct && s.contains("lock cur=")) {
            m = HMI_LOCK.matcher(s);
            if (!m.find()) return false;
            return door(m.group(1).equals("0"), now);   // 和一般想的相反：锁上时是 0
        }
        return false;
    }

    private boolean power(int v) {
        power = Math.min(2, v);
        if (power == 0) { kmh = 0; belted = null; }      // 仪表灭了，下一趟重新听
        return know("power");
    }

    /** 1 是锁着，2 以上是开着；0 多半是「不知道」，不理 */
    private boolean lock(int v, long now) {
        if (v == 0) return false;
        direct |= v > 1;
        return door(v == 1, now);
    }
    private boolean door(boolean shut, long now) {
        if (locked != null && locked != shut) shook = now;
        locked = shut;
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
        return both = left.active(now) && right.active(now) && (both || now - Math.max(left.since, right.since) >= HAZARD_MS && now - shook >= SHAKE_MS);
    }

    /** 灯还在闪：没有新的一行也要接着看，才知道什么时候关的 */
    synchronized boolean flashing(long now) { return !left.quiet(now) || !right.quiet(now); }

    /** 连接断过，灯灭了那一行可能没听到 */
    synchronized void lost() { left.clear(); right.clear(); }

    private static final class Lamp {
        /** 一闪一闪的灯，亮这么久还没灭，是灭的那一行没听到（车断电了、日志断了），不能当它一直亮着 */
        private static final long STUCK_MS = 2500, BLINK_MS = 1500;
        boolean on;
        /** 见过它亮一下就灭：是一闪一闪的，不是打着就一直报 1 的 */
        private boolean blinks;
        long since, offAt, onAt;

        void set(boolean v, long now) {
            if (v && !active(now)) since = now;
            if (!v && on) {
                blinks |= now - onAt <= BLINK_MS;
                offAt = now;
            }
            if (v) onAt = now;
            on = v;
        }
        private boolean lit(long now) { return on && (!blinks || now - onAt < STUCK_MS); }
        boolean active(long now) { return lit(now) || offAt > 0 && now - offAt < DARK_MS; }
        /** 彻底灭了。比 active 多等一会：两边的灯不是同一毫秒灭的 */
        boolean quiet(long now) { return !lit(now) && (offAt == 0 || now - offAt >= DARK_MS + 400); }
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
