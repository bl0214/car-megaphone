/* 光轮赛道：电子世界争霸战黑曜石荧光网格 + 旋转身份光盘 + 玻璃全息棱镜 */
LOOK.tron = {
  pics: ['tron-bg', 'tron-disc'], fonts: ['Chakra', 'Oxanium'], tone: '#010308',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, HY = 460;
    var DX = -340, DY = 495, RAD = 250, A0 = -135, A1 = 135;
    var CYAN = '#00eaff', ORG = '#ff7a14', RED = '#ff2a48', WHT = '#effcff', DIM = '#6cb0c6';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('tron-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#010308'); });

    /* 3D 荧光推进水平网格线（随车速流向眼前，25Hz 节流） */
    var grd = D.svg(-750, HY, 1500, 540, 1);
    var hLines = grd.el('path', {fill: 'none', stroke: CYAN, 'stroke-opacity': 0.28, 'stroke-width': 2});

    /* 左侧旋转 Tron 身份光盘（纯 GPU rotate） */
    var disc = D.part('tron-disc', DX, DY, 340, 340, 0.96);

    /* 静态标尺与右侧棱镜面板标签 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 顶栏 */
    h += word(-704, 70, E.name, 30, WHT) + word(-340, 70, E.brief, 22, CYAN) + txt(704, 70, 'GRID TELEMETRY', 22, ORG, 'end');
    /* 左光盘内转速暗轨与刻度 */
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(DX, DY, RAD, A0, A1) + '" fill="none" stroke="#082434" stroke-width="24"/>';
    h += '<path d="' + dArc(DX, DY, RAD, aRed, A1) + '" fill="none" stroke="' + ORG + '" stroke-opacity=".46" stroke-width="24"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(DX, DY, RAD - 42, a);
      h += txt(p[0], p[1] + 9, R.say(i), 26, i * R.each >= R.red ? ORG : '#a8efff');
    }
    h += txt(DX, DY + 86, R.unit + ' RPM', 22, DIM);

    /* 右侧玻璃棱镜：超大速度 + 挡位 + 光轨踏板条 + 成绩 */
    h += word(110, 190, '光轮速度', 24, CYAN) + word(594, 190, '挡位', 24, ORG, 'middle');
    h += txt(492, 438, 'KM/H', 28, CYAN, 'end');
    h += '<path d="M108 456H696" stroke="' + CYAN + '" stroke-opacity=".35" stroke-width="2"/>';
    h += word(110, 514, '油门光轨', 22, CYAN) + word(110, 594, '制动能量', 22, ORG) + word(110, 674, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气出力', 22, WHT);
    [530, 610, 690].forEach(function (yy) { h += '<rect x="110" y="' + yy + '" width="584" height="16" rx="2" fill="#071e2c"/>'; });
    h += '<path d="M108 742H696" stroke="' + CYAN + '" stroke-opacity=".28" stroke-width="1.5"/>';
    h += word(110, 782, '峰值转速', 20, DIM) + word(278, 782, '零百加速', 20, DIM) + word(436, 782, '离心载荷', 20, DIM) + word(586, 782, '网格里程', 20, DIM);
    s.add(h);

    /* 左光盘动态能量弧 + 数字转速 */
    var lSvg = D.svg(DX - 290, DY - 290, 580, 580, 1);
    var revArc = lSvg.el('path', {fill: 'none', stroke: CYAN, 'stroke-width': 24});
    var redArc = lSvg.el('path', {fill: 'none', stroke: ORG, 'stroke-width': 24});
    var rpmTxt = lSvg.el('text', {x: DX, y: DY + 22, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 86, fill: WHT, style: 'font-feature-settings:"tnum"'});

    /* 右棱镜动态大字与进度光条 */
    var rSvg = D.svg(70, 170, 660, 700, 1);
    var spdTxt = rSvg.el('text', {x: 112, y: 392, 'font-family': 'Chakra', 'font-size': 202, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var gearBox = rSvg.el('rect', {x: 528, y: 222, width: 132, height: 186, rx: 10, fill: '#061a26', stroke: ORG, 'stroke-width': 4});
    var gearTxt = rSvg.el('text', {x: 594, y: 368, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 134, fill: ORG});
    var rPcts = [514, 594, 674].map(function (y) { return rSvg.el('text', {x: 694, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 26, fill: CYAN}); });
    var peakVal = rSvg.el('text', {x: 110, y: 836, 'font-family': 'Oxanium', 'font-size': 34, fill: WHT});
    var bestVal = rSvg.el('text', {x: 278, y: 836, 'font-family': 'Oxanium', 'font-size': 34, fill: CYAN});
    var gVal = rSvg.el('text', {x: 436, y: 836, 'font-family': 'Oxanium', 'font-size': 34, fill: ORG});
    var distVal = rSvg.el('text', {x: 586, y: 836, 'font-family': 'Oxanium', 'font-size': 32, fill: WHT});

    var bars = [
      D.div(110, 530, 584, 16, 'background:linear-gradient(90deg,#00a4cc,#00eaff);border-radius:2px;transform-origin:0 50%;will-change:transform'),
      D.div(110, 610, 584, 16, 'background:linear-gradient(90deg,#cc4800,#ff7a14);border-radius:2px;transform-origin:0 50%;will-change:transform'),
      D.div(110, 690, 584, 16, 'background:linear-gradient(90deg,#00eaff,#ffffff);border-radius:2px;transform-origin:0 50%;will-change:transform')
    ];

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rot = 0, gTick = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), redK = dLim(R.red / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05);
      var aNow = A0 + (A1 - A0) * rk;
      revArc.a('d', rk > 0.008 ? dArc(DX, DY, RAD, A0, Math.min(aNow, aRed)) : '');
      redArc.a('d', rk > redK + 0.008 ? dArc(DX, DY, RAD, aRed, aNow) : '');
      rot = (rot + (14 + 95 * rk) * dt) % 360;
      disc.go(rot);

      /* 推进网格水平线（随 v.way 前进） */
      gTick += dt;
      if (gTick > 0.036 || !hLines.was.d) {
        gTick = 0;
        var hd = '', phase = (v.way / 12) % 1;
        for (var k = 0; k < 10; k++) {
          var z = (k + (1 - phase)) / 10;
          var yy = HY + z * z * 540;
          hd += 'M-750 ' + dNum(yy) + 'H750';
        }
        hLines.a('d', hd);
      }

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      gearBox.a('stroke', hot ? RED : ORG);
      gearTxt.a('fill', hot ? RED : ORG);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      rPcts[0].say(Math.round(v.gas * 100) + '%');
      rPcts[1].say(Math.round(v.brake * 100) + '%');
      rPcts[2].say(Math.round(air * 100) + '%');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
