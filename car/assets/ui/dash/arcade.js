/* 落日街机：OutRun 黄金紫霞落日透视公路 + 街机顶部计分板 + 火焰 RPM 控制台 */
LOOK.arcade = {
  pics: ['arcade-bg', 'arcade-bar'], fonts: ['Saira', 'Oxanium'], tone: '#0d041a',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, HY = 472;
    var GLD = '#ffd84d', CYAN = '#2ef2ff', PINK = '#ff4d88', WHT = '#fff9eb', DIM = '#c69ad8';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('arcade-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#090312'); });

    /* 透视黄金日落公路（轻量级 SVG，25Hz 稳帧流畅，零闪烁！） */
    var rd = D.svg(-750, HY, 1500, 232, 1);
    rd.box.css('overflow', 'hidden');
    var roadFace = rd.el('path', {fill: '#1e0c30'});
    var roadEdge = rd.el('path', {fill: 'none', stroke: PINK, 'stroke-width': 6, 'stroke-linejoin': 'round'});
    var roadDash = rd.el('path', {fill: GLD});

    /* 顶部街机计分板 + 底部控制台静态字与背槽 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += word(-716, 48, '行驶里程', 24, CYAN) + word(-340, 48, '零百加速', 24, PINK) + word(0, 48, E.name, 30, GLD, 'middle') + word(340, 48, '峰值转速', 24, CYAN) + word(716, 48, '用时', 24, PINK, 'end');
    h += word(0, 88, E.brief, 22, '#f4d6ff', 'middle');
    /* 底部 RPM 背槽 40 格 */
    var N = 40, gap = 5, cw = (1000 - gap * (N - 1)) / N;
    for (i = 0; i < N; i++) {
      var bx = -690 + i * (cw + gap);
      h += '<path d="M' + dNum(bx + 8) + ' 742h' + dNum(cw) + 'l-8 56h' + dNum(-cw) + 'z" fill="#23103a"/>';
    }
    for (i = 0; i <= R.n; i++) {
      var tx = -686 + 1000 * i / R.n;
      h += txt(dLim(tx, -692, 314), 832, R.say(i), 24, i * R.each >= R.red ? PINK : '#e8d0ff');
    }
    h += word(-690, 884, '油门', 24, CYAN) + word(-420, 884, '刹车', 24, PINK) + word(-150, 884, blow ? (E.turbo ? '氮气涡轮' : '机械增压') : '进气能量', 24, GLD);
    h += '<rect x="-690" y="902" width="230" height="22" rx="4" fill="#23103a"/><rect x="-420" y="902" width="230" height="22" rx="4" fill="#23103a"/><rect x="-150" y="902" width="230" height="22" rx="4" fill="#23103a"/>';
    h += txt(452, 944, 'KM/H', 28, CYAN) + word(664, 766, '挡位', 24, GLD, 'middle');
    s.add(h);

    /* 底部火焰 RPM 裁切窗口（纯 GPU transform） */
    var bWrap = D.div(-700, 734, 1020, 72, 'overflow:hidden'), bWinEl = document.createElement('div'), bImgEl = D_IMG['arcade-bar'].cloneNode();
    bWinEl.style.cssText = 'position:absolute;left:0;top:0;width:1020px;height:72px;overflow:hidden;will-change:transform';
    bImgEl.style.cssText = 'position:absolute;left:0;top:0;width:1020px;height:72px;max-width:none;will-change:transform';
    bWinEl.appendChild(bImgEl); bWrap.el.appendChild(bWinEl);
    var bWin = new Node1(bWinEl), bPic = new Node1(bImgEl);

    /* 动态数字（顶栏 + 底栏车速/挡位） */
    var topSvg = D.svg(-740, 48, 1480, 68, 1);
    var distTxt = topSvg.el('text', {x: -716, y: 98, 'font-family': 'Saira', 'font-size': 46, fill: WHT});
    var bestTxt = topSvg.el('text', {x: -340, y: 98, 'font-family': 'Saira', 'font-size': 46, fill: GLD});
    var peakTxt = topSvg.el('text', {x: 340, y: 98, 'font-family': 'Saira', 'font-size': 46, fill: WHT});
    var runTxt = topSvg.el('text', {x: 716, y: 98, 'text-anchor': 'end', 'font-family': 'Saira', 'font-size': 46, fill: CYAN});

    var dockSvg = D.svg(-720, 710, 1450, 260, 1);
    var rpmTxt = dockSvg.el('text', {x: 186, y: 924, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 40, fill: GLD});
    var spdTxt = dockSvg.el('text', {x: 452, y: 894, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 156, fill: WHT, stroke: '#ff3b78', 'stroke-width': 8, 'paint-order': 'stroke', style: 'font-feature-settings:"tnum"'});
    var gearBox = dockSvg.el('rect', {x: 616, y: 786, width: 96, height: 122, rx: 14, fill: '#220b3b', stroke: GLD, 'stroke-width': 4});
    var gearTxt = dockSvg.el('text', {x: 664, y: 882, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 90, fill: GLD});

    var gasBar = D.div(-690, 902, 230, 22, 'background:linear-gradient(90deg,#18c8e8,#2ef2ff);border-radius:4px;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(-420, 902, 230, 22, 'background:linear-gradient(90deg,#d81c58,#ff4d88);border-radius:4px;transform-origin:0 50%;will-change:transform');
    var airBar = D.div(-150, 902, 230, 22, 'background:linear-gradient(90deg,#ff8a18,#ffd84d);border-radius:4px;transform-origin:0 50%;will-change:transform');

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var rTick = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1);
      var px = Math.round(10 + rk * 1000);
      bWin.go(0, px - 1020, 0);
      bPic.go(0, 1020 - px, 0);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      gearBox.a('stroke', v.rpm >= R.red * 0.92 ? PINK : GLD);

      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' KM');
      bestTxt.say(v.best ? v.best.toFixed(1) + 'S' : '--');
      peakTxt.say(Math.round(v.peak));
      runTxt.say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2));

      gasBar.go(0, 0, 0, Math.max(0.005, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.005, dLim(v.brake, 0, 1)), 1);
      airBar.go(0, 0, 0, Math.max(0.005, dLim((blow ? v.boost : v.load) / 100, 0, 1)), 1);

      /* 透视公路 30Hz 平滑更新 */
      rTick += v.dt;
      if (rTick > 0.032 || !roadFace.was.d) {
        rTick = 0;
        var r = dRoad({x: 0, y: HY, f: 520, eye: 2.3, near: 4.5, far: 180}, v);
        roadFace.a('d', r.face(-4.4, 4.4));
        roadEdge.a('d', r.edge(-4.4) + r.edge(4.4));
        roadDash.a('d', r.dash(0, 0.24, 3.8, 12));
      }
    };
  }
};
