package com.car.talk;

/**
 * 一台发动机：几个缸、什么点火顺序、排气管怎么走、能转多快。
 * 这里只有描述结构的数字，声音由 {@link Roar} 现算，转速由 {@link Revs} 现算。
 */
final class Motor {
    final String id, name, brief, group;
    /** 怠速、红线、断油 */
    int idle = 800, red = 7000, cut = 7100;
    /** 一个工作循环转多少度；每个缸在哪里点火；从哪边的排气管出去 */
    double cycle = 720;
    double[] at;
    int[] side;
    /** 走长排气管的缸（1 = 是）：气流晚到 {@link #late} 毫秒，声音也闷一点 */
    int[] far;
    double late = 0.35, dull = 0.9;

    /** 每个缸天生差多少；怠速时一下和一下差多少；大凸轮的「抖」；怠速时有多少下没点着 */
    double uneven = 0.06, rough = 0.1, lope = 0, miss = 0;

    /** 排气门打开那一下：越小越脆（毫秒，满油门时）；尾巴拖多少度；后面那股推出来的气有多厚 */
    double snap = 0.22, tail = 42, body = 0.5;
    /** 排气管多长（米）、反射多少；两边在中间通多少（0 各走各的，1 合成一根） */
    double pipe = 2.2, echo = 0.5, cross = 0.35;
    /** 右边那根的声音晚到多少毫秒。两边完全同时到，V8 的咕噜声就互相抵消了 */
    double apart = 0.5;
    /** 从多少赫兹往上变得明亮；沙沙的气流声；吼起来的毛边 */
    double open = 420, rasp = 0.5, edge = 1;
    /** 这台车自己的腔调：几个共鸣的频率、尖锐程度、多少 */
    double[] tone = {95, 1.2, 0.8, 230, 1.6, 0.6, 620, 1.8, 0.4, 1700, 1.5, 0.25};
    /** 消声器：原厂状态下高音留到多少赫兹 */
    double soft = 2600;

    /** 进气的吼声：多大、多低 */
    double honk = 0.25, honkHz = 180;
    /** 气门、链条的嗒嗒声；柴油的敲缸；直齿变速箱的啸叫 */
    double tick = 0.12, knock = 0, gear = 0;

    /** 涡轮：几成的功力、起得多快、泄气的样子 */
    double turbo = 0, spool = 1, sigh = 1;
    /** 机械增压：啸叫多大；五个叶的转子转得是曲轴的几倍（另一个转子三个叶，转得更快） */
    double blower = 0, blowerGear = 2.36;
    /** 高转大油门时叫得多尖：0 不变，1 是高音抬一倍 */
    double cry = 0.8;
    /** 收油时爱不爱放炮；一直点着（拉力赛车的防迟滞） */
    double pops = 0.4;
    boolean antilag;
    /** 从这个转速起换高角度凸轮，声音一下变尖。0 = 没有 */
    int cam = 0;
    /** 没有活塞，几个音跟着转速走（电驱、科幻的） */
    double[] hum;
    /** 重卡收油时的发动机制动 */
    boolean jake;

    /** 空挡踩到底，多少秒从怠速到红线；松开多少秒掉回来 */
    double up = 0.55, down = 1.3;
    /** 每个挡在红线时的车速；换挡要多少毫秒；一挡推背多大（米每二次方秒） */
    double[] top = {62, 100, 145, 192, 242, 296, 340};
    int shift = 110;
    double push = 9.5;
    /** 扭矩最大时在红线的几成 */
    double peak = 0.72;
    /** 弹射时停在红线的几成 */
    double launch = 0.52;

    /** 各台车调到一样响：全油门乘多少，怠速再乘多少。用量出来的数，见 Engines.EVEN */
    double trim = 0.4, still = 1;

    Motor(String group, String id, String name, String brief) {
        this.group = group;
        this.id = id;
        this.name = name;
        this.brief = brief;
    }

    // ---------------------------------------------------------------- 点火顺序

    /** 间隔均匀，两边轮着来 */
    Motor even(int n) { return even(n, 720, true); }
    /** 间隔均匀，一根排气管 */
    Motor line(int n) { return even(n, 720, false); }
    /** @param two 两边轮着来 */
    Motor even(int n, double cycle, boolean two) {
        this.cycle = cycle;
        at = new double[n];
        side = new int[n];
        far = new int[n];
        for (int i = 0; i < n; i++) {
            at[i] = cycle * i / n;
            side[i] = two ? i % 2 : 0;
            /* 一边四个或六个缸：两根两根地汇。一边三个或五个：直接汇成一根 */
            far[i] = !two ? i % 2 : n % 4 == 0 ? i / 2 % 2 : 0;
        }
        return this;
    }
    /** 一下一下写明白 */
    Motor fire(double[] at, int[] side, int[] far) {
        this.at = at;
        this.side = side;
        this.far = far;
        return this;
    }
    /** 十字曲轴的 V8：两边各自一会儿紧一会儿松，美式 V8 的咕噜声就是这么来的 */
    Motor crossV8() {
        apart = 1.9;
        return fire(new double[]{0, 90, 180, 270, 360, 450, 540, 630}, new int[]{0, 1, 0, 1, 1, 0, 1, 0}, new int[]{0, 0, 1, 1, 0, 0, 1, 1});
    }

    // ---------------------------------------------------------------- 一项一项填

    Motor revs(int idle, int red, int cut) { this.idle = idle; this.red = red; this.cut = cut; return this; }
    Motor beat(double uneven, double rough, double lope, double miss) { this.uneven = uneven; this.rough = rough; this.lope = lope; this.miss = miss; return this; }
    Motor puff(double snap, double tail, double body) { this.snap = snap; this.tail = tail; this.body = body; return this; }
    Motor pipes(double pipe, double echo, double cross) { this.pipe = pipe; this.echo = echo; this.cross = cross; return this; }
    Motor far(double late, double dull) { this.late = late; this.dull = dull; return this; }
    Motor voice(double open, double rasp, double edge, double soft) { this.open = open; this.rasp = rasp; this.edge = edge; this.soft = soft; return this; }
    Motor tone(double... t) { tone = t; return this; }
    Motor air(double honk, double honkHz) { this.honk = honk; this.honkHz = honkHz; return this; }
    Motor metal(double tick, double knock, double gear) { this.tick = tick; this.knock = knock; this.gear = gear; return this; }
    Motor turbo(double turbo, double spool, double sigh) { this.turbo = turbo; this.spool = spool; this.sigh = sigh; return this; }
    Motor blower(double much, double gear) { blower = much; blowerGear = gear; return this; }
    Motor cry(double c) { cry = c; return this; }
    Motor pops(double p) { pops = p; return this; }
    Motor swing(double up, double down) { this.up = up; this.down = down; return this; }
    Motor box(int shift, double push, double... top) { this.shift = shift; this.push = push; this.top = top; return this; }
    Motor torque(double peak, double launch) { this.peak = peak; this.launch = launch; return this; }

    /** 扭矩曲线，最大是 1 */
    double pull(double rpm) {
        double x = rpm / red;
        if (hum != null) return x < 0.4 ? 1 : 0.4 / x;
        double low = turbo > 0.2 ? 0.45 : 0.62, y = x < peak ? low + (1 - low) * Math.sin(Math.PI / 2 * Math.max(0, Math.min(1, x / peak))) : 1 - 0.45 * Math.pow((x - peak) / Math.max(0.15, 1.12 - peak), 2);
        return Math.max(0.15, y);
    }
}
