/* 白翼高达：居中纯白精神骨架机甲模型 + 两侧悬浮半透机甲 HUD 翼板 + NT-D 红晕爆发 */
LOOK.unicorn = {
  pics: ['unicorn-bg', 'unicorn-glow'], fonts: ['Chakra', 'Oxanium'], tone: '#07040a',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 22;
    var ROSE = '#ff2868', PINK = '#ff88b2', ICE = '#78e8ff', WHT = '#f6f9ff', DIM = '#b2bed4';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽白翼高达主视觉原画（居中构图，左右两侧为暗色调机库背景） */
    D.pic('unicorn-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07040a'); });
    /* 高转精神骨架绯红爆发柔光（不遮挡主体，随转速平滑点亮） */
    var ntdGlow = D.part('unicorn-glow', 0, 460, 430, 430, 1.15).fade(0.14);

    /* 左右悬浮半透玻璃翼板 + 底部极简信息条（中央 -340..+340 完全留给高达模型！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];
    h += '<path d="M-726 168L-692 134H-356V786L-390 820H-726z" fill="rgba(10,7,16,0.72)" stroke="' + ROSE + '" stroke-opacity=".75" stroke-width="2.5"/>';
    h += '<path d="M726 168L692 134H356V786L390 820H726z" fill="rgba(10,7,16,0.72)" stroke="' + ICE + '" stroke-opacity=".7" stroke-width="2.5"/>';
    h += '<rect x="-470" y="878" width="940" height="66" rx="14" fill="rgba(10,7,16,0.76)" stroke="rgba(255,255,255,0.22)" stroke-width="1.8"/>';

    /* 左翼：引擎名 + 22 格斜切转速条 + 超大车速 */
    h += word(-696, 186, E.name, 30, WHT) + word(-696, 218, E.brief, 20, PINK);
    for (i = 0; i < N; i++) {
      var bx = -696 + i * 14.4;
      cells.push('M' + dNum(bx + 5) + ' 262h10l-5 44h-10z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="rgba(120,232,255,0.16)"/><path d="' + cells.slice(cr).join('') + '" fill="rgba(255,40,104,0.28)"/>';
    h += txt(-382, 336, R.unit + ' RPM', 20, DIM, 'end') + txt(-540, 622, 'KM/H', 30, ICE);
    h += word(-696, 706, '峰值转速', 22, DIM) + word(-696, 774, '零百加速', 22, DIM);

    /* 右翼：六角挡位晶体 + 油门/刹车/增压条 */
    h += word(540, 186, '当前挡位', 24, ICE, 'middle');
    h += word(388, 466, '油门出力', 22, WHT) + word(388, 578, '反向制动', 22, WHT) + word(388, 690, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气共鸣', 22, WHT);
    [486, 598, 710].forEach(function (yy) { h += '<rect x="388" y="' + yy + '" width="308" height="18" rx="4" fill="rgba(255,255,255,0.10)"/>'; });

    /* 底部极简栏 */
    h += word(-444, 920, '历史极速', 22, DIM) + word(-112, 920, '巡航里程', 22, DIM) + word(204, 920, '离心载荷', 22, DIM);
    s.add(h);

    /* 动态 HUD 层 */
    var dyn = D.svg(-740, 140, 1480, 820, 1);
    var rIce = dyn.el('path', {fill: ICE});
    var rRose = dyn.el('path', {fill: ROSE});
    var setRev = memo(function (n) {
      var m = Math.round(cr * 0.72);
      rIce.a('d', cells.slice(0, Math.min(n, m)).join(''));
      rRose.a('d', n > m ? cells.slice(m, n).join('') : '');
    });
    var rpmTxt = dyn.el('text', {x: -696, y: 342, 'font-family': 'Oxanium', 'font-size': 36, fill: WHT});
    var spdTxt = dyn.el('text', {x: -540, y: 572, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 184, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var peakVal = dyn.el('text', {x: -382, y: 710, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: WHT});
    var bestVal = dyn.el('text', {x: -382, y: 778, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: PINK});

    var gearHex = dyn.el('path', {d: 'M468 256L540 212L612 256V344L540 388L468 344z', fill: 'rgba(28,10,24,0.86)', stroke: ROSE, 'stroke-width': 3.5});
    var gearTxt = dyn.el('text', {x: 540, y: 334, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 102, fill: WHT});
    var modeTxt = dyn.el('text', {x: 540, y: 422, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: PINK}).say('独角兽模式');

    var rPct = [466, 578, 690].map(function (y) { return dyn.el('text', {x: 696, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 26, fill: ICE}); });
    var topVal = dyn.el('text', {x: -344, y: 922, 'font-family': 'Oxanium', 'font-size': 32, fill: WHT});
    var distVal = dyn.el('text', {x: -12, y: 922, 'font-family': 'Oxanium', 'font-size': 32, fill: ICE});
    var gVal = dyn.el('text', {x: 304, y: 922, 'font-family': 'Oxanium', 'font-size': 32, fill: PINK});

    var bars = [
      D.div(388, 486, 308, 18, 'background:linear-gradient(90deg,#38c8ff,#9cf4ff);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(388, 598, 308, 18, 'background:linear-gradient(90deg,#c81844,#ff386c);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(388, 710, 308, 18, 'background:linear-gradient(90deg,#ff2868,#ffb444);border-radius:4px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, ntd = u > 0.72 || v.lim > 0.2;
      setRev(Math.round(rk * N));
      ntdGlow.fade(0.12 + 0.62 * dLim((u - 0.35) * 1.4, 0, 1));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      gearHex.a('stroke', ntd ? ROSE : ICE);
      modeTxt.say(v.lim > 0.2 ? '精神骨架过载' : ntd ? '裂甲毁灭模式' : v.on ? '独角兽模式' : '装甲休眠').a('fill', ntd ? PINK : ICE);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      rPct[0].say(Math.round(v.gas * 100) + '%');
      rPct[1].say(Math.round(v.brake * 100) + '%');
      rPct[2].say(Math.round(air * 100) + '%');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top) + ' km/h');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
    };
  }
};
