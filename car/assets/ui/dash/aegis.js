/* 神盾战甲：黑金外骨骼装甲 + 从中心向两侧展翼的 V 型对称转速光翅 */
LOOK.aegis = {
  pics: ['aegis-bg'], fonts: ['Chakra', 'Saira'], tone: '#070605',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 24;
    var GOLD = '#ebb846', AMB = '#ff7b18', RED = '#ff2838', BLUE = '#42c2ff', WHT = '#fff8ea', DIM = '#a89a82';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('aegis-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#070605'); });

    /* 上半区：对称展翼 V 型转速光格（从中心向左右两翼同时展开！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '', wings = [];
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), dx = 148 + t * 536, yBot = 338 - t * 88, tall = 74 + 44 * t, cw = 18;
      wings.push(
        'M' + dNum(-dx) + ' ' + dNum(yBot) + 'h' + (-cw) + 'l-8 ' + dNum(-tall) + 'h' + cw + 'z'
        + 'M' + dNum(dx) + ' ' + dNum(yBot) + 'h' + cw + 'l8 ' + dNum(-tall) + 'h' + (-cw) + 'z'
      );
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + wings.slice(0, cr).join('') + '" fill="#241e15"/><path d="' + wings.slice(cr).join('') + '" fill="#421414"/>';
    /* 顶部型号与转速单位 */
    h += word(0, 86, E.name, 34, GOLD, 'middle') + word(0, 118, E.brief, 22, DIM, 'middle');
    h += txt(0, 294, R.unit + ' RPM', 22, DIM);
    /* 中央盾核静态标签 */
    h += txt(0, 626, 'KM/H', 32, GOLD) + word(0, 792, '挡位', 22, DIM, 'middle');
    /* 左翼：三组护盾能量条 */
    h += word(-678, 434, '推进出力', 24, GOLD) + word(-678, 574, '电磁制动', 24, GOLD) + word(-678, 714, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气共鸣', 24, GOLD);
    [456, 596, 736].forEach(function (yy) { h += '<rect x="-678" y="' + yy + '" width="318" height="22" rx="4" fill="#1f1a12" stroke="#6c5224" stroke-width="1.5"/>'; });
    /* 右翼：战甲成绩单 */
    h += word(364, 444, '峰值转速', 24, DIM) + word(364, 548, '零百加速', 24, DIM) + word(364, 652, '历史极速', 24, DIM) + word(364, 756, '巡航里程', 24, DIM);
    h += word(-420, 916, '护盾状态', 24, DIM) + word(420, 916, '离心载荷', 24, DIM, 'end');
    s.add(h);

    /* 动态展翼 V 转速光格 */
    var wSvg = D.svg(-740, 130, 1480, 230, 1);
    var wGold = wSvg.el('path', {fill: GOLD});
    var wAmb = wSvg.el('path', {fill: AMB});
    var wRed = wSvg.el('path', {fill: RED});
    var setWing = memo(function (n) {
      var m = Math.round(cr * 0.72);
      wGold.a('d', wings.slice(0, Math.min(n, m)).join(''));
      wAmb.a('d', n > m ? wings.slice(m, Math.min(n, cr)).join('') : '');
      wRed.a('d', n > cr ? wings.slice(cr, n).join('') : '');
    });

    /* 中央盾核大数字 */
    var cSvg = D.svg(-280, 220, 560, 620, 1);
    var rpmTxt = cSvg.el('text', {x: 0, y: 266, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 44, fill: WHT});
    var spdTxt = cSvg.el('text', {x: 0, y: 582, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 212, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var gearBox = cSvg.el('path', {d: 'M-58 666H58L44 756H-44z', fill: '#221a0e', stroke: GOLD, 'stroke-width': 3.5});
    var gearTxt = cSvg.el('text', {x: 0, y: 738, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 68, fill: GOLD});

    /* 左侧能量条 */
    var bars = [
      D.div(-676, 458, 314, 18, 'background:linear-gradient(90deg,#c48c20,#ffe078);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(-676, 598, 314, 18, 'background:linear-gradient(90deg,#b81828,#ff3848);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(-676, 738, 314, 18, 'background:linear-gradient(90deg,#1e88d8,#58dcff);border-radius:3px;transform-origin:0 50%;will-change:transform')
    ];
    var sideSvg = D.svg(-700, 390, 1400, 550, 1);
    var lPcts = [434, 574, 714].map(function (y) { return sideSvg.el('text', {x: -362, y: y, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 30, fill: WHT}); });
    var peakVal = sideSvg.el('text', {x: 676, y: 448, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 44, fill: WHT});
    var bestVal = sideSvg.el('text', {x: 676, y: 552, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 44, fill: GOLD});
    var topVal = sideSvg.el('text', {x: 676, y: 656, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 44, fill: WHT});
    var distVal = sideSvg.el('text', {x: 676, y: 760, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 42, fill: BLUE});
    var statTxt = sideSvg.el('text', {x: -304, y: 918, 'font-family': 'H', 'font-weight': 700, 'font-size': 28, fill: GOLD}).say('装甲充能');
    var gVal = sideSvg.el('text', {x: 298, y: 920, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 38, fill: BLUE});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, hot = u > 0.92 || v.lim > 0.2;
      setWing(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      gearBox.a('stroke', hot ? RED : GOLD);
      gearTxt.a('fill', hot ? RED : GOLD);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      lPcts[0].say(Math.round(v.gas * 100) + '%');
      lPcts[1].say(Math.round(v.brake * 100) + '%');
      lPcts[2].say(Math.round(air * 100) + '%');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top) + ' km/h');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
      statTxt.say(v.lim > 0.2 ? '高能过载' : v.launch ? '全盾弹射' : hot ? '换挡窗口' : v.on ? '护盾满载' : '战甲休眠').a('fill', hot ? RED : v.launch ? BLUE : GOLD);
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
    };
  }
};
