package com.car.talk;

import java.util.HashMap;
import java.util.Map;

/** 什么时候算「锁车」「倒车」……只做判断，不碰系统，可以单独测试 */
final class SceneLogic {
    static final class Snap {
        /** P / R / N / D，读不到是空 */
        String gear = "";
        float kmh = 0;
        /** 电源状态：1/2 = 已断电，3 = ACC，4/5 = 通电；读不到是 -1 */
        int ignition = -1;
        /** null = 这台车读不到 */
        Boolean locked, door, charge, hazard;
        /** -1 读不到，0 没打，1 右转，2 左转 */
        int turn = -1;
        boolean screen = true;
        /** 车机刚开机：第一次读到通电就算启动 */
        boolean fresh;
        long now;
    }

    static final float TURN_KMH = 30;
    /** 熄屏后这么久内断了电也算锁车 */
    private static final long OFF_WAIT = 60000;

    /** 已经有专门的锁车信号，屏幕亮灭不再当锁车看 */
    volatile boolean explicitLock;

    private Snap prev;
    private long offAt = 0, parkedAt = 0;
    private boolean offPending, lockedByScreen;
    private final Map<String, Long> fired = new HashMap<String, Long>();

    /** 送入一次读数，返回这一刻触发的场景；没有返回 null */
    synchronized String step(Snap s) {
        Snap p = prev;
        if (s.gear.length() == 0 && p != null) s.gear = p.gear;
        prev = s;
        if (p == null) {
            if ("P".equals(s.gear)) parkedAt = s.now;
            return s.fresh && s.ignition >= 4 ? once("start", s.now, 60000) : null;
        }
        String hit = null;
        if (!explicitLock) {
            if (s.locked != null) {
                if (p.locked != null && !s.locked.equals(p.locked)) hit = lock(s.locked, s.now);
            } else {
                hit = byScreen(s, p);
            }
        }
        boolean moved = !s.gear.equals(p.gear);
        if (moved && "P".equals(s.gear)) parkedAt = s.now;
        if (hit == null && moved && "R".equals(s.gear)) hit = once("reverse", s.now, 800);
        if (hit == null && moved && "D".equals(s.gear) && "P".equals(p.gear) && s.now - parkedAt > 5000) {
            hit = once("drive", s.now, 20000);
        }
        if (hit == null && moved && "P".equals(s.gear) && p.gear.length() > 0) hit = once("park", s.now, 10000);
        if (hit == null && rose(s.charge, p.charge)) hit = once("charge", s.now, 6000);
        if (hit == null && rose(s.door, p.door) && s.kmh <= 3.5f) hit = once("door", s.now, 5000);
        if (hit == null && s.turn > 0 && s.turn != p.turn && p.turn >= 0 && s.kmh <= TURN_KMH) hit = once(s.turn == 2 ? "left" : "right", s.now, 1000);
        if (hit == null && rose(s.hazard, p.hazard)) hit = once("hazard", s.now, 3000);
        if (hit == null && moved && "N".equals(s.gear)) hit = once("neutral", s.now, 3000);
        if (hit == null && s.ignition >= 4 && p.ignition >= 0 && p.ignition < 4) hit = once("start", s.now, 60000);
        if (hit == null && s.ignition >= 0 && s.ignition < 4 && p.ignition >= 4) hit = once("off", s.now, 10000);
        return hit;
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

    /** 明确知道锁上 / 打开了 */
    synchronized String lock(boolean locked, long now) { return once(locked ? "lock" : "unlock", now, 3500); }

    /** 持续响的场景还要不要继续 */
    synchronized boolean holds(String key) {
        if (prev == null) return false;
        if ("reverse".equals(key)) return "R".equals(prev.gear);
        if ("left".equals(key) || "right".equals(key)) return prev.turn == ("left".equals(key) ? 2 : 1) && prev.kmh <= TURN_KMH;
        if ("hazard".equals(key)) return Boolean.TRUE.equals(prev.hazard);
        return true;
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
