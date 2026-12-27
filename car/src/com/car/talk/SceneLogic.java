package com.car.talk;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 什么时候算「锁车」「倒车」……只做判断，不碰系统，可以单独测试 */
final class SceneLogic {
    static final class Snap {
        /** P / R / N / D；- 是既不是 P 也不是 R，说不准是哪个；读不到是空 */
        String gear = "";
        float kmh = 0;
        /** 电源状态：1/2 = 已断电，3 = ACC，4/5 = 通电；读不到是 -1 */
        int ignition = -1;
        /** null = 这台车读不到。belted 是主驾的安全带 */
        Boolean locked, door, charge, hazard, belted;
        /** 电量百分之几，-1 读不到 */
        int battery = -1;
        /** -1 读不到，0 没打，1 右转，2 左转 */
        int turn = -1;
        boolean screen = true;
        /** 车机刚开机：第一次读到通电就算启动 */
        boolean fresh;
        long now;
    }

    static final float TURN_KMH = 30;
    /** 比这快就算车在走 */
    private static final float MOVING_KMH = 3;
    /** 熄屏后这么久内断了电也算锁车 */
    private static final long OFF_WAIT = 60000;
    /** 挂上挡、没系安全带，过这么久才提醒；读不到安全带时，挂上挡过一下就提醒 */
    private static final long BELT_WAIT = 4000, BELT_BLIND = 1000;

    /** 这台车报得出车门锁，屏幕亮灭不再当锁车看 */
    volatile boolean explicitLock;
    /** 电量剩百分之几算低 */
    volatile int low = 20;

    private Snap prev;
    private long darkAt = 0, goAt = 0;
    /** 这一趟提醒过没有；读到过挡位没有 */
    private boolean beltTold, lowTold, known;
    private long offAt = 0, parkedAt = 0;
    private boolean offPending, lockedByScreen, lockedByCar;
    private final Map<String, Long> fired = new HashMap<String, Long>();

    /** 刚接上，这是现在的样子，不当成变化 */
    synchronized void settle(Snap s) {
        if (prev != null && s.gear.length() == 0) s.gear = prev.gear;
        prev = s;
    }

    /** 车外日志只在变的那一刻打一行：头一回听到，说明上一刻是反的。只补还不知道的那几项 */
    synchronized void before(Boolean locked, int ignition) {
        if (prev == null) return;
        if (prev.locked == null) prev.locked = locked;
        if (prev.ignition < 0) prev.ignition = ignition;
    }

    /** 送入一次读数，返回这一刻触发的场景，要紧的在前 */
    synchronized List<String> step(Snap s) {
        List<String> hits = new ArrayList<String>() {
            @Override public boolean add(String k) { return k != null && super.add(k); }
        };
        Snap p = prev;
        if (s.gear.length() == 0 && p != null) s.gear = p.gear;
        prev = s;
        remind(s, p, hits);
        if (p == null) {
            if ("P".equals(s.gear)) parkedAt = s.now;
            if (s.fresh && s.ignition >= 4) hits.add(once("start", s.now, 60000));
            return hits;
        }
        if (s.locked != null) { if (p.locked != null && !s.locked.equals(p.locked)) hits.add(lock(s.locked, s.now)); }
        else if (!explicitLock) hits.add(byScreen(s, p));
        boolean moved = !s.gear.equals(p.gear);
        if (moved && "P".equals(s.gear)) parkedAt = s.now;
        if (moved && "R".equals(s.gear)) hits.add(once("reverse", s.now, 800));
        if (moved && "D".equals(s.gear) && "P".equals(p.gear) && s.now - parkedAt > 5000) hits.add(once("drive", s.now, 20000));
        if (moved && "P".equals(s.gear) && p.gear.length() > 0) hits.add(once("park", s.now, 10000));
        if (rose(s.charge, p.charge)) hits.add(once("charge", s.now, 6000));
        if (rose(s.door, p.door) && s.kmh <= 3.5f) hits.add(once("door", s.now, 5000));
        if (s.turn > 0 && s.turn != p.turn && p.turn >= 0 && s.kmh <= TURN_KMH) hits.add(once(s.turn == 2 ? "left" : "right", s.now, 1000));
        if (rose(s.hazard, p.hazard)) hits.add(once("hazard", s.now, 3000));
        if (moved && "N".equals(s.gear)) hits.add(once("neutral", s.now, 3000));
        if (s.ignition >= 4 && p.ignition >= 0 && p.ignition < 4) hits.add(once("start", s.now, 60000));
        if (s.ignition >= 0 && s.ignition < 4 && p.ignition >= 4) hits.add(once("off", s.now, 10000));
        return hits;
    }

    /** 安全带、低电量：不看变化的那一下，看现在的样子，一趟提醒一次 */
    private void remind(Snap s, Snap p, List<String> hits) {
        boolean go = "D".equals(s.gear) || "R".equals(s.gear) || s.kmh > MOVING_KMH;
        if (p != null && p.screen && !s.screen) darkAt = s.now;
        /* 新的一趟：重新通电；读不到电源就看停着的时候中控是不是黑过一分钟 */
        if (p != null && (s.ignition >= 4 && p.ignition >= 0 && p.ignition < 4 || s.ignition < 0 && !go && s.screen && !p.screen && s.now - darkAt >= 60000)) beltTold = lowTold = false;
        /* 头一次读到挡位就已经在开了：软件是半路重启的，这一趟不再提醒 */
        if (!known && s.gear.length() > 0) {
            known = true;
            if (go && !s.fresh) beltTold = lowTold = true;
        }

        if (!go || Boolean.TRUE.equals(s.belted)) goAt = 0;
        else if (goAt == 0) goAt = s.now;
        /* 读得到安全带的，系上过、停过车就重新算；读不到的，一趟只提醒头一回 */
        if (s.belted != null && (s.belted || "P".equals(s.gear))) beltTold = false;
        if (goAt > 0 && !beltTold && s.now - goAt >= (s.belted == null ? BELT_BLIND : BELT_WAIT)) {
            beltTold = true;
            hits.add("belt");
        }

        if (s.battery < 0) return;
        if (s.battery > low + 4) lowTold = false;
        else if (s.battery <= low && !lowTold && s.screen && !Boolean.TRUE.equals(s.charge)) {      // 中控黑着 = 车里没人
            lowTold = true;
            hits.add("low");
        }
    }

    /** 读不到车门锁时的办法：驻车、断电、中控熄屏 = 锁车；熄屏一阵又亮 = 解锁 */
    private String byScreen(Snap s, Snap p) {
        if (p.screen && !s.screen) { offAt = s.now; offPending = true; }
        if (!s.screen && offPending) {
            if (s.now - offAt > OFF_WAIT) offPending = false;
            boolean parked = s.gear.length() == 0 || "P".equals(s.gear);
            /* 还通着电就熄屏，多半是人在车里手动关屏，不算锁车 */
            if (offPending && parked && s.kmh <= 1.5f && s.ignition != 4 && s.ignition != 5) {
                offPending = false;
                lockedByScreen = true;
                return lock(true, s.now);
            }
        }
        if (!p.screen && s.screen) {
            boolean was = lockedByScreen;
            lockedByScreen = false;
            offPending = false;
            if (was && s.now - offAt >= 5000) return lock(false, s.now);
        }
        return null;
    }

    /** 明确知道锁上 / 打开了。车开起来自己落锁、停下又自己打开，都不是人在锁车，不响 */
    private String lock(boolean locked, long now) {
        boolean byCar = lockedByCar;
        lockedByCar = locked && (prev.kmh > MOVING_KMH || "D".equals(prev.gear) || "R".equals(prev.gear));
        return lockedByCar || !locked && byCar ? null : once(locked ? "lock" : "unlock", now, 3500);
    }

    /** 持续响的场景还要不要继续 */
    synchronized boolean holds(String key) {
        if (prev == null) return false;
        if ("reverse".equals(key)) return "R".equals(prev.gear);
        if ("left".equals(key) || "right".equals(key)) return prev.turn == ("left".equals(key) ? 2 : 1) && prev.kmh <= TURN_KMH;
        if ("hazard".equals(key)) return Boolean.TRUE.equals(prev.hazard);
        if ("belt".equals(key)) return goAt > 0 && Boolean.FALSE.equals(prev.belted);
        return true;
    }

    /**
     * 电量换成百分数。标准写的是「还有多少 Wh」和「一共多少 Wh」，也有车机直接给百分数。
     * 一辆车不会只剩 100 Wh 还在走，所以总量是几万时，不到 100 的读数就是百分数。
     */
    static int percent(float level, float full) {
        if (!(level > 0)) return -1;
        if (level <= 100 && !(full > 0 && full <= 1000 && level <= full)) return Math.round(level);
        return full > 0 && level <= full * 1.1f ? Math.min(100, Math.round(level * 100 / full)) : -1;
    }

    private String once(String key, long now, long gap) {
        Long last = fired.get(key);
        if (last != null && now - last < gap) return null;
        fired.put(key, now);
        return key;
    }

    private static boolean rose(Boolean now, Boolean before) {
        return Boolean.TRUE.equals(now) && Boolean.FALSE.equals(before);
    }
}
