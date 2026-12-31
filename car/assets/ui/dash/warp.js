/* 星舰跃迁：右侧银钛三角翼星际战机冲入虫洞原画 + 左侧旋转离子曲率环与 3D 跃迁星流 HUD */
LOOK.warp = {
  pics: ['warp-bg', 'warp-ring'], fonts: ['Chakra', 'Oxanium'], tone: '#02030a',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, STARS = 26;
    var CX = -370, CY = 435, RAD = 246, A0 = -132, A1 = 132;
    var CYAN = '#3ceeff', VIO = '#a870ff', GOLD = '#ffd478', RED = '#ff3868', WHT = '#f2fbff', DIM = '#8aa8d4';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽三角翼星舰冲入蓝紫曲率虫洞原画（右侧完整呈现战机与虫洞，左侧深邃星海留作舰桥 HUD） */
    D.pic('warp-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#02030a'); });

    /* 3D 跃迁星流光束（从星舰虫洞方位向左深空高速拉长飞逝，不遮挡战机） */
    var starSvg = D.svg(-750, 0, 1500, 1000, 1);
    var starPath1 = starSvg.el('path', {fill: 'none', stroke: CYAN, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-opacity': 0.56});
    var starPath2 = starSvg.el('path', {fill: 'none', stroke: VIO, 'stroke-width': 2.0, 'stroke-linecap': 'round', 'stroke-opacity': 0.48});
    var stars = [];
    for (i = 0; i < STARS; i++) {
      var ang = Math.PI * 0.58 + (i / STARS) * Math.PI * 0.84;
      stars.push({a: ang, r: (i * 0.618) % 1, sp: 0.34 + (i % 5) * 0.14, c: i % 3 === 0});
    }

    /* 左侧旋转离子曲率环（纯 GPU rotate） */
    var ring = D.part('warp-ring', CX, CY, 410, 410, 0.74);

    /* 左侧悬浮半透曲率弧表 + 舰桥底部控制台（右侧 +16..+750 100% 留给星舰与虫洞！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += '<circle cx="' + CX + '" cy="' + CY + '" r="266" fill="rgba(4,8,24,0.62)"/>';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="rgba(60,238,255,0.16)" stroke-width="20" stroke-linecap="round"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".44" stroke-width="20"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 38, a);
      h += txt(p[0], p[1] + 8, R.say(i), 24, i * R.each >= R.red ? RED : '#bceeff');
    }
    h += word(-710, 74, E.name, 32, WHT) + word(-710, 108, E.brief, 20, CYAN);
    h += txt(CX, CY + 48, 'KM/H', 26, CYAN) + txt(CX, CY - 114, R.unit + ' RPM', 19, DIM);

    /* 左下悬浮舰桥遥测舱 */
    h += '<rect x="-712" y="756" width="694" height="186" rx="18" fill="rgba(4,9,26,0.78)" stroke="' + VIO + '" stroke-opacity=".6" stroke-width="2"/>';
    h += word(-684, 802, '推进', 22, CYAN) + word(-684, 856, '反推', 22, RED) + word(-684, 910, blow ? (E.turbo ? '离子' : '增压') : '核心', 22, GOLD);
    [786, 840, 894].forEach(function (yy) { h += '<rect x="-624" y="' + yy + '" width="218" height="16" rx="8" fill="rgba(255,255,255,0.12)"/>'; });
    h += word(-368, 804, '跃迁曲率', 20, DIM) + word(-180, 804, '峰值转速', 20, DIM);
    h += word(-368, 890, '零百加速', 20, DIM) + word(-180, 890, '星际航程', 20, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 130, 820, 830, 1);
    dyn.add('<defs><linearGradient id="wpg" x1="-610" y1="620" x2="-120" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3ceeff"/><stop offset=".6" stop-color="#9458ff"/><stop offset="1" stop-color="#ff3868"/></linearGradient></defs>');
    var revArc = dyn.el('path', {fill: 'none', stroke: 'url(#wpg)', 'stroke-width': 20, 'stroke-linecap': 'round'});
    var spdTxt = dyn.el('text', {x: CX, y: CY + 12, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 164, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = dyn.el('text', {x: CX, y: CY - 142, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 32, fill: CYAN});
    var gearBox = dyn.el('rect', {x: CX - 50, y: CY + 82, width: 100, height: 74, rx: 14, fill: 'rgba(10,18,52,0.88)', stroke: CYAN, 'stroke-width': 3});
    var gearTxt = dyn.el('text', {x: CX, y: CY + 142, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 58, fill: GOLD});
    var statTxt = dyn.el('text', {x: CX, y: CY + 194, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: CYAN}).say('亚光速巡航');

    var warpVal = dyn.el('text', {x: -368, y: 848, 'font-family': 'Chakra', 'font-size': 36, fill: CYAN});
    var peakVal = dyn.el('text', {x: -180, y: 848, 'font-family': 'Oxanium', 'font-size': 34, fill: WHT});
    var bestVal = dyn.el('text', {x: -368, y: 928, 'font-family': 'Oxanium', 'font-size': 34, fill: GOLD});
    var distVal = dyn.el('text', {x: -180, y: 928, 'font-family': 'Oxanium', 'font-size': 32, fill: VIO});

    var bars = [
      D.div(-624, 786, 218, 16, 'background:linear-gradient(90deg,#1ea8ff,#3ceeff);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 840, 218, 16, 'background:linear-gradient(90deg,#d02050,#ff5078);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 894, 218, 16, 'background:linear-gradient(90deg,#7c48ff,#ffd478);border-radius:8px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot = 0, sTick = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05), spK = dLim(v.kmh / 260, 0, 1.4);
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, A0 + (A1 - A0) * rk) : '');
      rot = (rot + (10 + 72 * rk) * dt) % 360;
      ring.go(rot);

      /* 3D 曲率星流向左推进（25Hz 节流） */
      sTick += dt;
      if (sTick > 0.036 || !starPath1.was.d) {
        var step = Math.max(0.036, sTick); sTick = 0;
        var p1 = '', p2 = '', spdMul = 0.22 + spK * 1.5 + rk * 0.4, tailK = 14 + spK * 110 + rk * 32;
        for (var j = 0; j < STARS; j++) {
          var st = stars[j];
          st.r = (st.r + st.sp * spdMul * step) % 1;
          var r0 = 260 + st.r * st.r * 780, r1 = r0 + tailK * (0.25 + st.r);
          var ca = Math.cos(st.a), sa = Math.sin(st.a);
          var seg = 'M' + dNum(280 + ca * r0) + ' ' + dNum(460 + sa * r0) + 'L' + dNum(280 + ca * r1) + ' ' + dNum(460 + sa * r1);
          if (st.c) p2 += seg; else p1 += seg;
        }
        starPath1.a('d', p1); starPath2.a('d', p2);
      }

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      gearBox.a('stroke', hot ? RED : CYAN);
      statTxt.say(v.lim > 0.2 ? '跃迁临界' : v.kmh > 180 ? '曲率跃迁中' : v.launch ? '引擎点火' : v.on ? '亚光速巡航' : '反应堆休眠')
        .a('fill', hot ? RED : v.kmh > 180 ? GOLD : CYAN);

      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);

      warpVal.say((v.kmh / 100 * 0.45).toFixed(2) + ' C');
      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
