/* 流光 */
LOOK.flow = {
  pics: ['flow-bg', 'flow-lit', 'flow-road', 'flow-card', 'flow-chip', 'flow-gem'], fonts: ['Cinzel', 'Oxanium'], tone: '#060608',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, GEM = 548, H = 552, F = 560, EYE = 4.2, CZ = 'Cinzel', OX = 'Oxanium', blow = E.turbo || E.blower, OUT = D.wide ? 1330 : 810, i, j;
    var CREAM = '#fff4dc', GOLD = '#e8cb95', SOFT = '#cdbb98', RED = '#ff8270', IN = 245, END = 715;
    function word(x, y, t, z, f, at, font) { return '<text x="' + x + '" y="' + y + '" text-anchor="' + (at || 'middle') + '" font-family="' + (font || 'H') + '" font-weight="700" font-size="' + z + '" fill="' + f + '">' + t + '</text>'; }
    function into(g, tag, at) { var n = new Node1(document.createElementNS(D_NS, tag)); for (var k in at) n.a(k, at[k]); g.el.appendChild(n.el); return n; }
    function grad(id, x1, y1, x2, y2, stops) { return '<linearGradient id="fw' + id + '" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '" stop-opacity="' + s[2] + '"/>'; }).join('') + '</linearGradient>'; }
    /** 大弧线：两边的刻度都在上面；光流在它上面 160 的地方 */
    function arc(x) { return -2300 + Math.sqrt(3010 * 3010 - x * x); }
    /** 弧线上的一点，再往下挪 off */
    function on(x, off) { var y = arc(x); return dPt([x + x / 3010 * off, y + (y + 2300) / 3010 * off]); }
    function along(a, b) { return 'M' + on(a, 0) + 'A3010 3010 0 0 0 ' + on(b, 0); }

    /* ---- 底：缎子、踩下去才亮的光、路边的柔光 ---- */
    D.pic('flow-bg', 0, 500);
    var lit = D.part('flow-lit', 0, 500, 175, 62.5, 8), wash = D.part('flow-road', 0, H - 8, 205, 0, 4).css('transformOrigin', '820px 448px');

    /* ---- 路。坐标放大十倍取整 ---- */
    var road = D.svg(-820, H - 20, 1640, 680, 1), G = road.add('');
    G.a('transform', 'scale(.1)');
    road.add(grad('r', 0, 5600, 0, 11800, [[0, '#0b0a0b', 0], [0.12, '#0a090a', 0.6], [0.5, '#09080a', 0.72], [1, '#060608', 0]])
      + grad('e', 0, 5600, 0, 11800, [[0, '#ffe9c0', 0], [0.08, '#ffe9c0', 0.95], [0.35, '#f1d29a', 0.95], [0.68, '#d9b273', 0.7], [1, '#b08a52', 0]])
      + grad('t', 0, 5600, 0, 11800, [[0, GOLD, 0], [0.1, GOLD, 0.5], [0.5, '#c79f66', 0.3], [0.8, '#a27c48', 0.08], [1, '#a27c48', 0]])
      + grad('d', 0, 5600, 0, 11400, [[0, CREAM, 0], [0.12, CREAM, 0.75], [0.5, '#f7e3ba', 0.85], [0.8, '#e8cb95', 0.45], [1, GOLD, 0]]));
    var lane = into(G, 'path', {fill: 'url(#fwr)'}), glow = into(G, 'g'), thread = into(glow, 'path', {fill: 'none', stroke: 'url(#fwt)', 'stroke-width': 13});
    var edge = into(glow, 'path', {fill: 'url(#fwe)', stroke: 'url(#fwe)', 'stroke-width': 70, 'stroke-opacity': 0.16}), dash = into(glow, 'path', {fill: 'url(#fwd)', stroke: 'url(#fwd)', 'stroke-width': 30, 'stroke-opacity': 0.14});
    var NEAR = 3.74, KZ = [NEAR, 5, 7, 10, 15, 23, 36, 60], aim = 0, M = KZ.length, KK = [], KY = [], mid = [], opt = {x: 0, y: H, f: F, eye: EYE, near: NEAR, far: 100};
    for (i = 0; i < M; i++) { KK[i] = F / KZ[i] * 10; KY[i] = ' ' + Math.round((H + EYE * F / KZ[i]) * 10) + ' '; }

    /* ---- 光流：每边六根线。正弦的底子先算好，每一帧只做乘法 ---- */
    var SEG = D.wide ? 14 : 9, D0 = 74, DX = (OUT - D0) / SEG, K1 = Math.PI * 2 / 450, K2 = Math.PI * 2 / 246, N = 6, W = [], XS = [], sea = D.svg(-OUT - 20, 260, OUT * 2 + 40, 420, 1), S = sea.add('');
    S.a('transform', 'scale(.1)');
    function swell(d) { return 1 - Math.exp(-d * d / 52900); }
    for (i = 0; i < N; i++) W.push({a: 1 - i * 0.13, b: 0.34 + 0.06 * i, o1: i * 0.27, o2: i * 0.54, s1: [], c1: [], s2: [], c2: []});
    for (j = 0; j <= SEG; j++) {
      var d0 = D0 + DX * j, s0 = Math.sqrt(3010 * 3010 - d0 * d0);
      XS.push({y: (arc(d0) - 160) * 10, k: -d0 / s0 * DX / 3 * 10, e: swell(d0) * 10, ek: Math.exp(-d0 * d0 / 52900) * 2 * d0 / 52900 * DX / 3 * 10, at: [-1, 1].map(function (w) { return ' ' + Math.round(w * d0 * 10) + ' '; }), fore: [-1, 1].map(function (w) { return ' ' + Math.round(w * (d0 - DX / 3) * 10) + ' '; }), aft: [-1, 1].map(function (w) { return ' ' + Math.round(w * (d0 + DX / 3) * 10) + ' '; })});
      W.forEach(function (w) { w.s1.push(Math.sin(K1 * d0 + w.o1)); w.c1.push(Math.cos(K1 * d0 + w.o1)); w.s2.push(Math.sin(K2 * d0 + w.o2)); w.c2.push(Math.cos(K2 * d0 + w.o2)); });
    }
    var far = OUT * 10, FADE = D.wide ? [[0, GOLD, 0], [0.16, GOLD, 0.75]] : [[0, GOLD, 0.6]];
    function band(id, a) { return grad(id, -far, 0, far, 0, FADE.map(function (s) { return [s[0], s[1], s[2] * a]; }).concat([[0.36, CREAM, a], [0.45, CREAM, a * 0.75], [0.49, CREAM, 0], [0.51, CREAM, 0], [0.55, CREAM, a * 0.75], [0.64, CREAM, a]], FADE.slice().reverse().map(function (s) { return [1 - s[0], s[1], s[2] * a]; }))); }
    sea.add(band('m', 1) + band('g', 0.16) + band('f', 0.55) + band('s', 0.13));
    var silk = [0, 1].map(function () { return into(S, 'path', {fill: 'url(#fws)'}); }), fine = [0, 1].map(function () { return into(S, 'path', {fill: 'none', stroke: 'url(#fwf)', 'stroke-width': 13}); });
    var haze = into(S, 'path', {fill: 'none', stroke: 'url(#fwg)', 'stroke-width': 170}), main = into(S, 'path', {fill: 'none', stroke: 'url(#fwm)', 'stroke-width': 32});
    var dust = into(S, 'path', {fill: 'none', stroke: '#ffe6b8', 'stroke-width': 34, 'stroke-linecap': 'round'}), motes = into(S, 'path', {fill: 'none', stroke: '#ffe6b8', 'stroke-opacity': 0.6, 'stroke-width': 20, 'stroke-linecap': 'round'});
    /** 一根线。z 0 左 1 右；back = 倒着走，拿来围成一片 */
    function wave(l, z, A, p, q, back) {
      var w = W[l], cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q), a = w.a, b = w.b, ka = a * K1 * DX / 3, kb = b * K2 * DX / 3, d = '', n, x, y, k, u, c = back ? 'aft' : 'fore';
      for (n = 0; n <= SEG; n++) {
        j = back ? SEG - n : n; x = XS[j];
        u = a * (w.s1[j] * cp - w.c1[j] * sp) + b * (w.s2[j] * cq - w.c2[j] * sq);
        y = x.y - A * x.e * u;
        k = x.k - A * (x.ek * u + x.e * (ka * (w.c1[j] * cp + w.s1[j] * sp) + kb * (w.c2[j] * cq + w.s2[j] * sq)));
        if (n) d += 'S' + x[c][z] + (y + (back ? k : -k) | 0) + x.at[z] + (y | 0); else d = (back ? 'L' : 'M') + x.at[z] + (y | 0) + 'C' + x[back ? 'fore' : 'aft'][z] + (y + (back ? -k : k) | 0) + x[back ? 'fore' : 'aft'][z] + (y + (back ? -k : k) | 0) + x.at[z] + (y | 0);
      }
      return d;
    }
    /** 最亮那根线在离正中 d 的地方有多高 */
    function crest(d, A, p, q) { return arc(d) - 160 - A * swell(d) * (Math.sin(K1 * d - p) + 0.34 * Math.sin(K2 * d - q)); }

    /* ---- 刻度 ---- */
    var base = D.svg(-1400, 0, 2800, 1000), red = dLim(R.red / R.most, 0, 1), skip = K.n > 8 ? 2 : 1;
    function atRev(v) { return -END + (END - IN) * dLim(v / R.most, 0, 1); }
    function atKmh(v) { return IN + (END - IN) * dLim(v / K.most, 0, 1); }
    function ticks(a, b, n, big, up) { return dRun(n + 1, function (i) { var x = a + (b - a) * i / n; return big && i % big === 0 ? '' : 'M' + on(x, 0) + 'L' + on(x, -up); }); }
    base.add(grad('a', -1400, 0, 1400, 0, [[0, GOLD, 0], [0.2, GOLD, 0.35], [0.4, GOLD, 0.6], [0.6, GOLD, 0.6], [0.8, GOLD, 0.35], [1, GOLD, 0]])
      + '<path d="' + along(-1400, -END) + along(-END, -IN) + along(IN, END) + along(END, 1400) + '" fill="none" stroke="url(#fwa)" stroke-width="2.4"/><path d="' + along(-END, -IN) + along(IN, END) + '" fill="none" stroke="#1d1812" stroke-opacity=".8" stroke-width="9"/><path d="' + along(-END + (END - IN) * red, -IN) + '" fill="none" stroke="#c4473a" stroke-width="6"/>'
      + '<path d="' + ticks(-END, -IN, R.n * 5, 5, 11) + ticks(IN, END, K.n * (K.n > 9 ? 2 : 4), K.n > 9 ? 2 : 4, 11) + '" stroke="' + SOFT + '" stroke-opacity=".6" stroke-width="1.8"/><path d="' + ticks(-END, -IN, R.n, 0, 20) + ticks(IN, END, K.n, 0, 20) + '" stroke="' + CREAM + '" stroke-width="3"/>'
      + dRun(R.n + 1, function (i) { var p = on(atRev(i * R.each), 42).split(' '); return word(p[0], p[1], R.say(i), 31, i * R.each >= R.red ? RED : CREAM, 0, CZ); }) + dRun(K.n + 1, function (i) { var p = on(atKmh(i * K.each), 40).split(' '); return i % skip ? '' : word(p[0], p[1], K.say(i), 28, CREAM, 0, CZ); })
      + word(-744, 714, '×' + R.by, 26, SOFT, 'start', OX) + word(744, 714, 'km/h', 26, SOFT, 'end', OX));

    /* ---- 上面一条 ---- */
    var LIP = 'M-1400 62H-400C-330 62 -330 104 -260 104H260C330 104 330 62 400 62H1400';
    base.add(grad('u', 0, 0, 0, 104, [[0, '#0b0a0c', 0.96], [1, '#1b1815', 0.9]]) + grad('l', -900, 0, 900, 0, [[0, GOLD, 0.1], [0.3, GOLD, 0.7], [0.5, CREAM, 1], [0.7, GOLD, 0.7], [1, GOLD, 0.1]])
      + '<path d="' + LIP + 'V-10H-1400z" fill="url(#fwu)"/><path d="' + LIP + '" fill="none" stroke="url(#fwl)" stroke-width="10" stroke-opacity=".14"/><path d="' + LIP + '" fill="none" stroke="url(#fwl)" stroke-width="2"/>'
      + word(0, 46, E.name, 34, CREAM) + word(0, 85, E.brief, 26, SOFT) + word(-744, 42, '用时', 27, SOFT, 'start'));
    /** 字旁边一根细线，头上一颗小菱形 */
    function rule(a, b, y) { var w = b > a ? 1 : -1; return '<path d="M' + a + ' ' + y + 'H' + (b - 9 * w) + '" stroke="' + GOLD + '" stroke-opacity=".5" stroke-width="1.6"/><path d="M' + (b - 8) + ' ' + y + 'l8 -6l8 6l-8 6z" fill="' + GOLD + '"/>'; }
    base.add(word(-744, 162, '转速', 28, SOFT, 'start') + rule(-672, -396, 152) + word(-744, 318, 'r/min', 28, SOFT, 'start', OX) + word(-526, 318, '峰值', 27, SOFT, 'end')
      + word(744, 162, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 28, SOFT, 'end') + rule(672, 396, 152) + word(744, 318, blow ? 'bar' : '%', 28, SOFT, 'end', OX) + word(396, 318, '里程', 27, SOFT, 'start') + word(574, 318, 'km', 27, SOFT, 'start', OX));

    /* ---- 玻璃卡片、挡位牌 ---- */
    var CY = 850, chips = [-565, 565].concat(D.wide ? [-960, 960] : []);
    D.div(-206, 146, 412, 312, 'border-radius:34px;box-shadow:0 24px 60px 10px rgba(0,0,0,.6)'); D.pic('flow-card', 0, 302);
    chips.forEach(function (x) { D.div(x - 174, CY - 80, 348, 160, 'border-radius:26px;box-shadow:0 16px 44px 6px rgba(0,0,0,.6)'); D.pic('flow-chip', x, CY); });
    var ember = D.svg(-190, GEM - 190, 380, 380, 1);
    ember.add('<radialGradient id="fwb"><stop offset=".48" stop-color="#ffe2ac" stop-opacity=".75"/><stop offset=".62" stop-color="#e6b46c" stop-opacity=".3"/><stop offset="1" stop-color="#c08a44" stop-opacity="0"/></radialGradient><circle cx="0" cy="' + GEM + '" r="188" fill="url(#fwb)"/>');
    D.div(-96, GEM - 96, 192, 192, 'border-radius:50%;box-shadow:0 14px 34px 8px rgba(0,0,0,.75)');
    var gem = D.part('flow-gem', 0, GEM, 104, 104), spark = D.svg(-200, GEM - 200, 400, 400, 1);
    spark.add('<path d="' + dRun(22, function (i) { var a = i * 360 / 22 + i * 37 % 11, r = 108 + i * 53 % 24, l = 10 + i * 29 % 26; return 'M' + dPt(dAt(0, GEM, r, a)) + 'L' + dPt(dAt(0, GEM, r + l, a)); }) + '" stroke="#ffe9c0" stroke-width="3" stroke-linecap="round"/><circle cx="0" cy="' + GEM + '" r="106" fill="none" stroke="#ffd48c" stroke-opacity=".35" stroke-width="12"/>');
    /* 刹车、油门：贴着挡位牌的两道弧 */
    base.add('<g fill="none" stroke="#1b1610" stroke-width="9" stroke-linecap="round"><path d="' + dArc(0, GEM, 119, 228, 312) + dArc(0, GEM, 119, 132, 48) + '"/></g>' + word(-134, 624, '刹车', 26, SOFT, 'end') + word(134, 624, '油门', 26, SOFT, 'start'));

    /* ---- 会变的字和线 ---- */
    var hud = D.svg(-1180, 0, 2360, 1000, 1);
    hud.add(grad('n', 0, 214, 0, 352, [[0, '#fffaf0', 1], [0.55, '#fbeccb', 1], [1, '#e2c288', 1]]) + grad('q', 0, 196, 0, 276, [[0, '#fffaf0', 1], [0.5, '#fbeccb', 1], [1, '#e2c288', 1]])
      + [[-668, 0], [668, 1]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + CY + '" r="54" fill="#0b0a0b" fill-opacity=".6" stroke="' + GOLD + '" stroke-opacity=".45" stroke-width="1.6"/>' + (p[1] ? '<circle cx="668" cy="' + CY + '" r="45" fill="none" stroke="#2a231a" stroke-width="8"/>' : '<circle cx="-668" cy="' + CY + '" r="27" fill="none" stroke="' + GOLD + '" stroke-opacity=".28" stroke-width="1.4"/><path d="M-720 ' + CY + 'h104M-668 ' + (CY - 52) + 'v104" stroke="' + GOLD + '" stroke-opacity=".28" stroke-width="1.4"/>'); }).join('')
      + word(-594, 832, 'G 值', 27, SOFT, 'start') + word(-594, 900, '最大', 27, SOFT, 'start') + word(408, 832, '零百', 27, SOFT, 'start') + word(408, 900, '极速', 27, SOFT, 'start') + '<path d="M-594 855H-410M408 855H592" stroke="' + GOLD + '" stroke-opacity=".25" stroke-width="1.4"/>' + word(592, 836, 's', 27, SOFT, 'end', OX) + word(668, CY + 11, '100', 32, CREAM, 0, CZ) + word(0, 194, '车速', 28, SOFT) + word(0, 404, 'km/h', 30, SOFT, 0, OX));
    function num(x, y, z, at, font, f) { return hud.el('text', {x: x, y: y, 'text-anchor': at || 'middle', 'font-family': font || CZ, 'font-size': z, fill: f || CREAM}); }
    /** 每个字占一样宽，数字变的时候不左右晃。side -1 靠左 0 居中 1 靠右 */
    function cells(n, s, x, w, side) { s = String(s); if (n.long !== s.length) { n.long = s.length; n.a('x', dRun(s.length, function (i) { return (i ? ' ' : '') + dNum(side < 0 ? x + (i + 0.5) * w : side ? x - (s.length - i - 0.5) * w : x + (i - (s.length - 1) / 2) * w); })); } return n.say(s); }
    var kmh = num(0, 352, 192, 0, 0, 'url(#fwn)'), rpm = num(0, 276, 116, 0, 0, 'url(#fwq)'), push = num(744, 276, 116, 'end', 0, 'url(#fwq)'), peak = num(-396, 319, 36, 'end'), way = num(566, 319, 36, 'end'), run = num(-672, 43, 33, 'start'), clock = num(744, 43, 33, 'end');
    var gN = num(-410, 836, 40, 'end'), gMax = num(-410, 904, 40, 'end'), best = num(570, 836, 40, 'end'), fast = num(592, 904, 40, 'end');
    var fill = hud.el('path', {fill: 'none', stroke: '#fff0cf', 'stroke-width': 5, 'stroke-linecap': 'round'}), aura = hud.el('path', {fill: 'none', stroke: GOLD, 'stroke-width': 20, 'stroke-opacity': 0.22, 'stroke-linecap': 'round'});
    var drop = hud.el('path', {fill: CREAM, stroke: GOLD, 'stroke-width': 8, 'stroke-opacity': 0.22}), stop = hud.el('path', {fill: 'none', stroke: RED, 'stroke-width': 8, 'stroke-linecap': 'round'}), gas = hud.el('path', {fill: 'none', stroke: '#ffe9c0', 'stroke-width': 8, 'stroke-linecap': 'round'});
    var dot = hud.el('circle', {r: 8, fill: CREAM, stroke: '#b98e50', 'stroke-width': 3}), loop = hud.el('path', {fill: 'none', stroke: '#ffe9c0', 'stroke-width': 8});
    var gear = D.svg(-80, GEM - 80, 160, 160, 1).el('text', {x: 0, y: GEM + 32, 'text-anchor': 'middle', 'font-family': CZ, 'font-size': 92, fill: '#fff6e2'});
    /** 骑在光流上的亮点 */
    function pearl(id) {
      var s = D.svg(-46, -46, 92, 92, 1);
      s.add('<radialGradient id="fwp' + id + '"><stop offset="0" stop-color="#fff6df"/><stop offset=".2" stop-color="#ffdf9f" stop-opacity=".7"/><stop offset="1" stop-color="#e0a850" stop-opacity="0"/></radialGradient><circle r="44" fill="url(#fwp' + id + ')"/><circle r="11" fill="#fffaf0" stroke="#c89a58" stroke-width="3"/>');
      return s;
    }
    var one = pearl(1), bead = one.box, bead2 = pearl(2).box, hot = one.add('<radialGradient id="fwh"><stop offset=".1" stop-color="#ff7a5c" stop-opacity=".95"/><stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/></radialGradient><circle r="58" fill="url(#fwh)"/>');

    /* 宽屏两边再各放一块，看转速和车速怎么走 */
    var T1 = dTrace(64), T2 = dTrace(64), tick = 0, line1, line2, now1, now2;
    if (D.wide) {
      hud.add([-1, 1].map(function (s) { return '<path d="M' + (s * 960 - 150) + ' 838h300M' + (s * 960 - 150) + ' 873h300M' + (s * 960 - 150) + ' 908h300" stroke="' + GOLD + '" stroke-opacity=".2" stroke-width="1.4"/>' + word(s * 960 - 150, 816, s > 0 ? '车速' : '转速', 27, SOFT, 'start'); }).join(''));
      line1 = hud.el('path', {fill: 'none', stroke: '#ffe9c0', 'stroke-width': 3}); line2 = hud.el('path', {fill: 'none', stroke: '#ffe9c0', 'stroke-width': 3}); now1 = num(-810, 818, 36, 'end'); now2 = num(1110, 818, 36, 'end');
    }

    /* ---- 每一帧 ---- */
    var road1, v, n = 0, fire = 0, A1 = 15, A2 = 15, p1 = 0, q1 = 1, p2 = 2, q2 = 0.4, drift = 0, most = 0, was = {};
    /** 路中间在哪。镜头跟着弯转一点（aim），路的远头就一直在挡位牌后面 */
    function cx(z) { return road1.at(0, z)[0] * 10 - aim * (1 - NEAR / z); }
    function high(z) { return ' ' + ((H + EYE * F / z) * 10 | 0) + ' '; }
    function strip(a, b, by) { for (var i = 0, s = 'M', e = ''; i < M; i += by || 1) { s += (mid[i] + a * KK[i] | 0) + KY[i]; e = (mid[i] + b * KK[i] | 0) + KY[i] + e; } return s + e + 'z'; }
    function trail(a) { for (var i = 0, s = 'M'; i < M; i++) s += (mid[i] + a * KK[i] | 0) + KY[i]; return s; }
    function slab(x, w, z, z2) {
      if (z2 < NEAR + 0.2) return '';
      z = Math.max(NEAR, z);
      var c = cx(z), k = F / z * 10, e = cx(z2), m = F / z2 * 10, y = high(z), y2 = high(z2);
      return 'M' + (c + (x - w) * k | 0) + y + (e + (x - w) * m | 0) + y2 + (e + (x + w) * m | 0) + y2 + (c + (x + w) * k | 0) + y + 'z';
    }

    /** 路边的一道光，两头尖 */
    function ray(x, w, z, z2) {
      if (z2 < NEAR + 0.4) return '';
      z = Math.max(NEAR, z);
      var a = (z + z2) / 2, c = cx(a), k = F / a * 10;
      return 'M' + (cx(z) + x * F / z * 10 | 0) + high(z) + (c + (x - w) * k | 0) + high(a) + (cx(z2) + x * F / z2 * 10 | 0) + high(z2) + (c + (x + w) * k | 0) + high(a) + 'z';
    }

    return function (now) {
      v = now; n++;
      var live = v.on ? 1 : 0, dt = Math.min(0.1, v.dt || 0.016), pull = dLim(v.load / 100, 0, 1) * live, rev = dLim(v.rpm / R.red, 0, 1.05), go = dLim(v.kmh / K.most, 0, 1), a, b, d, x, y, z, k;
      fire = dLim(0.16 * rev + 0.5 * pull * (0.35 + 0.65 * rev) + 0.4 * rev * pull, 0, 1);
      if (n % 2) { lit.fade(0.05 * live + 0.72 * fire + 0.15 * v.flash); ember.box.fade((0.18 + 0.7 * fire) * live + 0.4 * v.flash + (v.launch ? 0.35 + 0.35 * Math.sin(v.t * 14) : 0)); } else { wash.fade(0.16 + 0.84 * fire); glow.fade(0.36 + 0.64 * fire); S.fade(live * (0.5 + 0.5 * fire) + 0.3 * (1 - live)); }

      /* 路 */
      road1 = dRoad(opt, v); aim = 0; aim = cx(45) / (1 - NEAR / 45);
      for (i = 0; i < M; i++) mid[i] = cx(KZ[i]);
      if (n % 2) edge.a('d', strip(-3.54, -3.44) + strip(3.44, 3.54)); else if (n % 4) lane.a('d', strip(-3.45, 3.45, 3)); else thread.a('d', trail(-3.95) + trail(3.95) + trail(-4.4) + trail(4.4));
      for (d = '', z = 9 - v.dist % 9; z < 66; z += 9) d += slab(0, 0.055, z, z + 3.6);
      for (k = 0; k < 2; k++) for (z = (k ? 31 : 13) - v.dist * 1.3 % 36; z < 80; z += 36) d += ray(k ? 3.49 : -3.49, 0.13, z, z + 4 + 12 * fire);          // 路边往前跑的亮段
      dash.a('d', d);
      if (n % 2) wash.css('transform', 'skewX(' + Math.round(-Math.atan((cx(20) / 10 - mid[0] / 10) / 440) * 573) / 10 + 'deg)');

      /* 光流：越使劲浪越高、走得越快 */
      a = 13 + 12 * rev + 58 * rev * (0.3 + 0.7 * pull); A1 += (a * live - A1) * Math.min(1, dt * 7);
      b = 13 + 46 * Math.sqrt(go) + 16 * pull; A2 += (b * live - A2) * Math.min(1, dt * 7);
      p1 += dt * (0.6 + 4.4 * rev + 2 * pull) * live; q1 += dt * (0.9 + 6.5 * rev + 3 * pull) * live; p2 += dt * (0.6 + 6 * go + 1.6 * pull) * live; q2 += dt * (0.9 + 9 * go + 2.4 * pull) * live;
      k = [wave(0, 0, A1, p1, q1), wave(0, 1, A2, p2, q2)]; d = k[0] + k[1];
      main.a('d', d); if (n % 2) haze.a('d', d);
      a = n % 2; b = a ? A2 : A1; x = a ? p2 : p1; y = a ? q2 : q1;
      for (d = '', i = 1; i < N; i++) d += wave(i, a, b, x, y);
      fine[a].a('d', d); silk[a].a('d', k[a] + wave(N - 1, a, b, x, y, 1) + 'z');
      /* 金粉顺着光往外飘 */
      drift += dt * (10 + 130 * fire) * live;
      if (n % 2) {
        for (d = '', a = '', i = 0; i < 18; i++) { k = (i * 211 + drift * (0.6 + i % 5 * 0.22)) % (OUT - 90); x = (i % 2 ? 1 : -1) * (90 + k); y = arc(Math.min(1390, 90 + k)) - 160 + (i * 83 % 190 - 95) * (0.4 + fire * 0.7) + 14 * Math.sin(v.t * 0.7 + i * 2); b = 'M' + (x * 10 | 0) + ' ' + (y * 10 | 0) + 'h1'; if (i % 3) a += b; else d += b; }
        dust.a('d', d); motes.a('d', a);
      } else { dust.fade(0.25 + 0.75 * fire); motes.fade(0.3 + 0.7 * fire); }

      /* 刻度上的两个亮点 */
      a = atRev(v.rpm); b = crest(-a, A1, p1, q1); x = atKmh(v.kmh); y = crest(x, A2, p2, q2);
      bead.go(0, a, b); bead2.go(0, x, y); hot.fade(v.cut ? 0.65 + 0.35 * Math.sin(v.t * 38) : dLim((rev - 0.95) * 10, 0, 0.5) * pull);
      drop.a('d', [[a, b], [x, y]].map(function (p) { var g = arc(p[0]), h = dNum(p[0]); return 'M' + dNum(p[0] - 0.9) + ' ' + dNum(g) + 'V' + dNum(p[1] + 11) + 'h1.8V' + dNum(g) + 'zM' + h + ' ' + dNum(g - 9) + 'l7 9l-7 9l-7 -9z'; }).join(''));
      d = (v.rpm > 1 ? along(-END, a) : '') + (v.kmh > 0.5 ? along(IN, x) : ''); fill.a('d', d); if (n % 2) aura.a('d', d);

      /* 字 */
      if (n % 2) cells(kmh, Math.round(v.kmh), 0, 116, 0); else cells(rpm, Math.round(v.rpm / 10) * 10, -742, 70, -1); gear.say(dGear(v));
      if (n % 2) push.say(blow ? (v.boost * 0.014).toFixed(1) : Math.round(v.load));
      a = v.shift ? 1.07 : 1 + 0.05 * v.flash; gem.go(0, 0, 0, v.launch ? 1.03 + 0.03 * Math.sin(v.t * 14) : a);
      spark.box.fade(v.flash); if (v.flash > 0.02) spark.box.go(12 * (1 - v.flash), 0, 0, 1 + 0.45 * (1 - v.flash));
      a = Math.round(84 * dLim(v.gas, 0, 1)); if (a !== was.a) { was.a = a; gas.a('d', a ? dArc(0, GEM, 119, 132, 132 - a) : ''); }
      a = Math.round(84 * dLim(v.brake, 0, 1)); if (a !== was.b) { was.b = a; stop.a('d', a ? dArc(0, GEM, 119, 228, 228 + a) : ''); }
      dot.a('cx', dNum(-668 + dLim(v.lat, -1.5, 1.5) * 29)).a('cy', dNum(CY + dLim(v.g, -1.5, 1.5) * 29));
      if (n % 3 === 0) {
        a = Math.hypot(v.g, v.lat); if (v.run < 0.2) most = 0; most = Math.max(most, a); gN.say(a.toFixed(1)); gMax.say(most.toFixed(1)); peak.say(Math.round(v.peak)); way.say((v.dist / 1000).toFixed(2));
        a = Math.round(dLim(v.kmh / 100, 0, 1) * 119.9) * 2.999; if (a !== was.c) { was.c = a; loop.a('d', a ? dArc(668, CY, 45, 0, a) : ''); }
      }
      if (n % 20 === 1) { best.say(v.best ? v.best.toFixed(1) : '-.-'); fast.say(Math.round(v.top)); run.say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2)); clock.say(dClock()); }
      if (D.wide && (v.t >= tick || v.t < tick - 1)) {
        tick = v.t + 0.1; T1.push(v.rpm / R.most); T2.push(v.kmh / K.most); line1.a('d', T1.path(-1110, 834, 300, 76)); line2.a('d', T2.path(810, 834, 300, 76));
        now1.say(Math.round(v.rpm / 10) * 10); now2.say(Math.round(v.kmh));
      }
    };
  }
};
