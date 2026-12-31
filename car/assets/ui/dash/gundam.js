/* 轨道机舱：全景宇宙双侧全息弧形括号（左转速 / 右车速）+ 中央动态人工地平线陀螺 */
LOOK.gundam = {
  pics: ['gundam-bg', 'gundam-ring'], fonts: ['Chakra', 'Oxanium'], tone: '#030812',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, blow = E.turbo || E.blower, i;
    var CYAN = '#34dcff', MINT = '#48f5a8', WARN = '#ff5428', AMB = '#ffb838', DIM = '#72a4c2', WHT = '#eefaff';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('gundam-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#030812'); });

    /* 中央 GPU 旋转全息外瞄准环 */
    var ringPart = D.part('gundam-ring', 0, 500, 320, 320, 1);

    /* 静态标尺与弧形导轨刻度（0°在正上方，顺时针：左弧 230°→310° 从下往上，右弧 130°→50° 从下往上） */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 顶部机舱型号条 */
    h += word(-560, 74, E.name, 30, WHT) + word(560, 74, E.brief, 24, CYAN, 'end');
    h += '<path d="M-560 92H560" stroke="' + CYAN + '" stroke-opacity=".28" stroke-width="1.5"/>';
    /* 左弧（转速）刻度：242°(底) → 298°(顶)，与上下卡区完全留白 */
    h += '<path d="' + dTicks(0, 500, 636, 650, 242, 298, R.n) + '" stroke="' + CYAN + '" stroke-width="3"/>';
    for (i = 0; i <= R.n; i++) {
      var al = 242 + 56 * i / R.n, pl = dAt(0, 500, 678, al), hot = i * R.each >= R.red;
      h += txt(pl[0], pl[1] + 9, R.say(i), 28, hot ? WARN : '#a8d8ee');
    }
    h += word(-500, 134, '主堆转速', 24, CYAN, 'middle') + txt(-500, 160, R.unit, 20, DIM);

    /* 右弧（车速）刻度：118°(底) → 62°(顶) */
    h += '<path d="' + dTicks(0, 500, 636, 650, 118, 62, K.n) + '" stroke="' + CYAN + '" stroke-width="3"/>';
    for (i = 0; i <= K.n; i++) {
      if (K.n > 8 && i % 2) continue;
      var ar = 118 - 56 * i / K.n, pr = dAt(0, 500, 684, ar);
      h += txt(pr[0], pr[1] + 9, K.say(i), 26, '#a8d8ee');
    }
    h += word(500, 134, '巡航速度', 24, CYAN, 'middle') + txt(500, 160, 'KM/H', 20, DIM);

    /* 内侧小括号标签（左油门 / 右增压） */
    h += word(-424, 260, '推力', 22, MINT, 'middle') + word(424, 260, blow ? (E.turbo ? '涡轮' : '增压') : '出力', 22, AMB, 'middle');

    /* 底部四卡静态标题 */
    h += word(-510, 852, '峰值转速', 22, DIM, 'middle') + word(-170, 852, '零百加速', 22, DIM, 'middle')
      + word(170, 852, '行驶里程', 22, DIM, 'middle') + word(510, 852, '过载载荷', 22, DIM, 'middle');
    /* 中央固定机首准星（不动） */
    h += '<path d="M-92 500h56l14 14l22-14l22 14l14-14h56" fill="none" stroke="' + AMB + '" stroke-width="3" stroke-opacity=".8"/>';
    s.add(h);

    /* 中央动态人工地平线（随侧倾旋转、随加减速上下俯仰，裁切在圆内） */
    var hor = D.svg(-270, 230, 540, 540, 1);
    hor.add('<defs><clipPath id="gdclip"><circle cx="0" cy="500" r="245"/></clipPath></defs>');
    var pitchG = hor.add('<g clip-path="url(#gdclip)"><g id="gdp"></g></g>');
    var pitchInner = new Node1(pitchG.el.querySelector('#gdp'));
    var ph = '<path d="M-240 500H-95M95 500H240" stroke="' + CYAN + '" stroke-width="2.5" stroke-opacity=".6"/>';
    for (i = -3; i <= 3; i++) if (i) {
      var py = 500 + i * 52;
      ph += '<path d="M-76 ' + py + 'h32M44 ' + py + 'h32" stroke="' + CYAN + '" stroke-width="2" stroke-opacity=".42"' + (i > 0 ? ' stroke-dasharray="6 5"' : '') + '/>';
    }
    pitchInner.el.innerHTML = ph;

    /* 动态双侧弧形光带（左外转速、右外车速、左内推力、右内增压） */
    var arcSvg = D.svg(-700, 120, 1400, 760, 1);
    var revArc = arcSvg.el('path', {fill: 'none', stroke: CYAN, 'stroke-width': 22, 'stroke-linecap': 'butt'});
    var redArc = arcSvg.el('path', {fill: 'none', stroke: WARN, 'stroke-width': 22, 'stroke-linecap': 'butt'});
    var spdArc = arcSvg.el('path', {fill: 'none', stroke: MINT, 'stroke-width': 22, 'stroke-linecap': 'butt'});
    var gasArc = arcSvg.el('path', {fill: 'none', stroke: MINT, 'stroke-width': 12});
    var airArc = arcSvg.el('path', {fill: 'none', stroke: AMB, 'stroke-width': 12});

    /* 中央核心读数（车速 / 转速 / 挡位） */
    var core = D.svg(-260, 290, 520, 440, 1);
    var spdTxt = core.el('text', {x: 0, y: 486, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 192, fill: WHT, style: 'font-feature-settings:"tnum"'});
    core.el('text', {x: 0, y: 536, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 28, fill: CYAN}).say('KM/H');
    var rpmTxt = core.el('text', {x: 0, y: 342, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: '#9feaff'});
    var gearPill = core.el('rect', {x: -58, y: 562, width: 116, height: 84, rx: 12, fill: 'rgba(12,38,68,0.86)', stroke: CYAN, 'stroke-width': 3});
    var gearTxt = core.el('text', {x: 0, y: 626, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 62, fill: WHT});
    var modeTxt = core.el('text', {x: 0, y: 682, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 22, fill: MINT}).say('巡航态');

    /* 底部四格数字 */
    var bot = D.svg(-700, 840, 1400, 74, 1);
    var peakVal = bot.el('text', {x: -510, y: 894, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: WHT});
    var bestVal = bot.el('text', {x: -170, y: 894, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: MINT});
    var distVal = bot.el('text', {x: 170, y: 894, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: CYAN});
    var gVal = bot.el('text', {x: 510, y: 894, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 38, fill: AMB});

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });
    var spin = 0;

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), sk = dLim(v.kmh / K.most, 0, 1), redK = dLim(R.red / R.most, 0, 1);
      /* 左弧：242 → 298 */
      var aR = 242 + 56 * rk, aRed = 242 + 56 * redK;
      revArc.a('d', rk > 0.005 ? dArc(0, 500, 620, 242, Math.min(aR, aRed)) : '');
      redArc.a('d', rk > redK + 0.005 ? dArc(0, 500, 620, aRed, aR) : '');
      /* 右弧：118 → 62 */
      spdArc.a('d', sk > 0.005 ? dArc(0, 500, 620, 118, 118 - 56 * sk) : '');
      /* 内弧：油门 / 增压 */
      var gk = dLim(v.gas, 0, 1), ak = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      gasArc.a('d', gk > 0.01 ? dArc(0, 500, 495, 245, 245 + 50 * gk) : '');
      airArc.a('d', ak > 0.01 ? dArc(0, 500, 495, 115, 115 - 50 * ak) : '');

      /* 陀螺姿态 + 外环缓转 */
      var roll = dLim(-v.lat * 16, -24, 24), pitch = dLim(v.g * 34, -46, 46);
      pitchInner.a('transform', 'translate(0 ' + dNum(pitch) + ') rotate(' + dNum(roll) + ' 0 500)');
      spin = (spin + (8 + 52 * rk) * dLim(v.dt, 0, 0.05)) % 360;
      ringPart.go(spin);

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = v.rpm >= R.red * 0.94 || v.lim > 0.2;
      gearPill.a('stroke', hot ? WARN : CYAN);
      modeTxt.say(v.lim > 0.2 ? '出力极限' : v.launch ? '弹射推进' : hot ? '过载加速' : v.on ? '同步巡航' : '系统休眠').a('fill', hot ? WARN : v.launch ? AMB : MINT);

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      distVal.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');
    };
  }
};
