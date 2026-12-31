/* 夜之城：赛博黄斜切护目镜 + 全宽平行四边形转速条 + 实时 20 段声浪频谱（非双圆表） */
LOOK.cyber = {
  pics: ['cyber-bg', 'cyber-bar'], fonts: ['Chakra', 'Mono'], tone: '#07080e',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, BARS = 20;
    var YEL = '#fcee0a', CYAN = '#00f0ff', HOT = '#ff2a55', DIM = '#7e8ba3', WHT = '#f2f8ff';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Chakra') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('cyber-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07080e'); });

    /* 静态刻度、背槽与标题 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 顶部背槽 46 格 */
    var N = 46, gap = 6, cw = (1340 - gap * (N - 1)) / N;
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), x = -670 + i * (cw + gap), hh = 44 + 78 * Math.pow(t, 1.25), y = 240 - hh;
      h += '<path d="M' + dNum(x + 12) + ' ' + dNum(y) + 'h' + dNum(cw) + 'l-12 ' + dNum(hh) + 'h' + dNum(-cw) + 'z" fill="' + (t > 0.84 ? '#3c101b' : '#181c28') + '"/>';
    }
    for (i = 0; i <= R.n; i++) {
      var tx = -664 + 1340 * (i / R.n), hot = i * R.each >= R.red;
      h += txt(dLim(tx, -674, 678), 274, R.say(i), 26, hot ? HOT : '#b9c6db', 'middle', 'Mono');
    }
    h += word(-678, 100, E.name, 34, YEL) + word(-678, 134, E.brief, 22, CYAN) + txt(686, 100, R.unit + ' RPM', 24, DIM, 'end', 'Mono');
    /* 左中主屏标签 */
    h += word(-598, 370, '当前挡位', 24, '#0c0d12', 'middle') + txt(96, 696, 'KM/H', 36, CYAN, 'end', 'Chakra');
    h += word(-686, 636, '发动机转速', 22, DIM) + word(-686, 728, '横向载荷', 22, DIM);
    /* 右中频谱舱标签 */
    h += word(206, 360, '声浪频谱', 26, CYAN) + txt(684, 360, 'HZ / EQ', 22, YEL, 'end', 'Mono');
    h += '<path d="M204 684H686" stroke="' + CYAN + '" stroke-opacity=".35" stroke-width="2"/>';
    h += word(206, 738, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气负荷', 24, DIM);
    /* 底部横贯遥测 */
    h += word(-684, 844, '油门', 24, YEL) + word(-424, 844, '刹车', 24, HOT);
    h += '<rect x="-684" y="862" width="224" height="22" rx="3" fill="#181c28"/><rect x="-424" y="862" width="224" height="22" rx="3" fill="#181c28"/>';
    h += word(-148, 844, '峰值转速', 22, DIM) + word(64, 844, '零百加速', 22, DIM) + word(276, 844, '历史极速', 22, DIM) + word(496, 844, '累计里程', 22, DIM);
    s.add(h);

    /* 顶部赛博黄 RPM 裁切窗口（纯 GPU transform 推进） */
    var barWrap = D.div(-690, 104, 1380, 150, 'overflow:hidden'), barWin = document.createElement('div'), barImg = D_IMG['cyber-bar'].cloneNode();
    barWin.style.cssText = 'position:absolute;left:0;top:0;width:1380px;height:150px;overflow:hidden;will-change:transform';
    barImg.style.cssText = 'position:absolute;left:0;top:0;width:1380px;height:150px;max-width:none;will-change:transform';
    barWin.appendChild(barImg); barWrap.el.appendChild(barWin);
    var bWin = new Node1(barWin), bPic = new Node1(barImg);
    var peakPin = D.div(-670, 108, 4, 134, 'background:#00f0ff;will-change:transform');

    /* 左中巨型车速（青色偏移全息重影）+ 挡位 */
    var mainSvg = D.svg(-714, 320, 860, 456, 1);
    var gearTxt = mainSvg.el('text', {x: -598, y: 522, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 152, fill: '#08090e'});
    var spdGhost = mainSvg.el('text', {x: -178, y: 634, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 268, fill: CYAN, 'fill-opacity': 0.28, style: 'font-feature-settings:"tnum"'});
    var spdTxt = mainSvg.el('text', {x: -186, y: 626, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 268, fill: YEL, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = mainSvg.el('text', {x: -540, y: 642, 'font-family': 'Mono', 'font-size': 44, fill: WHT});
    var gTxt = mainSvg.el('text', {x: -540, y: 734, 'font-family': 'Mono', 'font-size': 38, fill: CYAN});

    /* 右中 20 段实时频谱（单 path 批处理，零闪烁，极省 CPU） */
    var eqSvg = D.svg(180, 380, 520, 380, 1);
    var eqLow = eqSvg.el('path', {fill: CYAN});
    var eqHi = eqSvg.el('path', {fill: YEL});
    var eqPeak = eqSvg.el('path', {fill: HOT});
    var airTxt = eqSvg.el('text', {x: 684, y: 742, 'text-anchor': 'end', 'font-family': 'Chakra', 'font-size': 42, fill: YEL});
    var eqLvl = [], eqTop = [], eqTick = 0;
    for (i = 0; i < BARS; i++) { eqLvl.push(0.05); eqTop.push(0.05); }

    /* 底部踏板条 + 4 组数字 */
    var gasBar = D.div(-684, 862, 224, 22, 'background:#fcee0a;border-radius:3px;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(-424, 862, 224, 22, 'background:#ff2a55;border-radius:3px;transform-origin:0 50%;will-change:transform');
    var botSvg = D.svg(-700, 810, 1400, 130, 1);
    var gasPct = botSvg.el('text', {x: -460, y: 844, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 26, fill: YEL});
    var brkPct = botSvg.el('text', {x: -200, y: 844, 'text-anchor': 'end', 'font-family': 'Mono', 'font-size': 26, fill: HOT});
    var peakVal = botSvg.el('text', {x: -148, y: 904, 'font-family': 'Mono', 'font-size': 44, fill: WHT});
    var bestVal = botSvg.el('text', {x: 64, y: 904, 'font-family': 'Mono', 'font-size': 44, fill: CYAN});
    var topVal = botSvg.el('text', {x: 276, y: 904, 'font-family': 'Mono', 'font-size': 44, fill: WHT});
    var distVal = botSvg.el('text', {x: 496, y: 904, 'font-family': 'Mono', 'font-size': 44, fill: YEL});

    var setSpd = memo(function (n) { spdTxt.say(n); spdGhost.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var k = dLim(v.rpm / R.most, 0, 1), j;
      var px = Math.round(20 + k * 1340);
      bWin.go(0, px - 1380, 0);
      bPic.go(0, 1380 - px, 0);
      peakPin.go(0, Math.round(dLim(v.peak / R.most, 0, 1) * 1340), 0).fade(v.peak > 0 ? 1 : 0);

      setSpd(v.spd);
      setRpm(v.num);
      setGear(dGear(v));
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      var bVal = blow ? v.boost : v.load;
      airTxt.say(Math.round(bVal) + '%');
      gasBar.go(0, 0, 0, Math.max(0.005, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.005, dLim(v.brake, 0, 1)), 1);
      gasPct.say(Math.round(v.gas * 100) + '%');
      brkPct.say(Math.round(v.brake * 100) + '%');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topVal.say(Math.round(v.top));
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');

      /* 20 段声浪频谱（25Hz 节流更新，平滑回落） */
      eqTick += v.dt;
      if (eqTick > 0.04 || !eqLow.was.d) {
        eqTick = 0;
        var d1 = '', d2 = '', d3 = '', energy = v.on ? dLim(0.16 + 0.62 * k + 0.34 * v.load / 100, 0.08, 1) : 0.03;
        var center = 3 + k * 13;
        for (j = 0; j < BARS; j++) {
          var bell = Math.exp(-Math.pow((j - center) / 6.2, 2)) * 0.72 + 0.28;
          var mod = 0.68 + 0.32 * Math.sin(v.t * (5 + (j % 5) * 1.4) + j * 1.3);
          var tgt = dLim(energy * bell * mod + (v.flash > 0.08 && j < 6 ? 0.35 : 0), 0.04, 1);
          eqLvl[j] = tgt > eqLvl[j] ? dMix(eqLvl[j], tgt, 0.55) : Math.max(0.04, eqLvl[j] - 0.06);
          eqTop[j] = eqLvl[j] > eqTop[j] ? eqLvl[j] : Math.max(eqLvl[j], eqTop[j] - 0.025);
          var bx = 206 + j * 24, bh = Math.round(eqLvl[j] * 260), split = Math.min(bh, 175), py = 678 - Math.round(eqTop[j] * 260);
          d1 += 'M' + bx + ' 678h16v-' + split + 'h-16z';
          if (bh > 175) d2 += 'M' + bx + ' ' + (678 - split) + 'h16v-' + (bh - split) + 'h-16z';
          d3 += 'M' + bx + ' ' + py + 'h16v-6h-16z';
        }
        eqLow.a('d', d1); eqHi.a('d', d2); eqPeak.a('d', d3);
      }
    };
  }
};
