/* 星际跃迁：深空曲率隧道 + 随车速拉长的 3D 星流光束 + 旋转离子曲率环 */
LOOK.warp = {
  pics: ['warp-bg', 'warp-ring'], fonts: ['Chakra', 'Oxanium'], tone: '#020208',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, STARS = 34;
    var CX = 0, CY = 490, RAD = 344, A0 = -132, A1 = 132;
    var CYAN = '#3ceeff', VIO = '#a870ff', GOLD = '#ffd478', RED = '#ff3868', WHT = '#f2fbff', DIM = '#8aa2cc';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('warp-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#020208'); });

    /* 深空曲率星流（单 path 34 道放射星线，车速越快越拉长！） */
    var starSvg = D.svg(-750, 0, 1500, 1000, 1);
    var starPath1 = starSvg.el('path', {fill: 'none', stroke: CYAN, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-opacity': 0.72});
    var starPath2 = starSvg.el('path', {fill: 'none', stroke: VIO, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-opacity': 0.58});
    var stars = [];
    for (i = 0; i < STARS; i++) {
      var ang = (i * 2.39996) % (Math.PI * 2);
      stars.push({a: ang, r: (i * 0.618) % 1, sp: 0.35 + (i % 5) * 0.14, c: i % 3 === 0});
    }

    /* 旋转离子曲率环（纯 GPU rotate） */
    var ring = D.part('warp-ring', CX, CY, 410, 410, 1);

    /* 静态标尺与左右太空舰桥翼栏 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="#141e44" stroke-width="20" stroke-linecap="round"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".42" stroke-width="20"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 42, a);
      h += txt(p[0], p[1] + 9, R.say(i), 26, i * R.each >= R.red ? RED : '#bceeff');
    }
    h += txt(CX, CY + 54, 'KM/H', 28, CYAN) + txt(CX, CY - 146, R.unit + ' RPM', 20, DIM);

    /* 左翼：舰体与引擎能量条 */
    h += word(-599, 206, E.name, 28, WHT, 'middle') + word(-599, 240, E.brief, 19, CYAN, 'middle');
    h += '<path d="M-706 266H-492" stroke="' + CYAN + '" stroke-opacity=".4" stroke-width="1.5"/>';
    var LROWS = [['曲率推进', 350], ['反推制动', 488], [blow ? (E.turbo ? '离子增压' : '机械增压') : '核心出力', 626], ['过载引力', 754]];
    LROWS.forEach(function (r, idx) {
      h += word(-704, r[1], r[0], 22, WHT);
      if (idx < 3) h += '<rect x="-704" y="' + (r[1] + 18) + '" width="210" height="16" rx="8" fill="#101a3e"/>';
    });

    /* 右翼：跃迁曲率因子与航行日志 */
    h += word(599, 206, '曲率导航', 28, VIO, 'middle');
    h += '<path d="M492 234H706" stroke="' + VIO + '" stroke-opacity=".4" stroke-width="1.5"/>';
    h += word(496, 294, '跃迁曲率', 22, DIM) + word(496, 424, '峰值转速', 22, DIM) + word(496, 554, '零百加速', 22, DIM) + word(496, 684, '星际航程', 22, DIM);
    s.add(h);

    /* 中央主读数与曲率弧 */
    var cSvg = D.svg(-380, 120, 760, 760, 1);
    cSvg.add('<defs><linearGradient id="wpg" x1="-320" y1="680" x2="320" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3ceeff"/><stop offset=".6" stop-color="#9458ff"/><stop offset="1" stop-color="#ff3868"/></linearGradient></defs>');
    var revArc = cSvg.el('path', {fill: 'none', stroke: 'url(#wpg)', 'stroke-width': 20, 'stroke-linecap': 'round'});
    var spdTxt = cSvg.el('text', {x: CX, y: CY + 14, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 192, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = cSvg.el('text', {x: CX, y: CY - 180, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: CYAN});
    var gearDia = cSvg.el('rect', {x: -54, y: CY + 100, width: 108, height: 82, rx: 14, fill: 'rgba(12,20,54,0.85)', stroke: CYAN, 'stroke-width': 3});
    var gearTxt = cSvg.el('text', {x: CX, y: CY + 164, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 64, fill: GOLD});
    var statTxt = cSvg.el('text', {x: CX, y: CY + 226, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: CYAN}).say('亚光速巡航');

    /* 侧翼进度条与读数 */
    var bars = [
      D.div(-704, 368, 210, 16, 'background:linear-gradient(90deg,#1ea8ff,#3ceeff);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-704, 506, 210, 16, 'background:linear-gradient(90deg,#d02050,#ff5078);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-704, 644, 210, 16, 'background:linear-gradient(90deg,#7c48ff,#ffd478);border-radius:8px;transform-origin:0 50%;will-change:transform')
    ];
    var sideSvg = D.svg(-720, 260, 1440, 560, 1);
    var lPcts = [350, 488, 626].map(function (y) { return sideSvg.el('text', {x: -494, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 26, fill: CYAN}); });
    var gTxt = sideSvg.el('text', {x: -494, y: 758, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 34, fill: GOLD});
    var warpVal = sideSvg.el('text', {x: 704, y: 356, 'text-anchor': 'end', 'font-family': 'Chakra', 'font-size': 46, fill: CYAN});
    var peakVal = sideSvg.el('text', {x: 704, y: 486, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 40, fill: WHT});
    var bestVal = sideSvg.el('text', {x: 704, y: 616, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 40, fill: GOLD});
    var distVal = sideSvg.el('text', {x: 704, y: 746, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 36, fill: VIO});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot = 0, sTick = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05), spK = dLim(v.kmh / 260, 0, 1.4);
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, A0 + (A1 - A0) * rk) : '');
      rot = (rot + (10 + 78 * rk) * dt) % 360;
      ring.go(rot);

      /* 3D 跃迁星流推进（25Hz 节流，速度越快星轨拉得越长！） */
      sTick += dt;
      if (sTick > 0.036 || !starPath1.was.d) {
        var step = Math.max(0.036, sTick); sTick = 0;
        var p1 = '', p2 = '', spdMul = 0.22 + spK * 1.65 + rk * 0.45, tailK = 12 + spK * 120 + rk * 36;
        for (var j = 0; j < STARS; j++) {
          var st = stars[j];
          st.r = (st.r + st.sp * spdMul * step) % 1;
          var r0 = 180 + st.r * st.r * 580, r1 = r0 + tailK * (0.25 + st.r);
          var ca = Math.cos(st.a), sa = Math.sin(st.a);
          var seg = 'M' + dNum(CX + ca * r0) + ' ' + dNum(CY + sa * r0) + 'L' + dNum(CX + ca * r1) + ' ' + dNum(CY + sa * r1);
          if (st.c) p2 += seg; else p1 += seg;
        }
        starPath1.a('d', p1); starPath2.a('d', p2);
      }

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      gearDia.a('stroke', hot ? RED : CYAN);
      statTxt.say(v.lim > 0.2 ? '跃迁临界' : v.kmh > 180 ? '曲率跃迁中' : v.launch ? '引擎点火' : v.on ? '亚光速巡航' : '反应堆休眠')
        .a('fill', hot ? RED : v.kmh > 180 ? GOLD : CYAN);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      lPcts[0].say(Math.round(v.gas * 100) + '%');
      lPcts[1].say(Math.round(v.brake * 100) + '%');
      lPcts[2].say(Math.round(air * 100) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      warpVal.say((v.kmh / 100 * 0.45).toFixed(2) + ' C');
      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
    };
  }
};
