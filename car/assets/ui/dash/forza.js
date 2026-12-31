/* 地平线：现代 AAA 竞速极简悬浮光弧 + 实时功率/扭矩双曲线 + 钻石 G 值仪 */
LOOK.forza = {
  pics: ['forza-bg', 'forza-halo'], fonts: ['Saira', 'Oxanium'], tone: '#05070d',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i;
    var A0 = -125, A1 = 125, CX = 0, CY = 515, RAD = 344;
    var CYAN = '#38b6ff', PINK = '#ff2e74', PURP = '#a266ff', WHT = '#f4f7fc', DIM = '#8896b0', GRN = '#34e898';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Oxanium') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('forza-bg', 0, 500);
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#05070d'); });

    /* 悬浮光弧柔和外晕（GPU opacity 控制） */
    var halo = D.part('forza-halo', CX, CY, 420, 420, 1).fade(0.25);

    /* 静态刻度、玻璃卡标题与基准网线 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    /* 中央大光弧暗轨与红线区 */
    var aRed = A0 + (A1 - A0) * dLim(R.red / R.most, 0, 1);
    h += '<path d="' + dArc(CX, CY, RAD, A0, A1) + '" fill="none" stroke="#1e273a" stroke-width="26" stroke-linecap="round"/>';
    h += '<path d="' + dArc(CX, CY, RAD, aRed, A1) + '" fill="none" stroke="' + PINK + '" stroke-opacity=".42" stroke-width="26" stroke-linecap="butt"/>';
    h += '<path d="' + dTicks(CX, CY, RAD - 24, RAD - 14, A0, A1, R.n * 2, 2) + '" stroke="#52607a" stroke-width="2"/>';
    h += '<path d="' + dTicks(CX, CY, RAD - 32, RAD - 14, A0, A1, R.n) + '" stroke="#d4e2f8" stroke-width="3.5"/>';
    for (i = 0; i <= R.n; i++) {
      var a = A0 + (A1 - A0) * i / R.n, p = dAt(CX, CY, RAD - 58, a), hot = i * R.each >= R.red;
      h += txt(p[0], p[1] + 10, R.say(i), 30, hot ? PINK : '#c9d6ec', 'middle', 'Saira');
    }
    h += txt(CX, CY + 60, 'KM/H', 30, CYAN) + txt(CX, CY - 142, R.unit + ' RPM', 22, DIM);

    /* 左上卡：车名 + 实时功率/扭矩双曲线 */
    h += word(-704, 140, E.name, 32, WHT) + word(-704, 174, E.brief, 22, CYAN);
    h += '<path d="M-704 202H-420" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/>';
    h += '<path d="M-704 244h18" stroke="' + CYAN + '" stroke-width="5"/>' + word(-678, 252, '功率', 22, WHT)
      + '<path d="M-574 244h18" stroke="' + PINK + '" stroke-width="5"/>' + word(-548, 252, '扭矩', 22, WHT);
    for (i = 0; i < 4; i++) h += '<path d="M-704 ' + (292 + i * 52) + 'H-420" stroke="#fff" stroke-opacity=".07" stroke-width="1.5"/>';

    /* 左下卡：性能成绩单 */
    h += word(-704, 578, '峰值转速', 22, DIM) + word(-704, 672, '零百加速', 22, DIM) + word(-704, 766, '极速纪录', 22, DIM) + word(-704, 860, '累计里程', 22, DIM);

    /* 右上卡：钻石 G 值传感器 */
    h += word(420, 140, '离心载荷', 26, WHT) + txt(704, 140, 'G-FORCE', 22, PINK, 'end');
    h += '<path d="M562 214L674 326L562 438L450 326z" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>';
    h += '<path d="M562 262L626 326L562 390L498 326z" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>';
    h += '<path d="M440 326H684M562 204V448" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/>';

    /* 右下卡：油门 / 刹车 / 增压 */
    h += word(420, 586, '油门开度', 24, WHT) + word(420, 700, '制动力度', 24, WHT) + word(420, 814, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气负荷', 24, WHT);
    [608, 722, 836].forEach(function (yy) { h += '<rect x="420" y="' + yy + '" width="284" height="22" rx="11" fill="#182034"/>'; });
    s.add(h);

    /* 动态光弧 + 中心读数 */
    var cSvg = D.svg(-400, 110, 800, 810, 1);
    cSvg.add('<defs><linearGradient id="fzg" x1="-320" y1="680" x2="320" y2="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#38b6ff"/><stop offset=".6" stop-color="#a266ff"/><stop offset="1" stop-color="#ff2e74"/></linearGradient></defs>');
    var revArc = cSvg.el('path', {fill: 'none', stroke: 'url(#fzg)', 'stroke-width': 26, 'stroke-linecap': 'round'});
    var peakDot = cSvg.el('circle', {r: 8, fill: '#fff', stroke: PINK, 'stroke-width': 4});
    var spdTxt = cSvg.el('text', {x: CX, y: CY + 14, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 218, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = cSvg.el('text', {x: CX, y: CY - 178, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 40, fill: CYAN});
    var gearBg = cSvg.el('rect', {x: CX - 64, y: CY + 114, width: 128, height: 96, rx: 20, fill: '#151d30', stroke: CYAN, 'stroke-width': 3.5});
    var gearTxt = cSvg.el('text', {x: CX, y: CY + 186, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 78, fill: WHT});
    var tagTxt = cSvg.el('text', {x: CX, y: CY + 252, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: GRN}).say('街道巡航');

    /* 左上动力特性曲线（完整功扭曲线 + 实时转速发光游标点） */
    var pSvg = D.svg(-712, 270, 300, 210, 1);
    var dPow = '', dTrq = '';
    for (i = 0; i <= 28; i++) {
      var tt = i / 28, xx = -704 + tt * 284;
      var trqV = 0.28 + 0.64 * Math.sin(Math.pow(tt, 0.72) * Math.PI * 0.92);
      var powV = dLim(trqV * (0.14 + 0.96 * tt), 0.04, 0.98);
      dTrq += (i ? 'L' : 'M') + dNum(xx) + ' ' + dNum(458 - trqV * 168);
      dPow += (i ? 'L' : 'M') + dNum(xx) + ' ' + dNum(458 - powV * 168);
    }
    pSvg.add('<path d="' + dTrq + 'L-420 458L-704 458z" fill="' + PINK + '" fill-opacity=".10"/><path d="' + dPow + 'L-420 458L-704 458z" fill="' + CYAN + '" fill-opacity=".12"/>'
      + '<path d="' + dTrq + '" fill="none" stroke="' + PINK + '" stroke-width="3.2" stroke-opacity=".85"/>'
      + '<path d="' + dPow + '" fill="none" stroke="' + CYAN + '" stroke-width="3.8"/>');
    var curLine = pSvg.el('path', {stroke: '#ffffff', 'stroke-width': 2, 'stroke-opacity': 0.65, 'stroke-dasharray': '5 4'});
    var curPow = pSvg.el('circle', {r: 7, fill: '#fff', stroke: CYAN, 'stroke-width': 3.5});
    var curTrq = pSvg.el('circle', {r: 6, fill: '#fff', stroke: PINK, 'stroke-width': 3});

    /* 左下成绩读数 */
    var lSvg = D.svg(-714, 540, 310, 360, 1);
    var peakTxt = lSvg.el('text', {x: -420, y: 582, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: WHT});
    var bestTxt = lSvg.el('text', {x: -420, y: 676, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: PINK});
    var topTxt = lSvg.el('text', {x: -420, y: 770, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 42, fill: WHT});
    var distTxt = lSvg.el('text', {x: -420, y: 864, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 40, fill: CYAN});

    /* 右上 G 值发光圆点 + 读数 */
    var gSvg = D.svg(420, 190, 284, 300, 1);
    var gHalo = gSvg.el('circle', {cx: 562, cy: 326, r: 22, fill: PINK, 'fill-opacity': 0.25});
    var gDot = gSvg.el('circle', {cx: 562, cy: 326, r: 10, fill: '#fff', stroke: PINK, 'stroke-width': 4});
    var gTxt = gSvg.el('text', {x: 562, y: 478, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 34, fill: WHT});

    /* 右下三条渐变柱（GPU scaleX） */
    var bars = [
      D.div(420, 608, 284, 22, 'background:linear-gradient(90deg,#1cc878,#38f2a2);border-radius:11px;transform-origin:0 50%;will-change:transform'),
      D.div(420, 722, 284, 22, 'background:linear-gradient(90deg,#e02048,#ff4a72);border-radius:11px;transform-origin:0 50%;will-change:transform'),
      D.div(420, 836, 284, 22, 'background:linear-gradient(90deg,#38b6ff,#a266ff);border-radius:11px;transform-origin:0 50%;will-change:transform')
    ];
    var rSvg = D.svg(420, 540, 290, 340, 1);
    var rPcts = [586, 700, 814].map(function (y) { return rSvg.el('text', {x: 704, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 30, fill: WHT}); });

    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red;
      var aNow = A0 + (A1 - A0) * rk;
      revArc.a('d', rk > 0.008 ? dArc(CX, CY, RAD, A0, aNow) : '');
      var pp = dAt(CX, CY, RAD, A0 + (A1 - A0) * dLim(v.peak / R.most, 0, 1));
      peakDot.a('cx', dNum(pp[0])).a('cy', dNum(pp[1])).a('opacity', v.peak > 0 ? 1 : 0);
      halo.fade(0.16 + 0.68 * rk * (0.4 + 0.6 * v.load / 100));

      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      var hot = u > 0.92 || v.lim > 0.2;
      gearBg.a('stroke', hot ? PINK : CYAN).a('fill', hot ? '#361226' : '#151d30');
      tagTxt.say(v.lim > 0.2 ? '限转断油' : v.launch ? '弹射起步' : v.flash > 0.08 ? '回火放炮' : hot ? '换挡时机' : v.on ? '全速巡航' : '引擎熄火')
        .a('fill', hot ? PINK : v.launch ? GRN : v.flash > 0.08 ? '#ffb838' : CYAN);

      /* 动力特性曲线实时游标 */
      var ct = dLim(rk, 0, 1), cx0 = -704 + ct * 284;
      var trqNow = (0.28 + 0.64 * Math.sin(Math.pow(ct, 0.72) * Math.PI * 0.92)) * (0.35 + 0.65 * dLim(v.load / 100, 0, 1));
      var powNow = dLim(trqNow * (0.14 + 0.96 * ct), 0.04, 0.98);
      curLine.a('d', 'M' + dNum(cx0) + ' 284V458');
      curPow.a('cx', dNum(cx0)).a('cy', dNum(458 - powNow * 168));
      curTrq.a('cx', dNum(cx0)).a('cy', dNum(458 - trqNow * 168));

      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topTxt.say(Math.round(v.top) + ' km/h');
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + ' km');

      var gx = 562 + dLim(v.lat, -1.4, 1.4) * 76, gy = 326 + dLim(v.g, -1.4, 1.4) * 76;
      gDot.a('cx', dNum(gx)).a('cy', dNum(gy));
      gHalo.a('cx', dNum(gx)).a('cy', dNum(gy));
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      bars[0].go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.01, air), 1);
      rPcts[0].say(Math.round(v.gas * 100) + '%');
      rPcts[1].say(Math.round(v.brake * 100) + '%');
      rPcts[2].say(Math.round(air * 100) + '%');
    };
  }
};
