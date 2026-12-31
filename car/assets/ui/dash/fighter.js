/* 战机平显：夜航战斗机翠绿平视 HUD（左右滚动卷尺 + 中央俯仰姿态梯 + 顶部航向罗盘） */
LOOK.fighter = {
  pics: ['fighter-bg'], fonts: ['Chakra', 'Mono'], tone: '#020705',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, blow = E.turbo || E.blower, i;
    var HUD = '#28ff7a', DIM = '#1a9e50', WARN = '#ff4430', AMB = '#ffc436';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || HUD) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="Mono" font-size="' + (z || 26) + '" fill="' + (f || HUD) + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('fighter-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#020705'); });

    /* 静态光学平显框架线、准星与标题 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 顶部航向罗盘指针与机种标识 */
    h += '<path d="M-320 132H320M0 132l-10 14h20z" fill="' + HUD + '" stroke="' + HUD + '" stroke-width="2.5"/>';
    h += word(-690, 114, E.name, 28, HUD) + word(690, 114, E.brief, 22, DIM, 'end');
    /* 左右卷尺纵轴线与刻度窗口框 */
    h += '<path d="M-474 220V790M474 220V790" stroke="' + HUD + '" stroke-width="3"/>';
    /* 左读数框（转速） */
    h += '<path d="M-694 468H-516L-494 500L-516 532H-694z" fill="rgba(2,14,8,0.85)" stroke="' + HUD + '" stroke-width="3"/>';
    /* 右读数框（空速 km/h） */
    h += '<path d="M694 468H516L494 500L516 532H694z" fill="rgba(2,14,8,0.85)" stroke="' + HUD + '" stroke-width="3"/>';
    h += word(-604, 206, '发动机转速', 22, DIM, 'middle') + mono(-604, 566, 'RPM', 22, DIM);
    h += word(604, 206, '空速指示', 22, DIM, 'middle') + mono(604, 566, 'KM/H', 22, DIM);

    /* 中央固定水线符号 (-v-) 与倾斜滚转刻度弧 */
    h += '<path d="M-74 500H-22L-11 516L0 500L11 516L22 500H74" fill="none" stroke="' + HUD + '" stroke-width="3.5"/>';
    h += '<circle cx="0" cy="500" r="4" fill="' + HUD + '"/>';
    h += '<path d="' + dArc(0, 500, 326, -30, 30) + '" fill="none" stroke="' + HUD + '" stroke-width="2" stroke-opacity=".6"/>';
    h += '<path d="' + dTicks(0, 500, 326, 340, -30, 30, 6) + '" stroke="' + HUD + '" stroke-width="2.5"/>';

    /* 底部信息带（推力 / 挡位 / 过载 / 零百 / 里程） */
    h += '<path d="M-690 834H690" stroke="' + HUD + '" stroke-opacity=".42" stroke-width="2"/>';
    h += word(-684, 874, '加力推力', 22, DIM) + word(-424, 874, blow ? (E.turbo ? '涡轮增压' : '增压比') : '进气负荷', 22, DIM);
    h += '<rect x="-684" y="892" width="220" height="18" fill="none" stroke="' + HUD + '" stroke-width="2"/>';
    h += '<rect x="-424" y="892" width="220" height="18" fill="none" stroke="' + HUD + '" stroke-width="2"/>';
    h += word(0, 874, '当前挡位', 22, DIM, 'middle');
    h += word(220, 874, '过载', 22, DIM) + word(388, 874, '零百', 22, DIM) + word(552, 874, '航程', 22, DIM);
    s.add(h);

    /* 顶部滚动航向罗盘条（纯 GPU translateX） */
    var hdgWrap = D.div(-320, 74, 640, 56, 'overflow:hidden'), hdgInner = document.createElement('div');
    hdgInner.style.cssText = 'position:absolute;left:0;top:0;width:2880px;height:56px;will-change:transform';
    var hdgSvg = '<svg viewBox="0 0 2880 56" style="width:2880px;height:56px">';
    for (i = 0; i <= 72; i++) {
      var hx = i * 40, deg = (i * 10) % 360, big = deg % 30 === 0;
      hdgSvg += '<path d="M' + hx + ' 56v-' + (big ? 16 : 9) + '" stroke="' + HUD + '" stroke-width="' + (big ? 2.5 : 1.5) + '"/>';
      if (big) {
        var lbl = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : ('0' + (deg / 10)).slice(-2);
        hdgSvg += '<text x="' + hx + '" y="32" text-anchor="middle" font-family="Mono" font-size="24" fill="' + HUD + '">' + lbl + '</text>';
      }
    }
    hdgSvg += '</svg>';
    hdgInner.innerHTML = hdgSvg; hdgWrap.el.appendChild(hdgInner);
    var hdgStrip = new Node1(hdgInner);

    /* 左侧垂直滚动转速卷尺（高 = 1800px，纯 GPU translateY！） */
    var rpmStep = 140, rpmTotalH = (R.n + 4) * rpmStep;
    var rTapeWrap = D.div(-474, 220, 148, 570, 'overflow:hidden'), rTapeDiv = document.createElement('div');
    rTapeDiv.style.cssText = 'position:absolute;left:0;top:0;width:148px;height:' + rpmTotalH + 'px;will-change:transform';
    var rSvgStr = '<svg viewBox="0 0 148 ' + rpmTotalH + '" style="width:148px;height:' + rpmTotalH + 'px">';
    for (i = 0; i <= R.n * 2; i++) {
      var val = i * R.each / 2, ty = rpmTotalH - 280 - (i / 2) * rpmStep, major = i % 2 === 0, hot = val >= R.red;
      rSvgStr += '<path d="M0 ' + dNum(ty) + 'h' + (major ? 26 : 14) + '" stroke="' + (hot ? WARN : HUD) + '" stroke-width="' + (major ? 3 : 2) + '"/>';
      if (major) rSvgStr += '<text x="36" y="' + dNum(ty + 9) + '" font-family="Mono" font-size="28" fill="' + (hot ? WARN : HUD) + '">' + R.say(i / 2) + '</text>';
    }
    rSvgStr += '</svg>';
    rTapeDiv.innerHTML = rSvgStr; rTapeWrap.el.appendChild(rTapeDiv);
    var rTape = new Node1(rTapeDiv);

    /* 右侧垂直滚动空速卷尺（纯 GPU translateY！） */
    var kStep = 120, kTotalH = (K.n + 4) * kStep;
    var kTapeWrap = D.div(326, 220, 148, 570, 'overflow:hidden'), kTapeDiv = document.createElement('div');
    kTapeDiv.style.cssText = 'position:absolute;left:0;top:0;width:148px;height:' + kTotalH + 'px;will-change:transform';
    var kSvgStr = '<svg viewBox="0 0 148 ' + kTotalH + '" style="width:148px;height:' + kTotalH + 'px">';
    for (i = 0; i <= K.n * 2; i++) {
      var ky = kTotalH - 280 - (i / 2) * kStep, maj = i % 2 === 0;
      kSvgStr += '<path d="M148 ' + dNum(ky) + 'h-' + (maj ? 26 : 14) + '" stroke="' + HUD + '" stroke-width="' + (maj ? 3 : 2) + '"/>';
      if (maj) kSvgStr += '<text x="112" y="' + dNum(ky + 9) + '" text-anchor="end" font-family="Mono" font-size="28" fill="' + HUD + '">' + K.say(i / 2) + '</text>';
    }
    kSvgStr += '</svg>';
    kTapeDiv.innerHTML = kSvgStr; kTapeWrap.el.appendChild(kTapeDiv);
    var kTape = new Node1(kTapeDiv);

    /* 中央动态俯仰姿态梯（clip 在中央窗口内，底部留出清晰状态字带） */
    var pitSvg = D.svg(-290, 210, 580, 550, 1);
    pitSvg.add('<defs><clipPath id="fgpit"><rect x="-270" y="220" width="540" height="528"/></clipPath></defs>');
    var pitG = pitSvg.add('<g clip-path="url(#fgpit)"><g id="fgp"></g></g>');
    var pitInner = new Node1(pitG.el.querySelector('#fgp'));
    var pHtml = '<path d="M-240 500H-94M94 500H240" stroke="' + HUD + '" stroke-width="3"/>';
    for (i = -4; i <= 4; i++) if (i) {
      var py = 500 - i * 68, dash = i < 0 ? ' stroke-dasharray="10 7"' : '';
      pHtml += '<path d="M-126 ' + py + 'h52v' + (i > 0 ? 12 : -12) + 'M126 ' + py + 'h-52v' + (i > 0 ? 12 : -12) + '" fill="none" stroke="' + HUD + '" stroke-width="2.5"' + dash + '/>';
      pHtml += '<text x="-138" y="' + (py + 8) + '" text-anchor="end" font-family="Mono" font-size="20" fill="' + HUD + '">' + Math.abs(i * 10) + '</text>';
      pHtml += '<text x="138" y="' + (py + 8) + '" font-family="Mono" font-size="20" fill="' + HUD + '">' + Math.abs(i * 10) + '</text>';
    }
    pitInner.el.innerHTML = pHtml;

    /* 读数框数值与底部遥测 */
    var dyn = D.svg(-740, 140, 1480, 820, 1);
    var rpmBox = dyn.el('text', {x: -604, y: 516, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 48, fill: HUD});
    var spdBox = dyn.el('text', {x: 604, y: 516, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 56, fill: HUD});
    var gearTxt = dyn.el('text', {x: 0, y: 942, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 62, fill: HUD});
    var warnTxt = dyn.el('text', {x: 0, y: 796, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 30, fill: HUD}).say('全状态正常');
    var gTxt = dyn.el('text', {x: 220, y: 928, 'font-family': 'Mono', 'font-size': 38, fill: HUD});
    var bestTxt = dyn.el('text', {x: 388, y: 928, 'font-family': 'Mono', 'font-size': 38, fill: HUD});
    var distTxt = dyn.el('text', {x: 552, y: 928, 'font-family': 'Mono', 'font-size': 38, fill: HUD});
    var abBar = D.div(-682, 894, 216, 14, 'background:#28ff7a;transform-origin:0 50%;will-change:transform');
    var airBar = D.div(-422, 894, 216, 14, 'background:#ffc436;transform-origin:0 50%;will-change:transform');

    var setSpd = memo(function (n) { spdBox.say(n); });
    var setRpm = memo(function (n) { rpmBox.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var hdg = 0, lastWay = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1.04), sk = dLim(v.kmh / K.most, 0, 1.04);
      /* 左右卷尺精准对齐中心线 y=500（相对卷尺窗顶 220 即 280） */
      var rAt = rpmTotalH - 280 - rk * R.n * rpmStep;
      var kAt = kTotalH - 280 - sk * K.n * kStep;
      rTape.go(0, 0, 280 - rAt);
      kTape.go(0, 0, 280 - kAt);

      /* 航向罗盘随假想弯道累积转向 */
      hdg = (hdg + dBend(v.way) * dLim(v.way - lastWay, 0, 15) * 420 + 360) % 360;
      lastWay = v.way;
      hdgStrip.go(0, 320 - (hdg / 10) * 40 - 720, 0);

      /* 中央俯仰与滚转 */
      var roll = dLim(-v.lat * 18, -28, 28), pitch = dLim(v.g * 54, -85, 85);
      pitInner.a('transform', 'translate(0 ' + dNum(pitch) + ') rotate(' + dNum(roll) + ' 0 500)');

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      rpmBox.a('fill', hot ? WARN : HUD);
      warnTxt.say(v.lim > 0.2 ? '主推力超限' : v.launch ? '全加力起飞' : v.flash > 0.08 ? '尾喷回火' : hot ? '注意换挡' : v.on ? '全状态正常' : '航电待机')
        .a('fill', v.lim > 0.2 ? WARN : (hot || v.launch || v.flash > 0.08) ? AMB : HUD);

      abBar.go(0, 0, 0, Math.max(0.005, dLim(v.gas, 0, 1)), 1);
      airBar.go(0, 0, 0, Math.max(0.005, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(1) + 'G');
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1));
    };
  }
};
