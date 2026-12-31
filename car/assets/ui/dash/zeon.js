/* 赤红独眼：吉翁绯红重甲座舱 + 顶部左右滑动独眼光学传感器 + 三倍速主弧 */
LOOK.zeon = {
  pics: ['zeon-bg', 'zeon-eye'], fonts: ['Chakra', 'Mono'], tone: '#070204',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var CX = 0, CY = 568, RAD = 276, A0 = -128, A1 = 128;
    var RED = '#ff2846', PINK = '#ff5498', GLD = '#f2bc44', WHT = '#fff2f4', DIM = '#b57b84';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="Mono" font-size="' + (z || 24) + '" fill="' + (f || WHT) + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('zeon-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#070204'); });

    /* 顶部招牌单眼传感器：在黑色弧槽内随侧倾横向 G 平滑滑动！（纯 GPU translateX） */
    var eye = D.part('zeon-eye', 0, 124, 170, 60, 1);

    /* 静态标尺与面板标签 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 中央转速主弧暗轨 + 红线区 */
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="#2c0c12" stroke-width="26"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".42" stroke-width="26"/>';
    h += '<path d="' + dTicks(CX, CY, RAD - 22, RAD - 12, A0, A1, R.n * 2, 2) + '" stroke="#88424c" stroke-width="2"/>';
    h += '<path d="' + dTicks(CX, CY, RAD - 32, RAD - 12, A0, A1, R.n) + '" stroke="' + GLD + '" stroke-width="3.5"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 56, a);
      h += mono(p[0], p[1] + 9, R.say(i), 26, i * R.each >= R.red ? RED : '#f2c8cc');
    }
    h += word(0, 246, E.name, 30, GLD, 'middle') + word(0, 274, E.brief, 20, DIM, 'middle');
    h += mono(0, CY + 54, 'KM/H', 26, GLD) + mono(0, CY - 122, R.unit + ' RPM', 20, DIM);

    /* 左舱：推力与液压能量列 */
    h += word(-686, 266, '推进出力', 28, GLD) + '<path d="M-686 286H-402" stroke="' + RED + '" stroke-opacity=".5" stroke-width="2"/>';
    var LROWS = [['主推进油门', 360], ['反向制动', 506], [blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气出力', 652]];
    LROWS.forEach(function (r) {
      h += word(-686, r[1], r[0], 22, WHT) + '<rect x="-686" y="' + (r[1] + 20) + '" width="282" height="22" rx="4" fill="#260a10" stroke="#7c1c28" stroke-width="1.5"/>';
    });
    h += word(-686, 804, '横向过载', 22, DIM);

    /* 右舱：单眼索敌雷达 + 作战记录 */
    h += word(402, 266, '单眼雷达', 28, GLD) + '<path d="M402 286H686" stroke="' + RED + '" stroke-opacity=".5" stroke-width="2"/>';
    [106, 70, 35].forEach(function (r) { h += '<circle cx="544" cy="436" r="' + r + '" fill="none" stroke="#ff3858" stroke-opacity=".3" stroke-width="1.8"/>'; });
    h += '<path d="M432 436H656M544 324V548" stroke="#ff3858" stroke-opacity=".28" stroke-width="1.5"/>';
    h += word(402, 622, '峰值转速', 22, DIM) + word(402, 712, '零百加速', 22, DIM) + word(402, 802, '历史极速', 22, DIM) + word(402, 892, '作战里程', 22, DIM);
    s.add(h);

    /* 中央动态主弧与大字读数 */
    var cSvg = D.svg(-330, 270, 660, 660, 1);
    cSvg.add('<defs><linearGradient id="zng" x1="-260" y1="700" x2="260" y2="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f2bc44"/><stop offset=".6" stop-color="#ff5a28"/><stop offset="1" stop-color="#ff1c42"/></linearGradient></defs>');
    var revArc = cSvg.el('path', {fill: 'none', stroke: 'url(#zng)', 'stroke-width': 26});
    var spdTxt = cSvg.el('text', {x: 0, y: CY + 12, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 186, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = cSvg.el('text', {x: 0, y: CY - 154, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 34, fill: GLD});
    var gearBox = cSvg.el('rect', {x: -58, y: CY + 102, width: 116, height: 84, rx: 10, fill: '#2a0910', stroke: GLD, 'stroke-width': 3.5});
    var gearTxt = cSvg.el('text', {x: 0, y: CY + 168, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 68, fill: GLD});
    var speedTag = cSvg.el('text', {x: 0, y: CY + 234, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 26, fill: PINK}).say('常规出力');

    /* 左栏 3 条推进条 */
    var bars = [
      D.div(-684, 382, 278, 18, 'background:linear-gradient(90deg,#cc8818,#ffd24c);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(-684, 528, 278, 18, 'background:linear-gradient(90deg,#a81024,#ff2846);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(-684, 674, 278, 18, 'background:linear-gradient(90deg,#d81868,#ff64a8);border-radius:3px;transform-origin:0 50%;will-change:transform')
    ];
    var sideSvg = D.svg(-710, 310, 1420, 610, 1);
    var lPcts = [360, 506, 652].map(function (y) { return sideSvg.el('text', {x: -404, y: y, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 26, fill: GLD}); });
    var gTxt = sideSvg.el('text', {x: -404, y: 808, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 36, fill: PINK});
    /* 雷达动点与扫线 */
    var radDot = sideSvg.el('circle', {cx: 544, cy: 436, r: 9, fill: PINK, stroke: '#fff', 'stroke-width': 3});
    var peakVal = sideSvg.el('text', {x: 686, y: 626, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 36, fill: WHT});
    var bestVal = sideSvg.el('text', {x: 686, y: 716, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 36, fill: GLD});
    var topVal = sideSvg.el('text', {x: 686, y: 806, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 36, fill: WHT});
    var distVal = sideSvg.el('text', {x: 686, y: 896, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 34, fill: PINK});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var eyeX = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, dt = dLim(v.dt, 0, 0.05);
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, A0 + (A1 - A0) * rk) : '');

      /* 独眼传感器平滑扫描：直行微微巡逻，过弯紧盯弯心！ */
      var tgtEye = Math.abs(v.lat) > 0.08 ? dLim(v.lat * 340, -470, 470) : Math.sin(v.t * 1.4) * 260;
      eyeX += (tgtEye - eyeX) * Math.min(1, dt * 6);
      eye.go(0, eyeX, 0, 0.92 + 0.14 * rk);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var fast3 = u > 0.78 || v.kmh > 140;
      gearBox.a('stroke', u > 0.92 ? RED : GLD);
      speedTag.say(v.lim > 0.2 ? '推进器临界' : fast3 ? '三倍速突击' : v.on ? '常规出力' : '独眼休眠').a('fill', fast3 ? GLD : PINK);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      lPcts[0].say(Math.round(v.gas * 100) + '%');
      lPcts[1].say(Math.round(v.brake * 100) + '%');
      lPcts[2].say(Math.round(air * 100) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      radDot.a('cx', dNum(544 + dLim(v.lat, -1.4, 1.4) * 72)).a('cy', dNum(436 + dLim(v.g, -1.4, 1.4) * 72));
      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top));
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
