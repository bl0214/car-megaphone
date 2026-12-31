/* 秋名车神：右侧午夜山道赛璐璐漂移 AE86 原画 + 左侧经典 JDM 白底指针转速表 + 晃水豆腐纸杯 + 绿屏数字仪 */
LOOK.initial = {
  pics: ['initial-bg', 'initial-needle', 'initial-cup'], fonts: ['Saira', 'Oxanium'], tone: '#060810',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var LX = -466, LY = 382, LR = 236, A0 = -132, A1 = 132;
    var INK = '#16181e', RED = '#dc2218', AMB = '#ffaa28', GRN = '#58f09c', WHT = '#f6f4ec', DIM = '#9ea8b8';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽秋名山漂移原画（右侧完整露出夜战山道与熊猫色 AE86，左侧深蓝夜幕留作 JDM 仪表区） */
    D.pic('initial-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#060810'); });

    /* 左侧经典 JDM 白底转速大盘 + 右旁豆腐纸杯槽 + 左下复刻 90 年代绿光液晶屏（右侧 +18..+750 100% 留给漂移赛车！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += word(-712, 64, E.name, 32, WHT) + word(-712, 98, E.brief, 20, AMB);

    /* 白底指针表盘外框与瓷白表盘 */
    h += '<circle cx="' + LX + '" cy="' + LY + '" r="' + (LR + 14) + '" fill="rgba(16,20,28,0.88)" stroke="#626b7c" stroke-width="4"/>';
    h += '<circle cx="' + LX + '" cy="' + LY + '" r="' + LR + '" fill="rgba(247,244,234,0.95)" stroke="#242832" stroke-width="5"/>';
    var redA = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dRing(LX, LY, LR - 26, LR - 8, redA, A1) + '" fill="' + RED + '" fill-opacity=".9"/>';
    h += '<path d="' + dTicks(LX, LY, LR - 18, LR - 8, A0, A1, R.n * 5, 5) + '" stroke="#5a606c" stroke-width="1.8"/>';
    h += '<path d="' + dTicks(LX, LY, LR - 30, LR - 8, A0, A1, R.n) + '" stroke="' + INK + '" stroke-width="3.8"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(LX, LY, LR - 52, a), hot = i * R.each >= R.red;
      h += txt(p[0], p[1] + 11, R.say(i), 32, hot ? RED : INK, 'middle', 'Saira');
    }
    h += txt(LX, LY - 60, R.unit + ' r/min', 20, '#5a5f68');

    /* 豆腐水杯半透杯槽卡片（放在转速表右旁、不碰右侧 AE86！） */
    h += '<rect x="-196" y="198" width="184" height="398" rx="18" fill="rgba(10,14,24,0.78)" stroke="rgba(255,170,40,0.48)" stroke-width="2"/>';
    h += word(-104, 236, '豆腐水杯', 22, AMB, 'middle');
    h += word(-104, 520, '横向 G', 19, DIM, 'middle');

    /* 左下经典 90 年代绿光液晶仪表盒 */
    h += '<rect x="-712" y="652" width="700" height="292" rx="18" fill="rgba(8,14,20,0.84)" stroke="rgba(88,240,156,0.45)" stroke-width="2.2"/>';
    h += '<rect x="-692" y="672" width="448" height="148" rx="10" fill="rgba(6,22,18,0.88)" stroke="rgba(88,240,156,0.28)" stroke-width="1.5"/>';
    h += txt(-260, 804, 'KM/H', 22, '#6cc896', 'end') + word(-674, 704, '数字车速', 20, '#6cc896');
    h += word(-128, 702, '当前挡位', 20, AMB, 'middle');
    h += word(-690, 862, '油门', 20, GRN) + word(-690, 912, '刹车', 20, '#ff5448');
    h += '<rect x="-636" y="846" width="180" height="16" rx="4" fill="rgba(255,255,255,0.12)"/>';
    h += '<rect x="-636" y="896" width="180" height="16" rx="4" fill="rgba(255,255,255,0.12)"/>';
    h += word(-424, 864, '峰值', 19, DIM) + word(-286, 864, '零百', 19, DIM) + word(-152, 864, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 19, DIM);
    s.add(h);

    /* 高转警示灯（位于白盘正下方框内） */
    var lampSvg = D.svg(LX - 92, LY + 92, 184, 52, 1);
    var lampBg = lampSvg.el('rect', {x: LX - 82, y: LY + 98, width: 164, height: 38, rx: 19, fill: '#261408', stroke: '#6c481c', 'stroke-width': 2});
    var lampTx = lampSvg.el('text', {x: LX, y: LY + 124, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 20, fill: '#967244'}).say('高转警示');

    /* 3D 红指针（纯 GPU 旋转） */
    var nRev = D.part('initial-needle', LX, LY, 40, 290, 0.68);

    /* 纸杯物理阻尼晃水动效：梯形裁切水面 + initial-cup 外壳 */
    var cupSvg = D.svg(-184, 258, 160, 214, 1);
    cupSvg.add('<defs><clipPath id="inicup"><path d="M-155 284L-53 284L-69 446L-139 446z"/></clipPath></defs>');
    var water = cupSvg.el('path', {fill: '#48c8ff', 'fill-opacity': 0.78, 'clip-path': 'url(#inicup)'});
    var foam = cupSvg.el('path', {fill: 'none', stroke: '#e8fbff', 'stroke-width': 4, 'clip-path': 'url(#inicup)'});
    D.pic('initial-cup', -104, 365);

    /* 动态数据与液晶读数 */
    var dyn = D.svg(-730, 440, 740, 520, 1);
    var cupStat = dyn.el('text', {x: -104, y: 492, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 21, fill: GRN}).say('滴水未洒');
    var gTxt = dyn.el('text', {x: -104, y: 564, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 34, fill: WHT});

    var spdTxt = dyn.el('text', {x: -556, y: 804, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 118, fill: GRN, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = dyn.el('text', {x: -260, y: 716, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 30, fill: AMB});
    var distTxt = dyn.el('text', {x: -260, y: 760, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 26, fill: '#8adcb2'});

    var gearBox = dyn.el('rect', {x: -214, y: 716, width: 172, height: 104, rx: 12, fill: 'rgba(22,18,10,0.9)', stroke: AMB, 'stroke-width': 3});
    var gearTxt = dyn.el('text', {x: -128, y: 798, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 86, fill: AMB});

    var peakTxt = dyn.el('text', {x: -424, y: 916, 'font-family': 'Oxanium', 'font-size': 34, fill: WHT});
    var bestTxt = dyn.el('text', {x: -286, y: 916, 'font-family': 'Oxanium', 'font-size': 34, fill: AMB});
    var airTxt = dyn.el('text', {x: -152, y: 916, 'font-family': 'Oxanium', 'font-size': 34, fill: '#58c8ff'});

    var gasBar = D.div(-636, 846, 180, 16, 'background:#48e88c;border-radius:4px;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(-636, 896, 180, 16, 'background:#f0382c;border-radius:4px;transform-origin:0 50%;will-change:transform');

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var slosh = 0, sloshV = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1.03), u = v.rpm / R.red, dt = dLim(v.dt, 0.001, 0.05);
      nRev.go(A0 + (A1 - A0) * rk);
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      var hi = u >= 0.88 || v.lim > 0.2;
      lampBg.a('fill', hi ? (v.lim > 0.2 ? RED : AMB) : '#261408').a('stroke', hi ? '#fff2cc' : '#6c481c');
      lampTx.a('fill', hi ? '#140804' : '#967244').say(v.lim > 0.2 ? '请升挡' : hi ? '接近红线' : '高转警示');
      gearBox.a('stroke', hi ? RED : AMB);

      gasBar.go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);

      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      airTxt.say(Math.round(blow ? v.boost : v.load) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');

      /* 豆腐水杯物理阻尼晃水 */
      var target = dLim(v.lat * 26 + v.g * 8, -32, 32);
      sloshV += (target - slosh) * 28 * dt - sloshV * 4.2 * dt;
      slosh = dLim(slosh + sloshV * dt, -36, 36);
      var wy = 346 - dLim(Math.abs(v.g) * 6, 0, 12), ripple = Math.sin(v.t * 6) * (1.2 + Math.abs(slosh) * 0.14);
      var yL = dNum(wy - slosh + ripple), yR = dNum(wy + slosh - ripple);
      water.a('d', 'M-178 ' + yL + 'Q-104 ' + dNum(wy - ripple * 1.4) + ' -30 ' + yR + 'L-30 456L-178 456z');
      foam.a('d', 'M-178 ' + yL + 'Q-104 ' + dNum(wy - ripple * 1.4) + ' -30 ' + yR);
      var spill = Math.abs(slosh) > 25;
      cupStat.say(spill ? '快洒了!' : Math.abs(slosh) > 13 ? '轻微晃动' : '滴水未洒').a('fill', spill ? '#ff5844' : GRN);
    };
  }
};
