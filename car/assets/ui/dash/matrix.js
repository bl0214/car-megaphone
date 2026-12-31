/* 黑客矩阵：无缝滚落数字代码雨 + CRT 绿色终端窗口 + 实时引擎示波器 */
LOOK.matrix = {
  pics: ['matrix-bg', 'matrix-rain'], fonts: ['Mono', 'Chakra'], tone: '#010502',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 48;
    var GRN = '#00ff66', MINT = '#b8ffd0', RED = '#ff3048', AMB = '#ffd040', DIM = '#2f9958';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || GRN) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="Mono" font-size="' + (z || 24) + '" fill="' + (f || GRN) + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 底层无缝纵向滚动代码雨（纯 GPU translateY，半透置于背景之上，极度省电顺滑！） */
    var rainWrap = D.div(-1400, 0, 2800, 1000, 'overflow:hidden;background:#010502');
    var rainEl = document.createElement('div');
    rainEl.style.cssText = 'position:absolute;left:0;top:-500px;width:2800px;height:1500px;background:url(dash/matrix-rain.webp) 0 0/560px 500px repeat;opacity:.55;will-change:transform';
    rainWrap.el.appendChild(rainEl);
    var rain = new Node1(rainEl);

    /* 半透终端玻璃壳盖在代码雨上（窗口内部清晰不花眼，两翼透出飘落代码雨！） */
    D.pic('matrix-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#010502'); });

    /* 终端窗口标题栏与静态刻度 */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];
    h += mono(-712, 58, 'SYS://ENGINE_CORE', 20, MINT, 'start') + word(-420, 58, E.name, 22, MINT) + word(712, 58, E.brief, 20, GRN, 'end');
    h += mono(-712, 332, 'TTY0://VELOCITY_MATRIX', 20, MINT, 'start') + mono(176, 332, 'TTY1://OSC_WAVEFORM', 20, MINT, 'start');
    h += mono(-712, 804, 'BUS://TELEMETRY_STREAM', 20, MINT, 'start');

    /* 顶部 48 格终端方块 RPM 轨 */
    for (i = 0; i < N; i++) {
      var bx = -700 + i * 29.2;
      cells.push('M' + dNum(bx) + ' 112h22v106h-22z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="#092914"/><path d="' + cells.slice(cr).join('') + '" fill="#320b12"/>';
    for (i = 0; i <= R.n; i++) {
      var tx = -694 + 1396 * i / R.n;
      h += mono(dLim(tx, -700, 702), 258, R.say(i), 24, i * R.each >= R.red ? RED : GRN);
    }
    h += mono(702, 102, R.unit + ' RPM', 20, DIM, 'end');

    /* 主终端静态标签 */
    h += mono(-20, 686, 'KM/H', 32, DIM, 'end') + word(-696, 404, '当前挡位', 22, DIM);
    /* 右示波器网格线 */
    for (i = 0; i < 4; i++) h += '<path d="M180 ' + (396 + i * 62) + 'H708" stroke="#00ff66" stroke-opacity=".18" stroke-width="1.5"/>';
    h += word(180, 668, '油门', 22, GRN) + word(180, 718, '刹车', 22, RED);
    h += '<rect x="248" y="652" width="456" height="18" fill="#092914" stroke="#00ff66" stroke-opacity=".4" stroke-width="1.5"/>';
    h += '<rect x="248" y="702" width="456" height="18" fill="#092914" stroke="#ff3048" stroke-opacity=".4" stroke-width="1.5"/>';

    /* 底部终端数据流标题 */
    h += word(-704, 858, '峰值转速', 22, DIM) + word(-424, 858, '零百加速', 22, DIM) + word(-144, 858, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气负荷', 22, DIM)
      + word(156, 858, '横向过载', 22, DIM) + word(436, 858, '行驶里程', 22, DIM);
    s.add(h);

    /* 动态方块 RPM 轨 */
    var rSvg = D.svg(-720, 100, 1440, 130, 1);
    var rGrn = rSvg.el('path', {fill: GRN});
    var rRed = rSvg.el('path', {fill: RED});
    var setRev = memo(function (n) {
      rGrn.a('d', cells.slice(0, Math.min(n, cr)).join(''));
      rRed.a('d', n > cr ? cells.slice(cr, n).join('') : '');
    });

    /* 主终端数字车速 + 挡位 + 转速 */
    var mSvg = D.svg(-720, 350, 840, 390, 1);
    var gearBox = mSvg.el('rect', {x: -696, y: 422, width: 152, height: 186, fill: '#052210', stroke: GRN, 'stroke-width': 3});
    var gearTxt = mSvg.el('text', {x: -620, y: 566, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 134, fill: MINT});
    var spdTxt = mSvg.el('text', {x: -180, y: 618, 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 258, fill: GRN});
    var rpmTxt = mSvg.el('text', {x: -696, y: 684, 'font-family': 'Mono', 'font-size': 42, fill: MINT});
    var statTxt = mSvg.el('text', {x: -696, y: 726, 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: GRN}).say('终端在线');

    /* 右终端：引擎示波器 + 踏板条 */
    var oscSvg = D.svg(166, 350, 558, 280, 1);
    var osc1 = oscSvg.el('path', {fill: 'none', stroke: GRN, 'stroke-width': 3.5, 'stroke-linejoin': 'round'});
    var osc2 = oscSvg.el('path', {fill: 'none', stroke: MINT, 'stroke-width': 1.8, 'stroke-opacity': 0.55});
    var gasBar = D.div(250, 654, 452, 14, 'background:#00ff66;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(250, 704, 452, 14, 'background:#ff3048;transform-origin:0 50%;will-change:transform');

    /* 底部五组终端读数 */
    var bSvg = D.svg(-720, 860, 1440, 96, 1);
    var peakVal = bSvg.el('text', {x: -704, y: 926, 'font-family': 'Mono', 'font-size': 44, fill: MINT});
    var bestVal = bSvg.el('text', {x: -424, y: 926, 'font-family': 'Mono', 'font-size': 44, fill: GRN});
    var airVal = bSvg.el('text', {x: -144, y: 926, 'font-family': 'Mono', 'font-size': 44, fill: AMB});
    var gVal = bSvg.el('text', {x: 156, y: 926, 'font-family': 'Mono', 'font-size': 44, fill: GRN});
    var distVal = bSvg.el('text', {x: 436, y: 926, 'font-family': 'Mono', 'font-size': 42, fill: MINT});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var fall = 0, oTick = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), dt = dLim(v.dt, 0, 0.05);
      setRev(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      /* 代码雨随车速与转速平稳飘落（纯 GPU translateY） */
      fall = (fall + (52 + 220 * rk) * dt) % 500;
      rain.go(0, 0, fall);

      var hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      gearBox.a('stroke', hot ? RED : GRN);
      gearTxt.a('fill', hot ? RED : MINT);
      statTxt.say(v.lim > 0.2 ? '警告：超转溢出' : v.launch ? '进程：弹射加速' : hot ? '提示：建议升挡' : v.on ? '状态：信号同步' : '状态：待机休眠')
        .a('fill', hot ? RED : GRN);

      /* 示波器 25Hz 更新 */
      oTick += dt;
      if (oTick > 0.04 || !osc1.was.d) {
        oTick = 0;
        var d1 = '', d2 = '', amp = 18 + 86 * dLim(rk * 0.75 + v.load / 260, 0, 1), freq = 2.5 + rk * 7.5;
        for (var j = 0; j <= 44; j++) {
          var xx = 182 + j * 11.9, env = Math.sin(j / 44 * Math.PI);
          var y1 = 488 - (Math.sin(j * 0.28 * freq + v.t * 14) * 0.7 + Math.sin(j * 0.62 * freq - v.t * 9) * 0.3) * amp * env;
          var y2 = 488 - Math.cos(j * 0.2 * freq - v.t * 11) * amp * 0.55 * env;
          d1 += (j ? 'L' : 'M') + dNum(xx) + ' ' + dNum(y1);
          d2 += (j ? 'L' : 'M') + dNum(xx) + ' ' + dNum(y2);
        }
        osc1.a('d', d1); osc2.a('d', d2);
      }

      gasBar.go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      airVal.say(Math.round(blow ? v.boost : v.load) + '%');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
