/* 越野拉力 */
LOOK.rally = {
  pics: ['rally-bg', 'rally-dash', 'rally-pine', 'rally-birch', 'rally-bush', 'rally-grit', 'rally-beam', 'rally-hub', 'rally-needle'], fonts: ['Chakra'], tone: '#0b0e0e',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, GX = 474, GY = 498, HOR = 445, F = 700, A = -135, B = 135, blow = E.turbo || E.blower;
    var GREEN = '#3fd68c', AMBER = '#ffb52e', RED = '#ff4a30', LAMP = '#ffe7bd', INK = '#f4f0e4', DIM = '#a3aca4';
    var rev = function (v) { return A + (B - A) * dLim(v / R.most, 0, 1.01); }, spd = function (v) { return A + (B - A) * dLim(v / K.most, 0, 1.01); };
    /* 一张固定的随机数表：同一个编号永远是同一个数 */
    var RND = [], i, seed = 7;
    for (i = 0; i < 512; i++) { seed = seed * 16807 % 2147483647; RND.push(seed / 2147483647); }
    var rnd = function (n) { return RND[n & 511]; };
    var word = function (x, y, t, z, f, o) { return '<text x="' + x + '" y="' + y + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (o && o.to || 'middle') + '" font-family="' + (o && o.font || 'H') + '" font-weight="' + (o && o.font ? 400 : 700) + '">' + t + '</text>'; };

    /* ---- 窗外：全装在一个框里，跟着车身一起俯仰、侧倾 ---- */
    var out = D.div(0, 0, 0, 0, 'transform-origin:0px 470px;will-change:transform');
    var into = function (n) { var b = n.box || n; b.css('position', 'absolute').css('maxWidth', 'none'); out.el.appendChild(b.el); return n; };
    var far = into(D.part('rally-bg', 0, 500, 1400, 500, 1.05));
    /* 路：坐标都乘 2 取整，字短、画得快 */
    var road = into(D.svg(-600, 436, 1200, 384, 1)), fade = function (id, stops) { return '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="890" x2="0" y2="1700">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '" stop-opacity="' + s[2] + '"/>'; }).join('') + '</linearGradient>'; };
    road.add('<defs>' + fade('rally-r', [[0, '#5c5646', 0], [0.03, '#5c5444', 0], [0.075, '#6b604c', 0.85], [0.13, '#93846a', 1], [0.34, '#d2bd95', 1], [0.58, '#c3ad84', 1], [0.82, '#6c5d46', 1], [1, '#251f17', 1]])
      + fade('rally-s', [[0, '#fff', 0], [0.06, '#d8c8a6', 0.5], [0.3, '#fff2d6', 1], [0.62, '#eadbb8', 1], [1, '#4d4434', 1]]) + fade('rally-t', [[0, '#c9bd7c', 0], [0.08, '#8d8450', 0.8], [0.34, '#cfc382', 1], [0.7, '#7d7448', 1], [1, '#1d1b10', 1]]) + '</defs>');
    var half = road.el('g', {transform: 'scale(.5)'}), path = function (o) { var n = new Node1(document.createElementNS(D_NS, 'path')); for (var k in o) n.a(k, o[k]); half.el.appendChild(n.el); return n; };
    var side = path({fill: '#17160d', 'fill-opacity': 0.5}), base = path({fill: 'url(#rally-r)'}), rut = path({fill: '#241b0f', 'fill-opacity': 0.30}), rut2 = path({fill: '#1a130a', 'fill-opacity': 0.34}), ridge = path({fill: 'url(#rally-s)', 'fill-opacity': 0.24}),
      line = function (w, o) { return path({fill: 'none', stroke: o ? '#120d06' : 'url(#rally-s)', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-opacity': o || 1}); },
      gray = line(11, 0.5), peb1 = line(4), peb2 = line(9), blade = path({fill: 'url(#rally-t)'}), sign = path({fill: '#f2ead6'}), mark = path({fill: '#d8321e'});
    /* 砂石：同一张图两层，轮流放大、轮流淡出，看着就是路面往后走 */
    var grit = [0, 1].map(function () { return into(D.part('rally-grit', 0, HOR, 200, 0, 2)); });

    /* 路边的树：每个元素管自己那几棵，走过去了就搬到前面去 */
    var GAP = 7, N = 14, trees = [];
    'bpbpwpbpbpwpbp'.split('').forEach(function (k, i) {
      var name = {b: 'rally-birch', p: 'rally-pine', w: 'rally-bush'}[k], at = {b: [70, 544], p: [90, 544], w: [105, 92]}[k];
      trees.push({n: into(D.part(name, 0, 0, at[0], at[1])), side: i % 2 ? 1 : -1, low: k === 'w', id: -1});
    });
    var haze = into(D.part('rally-beam', 0, 452, 120, 50, 4.4)), motes = into(D.svg(-420, 180, 840, 620, 1)), mote = motes.el('path', {fill: 'none', stroke: '#ffeec8', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-opacity': 0.4});
    haze.css('zIndex', 200000); motes.box.css('zIndex', 200001);

    /* 灯不够亮时盖在地上的夜色；回火时从车后照过来的一下 */
    var night = into(D.div(-1400, 200, 2800, 700, 'background:linear-gradient(rgba(5,9,10,0) 8%,rgba(5,9,10,.9) 42%);will-change:opacity')), fire = into(D.svg(-620, 420, 1240, 480));
    fire.add('<defs><radialGradient id="rally-f"><stop offset="0" stop-color="#ffc08a" stop-opacity=".6"/><stop offset=".55" stop-color="#ff9a5a" stop-opacity=".2"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient></defs><ellipse cx="0" cy="850" rx="400" ry="150" fill="url(#rally-f)"/>');
    night.css('zIndex', 200002); fire.box.css('zIndex', 200003).css('willChange', 'opacity');

    /* ---- 仪表台 ---- */
    D.div(-1400, 0, 2800, 190, 'background:linear-gradient(rgba(4,7,9,.8),rgba(4,7,9,0))');
    D.div(-1400, -600, 2800, 602, 'background:linear-gradient(#0b0e0e 60%,#191e1e)');                 // 窄屏上下露出来的地方：车顶和台面往下
    D.div(-1400, 998, 2800, 600, 'background:linear-gradient(#101315,#0b0e0e 30%)');
    D.pic('rally-dash', 0, 500);
    /* 转速：刻度后面一圈光，绿、黄、红三段 */
    var y1 = Math.round(R.red * 0.66 / R.each) * R.each, zone = [[0, y1, GREEN], [y1, R.red, AMBER], [R.red, R.most * 1.01, RED]];
    var L = D.svg(-GX - 226, GY - 226, 452, 452, 1), Q = D.svg(GX - 226, GY - 226, 452, 452, 1);
    var cone = function (id, x, col) { return '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + x + '" cy="' + GY + '" r="207"><stop offset=".5" stop-color="' + col + '" stop-opacity="0"/><stop offset=".86" stop-color="' + col + '" stop-opacity=".20"/><stop offset="1" stop-color="' + col + '" stop-opacity=".62"/></radialGradient>'; };
    L.add('<defs>' + cone('rally-g', -GX, GREEN) + cone('rally-a', -GX, AMBER) + cone('rally-d', -GX, RED) + '</defs>');
    Q.add('<defs>' + cone('rally-w', GX, LAMP) + '</defs>');
    var fan = zone.map(function (z, i) { return L.el('path', {fill: 'url(#rally-' + 'gad'[i] + ')'}); }), arc = zone.map(function (z) { return L.el('path', {fill: z[2], stroke: z[2], 'stroke-width': 9, 'stroke-opacity': 0.28}); });
    var fan2 = Q.el('path', {fill: 'url(#rally-w)'}), arc2 = Q.el('path', {fill: LAMP, stroke: LAMP, 'stroke-width': 9, 'stroke-opacity': 0.24});
    var limit = L.el('path', {d: dRing(-GX, GY, 212, 218, A - 6, B + 6), fill: RED, stroke: RED, 'stroke-width': 12, 'stroke-opacity': 0.35});

    /* 刻度和数字 */
    var s = D.svg(-783, 200, 1566, 800), sub = R.n > 8 ? 5 : 10, kn = K.each === 40 ? 4 : 2;
    var face = function (x, n, m, say, hot, z) {
      return '<path d="' + dTicks(x, GY, 193, 209, A, B, n * m, m) + '" stroke="#c9d0ca" stroke-width="2.4"/><path d="' + dTicks(x, GY, 187, 211, A, B, n) + '" stroke="#fff" stroke-width="6"/>'
        + dRun(n + 1, function (i) { var p = dAt(x, GY, z < 40 ? 149 : 153, A + (B - A) * i / n); return word(p[0], p[1] + z * 0.36, say(i), z, hot(i) ? '#ff6a4e' : INK, {font: 'Chakra'}); });
    };
    var bar = function (x, a, b) { return '<path d="' + dRing(x, GY, 188, 204, a, b) + '" fill="#000" fill-opacity=".55" stroke="#7d8a82" stroke-width="2"/>'; };
    s.add('<path d="' + dRing(-GX, GY, 212, 216, rev(R.red), B) + '" fill="' + RED + '"/>'
      + face(-GX, R.n, sub, R.say, function (i) { return i * R.each >= R.red; }, R.n > 9 ? 44 : 50) + face(GX, K.n, kn, K.say, function () { return false; }, K.n > 10 ? 30 : K.n > 7 ? 32 : 37)
      + bar(-GX, 212, 148) + bar(GX, 212, 183) + bar(GX, 177, 148)
      + word(-GX, GY + 176, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 28, DIM) + word(GX - 52, GY + 171, '油门', 28, DIM) + word(GX + 52, GY + 171, '刹车', 28, DIM));
    var b1 = L.el('path', {fill: '#cfe3d4'}), b2 = Q.el('path', {fill: '#cfe3d4'}), b3 = Q.el('path', {fill: RED});
    var pin = D.part('rally-needle', -GX, GY, 25, 246, 0.91), pin2 = D.part('rally-needle', GX, GY, 25, 246, 0.91);
    D.pic('rally-hub', -GX, GY); D.pic('rally-hub', GX, GY);
    var c = D.svg(-GX - 110, GY - 110, 220, 220, 1), e = D.svg(GX - 110, GY - 110, 220, 220, 1);
    c.add(word(-GX, GY - 62, R.unit, 28, DIM, {font: 'Chakra'})); e.add(word(GX, GY + 74, 'km/h', 32, DIM, {font: 'Chakra'}));
    var digit = function (box, x, y, z, f) { return box.el('text', {x: x, y: y, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': z, fill: f || INK}); };
    var gear = digit(c, -GX, GY + 42, 132), rpm = digit(c, -GX, GY + 84, 36, '#cfd6d0'), kmh = digit(e, GX, GY + 32, 112);

    /* ---- 路书：下一个弯往哪边、多急、还有多远 ---- */
    var P = D.svg(-230, 78, 460, 220, 1);
    P.add(word(-192, 112, '路书', 28, DIM, {to: 'start'}) + '<path d="M22 254h170" stroke="#2c3b34" stroke-width="10" stroke-linecap="round"/>');
    var shaft = P.el('path', {fill: 'none', 'stroke-width': 30, 'stroke-linejoin': 'round', transform: 'translate(-10 48) scale(.82)'}), tip = P.el('path', {transform: 'translate(-10 48) scale(.82)'}), note = P.el('text', {x: 20, y: 172, 'font-family': 'H', 'font-weight': 700, 'font-size': 82, fill: INK}), num = P.el('text', {x: 122, y: 176, 'font-family': 'Chakra', 'font-size': 116, fill: INK}),
      left = P.el('text', {x: 20, y: 234, 'font-family': 'H', 'font-weight': 700, 'font-size': 44, fill: INK}), way = P.el('path', {'stroke-width': 10, 'stroke-linecap': 'round'});
    /** 箭头：越急弯得越多 */
    var bend = function (right, tight) {
      var a = [0, 158, 128, 98, 72, 48, 26][tight], k = right ? 1 : -1, r = 26 + tight * 7, x0 = -118 - k * (a > 90 ? 34 : 22), y1 = 186 + (a > 90 ? 14 : 0), t = a * Math.PI / 180;
      var cx = x0 + k * r, ex = cx - k * r * Math.cos(t), ey = y1 - r * Math.sin(t), ux = k * Math.sin(t), uy = -Math.cos(t), l = a > 90 ? 6 : 16, hx = ex + ux * l, hy = ey + uy * l;
      return ['M' + x0 + ' 266V' + y1 + 'A' + r + ' ' + r + ' 0 0 ' + (right ? 1 : 0) + ' ' + dNum(ex) + ' ' + dNum(ey) + 'L' + dNum(hx + ux * 4) + ' ' + dNum(hy + uy * 4),
        'M' + dPt([hx + uy * 36, hy - ux * 36]) + 'L' + dPt([hx + ux * 48, hy + uy * 48]) + 'L' + dPt([hx - uy * 36, hy + ux * 36]) + 'z'];
    };

    /* ---- 下面一排小牌子 ---- */
    var f = D.svg(-783, 40, 1566, 960), chip = function (x, t) { return word(x + 26, 916, t, 30, DIM, {to: 'start'}); };
    f.add(word(-738, 92, E.name, 34, INK, {to: 'start'}) + word(738, 92, E.brief, 30, '#b9c1ba', {to: 'end'}) + word(-616, 916, '弹射', 32, DIM) + word(662, 916, '断油', 32, DIM)
      + chip(-526, '峰值') + chip(-170, '里程') + chip(194, '零百') + '<g fill="#050707" stroke="#59625c" stroke-width="4"><circle cx="-684" cy="904" r="19"/><circle cx="594" cy="904" r="19"/></g>');
    var val = function (x) { return f.el('text', {x: x, y: 921, 'text-anchor': 'end', 'font-family': 'Chakra', 'font-size': 50, fill: INK}); }, t1 = val(-216), t2 = val(148), t3 = val(504);
    var lamp = D.svg(-783, 850, 1566, 110, 1), jewel = function (x, col) { var g = lamp.el('g', {fill: col}); g.el.innerHTML = '<circle cx="' + x + '" cy="904" r="34" fill-opacity=".16"/><circle cx="' + x + '" cy="904" r="26" fill-opacity=".25"/><circle cx="' + x + '" cy="904" r="15"/><circle cx="' + (x - 4) + '" cy="899" r="4.5" fill="#fff" fill-opacity=".7"/>'; return g; }, go = jewel(-684, GREEN), cut = jewel(594, RED);

    /* ---- 宽屏两翼：左边 G 值，右边极速、用时、钟 ---- */
    var W2 = null;
    if (D.wide) (function () {
      var x = -975, y = 668, a = D.svg(x - 112, y - 112, 224, 224), b = D.svg(975 - 112, y - 112, 224, 224, 1), m = D.svg(x - 112, y - 112, 224, 224, 1);
      a.add('<g fill="none" stroke="#9fb3a6" stroke-width="2"><circle cx="' + x + '" cy="' + y + '" r="98" stroke-opacity=".5"/><circle cx="' + x + '" cy="' + y + '" r="64" stroke-opacity=".32"/><circle cx="' + x + '" cy="' + y + '" r="30" stroke-opacity=".32"/><path d="M' + (x - 104) + ' ' + y + 'h208M' + x + ' ' + (y - 104) + 'v208" stroke-opacity=".32"/></g>');
      b.add(word(975, y - 54, '极速', 28, DIM) + '<path d="M900 ' + (y + 18) + 'h150" stroke="#9fb3a6" stroke-opacity=".35" stroke-width="2"/>' + word(975, y + 48, '用时', 28, DIM));
      W2 = {x: x, y: y, line: [], tail: m.el('path', {fill: 'none', stroke: AMBER, 'stroke-width': 4, 'stroke-opacity': 0.4, 'stroke-linejoin': 'round'}), dot: m.el('circle', {r: 11, fill: AMBER}), g: digit(m, x, y + 84, 34), top: digit(b, 975, y + 4, 54), run: digit(b, 975, y + 88, 40)};
    })();

    /* ---- 路怎么画。都拆成小函数，浏览器优化得快 ---- */

    /* 路的中线偏多少米：先算好每六米一个，后面都查它 */
    var MID = new Float64Array(20);
    function lay(v) { var w = dRoad({x: 0, y: HOR, f: F, eye: 2, near: 3.4, far: 120}, v), i, z; for (i = 0; i < 20; i++) { z = Math.max(3.4, i * 6); MID[i] = w.at(0, z)[0] * z / F; } }
    function mid(z) { z /= 6; var i = z | 0; return MID[i] + (MID[i + 1] - MID[i]) * (z - i); }
    /* 路面的取样点钉在地上：近处每米一个，远处稀一点。边线按编号抖一抖，就不是直愣愣的 */
    var ID = [], PX = [], PY = [], PZ = [], PN = 0;
    function spot(id, z) { var k = 2 * F / z; ID[PN] = id; PZ[PN] = k; PX[PN] = mid(z) * k; PY[PN++] = ' ' + Math.round(2 * HOR + 2 * k); }
    function spots(dist) { var i = Math.ceil(dist + 3.6), z; PN = 0; spot(0, 3.4); while ((z = i - dist) < 103) { spot(i, z); i += z < 8 ? 1 : z < 18 ? 3 - i % 3 : z < 40 ? 6 - i % 6 : 18 - i % 18; } }
    function band(l, r, jag, no) {
      var a = 'M', b = '', i;
      for (i = 0; i < PN; i++) { a += Math.round(PX[i] + (l + jag * (RND[(ID[i] * 7 + no) & 511] - 0.5)) * PZ[i]) + PY[i] + 'L'; b = 'L' + Math.round(PX[i] + (r + jag * (RND[(ID[i] * 11 + no + 90) & 511] - 0.5)) * PZ[i]) + PY[i] + b; }
      return a.slice(0, -1) + b + 'z';
    }
    function surface() {
      side.a('d', band(-2.7, 2.7, 0.6, 1));
      base.a('d', band(-2.05, 2.05, 0.24, 2));
      rut.a('d', band(-1.42, -0.5, 0.18, 3) + band(0.5, 1.42, 0.18, 4));
      rut2.a('d', band(-1.16, -0.74, 0.24, 5) + band(0.74, 1.16, 0.24, 6));
      ridge.a('d', band(-0.34, 0.3, 0.28, 9));
    }
    /** 石子：迎着灯的一面亮，大的后面拖着影子；开快了拉成条 */
    function stones(dist, run) {
      var S = '', T = '', U = '', i, z, r, k, w, o, q, y, p;
      for (i = Math.ceil((dist + 3.7) / 0.6); (z = i * 0.6 - dist) < 24; i++) {
        r = rnd(i * 3); r = 0.014 + 0.045 * r * r; k = 2 * F / z; w = r * k; if (w < 1.6) continue;
        o = mid(z) + (rnd(i * 13 + 2) * 2 - 1) * 1.95; q = 2 * F / Math.max(3.4, z - run); y = 2 * HOR + 2 * k; p = 'M' + Math.round(o * k) + ' ';
        r = p + Math.round(y) + 'L' + Math.round(o * q) + ' ' + Math.round(2 * HOR + 2 * q + 1);
        if (w < 4) { S += r; continue; }
        q = 2 * F / (z + 0.06 + w / k * 5); T += r; U += p + Math.round(y - w) + 'L' + Math.round(o * q) + ' ' + Math.round(2 * HOR + 2 * q - w);
      }
      peb1.a('d', S); peb2.a('d', T); gray.a('d', U);
    }
    /** 一丛草：三根 */
    function tuft(x, y, d, q) { var w = Math.max(2, d >> 3), h = d >> 2; return 'M' + x + ' ' + y + 'l' + (q - h) + ' ' + -d + 'l' + (w - q + h) + ' ' + d + 'l' + (q >> 1) + ' ' + -(d + h) + 'l' + (w - (q >> 1)) + ' ' + (d + h) + 'l' + (q + (d >> 1)) + ' ' + -d + 'l' + (w - q - (d >> 1)) + ' ' + d + 'z'; }
    /** 急弯外侧的反光牌：面朝哪边弯，箭头就指哪边 */
    function board(z, j) {
      var k = 2 * F / z, p = Math.round((mid(z) + j * 2.9) * k), y = Math.round(2 * HOR + 2 * k), w = Math.round(0.42 * k), x = Math.round(y - 0.62 * k), h = Math.round(0.5 * k), r = Math.max(1, Math.round(0.03 * k)), n = Math.round(-j * w * 0.3), u = Math.round(h * 0.4), o, m = '';
      for (o = -1; o < 2; o++) m += 'M' + Math.round(p + o * w * 0.6 - n) + ' ' + Math.round(x - h * 0.1) + 'l' + n + ' ' + -u + 'l' + -n + ' ' + -u + 'h' + n + 'l' + n + ' ' + u + 'l' + -n + ' ' + u + 'z';
      return ['M' + (p - r) + ' ' + y + 'V' + x + 'h' + 2 * r + 'V' + y + 'zM' + (p - w) + ' ' + x + 'h' + 2 * w + 'v' + -h + 'h' + -2 * w + 'z', m];
    }
    function verge(dist) {
      var G = '', S = '', T = '', i, z, k, d;
      for (i = Math.ceil((dist + 4.6) / 1.4); (z = i * 1.4 - dist) < 28; i++) {
        k = 2 * F / z; d = Math.round(2 * HOR + 2 * k);
        G += tuft(Math.round((mid(z) - 2.02 - 0.6 * rnd(i * 5)) * k), d, Math.round(k * (0.12 + 0.30 * rnd(i * 2))), Math.round(k * 0.3 * (rnd(i * 9) - 0.5))) + tuft(Math.round((mid(z) + 2.02 + 0.6 * rnd(i * 5 + 62)) * k), d, Math.round(k * (0.12 + 0.30 * rnd(i * 2 + 77))), Math.round(k * 0.3 * (rnd(i * 9 + 5) - 0.5)));
      }
      blade.a('d', G);
      for (i = Math.ceil((dist + 6) / 9); (z = i * 9 - dist) < 82; i++) { d = dBend(i * 9); if (Math.abs(d) > 0.0026) { k = board(z, d > 0 ? -1 : 1); S += k[0]; T += k[1]; } }
      sign.a('d', S); mark.a('d', T);
    }
    /** 树：走到身后的搬到最前面去。40 点 = 1 米 */
    function wood(t, i, dist, live) {
      var id = i + Math.ceil((dist + 5 - i * GAP) / (N * GAP)) * N, z = id * GAP + 3 * rnd(id * 3) - dist, k = F / z, x, o;
      if (z > 26 && t.id === id && (i + turn) % (z > 60 ? 4 : 2)) return;          // 远的动得慢，隔几帧动一次
      if (t.id !== id) { t.id = id; t.o = t.side * (t.low ? 2.9 + 2.4 * rnd(id * 7) : 3.6 + 4.6 * rnd(id * 7)); t.k = (0.85 + 0.35 * rnd(id * 5)) / 40; t.n.css('zIndex', 100000 - id); }
      x = (mid(z) + t.o) * k; o = x > -1500 && x < 1500 ? dLim((104 - z) / 34, 0, 1) * (live ? 1 : 0.5) : 0;
      t.n.fade(o);
      if (o) t.n.go(0, x, HOR + 2 * k, k * t.k);
    }

    /* 光圈和小条：数没变就不动 */
    var last = [];
    function sweep(ring, inner, x, a, b) { ring.a('d', a === null ? '' : dRing(x, GY, 196, 207, a, b)); inner.a('d', a === null ? '' : dRing(x, GY, 106, 196, a, b)); }
    function fill(n, i, x, a, span, k) { k = dLim(k, 0, 1); if (last[i] === k) return; last[i] = k; n.a('d', k > 0.01 ? dRing(x, GY, 191, 201, a, a - span * k) : ''); }

    var yaw = 0, was = null, turn = 0, power = 0, next;
    return function (v) {
      var live = v.on ? 1 : 0, full = dLim(v.load / 100, 0, 1), hot = dLim(v.rpm / E.red, 0, 1), dist = v.dist, run = Math.min(0.4, v.kmh / 3.6 * 0.009), i, z, p, k, d, x, y, q, r, n;
      /* 车身：给油抬头，刹车点头，拐弯侧倾 */
      yaw = dLim(yaw * (1 - v.dt * 0.7) - dBend(dist) * v.kmh / 3.6 * v.dt * F * 0.55, -60, 60);
      out.go(dLim(v.lat, -1.5, 1.5) * 1.1, 0, dLim(v.g, -1.5, 1.5) * 11 + (live ? Math.sin(v.t * 41) * 0.5 * hot : 0));
      far.go(0, Math.round(yaw * 2) / 2, 0);
      lay(v);
      /* 路面、路边的草和牌子变得慢，一帧画一样，轮着来 */
      if (turn % 2 === 0) { spots(dist); surface(); }
      if (turn % 2 || !turn) { verge(dist); if (turn % 6 < 2) next = dNext(dist); }
      turn++;
      stones(dist, run);
      for (i = 0; i < 2; i++) { k = (dist / 6.5 + i / 2) % 1; grit[i].go(0, mid(9) * 60 * k, 0, Math.pow(2, k)).fade((1 - Math.abs(2 * k - 1)) * (live ? 0.8 : 0.35)); }
      for (i = 0; i < N; i++) wood(trees[i], i, dist, live);
      /* 灯光：怠速时暗，油门越大越亮，熄火就灭；空中的灰尘 */
      power += (live * (0.35 + 0.65 * full * (0.4 + 0.6 * hot)) - power) * (turn < 3 ? 1 : 0.12);
      night.fade(0.92 - power); haze.fade(0.72 * power * power); fire.box.fade(v.flash);
      if (turn % 2) {
      d = '';
      for (i = 0; i < 9; i++) {
        z = 13 - ((dist * 0.9 + v.t * 0.7 + rnd(i) * 11) % 11); k = 420 / z; x = (rnd(i + 50) - 0.5) * 7; q = (rnd(i + 90) - 0.62) * 2.6 + 0.08 * Math.sin(v.t * 1.7 + i); r = 420 / (z + 0.05 + run * 1.4);
        d += 'M' + Math.round(x * k) + ' ' + Math.round(HOR + q * k) + 'L' + Math.round(x * r) + ' ' + Math.round(HOR + q * r);
      }
      mote.a('d', d); motes.box.fade(live * (0.35 + 0.5 * full));
      }

      /* 表 */
      n = dLim(v.rpm, 0, R.most);
      if (n !== last[0]) { last[0] = n; for (i = 0; i < 3; i++) sweep(arc[i], fan[i], -GX, zone[i][0] < n ? rev(zone[i][0]) : null, rev(Math.min(n, zone[i][1]))); }
      if (v.kmh !== last[1]) { last[1] = v.kmh; sweep(arc2, fan2, GX, v.kmh > 0.5 ? A : null, spd(v.kmh)); }
      limit.a('opacity', v.cut ? dNum(0.55 + 0.35 * Math.sin(v.t * 40)) : 0);
      pin.go(rev(v.rpm) + (v.cut ? Math.sin(v.t * 90) * 0.7 : 0)); pin2.go(spd(v.kmh));
      gear.say(dGear(v)).a('fill', v.shift ? AMBER : v.cut ? '#ff8a72' : INK); rpm.say(Math.round(v.rpm / 10) * 10); kmh.say(Math.round(v.kmh));
      fill(b1, 2, -GX, 211, 62, blow ? v.boost / 140 : full); fill(b2, 3, GX, 211, 27, v.gas); fill(b3, 4, GX, 176, 27, v.brake);

      /* 路书 */
      p = next; k = (p.right ? 1 : -1) * p.tight;
      if (k !== was) { was = k; d = bend(p.right, p.tight); q = p.tight < 3 ? '#ff6a4a' : p.tight < 5 ? AMBER : GREEN; shaft.a('d', d[0]).a('stroke', q); tip.a('d', d[1]).a('fill', q); note.say(p.right ? '右' : '左'); num.say(p.tight); way.a('stroke', q); }
      left.say(p.far + ' 米'); way.a('d', 'M22 254h' + dNum(Math.max(0.1, 170 * dLim(1 - p.far / 200, 0, 1))));

      t1.say(Math.round(v.peak)); t2.say((dist / 1000).toFixed(dist < 9950 ? 2 : 1) + ' km'); t3.say(v.best ? v.best.toFixed(1) + ' s' : '-.-');
      go.fade(v.launch ? 1 : 0); cut.fade(v.cut ? 1 : 0);
      if (W2) {
        x = Math.round(W2.x + dLim(v.lat, -1.5, 1.5) * 62); y = Math.round(W2.y + dLim(v.g, -1.5, 1.5) * 62);
        W2.line.push(x + ' ' + y); if (W2.line.length > 24) W2.line.shift();
        W2.tail.a('d', 'M' + W2.line.join('L')); W2.dot.a('cx', x).a('cy', y); W2.g.say(Math.sqrt(v.g * v.g + v.lat * v.lat).toFixed(1) + ' G');
        W2.top.say(Math.round(v.top)); W2.run.say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2));
      }
    };
  }
};
