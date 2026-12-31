/* 独角兽：纯白裂甲 + 精神骨架红光双翼转速柱 + NT-D 六角主核 */
LOOK.unicorn = {
  pics: ['unicorn-bg', 'unicorn-glow'], fonts: ['Chakra', 'Oxanium'], tone: '#07050a',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 26;
    var ROSE = '#ff2868', PINK = '#ff7ca8', WHT = '#f6f9ff', ICE = '#78e8ff', GLD = '#f5c242', DIM = '#9aa4ba';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('unicorn-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07050a'); });

    /* NT-D 高转精神骨架绯红光晕（GPU opacity 平滑变化，零频闪） */
    var ntdGlow = D.part('unicorn-glow', 0, 492, 430, 430, 1).fade(0.2);

    /* 静态标签与左右双对称精神骨架能量格背槽 */
    var s = D.svg(-750, 0, 1500, 1000), h = '', lCells = [], rCells = [];
    for (i = 0; i < N; i++) {
      var y = 804 - i * 24, w = 52 + i * 1.1;
      lCells.push('M' + dNum(-428) + ' ' + y + 'h' + dNum(-w) + 'l10 -16h' + dNum(w) + 'z');
      rCells.push('M' + dNum(428) + ' ' + y + 'h' + dNum(w) + 'l-10 -16h' + dNum(-w) + 'z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + lCells.slice(0, cr).join('') + rCells.slice(0, cr).join('') + '" fill="#241522"/>';
    h += '<path d="' + lCells.slice(cr).join('') + rCells.slice(cr).join('') + '" fill="#421020"/>';

    /* 左卡内容（车名 + 踏板条） */
    h += word(-690, 182, E.name, 30, WHT) + word(-690, 214, E.brief, 20, PINK);
    h += '<path d="M-690 236H-520" stroke="' + ROSE + '" stroke-opacity=".5" stroke-width="2"/>';
    h += word(-690, 310, '油门出力', 22, DIM) + word(-690, 444, '制动力度', 22, DIM) + word(-690, 578, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气共鸣', 22, DIM) + word(-690, 712, '横向载荷', 22, DIM);
    [330, 464, 598].forEach(function (yy) { h += '<rect x="-690" y="' + yy + '" width="160" height="16" rx="4" fill="#231624"/>'; });
    h += word(-454, 178, '转速', 22, ROSE, 'middle') + txt(-454, 838, R.unit, 20, DIM);

    /* 右卡内容（成绩单） */
    h += word(454, 178, '感应力', 22, ROSE, 'middle') + txt(454, 838, 'NT-D', 20, PINK);
    h += word(690, 182, '精神骨架', 26, WHT, 'end') + txt(690, 212, 'PSYCHO-FRAME', 18, ROSE, 'end');
    h += '<path d="M520 236H690" stroke="' + ROSE + '" stroke-opacity=".5" stroke-width="2"/>';
    h += word(690, 310, '峰值转速', 22, DIM, 'end') + word(690, 444, '零百加速', 22, DIM, 'end') + word(690, 578, '极速纪录', 22, DIM, 'end') + word(690, 712, '巡航里程', 22, DIM, 'end');

    /* 中央六角核静态单位 */
    h += txt(0, 520, 'KM/H', 30, PINK) + word(0, 734, '当前挡位', 22, DIM, 'middle');
    s.add(h);

    /* 动态双侧同步能量格 */
    var barSvg = D.svg(-720, 140, 1440, 700, 1);
    var pNorm = barSvg.el('path', {fill: ICE});
    var pNtd = barSvg.el('path', {fill: ROSE});
    var setCells = memo(function (n) {
      var cut = Math.round(N * 0.65);
      pNorm.a('d', lCells.slice(0, Math.min(n, cut)).join('') + rCells.slice(0, Math.min(n, cut)).join(''));
      pNtd.a('d', n > cut ? lCells.slice(cut, n).join('') + rCells.slice(cut, n).join('') : '');
    });

    /* 中央六角主核速度 + 转速 + 挡位晶体 + 模式指示 */
    var cSvg = D.svg(-280, 190, 560, 610, 1);
    var modePill = cSvg.el('rect', {x: -108, y: 242, width: 216, height: 38, rx: 19, fill: '#260b18', stroke: ROSE, 'stroke-width': 2});
    var modeTxt = cSvg.el('text', {x: 0, y: 269, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: PINK}).say('独角兽模式');
    var rpmTxt = cSvg.el('text', {x: 0, y: 332, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 42, fill: WHT});
    var spdTxt = cSvg.el('text', {x: 0, y: 478, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 198, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var gearHex = cSvg.el('path', {d: 'M-56 592L0 554L56 592L56 664L0 702L-56 664z', fill: '#1e0b16', stroke: ROSE, 'stroke-width': 3.5});
    var gearTxt = cSvg.el('text', {x: 0, y: 656, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 74, fill: WHT});

    /* 左卡 3 条 GPU scaleX 条 + 数值，右卡 4 项纪录 */
    var bars = [
      D.div(-690, 330, 160, 16, 'background:linear-gradient(90deg,#3ac8ff,#9cf4ff);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(-690, 464, 160, 16, 'background:linear-gradient(90deg,#c81844,#ff386c);border-radius:4px;transform-origin:0 50%;will-change:transform'),
      D.div(-690, 598, 160, 16, 'background:linear-gradient(90deg,#ff2868,#f5c242);border-radius:4px;transform-origin:0 50%;will-change:transform')
    ];
    var sideSvg = D.svg(-710, 260, 1420, 560, 1);
    var lPct = [384, 518, 652].map(function (y) { return sideSvg.el('text', {x: -690, y: y, 'font-family': 'Oxanium', 'font-size': 32, fill: WHT}); });
    var gTxt = sideSvg.el('text', {x: -690, y: 766, 'font-family': 'Oxanium', 'font-size': 36, fill: ICE});
    var peakVal = sideSvg.el('text', {x: 690, y: 368, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: WHT});
    var bestVal = sideSvg.el('text', {x: 690, y: 502, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: PINK});
    var topVal = sideSvg.el('text', {x: 690, y: 636, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: WHT});
    var distVal = sideSvg.el('text', {x: 690, y: 770, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 38, fill: ICE});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, ntd = u > 0.72 || v.lim > 0.2;
      setCells(Math.round(rk * N));
      ntdGlow.fade(0.15 + 0.75 * dLim((u - 0.35) * 1.35, 0, 1));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      modePill.a('fill', ntd ? '#480a22' : '#141e2e').a('stroke', ntd ? ROSE : ICE);
      modeTxt.say(v.lim > 0.2 ? '精神骨架过载' : ntd ? '裂甲毁灭模式' : v.on ? '独角兽模式' : '装甲休眠').a('fill', ntd ? '#ff9cbc' : ICE);
      gearHex.a('stroke', ntd ? ROSE : ICE);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      lPct[0].say(Math.round(v.gas * 100) + '%');
      lPct[1].say(Math.round(v.brake * 100) + '%');
      lPct[2].say(Math.round(air * 100) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top) + ' km/h');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
    };
  }
};
