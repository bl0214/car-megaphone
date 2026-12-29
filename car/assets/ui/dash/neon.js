/* 霓虹城 */
LOOK.neon = {
  pics: ['neon-bg', 'neon-lit', 'neon-road', 'neon-dial', 'neon-hex', 'neon-panel', 'neon-tip'], fonts: ['Oxanium'], tone: '#060414',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, Y = 436, L = -494, Q = 494, A = -135, B = 135, H = 417, F = 540, EYE = 4.6, GY = 880, OX = 'Oxanium', i;
    var CY = '#2ee9ff', VI = '#8f5bff', PK = '#ff2f9e', SOFT = '#b4aff0', blow = E.turbo || E.blower, WIDE = D.wide ? 1180 : 800;
    /** 青 → 蓝 → 紫 → 粉 */
    function hue(t) {
      var s = [[46, 233, 255], [78, 148, 255], [146, 88, 255], [255, 60, 190], [255, 47, 140]], i = Math.min(3, Math.floor(dLim(t, 0, 1) * 4)), k = dLim(t, 0, 1) * 4 - i;
      return 'rgb(' + [0, 1, 2].map(function (j) { return Math.round(dMix(s[i][j], s[i + 1][j], k)); }).join(',') + ')';
    }
    function word(x, y, t, z, f, at, font) { return '<text x="' + x + '" y="' + y + '" text-anchor="' + (at || 'middle') + '" font-family="' + (font || 'H') + '" font-weight="700" font-size="' + z + '" fill="' + f + '">' + t + '</text>'; }
    function grad(id, x1, y1, x2, y2, stops) { return '<linearGradient id="nn' + id + '" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '" stop-opacity="' + s[2] + '"/>'; }).join('') + '</linearGradient>'; }
    function into(g, tag, at) { var n = new Node1(document.createElementNS(D_NS, tag)); for (var k in at) n.a(k, at[k]); g.el.appendChild(n.el); return n; }
    /** 大数字：base 是字脚的高度，影子用不虚的 */
    function big(x, base, z, color, css) { return D.div(x - 210, base - z * 0.79, 420, z, 'font:' + z + 'px/' + z + 'px ' + OX + ';text-align:center;white-space:nowrap;color:' + color + ';' + (css || '')); }
    function shade(d) { return dNum(d) + 'px 0 ' + PK + ',' + dNum(-d) + 'px 0 ' + CY; }

    /* ---- 远处：城市跟着弯道左右移，灯晕跟着油门亮 ---- */
    var far = D.div(0, 0, 0, 0, 'will-change:transform'), bg = D.part('neon-bg', 0, 500, 1400, 500, 1.04), beams = [beam(-256, 0), beam(290, 1)], lit = D.part('neon-lit', 0, 500, 175, 62.5, 8.32);
    function beam(x, n) {
      var s = D.svg(x - 60, H - 440, 120, 440, 1);
      s.add(grad('b' + n, 0, H, 0, H - 440, [[0, n ? '#ff7ad0' : '#8fd8ff', 0.4], [0.5, n ? '#c05cff' : '#6f7bff', 0.13], [1, VI, 0]]) + '<path d="M' + (x - 3) + ' ' + H + 'L' + (x - 40) + ' ' + (H - 440) + 'H' + (x + 40) + 'L' + (x + 3) + ' ' + H + 'z" fill="url(#nnb' + n + ')"/>');
      return s.box.css('transformOrigin', '60px 440px');
    }
    var air = D.svg(-1200, 40, 2400, 380, 1), fly = air.el('path', {fill: '#ffd0c8'});
    var red = air.el('path', {fill: '#ff4f7d', d: [[-176, 254], [128, 201]].map(function (p) { var x = p[0] * 1.04, y = 416.8 - p[1] * 1.04; return 'M' + dNum(x - 4) + ' ' + dNum(y) + 'a4 4 0 1 1 8 0a4 4 0 1 1 -8 0z'; }).join('')});
    [bg, beams[0], beams[1], lit, air.box].forEach(function (n) { n.css('position', 'absolute').css('maxWidth', 'none').css('willChange', n === bg || n === air.box ? 'auto' : 'transform, opacity'); far.el.appendChild(n.el); });

    /* ---- 路。坐标放大十倍取整，拼起来快 ---- */
    var road = D.svg(-WIDE, H - 230, WIDE * 2, 1000 - H + 230, 1), G = road.add('');
    G.a('transform', 'scale(.1)');
    road.add(grad('r', 0, H * 10 + 80, 0, 11800, [[0, '#2a1450', 0], [0.06, '#1b0f3c', 0.7], [0.3, '#0c0a22', 0.93], [0.76, '#080716', 0.95], [1, '#060414', 0]])
      + grad('e', 0, H * 10 + 80, 0, 11900, [[0, PK, 0], [0.05, PK, 0.9], [0.5, '#e05cff', 1], [0.8, VI, 0.9], [1, VI, 0]])
      + grad('l', 0, H * 10 + 60, 0, 11500, [[0, '#ff9be0', 0], [0.05, '#ff6fd0', 0.95], [0.25, '#9a7dff', 0.95], [0.5, '#35d8ff', 0.95], [0.8, '#35f0ff', 0.7], [1, CY, 0]])
      + grad('d', 0, H * 10 + 80, 0, 11500, [[0, '#d6d0ff', 0], [0.1, '#cfe0ff', 0.8], [0.4, '#d6f4ff', 0.85], [0.7, '#eaf8ff', 0.6], [1, '#eaf4ff', 0]])
      + grad('g1', -WIDE * 10, 0, 0, 0, [[0, VI, 0], [0.28, '#a04cff', 0.62], [1, PK, 0.7]]) + grad('g2', WIDE * 10, 0, 0, 0, [[0, CY, 0], [0.28, '#3f8dff', 0.62], [1, VI, 0.7]]));
    var lane = into(G, 'path', {fill: 'url(#nnr)'}), glow = into(G, 'g');
    /** 会发光的线：细的实心，外面套一圈淡的 */
    function ray(c, w, o) { return into(glow, 'path', {fill: c, stroke: c, 'stroke-width': w || 0, 'stroke-opacity': o || 0, 'stroke-linejoin': 'round'}); }
    var hill = ['g1', 'g2'].map(function (c) { return into(glow, 'path', {fill: 'none', stroke: 'url(#nn' + c + ')', 'stroke-width': 15, 'stroke-linejoin': 'round'}); });
    var pole = ray('#cfb4ff', 34, 0.2), edge = ray('url(#nne)', 90, 0.2), flow = ray('url(#nnl)', 60, 0.2), dash = ray('url(#nnd)'), rush = ray('#ffc4f0');
    var NEAR = 3.1, KZ = [NEAR, 12, 18, 25, 34, 46, 63, 87, 128, 230], M = KZ.length, LANES = [-1.8, 1.8], ZERO = [0], KK = [], KY = [], mid = [], HX = [5.2, 8, 12, 18, 28], HT = [0, 0.9, 2.4, 4.4, 6.4], opt = {x: 0, y: H, f: F, eye: EYE, half: 3.4, near: NEAR, far: 230};
    for (i = 0; i < M; i++) { KK[i] = F / KZ[i] * 10; KY[i] = ' ' + Math.round((H + EYE * F / KZ[i]) * 10) + ' '; }
    var wash = D.part('neon-road', 0, 440, 205, 0, 4).css('transformOrigin', '820px 560px');

    /* ---- 两块表盘。灯格先全亮着画好，再用一条暗的弧盖住还没到的 ---- */
    [L, Q].forEach(function (x) { D.div(x - 262, Y - 262, 524, 524, 'border-radius:50%;box-shadow:0 12px 46px 16px rgba(3,2,12,.85)'); D.pic('neon-dial', x, Y); });
    var per = Math.max(5, Math.round(60 / R.n)), N = R.n * per, step = (B - A) / N, cut = step * 0.2, toRev = function (v) { return A + (B - A) * dLim(v / R.most, 0, 1); }, toKmh = function (v) { return A + (B - A) * dLim(v / K.most, 0, 1); };
    var s = D.svg(-783, 160, 1566, 560), redAt = Math.round(R.red / R.most * N);
    s.add(dRun(N, function (i) { var a = A + step * i + cut / 2, b = a + step - cut, c = i >= redAt ? '#ff2a5c' : hue(i / redAt); return '<path d="' + dRing(L, Y, 206, 246, a, b) + '" fill="' + c + '"/><path d="' + dRing(L, Y, 231, 243, a + cut * 0.4, b - cut * 0.4) + '" fill="#fff" fill-opacity=".36"/><path d="' + dRing(L, Y, 206, 212, a, b) + '" fill="#000" fill-opacity=".28"/>'; })
      + dRun(54, function (i) { return '<path d="' + dRing(Q, Y, 226, 246, A + 5 * i - 0.3, A + 5 * i + 5.1) + '" fill="' + hue(0.62 - i / 53 * 0.62) + '"/>'; }) + '<path d="' + dArc(Q, Y, 241, A, B) + '" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="4"/>');
    var veil = D.svg(-783, 160, 1566, 480, 1), DK = '#05040f', OFF = '#1d1a46', len = Math.PI / 180 * 226;
    function mask(c, w, more) { var a = {fill: 'none', stroke: c, 'stroke-width': w}; for (var k in more) a[k] = more[k]; return veil.el('path', a); }
    var hide1 = mask(DK, 46), dim1 = mask(OFF, 40, {'stroke-dasharray': (len * (step - cut)).toFixed(3) + ' ' + (len * cut).toFixed(3)}), hide2 = mask(DK, 25), dim2 = mask(OFF, 18);
    var small = K.n > 9 ? 27 : 31, top = D.svg(-1400, 0, 2800, 1000);
    top.add(dRun(R.n + 1, function (i) { var a = toRev(i * R.each), p = dAt(L, Y, R.n > 9 ? 174 : 171, a), hot = i * R.each >= R.red; return '<path d="M' + dPt(dAt(L, Y, 194, a)) + 'L' + dPt(dAt(L, Y, 203, a)) + '" stroke="' + (hot ? '#ff5b85' : '#a9a4e8') + '" stroke-width="4"/>' + word(p[0], p[1] + 12, R.say(i), 34, hot ? '#ff6b91' : '#e8e6ff', 0, OX); })
      + dRun(K.n + 1, function (i) { var p = dAt(Q, Y, 171, toKmh(i * K.each)); return word(p[0], p[1] + small * 0.35, K.say(i), small, '#e8e6ff', 0, OX); })
      + '<path d="' + dTicks(Q, Y, 203, 222, A, B, K.n) + '" stroke="#e8e6ff" stroke-width="4"/><path d="' + dTicks(Q, Y, 212, 222, A, B, K.n * 4, 4) + '" stroke="#7d78c4" stroke-width="2"/>'
      + word(L, Y - 72, '转速', 28, SOFT) + word(Q, Y - 78, '车速', 28, SOFT) + word(L, Y + 82, 'r/min', 30, SOFT, 0, OX) + word(Q, Y + 90, 'km/h', 32, SOFT, 0, OX) + word(L, Y + 235, '×' + R.by, 29, SOFT, 0, OX) + word(Q - 10, Y + 235, '极速', 27, SOFT, 'end'));
    var halo = D.svg(L - 300, Y - 300, 600, 600, 1);
    halo.add([[38, 0.12], [18, 0.32]].map(function (p) { return '<circle cx="' + L + '" cy="' + Y + '" r="262" fill="none" stroke="' + PK + '" stroke-width="' + p[0] + '" stroke-opacity="' + p[1] + '"/>'; }).join('') + '<circle cx="' + L + '" cy="' + Y + '" r="259" fill="none" stroke="#ffd0ea" stroke-width="3"/>');
    [[L, '143,91,255'], [Q, '46,190,255']].forEach(function (p) { D.div(p[0] - 160, Y - 96, 320, 200, 'background:radial-gradient(closest-side,rgba(' + p[1] + ',.30),rgba(' + p[1] + ',0))'); });
    var pin = D.part('neon-tip', L, Y, 24, 262), pin2 = D.part('neon-tip', Q, Y, 24, 262);

    /* ---- 上面一条、四角的线路 ---- */
    top.add(grad('t', -700, 0, 700, 0, [[0, CY, 0.5], [0.3, CY, 1], [0.5, VI, 1], [0.7, PK, 1], [1, PK, 0.5]]) + grad('u', 0, 0, 0, 104, [[0, '#0a0824', 0.95], [1, '#1c1650', 0.9]])
      + '<path d="M-1400 -8H1400V50H352L300 102H-300L-352 50H-1400z" fill="url(#nnu)"/><g fill="none" stroke="url(#nnt)"><path d="M-1400 50H-352L-300 102H300L352 50H1400" stroke-width="9" stroke-opacity=".16"/><path d="M-1400 50H-352L-300 102H300L352 50H1400" stroke-width="2.4"/><path d="M-330 58L-290 92H-210M330 58L290 92H210" stroke-width="2" stroke-opacity=".5"/></g>'
      + word(0, 42, E.name, 34, '#fff') + word(0, 82, E.brief, 26, SOFT) + word(-744, 36, '零百', 26, SOFT, 'start'));
    top.add([[-1, CY], [1, PK]].map(function (q) {
      return '<g transform="scale(' + q[0] + ',1)" fill="none" stroke="' + q[1] + '" stroke-width="2" stroke-linejoin="round" stroke-opacity=".6"><path d="M676 50V88L712 124V166M700 50V78L742 120V212L762 232H1400M652 50V104L668 120V200M700 740V668L684 652M730 740V640L752 618H1400"/><path d="M758 740V662L778 642H1400M766 50V88L800 122H860M880 618L910 588H960" stroke-opacity=".35"/>'
        + '<g fill="' + q[1] + '" stroke="none">' + [[712, 172, 5], [668, 206, 4.5], [682, 650, 4.5], [865, 122, 4], [965, 588, 4], [742, 170, 3.5], [730, 690, 3.5]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '"/>'; }).join('') + '</g></g>';
    }).join(''));

    /* ---- 四块小屏、六角挡位牌 ---- */
    var P1 = 787, P2 = 893, cells = '8.4 3.8';
    [[-594, P1], [-594, P2], [594, P1], [594, P2]].forEach(function (p, i) { var n = D.pic('neon-panel', p[0], p[1]); if (i > 1) n.css('transform', 'scaleX(-1)'); });
    var low = D.svg(-1400, 640, 2800, 360), aura = D.svg(-170, GY - 160, 340, 320, 1);
    function six(r) { return 'M' + dRun(6, function (i) { return (i ? 'L' : '') + dNum(r * Math.cos(i * Math.PI / 3)) + ' ' + dNum(GY + r * Math.sin(i * Math.PI / 3)); }) + 'z'; }
    aura.add([[52, 0.06], [34, 0.1], [16, 0.24]].map(function (p) { return '<path d="' + six(108) + '" fill="none" stroke="' + PK + '" stroke-linejoin="round" stroke-width="' + p[0] + '" stroke-opacity="' + p[1] + '"/>'; }).join(''));
    var hex = D.part('neon-hex', 0, GY, 120, 106), BENT = 'M-70 ' + (GY + 118) + 'L-137 ' + GY + 'L-70 ' + (GY - 118) + 'M70 ' + (GY + 118) + 'L137 ' + GY + 'L70 ' + (GY - 118);
    low.add('<g fill="none" stroke="#2b2860" stroke-width="10" stroke-dasharray="' + cells + '"><path d="M-738 ' + (P1 + 24) + 'h292M446 ' + (P1 + 24) + 'h292M446 ' + (P2 + 24) + 'h292"/></g>'
      + word(-738, P1 - 3, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 28, SOFT, 'start') + word(-738, P2 + 10, 'G 值', 28, SOFT, 'start') + word(446, P1 - 3, '峰值', 28, SOFT, 'start') + word(446, P2 - 3, '里程', 28, SOFT, 'start')
      + '<path d="M-590 ' + (P2 - 32) + 'h144v64h-144zM-590 ' + P2 + 'h144M-518 ' + (P2 - 32) + 'v64M-554 ' + (P2 - 6) + 'v12M-482 ' + (P2 - 6) + 'v12" fill="none" stroke="#6f69c8" stroke-width="1.6"/>'
      + '<g fill="none"><path d="' + BENT + '" stroke="#05040f" stroke-width="15" stroke-opacity=".8"/><path d="' + BENT + '" stroke="#2b2860" stroke-width="9" stroke-dasharray="' + cells + '"/></g>'
      + word(-122, GY + 88, '刹车', 26, SOFT, 'end') + word(122, GY + 88, '油门', 26, SOFT, 'start'));
    /* 宽屏两边再各放一块，看转速和车速怎么走 */
    if (D.wide) low.add(grad('w', 0, 740, 0, 940, [[0, '#2a2468', 0.92], [0.14, '#15123c', 0.9], [1, '#0a0822', 0.92]]) + [[-1, CY, '转速'], [1, PK, '车速']].map(function (q) {
      return '<g transform="scale(' + q[0] + ',1)"><path d="M826 741H1110L1130 761V939H806V761z" fill="url(#nnw)" stroke="' + q[1] + '" stroke-opacity=".7" stroke-width="1.8"/><path d="M1130 790V900" stroke="' + q[1] + '" stroke-width="4"/><path d="M1130 790V900" stroke="' + q[1] + '" stroke-width="14" stroke-opacity=".2"/><path d="M824 800H1112M824 840H1112M824 880H1112M824 920H1112M896 790V926M968 790V926M1040 790V926" stroke="#6f69c8" stroke-opacity=".28" stroke-width="1.5"/></g>' + word((q[0] < 0 ? -1130 : 806) + 20, 780, q[2], 27, SOFT, 'start');
    }).join(''));
    var live = D.svg(-WIDE, 0, WIDE * 2, 1000, 1);
    live.add('<radialGradient id="nnp" gradientUnits="userSpaceOnUse" cx="0" cy="' + (GY + 70) + '" r="190"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".95"/><stop offset=".3" stop-color="#ff5fa8" stop-opacity=".6"/><stop offset="1" stop-color="' + PK + '" stop-opacity="0"/></radialGradient>');
    function num(x, y, z, at) { return live.el('text', {x: x, y: y, 'text-anchor': at || 'start', 'font-family': OX, 'font-size': z, fill: '#fff'}); }
    function bar(c, w, d) { return live.el('path', {fill: 'none', stroke: c, 'stroke-width': w || 10, 'stroke-dasharray': d || cells, 'stroke-linejoin': 'round'}); }
    var pop = live.el('circle', {cx: 0, cy: GY + 70, r: 190, fill: 'url(#nnp)'});
    var v1 = num(-446, P1 + 1, 40, 'end'), v2 = num(-672, P2 + 14, 40), v3 = num(738, P1 + 1, 40, 'end'), v4 = num(738, P2 + 1, 40, 'end'), v5 = num(Q, Y + 236, 32), best = num(-682, 38, 32), clock = num(744, 38, 32, 'end');
    var b1 = bar(CY), b3 = bar(PK), b4 = bar(VI), gas = bar(CY, 9), stop = bar('#ff3b5c', 9), dot = live.el('circle', {r: 8, fill: PK, stroke: '#fff', 'stroke-width': 2.5});
    var bulbs = 14, lamp = live.el('path', {fill: 'url(#nnt)', stroke: 'url(#nnt)', 'stroke-width': 9, 'stroke-opacity': 0.22, 'stroke-linejoin': 'round'}), was = {};
    function row(n) { return dRun(n, function (i) { var x = -193 + i * 28; return 'M' + (x + 4) + ' 118h20l-4 12h-20z'; }); }
    top.add('<path d="' + row(bulbs) + '" fill="' + OFF + '"/>');
    var T1 = dTrace(64), T2 = dTrace(64), tick = 0, line1, line2, now1, now2;
    if (D.wide) { line1 = bar(CY, 3, 'none'); line2 = bar(PK, 3, 'none'); now1 = num(-826, 782, 36, 'end'); now2 = num(1110, 782, 36, 'end'); }
    var kmh = big(Q, Y + 44, 146, '#fff', 'text-shadow:' + shade(3)), rpm = big(L, Y + 32, E.cut > 9999 ? 88 : 104, '#fff', 'text-shadow:' + shade(1.6)), gear = big(0, GY + 42, 122, '#fff', 'text-shadow:' + shade(2.4));

    /* ---- 每一帧 ---- */
    var road1, v, fire = 0, n = 0;
    function cx(z) { return road1.at(0, z)[0] * 10; }
    /** 一长条路面。by = 隔几个点取一个 */
    function strip(a, b, by) { for (var i = 0, s = 'M', e = ''; i < M; i += by || 1) { s += (mid[i] + a * KK[i] | 0) + KY[i]; e = (mid[i] + b * KK[i] | 0) + KY[i] + e; } return s + e + 'z'; }
    /** 一米多大、离地 h 米在屏幕上多高 */
    function size(z) { return F / z * 10; }
    function high(k, h) { return ' ' + (H * 10 + (EYE - h) * k | 0) + ' '; }
    /** 贴着路面的一小条 */
    function slab(xs, w, z, z2) {
      if (z2 < NEAR + 0.2) return '';
      z = Math.max(NEAR, z);
      for (var d = '', c = cx(z), k = size(z), e = cx(z2), m = size(z2), y = high(k, 0), y2 = high(m, 0), i = 0; i < xs.length; i++) d += 'M' + (c + (xs[i] - w) * k | 0) + y + (e + (xs[i] - w) * m | 0) + y2 + (e + (xs[i] + w) * m | 0) + y2 + (c + (xs[i] + w) * k | 0) + y + 'z';
      return d;
    }
    function marks() {
      var d = '', z, j, c, k, e, m, p, q, fast = dLim((v.kmh - 90) / 190, 0, 1), x, h, y, y2, y3;
      for (z = 7 - v.dist % 11; z < 62; z += 11) d += slab(LANES, 0.065, z, z + 4);                                           // 车道虚线
      for (z = 17 - v.dist * 1.6 % 26; z < 70; z += 26) d += slab(ZERO, 0.09, z, z + 5 + 6 * fire);                           // 光带里往前跑的亮段
      for (z = 44 - v.dist % 44, j = 0; j < 3; j++) {                                                                        // 箭头
        h = z + j * 2.6; if (h < NEAR) continue;
        c = cx(h); k = size(h); e = cx(h + 1.1); m = size(h + 1.1); p = cx(h + 2.2); q = size(h + 2.2); y = high(k, 0); y2 = high(m, 0); y3 = high(q, 0);
        for (x = -2.62; x < 3; x += 5.24) d += 'M' + (c + (x - 0.5) * k | 0) + y + (e + x * m | 0) + y2 + (c + (x + 0.5) * k | 0) + y + (e + (x + 0.5) * m | 0) + y2 + (p + x * q | 0) + y3 + (e + (x - 0.5) * m | 0) + y2 + 'z';
      }
      dash.a('d', d); d = '';
      for (z = 22 - v.dist % 22; z < 90; z += 22) if (z > 3.3) {                                                             // 路灯
        c = cx(z); k = size(z); y = high(k, 0); y2 = high(k, 2.95); y3 = high(k, 3.12);
        for (j = -1; j < 2; j += 2) d += 'M' + (c + 4.7 * j * k | 0) + y + (c + 4.7 * j * k | 0) + y2 + (c + 3.8 * j * k | 0) + y3 + (c + 4.8 * j * k | 0) + y3 + (c + 4.8 * j * k | 0) + y + 'z';
      }
      z = 130 - v.dist % 130;                                                                                                // 一道光门
      if (z > 5) {
        c = cx(z); k = size(z); y = high(k, 0); y2 = high(k, 5); h = 0.2 * dLim((z - 5) / 16, 0, 1);                           // 越近越细，不会糊成一条粗杠
        d += 'M' + (c - 7.1 * k | 0) + y + (c - 7.1 * k | 0) + y2 + (c - 5 * k | 0) + high(k, 7.5) + (c + 5 * k | 0) + high(k, 7.5) + (c + 7.1 * k | 0) + y2 + (c + 7.1 * k | 0) + y + (c + (7.1 - h) * k | 0) + y + (c + (7.1 - h) * k | 0) + y2 + (c + 5 * k | 0) + high(k, 7.5 - h) + (c - 5 * k | 0) + high(k, 7.5 - h) + (c - (7.1 - h) * k | 0) + y2 + (c - (7.1 - h) * k | 0) + y + 'z';
      }
      pole.a('d', d); d = '';
      for (j = 0; fast > 0.02 && j < 10; j++) {                                                                              // 快了才有的流光
        x = (j % 2 ? 1 : -1) * (5.6 + j * 37 % 5); h = 0.6 + j * 53 % 7; z = 7 + (j * 35.3 + 4000 - v.dist % 93) % 93; m = z + 4 + v.kmh * 0.09;
        c = cx(z) + x * size(z) | 0; d += 'M' + c + high(size(z), h) + c + high(size(z), h + 0.07) + (cx(m) + x * size(m) | 0) + high(size(m), h + 0.05) + 'z';
      }
      rush.a('d', d).fade(fast * 0.8);
    }
    /** 路边起伏的网格，跟着路往后走。左右两边轮流算 */
    function ground(w) {
      for (var d = '', col = ['', '', '', '', ''], z = 7 - v.dist % 7, j, p; z < 61; z += 7) {
        if (z < 3.2) continue;
        var c = cx(z), k = size(z), n = v.dist + z, a = 0.55 + 0.45 * Math.sin(n / 17 + w), b = 0.6 + 0.4 * Math.sin(n / 7.3);
        d += 'M';
        for (j = 0; j < 5; j++) { p = (c + HX[j] * w * k | 0) + high(k, HT[j] * (j % 2 ? a : 1.1 - a * 0.8) * b); d += p; col[j] += p; }
      }
      for (j = 0; j < 5; j++) if (col[j]) d += 'M' + col[j];
      hill[w < 0 ? 0 : 1].a('d', d);
    }
    function bent(w, k) { k = dLim(k, 0, 1) * 2; return k < 0.02 ? '' : 'M' + 70 * w + ' ' + (GY + 118) + 'L' + dNum((70 + 67 * Math.min(1, k)) * w) + ' ' + dNum(GY + 118 - 118 * Math.min(1, k)) + (k > 1 ? 'L' + dNum((137 - 67 * (k - 1)) * w) + ' ' + dNum(GY - 118 * (k - 1)) : ''); }
    function cells1(x, y, k) { return 'M' + x + ' ' + y + 'h' + Math.round(292 * dLim(k, 0.004, 1)); }

    return function (now) {
      v = now; n++;
      var on = v.on ? 1 : 0, pull = dLim(v.load / 100, 0, 1) * on, rev = dLim(v.rpm / R.red, 0, 1.05), i, a;
      fire = dLim(0.18 * rev + 0.5 * pull * (0.35 + 0.65 * rev) + 0.4 * rev * pull, 0, 1);
      /* 弯道：城市往反方向移一点 */
      var c1 = 1 / 83, c2 = 1 / 47, pan = -0.45 * (Math.sin((c1 - c2) * v.dist - 1) / (c1 - c2) - Math.sin((c1 + c2) * v.dist + 1) / (c1 + c2));
      far.go(0, pan, 0);
      if (n % 2) {                                                                                                          // 慢的东西隔一帧动一次
        lit.fade(0.08 * on + 0.92 * fire + 0.25 * v.flash);
        beams[0].go(-16 + 13 * Math.sin(v.t * 0.32)); beams[1].go(17 + 12 * Math.sin(v.t * 0.27 + 2));
        red.fade(Math.pow(0.5 + 0.5 * Math.sin(v.t * 2.6), 3));
        for (a = '', i = 0; i < 9; i++) a += 'M' + Math.round((i % 2 ? 1 : -1) * ((v.t * (22 + i * 5) + i * 371) % 2300 - 1150)) + ' ' + (170 + i * 37 % 150) + 'h' + (8 + i % 3 * 4) + 'v2.4h-' + (8 + i % 3 * 4) + 'z';
        fly.a('d', a);
      } else {
        aura.box.fade(0.3 + 0.7 * fire + v.flash); wash.fade(0.12 + 0.88 * fire); glow.fade(0.36 + 0.64 * fire);
      }

      /* 路 */
      road1 = dRoad(opt, v);
      for (i = 0; i < M; i++) mid[i] = cx(KZ[i]);
      if (n % 2) edge.a('d', strip(-3.52, -3.38) + strip(3.38, 3.52));                                                      // 长线变得慢，轮流画
      else { flow.a('d', strip(-0.35, 0.35)); if (n % 4 === 2) lane.a('d', strip(-3.45, 3.45, 3)); else wash.css('transform', 'skewX(' + Math.round(-Math.atan((cx(21) / 10 - mid[0] / 10) / 460) * 573) / 10 + 'deg)'); }
      marks(); ground(n % 2 ? 1 : -1);

      /* 转速、车速 */
      a = Math.round(dLim(v.rpm / R.most, 0, 1) * N);
      if (a !== was.a) { was.a = a; hide1.a('d', a < N ? dArc(L, Y, 226, A + step * a, B + 1) : ''); dim1.a('d', a < N ? dArc(L, Y, 226, A + step * a + cut / 2, B) : ''); }
      a = Math.round(dLim(v.kmh / K.most, 0, 1) * 540) / 2;
      if (a !== was.b) { was.b = a; hide2.a('d', a < 270 ? dArc(Q, Y, 236, A + a, B + 1) : ''); dim2.a('d', a < 270 ? dArc(Q, Y, 236, A + a, B) : ''); }
      pin.go(toRev(v.rpm)); pin2.go(toKmh(v.kmh));
      halo.box.fade(v.cut ? 0.6 + 0.4 * Math.sin(v.t * 36) : dLim((rev - 0.9) * 5, 0, 0.5) * pull);
      if (n % 2) rpm.say(Math.round(v.rpm / 10) * 10); else kmh.say(Math.round(v.kmh)); gear.say(dGear(v));
      kmh.css('textShadow', shade(v.cut ? 3 + 2 * Math.round(Math.sin(v.t * 47)) : v.flash > 0.1 ? 6 : 1 + Math.round(3 * fire)));
      hex.go(0, 0, 0, 1 + 0.05 * (v.shift ? 1 : 0) + 0.04 * v.flash);
      pop.fade(v.flash * 0.9);

      /* 小屏 */
      v1.say(blow ? (v.boost * 0.014).toFixed(1) + ' bar' : Math.round(v.load) + '%'); b1.a('d', cells1(-738, P1 + 24, (blow ? v.boost * 0.7 : v.load) / 100));
      v2.say(Math.hypot(v.g, v.lat).toFixed(1)); dot.a('cx', dNum(-518 + dLim(v.lat, -1.5, 1.5) * 42)).a('cy', dNum(P2 + dLim(v.g, -1.5, 1.5) * 16));
      v3.say(Math.round(v.peak)); b3.a('d', cells1(446, P1 + 24, v.peak / R.most));
      v4.say((v.dist / 1000).toFixed(2) + ' km'); b4.a('d', cells1(446, P2 + 24, v.dist % 1000 / 1000));
      gas.a('d', bent(1, v.gas)); stop.a('d', bent(-1, v.brake));
      if (n % 20 === 1) { v5.say(Math.round(v.top)); best.say(v.best ? v.best.toFixed(1) + ' s' : '-.-'); clock.say(dClock()); }
      if (D.wide && (v.t >= tick || v.t < tick - 1)) {
        tick = v.t + 0.1; T1.push(v.rpm / R.most); T2.push(v.kmh / K.most); line1.a('d', T1.path(-1112, 800, 288, 120)); line2.a('d', T2.path(824, 800, 288, 120));
        now1.say(Math.round(v.rpm / 10) * 10); now2.say(Math.round(v.kmh));
      }

      /* 换挡灯 */
      a = v.launch ? bulbs : dLim(Math.floor((v.rpm / R.red - 0.58) / 0.42 * bulbs + 0.5), 0, bulbs);
      if (a !== was.c) { was.c = a; lamp.a('d', row(a)); }
      a = v.launch ? '#3dffa8' : 'url(#nnt)'; lamp.a('fill', a).a('stroke', a).fade(v.cut ? 0.55 + 0.45 * Math.sin(v.t * 60) : 1);
    };
  }
};
