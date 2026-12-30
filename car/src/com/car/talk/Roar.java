package com.car.talk;

/**
 * 把一台发动机的声音算出来，没有录音：
 *   一个缸一个缸地点火，每下是一股气；进排气管，在管子里来回反射，两边在中间汇一点；
 *   气流越猛波形越陡，声音越亮；再过这台车自己的共鸣和消声器。
 *   另外加上进气、气门、涡轮、机械增压、变速箱、回火，最后是周围的回声。
 * 转速、油门从 {@link Revs} 来，每半毫秒看一次。只做计算，不碰系统，可以单独测试。
 */
final class Roar {
    static final int RATE = 48000;
    private static final int STEP = 24;
    private static final double TAU = 2 * Math.PI, LOW = 1e-18;

    final Motor m;
    final Revs revs;

    /** 排气：0 原厂，1 运动，2 直通 */
    volatile int pipe = 1;
    /** 回火：0 关，1 少，2 多 */
    volatile int pops = 1;
    /** 涡轮：0 关，1 泄气，2 喘振。机械增压的：0 不叫，1 原厂，2 加强 */
    volatile int turbo = 1;
    /** 回声：0 关，1 车库，2 隧道 */
    volatile int room = 0;

    // ---- 点火。angle 是曲轴转到哪了，wait 是离下一个缸点火还有多少度
    private double angle, wait;
    private int next;
    private final double[] born;
    private boolean weak;
    /** 四组：两边各有长短两种排气管。d、r 是排气门打开那一下，a、b 是后面推出来的 */
    private final double[] d = new double[4], r = new double[4], a = new double[4], b = new double[4];
    private final Line[] late = new Line[2];
    private final double lateLen, opening, apartLen;
    private final Line apart = new Line(512);
    private double kd, kr, ka, step, amp, spread, missing, quick = 1;

    // ---- 管子
    private final Line[] tube = {new Line(2400), new Line(2400)}, head = {new Line(700), new Line(700)}, steep = {new Line(64), new Line(64)};
    private final double[] tubeLow = new double[2], headLow = new double[2], opened = new double[2], dc = new double[2];
    private double tubeLen;
    private final double headLen = 2 * 0.72 / 520 * RATE;
    private final Band[][] tones;
    private final double[] toneMix;
    private final Low[] soft = {new Low(), new Low()};
    private final Box chamber = new Box(new double[]{3.13, 4.71, 6.47, 8.93}, 0.075, 2600);
    private Box hall;
    private int hallIs = 0;
    private double hallMix;

    // ---- 别的声音
    private final Band honk1, honk2, tickBand = new Band(5200, 1.1), knock1 = new Band(1650, 2.2), knock2 = new Band(3100, 2.5), sighBand = new Band(2500, 1.2), rush = new Band(3000, 5), thud = new Band(120, 1.4);
    private double tick, knock, bangAt, bangOne, bangTwo, sigh, sighAge, flutter, clunk, crank;
    private int bangSide;
    private final Band howl1 = new Band(1180, 1.5), howl2 = new Band(2550, 1.7);
    private double spin, spinPhase, rotor, gearPhase, axlePhase, starter, starterPhase;
    private final double[] humPhase;
    private double gasLow, gasHigh, breeze;
    private final double[] hpL = new double[2], hpR = new double[2], below = new double[2], deep = new double[2];
    private double loud = 1;
    private long seed = 0x9E3779B97F4A7C15L;

    // ---- 每半毫秒定一次的
    private int left = 0;
    private double turn, load, drive, bend, gas, air, whine, whineStep, blow, rotorStep, cry, thin, gear, gearStep, axle, axleStep, spinAmp, spinStep, crankAmp, crankStep, humAmp, bodyMix, level, brighter, even;

    Roar(Motor m) {
        this.m = m;
        revs = new Revs(m);
        int n = m.at == null ? 0 : m.at.length;
        born = new double[n];
        /* 同一台车每次打开，各缸的差别是一样的 */
        long s = m.id.hashCode() * 31L + 7;
        for (int i = 0; i < n; i++) { s = s * 6364136223846793005L + 1442695040888963407L; born[i] = 1 + m.uneven * (((s >>> 40) & 0xffff) / 32768.0 - 1); }
        lateLen = m.late * RATE / 1000;
        apartLen = Math.min(500, m.apart * RATE / 1000);
        for (int i = 0; i < 2; i++) late[i] = new Line((int) lateLen + 4);
        opening = 1 - Math.exp(-TAU * m.open / RATE);        // 排气口多大，决定从多少赫兹往上发得出声
        int k = m.tone.length / 3;
        tones = new Band[2][k];
        toneMix = new double[k];
        for (int i = 0; i < k; i++) {
            for (int c = 0; c < 2; c++) tones[c][i] = new Band(m.tone[i * 3] * (c == 0 ? 1 : 1.012), m.tone[i * 3 + 1]);
            toneMix[i] = m.tone[i * 3 + 2];
        }
        honk1 = new Band(m.honkHz, 2.0);
        honk2 = new Band(m.honkHz * 2.7, 2.6);
        humPhase = new double[m.hum == null ? 0 : m.hum.length / 2];
    }

    /** 接着往下算 n 个采样 */
    void render(float[] l, float[] r, int n) {
        for (int i = 0; i < n; ) {
            if (left == 0) { look(); left = STEP; }
            int k = Math.min(left, n - i);
            run(l, r, i, k);
            i += k;
            left -= k;
        }
    }

    // ---------------------------------------------------------------- 每半毫秒

    private void look() {
        revs.step(STEP / (double) RATE);
        Revs v = revs;
        double rpm = v.rpm, red = m.red, x = Math.max(0, Math.min(1.05, (rpm - m.idle) / (red - m.idle))), full = rpm / red;
        load = v.load;
        turn = rpm * 6 / RATE;
        double deg = rpm < 30 ? 0.02 : 1 / (rpm * 6);             // 转一度要多少秒
        double rise = m.snap / 1000 * (3.0 - 2.2 * Math.min(1, load * 1.15)), fall = clamp(m.tail * deg, 0.0003, 0.011), push = clamp(27 * deg, 0.0002, 0.013);
        double hot = clamp((full - 0.5) / 0.42, 0, 1);
        hot *= hot * (3 - 2 * hot);
        rise = Math.min(rise, fall * 0.6) * (1 - 0.4 * hot);
        kd = Math.exp(-1 / (fall * RATE));
        kr = Math.exp(-1 / (rise * RATE));
        ka = Math.exp(-1 / (push * RATE));
        step = 1 / (push * RATE);
        bodyMix = m.body * (0.6 + 0.4 * (1 - x));

        /* 重卡收油时排气门提前开，一下一下很脆 */
        boolean jake = m.jake && v.gear > 0 && load < 0.12 && rpm > red * 0.45;
        if (jake) { fall *= 0.35; rise *= 0.4; kd = Math.exp(-1 / (fall * RATE)); kr = Math.exp(-1 / (rise * RATE)); }
        amp = m.hum != null || rpm < 20 ? 0 : jake ? 0.75 : 0.24 + 0.76 * Math.pow(load, 0.85);
        amp *= 0.62 + 0.38 * Math.sqrt(full);
        spread = m.rough * (1 - 0.82 * Math.min(1, x * 2.2)) + 0.018;
        missing = m.miss * Math.max(0, 1 - x * 3.2) * (1 - 0.7 * load);
        if (v.state == Revs.CRANK) { amp = 0.05; spread = 0.4; }

        double open = pipe == 0 ? 1 : pipe == 1 ? 1.35 : 1.7, cam = m.cam > 0 && rpm > m.cam ? 1 : 0;
        brighter += (cam - brighter) * 0.06;
        drive = (0.55 + m.edge * (0.25 + 1.5 * load) * (0.5 + 0.5 * full)) * open;
        bend = m.edge * load * full * (0.10 + 0.05 * pipe) / 1000 * RATE * (1 + 0.8 * brighter);
        gas = 0.55 * m.rasp * (0.08 + Math.pow(load, 0.8)) * (0.25 + 0.75 * full) * (pipe == 0 ? 0.7 : pipe == 1 ? 1 : 1.35) * (1 + 0.6 * brighter);
        double keep = m.soft * (0.6 + 0.4 * load + 0.35 * full) * (pipe == 0 ? 1 : pipe == 1 ? 1.75 : 3.6) * (1 + 0.5 * brighter);
        for (Low f : soft) f.set(Math.min(17000, keep), 0.62);
        double muffle = m.turbo > 0 ? 1 - 0.25 * m.turbo : 1;
        double quiet = (1 - Math.min(1, x * 1.6)) * (1 - Math.min(1, load * 1.5));
        even += (m.trim * (1 + (m.still - 1) * Math.max(0, quiet)) - even) * 0.05;
        level = muffle * (pipe == 0 ? 0.82 : pipe == 1 ? 1 : 1.12) * (1 + 0.25 * brighter) / (1 + 0.14 * cry);

        air = m.honk * Math.pow(load, 1.4) * (0.25 + 0.75 * full) * (1 + 0.9 * brighter);

        /* 变速箱：每个挡的齿数不一样，换挡时音高会跳一下 */
        gear = v.gear == 0 ? 0 : m.gear * (0.25 + 0.75 * Math.abs(load - 0.12)) * full;
        gearStep = rpm / 60 * (13.3 + 2.9 * v.gear) / RATE;
        axle = m.gear * Math.min(1, v.kmh / 160) * 0.6;
        axleStep = v.kmh * 11.7 / RATE;

        /* 机械增压跟着曲轴转，油门小的时候旁通阀开着，声音小。这就是地狱猫的「猫叫」 */
        blow = turbo == 0 ? 0 : m.blower * (turbo == 1 ? 1 : 1.7) * Math.pow(full, 1.2) * (0.18 + 0.82 * load);
        rotorStep = rpm / 60 * m.blowerGear / RATE;

        /* 转得越高、油门越大，声音越尖：高的抬起来，低的让一让 */
        hot *= 0.12 + 0.88 * load;
        cry += (m.cry * hot - cry) * 0.05;
        thin += (Math.min(0.65, 0.3 * m.cry) * hot - thin) * 0.05;

        spin += (v.boost - spin) * (v.boost > spin ? 0.0035 : 0.0012);
        spinAmp = turbo == 0 ? 0 : m.turbo * spin * spin * 0.05;
        spinStep = (1700 + 8200 * Math.pow(spin, 0.85)) / RATE;
        rush.set(Math.min(12000, 1500 + 6200 * spin), 3.5);
        breeze = turbo == 0 ? 0 : m.turbo * spin * spin * 0.10;

        if (v.sigh > 0) { if (turbo > 0 && v.sigh * m.sigh > 0.2) { sigh = v.sigh * m.sigh * m.turbo; sighAge = 0; flutter = 0; } v.sigh = 0; }
        if (sigh > 0) {
            sighAge += STEP / (double) RATE;
            sigh *= Math.exp(-STEP / (double) RATE / (turbo == 2 ? 0.34 : 0.16));
            sighBand.set(turbo == 2 ? 900 + 1500 * sigh : 1100 + 3000 * Math.exp(-sighAge / 0.12), 1.1);
            if (sigh < 0.004) sigh = 0;
        }
        if (v.bang > 0) {
            double k = pops == 0 ? 0 : v.bang * (pops == 1 ? 0.75 : 1.35);
            if (k > 0.02) { bangOne += k * 1.5; bangTwo += k * 1.1; bangSide ^= 1; bangAt = 0.011 + 0.012 * white01(); }
            v.bang = 0;
        }
        if (v.clunk > 0) { clunk += v.clunk * (m.gear > 0.3 ? 0.6 : m.shift > 200 ? 0.28 : 0.12); v.clunk = 0; }

        crankAmp = v.state == Revs.CRANK && m.hum == null ? 0.16 : crankAmp * 0.94;
        crankStep = (330 + 1610 * rpm / Math.max(1, m.idle)) / RATE;
        humAmp = m.hum == null ? 0 : v.state == Revs.ON ? 0.10 + 0.38 * load + 0.2 * full : humAmp * 0.995;

        if (hallIs != room) {
            hallIs = room;
            hall = room == 0 ? null : room == 1 ? new Box(new double[]{19.3, 27.1, 33.7, 41.9}, 0.75, 3600) : new Box(new double[]{47.3, 61.7, 73.1, 89.3}, 2.3, 2900);
        }
        hallMix = room == 0 ? 0 : room == 1 ? 0.22 : 0.42;
        tubeLen = 2 * m.pipe / (490 + 90 * load) * RATE;
        quick += (1 - 0.24 * load * full - quick) * 0.01;          // 废气越烫声音跑得越快，长短管之间差的时间也跟着变短
    }

    // ---------------------------------------------------------------- 点火

    /** @param past 点火那一刻过去了几分之一个采样 */
    private void fire(int k, double past) {
        double g = 0.06;
        if (revs.spark || revs.state == Revs.CRANK) {
            g = 1 + spread * bell();
            if (weak) { g *= 1.2; weak = false; }
            else if (missing > 0 && white01() < missing) { g *= 0.18; weak = true; }
        }
        g = Math.max(0.03, g) * born[k] * amp;
        int far = m.far[k], q = m.side[k] * 2 + far;
        if (far == 1) g *= m.dull;
        d[q] += g * Math.pow(kd, past);
        r[q] += g * Math.pow(kr, past);
        a[q] += g * Math.E;
        tick += m.tick * (0.55 + 0.45 * white01());
        if (m.knock > 0 && revs.spark) knock += m.knock * (0.6 + 0.4 * white01()) * (0.55 + 0.45 * load);
    }

    // ---------------------------------------------------------------- 每个采样

    private void run(float[] outL, float[] outR, int from, int n) {
        final double kd = this.kd, kr = this.kr, ka = this.ka, step = this.step, body = bodyMix, cross = m.cross * 0.5, straight = 1 - cross;
        final double tickOff = 0.955, knockOff = 0.982;
        for (int i = from; i < from + n; i++) {
            /* 曲轴往前走，走到谁的点火角，谁就点一下 */
            if (born.length > 0 && turn > 0) {
                angle += turn;
                if (angle >= 720) angle -= 720;
                for (wait -= turn; wait <= 0; ) {
                    int k = next;
                    fire(k, Math.min(1, -wait / turn));
                    next = (k + 1) % born.length;
                    double gap = m.at[next] - m.at[k];
                    wait += gap > 0 ? gap : gap + m.cycle;
                }
            }
            double n1 = white();
            gasLow += 0.62 * (n1 - gasLow);
            gasHigh += 0.075 * (gasLow - gasHigh);
            double hiss = gasLow - gasHigh, puffs = 0;

            double sL = 0, sR = 0;
            for (int s = 0; s < 2; s++) {
                double q = 0, e = 0;
                for (int f = 0; f < 2; f++) {
                    int g = s * 2 + f;
                    double pop = d[g] - r[g], hump = b[g];
                    d[g] = d[g] * kd + LOW;
                    r[g] = r[g] * kr + LOW;
                    b[g] = (b[g] + a[g] * step) * ka;
                    a[g] = a[g] * ka + LOW;
                    double flow = pop + body * hump;
                    puffs += hump;
                    if (f == 1) { late[s].put(flow); flow = late[s].at(lateLen * quick); }
                    q += flow;
                    e += pop > 0 ? pop : 0;
                }
                /* 气流声跟着每一股气走 */
                q += hiss * gas * (e + 0.12) * 1.5;
                if (s == bangSide && (bangOne > 1e-4 || bangTwo > 1e-4)) {
                    q += bangOne * (0.75 + 1.9 * hiss) + bangTwo * 0.8;
                    bangOne *= 1 - 1 / (bangAt * RATE * 0.35);
                    bangTwo *= 1 - 1 / (0.0042 * RATE);
                }
                /* 短的是排气歧管，长的一直到尾管：气到了开口处反过来弹回去 */
                double h = head[s].at(headLen);
                headLow[s] += 0.42 * (h - headLow[s]);
                double y = q - 0.36 * headLow[s];
                head[s].put(y);
                double t = tube[s].at(tubeLen);
                tubeLow[s] += 0.25 * (t - tubeLow[s]);
                y -= m.echo * tubeLow[s];
                tube[s].put(y);
                /* 声压大的地方跑得快，波头越来越陡 */
                double c = y - dc[s];
                dc[s] += 0.0032 * (y - dc[s]);
                steep[s].put(c);
                c = steep[s].at(16 - Math.min(15, bend) * squash(c * 0.7));
                if (s == 0) sL = c; else { apart.put(c); sR = apart.at(apartLen * quick); }
            }
            double yL = sL * straight + sR * cross, yR = sR * straight + sL * cross;
            yL = squash(yL * drive);
            yR = squash(yR * drive);
            opened[0] += opening * (yL - opened[0]);
            opened[1] += opening * (yR - opened[1]);
            double oL = 0.34 * yL + (yL - opened[0]), oR = 0.34 * yR + (yR - opened[1]);

            double tL = oL * 0.55, tR = oR * 0.55;
            for (int k = 0; k < toneMix.length; k++) {
                tL += toneMix[k] * tones[0][k].run(oL);
                tR += toneMix[k] * tones[1][k].run(oR);
            }
            chamber.run((tL + tR) * 0.5);
            tL += 0.5 * chamber.left;
            tR += 0.5 * chamber.right;
            tL = soft[0].run(tL) * level;
            tR = soft[1].run(tR) * level;
            below[0] += 0.105 * (tL - below[0]);
            below[1] += 0.105 * (tR - below[1]);
            deep[0] += 0.028 * (tL - deep[0]);
            deep[1] += 0.028 * (tR - deep[1]);
            tL += cry * (tL - below[0]) - thin * deep[0];
            tR += cry * (tR - below[1]) - thin * deep[1];

            // ---- 从别处发出来的，不走排气管
            double mid = 0;
            if (air > 0.002) mid += air * (1.5 * honk1.run(puffs) + 0.9 * honk2.run(puffs + hiss * 0.5));
            tick = tick * tickOff + LOW;
            mid += tickBand.run(n1 * tick) * 0.5;
            if (m.knock > 0) { knock = knock * knockOff + LOW; double w = n1 * 0.7 + 0.5; mid += (knock1.run(w * knock) + 0.7 * knock2.run(w * knock)) * 0.9; }
            if (blow > 0.001) {
                /* 两个转子每咬合一次推出一股气：一个转三圈，另一个转五圈。叶片不会一模一样，所以跟着各自转一圈时轻时重 */
                rotor += rotorStep;
                if (rotor >= 3) rotor -= 3;
                double p = 5 * rotor + 0.025 * load * wave(angle / 90), w = wave(p) + 0.62 * wave(2 * p + 0.1) + 0.36 * wave(3 * p + 0.35) + 0.18 * wave(4 * p) + 0.09 * wave(5 * p + 0.2);
                w = (w + 0.5 * hiss) * (1 + 0.14 * wave(rotor) + 0.10 * wave(rotor * 5 / 3));
                mid += blow * 0.42 * (0.55 * w + 0.9 * howl1.run(w) + 0.7 * howl2.run(w));
            }
            if (gear > 0.001 || axle > 0.001) {
                gearPhase = wrap(gearPhase + gearStep);
                axlePhase = wrap(axlePhase + axleStep);
                mid += gear * 0.085 * (wave(gearPhase) + 0.6 * wave(2 * gearPhase) + 0.3 * wave(3 * gearPhase)) + axle * 0.03 * (wave(axlePhase) + 0.4 * wave(2 * axlePhase));
            }
            if (spinAmp > 1e-5) {
                spinPhase = wrap(spinPhase + spinStep * (1 + 0.004 * hiss));
                mid += spinAmp * wave(spinPhase) + breeze * rush.run(n1);
            }
            if (sigh > 0) {
                double s = sighBand.run(n1) * sigh;
                if (turbo == 2) { flutter = wrap(flutter + (30 - 12 * Math.min(1, sighAge * 2)) / RATE); s *= flutter < 0.42 ? 1.7 * (1 - flutter / 0.42) + 0.1 : 0.1; }
                mid += s * 0.75;
            }
            if (clunk > 1e-4) { mid += thud.run((n1 + 0.8) * clunk); clunk *= 0.9988; }
            if (crankAmp > 1e-4) {
                starterPhase = wrap(starterPhase + crankStep);
                double pull = 0.62 + 0.38 * wave(angle / 90 - 0.25);
                mid += crankAmp * pull * (0.5 * wave(starterPhase) + 0.3 * wave(2 * starterPhase) + 0.22 * wave(5 * starterPhase) + 0.25 * hiss);
            }
            double hl = 0, hr = 0;
            if (humAmp > 1e-4) {
                for (int k = 0; k < humPhase.length; k++) {
                    double o = m.hum[k * 2], g = m.hum[k * 2 + 1];
                    humPhase[k] = wrap(humPhase[k] + (28 + turn / 6 * RATE * o) / RATE * (1 + 0.0012 * (k % 3 - 1)));
                    double w = wave(humPhase[k]) + 0.3 * wave(2 * humPhase[k] + 0.13);
                    if (k % 2 == 0) { hl += g * w; hr += 0.6 * g * w; } else { hr += g * w; hl += 0.6 * g * w; }
                }
                mid += humAmp * 0.08 * hiss;
            }
            tL += mid + hl * humAmp;
            tR += mid + hr * humAmp;

            if (hall != null) {
                hall.run((tL + tR) * 0.5);
                tL += hallMix * hall.left;
                tR += hallMix * hall.right;
            }
            tL = squash(high(tL * even, hpL));
            tR = squash(high(tR * even, hpR));
            /* 太响时两边一起让一点 */
            double p = Math.max(Math.abs(tL), Math.abs(tR));
            loud = p * loud > 0.86 ? loud + 0.02 * (0.86 / p - loud) : loud + 0.000012 * (1 - loud);
            outL[i] = (float) top(tL * loud);
            outR[i] = (float) top(tR * loud);
        }
    }

    /** 去掉听不见的低频 */
    private static double high(double x, double[] z) {
        z[0] += 0.0037 * (x - z[0]);
        double y = x - z[0];
        z[1] += 0.0030 * (y - z[1]);
        return y - z[1];
    }

    /** 小的原样，大的越来越平，永远不到 1 */
    private static double squash(double x) { return x / Math.sqrt(1 + x * x); }
    private static double top(double x) {
        double v = Math.abs(x);
        if (v <= 0.8) return x;
        v = 0.8 + 0.18 * (1 - 1 / (1 + (v - 0.8) / 0.18));
        return x < 0 ? -v : v;
    }
    private static double clamp(double v, double lo, double hi) { return v < lo ? lo : v > hi ? hi : v; }
    private static double wrap(double p) { return p >= 1 ? p - Math.floor(p) : p; }
    /** 正弦，p 是第几圈 */
    private static double wave(double p) { return TABLE[(int) ((p - Math.floor(p)) * 4096) & 4095]; }
    private static final double[] TABLE = new double[4096];
    static { for (int i = 0; i < 4096; i++) TABLE[i] = Math.sin(TAU * i / 4096); }

    private double white() {
        seed ^= seed << 13;
        seed ^= seed >>> 7;
        seed ^= seed << 17;
        return (seed >> 11) * (1.0 / (1L << 52));
    }
    private double white01() { return white() * 0.5 + 0.5; }
    /** 大多在 0 附近，偶尔到正负二三 */
    private double bell() { return (white() + white() + white()) * 1.0; }

    // ---------------------------------------------------------------- 小零件

    /** 一段管子：放进去，过一会儿从另一头出来 */
    static final class Line {
        private final float[] x;
        private final int mask;
        private int p;
        Line(int most) {
            int n = Integer.highestOneBit(Math.max(8, most + 4) - 1) << 1;
            x = new float[n];
            mask = n - 1;
        }
        void put(double v) { p = (p + 1) & mask; x[p] = (float) v; }
        /** 多少个采样以前的 */
        double at(double back) {
            int k = (int) back;
            double f = back - k;
            return x[(p - k) & mask] * (1 - f) + x[(p - k - 1) & mask] * f;
        }
    }

    /** 共鸣：只让一个频率附近的过去，最响处是 1 倍 */
    static final class Band {
        private double b0, a1, a2, z1, z2;
        Band(double f, double q) { set(f, q); }
        void set(double f, double q) {
            double w = TAU * Math.min(f, RATE * 0.45) / RATE, al = Math.sin(w) / (2 * q), a0 = 1 + al;
            b0 = al / a0;
            a1 = -2 * Math.cos(w) / a0;
            a2 = (1 - al) / a0;
        }
        double run(double x) {
            double y = b0 * x + z1;
            z1 = z2 - a1 * y;
            z2 = -b0 * x - a2 * y;
            return y + LOW;
        }
    }

    /** 消声器：高的过不去 */
    static final class Low {
        private double b0 = 1, b1, b2, a1, a2, z1, z2;
        void set(double f, double q) {
            double w = TAU * f / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
            b0 = b2 = (1 - c) / 2 / a0;
            b1 = (1 - c) / a0;
            a1 = -2 * c / a0;
            a2 = (1 - al) / a0;
        }
        double run(double x) {
            double y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y + LOW;
        }
    }

    /** 一个有回声的地方：四条长短不一的路互相串着，越来越小。消声器里、车库、隧道都用它，大小不同 */
    static final class Box {
        private final Line[] way = new Line[4];
        private final double[] len = new double[4], keep = new double[4], low = new double[4];
        private final double dark;
        double left, right;

        /** @param ms 四条路各多长 @param fade 多少秒降到千分之一 @param hz 高的先没 */
        Box(double[] ms, double fade, double hz) {
            for (int i = 0; i < 4; i++) {
                len[i] = ms[i] / 1000 * RATE;
                way[i] = new Line((int) len[i] + 4);
                keep[i] = Math.pow(0.001, ms[i] / 1000 / fade) * 0.5;
            }
            dark = 1 - Math.exp(-TAU * hz / RATE);
        }
        void run(double x) {
            double a = way[0].at(len[0]), b = way[1].at(len[1]), c = way[2].at(len[2]), d = way[3].at(len[3]);
            low[0] += dark * (a - low[0]);
            low[1] += dark * (b - low[1]);
            low[2] += dark * (c - low[2]);
            low[3] += dark * (d - low[3]);
            a = low[0]; b = low[1]; c = low[2]; d = low[3];
            way[0].put(x + keep[0] * (a + b + c + d));
            way[1].put(x * 0.9 + keep[1] * (a - b + c - d));
            way[2].put(-x * 0.8 + keep[2] * (a + b - c - d));
            way[3].put(x * 0.7 + keep[3] * (a - b - c + d));
            left = a - c + 0.5 * b;
            right = b - d + 0.5 * a;
        }
    }
}
