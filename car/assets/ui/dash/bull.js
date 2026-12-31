/* 蛮牛超跑：兰博基尼风格六边形主转速环 + Y 字锋利光刃 + 驾驶模式联动 */
LOOK.bull = {
  pics: ['bull-bg'], fonts: ['Saira', 'Oxanium'], tone: '#07080a',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 48;
    var CX = 0, CY = 500, A0 = -130, A1 = 130, RAD = 308;
    var ORG = '#ff6a00', LIME = '#d6ff1e', RED = '#ff1c34', WHT = '#f7f9fc', DIM = '#929aa8';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('bull-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07080a'); });

    /* 静态六边形内盘锋利径向刻度（48 格刀锋刻度） */
    var s = D.svg(-750, 0, 1500, 1000), h = '', segs = [];
    for (i = 0; i < N; i++) {
      var a = A0 + (A1 - A0) * i / (N - 1), b = A0 + (A1 - A0) * (i + 0.72) / (N - 1);
      segs.push(dRing(CX, CY, RAD - 32, RAD, a, b));
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + segs.slice(0, cr).join('') + '" fill="#22252d"/><path d="' + segs.slice(cr).join('') + '" fill="#421218"/>';
    for (i = 0; i <= R.n; i++) {
      var ai = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 60, ai);
      h += txt(p[0], p[1] + 12, R.say(i), 36, i * R.each >= R.red ? RED : '#dce2ec');
    }
    h += txt(CX, CY + 62, 'KM/H', 30, ORG, 'middle', 'Oxanium') + txt(CX, CY - 148, R.unit + ' RPM', 22, DIM, 'middle', 'Oxanium');
    h += word(0, 96, E.name, 34, WHT, 'middle') + word(0, 128, E.brief, 22, ORG, 'middle');

    /* 左六边翼舱：驾驶模式 + 三条锋利斜切踏板条 */
    h += word(-686, 206, '驾驶模式', 22, DIM);
    h += word(-686, 390, '油门踏板', 22, WHT) + word(-686, 536, '碳陶制动', 22, WHT) + word(-686, 682, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气出力', 22, WHT);
    [412, 558, 704].forEach(function (yy) { h += '<path d="M-686 ' + yy + 'h296l-12 24h-296z" fill="#1c1f26"/>'; });

    /* 右六边翼舱：六边形 G 值仪 + 成绩 */
    h += word(686, 206, '离心六边仪', 24, ORG, 'end');
    function hexPath(cx, cy, r) {
      var d = '';
      for (var k = 0; k < 6; k++) { var ang = k * Math.PI / 3; d += (k ? 'L' : 'M') + dNum(cx + Math.cos(ang) * r) + ' ' + dNum(cy + Math.sin(ang) * r); }
      return d + 'z';
    }
    h += '<path d="' + hexPath(544, 348, 102) + hexPath(544, 348, 56) + '" fill="none" stroke="#ff6a00" stroke-opacity=".35" stroke-width="2"/>';
    h += '<path d="M442 348H646M544 246V450" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>';
    h += word(416, 536, '峰值转速', 22, DIM) + word(416, 626, '零百加速', 22, DIM) + word(416, 716, '极速纪录', 22, DIM) + word(416, 806, '累计里程', 22, DIM);
    s.add(h);

    /* 中央动态刀锋转速扇区 + 锋利斜体速度 + 挡位六角牌 */
    var cSvg = D.svg(-340, 160, 680, 680, 1);
    var pLime = cSvg.el('path', {fill: LIME});
    var pOrg = cSvg.el('path', {fill: ORG});
    var pRed = cSvg.el('path', {fill: RED});
    var setSeg = memo(function (n) {
      var mid = Math.round(cr * 0.62);
      pLime.a('d', segs.slice(0, Math.min(n, mid)).join(''));
      pOrg.a('d', n > mid ? segs.slice(mid, Math.min(n, cr)).join('') : '');
      pRed.a('d', n > cr ? segs.slice(cr, n).join('') : '');
    });
    var spdTxt = cSvg.el('text', {x: CX, y: CY + 18, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 224, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = cSvg.el('text', {x: CX, y: CY - 182, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 40, fill: LIME});
    var gearHex = cSvg.el('path', {d: 'M-58 634L-34 590H34L58 634L34 678H-34z', fill: '#1e1008', stroke: ORG, 'stroke-width': 4});
    var gearTxt = cSvg.el('text', {x: CX, y: 660, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 76, fill: ORG});

    /* 左右翼动态数值与斜切条 */
    var sideSvg = D.svg(-710, 210, 1420, 630, 1);
    var modeBg = sideSvg.el('path', {d: 'M-686 226h284l-18 68h-284z', fill: '#1f2418', stroke: LIME, 'stroke-width': 3});
    var modeTxt = sideSvg.el('text', {x: -552, y: 274, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 36, fill: LIME}).say('街道模式');
    var barPaths = [LIME, RED, ORG].map(function (c) { return sideSvg.el('path', {fill: c}); });
    var lPcts = [390, 536, 682].map(function (y) { return sideSvg.el('text', {x: -396, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 28, fill: WHT}); });
    var gDot = sideSvg.el('circle', {cx: 544, cy: 348, r: 10, fill: LIME, stroke: '#fff', 'stroke-width': 3.5});
    var gVal = sideSvg.el('text', {x: 544, y: 478, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 30, fill: WHT});
    var peakVal = sideSvg.el('text', {x: 686, y: 540, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: WHT});
    var bestVal = sideSvg.el('text', {x: 686, y: 630, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: LIME});
    var topVal = sideSvg.el('text', {x: 686, y: 720, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: WHT});
    var distVal = sideSvg.el('text', {x: 686, y: 810, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 36, fill: ORG});

    function slant(yy, k) {
      var w = Math.max(4, 296 * dLim(k, 0, 1));
      return 'M-686 ' + yy + 'h' + dNum(w) + 'l-12 24h' + dNum(-w) + 'z';
    }
    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red;
      setSeg(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = u > 0.92 || v.lim > 0.2;
      gearHex.a('stroke', hot ? RED : ORG);
      gearTxt.a('fill', hot ? RED : ORG);

      /* 驾驶模式随工况无缝切换：赛道 / 运动 / 街道 */
      var corsa = u > 0.72 || v.launch || v.lim > 0.2, sport = !corsa && (u > 0.42 || v.gas > 0.5);
      modeBg.a('fill', corsa ? '#3d0e14' : sport ? '#381e0a' : '#1b2610').a('stroke', corsa ? RED : sport ? ORG : LIME);
      modeTxt.say(corsa ? '赛道模式' : sport ? '运动模式' : '街道模式').a('fill', corsa ? '#ff5868' : sport ? ORG : LIME);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      barPaths[0].a('d', slant(412, v.gas));
      barPaths[1].a('d', slant(558, v.brake));
      barPaths[2].a('d', slant(704, air));
      lPcts[0].say(Math.round(v.gas * 100) + '%');
      lPcts[1].say(Math.round(v.brake * 100) + '%');
      lPcts[2].say(Math.round(air * 100) + '%');

      gDot.a('cx', dNum(544 + dLim(v.lat, -1.4, 1.4) * 68)).a('cy', dNum(348 + dLim(v.g, -1.4, 1.4) * 68));
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top) + ' km/h');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
    };
  }
};
