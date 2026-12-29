/* 八零 */
LOOK.retro = {
  pics: ['retro-bg', 'retro-lamp0', 'retro-lamp1', 'retro-lamp2', 'retro-drum', 'retro-drum2'], fonts: ['Mono'], tone: '#101213',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, CY = 610, N = 64, M = 48, i, blow = E.turbo || E.blower;
    var GREEN = '#6bffd6', HAZE = '#19dfa2', AMBER = '#ffb640', RED = '#ff5136', DIM = '#86b3a3';
    D.pic('retro-bg', 0, 500);
    /* 窄屏上下会露出来：一片片出风口的叶子，再给铝板收一道圆边 */
    [[-190, '180deg'], [1018, '0deg']].forEach(function (b) { D.div(-1400, b[0], 2800, 172, 'background:linear-gradient(' + b[1] + ',rgba(0,0,0,.8),rgba(0,0,0,.1) 60%,rgba(0,0,0,.7)),repeating-linear-gradient(#030404 0px,#4a5255 4px,#2b3134 12px,#101314 23px,#030404 29px)'); });
    D.div(-1400, -18, 2800, 19, 'background:linear-gradient(#070808,#7f888c 38%,#4a5155 70%,#23282a);box-shadow:0 -14px 40px 10px #050606');
    D.div(-1400, 999, 2800, 19, 'background:linear-gradient(#1b1f21,#4a5155 34%,#25292b 68%,#060707);box-shadow:0 14px 40px 10px #050606');
    /* 玻璃里的一团雾光，油门越大越亮 */
    var mist = D.div(-620, 90, 1240, 640, 'background:radial-gradient(closest-side,rgba(40,235,175,.24),rgba(40,235,175,.09) 50%,rgba(40,235,175,0));will-change:opacity').fade(0);

    /** 半个椭圆，按弧长走。(t 走到几成, 往外偏多少) → 点 */
    function bow(a, b) {
      var T = [0], n = 240, k, q, x, y, px = -a, py = 0;
      for (k = 1; k <= n; k++) { q = Math.PI * k / n; x = -a * Math.cos(q); y = -b * Math.sin(q); T.push(T[k - 1] + Math.hypot(x - px, y - py)); px = x; py = y; }
      return function (t, off) {
        var s = dLim(t, 0, 1) * T[n], j = 1;
        while (j < n && T[j] < s) j++;
        q = Math.PI * (j - 1 + (s - T[j - 1]) / (T[j] - T[j - 1])) / n;
        var u = -Math.cos(q) / a, w = -Math.sin(q) / b, l = Math.hypot(u, w);
        return [-a * Math.cos(q) + u / l * off, CY - b * Math.sin(q) + w / l * off];
      };
    }
    /** 一道弧切成 n 格，fat(t) 有多厚。one 每一格的路径，from 第几格到第几格，haze 亮到第 k 格时外面 o 宽的一圈光 */
    function band(at, n, fat, gap, o) {
      var one = [], up = [], down = [], k;
      for (k = 0; k < n; k++) { var a = (k + gap) / n, b = (k + 1 - gap) / n; one.push('M' + dPt(at(a, 0)) + 'L' + dPt(at(b, 0)) + 'L' + dPt(at(b, -fat(b))) + 'L' + dPt(at(a, -fat(a))) + 'z'); }
      o.forEach(function (w, j) { up[j] = []; down[j] = []; for (k = 0; k <= n; k++) { up[j].push(dPt(at(k / n, w))); down[j].unshift(dPt(at(k / n, -fat(k / n) - w))); } });
      return {one: one, from: function (a, b) { return one.slice(a, b).join(''); }, haze: function (k, j) { return k ? 'M' + up[j].slice(0, k + 1).join('L') + 'L' + down[j].slice(n - k).join('L') + 'z' : ''; }};
    }
    var fat = function (t) { return 32 + 72 * t; }, out = bow(708, 542), inn = bow(530, 392), rev = band(out, N, fat, 0.13, [5, 13, 24]), kmh = band(inn, M, function () { return 26; }, 0.16, [5, 13]);
    var cr = Math.round(R.red / R.most * N), ca = Math.round(R.red * 0.86 / R.most * N);

    /* 不动的：没亮的格子、刻度、数字 */
    var s = D.svg(-750, 20, 1500, 950);
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 26) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="Mono" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    s.add('<path d="' + rev.from(0, ca) + kmh.from(0, M) + '" fill="#0d3226"/><path d="' + rev.from(ca, cr) + '" fill="#38290d"/><path d="' + rev.from(cr, N) + '" fill="#42130c"/>');
    var line = '', tick = '', nums = '';
    for (i = 0; i <= 80; i++) line += (i ? 'L' : 'M') + dPt(out(i / 80, -fat(i / 80) - 10));
    for (i = 0; i <= R.n; i++) { var t = i / R.n, p = out(t, -fat(t) - (R.n > 9 ? 42 : 46)), hot = i * R.each >= R.red; tick += 'M' + dPt(out(t, -fat(t) - 10)) + 'L' + dPt(out(t, -fat(t) - 21)); nums += mono(p[0], p[1] + (i % R.n ? 14 : 8), R.say(i), 38, hot ? RED : GREEN); }
    for (i = 0; i <= K.n; i++) { var q = inn(i / K.n, -56); if (i % 2 === 0 || K.n < 9) nums += mono(q[0], q[1] + (i % K.n ? 9 : 4), K.say(i), 26, '#52cfa9'); tick += 'M' + dPt(inn(i / K.n, -30)) + 'L' + dPt(inn(i / K.n, -38)); }
    s.add('<path d="' + line + tick + '" fill="none" stroke="#3fae8b" stroke-width="2.5"/>' + nums + mono(-592, 556, R.unit, 26, DIM));
    /* 数码管：dSeg 的段再描粗一点，没亮的段也看得见 */
    function tilt(x, y) { return 'translate(' + x + ' ' + y + ') skewX(-7)'; }
    function dead(t, x, y, h, gap, w, f) { return '<path transform="' + tilt(x, y) + '" d="' + dSeg(t, 0, 0, h, gap) + '" fill="' + f + '" stroke="' + f + '" stroke-width="' + w + '"/>'; }
    s.add(dead('888', -180, 350, 196, 42, 9, '#0c2c22') + dead('88888', 236, 502, 48, 12, 2.6, '#0c2c22') + dead('8', -372, 432, 116, 0, 5, '#33260c'));
    s.add(word(-345, 604, '挡位', 26, DIM, 'middle') + mono(320, 604, 'r/min', 28, DIM) + mono(-8, 604, 'km/h', 32, DIM));
    /* 左下的条表 */
    var ROW = [['油门', 716], ['刹车', 778], [blow ? (E.turbo ? '涡轮' : '增压') : '进气', 840], ['G 值', 902]], bar = function (y, a, b) { var o = ''; for (var k = a; k < b; k++) o += 'M' + dNum(-644 + k * 17.6) + ' ' + y + 'h13v26h-13z'; return o; };
    ROW.forEach(function (r) { var y = r[1] + 34; s.add(word(-718, r[1] + 23, r[0]) + '<path d="' + bar(r[1], 0, 16) + '" fill="#0d3226"/><path d="' + bar(r[1], 16, 20) + '" fill="#38290d"/><path d="M-644 ' + y + 'h348M-644 ' + y + 'v5M-557 ' + y + 'v5M-470 ' + y + 'v5M-383 ' + y + 'v5M-296 ' + y + 'v5" stroke="#2c7a62" stroke-width="2" fill="none"/>'); });
    /* 铝板上印的字：先垫一道亮边 */
    [[1.6, '#fff', 0.35], [0, '#0d1112', 1]].forEach(function (w) { s.add('<g font-family="H" font-weight="700" fill="' + w[1] + '" fill-opacity="' + w[2] + '"><text x="-736" y="' + (88 + w[0]) + '" font-size="32">' + E.name + '</text><text x="736" y="' + (88 + w[0]) + '" font-size="26" text-anchor="end">' + E.brief + '</text><text x="404" y="' + (815 + w[0]) + '" font-size="26" text-anchor="middle">里程 km</text></g>'); });
    s.add(word(304, 890, '峰值') + word(304, 942, '零百') + mono(506, 942, 's', 26, DIM, 'end'));

    /** 只在内容变了的时候才重算 */
    function memo(f) { var was; return function (x) { if (x !== was) { was = x; f(x); } }; }
    /* 亮着的弧 */
    var a = D.svg(-740, 30, 1480, 610, 1);
    a.add('<defs><radialGradient id="reg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(0 610) scale(708 542)"><stop offset=".62" stop-color="#36e6b0"/><stop offset=".8" stop-color="#4df5c4"/><stop offset="1" stop-color="#97ffe0"/></radialGradient></defs>');
    var H = [0.17, 0.10, 0.06].map(function (o) { return a.el('path', {fill: HAZE, 'fill-opacity': o}); }), V = [0.17, 0.09].map(function (o) { return a.el('path', {fill: HAZE, 'fill-opacity': o}); });
    var g1 = a.el('path', {fill: 'url(#reg)'}), g2 = a.el('path', {fill: AMBER}), g3 = a.el('path', {fill: RED, stroke: RED, 'stroke-width': 12, 'stroke-opacity': 0.2}), top = a.el('path', {fill: AMBER}), v1 = a.el('path', {fill: '#5dfbcd'});
    var setRev = memo(function (n) { H.forEach(function (h, j) { h.a('d', rev.haze(n, j)); }); g1.a('d', rev.from(0, Math.min(n, ca))); g2.a('d', n > ca ? rev.from(ca, Math.min(n, cr)) : ''); g3.a('d', n > cr ? rev.from(cr, n) : ''); });
    var setTop = memo(function (n) { top.a('d', n > 0 ? rev.one[Math.min(N, n) - 1] : ''); }), setKmh = memo(function (m) { V.forEach(function (h, j) { h.a('d', kmh.haze(m, j)); }); v1.a('d', kmh.from(0, m)); });
    /* 亮着的数码管：外面三圈光 */
    function tube(o, x, y, h, gap, f, w) {
      var g = o.add('<g transform="' + tilt(x, y) + '" fill="none" stroke="' + f + '" stroke-linejoin="round"><path stroke-width="' + dNum(w * 4.4) + '" stroke-opacity=".06"/><path stroke-width="' + dNum(w * 2.5) + '" stroke-opacity=".13"/><path stroke-width="' + w + '" fill="' + f + '"/></g>'), p = [].map.call(g.el.querySelectorAll('path'), function (e) { return new Node1(e); });
      var kept = {};          // 每一位的每个字只算一次
      return memo(function (t) {
        var d = '', k, n;
        if (t.indexOf('.') >= 0) d = dSeg(t, 0, 0, h, gap);
        else for (k = 0; k < t.length; k++) { n = k + t.charAt(k); if (kept[n] === undefined) kept[n] = dSeg(t.charAt(k), k * (h / 2 + gap), 0, h, gap); d += kept[n]; }
        p[0].a('d', d); p[1].a('d', d); p[2].a('d', d);
      });
    }
    var c = D.svg(-400, 320, 830, 260, 1), big = tube(c, -180, 350, 196, 42, GREEN, 9), gear = tube(c, -372, 432, 116, 0, AMBER, 5), rpm = tube(c, 236, 502, 48, 12, GREEN, 2.6);
    var b = D.svg(-650, 700, 1180, 260, 1), b1 = b.el('path', {fill: '#5dfbcd', stroke: HAZE, 'stroke-width': 9, 'stroke-opacity': 0.2}), b2 = b.el('path', {fill: AMBER, stroke: AMBER, 'stroke-width': 9, 'stroke-opacity': 0.2}), peak = tube(b, 372, 864, 28, 10, GREEN, 1.6), best = tube(b, 396, 916, 28, 10, GREEN, 1.6);
    var setBar = memo(function (key) { var d = '', e = ''; key.split(',').forEach(function (z, j) { d += bar(ROW[j][1], 0, Math.min(z, 16)); e += bar(ROW[j][1], 16, z); }); b1.a('d', d); b2.a('d', e); });

    /* 显像管里的线框路。远处的山跟着方向转 */
    var view = D.svg(-230, 698, 460, 258, 1), hill = '', far = 0, was = 0;
    view.box.css('overflow', 'hidden').css('borderRadius', '38px');
    for (i = 0; i <= 46; i++) hill += (i ? 'L' : 'M') + (-690 + i * 30) + ' ' + dNum(781 - 11 - 9 * Math.sin(i % 23 * 1.9) - 8 * Math.sin(i % 23 * 0.8) - (i % 23 === 6 || i % 23 === 15 ? 12 : 0));
    /* 一条条切开的太阳 */
    var sun = [[728, 746], [750, 758], [762, 768], [772, 776]].map(function (b) { var l = '', r = ''; for (var k = 0; k <= 6; k++) { var y = b[0] + (b[1] - b[0]) * k / 6, x = dNum(Math.sqrt(Math.max(0, 2704 - (780 - y) * (780 - y)))); l += 'L' + -x + ' ' + dNum(y); r = 'L' + x + ' ' + dNum(y) + r; } return 'M' + l.slice(1) + r + 'z'; }).join('');
    view.add('<path d="' + sun + '" fill="#ffb640" fill-opacity=".62"/>');
    var hills = view.add('<path d="' + hill + 'V781H-690z" fill="#06120d" stroke="#2f9c7b" stroke-width="2.4"/>');
    view.add('<path d="M-230 781H230" stroke="#4fe0b4" stroke-width="2.4"/>');
    var net = view.el('path', {fill: 'none', stroke: '#2f9c7b', 'stroke-opacity': 0.75, 'stroke-width': 2}), side = [[9, 0.16], [3.6, 1]].map(function (w) { return view.el('path', {fill: 'none', stroke: GREEN, 'stroke-width': w[0], 'stroke-opacity': w[1], 'stroke-linejoin': 'round'}); }), dash = view.el('path', {fill: AMBER});
    /* 路自己算，一趟走完四条边、横线和虚线，比通用的省一半多。Z 离眼睛几米，X 路中间在哪 */
    var Z = [], X = [], SIDE = [-15, 15, -3.9, 3.9];
    for (i = 0; i <= 16; i++) Z.push(5.2 * Math.pow(190 / 5.2, i / 16));
    function road(dist) {
      var h = 0, x = 0, z = 0, e = ['M', 'M', 'M', 'M'], cut = '', mark = '', j = 1, q;
      Z.forEach(function (n, i) {
        h += dBend(dist + (n + z) / 2) * (n - z); x += h * (n - z); z = n; X[i] = x;
        for (var q = 0; q < 4; q++) e[q] += (i ? 'L' : '') + dNum((x + SIDE[q]) * 230 / n) + ' ' + dNum(781 + 966 / n);
      });
      function mid(n) { while (j < 16 && Z[j] < n) j++; return X[j - 1] + (X[j] - X[j - 1]) * (n - Z[j - 1]) / (Z[j] - Z[j - 1]); }
      for (z = 12 - dist % 12; z < 130; z += 12) if (z > 5.2) { q = mid(z); h = 230 / z; cut += 'M' + dNum((q - 60) * h) + ' ' + dNum(781 + 966 / z) + 'H' + dNum((q - 3.9) * h) + 'M' + dNum((q + 3.9) * h) + ' ' + dNum(781 + 966 / z) + 'H' + dNum((q + 60) * h); }
      j = 1;
      for (z = -dist % 12; z < 84; z += 12) if (z + 4 > 5.2) { var a = Math.max(5.2, z), b = z + 4, p = mid(a), k = 230 / a, l = 230 / b; q = mid(b); mark += 'M' + dNum((p - 0.17) * k) + ' ' + dNum(781 + 966 / a) + 'L' + dNum((q - 0.17) * l) + ' ' + dNum(781 + 966 / b) + 'L' + dNum((q + 0.17) * l) + ' ' + dNum(781 + 966 / b) + 'L' + dNum((p + 0.17) * k) + ' ' + dNum(781 + 966 / a) + 'z'; }
      return [cut + e[0] + e[1], e[2] + e[3], mark];
    }

    /* 滚轮里程：前四位整公里，后两位小数 */
    var drum = [0, 1, 2, 3, 4, 5].map(function (k) {
      var o = D.div(290 + k * 38, 700, 36, 72, 'overflow:hidden;background:#0b0c0b'), m = D_IMG[k > 3 ? 'retro-drum2' : 'retro-drum'].cloneNode();
      m.style.cssText = 'position:absolute;left:0;top:4px;width:36px;height:660px;max-width:none;will-change:transform'; o.el.appendChild(m); return new Node1(m);
    });
    D.div(286, 700, 236, 72, 'border-radius:8px;background:linear-gradient(rgba(0,0,0,.88),rgba(0,0,0,.28) 24%,rgba(255,255,255,.10) 42%,rgba(0,0,0,0) 56%,rgba(0,0,0,.34) 78%,rgba(0,0,0,.92))');

    /* 宽屏时两翼的竖槽里透出光，跟着声音一高一低 */
    var eq = D.wide && D.svg(-1150, 700, 2300, 250, 1), wave = eq && [HAZE, AMBER].map(function (f) { return eq.el('path', {fill: f, 'fill-opacity': 0.9}); }), next = 0, lift = [];
    for (i = 0; i < 24; i++) lift.push(0);

    /* 指示灯 */
    var LIT = [['换挡', 731, 0], ['弹射', 795, 0], ['回火', 859, 1], ['断油', 923, 2]], pads = LIT.map(function (l) { return D.part('retro-lamp' + l[2], 647, l[1], 111, 57).fade(0); }), tw = D.svg(552, 700, 190, 260, 1), hold = [0, 0, 0, 0];
    var names = LIT.map(function (l, k) { var e = tw.el('text', {x: 647, y: l[1] + 10, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 28}); return e.say(l[0]); });

    /* 玻璃上的细网和反光 */
    var top2 = D.svg(-750, 20, 1500, 950), shape = 'M-740 610A740 574 0 0 1 740 610V626A22 22 0 0 1 718 648H-718A22 22 0 0 1-740 626z';
    top2.add('<defs><pattern id="rem" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 3H6M3 0V6" stroke="#000" stroke-opacity=".2" stroke-width="2.4"/></pattern><linearGradient id="res" x1="0" y1="36" x2="0" y2="430" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#dff" stop-opacity=".09"/><stop offset="1" stop-color="#dff" stop-opacity="0"/></linearGradient><linearGradient id="ret" x1="-740" y1="690" x2="-560" y2="960" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#dff" stop-opacity=".13"/><stop offset="1" stop-color="#dff" stop-opacity="0"/></linearGradient><radialGradient id="reu" cx=".5" cy=".5" r=".72"><stop offset=".55" stop-opacity="0"/><stop offset="1" stop-opacity=".75"/></radialGradient></defs>'
      + '<path d="' + shape + 'M-740 692h466v270h-466zM288 840h232v122h-232z" fill="url(#rem)"/><path d="M-740 610A740 574 0 0 1 740 610A900 420 0 0 0-740 610z" fill="url(#res)"/><path d="M-740 692h330l-150 270h-180z" fill="url(#ret)"/><rect x="-236" y="692" width="472" height="270" rx="42" fill="url(#reu)"/><path d="M-196 712Q0 690 196 712Q214 716 210 742Q0 712-210 742Q-214 716-196 712z" fill="#dff" fill-opacity=".13"/>');
    /* 弧亮起来时，窗口的亮边跟着泛绿；断油和回火时右下角泛红 */
    var lit = D.div(-830, -60, 1660, 720, 'background:radial-gradient(ellipse 820px 654px at 830px 670px,rgba(70,255,190,0) 86%,rgba(70,255,190,.30) 90.5%,rgba(70,255,190,.10) 95%,rgba(70,255,190,0) 100%);will-change:opacity').fade(0);
    var hot = D.div(430, 200, 640, 640, 'background:radial-gradient(closest-side,rgba(255,60,40,.42),rgba(255,60,40,.15) 45%,rgba(255,60,40,0));will-change:opacity').fade(0);

    return function (v) {
      var k = dLim(v.rpm / R.most, 0, 1), j, beat = 0.6 + 0.4 * Math.sin(v.t * 38);
      setRev(Math.round(k * N)); setKmh(Math.round(dLim(v.kmh / K.most, 0, 1) * M)); setTop(Math.round(v.peak / R.most * N));
      g3.a('opacity', v.cut ? dNum(beat) : 1);
      lit.fade(k * (0.35 + 0.65 * v.load / 100)); mist.fade(k * v.load / 100); hot.fade(v.cut ? beat : v.flash * 0.7);
      big(('  ' + Math.round(v.kmh)).slice(-3)); gear(dGear(v)); rpm(('    ' + Math.round(v.rpm / 10) * 10).slice(-5));
      setBar([v.gas, v.brake, (blow ? v.boost : v.load) / 100, Math.hypot(v.g, v.lat) / 1.5].map(function (x) { return Math.round(dLim(x, 0, 1) * 20); }).join());
      peak(('    ' + Math.round(v.peak)).slice(-5)); best(v.best ? ('  ' + v.best.toFixed(1)).slice(-4) : ' -.-');

      /* 路 */
      var r = road(v.dist), o, z;
      far = (far + dBend(v.dist) * dLim(v.dist - was, 0, 9) * 260) % 690; was = v.dist;
      hills.a('transform', 'translate(' + dNum(-far) + ' 0)');
      net.a('d', r[0]); side[0].a('d', r[1]); side[1].a('d', r[1]); dash.a('d', r[2]);

      if (eq && (v.t >= next || v.t < next - 1)) {
        next = v.t + 0.05; o = z = '';
        for (j = 0; j < 24; j++) {
          var want = v.on ? dLim((0.12 + 0.88 * k) * (0.35 + 0.65 * v.load / 100) * (0.55 + 0.45 * Math.sin(j * 2.3 + v.t * (5 + j % 5 * 1.7)) * Math.cos(j * 0.7 - v.t * 3.1)), 0, 1) : 0, x = (j < 12 ? -1138 : 854 - 12 * 25.4) + j * 25.4, l;
          lift[j] = Math.max(want, lift[j] - 0.09); l = Math.round(lift[j] * 14) * 15.6;
          o += 'M' + dNum(x) + ' 938h7v-' + dNum(Math.min(l, 156)) + 'h-7z'; if (l > 156) z += 'M' + dNum(x) + ' 780h7v-' + dNum(l - 156) + 'h-7z';
        }
        wave[0].a('d', o); wave[1].a('d', z);
      }

      /* 里程：最后一位一直转，前面的等后一位过 9 再跟着走 */
      for (j = 5, z = v.dist / 10 % 1; j >= 0; j--) { var n = Math.floor(v.dist / Math.pow(10, 6 - j)) % 10; drum[j].go(0, 0, -60 * (n + z)); if (n < 9) z = 0; }

      [v.shift, v.launch, v.flash > 0.08, v.cut].forEach(function (x, q) { hold[q] = x ? 0.3 : Math.max(0, hold[q] - v.dt); var on = hold[q] > 0; pads[q].fade(on ? (q === 3 ? 0.4 + 0.6 * beat : 1) : 0); names[q].a('fill', on ? '#140a04' : '#8d9a92'); });
    };
  }
};
