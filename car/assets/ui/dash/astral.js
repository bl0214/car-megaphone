/* 星轨法阵：二次元奇幻旋转炼金星盘 + 鎏金蓝紫星轨能量环 */
LOOK.astral = {
  pics: ['astral-bg', 'astral-ring1', 'astral-ring2'], fonts: ['Cinzel', 'Oxanium'], tone: '#040712',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var CX = 0, CY = 495, RAD = 314, A0 = -135, A1 = 135;
    var GOLD = '#f4d992', GOLD2 = '#c99b4a', STAR = '#6ae0ff', PURP = '#a87cff', RED = '#ff5468', WHT = '#fff9eb', DIM = '#9aa8cc';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('astral-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#040712'); });

    /* 双层反向旋转鎏金炼金星盘（纯 GPU rotate，极度顺滑） */
    var ring1 = D.part('astral-ring1', CX, CY, 395, 395, 1);
    var ring2 = D.part('astral-ring2', CX, CY, 280, 280, 1);

    /* 静态星轨刻度、两侧铭文卡标题与进度轨 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="#18244a" stroke-width="20" stroke-linecap="round"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".42" stroke-width="20" stroke-linecap="butt"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 42, a), hot = i * R.each >= R.red;
      h += txt(p[0], p[1] + 9, R.say(i), 28, hot ? RED : GOLD, 'middle', 'Cinzel');
    }
    h += txt(CX, CY + 54, 'KM/H', 26, STAR, 'middle', 'Cinzel') + txt(CX, CY - 142, R.unit + ' RPM', 22, GOLD2, 'middle', 'Cinzel');

    /* 左铭文卡：车名 + 四项星轨能量条 */
    h += word(-579, 162, E.name, 30, WHT, 'middle') + word(-579, 198, E.brief, 21, GOLD, 'middle');
    h += '<path d="M-700 226H-458" stroke="' + GOLD + '" stroke-opacity=".35" stroke-width="1.5"/>';
    var LROWS = [['油门星能', 310], ['制动反力', 450], [blow ? (E.turbo ? '涡轮涌流' : '增压涌流') : '进气共鸣', 590], ['离心引力', 730]];
    LROWS.forEach(function (r) {
      h += word(-696, r[1], r[0], 24, GOLD);
      h += '<rect x="-696" y="' + (r[1] + 20) + '" width="234" height="16" rx="8" fill="#131c3d" stroke="' + GOLD2 + '" stroke-opacity=".45" stroke-width="1.2"/>';
    });

    /* 右铭文卡：四项星图纪录 + 状态封印 */
    h += word(579, 162, '星轨纪要', 28, GOLD, 'middle');
    h += '<path d="M458 192H700" stroke="' + GOLD + '" stroke-opacity=".35" stroke-width="1.5"/>';
    h += word(462, 260, '峰值转速', 24, DIM) + word(462, 392, '零百加速', 24, DIM) + word(462, 524, '极速星标', 24, DIM) + word(462, 656, '巡航里程', 24, DIM);
    h += '<path d="M458 756H700" stroke="' + GOLD + '" stroke-opacity=".3" stroke-width="1.5"/>';
    s.add(h);

    /* 中央动态星轨能量弧 + 衬线鎏金速度与菱形挡位 */
    var cSvg = D.svg(-360, 140, 720, 720, 1);
    cSvg.add('<defs><linearGradient id="asg" x1="-300" y1="680" x2="300" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6ae0ff"/><stop offset=".55" stop-color="#a87cff"/><stop offset="1" stop-color="#f4d992"/></linearGradient></defs>');
    var revArc = cSvg.el('path', {fill: 'none', stroke: 'url(#asg)', 'stroke-width': 20, 'stroke-linecap': 'round'});
    var redArc = cSvg.el('path', {fill: 'none', stroke: RED, 'stroke-width': 20, 'stroke-linecap': 'round'});
    var spdTxt = cSvg.el('text', {x: CX, y: CY + 14, 'text-anchor': 'middle', 'font-family': 'Cinzel', 'font-size': 168, fill: WHT});
    var rpmTxt = cSvg.el('text', {x: CX, y: CY - 178, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: STAR});
    var gearDia = cSvg.el('path', {d: 'M0 ' + (CY + 94) + 'L60 ' + (CY + 154) + 'L0 ' + (CY + 214) + 'L-60 ' + (CY + 154) + 'z', fill: '#0e1738', stroke: GOLD, 'stroke-width': 3.5});
    var gearTxt = cSvg.el('text', {x: CX, y: CY + 178, 'text-anchor': 'middle', 'font-family': 'Cinzel', 'font-size': 72, fill: GOLD});

    /* 左卡四条星光进度条（GPU scaleX） */
    var bars = [
      D.div(-696, 330, 234, 16, 'background:linear-gradient(90deg,#3ca8ff,#6ae0ff);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-696, 470, 234, 16, 'background:linear-gradient(90deg,#d8385c,#ff6884);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-696, 610, 234, 16, 'background:linear-gradient(90deg,#8658f5,#f4d992);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-696, 750, 234, 16, 'background:linear-gradient(90deg,#c99b4a,#fff2c4);border-radius:8px;transform-origin:0 50%;will-change:transform')
    ];
    var lSvg = D.svg(-710, 260, 270, 540, 1);
    var lVals = [310, 450, 590, 730].map(function (y) { return lSvg.el('text', {x: -462, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 28, fill: WHT}); });

    /* 右卡四项数值 + 底部星阵状态 */
    var rSvg = D.svg(444, 240, 276, 640, 1);
    var peakTxt = rSvg.el('text', {x: 696, y: 318, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 44, fill: WHT});
    var bestTxt = rSvg.el('text', {x: 696, y: 450, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 44, fill: GOLD});
    var topTxt = rSvg.el('text', {x: 696, y: 582, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 44, fill: STAR});
    var distTxt = rSvg.el('text', {x: 696, y: 714, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: WHT});
    var sealTxt = rSvg.el('text', {x: 579, y: 830, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 28, fill: STAR}).say('星盘共鸣');

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot1 = 0, rot2 = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), redK = dLim(R.red / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05);
      var aNow = A0 + (A1 - A0) * rk;
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, Math.min(aNow, aRed)) : '');
      redArc.a('d', rk > redK + 0.008 ? dArc(CX, CY, RAD, aRed, aNow) : '');

      /* 双层星盘反向平滑旋转（速度随转速加快） */
      rot1 = (rot1 + (6 + 46 * rk) * dt) % 360;
      rot2 = (rot2 - (9 + 62 * rk) * dt + 360) % 360;
      ring1.go(rot1);
      ring2.go(rot2);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      gearDia.a('stroke', hot ? RED : GOLD);
      gearTxt.a('fill', hot ? RED : GOLD);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1), gmag = Math.hypot(v.g, v.lat);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      bars[3].go(0, 0, 0, Math.max(0.01, dLim(gmag / 1.5, 0, 1)), 1);
      lVals[0].say(Math.round(v.gas * 100) + '%');
      lVals[1].say(Math.round(v.brake * 100) + '%');
      lVals[2].say(Math.round(air * 100) + '%');
      lVals[3].say(gmag.toFixed(1) + 'G');

      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topTxt.say(Math.round(v.top) + ' km/h');
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
      sealTxt.say(v.lim > 0.2 ? '星辉过载' : v.launch ? '星轨启航' : v.flash > 0.08 ? '星火迸发' : hot ? '升阶契机' : v.on ? '星盘共鸣' : '星夜待机')
        .a('fill', hot ? RED : v.launch ? GOLD : v.flash > 0.08 ? PURP : STAR);
    };
  }
};
