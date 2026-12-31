/* 纳米战甲：AR 头盔全息目镜 HUD + 旋转光学虹膜 + 动态锁定准星 */
LOOK.visor = {
  pics: ['visor-bg', 'visor-iris', 'visor-lock'], fonts: ['Chakra', 'Oxanium'], tone: '#020810',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var CX = 0, CY = 500, RAD = 304, A0 = -132, A1 = 132;
    var CYAN = '#36eeff', GOLD = '#ffd25a', RED = '#ff3850', WHT = '#eefbff', DIM = '#74b4cc';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('visor-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#020810'); });

    /* 中央全息虹膜校准环（GPU 旋转）+ 追踪 G 值的半透锁定准星（GPU 平移） */
    var iris = D.part('visor-iris', CX, CY, 360, 360, 1);
    var lock = D.part('visor-lock', 0, 0, 60, 60, 0.72).fade(0.68);

    /* 静态 AR 标尺与左右悬浮全息栏 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="#0c2d42" stroke-width="22"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".45" stroke-width="22"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 42, a);
      h += txt(p[0], p[1] + 9, R.say(i), 26, i * R.each >= R.red ? RED : CYAN);
    }
    h += txt(CX, CY + 54, 'KM/H', 28, GOLD) + txt(CX, CY - 134, R.unit + ' RPM', 20, DIM);

    /* 顶部弧形眉骨区标题 */
    h += word(-520, 118, E.name, 28, WHT) + word(520, 118, E.brief, 22, CYAN, 'end');

    /* 左侧悬浮 AR 窗：战甲能量核心与踏板 */
    h += word(-694, 268, '能量核心', 26, GOLD) + txt(-420, 268, 'ARC CORE', 18, CYAN, 'end');
    h += '<path d="M-694 288H-420" stroke="' + CYAN + '" stroke-opacity=".4" stroke-width="1.5"/>';
    var LROWS = [['推进油门', 376], ['气动制动', 514], [blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气增压', 652]];
    LROWS.forEach(function (r) {
      h += word(-694, r[1], r[0], 22, WHT) + '<rect x="-694" y="' + (r[1] + 18) + '" width="272" height="18" rx="4" fill="#082436" stroke="' + CYAN + '" stroke-opacity=".45" stroke-width="1.5"/>';
    });

    /* 右侧悬浮 AR 窗：飞行战术遥测 */
    h += word(422, 268, '战术遥测', 26, GOLD) + txt(694, 268, 'HUD LINK', 18, CYAN, 'end');
    h += '<path d="M422 288H694" stroke="' + CYAN + '" stroke-opacity=".4" stroke-width="1.5"/>';
    h += word(422, 366, '核心出力', 22, DIM) + word(422, 470, '峰值转速', 22, DIM) + word(422, 574, '零百加速', 22, DIM) + word(422, 678, '飞行过载', 22, DIM) + word(422, 748, '航程', 22, DIM);
    s.add(h);

    /* 中央全息弧 + 读数 + 挡位 */
    var cSvg = D.svg(-350, 160, 700, 680, 1);
    cSvg.add('<defs><linearGradient id="vsg" x1="-300" y1="680" x2="300" y2="280" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#36eeff"/><stop offset=".68" stop-color="#ffd25a"/><stop offset="1" stop-color="#ff3850"/></linearGradient></defs>');
    var revArc = cSvg.el('path', {fill: 'none', stroke: 'url(#vsg)', 'stroke-width': 22});
    var spdTxt = cSvg.el('text', {x: CX, y: CY + 14, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 184, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = cSvg.el('text', {x: CX, y: CY - 166, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: CYAN});
    var gearRing = cSvg.el('rect', {x: -54, y: CY + 96, width: 108, height: 82, rx: 14, fill: 'rgba(6,32,52,0.85)', stroke: GOLD, 'stroke-width': 3});
    var gearTxt = cSvg.el('text', {x: CX, y: CY + 160, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 64, fill: GOLD});
    var statTxt = cSvg.el('text', {x: CX, y: CY + 220, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: CYAN}).say('目标锁定');

    /* 左侧能量条 */
    var bars = [
      D.div(-692, 396, 268, 14, 'background:linear-gradient(90deg,#18b8e8,#36eeff);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(-692, 534, 268, 14, 'background:linear-gradient(90deg,#cc1838,#ff4a68);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(-692, 672, 268, 14, 'background:linear-gradient(90deg,#d89618,#ffd25a);border-radius:3px;transform-origin:0 50%;will-change:transform')
    ];
    var sideSvg = D.svg(-710, 320, 1420, 480, 1);
    var lPcts = [376, 514, 652].map(function (y) { return sideSvg.el('text', {x: -422, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 28, fill: CYAN}); });
    var pwrVal = sideSvg.el('text', {x: 694, y: 372, 'text-anchor': 'end', 'font-family': 'Chakra', 'font-size': 46, fill: GOLD});
    var peakVal = sideSvg.el('text', {x: 694, y: 474, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: WHT});
    var bestVal = sideSvg.el('text', {x: 694, y: 578, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: CYAN});
    var gVal = sideSvg.el('text', {x: 694, y: 682, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: GOLD});
    var distVal = sideSvg.el('text', {x: 694, y: 752, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 32, fill: WHT});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, dt = dLim(v.dt, 0, 0.05);
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, A0 + (A1 - A0) * rk) : '');

      rot = (rot + (7 + 48 * rk) * dt) % 360;
      iris.go(rot);
      /* 目标准星平滑跟踪当前加速度矢量 */
      lock.go(0, dLim(v.lat * 110, -145, 145), 500 + dLim(v.g * 90, -125, 125));

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = u > 0.92 || v.lim > 0.2;
      gearRing.a('stroke', hot ? RED : GOLD);
      statTxt.say(v.lim > 0.2 ? '核心过载' : v.launch ? '全推力弹射' : hot ? '升挡建议' : v.on ? '全息巡航' : '战甲休眠').a('fill', hot ? RED : CYAN);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      lPcts[0].say(Math.round(v.gas * 100) + '%');
      lPcts[1].say(Math.round(v.brake * 100) + '%');
      lPcts[2].say(Math.round(air * 100) + '%');

      var pwr = v.on ? Math.min(200, Math.round(28 + rk * 72 + v.load * 0.45)) : 0;
      pwrVal.say(pwr + '%').a('fill', pwr > 110 ? RED : GOLD);
      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
    };
  }
};
