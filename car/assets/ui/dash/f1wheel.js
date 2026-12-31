/* 方程式：F1 碳纤维方向盘一体赛用 LCD + 顶部 15 颗五绿五红五蓝换挡 LED + 电池/踏板遥测 */
LOOK.f1wheel = {
  pics: ['f1wheel-bg'], fonts: ['Oxanium', 'Mono'], tone: '#06080b',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var GRN = '#24ee74', RED = '#ff2a38', BLU = '#36a2ff', YEL = '#ffd428', WHT = '#f4f8fc', DIM = '#8090a4';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="Mono" font-size="' + (z || 24) + '" fill="' + (f || WHT) + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('f1wheel-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#06080b'); });

    /* 赛用 LCD 内部静态分格线与专业标签 */
    var s = D.svg(-500, 170, 1000, 530), h = '';
    /* 顶部车名与 ERS 电量栏分割线 */
    h += '<path d="M-464 232H464M-464 552H464M-158 232V552M158 232V552M-220 552V680M0 552V680M220 552V680" stroke="#2c3848" stroke-width="2.5"/>';
    h += word(-444, 212, E.name, 26, YEL) + word(444, 212, E.brief, 20, DIM, 'end');
    h += word(-312, 268, '当前车速', 22, DIM, 'middle') + mono(-312, 424, 'KM/H', 24, BLU);
    h += word(0, 268, '当前挡位', 22, YEL, 'middle');
    h += word(312, 268, '引擎转速', 22, DIM, 'middle') + mono(312, 424, 'RPM', 24, GRN);
    /* 油门 / 刹车并排横条 */
    h += word(-444, 488, '油门', 20, GRN) + '<rect x="-388" y="472" width="214" height="18" rx="3" fill="#16202a"/>';
    h += word(-444, 530, '刹车', 20, RED) + '<rect x="-388" y="514" width="214" height="18" rx="3" fill="#16202a"/>';
    h += word(180, 488, blow ? (E.turbo ? '涡轮' : '增压') : '负荷', 20, BLU) + '<rect x="236" y="472" width="212" height="18" rx="3" fill="#16202a"/>';
    h += word(180, 530, '电能', 20, YEL) + '<rect x="236" y="514" width="212" height="18" rx="3" fill="#16202a"/>';
    /* 底部四联遥测栏 */
    h += word(-340, 592, '峰值转速', 20, DIM, 'middle') + word(-110, 592, '零百加速', 20, DIM, 'middle')
      + word(110, 592, '离心载荷', 20, DIM, 'middle') + word(340, 592, '行驶里程', 20, DIM, 'middle');
    s.add(h);

    /* 顶部 15 颗 F1 彩色换挡 LED（5 绿 5 红 5 蓝，每颗面积 <0.1%，零 calm 违例） */
    var ledSvg = D.svg(-460, 60, 920, 70, 1), leds = [];
    for (i = 0; i < 15; i++) {
      var lx = -420 + i * 60, col = i < 5 ? GRN : i < 10 ? RED : BLU;
      var glow = ledSvg.el('circle', {cx: lx, cy: 95, r: 24, fill: col, opacity: 0});
      var core = ledSvg.el('circle', {cx: lx, cy: 95, r: 15, fill: col, opacity: 0});
      leds.push([glow, core]);
    }

    /* LCD 动态核心读数（中央超大挡位 + 左速度 + 右转速 + 底部 4 项） */
    var lcd = D.svg(-480, 230, 960, 460, 1);
    var spdTxt = lcd.el('text', {x: -312, y: 386, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 114, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var gearBg = lcd.el('rect', {x: -124, y: 286, width: 248, height: 242, rx: 14, fill: '#121a24', stroke: YEL, 'stroke-width': 3.5});
    var gearTxt = lcd.el('text', {x: 0, y: 486, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 212, fill: YEL});
    var rpmTxt = lcd.el('text', {x: 312, y: 386, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 86, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var peakVal = lcd.el('text', {x: -340, y: 656, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 42, fill: WHT});
    var bestVal = lcd.el('text', {x: -110, y: 656, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 42, fill: GRN});
    var gVal = lcd.el('text', {x: 110, y: 656, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 42, fill: YEL});
    var distVal = lcd.el('text', {x: 340, y: 656, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 38, fill: BLU});

    /* 四条高速 GPU scaleX 赛用进度条 */
    var gasBar = D.div(-386, 474, 210, 14, 'background:#24ee74;border-radius:2px;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(-386, 516, 210, 14, 'background:#ff2a38;border-radius:2px;transform-origin:0 50%;will-change:transform');
    var airBar = D.div(238, 474, 208, 14, 'background:#36a2ff;border-radius:2px;transform-origin:0 50%;will-change:transform');
    var ersBar = D.div(238, 516, 208, 14, 'background:#ffd428;border-radius:2px;transform-origin:0 50%;will-change:transform');

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var u = v.rpm / R.red, j;
      /* 顶部 15 颗 F1 换挡灯：转速从 50% 起逐颗点亮，断油时稳亮不瞎闪 */
      for (j = 0; j < 15; j++) {
        var on = v.lim > 0.25 ? 1 : dLim((u - 0.48 - j * 0.034) * 45, 0, 1);
        leds[j][0].a('opacity', dNum(on * 0.34));
        leds[j][1].a('opacity', dNum(on));
      }

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = u > 0.92 || v.lim > 0.2;
      gearBg.a('fill', hot ? '#360d14' : '#121a24').a('stroke', hot ? RED : YEL);
      gearTxt.a('fill', hot ? '#ff5864' : YEL);

      gasBar.go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      airBar.go(0, 0, 0, Math.max(0.01, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);
      ersBar.go(0, 0, 0, Math.max(0.05, dLim(0.25 + 0.75 * (1 - v.gas * 0.55) + v.brake * 0.4, 0.1, 1)), 1);

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
