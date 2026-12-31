/* 热血漫画：高对比黑白网点四格分镜 + 径向速度线 + 朱红动作印章 */
LOOK.manga = {
  pics: ['manga-bg'], fonts: ['Saira', 'Oxanium'], tone: '#f2ede2',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 34;
    var INK = '#100f12', RED = '#e6221c', PAPER = '#f8f4ea', DIM = '#55505a';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || INK) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('manga-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#100f12'); });

    /* 静态分镜标题、刻度与条框 */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];
    /* 顶部第一格：车名黑标 + 34 格斜切粗墨转速柱 */
    h += word(-716, 84, E.name, 32, PAPER) + word(-430, 84, E.brief, 24, INK);
    h += txt(714, 84, R.unit + ' RPM', 26, RED, 'end', 'Oxanium');
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), bx = -708 + i * 41.6, bh = 52 + 64 * t;
      cells.push('M' + dNum(bx + 12) + ' ' + dNum(240 - bh) + 'h30l-12 ' + dNum(bh) + 'h-30z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="#ddd6c8" stroke="' + INK + '" stroke-width="2"/>';
    h += '<path d="' + cells.slice(cr).join('') + '" fill="#f4cbc8" stroke="' + RED + '" stroke-width="2"/>';
    for (i = 0; i <= R.n; i++) {
      var tx = -700 + 1400 * i / R.n;
      h += txt(dLim(tx, -708, 708), 274, R.say(i), 26, i * R.each >= R.red ? RED : INK, 'middle', 'Oxanium');
    }

    /* 主格：KM/H 粗黑底标 */
    h += '<path d="M-360 666H-160L-172 718H-372z" fill="' + INK + '"/>' + txt(-266, 704, 'KM/H', 32, PAPER, 'middle', 'Oxanium');
    /* 右格：油门/刹车粗黑反白条框 */
    h += word(268, 600, '油门', 26, PAPER) + word(268, 688, '刹车', 26, PAPER);
    h += '<rect x="342" y="576" width="352" height="30" fill="#2c2930" stroke="' + PAPER + '" stroke-width="2.5"/>';
    h += '<rect x="342" y="664" width="352" height="30" fill="#2c2930" stroke="' + PAPER + '" stroke-width="2.5"/>';

    /* 底部三格标题 */
    h += word(-710, 842, '峰值转速', 24, DIM) + word(-454, 842, '零百加速', 24, DIM);
    h += word(-174, 842, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气负荷', 24, DIM) + word(64, 842, '离心载荷', 24, DIM);
    h += word(318, 842, '行驶里程', 24, '#c4beb2') + word(540, 842, '历史极速', 24, '#c4beb2');
    s.add(h);

    /* 动态转速粗墨格 */
    var revSvg = D.svg(-740, 100, 1480, 160, 1);
    var rInk = revSvg.el('path', {fill: INK});
    var rRed = revSvg.el('path', {fill: RED});
    var setRev = memo(function (n) {
      rInk.a('d', cells.slice(0, Math.min(n, cr)).join(''));
      rRed.a('d', n > cr ? cells.slice(cr, n).join('') : '');
    });

    /* 主格巨型漫画速度 + 动态动作气泡 */
    var mainSvg = D.svg(-740, 310, 990, 460, 1);
    var spdBack = mainSvg.el('text', {x: -250, y: 632, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 294, fill: RED, style: 'font-feature-settings:"tnum"'});
    var spdTxt = mainSvg.el('text', {x: -262, y: 620, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 294, fill: INK, stroke: PAPER, 'stroke-width': 12, 'paint-order': 'stroke', style: 'font-feature-settings:"tnum"'});
    var rpmTxt = mainSvg.el('text', {x: -698, y: 382, 'font-family': 'Oxanium', 'font-size': 40, fill: INK});
    var actBg = mainSvg.el('path', {d: 'M-708 666H-460L-476 728H-716z', fill: RED, stroke: INK, 'stroke-width': 4});
    var actTxt = mainSvg.el('text', {x: -592, y: 708, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 30, fill: PAPER}).say('全速疾驰');

    /* 右格印章挡位 + 油门刹车条 */
    var gSvg = D.svg(260, 320, 460, 240, 1);
    var gearTxt = gSvg.el('text', {x: 500, y: 494, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 174, fill: PAPER, stroke: INK, 'stroke-width': 10, 'paint-order': 'stroke'});
    var gasBar = D.div(344, 578, 348, 26, 'background:#f8f4ea;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(344, 666, 348, 26, 'background:#e6221c;transform-origin:0 50%;will-change:transform');

    /* 底部三格数值 */
    var bSvg = D.svg(-740, 840, 1480, 120, 1);
    var peakTxt = bSvg.el('text', {x: -710, y: 924, 'font-family': 'Saira', 'font-size': 58, fill: INK});
    var bestTxt = bSvg.el('text', {x: -454, y: 924, 'font-family': 'Saira', 'font-size': 58, fill: RED});
    var airTxt = bSvg.el('text', {x: -174, y: 924, 'font-family': 'Saira', 'font-size': 58, fill: INK});
    var gTxt = bSvg.el('text', {x: 64, y: 924, 'font-family': 'Saira', 'font-size': 58, fill: RED});
    var distTxt = bSvg.el('text', {x: 318, y: 924, 'font-family': 'Saira', 'font-size': 56, fill: PAPER});
    var topTxt = bSvg.el('text', {x: 540, y: 924, 'font-family': 'Saira', 'font-size': 56, fill: '#ffdf68'});

    var setSpd = memo(function (n) { spdTxt.say(n); spdBack.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      setRev(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      actBg.a('fill', hot ? RED : v.launch ? '#ffaa00' : INK);
      actTxt.say(v.lim > 0.2 ? '红线爆鸣!' : v.launch ? '极限弹射!' : v.flash > 0.08 ? '排气管回火!' : hot ? '全力升挡!' : v.on ? '弯道疾驰' : '引擎休止');

      gasBar.go(0, 0, 0, Math.max(0.005, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.005, dLim(v.brake, 0, 1)), 1);

      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      airTxt.say(Math.round(blow ? v.boost : v.load) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(1) + 'G');
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
      topTxt.say(Math.round(v.top));
    };
  }
};
