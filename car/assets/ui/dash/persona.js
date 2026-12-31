/* 怪盗团：红黑白斜切锐角漫画 UI + 波普旋转星 + 反转色块卡片 */
LOOK.persona = {
  pics: ['persona-bg', 'persona-star'], fonts: ['Saira', 'Oxanium'], tone: '#980a16',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 36;
    var RED = '#e21426', BLK = '#0c0a0d', WHT = '#fbf9f4', GLD = '#ffd428';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 26) + '" fill="' + (f || WHT) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('persona-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#0c0a0d'); });

    /* 旋转波普金星（放在挡位印章背后，平滑转动） */
    var star = D.part('persona-star', 28, 438, 110, 110, 0.92);

    /* 顶部斜切锯齿转速轨：沿斜线排列 36 个平行四边形块 */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), x = -696 + i * 38.5, yBot = 216 - t * 34, tall = 38 + 68 * t;
      cells.push('M' + dNum(x + 12) + ' ' + dNum(yBot - tall) + 'h28l-12 ' + dNum(tall) + 'h-28z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="#261f28"/><path d="' + cells.slice(cr).join('') + '" fill="#4d1018"/>';
    for (i = 0; i <= R.n; i++) {
      var ti = i / R.n, tx = -690 + ti * 1365, ty = 244 - ti * 34;
      h += txt(tx, ty, R.say(i), 26, i * R.each >= R.red ? GLD : WHT, 'middle', 'Oxanium');
    }
    h += txt(-680, 112, R.unit + ' RPM', 24, GLD, 'start', 'Oxanium');
    /* 左中主卡静态角标与车名 */
    h += word(-692, 396, E.name, 34, WHT) + word(-424, 386, E.brief, 24, GLD);
    h += txt(-182, 756, 'KM/H', 36, RED, 'middle', 'Oxanium');
    /* 右侧白卡（高对比黑字！）静态栏 */
    h += word(222, 366, '油门', 26, BLK) + word(222, 466, '刹车', 26, BLK) + word(222, 566, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 26, BLK);
    [382, 482, 582].forEach(function (yy) {
      h += '<path d="M222 ' + yy + 'L676 ' + (yy - 16) + 'L668 ' + (yy + 18) + 'L214 ' + (yy + 34) + 'z" fill="#ddd6ca"/>';
    });
    h += word(208, 706, '峰值转速', 24, '#5a5058') + word(468, 698, '零百加速', 24, '#5a5058');
    h += word(200, 824, '历史极速', 24, '#5a5058') + word(460, 816, '行驶里程', 24, '#5a5058');
    s.add(h);

    /* 动态转速锯齿块 */
    var revSvg = D.svg(-750, 20, 1500, 250, 1);
    var rWhite = revSvg.el('path', {fill: WHT});
    var rGold = revSvg.el('path', {fill: GLD});
    var rRed = revSvg.el('path', {fill: RED});
    var setRev = memo(function (n) {
      var mid = Math.round(cr * 0.78);
      rWhite.a('d', cells.slice(0, Math.min(n, mid)).join(''));
      rGold.a('d', n > mid ? cells.slice(mid, Math.min(n, cr)).join('') : '');
      rRed.a('d', n > cr ? cells.slice(cr, n).join('') : '');
    });

    /* 左中巨型微倾车速 + 星标挡位 */
    var midSvg = D.svg(-730, 300, 890, 560, 1);
    var spdShadow = midSvg.el('text', {x: -308, y: 716, transform: 'rotate(-3 -280 590)', 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 276, fill: RED, style: 'font-feature-settings:"tnum"'});
    var spdTxt = midSvg.el('text', {x: -322, y: 704, transform: 'rotate(-3 -280 590)', 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 276, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = midSvg.el('text', {x: -692, y: 816, 'font-family': 'Oxanium', 'font-size': 42, fill: GLD, style: 'font-feature-settings:"tnum"'});
    var gearTxt = midSvg.el('text', {x: 28, y: 478, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 118, fill: WHT, stroke: BLK, 'stroke-width': 8, 'paint-order': 'stroke'});
    var gForce = midSvg.el('text', {x: 28, y: 604, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 36, fill: GLD});

    /* 右侧白卡动态斜条 + 黑字数据 */
    var rSvg = D.svg(150, 300, 580, 650, 1);
    var barP = [RED, BLK, '#f09400'].map(function (c) { return rSvg.el('path', {fill: c}); });
    var pctTxts = [366, 466, 566].map(function (y) { return rSvg.el('text', {x: 672, y: y - 14, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 28, fill: BLK}); });
    var peakTxt = rSvg.el('text', {x: 208, y: 762, 'font-family': 'Saira', 'font-size': 48, fill: BLK});
    var bestTxt = rSvg.el('text', {x: 468, y: 754, 'font-family': 'Saira', 'font-size': 48, fill: RED});
    var topTxt = rSvg.el('text', {x: 200, y: 880, 'font-family': 'Saira', 'font-size': 48, fill: BLK});
    var distTxt = rSvg.el('text', {x: 460, y: 872, 'font-family': 'Saira', 'font-size': 48, fill: BLK});

    /* 底部状态标签（小面积、高反差） */
    var botSvg = D.svg(-740, 860, 840, 120, 1);
    var tags = [['冲刺弹射', -624, GLD], ['急速换挡', -424, WHT], ['尾排回火', -224, '#ff7a20'], ['高转红线', -24, RED]].map(function (w) {
      var r = botSvg.el('rect', {x: w[1] - 82, y: 896, width: 164, height: 48, rx: 4, fill: '#1a151c', stroke: '#3a303c', 'stroke-width': 2});
      var t = botSvg.el('text', {x: w[1], y: 930, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: '#6d6270'}).say(w[0]);
      return [r, t, w[2]];
    });

    function slantBar(yy, k) {
      var w = Math.max(4, 454 * dLim(k, 0, 1)), dy = -16 * (w / 454);
      return 'M222 ' + yy + 'L' + dNum(222 + w) + ' ' + dNum(yy + dy) + 'L' + dNum(214 + w) + ' ' + dNum(yy + dy + 34) + 'L214 ' + (yy + 34) + 'z';
    }

    var setSpd = memo(function (n) { spdTxt.say(n); spdShadow.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var hold = [0, 0, 0, 0], spin = 0;

    return function (v) {
      var k = dLim(v.rpm / R.most, 0, 1);
      setRev(Math.round(k * N));
      setSpd(v.spd);
      setRpm(v.num);
      setGear(dGear(v));
      gForce.say(Math.hypot(v.g, v.lat).toFixed(1) + ' G');

      spin = (spin + (12 + 120 * k) * dLim(v.dt, 0, 0.05)) % 360;
      star.go(spin, 0, 0, 0.88 + 0.16 * k);

      var bVal = (blow ? v.boost : v.load) / 100;
      barP[0].a('d', slantBar(382, v.gas));
      barP[1].a('d', slantBar(482, v.brake));
      barP[2].a('d', slantBar(582, bVal));
      pctTxts[0].say(Math.round(v.gas * 100) + '%');
      pctTxts[1].say(Math.round(v.brake * 100) + '%');
      pctTxts[2].say(Math.round(bVal * 100) + '%');

      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topTxt.say(Math.round(v.top) + ' km/h');
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');

      [v.launch, v.shift, v.flash > 0.08, v.rpm >= R.red * 0.94 || v.lim > 0.2].forEach(function (on, q) {
        hold[q] = on ? 0.35 : Math.max(0, hold[q] - v.dt);
        var lit = hold[q] > 0;
        tags[q][0].a('fill', lit ? tags[q][2] : '#1a151c').a('stroke', lit ? WHT : '#3a303c');
        tags[q][1].a('fill', lit ? BLK : '#6d6270');
      });
    };
  }
};
