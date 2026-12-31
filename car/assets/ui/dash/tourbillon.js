/* 机械超跑：瑞士高定镂空陀飞轮三连机械表 + 实时转动擒纵齿轮 + 烧蓝钢三指针 */
LOOK.tourbillon = {
  pics: ['tourbillon-bg', 'tourbillon-gear', 'tourbillon-hand'], fonts: ['Cinzel', 'Oxanium'], tone: '#07080b',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, blow = E.turbo || E.blower, i;
    var A0 = -134, A1 = 134, RG = '#e6b28a', IVORY = '#f5eee2', RED = '#d82838', DIM = '#9c9288', BLUE = '#54a2ff';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Cinzel') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('tourbillon-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07080b'); });

    /* 中央陀飞轮实景旋转金齿轮（纯 GPU 旋转，置身桥板之后！） */
    var gearWheel = D.part('tourbillon-gear', 0, 648, 130, 130, 0.72);

    /* 三连瑞士腕表精密刻度 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 顶部车名铭牌 */
    h += word(0, 96, E.name, 34, IVORY, 'middle') + word(0, 128, E.brief, 22, RG, 'middle');

    /* 中表：主转速表 (0, 500, r=326) */
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dRing(0, 500, 294, 314, aRed, A1) + '" fill="' + RED + '" fill-opacity=".82"/>';
    h += '<path d="' + dTicks(0, 500, 298, 314, A0, A1, R.n * 5, 5) + '" stroke="#7d7268" stroke-width="2"/>';
    h += '<path d="' + dTicks(0, 500, 284, 314, A0, A1, R.n) + '" stroke="' + RG + '" stroke-width="4"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(0, 500, 250, a);
      h += txt(p[0], p[1] + 12, R.say(i), 38, i * R.each >= R.red ? RED : IVORY);
    }
    h += txt(0, 396, R.unit + ' RPM', 20, RG) + word(0, 768, '陀飞轮机芯', 20, RG, 'middle');

    /* 左表：时速表 (-575, 500, r=194) */
    h += '<path d="' + dTicks(-575, 500, 174, 186, A0, A1, K.n * 2, 2) + '" stroke="#7d7268" stroke-width="1.8"/>';
    h += '<path d="' + dTicks(-575, 500, 162, 186, A0, A1, K.n) + '" stroke="' + IVORY + '" stroke-width="3"/>';
    for (i = 0; i <= K.n; i++) {
      if (K.n > 8 && i % 2) continue;
      var ak = A0 + (A1 - A0) * i / K.n, pk = dAt(-575, 500, 134, ak);
      h += txt(pk[0], pk[1] + 8, K.say(i), 22, IVORY);
    }
    h += txt(-575, 434, 'KM/H', 20, RG);

    /* 右表：增压/动力储备表 (575, 500, r=194) */
    h += '<path d="' + dTicks(575, 500, 174, 186, A0, A1, 20, 2) + '" stroke="#7d7268" stroke-width="1.8"/>';
    h += '<path d="' + dTicks(575, 500, 162, 186, A0, A1, 10) + '" stroke="' + RG + '" stroke-width="3"/>';
    for (i = 0; i <= 10; i += 2) {
      var ap = A0 + (A1 - A0) * i / 10, pp = dAt(575, 500, 134, ap);
      h += txt(pp[0], pp[1] + 8, String(i * 10), 22, i >= 8 ? RED : IVORY);
    }
    h += word(575, 434, blow ? (E.turbo ? '涡轮压力' : '机械增压') : '动力储备', 20, RG, 'middle');

    /* 底部四格优雅机械数据栏 */
    h += word(-540, 886, '峰值转速', 22, DIM, 'middle') + word(-200, 886, '零百加速', 22, DIM, 'middle')
      + word(200, 886, '极速纪录', 22, DIM, 'middle') + word(540, 886, '行驶里程', 22, DIM, 'middle');
    s.add(h);

    /* 盘面数字窗（左数字速度、中数字转速与挡位窗、右数字增压与G值） */
    var dSvg = D.svg(-760, 300, 1520, 640, 1);
    dSvg.add('<rect x="-631" y="560" width="112" height="52" rx="8" fill="#090b10" stroke="' + RG + '" stroke-opacity=".55" stroke-width="2"/>');
    dSvg.add('<rect x="519" y="560" width="112" height="52" rx="8" fill="#090b10" stroke="' + RG + '" stroke-opacity=".55" stroke-width="2"/>');
    dSvg.add('<rect x="-44" y="302" width="88" height="68" rx="8" fill="#090b10" stroke="' + RG + '" stroke-width="2.5"/>');
    var spdTxt = dSvg.el('text', {x: -575, y: 599, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 36, fill: IVORY});
    var airTxt = dSvg.el('text', {x: 575, y: 599, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 32, fill: RG});
    var gearTxt = dSvg.el('text', {x: 0, y: 356, 'text-anchor': 'middle', 'font-family': 'Cinzel', 'font-size': 56, fill: RG});
    var rpmTxt = dSvg.el('text', {x: 0, y: 454, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 34, fill: IVORY});
    var gTxt = dSvg.el('text', {x: 575, y: 648, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 22, fill: BLUE});
    var peakVal = dSvg.el('text', {x: -540, y: 932, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: IVORY});
    var bestVal = dSvg.el('text', {x: -200, y: 932, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: RG});
    var topVal = dSvg.el('text', {x: 200, y: 932, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: IVORY});
    var distVal = dSvg.el('text', {x: 540, y: 932, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 36, fill: RG});

    /* 三根高定烧蓝钢指针（纯 GPU 旋转，零消耗！） */
    var hRev = D.part('tourbillon-hand', 0, 500, 40, 286, 0.92);
    var hSpd = D.part('tourbillon-hand', -575, 500, 40, 286, 0.58);
    var hAir = D.part('tourbillon-hand', 575, 500, 40, 286, 0.58);

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1.03), sk = dLim(v.kmh / K.most, 0, 1.03), air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      hRev.go(A0 + (A1 - A0) * rk);
      hSpd.go(A0 + (A1 - A0) * sk);
      hAir.go(A0 + (A1 - A0) * air);

      /* 陀飞轮擒纵齿轮随转速平稳匀速旋转 */
      rot = (rot + (24 + 180 * rk) * dLim(v.dt, 0, 0.05)) % 360;
      gearWheel.go(rot);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      airTxt.say(Math.round(air * 100) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top) + ' km/h');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
    };
  }
};
