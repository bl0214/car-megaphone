/* 夜城骇客：右侧赛博黄夹克雇佣兵与复古楔形跑车原画 + 左侧切角赛博黄 RPM 刃条与 16 段实时声浪频谱 HUD */
LOOK.cyber = {
  pics: ['cyber-bg'], fonts: ['Chakra', 'Mono'], tone: '#06090e',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 28, BARS = 16;
    var YEL = '#fcee0a', CYAN = '#00f0ff', HOT = '#ff2a55', WHT = '#f2f8ff', DIM = '#8ca0ba';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Chakra') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽雨夜赛博都会雇佣兵与楔形跑车原画（右侧完整呈现人物与跑车，左侧雨夜霓虹留作 HUD 区） */
    D.pic('cyber-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#06090e'); });

    /* 左侧切角赛博黄护目镜 HUD（右侧 +18..+750 100% 留给夜之城雇佣兵与楔形超跑！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];

    /* 顶条：切角上升式 28 格赛博黄转速刃 */
    h += '<path d="M-716 62H48L22 232H-716z" fill="rgba(8,11,18,0.78)" stroke="' + YEL + '" stroke-opacity=".75" stroke-width="2.5"/>';
    h += word(-694, 100, E.name, 28, YEL) + word(24, 100, E.brief, 20, CYAN, 'end');
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), bx = -694 + i * 25.2, bh = 30 + 50 * Math.pow(t, 1.2);
      cells.push('M' + dNum(bx + 8) + ' ' + dNum(196 - bh) + 'h17l-8 ' + dNum(bh) + 'h-17z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="rgba(252,238,10,0.14)"/>';
    h += '<path d="' + cells.slice(cr).join('') + '" fill="rgba(255,42,85,0.28)"/>';
    for (i = 0; i <= R.n; i++) {
      var tx = -686 + 686 * i / R.n;
      h += txt(tx, 222, R.say(i), 21, i * R.each >= R.red ? HOT : '#b9cadf', 'middle', 'Mono');
    }

    /* 中卡：赛博黄挡位块 + 全息青色重影巨型车速 */
    h += '<path d="M-716 256H12L-18 548H-716z" fill="rgba(8,11,18,0.76)" stroke="' + CYAN + '" stroke-opacity=".55" stroke-width="2.2"/>';
    h += '<path d="M-694 282H-548L-566 474H-694z" fill="' + YEL + '"/>';
    h += word(-625, 316, '挡位', 22, '#080a0e', 'middle');
    h += txt(-64, 514, 'KM/H', 30, CYAN, 'end', 'Chakra');
    h += word(-694, 518, '转速', 20, DIM);

    /* 下卡：16 段实时声浪频谱 + 踏板/遥测 */
    h += '<path d="M-716 572H-18L-44 944H-716z" fill="rgba(8,11,18,0.82)" stroke="' + YEL + '" stroke-opacity=".52" stroke-width="2"/>';
    h += word(-692, 608, '声浪频谱', 22, CYAN) + txt(-46, 608, 'EQ / HZ', 20, YEL, 'end', 'Mono');
    h += '<path d="M-692 758H-46" stroke="' + CYAN + '" stroke-opacity=".35" stroke-width="1.5"/>';
    h += word(-692, 800, '油门', 20, YEL) + word(-692, 854, '制动', 20, HOT) + word(-692, 908, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 20, CYAN);
    [784, 838, 892].forEach(function (yy) { h += '<rect x="-636" y="' + yy + '" width="206" height="16" rx="2" fill="rgba(255,255,255,0.10)"/>'; });
    h += word(-396, 804, '峰值转速', 19, DIM) + word(-204, 804, '零百加速', 19, DIM);
    h += word(-396, 888, '离心载荷', 19, DIM) + word(-204, 888, '夜城里程', 19, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 80, 800, 880, 1);
    var rYel = dyn.el('path', {fill: YEL});
    var rHot = dyn.el('path', {fill: HOT});
    var setRev = memo(function (n) {
      rYel.a('d', cells.slice(0, Math.min(n, cr)).join(''));
      rHot.a('d', n > cr ? cells.slice(cr, n).join('') : '');
    });

    var gearTxt = dyn.el('text', {x: -626, y: 446, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 124, fill: '#08090e'});
    var spdGhost = dyn.el('text', {x: -292, y: 472, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 218, fill: CYAN, 'fill-opacity': 0.30, style: 'font-feature-settings:"tnum"'});
    var spdTxt = dyn.el('text', {x: -300, y: 464, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 218, fill: YEL, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = dyn.el('text', {x: -632, y: 522, 'font-family': 'Mono', 'font-size': 34, fill: WHT});

    /* 16 段频谱（单 path 批处理，25Hz 节流，极度省电） */
    var eqLow = dyn.el('path', {fill: CYAN});
    var eqHi = dyn.el('path', {fill: YEL});
    var eqPeak = dyn.el('path', {fill: HOT});
    var eqLvl = [], eqTop = [], eqTick = 0;
    for (i = 0; i < BARS; i++) { eqLvl.push(0.06); eqTop.push(0.06); }

    var peakVal = dyn.el('text', {x: -396, y: 848, 'font-family': 'Mono', 'font-size': 34, fill: WHT});
    var bestVal = dyn.el('text', {x: -204, y: 848, 'font-family': 'Mono', 'font-size': 34, fill: CYAN});
    var gVal = dyn.el('text', {x: -396, y: 928, 'font-family': 'Mono', 'font-size': 32, fill: HOT});
    var distVal = dyn.el('text', {x: -204, y: 928, 'font-family': 'Mono', 'font-size': 32, fill: YEL});

    var bars = [
      D.div(-636, 784, 206, 16, 'background:#fcee0a;border-radius:2px;transform-origin:0 50%;will-change:transform'),
      D.div(-636, 838, 206, 16, 'background:#ff2a55;border-radius:2px;transform-origin:0 50%;will-change:transform'),
      D.div(-636, 892, 206, 16, 'background:#00f0ff;border-radius:2px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); spdGhost.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05), j;
      setRev(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');

      eqTick += dt;
      if (eqTick > 0.04 || !eqLow.was.d) {
        eqTick = 0;
        var d1 = '', d2 = '', d3 = '', energy = v.on ? dLim(0.18 + 0.62 * rk + 0.30 * v.load / 100, 0.08, 1) : 0.04;
        var center = 2 + rk * 11;
        for (j = 0; j < BARS; j++) {
          var bell = Math.exp(-Math.pow((j - center) / 5.0, 2)) * 0.72 + 0.28;
          var mod = 0.68 + 0.32 * Math.sin(v.t * (5 + (j % 5) * 1.4) + j * 1.3);
          var tgt = dLim(energy * bell * mod + (v.flash > 0.08 && j < 5 ? 0.32 : 0), 0.04, 1);
          eqLvl[j] = tgt > eqLvl[j] ? dMix(eqLvl[j], tgt, 0.55) : Math.max(0.04, eqLvl[j] - 0.06);
          eqTop[j] = eqLvl[j] > eqTop[j] ? eqLvl[j] : Math.max(eqLvl[j], eqTop[j] - 0.025);
          var bx = -690 + j * 40.5, bh = Math.round(eqLvl[j] * 130), split = Math.min(bh, 86), py = 754 - Math.round(eqTop[j] * 130);
          d1 += 'M' + dNum(bx) + ' 754h28v-' + split + 'h-28z';
          if (bh > 86) d2 += 'M' + dNum(bx) + ' ' + (754 - split) + 'h28v-' + (bh - split) + 'h-28z';
          d3 += 'M' + dNum(bx) + ' ' + py + 'h28v-5h-28z';
        }
        eqLow.a('d', d1); eqHi.a('d', d2); eqPeak.a('d', d3);
      }
    };
  }
};
