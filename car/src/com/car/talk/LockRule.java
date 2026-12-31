package com.car.talk;

/**
 * 车门锁动了一下：是人在车外锁车、解锁，还是车自己的事。只做判断，不碰系统，可以单独测试。
 *
 * 只看车门锁会认错：行车自动落锁、停好车自动开锁、在车里按锁、插着充电枪时车尾那把锁，都会让它变。
 * 原厂放锁车音看的是「防盗」：人在车外锁好了车，防盗才会设上。所以报得出防盗的车，两样都对得上才算：
 *   锁车 = 防盗设上了，车门锁也锁着（实车上防盗早 0.2 秒）
 *   解锁 = 防盗解除了，车门锁也开了（实车上防盗早 1.2 到 2 秒）
 * 防盗没变、只有车门锁在变，再看灯：人在车外锁车、解锁，两边的转向灯会一起闪一下，车自己落锁、自己开锁不会闪。
 * 插着充电枪时防盗也许不设，就靠这一条认。两样都没有就不响，只记一笔，写明是为什么。
 *
 * 车门锁一变，防盗那一行紧跟着就会打一次。等了一会儿还没有，说明这会儿听不到防盗，才退回老办法：看断没断电。
 */
final class LockRule {
    /** 车门锁变了，等防盗那一行等这么久；灯最多比车门锁早亮这么久：平时早 0.1 秒，车睡着时解锁早 2 秒。车型配置里可以改 */
    static final long ASK = 1500, FLASH = 3000;
    long ask = ASK, flash = FLASH;
    /** 防盗那一行也可能比车门锁早到这么一点 */
    private static final long EARLY = 500;
    /** 头一回听到防盗，不知道上一刻是什么样，看看车门锁这么久内动不动 */
    private static final long NEW = 3000;
    /** 通着电时上的锁，等这么久：有的车是上了锁才自己断电，断了就还是人在锁车 */
    private static final long LOCK_WAIT = 4000;
    /** 响过一次以后这么久内亮起来的灯，还是那一次的 */
    private static final long SAME = 1000;

    /** 这台车的日志里报过防盗设上 */
    volatile boolean guarded;
    /** 最近一次没有响，是为什么 */
    volatile String why = "";

    /** 现在算不算「人锁好了」；空 = 还不知道 */
    private Boolean shut;
    /** 车门锁刚变、还没说清是谁干的：什么时候变的，0 = 没有 */
    private long moved;
    /** 最近一次听到车门锁是什么样。车一开起来，外面就不记锁的样子了，刚变的那一下还是要说清 */
    private Boolean last;
    /** 头一回听到防盗是什么时候；到这一刻为止的防盗信号信不过了 */
    private long born, deaf = -1;
    /** 上一次锁是车自己落的；通着电时上的锁，从什么时候开始等，0 = 没有 */
    private boolean byCar;
    private long lockAt;
    /** 这次锁车是靠灯认出来的，防盗没设：开锁也要看灯 */
    private boolean lit;
    /** 到这一刻为止亮起来的灯，都已经算过了；什么时候通的电，0 = 没通着 */
    private long spent, liveAt;

    /** 刚接上，这是现在的样子，不当成变化 */
    void settle(SceneLogic.Snap s) {
        if (s.guard != null) shut = s.guard;
        moved = lockAt = 0;
    }

    /**
     * @param going 车在走 @param live 肯定通着电 @param blind 这台车报不出车门锁，只能看防盗
     * @return lock / unlock；{@link SceneLogic#AUTO} 开头的是认出来了、但不该响，原因在 why；没有事是 null
     */
    String step(SceneLogic.Snap s, SceneLogic.Snap p, boolean going, boolean live, boolean blind) {
        long t = s.now - s.old;
        String r = judge(s, p, going, live, blind, t);
        if ("lock".equals(r) || "unlock".equals(r)) spent = t + SAME;
        return r;
    }

    private String judge(SceneLogic.Snap s, SceneLogic.Snap p, boolean going, boolean live, boolean blind, long t) {
        if (s.locked != null && p.locked != null && !s.locked.equals(p.locked)) moved = t;
        if (s.locked != null) last = s.locked;
        Boolean is = s.locked != null || moved == 0 ? s.locked : last;
        boolean open = Boolean.FALSE.equals(is), locked = Boolean.TRUE.equals(is);
        Boolean g = s.guard != null && s.guardAt > deaf ? s.guard : null;
        if (!live) liveAt = 0;
        else if (liveAt == 0) liveAt = t;
        if (lit && (Boolean.TRUE.equals(g) || going && live)) {       // 防盗后来还是设上了，照防盗认；已经开起来了，那次锁车早就过去了
            shut = g;
            lit = false;
        }

        if (g != null) {
            if (shut == null) {
                if (born == 0) born = t;
                if (moved == 0) { if (t - born >= NEW) shut = g; }
                else if (g && locked) shut = false;              // 刚落的锁，防盗也设上了：下面就响
                else if (!g && open) { moved = 0; shut = false; return old(false, going, live, t); }
            }
            if (shut != null && g && !shut && !open) {
                shut = true;
                moved = lockAt = 0;
                return going && live ? auto("lock", "车在走，没有响") : "lock";
            }
            if (shut != null && !g && shut && !lit && (open || is == null && (blind || Boolean.TRUE.equals(s.door)))) {
                shut = false;
                moved = lockAt = 0;
                return "unlock";
            }
        }
        if (moved == 0) return lockAt > 0 ? waited(s, t) : null;

        /* 车门锁变了，防盗没有跟着变 */
        if (guarded || g != null) {
            /* 通着电的不算，那是人坐在车里；可解锁会把车叫醒，灯一闪就通电，那还是在车外 */
            boolean outside = !going && (!live || lit || open && liveAt >= s.flashAt - EARLY);
            if (outside && !Boolean.TRUE.equals(g) && s.flashAt > spent && Math.abs(s.flashAt - moved) <= flash) {
                moved = lockAt = 0;
                byCar = false;
                shut = lit = locked;
                return locked ? "lock" : "unlock";
            }
            if (t - moved < ask) return null;
            if (lit) {
                moved = 0;
                return auto(locked ? "lock" : "unlock", "车门锁自己在变，灯没有闪，防盗也没设（插着充电枪时会这样），没有响");
            }
            if (g != null && s.guardAt >= moved - EARLY) {
                moved = 0;
                if (shut == null) shut = g;
                if (locked) {
                    byCar = true;
                    return auto("lock", g ? "防盗一直设着，只有车门锁在变（插着充电枪时会这样），没有响" : "落了锁，但是没设防盗，灯也没闪：行车自动落锁，或者在车里按的，没有响");
                }
                return auto("unlock", g ? "车门锁报开了，防盗还设着，不是解锁（插着充电枪、开后备厢时会这样），没有响" : "刚才那次不是人在车外锁的，没有响");
            }
            deaf = t;
        }
        moved = 0;
        String r = old(locked, going, live, t);
        if ("lock".equals(r) || "unlock".equals(r)) shut = locked;
        return r;
    }

    /** 听不到防盗时的老办法。车开起来自己落锁、停下又自己打开，都不是人在锁车；人在车外锁车，车早就断电了 */
    String old(boolean locked, boolean going, boolean live, long t) {
        boolean was = byCar;
        byCar = locked && (going || live);
        lockAt = byCar && !going ? t : 0;
        if (byCar) return going ? auto("lock", "车在走，是行车自动落锁，没有响") : null;
        // 车外锁车、解锁，人一定在车外，车早就断电了。通着电（在走，或停稳了还通着电）时的开锁是在车里按的，不响
        if (!locked && (going || live)) return auto("unlock", going ? "车还挂着挡或者在走，是在车里开的锁，没有响" : "车还通着电，是在车里按的开锁，没有响");
        return !locked && was ? auto("unlock", "刚才那次是车自己落的锁，没有响") : locked ? "lock" : "unlock";
    }

    /** 通着电时上的锁：等一会儿，看是不是跟着就断电 */
    private String waited(SceneLogic.Snap s, long t) {
        if (Boolean.FALSE.equals(s.locked)) { lockAt = 0; return null; }
        if (s.ignition >= 0 && s.ignition < 4) {
            lockAt = 0;
            byCar = false;
            shut = true;
            return "lock";
        }
        if (t - lockAt < LOCK_WAIT) return null;
        lockAt = 0;
        return auto("lock", "车还通着电：行车自动落锁，或者在车里按的，没有响");
    }

    private String auto(String key, String text) {
        why = text;
        return SceneLogic.AUTO + key;
    }
}
