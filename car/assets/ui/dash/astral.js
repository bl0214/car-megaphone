/* 星辉剑姬：右侧二次元星界女剑士与鎏金弦月原画 + 左侧双层反向旋转炼金星盘 HUD */
LOOK.astral = {
  pics: ['astral-bg', 'astral-ring1', 'astral-ring2'], fonts: ['Cinzel', 'Oxanium'], tone: '#040714',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var CX = -370, CY = 432, RAD = 242, A0 = -135, A1 = 135;
    var GOLD = '#f4d992', GOLD2 = '#c99b4a', STAR = '#6ae0ff', PURP = '#a87cff', RED = '#ff5468', WHT = '#fff9eb', DIM = '#9aa8cc';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽二次元星辉剑姬立绘原画（右侧完整呈现剑姬、星光长剑与金色新月，左侧深蓝星海留作炼金星盘区） */
    D.pic('astral-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#040714'); });

    /* 左侧双层反向旋转鎏金炼金星盘（纯 GPU rotate，极度顺滑） */
    var ring1 = D.part('astral-ring1', CX, CY, 395, 395, 0.72);
    var ring2 = D.part('astral-ring2', CX, CY, 280, 280, 0.72);

    /* 左侧半透星轨盘 + 左下鎏金铭文卡（右侧 +16..+750 100% 留给星辉剑姬！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += '<circle cx="' + CX + '" cy="' + CY + '" r="262" fill="rgba(6,11,28,0.62)"/>';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="rgba(244,217,146,0.18)" stroke-width="18" stroke-linecap="round"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".44" stroke-width="18"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 36, a), hot = i * R.each >= R.red;
      h += txt(p[0], p[1] + 8, R.say(i), 24, hot ? RED : GOLD, 'middle', 'Cinzel');
    }
    h += word(-710, 74, E.name, 32, WHT) + word(-710, 108, E.brief, 20, GOLD);
    h += txt(CX, CY + 48, 'KM/H', 24, STAR, 'middle', 'Cinzel') + txt(CX, CY - 110, R.unit + ' RPM', 18, GOLD2, 'middle', 'Cinzel');

    /* 左下鎏金星图铭文卡 */
    h += '<rect x="-712" y="754" width="694" height="188" rx="18" fill="rgba(6,12,30,0.78)" stroke="' + GOLD + '" stroke-opacity=".62" stroke-width="2"/>';
    h += word(-684, 800, '星能', 22, GOLD) + word(-684, 854, '反力', 22, RED) + word(-684, 908, blow ? (E.turbo ? '涌流' : '增压') : '共鸣', 22, STAR);
    [784, 838, 892].forEach(function (yy) { h += '<rect x="-624" y="' + yy + '" width="218" height="16" rx="8" fill="rgba(255,255,255,0.12)"/>'; });
    h += word(-368, 802, '峰值转速', 20, DIM) + word(-180, 802, '零百加速', 20, DIM);
    h += word(-368, 888, '离心引力', 20, DIM) + word(-180, 888, '星海航程', 20, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 130, 820, 830, 1);
    dyn.add('<defs><linearGradient id="asg" x1="-610" y1="620" x2="-120" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6ae0ff"/><stop offset=".55" stop-color="#a87cff"/><stop offset="1" stop-color="#f4d992"/></linearGradient></defs>');
    var revArc = dyn.el('path', {fill: 'none', stroke: 'url(#asg)', 'stroke-width': 18, 'stroke-linecap': 'round'});
    var redArc = dyn.el('path', {fill: 'none', stroke: RED, 'stroke-width': 18, 'stroke-linecap': 'round'});
    var spdTxt = dyn.el('text', {x: CX, y: CY + 12, 'text-anchor': 'middle', 'font-family': 'Cinzel', 'font-size': 152, fill: WHT});
    var rpmTxt = dyn.el('text', {x: CX, y: CY - 138, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 32, fill: STAR});
    var gearDia = dyn.el('path', {d: 'M' + CX + ' ' + (CY + 78) + 'L' + (CX + 48) + ' ' + (CY + 126) + 'L' + CX + ' ' + (CY + 174) + 'L' + (CX - 48) + ' ' + (CY + 126) + 'z', fill: 'rgba(12,20,52,0.9)', stroke: GOLD, 'stroke-width': 3});
    var gearTxt = dyn.el('text', {x: CX, y: CY + 146, 'text-anchor': 'middle', 'font-family': 'Cinzel', 'font-size': 58, fill: GOLD});
    var sealTxt = dyn.el('text', {x: CX, y: CY + 206, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: STAR}).say('星盘共鸣');

    var peakVal = dyn.el('text', {x: -368, y: 846, 'font-family': 'Oxanium', 'font-size': 34, fill: WHT});
    var bestVal = dyn.el('text', {x: -180, y: 846, 'font-family': 'Oxanium', 'font-size': 34, fill: GOLD});
    var gVal = dyn.el('text', {x: -368, y: 926, 'font-family': 'Oxanium', 'font-size': 32, fill: STAR});
    var distVal = dyn.el('text', {x: -180, y: 926, 'font-family': 'Oxanium', 'font-size': 32, fill: WHT});

    var bars = [
      D.div(-624, 784, 218, 16, 'background:linear-gradient(90deg,#3ca8ff,#6ae0ff);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 838, 218, 16, 'background:linear-gradient(90deg,#d8385c,#ff6884);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 892, 218, 16, 'background:linear-gradient(90deg,#8658f5,#f4d992);border-radius:8px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot1 = 0, rot2 = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), redK = dLim(R.red / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05);
      var aNow = A0 + (A1 - A0) * rk;
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, Math.min(aNow, aRed)) : '');
      redArc.a('d', rk > redK + 0.008 ? dArc(CX, CY, RAD, aRed, aNow) : '');

      rot1 = (rot1 + (6 + 44 * rk) * dt) % 360;
      rot2 = (rot2 - (9 + 60 * rk) * dt + 360) % 360;
      ring1.go(rot1);
      ring2.go(rot2);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      gearDia.a('stroke', hot ? RED : GOLD);
      gearTxt.a('fill', hot ? RED : GOLD);

      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
      sealTxt.say(v.lim > 0.2 ? '星辉过载' : v.launch ? '星轨启航' : v.flash > 0.08 ? '星火迸发' : hot ? '升阶契机' : v.on ? '星盘共鸣' : '星夜待机')
        .a('fill', hot ? RED : v.launch ? GOLD : v.flash > 0.08 ? PURP : STAR);
    };
  }
};
