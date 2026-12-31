/* 秋名山：经典 JDM 白底指针双表 + 侧倾晃水纸杯 + 高转警报蜂鸣灯 */
LOOK.initial = {
  pics: ['initial-bg', 'initial-needle', 'initial-cup'], fonts: ['Saira', 'Oxanium'], tone: '#07090f',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, blow = E.turbo || E.blower, i;
    var LX = -370, LY = 475, LR = 330, RX = 270, RY = 455, RR = 250;
    var A0 = -132, A1 = 132, INK = '#16181e', RED = '#d82018', AMB = '#ffaa28', GRN = '#58f09c';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || '#b0b8c4') + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('initial-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07090f'); });

    /* 静态刻度、红线扇区与铭牌 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 左大白盘：转速表刻度 + 红线带 */
    var redA = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dRing(LX, LY, LR - 32, LR - 10, redA, A1) + '" fill="' + RED + '" fill-opacity=".88"/>';
    h += '<path d="' + dTicks(LX, LY, LR - 24, LR - 10, A0, A1, R.n * 5, 5) + '" stroke="#4b4f58" stroke-width="2.2"/>';
    h += '<path d="' + dTicks(LX, LY, LR - 38, LR - 10, A0, A1, R.n) + '" stroke="' + INK + '" stroke-width="4.5"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(LX, LY, LR - 68, a), hot = i * R.each >= R.red;
      h += txt(p[0], p[1] + 14, R.say(i), 42, hot ? RED : INK, 'middle', 'Saira');
    }
    h += txt(LX, LY - 86, R.unit + ' r/min', 24, '#5a5f68') + word(LX, LY + 124, E.name, 26, INK, 'middle') + word(LX, LY + 154, E.brief, 20, '#5a5f68', 'middle');

    /* 右中白盘：时速表刻度 */
    h += '<path d="' + dTicks(RX, RY, RR - 20, RR - 8, A0, A1, K.n * 2, 2) + '" stroke="#5a5f68" stroke-width="2"/>';
    h += '<path d="' + dTicks(RX, RY, RR - 32, RR - 8, A0, A1, K.n) + '" stroke="' + INK + '" stroke-width="3.6"/>';
    for (i = 0; i <= K.n; i++) {
      if (K.n > 10 && i % 2) continue;
      var ak = A0 + (A1 - A0) * i / K.n, pk = dAt(RX, RY, RR - 56, ak);
      h += txt(pk[0], pk[1] + 10, K.say(i), 30, INK, 'middle', 'Saira');
    }
    h += txt(RX, RY - 64, 'km/h', 24, '#5a5f68') + word(RX, RY + 92, '挡位', 22, '#5a5f68', 'middle');

    /* 底部绿屏标签 */
    h += word(62, 782, '数字车速', 22, '#6ea684') + word(206, 782, '数字转速', 22, '#6ea684') + word(364, 782, '里程 km', 22, '#6ea684');
    h += word(-704, 868, '峰值', 24, '#9ea6b2') + word(-536, 868, '零百', 24, '#9ea6b2') + word(-360, 868, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 24, '#9ea6b2');
    /* 右侧纸杯槽标题 */
    h += word(633, 252, '水杯稳度', 24, AMB, 'middle') + word(633, 560, '油门', 22, '#9ea6b2', 'middle') + word(633, 668, '刹车', 22, '#9ea6b2', 'middle') + word(633, 786, '横向 G', 22, '#9ea6b2', 'middle');
    h += '<rect x="572" y="576" width="122" height="22" rx="4" fill="#181c24"/><rect x="572" y="684" width="122" height="22" rx="4" fill="#181c24"/>';
    s.add(h);

    /* 双表上中缝隙独立高转蜂鸣警示灯（不遮挡表圈，面积 <1%） */
    var lampSvg = D.svg(-106, 98, 212, 62, 1);
    var lampBg = lampSvg.el('rect', {x: -88, y: 106, width: 176, height: 46, rx: 23, fill: '#261408', stroke: '#6c481c', 'stroke-width': 2.5});
    var lampTx = lampSvg.el('text', {x: 0, y: 137, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: '#8a6638'}).say('高转警示');

    /* 盘面内数字（挡位放右盘下半区） */
    var gSvg = D.svg(RX - 64, RY + 100, 128, 96, 1);
    gSvg.add('<rect x="' + (RX - 44) + '" y="' + (RY + 106) + '" width="88" height="84" rx="10" fill="#15181e"/>');
    var gear = gSvg.el('text', {x: RX, y: RY + 172, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 68, fill: AMB});

    /* 双白盘的 3D 红指针（纯 GPU 旋转） */
    var nRev = D.part('initial-needle', LX, LY, 40, 290, 0.94);
    var nSpd = D.part('initial-needle', RX, RY, 40, 290, 0.72);

    /* 纸杯晃水动效：梯形裁切内画倾斜水面 + 水杯外壳盖在上面！ */
    var cupSvg = D.svg(556, 274, 154, 214, 1);
    cupSvg.add('<defs><clipPath id="inicup"><path d="M582 300L684 300L668 462L598 462z"/></clipPath></defs>');
    var water = cupSvg.el('path', {fill: '#48c8ff', 'fill-opacity': 0.72, 'clip-path': 'url(#inicup)'});
    var foam = cupSvg.el('path', {fill: 'none', stroke: '#e8fbff', 'stroke-width': 4, 'clip-path': 'url(#inicup)'});
    D.pic('initial-cup', 633, 381);

    /* 底部数字液晶 & 右栏数据 */
    var lcd = D.svg(-720, 740, 1440, 180, 1);
    var spdTxt = lcd.el('text', {x: 112, y: 862, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 56, fill: GRN});
    var rpmTxt = lcd.el('text', {x: 266, y: 862, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 52, fill: GRN});
    var distTxt = lcd.el('text', {x: 422, y: 862, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 46, fill: AMB});
    var peakTxt = lcd.el('text', {x: -632, y: 868, 'font-family': 'Oxanium', 'font-size': 32, fill: '#f2efe4'});
    var bestTxt = lcd.el('text', {x: -468, y: 868, 'font-family': 'Oxanium', 'font-size': 32, fill: AMB});
    var airTxt = lcd.el('text', {x: -286, y: 868, 'font-family': 'Oxanium', 'font-size': 32, fill: '#58c8ff'});
    var gTxt = lcd.el('text', {x: 633, y: 842, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 34, fill: '#f2efe4'});
    var cupStat = lcd.el('text', {x: 633, y: 522, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: GRN}).say('滴水未洒');

    var gasBar = D.div(574, 578, 118, 18, 'background:#48e88c;border-radius:3px;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(574, 686, 118, 18, 'background:#f0382c;border-radius:3px;transform-origin:0 50%;will-change:transform');

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gear.say(g); });
    var slosh = 0, sloshV = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1.03), sk = dLim(v.kmh / K.most, 0, 1.03), u = v.rpm / R.red;
      nRev.go(A0 + (A1 - A0) * rk);
      nSpd.go(A0 + (A1 - A0) * sk);
      setSpd(v.spd);
      setRpm(v.num);
      setGear(dGear(v));
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1));
      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      airTxt.say(Math.round(blow ? v.boost : v.load) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      gasBar.go(0, 0, 0, Math.max(0.005, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.005, dLim(v.brake, 0, 1)), 1);

      /* 高转蜂鸣灯（平滑，不频闪） */
      var hi = u >= 0.88 || v.lim > 0.2;
      lampBg.a('fill', hi ? (v.lim > 0.2 ? RED : AMB) : '#261408').a('stroke', hi ? '#fff2cc' : '#6c481c');
      lampTx.a('fill', hi ? '#140804' : '#8a6638').say(v.lim > 0.2 ? '请升挡' : hi ? '接近红线' : '高转警示');

      /* 纸杯物理阻尼晃水模型 */
      var target = dLim(v.lat * 26 + v.g * 8, -34, 34);
      var dt = dLim(v.dt, 0.001, 0.05);
      sloshV += (target - slosh) * 28 * dt - sloshV * 4.2 * dt;
      slosh = dLim(slosh + sloshV * dt, -38, 38);
      var wy = 362 - dLim(Math.abs(v.g) * 6, 0, 12), ripple = Math.sin(v.t * 6) * (1.2 + Math.abs(slosh) * 0.14);
      var yL = dNum(wy - slosh + ripple), yR = dNum(wy + slosh - ripple);
      water.a('d', 'M560 ' + yL + 'Q633 ' + dNum((wy - ripple * 1.4)) + ' 706 ' + yR + 'L706 472L560 472z');
      foam.a('d', 'M560 ' + yL + 'Q633 ' + dNum((wy - ripple * 1.4)) + ' 706 ' + yR);
      var spill = Math.abs(slosh) > 25;
      cupStat.say(spill ? '快洒了!' : Math.abs(slosh) > 13 ? '轻微晃动' : '滴水未洒').a('fill', spill ? '#ff5844' : AMB);
    };
  }
};
