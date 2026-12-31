/* 赤红独眼：右侧绯红指挥官重甲模型 + 左侧大弧线三倍速战术 HUD */
LOOK.zeon = {
  pics: ['zeon-bg'], fonts: ['Chakra', 'Mono'], tone: '#0a0204',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var CX = -360, CY = 445, RAD = 278, A0 = -132, A1 = 132;
    var RED = '#ff2846', PINK = '#ff5ca8', GLD = '#f4c048', WHT = '#fff2f4', DIM = '#c89098';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="Mono" font-size="' + (z || 24) + '" fill="' + (f || WHT) + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽绯红指挥官独眼机甲原画（右侧完整呈现机甲，左侧为深红宇宙暗空） */
    D.pic('zeon-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#0a0204'); });

    /* 左侧悬浮半透大弧表 + 底部遥测条（右侧 +20..+750 100% 留给赤红独眼机甲！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += '<circle cx="' + CX + '" cy="' + CY + '" r="306" fill="rgba(16,4,8,0.68)" stroke="' + RED + '" stroke-opacity=".45" stroke-width="2.5"/>';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="rgba(255,60,80,0.18)" stroke-width="24"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".45" stroke-width="24"/>';
    h += '<path d="' + dTicks(CX, CY, RAD - 28, RAD - 12, A0, A1, R.n) + '" stroke="' + GLD + '" stroke-width="3.5"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 54, a);
      h += mono(p[0], p[1] + 9, R.say(i), 26, i * R.each >= R.red ? RED : '#f5d0d4');
    }
    h += word(-710, 74, E.name, 34, GLD) + word(-710, 108, E.brief, 20, DIM);
    h += mono(CX, CY + 56, 'KM/H', 28, GLD) + mono(CX, CY - 124, R.unit + ' RPM', 20, DIM);

    /* 左下悬浮半透战术数据板 */
    h += '<rect x="-712" y="766" width="704" height="176" rx="16" fill="rgba(16,4,8,0.78)" stroke="' + RED + '" stroke-opacity=".5" stroke-width="2"/>';
    h += word(-686, 808, '推力', 22, GLD) + word(-686, 860, '制动', 22, RED) + word(-686, 912, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 22, PINK);
    [792, 844, 896].forEach(function (yy) { h += '<rect x="-624" y="' + yy + '" width="220" height="18" rx="4" fill="rgba(255,255,255,0.10)"/>'; });
    h += word(-366, 810, '峰值转速', 20, DIM) + word(-186, 810, '零百加速', 20, DIM) + word(-366, 894, '横向过载', 20, DIM) + word(-186, 894, '作战里程', 20, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 130, 820, 830, 1);
    dyn.add('<defs><linearGradient id="zng" x1="-640" y1="620" x2="-80" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f4c048"/><stop offset=".6" stop-color="#ff5a28"/><stop offset="1" stop-color="#ff1c42"/></linearGradient></defs>');
    var revArc = dyn.el('path', {fill: 'none', stroke: 'url(#zng)', 'stroke-width': 24});
    var spdTxt = dyn.el('text', {x: CX, y: CY + 14, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 184, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = dyn.el('text', {x: CX, y: CY - 156, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 34, fill: GLD});
    var gearBox = dyn.el('rect', {x: CX - 56, y: CY + 96, width: 112, height: 82, rx: 10, fill: 'rgba(34,8,14,0.9)', stroke: GLD, 'stroke-width': 3.5});
    var gearTxt = dyn.el('text', {x: CX, y: CY + 162, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 68, fill: GLD});
    var tagTxt = dyn.el('text', {x: CX, y: CY + 220, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: PINK}).say('常规出力');

    var peakVal = dyn.el('text', {x: -366, y: 854, 'font-family': 'Mono', 'font-size': 34, fill: WHT});
    var bestVal = dyn.el('text', {x: -186, y: 854, 'font-family': 'Mono', 'font-size': 34, fill: GLD});
    var gVal = dyn.el('text', {x: -366, y: 932, 'font-family': 'Mono', 'font-size': 32, fill: PINK});
    var distVal = dyn.el('text', {x: -186, y: 932, 'font-family': 'Mono', 'font-size': 32, fill: WHT});

    var bars = [
      D.div(-624, 792, 220, 18, 'background:linear-gradient(90deg,#cc8818,#ffd24c);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 844, 220, 18, 'background:linear-gradient(90deg,#a81024,#ff2846);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 896, 220, 18, 'background:linear-gradient(90deg,#d81868,#ff64a8);border-radius:4px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, fast3 = u > 0.78 || v.kmh > 140;
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, A0 + (A1 - A0) * rk) : '');
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      gearBox.a('stroke', u > 0.92 ? RED : GLD);
      tagTxt.say(v.lim > 0.2 ? '推进器临界' : fast3 ? '三倍速突击' : v.on ? '常规出力' : '独眼休眠').a('fill', fast3 ? GLD : PINK);

      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
