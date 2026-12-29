/* 战术 */
LOOK.tactic = {
  pics: ['tactic-bg', 'tactic-far', 'tactic-lit', 'tactic-beam', 'tactic-tyres', 'tactic-car', 'tactic-stop', 'tactic-hex'], fonts: ['Chakra'], tone: '#04080a',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, T = Math.tan(Math.PI / 6), MID = 502, Y0 = 866, Y1 = 138, H = 430, F = 900, EYE = 3.2, CK = 'Chakra', i;
    var CY = '#57e6f5', AM = '#ffc23c', RE = '#ff4b3e', ICE = '#e8fcff', SOFT = '#9cc3cd', MINT = '#74f0c4', blow = E.turbo || E.blower;
    function word(x, y, t, z, f, at, font) { return '<text x="' + x + '" y="' + y + '" text-anchor="' + (at || 'middle') + '" font-family="' + (font || 'H') + '" font-weight="700" font-size="' + z + '" fill="' + f + '">' + t + '</text>'; }
    function into(g, tag, at) { var n = new Node1(document.createElementNS(D_NS, tag)); for (var k in at) n.a(k, at[k]); g.el.appendChild(n.el); return n; }
    /** 斜边：离灯条正中往里 off 处，高 y 的地方 x 是多少（右边的；左边取负） */
    function edge(off, y) { return 690 - off - Math.abs(y - MID) * T; }
    /** 灯条的一截：s 左 -1 右 1，横着从 o1 到 o2，竖着从 a 到 b */
    function leg(s, o1, o2, a, b) {
      var y = a < MID && b > MID ? [a, MID, b] : [a, b], d = y.map(function (v) { return dPt([s * edge(o1, v), v]); });
      return 'M' + d.concat(y.reverse().map(function (v) { return dPt([s * edge(o2, v), v]); })).join('L') + 'z';
    }
    function bars(s, o1, o2, a, b, n, skip) { return dRun(n + 1, function (i) { var y = b + (a - b) * i / n; return skip && i % skip === 0 ? '' : 'M' + dPt([s * edge(o1, y), y]) + 'H' + dNum(s * edge(o2, y)); }); }
    /** 从下往上露出来的一块画：外框往下挪，里面往回挪，画本身不动 */
    function rise(x, y, w, h, html) {
      var box = D.div(x, y, w, h, 'overflow:hidden;will-change:transform'), art = D.svg(x, y, w, h);
      art.add(html);
      art.box.css('left', '0').css('top', '0').css('position', 'absolute').css('willChange', 'transform');
      box.el.appendChild(art.box.el);
      return function (at, none) { var d = none ? h : Math.round(at - y); box.go(0, 0, d); art.box.go(0, 0, -d); };
    }

    /* ---- 底：山跟着弯道左右移，光跟着油门亮 ---- */
    D.pic('tactic-bg', 0, 500);
    var far = D.part('tactic-far', 0, 436, 540, 120), lit = D.part('tactic-lit', 0, 500, 175, 62.5, 8), GX = 781, FLAT = 0.29;
    var base = D.svg(-1400, 0, 2800, 1000);
    base.add([[190, 0.4], [290, 0.34], [385, 0.6]].map(function (r) { return '<ellipse cx="0" cy="' + GX + '" rx="' + r[0] + '" ry="' + r[0] * FLAT + '" fill="' + CY + '" fill-opacity=".035" stroke="' + CY + '" stroke-opacity="' + r[1] + '" stroke-width="' + (r[0] > 300 ? 2.4 : 1.6) + '"/>'; }).join('')
      + '<path d="' + dRun(72, function (i) { var a = i * 5 * Math.PI / 180, r = i % 6 ? 374 : 358; return 'M' + dPt([385 * Math.cos(a), GX + 385 * FLAT * Math.sin(a)]) + 'L' + dPt([r * Math.cos(a), GX + r * FLAT * Math.sin(a)]); }) + 'M-385 ' + GX + 'H385M0 ' + (GX - 112) + 'V' + (GX + 112) + '" stroke="' + CY + '" stroke-opacity=".45" stroke-width="1.6"/>');
    var dish = D.div(-400, GX - 400, 800, 800, 'transform:scale(1,' + FLAT + ')'), beam = D.part('tactic-beam', 400, 400, 160, 160, 2.5).css('position', 'absolute').css('maxWidth', 'none');
    dish.el.appendChild(beam.el);

    /* ---- 地面。坐标放大十倍取整 ---- */
    var land = D.svg(-600, H - 90, 1200, 560, 1), G = land.add('');
    G.a('transform', 'scale(.1)');
    function fade(id, c, x, y, rx, ry, a) { return '<radialGradient id="tc' + id + '" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(' + x + ',' + y + ') scale(' + rx + ',' + ry + ')"><stop offset="0" stop-color="' + c + '" stop-opacity="' + a + '"/><stop offset=".55" stop-color="' + c + '" stop-opacity="' + a * 0.75 + '"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>'; }
    land.add(fade('m', CY, 0, 6600, 5300, 2700, 0.62) + fade('t', '#a8f6ff', 0, 6500, 4600, 2600, 0.95) + fade('p', AM, 0, 6400, 4700, 2900, 1) + fade('w', CY, 0, 7000, 4600, 3100, 0.16));
    var rut = into(G, 'path', {fill: 'url(#tcw)'}), net = [0, 1].map(function () { return into(G, 'path', {fill: 'none', stroke: 'url(#tcm)', 'stroke-width': 13, 'stroke-linejoin': 'round'}); });
    var side = into(G, 'path', {fill: 'url(#tct)', stroke: 'url(#tct)', 'stroke-width': 34, 'stroke-opacity': 0.18}), post = into(G, 'path', {fill: 'url(#tct)'}), cap = into(G, 'path', {fill: 'url(#tcp)', stroke: 'url(#tcp)', 'stroke-width': 40, 'stroke-opacity': 0.25});
    var NEAR = 6.1, KZ = [NEAR, 9, 13, 19, 28, 42, 64, 100, 190], M = KZ.length, KK = [], KY = [], mid = [], HX = [2.4, 4.4, 7.5, 12, 19], HT = [0, 0.35, 1.0, 2.2, 3.4], opt = {x: 0, y: H, f: F, eye: EYE, near: NEAR, far: 200};
    for (i = 0; i < M; i++) { KK[i] = F / KZ[i] * 10; KY[i] = ' ' + Math.round((H + EYE * F / KZ[i]) * 10) + ' '; }

    /* ---- 车：轮胎不动，车身在上面蹲、侧倾 ---- */
    var pulse = D.svg(-400, GX - 120, 800, 240, 1);
    pulse.add('<ellipse cx="0" cy="' + GX + '" rx="190" ry="55" fill="none" stroke="' + AM + '" stroke-width="16" stroke-opacity=".25"/><ellipse cx="0" cy="' + GX + '" rx="190" ry="55" fill="none" stroke="#ffe3a0" stroke-width="4"/>');
    D.div(-190, 770, 380, 110, 'background:radial-gradient(closest-side,rgba(2,8,11,.92),rgba(2,8,11,.6) 60%,rgba(2,8,11,0))');
    D.part('tactic-tyres', 0, 690, 200, 0);
    var low = D.svg(-170, 760, 340, 110, 1), lug = low.el('path', {fill: 'none', stroke: '#9ff6ff', 'stroke-width': 2.2, 'stroke-linejoin': 'round'});
    var car = D.part('tactic-car', 0, 745, 200, 245), stop = D.part('tactic-stop', 0, 745, 50, 61.25, 4), rig = D.svg(-200, 420, 400, 460, 1);
    var cabin = D.div(0, 745, 0, 0, 'will-change:transform');                              // 车身、尾灯、天线一起动
    [car, stop, rig.box].forEach(function (p) { p.css('position', 'absolute').css('maxWidth', 'none').css('top', parseFloat(p.el.style.top) - 745 + 'px').css('willChange', 'auto'); cabin.el.appendChild(p.el); });
    rig.add('<radialGradient id="tcf"><stop offset="0" stop-color="#fff4d0"/><stop offset=".25" stop-color="#ffc860" stop-opacity=".85"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>');
    var mast = rig.el('path', {fill: 'none', stroke: '#9ff6ff', 'stroke-width': 2.4, 'stroke-linecap': 'round'}), puff = rig.el('path', {fill: '#bff3fb', 'fill-opacity': 0.1}), pop = rig.el('circle', {cx: 102, cy: 806, r: 74, fill: 'url(#tcf)'});

    /* ---- 转速：没亮的底、会升的灯、隔条，都是画好不动的 ---- */
    var per = Math.max(5, Math.round(58 / R.n)), N = R.n * per, red = dLim(R.red / R.most, 0, 1), warm = red * 0.8;
    function up(t) { return Y0 - (Y0 - Y1) * t; }
    function tone(s, a, b, c, dim) { return '<path d="' + leg(s, -29, 29, a, b) + '" fill="' + c + '"' + (dim ? '' : ' stroke="' + c + '" stroke-width="22" stroke-opacity=".16"') + '/>'; }
    /** 灯条上的玻璃：外侧一道亮，里侧压暗 */
    function gloss(s, a, b) { return '<path d="' + leg(s, -21, -13, a, b) + '" fill="#fff" fill-opacity=".5"/><path d="' + leg(s, 12, 29, a, b) + '" fill="#021015" fill-opacity=".26"/>'; }
    var dark = D.svg(-783, 100, 1566, 800);
    dark.add(tone(-1, up(warm), Y0, '#10252d', 1) + tone(-1, up(red), up(warm), '#2a2412', 1) + tone(-1, Y1, up(red), '#331414', 1) + tone(1, 138, 484, '#10252d', 1) + tone(1, 520, 866, '#10252d', 1));
    var climb = rise(-770, 110, 370, 780, '<linearGradient id="tcg" gradientUnits="userSpaceOnUse" x1="0" y1="' + Y0 + '" x2="0" y2="' + up(warm) + '"><stop offset="0" stop-color="#1fa6c4"/><stop offset="1" stop-color="#7bf4ff"/></linearGradient>' + tone(-1, up(warm), Y0, 'url(#tcg)') + tone(-1, up(red), up(warm), AM) + tone(-1, Y1, up(red), RE) + gloss(-1, Y1, Y0));
    var climb2 = rise(400, 120, 370, 374, '<linearGradient id="tch" gradientUnits="userSpaceOnUse" x1="0" y1="484" x2="0" y2="138"><stop offset="0" stop-color="#1fa6c4"/><stop offset="1" stop-color="#a8fbff"/></linearGradient>' + tone(1, 138, 484, 'url(#tch)') + gloss(1, 138, 484));
    var climb3 = rise(400, 508, 370, 376, '<linearGradient id="tcb" gradientUnits="userSpaceOnUse" x1="0" y1="866" x2="0" y2="520"><stop offset="0" stop-color="#1f9c8a"/><stop offset=".8" stop-color="' + MINT + '"/><stop offset="1" stop-color="#d8ffe9"/></linearGradient>' + tone(1, 520, 866, 'url(#tcb)') + gloss(1, 520, 866));
    var hot = D.svg(-770, 90, 330, 330, 1);
    hot.add([[60, 0.1], [34, 0.16]].map(function (w) { return '<path d="' + leg(-1, -20, 20, Y1, up(red)) + '" fill="' + RE + '" fill-opacity=".2" stroke="' + RE + '" stroke-linejoin="round" stroke-width="' + w[0] + '" stroke-opacity="' + w[1] + '"/>'; }).join(''));

    var top = D.svg(-1400, 0, 2800, 1000), small = R.n > 9 ? 36 : 40;
    top.add('<g fill="none" stroke="#04090c"><path d="' + bars(-1, -32, 32, Y1, Y0, N) + '" stroke-width="3.4"/><path d="' + bars(1, -32, 32, 138, 484, 26) + bars(1, -32, 32, 520, 866, 26) + '" stroke-width="3.6"/></g><g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1"><path d="' + bars(-1, -30, 30, Y1 + 2.4, Y0 + 2.4, N) + '"/></g>'
      + '<path d="' + bars(-1, 38, 60, Y1, Y0, R.n) + '" stroke="' + ICE + '" stroke-width="4"/><path d="' + bars(-1, 38, 48, Y1, Y0, R.n * (R.n > 8 ? 2 : 5), R.n > 8 ? 2 : 5) + bars(1, 38, 52, 138, 484, 2) + bars(1, 38, 52, 520, 866, 2) + bars(1, 38, 46, 138, 484, 10, 5) + bars(1, 38, 46, 520, 866, 10, 5) + '" stroke="' + SOFT + '" stroke-width="2"/>'
      + dRun(R.n + 1, function (i) { var y = up(i / R.n); return word(dNum(-edge(68, y)), dNum(y + small * 0.35), R.say(i), small, i * R.each >= R.red ? '#ff8377' : ICE, 'start', CK); }));
    var tip = D.svg(-60, -16, 130, 32, 1);
    tip.add('<path d="M-31 0H60" stroke="#fff" stroke-width="12" stroke-opacity=".22"/><path d="M-31 0H60" stroke="#fff" stroke-width="3.4"/><path d="M-56 -12L-34 0L-56 12z" fill="#fff" stroke="#fff" stroke-opacity=".25" stroke-width="8" stroke-linejoin="round"/>');

    /* ---- 六角小表 ---- */
    var HEX = 414, six = [[-664, 196, '峰值'], [-664, 808, '零百'], [664, 196, 'G 值'], [664, 808, '极速']];
    function loop(x, y, r) { return 'M' + [2, 3, 4, 5, 0, 1, 2].map(function (i) { return dPt([x + r * Math.cos(i * Math.PI / 3), y + r * Math.sin(i * Math.PI / 3)]); }).join('L'); }
    six.forEach(function (p) { D.pic('tactic-hex', p[0], p[1] + 4); });
    var glow = D.div(-300, 170, 600, 230, 'background:radial-gradient(closest-side,rgba(87,230,245,.26),rgba(87,230,245,0))');
    var hud = D.svg(-1180, 0, 2360, 1000, 1);
    hud.add('<g fill="none" stroke="#143038" stroke-width="7">' + six.map(function (p) { return '<path d="' + loop(p[0], p[1], 69) + '"/>'; }).join('') + '</g>');
    var arcs = six.map(function (p, i) { return hud.el('path', {d: loop(p[0], p[1], 69), fill: 'none', stroke: [AM, CY, MINT, CY][i], 'stroke-width': 7, 'stroke-dasharray': '0 999'}); });
    hud.add('<path d="' + six.map(function (p) { return loop(p[0], p[1], 69); }).join('') + '" fill="none" stroke="#04090c" stroke-width="9" stroke-dasharray="1.8 6.825"/>' + six.map(function (p, i) { return word(p[0], p[1] - (i === 2 ? 28 : 18), p[2], 26, SOFT); }).join('')
      + '<path d="M612 210H716M664 176V244M638 204V216M690 204V216" stroke="' + SOFT + '" stroke-opacity=".5" stroke-width="1.6"/>');

    /* ---- 中间：挡位带、车速、瞄准框 ---- */
    var STEP = 96, tape = D.div(-226, 116, 452, 78, 'overflow:hidden'), belt = D.div(0, 0, 0, 0, 'will-change:transform');
    belt.el.innerHTML = dRun(E.gears + 1, function (i) { return '<div style="position:absolute;left:' + (226 + i * STEP - 48) + 'px;top:0;width:96px;text-align:center;font:52px/78px ' + CK + ';color:#7fb2bf">' + (i || 'N') + '</div>'; });
    tape.el.appendChild(belt.el);
    [[-226, '90deg'], [126, '270deg']].forEach(function (p) { D.div(p[0], 112, 100, 86, 'background:linear-gradient(' + p[1] + ',#061116,rgba(6,17,22,0))'); });
    base.add('<path d="M-226 114H226M-226 196H226" stroke="' + CY + '" stroke-opacity=".35" stroke-width="1.6"/><path d="M-226 114v10M226 114v10M-226 196v-10M226 196v-10" stroke="' + CY + '" stroke-width="3"/>'
      + [[-1], [1]].map(function (q) { var a = 90 * q[0]; return '<path d="' + dArc(0, 640, 292, a - 30, a + 30) + '" fill="none" stroke="' + CY + '" stroke-opacity=".55" stroke-width="2.4"/><path d="' + dTicks(0, 640, 278, 290, a - 28, a + 28, 28, 7) + '" stroke="' + CY + '" stroke-opacity=".4" stroke-width="1.6"/><path d="' + dTicks(0, 640, 270, 290, a - 28, a + 28, 4) + '" stroke="' + CY + '" stroke-opacity=".8" stroke-width="2.6"/>'; }).join(''));
    var box = D.svg(-70, 100, 140, 108, 1);
    box.add('<path d="M-42 104H42L58 120V188L42 204H-42L-58 188V120z" fill="#0a2831" stroke="' + CY + '" stroke-opacity=".22" stroke-width="9"/><path d="M-42 104H42L58 120V188L42 204H-42L-58 188V120z" fill="#0a2831" stroke="' + CY + '" stroke-width="2.6"/><path d="M-10 104L0 114L10 104zM-10 204L0 194L10 204z" fill="' + AM + '"/>');
    function num(x, y, z, at, f) { return hud.el('text', {x: x, y: y, 'text-anchor': at || 'middle', 'font-family': CK, 'font-size': z, fill: f || ICE}); }
    /** 每个字占一样宽，数字变的时候不左右晃 */
    function cells(n, s, x, w) { s = String(s); if (n.long !== s.length) { n.long = s.length; n.a('x', dRun(s.length, function (i) { return (i ? ' ' : '') + dNum(x + (i - (s.length - 1) / 2) * w); })); } return n.say(s); }
    var gear = D.svg(-60, 104, 120, 100, 1).el('text', {x: 0, y: 184, 'text-anchor': 'middle', 'font-family': CK, 'font-size': 88, fill: '#fff'});
    var kmh = num(0, 352, 196, 'middle', '#fff'), rpm = num(-440, 536, 92, 'middle', '#fff');
    var lock = hud.el('path', {fill: 'none', stroke: CY, 'stroke-width': 5, 'stroke-linejoin': 'round'}), leds = hud.el('path', {fill: CY}), care = hud.el('path', {fill: AM});
    base.add('<path d="' + chev(5) + '" fill="#12303a"/>');
    var v1 = num(-664, 226, 38), v2 = num(-664, 838, 38), v3 = num(664, 838, 40), gasN = num(572, 474, 58, 'end'), airN = num(572, 562, 58, 'end'), way = num(-24, 962, 36, 'end'), run = num(284, 962, 36, 'end'), clock = num(738, 42, 34, 'end'), state = hud.el('text', {x: -738, y: 40, 'font-family': 'H', 'font-weight': 700, 'font-size': 28, fill: ICE});
    var dot = hud.el('circle', {r: 7.5, fill: MINT, stroke: '#fff', 'stroke-width': 2.4});
    top.add(word(0, 44, E.name, 34, '#fff') + word(0, 80, E.brief, 26, SOFT) + word(0, 394, 'km/h', 32, SOFT, 0, CK) + word(-430, 458, '转速', 28, SOFT) + word(-430, 574, 'r/min', 28, SOFT, 0, CK) + word(-356, 880, '×' + R.by, 28, SOFT, 'start', CK)
      + word(572, 416, '油门', 28, SOFT, 'end') + word(572, 604, blow ? (E.turbo ? '涡轮 bar' : '增压 bar') : '进气', 28, SOFT, 'end') + word(-284, 962, '里程', 28, SOFT, 'start') + word(24, 962, '用时', 28, SOFT, 'start')
      + '<path d="M0 932V976" stroke="' + CY + '" stroke-opacity=".4" stroke-width="2"/><path d="M430 502H600" stroke="' + CY + '" stroke-opacity=".35" stroke-width="1.6"/><path d="M420 502l8 -5v10z" fill="' + CY + '"/>');
    function chev(n) { return dRun(n, function (i) { var x = 345 - i * 23, d = ''; [-1, 1].forEach(function (s) { d += 'M' + s * x + ' 137h' + -s * 10 + 'l' + -s * 12 + ' 18l' + s * 12 + ' 18h' + s * 10 + 'l' + -s * 12 + ' -18z'; }); return d; }); }

    /* 沿着大屏边上走的一圈亮线，立柱上的灯缝 */
    var rim = D.svg(-1400, 0, 2800, 1000, 1), LOOP = 'M' + [[-edge(41, 106), 106], [edge(41, 106), 106], [edge(41, MID), MID], [edge(41, 898), 898], [-edge(41, 898), 898], [-edge(41, MID), MID]].map(dPt).join('L') + 'z', SLIT = 'M-771 156V414M-771 590V848M771 156V414M771 590V848';
    rim.add('<g fill="none" stroke="' + CY + '"><path d="' + LOOP + '" stroke-width="12" stroke-opacity=".16"/><path d="' + LOOP + '" stroke-width="2.4"/><path d="' + SLIT + '" stroke-width="16" stroke-opacity=".2"/><path d="' + SLIT + '" stroke="#c8fbff" stroke-width="4"/></g>');

    /* 宽屏两边的小屏：转速和车速怎么走 */
    var T1 = dTrace(64), T2 = dTrace(64), tick = 0, line1, line2, now1, now2;
    if (D.wide) {
      top.add([-1, 1].map(function (s) { return '<path d="' + dRun(4, function (i) { return 'M' + (s > 0 ? 884 : -1112) + ' ' + (420 + i * 78) + 'h228'; }) + dRun(4, function (i) { return 'M' + ((s > 0 ? 884 : -1112) + i * 76) + ' 408V666'; }) + '" stroke="' + CY + '" stroke-opacity=".2" stroke-width="1.5"/>' + word(s > 0 ? 886 : -1110, 368, s > 0 ? '车速' : '转速', 28, SOFT, 'start'); }).join(''));
      line1 = hud.el('path', {fill: 'none', stroke: CY, 'stroke-width': 3.4, 'stroke-linejoin': 'round'}); line2 = hud.el('path', {fill: 'none', stroke: MINT, 'stroke-width': 3.4, 'stroke-linejoin': 'round'});
      now1 = num(-886, 370, 40, 'end'); now2 = num(1110, 370, 40, 'end');
    }

    /* ---- 每一帧 ---- */
    var road, v, n = 0, fire = 0, roll = 0, turn = 0, slot = 0, was = {}, held = 0, rail = '', PH = [], PK = [];
    for (i = 0; i <= 130; i++) { var ph = i * Math.PI / 180, kz = F / (BACKZ() - 0.5 * Math.sin(ph)); PH[i] = dNum(H + (EYE - 0.5 + 0.5 * Math.cos(ph)) * kz); PK[i] = kz; }
    function BACKZ() { return 6.3 + 0.80; }
    function cx(z) { return road.at(0, z)[0] * 10; }
    function high(k, h) { return ' ' + (H * 10 + (EYE - h) * k | 0) + ' '; }
    function strip(a, b) { for (var i = 0, s = 'M', e = ''; i < M; i++) { s += (mid[i] + a * KK[i] | 0) + KY[i]; e = (mid[i] + b * KK[i] | 0) + KY[i] + e; } return s + e + 'z'; }
    /** 两边起伏的网格，左右轮流算 */
    function ground(w) {
      for (var d = '', col = ['', '', '', '', ''], z = 6 - v.dist % 6 + 6, j, p; z < 74; z += 6) {
        if (z < NEAR + 0.05) continue;
        for (var c = cx(z), k = F / z * 10, q = v.dist + z, a = 0.5 + 0.5 * Math.sin(q / 19 + w), b = 0.55 + 0.45 * Math.sin(q / 7.1 + w), j = 0; j < 5; j++) { p = (c + HX[j] * w * k | 0) + high(k, HT[j] * (j % 2 ? a : 1 - a * 0.7) * b); d += (j ? '' : 'M') + p; col[j] += p; }
      }
      for (j = 0; j < 5; j++) d += 'M' + col[j];
      net[w < 0 ? 0 : 1].a('d', d);
    }
    /** 路两边的短横和标杆，看得出在走 */
    function marks() {
      var d = '', e = '', z, c, k, m, j, y, y2;
      for (z = 5 - v.dist % 5 + 5; z < 60; z += 5) { if (z < NEAR + 0.05) continue; c = cx(z); k = F / z * 10; y = high(k, 0); y2 = high(F / (z + 0.2) * 10, 0); for (j = -1; j < 2; j += 2) d += 'M' + (c + j * 2.1 * k | 0) + y + (c + j * 1.62 * k | 0) + y + (c + j * 1.62 * k | 0) + y2 + (c + j * 2.1 * k | 0) + y2 + 'z'; }
      if (n % 2 || !rail) rail = strip(-2.13, -2.075) + strip(2.075, 2.13);                                                 // 长线变得慢，隔一帧算一次
      side.a('d', d + rail); d = '';
      for (z = 18 - v.dist % 18 + NEAR; z < 100; z += 18) {
        c = cx(z); k = F / z * 10; y = high(k, 0); y2 = high(k, 1.05); m = high(k, 1.22);
        for (j = -1; j < 2; j += 2) { d += 'M' + (c + (j * 3.3 - 0.04) * k | 0) + y + (c + (j * 3.3 - 0.04) * k | 0) + y2 + (c + (j * 3.3 + 0.04) * k | 0) + y2 + (c + (j * 3.3 + 0.04) * k | 0) + y + 'z'; e += 'M' + (c + (j * 3.3 - 0.09) * k | 0) + y2 + (c + (j * 3.3 - 0.09) * k | 0) + m + (c + (j * 3.3 + 0.09) * k | 0) + m + (c + (j * 3.3 + 0.09) * k | 0) + y2 + 'z'; }
      }
      post.a('d', d); cap.a('d', e);
    }
    /** 轮胎上的花纹：从地面往上翻 */
    function tread() {
      for (var d = '', a = roll % 18 + 2, i, j, k, m; a < 100; a += 18) { i = a | 0; j = i + 7; for (var s = -1; s < 2; s += 2) { k = PK[i]; m = PK[j]; d += 'M' + dNum((s * 0.88 - 0.14) * k) + ' ' + PH[i] + 'L' + dNum(s * 0.88 * m) + ' ' + PH[j] + 'L' + dNum((s * 0.88 + 0.14) * k) + ' ' + PH[i]; } }
      lug.a('d', d);
    }

    return function (now) {
      v = now; n++;
      var on = v.on ? 1 : 0, dt = Math.min(0.1, v.dt || 0.016), pull = dLim(v.load / 100, 0, 1) * on, rev = dLim(v.rpm / R.red, 0, 1.05), a, b, s;
      fire = dLim(0.16 * rev + 0.5 * pull * (0.35 + 0.65 * rev) + 0.4 * rev * pull, 0, 1);
      /* 远处的山往反方向移一点 */
      var c1 = 1 / 83, c2 = 1 / 47;
      far.go(0, dLim(-0.3 * (Math.sin((c1 - c2) * v.dist - 1) / (c1 - c2) - Math.sin((c1 + c2) * v.dist + 1) / (c1 + c2)), -40, 40), 0);
      if (n % 2) { lit.fade(0.06 * on + 0.8 * fire + 0.2 * v.flash); rim.box.fade(0.16 + 0.84 * fire); glow.fade(0.25 + 0.75 * fire); } else { G.fade(0.45 + 0.55 * fire); beam.fade((0.4 + 0.6 * fire) * on); }

      /* 雷达、地面 */
      turn = (turn + dt * (70 + 210 * rev) * on) % 360; beam.go(turn);
      road = dRoad(opt, v);
      for (i = 0; i < M; i++) mid[i] = cx(KZ[i]);
      if (n % 2) rut.a('d', strip(-1.1, -0.66) + strip(0.66, 1.1));
      marks(); ground(n % 2 ? 1 : -1);

      /* 车 */
      a = on * (0.35 + 0.9 * pull) * Math.sin(v.t * (30 + 50 * rev)); b = 6 * dLim(v.g, -1.4, 1.4) + a;
      s = -2.4 * dLim(v.lat, -1.4, 1.4);
      cabin.go(s, 0, b); stop.fade(v.brake);
      a = dNum(-97 - 9 * v.lat + 1.4 * Math.sin(v.t * 9)); if (n % 2) mast.a('d', 'M-97 549Q-97 500 ' + a + ' ' + dNum(452 + 5 * Math.abs(v.g)));
      roll = (roll + dLim(v.kmh * 32, 0, 330) * dt) % 360;
      if (v.kmh > 0.3 || n < 3) tread();
      if (n % 2 && on) puff.a('d', v.kmh > 60 ? '' : dRun(3, function (i) { var p = (v.t * (0.7 + 0.8 * rev) + i / 3) % 1, r = 5 + 20 * p; return 'M' + dNum(102 + 34 * p + i * 3 - r) + ' ' + dNum(800 - 34 * p) + 'a' + dNum(r) + ' ' + dNum(r) + ' 0 1 1 ' + dNum(2 * r) + ' 0a' + dNum(r) + ' ' + dNum(r) + ' 0 1 1 ' + dNum(-2 * r) + ' 0z'; }));
      pop.fade(v.flash); pulse.box.fade(v.flash * 0.9);
      if (v.flash > 0.02) pulse.box.go(0, 0, 0, 1 + (1 - v.flash) * 1.0);

      /* 三条灯 */
      a = Math.round(dLim(v.rpm / R.most, 0, 1) * N);
      if (a !== was.a) { was.a = a; climb(up(a / N), !a); }
      a = Math.round(dLim(v.gas, 0, 1) * 26);
      if (a !== was.b) { was.b = a; climb2(484 - 346 * a / 26, !a); }
      a = Math.round(dLim((blow ? v.boost * 0.7 : v.load) / 100, 0, 1) * 26);
      if (a !== was.c) { was.c = a; climb3(866 - 346 * a / 26, !a); }
      a = up(dLim(v.rpm / R.most, 0, 1)); tip.box.go(0, -edge(0, a), a);
      hot.box.fade(v.cut ? 0.6 + 0.4 * Math.sin(v.t * 36) : dLim((rev - 0.94) * 8, 0, 0.5) * pull);

      /* 字 */
      if (n % 2) cells(kmh, Math.round(v.kmh), 0, 118); else cells(rpm, Math.round(v.rpm / 10) * 10, -430, 55); rpm.a('fill', v.rpm >= R.red * 0.985 ? '#ff9a90' : '#fff');
      gear.say(dGear(v));
      slot += (v.gear - slot) * Math.min(1, dt * 14); belt.go(0, Math.round(-slot * STEP), 0);
      box.box.go(0, 0, 0, v.shift ? 1.06 : 1);
      if (n % 2) { gasN.say(Math.round(dLim(v.gas, 0, 1) * 100) + '%'); airN.say(blow ? (v.boost * 0.014).toFixed(1) : Math.round(v.load) + '%'); }
      dot.a('cx', dNum(664 + dLim(v.lat, -1.5, 1.5) * 30)).a('cy', dNum(210 + dLim(v.g, -1.5, 1.5) * 20));

      /* 瞄准框越拉越近，红线时锁住 */
      a = Math.round(dMix(318, 212, dLim((rev - 0.25) / 0.75, 0, 1)) / 2) * 2; b = Math.round(dMix(98, 82, dLim((rev - 0.25) / 0.75, 0, 1)));
      if (a !== was.d) { was.d = a; lock.a('d', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { return 'M' + q[0] * a + ' ' + (290 + q[1] * (b - 40)) + 'V' + (290 + q[1] * (b - 10)) + 'L' + q[0] * (a - 10) + ' ' + (290 + q[1] * b) + 'H' + q[0] * (a - 46); }).join('')); }
      lock.a('stroke', rev > 0.985 || v.cut ? RE : rev > 0.8 ? AM : CY).fade(v.cut ? 0.6 + 0.4 * Math.sin(v.t * 40) : 0.55 + 0.45 * rev);
      a = v.launch ? 5 : dLim(Math.floor((v.rpm / R.red - 0.55) / 0.45 * 5 + 0.4), 0, 5);
      if (a !== was.e) { was.e = a; leds.a('d', chev(a)); }
      leds.a('fill', v.launch ? '#4dff9a' : a > 4 ? RE : a > 2 ? AM : CY);
      a = dNum(90 + dLim(v.g, -1.5, 1.5) * 17); b = dNum(90 + dLim(v.lat, -1.5, 1.5) * 17);
      if (a !== was.f || b !== was.g) { was.f = a; was.g = b; care.a('d', [-a, b].map(function (p) { return 'M' + dPt(dAt(0, 640, 294, p)) + 'L' + dPt(dAt(0, 640, 312, p - 2.2)) + 'L' + dPt(dAt(0, 640, 312, p + 2.2)) + 'z'; }).join('')); }

      /* 小表、上下两条 */
      function part(i, k) { k = Math.round(dLim(k, 0, 1) * 48) * 8.625; if (was['h' + i] !== k) { was['h' + i] = k; arcs[i].a('stroke-dasharray', k + ' 999'); } }
      if (n % 3 === 0) { part(0, v.peak / R.most); part(1, v.kmh / 100); part(2, Math.hypot(v.g, v.lat) / 1.5); part(3, v.top / K.most); v1.say(Math.round(v.peak)); way.say((v.dist / 1000).toFixed(2) + ' km'); }
      if (n % 20 === 1) { v2.say(v.best ? v.best.toFixed(1) + ' s' : '-.-'); v3.say(Math.round(v.top)); run.say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2)); clock.say(dClock()); }
      a = !on ? '停' : v.launch ? '弹射' : v.cut ? '断油' : v.shift ? '换挡' : v.flash > 0.3 ? '回火' : '';
      if (a) held = v.t + 0.5; else if (v.t > held || v.t < held - 1) a = v.brake > 0.05 ? '刹车' : v.gas > 0.95 ? '全油门' : v.kmh < 1 && v.gas < 0.05 ? '怠速' : '行驶';
      if (a) state.say(a).a('fill', a === '弹射' ? '#4dff9a' : a === '断油' || a === '刹车' ? '#ff8377' : a === '换挡' || a === '回火' ? AM : ICE);
      if (D.wide && (v.t >= tick || v.t < tick - 1)) {
        tick = v.t + 0.1; T1.push(v.rpm / R.most); T2.push(v.kmh / K.most); line1.a('d', T1.path(-1112, 420, 228, 234)); line2.a('d', T2.path(884, 420, 228, 234));
        now1.say(Math.round(v.rpm / 10) * 10); now2.say(Math.round(v.kmh));
      }
    };
  }
};
