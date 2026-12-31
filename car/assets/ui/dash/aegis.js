/* 神盾战甲：居中黑金外骨骼重装战士原画 + 两侧对称展翼能量翅与悬浮护甲 HUD */
LOOK.aegis = {
  pics: ['aegis-bg'], fonts: ['Chakra', 'Saira'], tone: '#070605',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 16;
    var GOLD = '#f0be4a', AMB = '#ff7b18', RED = '#ff2838', BLUE = '#48c8ff', WHT = '#fff9ee', DIM = '#b8aa94';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽黑金战甲战士原画（英雄完整居中，两侧雨雾机库留作 HUD 翼区） */
    D.pic('aegis-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#070605'); });

    /* 左右对称悬浮暗金翼板 + 顶部呼应战甲光翼的双斜切转速翅（中央 -340..+340 完整露出战甲战士！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '', wings = [];
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), dx = 354 + t * 350, yBot = 178 - t * 52, tall = 48 + 30 * t;
      wings.push(
        'M' + dNum(-dx) + ' ' + dNum(yBot) + 'h-16l-7 ' + dNum(-tall) + 'h16z'
        + 'M' + dNum(dx) + ' ' + dNum(yBot) + 'h16l7 ' + dNum(-tall) + 'h-16z'
      );
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + wings.slice(0, cr).join('') + '" fill="rgba(240,190,74,0.16)"/><path d="' + wings.slice(cr).join('') + '" fill="rgba(255,40,56,0.28)"/>';

    /* 左右半透暗金玻璃翼卡 */
    h += '<path d="M-726 238H-364V794L-402 832H-726z" fill="rgba(12,11,9,0.74)" stroke="' + GOLD + '" stroke-opacity=".7" stroke-width="2.5"/>';
    h += '<path d="M726 238H364V794L402 832H726z" fill="rgba(12,11,9,0.74)" stroke="' + GOLD + '" stroke-opacity=".7" stroke-width="2.5"/>';
    h += '<rect x="-460" y="880" width="920" height="64" rx="14" fill="rgba(12,11,9,0.78)" stroke="' + GOLD + '" stroke-opacity=".42" stroke-width="1.8"/>';

    /* 左翼：车名 + 巨型车速 + 油门/刹车 */
    h += word(-696, 290, E.name, 30, GOLD) + word(-696, 322, E.brief, 20, DIM);
    h += txt(-544, 574, 'KM/H', 30, GOLD);
    h += word(-696, 652, '推进油门', 22, WHT) + word(-696, 742, '电磁制动', 22, WHT);
    h += '<rect x="-696" y="670" width="302" height="18" rx="4" fill="rgba(255,255,255,0.10)"/>';
    h += '<rect x="-696" y="760" width="302" height="18" rx="4" fill="rgba(255,255,255,0.10)"/>';

    /* 右翼：盾形挡位 + 数字转速 + 增压 + 零百 */
    h += word(544, 286, '当前挡位', 22, GOLD, 'middle');
    h += word(394, 560, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气共鸣', 22, WHT);
    h += '<rect x="394" y="578" width="302" height="18" rx="4" fill="rgba(255,255,255,0.10)"/>';
    h += word(394, 672, '峰值转速', 22, DIM) + word(394, 756, '零百加速', 22, DIM);

    /* 底栏 */
    h += word(-436, 920, '护盾状态', 22, DIM) + word(-96, 920, '巡航里程', 22, DIM) + word(206, 920, '离心载荷', 22, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 60, 1480, 900, 1);
    var wGold = dyn.el('path', {fill: GOLD});
    var wAmb = dyn.el('path', {fill: AMB});
    var wRed = dyn.el('path', {fill: RED});
    var setWing = memo(function (n) {
      var m = Math.round(cr * 0.7);
      wGold.a('d', wings.slice(0, Math.min(n, m)).join(''));
      wAmb.a('d', n > m ? wings.slice(m, Math.min(n, cr)).join('') : '');
      wRed.a('d', n > cr ? wings.slice(cr, n).join('') : '');
    });

    var spdTxt = dyn.el('text', {x: -544, y: 526, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 184, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var gearBox = dyn.el('path', {d: 'M468 312H620L602 442L544 472L486 442z', fill: 'rgba(28,22,12,0.88)', stroke: GOLD, 'stroke-width': 3.5});
    var gearTxt = dyn.el('text', {x: 544, y: 422, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 108, fill: GOLD});
    var rpmTxt = dyn.el('text', {x: 544, y: 514, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 38, fill: WHT});

    var gasPct = dyn.el('text', {x: -394, y: 652, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 28, fill: GOLD});
    var brkPct = dyn.el('text', {x: -394, y: 742, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 28, fill: RED});
    var airPct = dyn.el('text', {x: 696, y: 560, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 28, fill: BLUE});
    var peakVal = dyn.el('text', {x: 696, y: 676, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 40, fill: WHT});
    var bestVal = dyn.el('text', {x: 696, y: 760, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 40, fill: GOLD});
    var statTxt = dyn.el('text', {x: -336, y: 922, 'font-family': 'H', 'font-weight': 700, 'font-size': 26, fill: GOLD}).say('护盾满载');
    var distVal = dyn.el('text', {x: 4, y: 922, 'font-family': 'Saira', 'font-size': 34, fill: WHT});
    var gVal = dyn.el('text', {x: 306, y: 922, 'font-family': 'Saira', 'font-size': 34, fill: BLUE});

    var bars = [
      D.div(-696, 670, 302, 18, 'background:linear-gradient(90deg,#c48c20,#ffe078);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(-696, 760, 302, 18, 'background:linear-gradient(90deg,#b81828,#ff3848);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(394, 578, 302, 18, 'background:linear-gradient(90deg,#1e88d8,#58dcff);border-radius:4px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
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
      gasPct.say(Math.round(v.gas * 100) + '%');
      brkPct.say(Math.round(v.brake * 100) + '%');
      airPct.say(Math.round(air * 100) + '%');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      statTxt.say(v.lim > 0.2 ? '高能过载' : v.launch ? '全盾弹射' : hot ? '换挡窗口' : v.on ? '护盾满载' : '战甲休眠').a('fill', hot ? RED : v.launch ? BLUE : GOLD);
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
    };
  }
};
