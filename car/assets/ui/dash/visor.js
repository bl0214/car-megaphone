/* 机甲少女：右侧银发全息蓝翼动漫女机师立绘 + 左侧旋转光学虹膜 HUD */
LOOK.visor = {
  pics: ['visor-bg', 'visor-iris'], fonts: ['Chakra', 'Oxanium'], tone: '#030812',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var CX = -370, CY = 435, RAD = 246, A0 = -132, A1 = 132;
    var CYAN = '#36eeff', GOLD = '#ffd25a', RED = '#ff3858', WHT = '#eefbff', DIM = '#8ecae0';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽银发机甲少女原画（人物与蓝晶光翼完整占据右侧，左侧为深邃星空舰桥窗） */
    D.pic('visor-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#030812'); });

    /* 左侧旋转全息光学虹膜（纯 GPU 旋转，零消耗！） */
    var iris = D.part('visor-iris', CX, CY, 360, 360, 0.8);

    /* 左侧透明全息弧表 + 底部数据卡（右侧 +10..+750 100% 留给动漫机甲少女！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += '<circle cx="' + CX + '" cy="' + CY + '" r="264" fill="rgba(4,16,30,0.62)"/>';
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="rgba(54,238,255,0.18)" stroke-width="20"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + RED + '" stroke-opacity=".46" stroke-width="20"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 38, a);
      h += txt(p[0], p[1] + 8, R.say(i), 24, i * R.each >= R.red ? RED : CYAN);
    }
    h += word(-710, 74, E.name, 32, WHT) + word(-710, 108, E.brief, 20, CYAN);
    h += txt(CX, CY + 48, 'KM/H', 26, GOLD) + txt(CX, CY - 114, R.unit + ' RPM', 19, DIM);

    /* 左下悬浮透明玻璃信息板 */
    h += '<rect x="-712" y="758" width="690" height="184" rx="18" fill="rgba(4,18,34,0.76)" stroke="' + CYAN + '" stroke-opacity=".55" stroke-width="2"/>';
    h += word(-684, 804, '油门', 22, CYAN) + word(-684, 858, '制动', 22, RED) + word(-684, 912, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 22, GOLD);
    [788, 842, 896].forEach(function (yy) { h += '<rect x="-624" y="' + yy + '" width="224" height="16" rx="8" fill="rgba(255,255,255,0.12)"/>'; });
    h += word(-366, 806, '峰值转速', 20, DIM) + word(-182, 806, '零百加速', 20, DIM) + word(-366, 892, '离心载荷', 20, DIM) + word(-182, 892, '巡航里程', 20, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 130, 820, 830, 1);
    dyn.add('<defs><linearGradient id="vsg" x1="-610" y1="620" x2="-120" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#36eeff"/><stop offset=".68" stop-color="#ffd25a"/><stop offset="1" stop-color="#ff3858"/></linearGradient></defs>');
    var revArc = dyn.el('path', {fill: 'none', stroke: 'url(#vsg)', 'stroke-width': 20});
    var spdTxt = dyn.el('text', {x: CX, y: CY + 12, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 164, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = dyn.el('text', {x: CX, y: CY - 142, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 32, fill: CYAN});
    var gearBox = dyn.el('rect', {x: CX - 50, y: CY + 82, width: 100, height: 74, rx: 14, fill: 'rgba(6,30,52,0.9)', stroke: GOLD, 'stroke-width': 3});
    var gearTxt = dyn.el('text', {x: CX, y: CY + 142, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 58, fill: GOLD});
    var statTxt = dyn.el('text', {x: CX, y: CY + 194, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: CYAN}).say('星翼同步');

    var peakVal = dyn.el('text', {x: -366, y: 850, 'font-family': 'Oxanium', 'font-size': 36, fill: WHT});
    var bestVal = dyn.el('text', {x: -182, y: 850, 'font-family': 'Oxanium', 'font-size': 36, fill: CYAN});
    var gVal = dyn.el('text', {x: -366, y: 930, 'font-family': 'Oxanium', 'font-size': 32, fill: GOLD});
    var distVal = dyn.el('text', {x: -182, y: 930, 'font-family': 'Oxanium', 'font-size': 32, fill: WHT});

    var bars = [
      D.div(-624, 788, 224, 16, 'background:linear-gradient(90deg,#18b8e8,#36eeff);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 842, 224, 16, 'background:linear-gradient(90deg,#cc1838,#ff4a68);border-radius:8px;transform-origin:0 50%;will-change:transform'),
      D.div(-624, 896, 224, 16, 'background:linear-gradient(90deg,#d89618,#ffd25a);border-radius:8px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, dt = dLim(v.dt, 0, 0.05);
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, A0 + (A1 - A0) * rk) : '');
      rot = (rot + (8 + 50 * rk) * dt) % 360;
      iris.go(rot);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = u > 0.92 || v.lim > 0.2;
      gearBox.a('stroke', hot ? RED : GOLD);
      statTxt.say(v.lim > 0.2 ? '核心过载' : v.launch ? '全推力弹射' : hot ? '升挡建议' : v.on ? '星翼同步' : '待机中').a('fill', hot ? RED : CYAN);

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
