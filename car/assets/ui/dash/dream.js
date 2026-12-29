/* 星夜 */
LOOK.dream = {
  pics: ['dream-bg', 'dream-aura', 'dream-star', 'dream-dot', 'dream-comet', 'dream-cloud1', 'dream-cloud2', 'dream-jelly1', 'dream-jelly2', 'dream-isle', 'dream-fall', 'dream-whale', 'dream-tail', 'dream-fin',
    'dream-glass', 'dream-hand', 'dream-lotus', 'dream-orb', 'dream-pad'],
  fonts: ['Fredoka'], tone: '#0b0a2e',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, A = -125, B = 125, L = -470, Q = 470, Y = 470, RR = 214, RL = 254, SEA = 742, wide = D.wide;
    function at(v, most) { return A + (B - A) * dLim(v / most, 0, 1.012); }
    function near(a, b, k) { return a + (b - a) * dLim(k, 0, 1); }
    function wrap(x, n) { return ((x % n) + n) % n; }
    /** 装进盒子里，跟着盒子一起动 */
    function into(box, p) { p.css('position', 'absolute'); box.el.appendChild(p.el); return p; }
    function text(x, y, size, s, o) { return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="' + (o && o.to || 'middle') + '" font-family="' + (o && o.cn ? 'H" font-weight="700' : 'Fredoka') + '" fill="' + (o && o.c || '#fff') + '">' + s + '</text>'; }
    var i, n = 0;

    /* ---- 天和湖 ---- */
    D.div(-1400, -500, 2800, 502, 'background:#0b0c36');
    D.div(-1400, 998, 2800, 500, 'background:#0f1044');
    D.pic('dream-bg', 0, 500);
    /* 窄屏上下会多露出一截，边上化开，不留接缝 */
    D.div(-1400, -1, 2800, 130, 'background:linear-gradient(#0b0c36,rgba(11,12,54,0))');
    D.div(-1400, 930, 2800, 70, 'background:linear-gradient(rgba(15,16,68,0),#0f1044)');
    D.svg(-800, -200, 1600, 190).add(dRun(34, function (i) { return '<circle cx="' + (-780 + i * 331 % 1560) + '" cy="' + (-190 + i * 67 % 180) + '" r="' + (0.8 + i % 3 * 0.5) + '" fill="#dfe4ff" fill-opacity="' + (0.3 + i % 4 * 0.15) + '"/>'; }));
    var aura = D.part('dream-aura', 0, 215, 210, 45, 6), beam = null;
    /* 灯塔的光，转过来转过去 */
    if (wide) { beam = D.svg(-1306, 306, 600, 120, 1); beam.add('<defs><linearGradient id="dream-b"><stop offset="0" stop-color="#ffeeb0" stop-opacity="0"/><stop offset=".5" stop-color="#ffeeb0" stop-opacity=".55"/><stop offset="1" stop-color="#ffeeb0" stop-opacity="0"/></linearGradient></defs><path d="M-1006 363L-706 330V396L-1006 369L-1306 396V330z" fill="url(#dream-b)"/>'); beam.box.css('transformOrigin', '300px 60px'); }

    var sky = [[-330, 74, 0.8], [-206, 150, 0.5], [214, 118, 0.62], [352, 66, 0.8], [-742, 318, 0.6], [752, 290, 0.6], [-560, 60, 0.7], [548, 120, 0.55], [-262, 208, 0.45], [240, 214, 0.5]];
    if (wide) sky.push([-930, 150, 0.8], [900, 96, 0.8], [1092, 220, 0.6], [-1110, 236, 0.6]);
    sky = sky.map(function (s) { return D.part('dream-star', s[0], s[1], 28, 28, s[2]); });
    var clouds = [['dream-cloud1', 0, 224, 0.86, 7, 1.1], ['dream-cloud2', 800, 132, 0.8, 4, 0.7], ['dream-cloud2', 1500, 256, 0.84, 9, 1.4], ['dream-cloud1', 2300, 96, 0.62, 3, 0.5]].map(function (c) { return [D.part(c[0], 0, c[2], 0, 0, c[3]).fade(0.88), c[1], c[4], c[5] * 2.2]; });
    var comets = [0, 1].map(function () { return {p: D.part('dream-comet', 0, 0, 290, 40).fade(0), life: 0, x: 0, y: 0}; }), shot = -1, turn = 0, dust = [], lamps = [], HW = wide ? 1190 : 800;
    for (i = 0; i < 8; i++) dust.push(D.part('dream-dot', 0, 0, 16, 16));

    /* ---- 会飞的水母灯：[从哪一列升, 多大, 快慢] ---- */
    var LANE = [[-690, 0.62, 1], [-265, 0.42, 0.7], [236, 0.5, 0.85], [600, 0.46, 0.76], [-520, 0.4, 0.66], [716, 0.66, 1.08], [380, 0.36, 0.6], [-196, 0.34, 0.55]];
    if (wide) LANE.push([-836, 0.74, 1.12], [850, 0.6, 0.94], [-1120, 0.56, 0.86], [1118, 0.78, 1.16]);
    LANE.forEach(function (c, i) { lamps.push({p: D.part('dream-jelly' + (i % 2 + 1), 0, 0, 60, 60, c[1]), x: c[0], k: c[2], at: (i * 0.377 + 0.12) % 1, turn: i}); });

    /* ---- 中间的小岛和光瀑 ---- */
    var isle = D.div(0, 604, 0, 0, 'will-change:transform');
    into(isle, D.part('dream-isle', 0, 0, 200, 142, 0.82));
    var warm = D.svg(-120, -110, 240, 130);
    warm.add('<defs><radialGradient id="dream-w"><stop offset="0" stop-color="#ffd98a" stop-opacity=".5"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient></defs>' + [[-51, -14, 40], [6, -30, 46], [56, -10, 34]].map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="url(#dream-w)"/>'; }).join(''));
    into(isle, warm.box).css('willChange', 'opacity');
    /** 光瀑：一个窗口，里面的条纹往下滚 */
    function fall(box, x, y, w, h) { var a = D.div(x - w / 2, y, w, h, 'position:absolute;overflow:hidden'), b = D.div(0, -160, w, h + 160, 'position:absolute;will-change:transform;background:url(dash/dream-fall.webp) repeat-y;background-size:' + w + 'px 160px'); a.el.appendChild(b.el); box.el.appendChild(a.el); return b; }
    var falls = [fall(isle, 64, 27, 50, 162)];
    var foam = [0, 1, 2].map(function (i) { return D.part('dream-dot', 62 + (i - 1) * 13, 790, 16, 16); });

    /* ---- 鲸鱼：原点在身子中间 ---- */
    var whale = D.div(0, 330, 0, 0, 'will-change:transform'), spray = [];
    for (i = 0; i < 7; i++) spray.push(into(whale, D.part('dream-star', 0, 0, 28, 28)));
    var tail = into(whale, D.part('dream-tail', -98, -18, 112, 98));
    into(whale, D.part('dream-whale', 0, 0, 150, 104));
    var fin = into(whale, D.part('dream-fin', 14, 38, 62, 18)), es = D.svg(40, -34, 48, 48, 1);
    into(whale, es.box);
    var INK = '#181a50', eyes = [
      '<path d="M55 -11Q64 -3 73 -11" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>',
      '<ellipse cx="64" cy="-10" rx="8.4" ry="10" fill="' + INK + '"/><circle cx="66.6" cy="-13.6" r="3.3" fill="#fff"/><circle cx="61.4" cy="-6" r="1.6" fill="#cfe2ff"/>',
      '<path d="M54.5 -6Q64 -20 73.5 -6" fill="none" stroke="' + INK + '" stroke-width="4.4" stroke-linecap="round"/>',
      '<ellipse cx="64" cy="-10" rx="10" ry="11.6" fill="' + INK + '"/><path d="M66 -20l2 5.2 5.2 2-5.2 2-2 5.2-2-5.2-5.2-2 5.2-2z" fill="#fff"/><circle cx="60.4" cy="-4.4" r="2" fill="#cfe2ff"/>',
      '<path d="M57 -17L70 -10L57 -3" fill="none" stroke="' + INK + '" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>'
    ].map(function (h) { return es.add(h).css('opacity', 0); });
    var zs = D.svg(60, 150, 160, 160, 1), zz = [0, 1, 2].map(function () { return zs.el('text', {x: 0, y: 0, 'font-family': 'Fredoka', 'text-anchor': 'middle', fill: '#d8d0ff'}); });

    /* ---- 两只玻璃泡 ---- */
    /** 泡后面的光和湖面上的倒影，转得快、跑得快就亮 */
    function halo(x, id, c) { var h = D.svg(x - 350, Y - 350, 700, 880); h.add('<defs><radialGradient id="' + id + '"><stop offset=".7" stop-color="' + c + '" stop-opacity=".9"/><stop offset=".8" stop-color="' + c + '" stop-opacity=".34"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient><radialGradient id="' + id + 'l"><stop offset="0" stop-color="' + c + '" stop-opacity=".62"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient></defs><circle cx="' + x + '" cy="' + Y + '" r="346" fill="url(#' + id + ')"/><ellipse cx="' + x + '" cy="' + (SEA + 62) + '" rx="236" ry="60" fill="url(#' + id + 'l)"/>'); h.box.css('willChange', 'opacity'); return h.box; }
    var glow1 = halo(L, 'dream-g', '#6fe8f0'), glow2 = halo(Q, 'dream-h', '#ff8fd4');
    D.svg(-790, 180, 1580, 580).add('<defs><radialGradient id="dream-k"><stop offset="0" stop-color="#15104a" stop-opacity=".9"/><stop offset=".66" stop-color="#17114f" stop-opacity=".84"/><stop offset=".86" stop-color="#1d1663" stop-opacity=".62"/><stop offset="1" stop-color="#2c2186" stop-opacity=".3"/></radialGradient></defs>' + [L, Q].map(function (x) { return '<circle cx="' + x + '" cy="' + Y + '" r="262" fill="url(#dream-k)"/>'; }).join(''));

    /* 泡里的光水：左边是油门，右边是进气 */
    var DEF = '<linearGradient id="dream-1" x1="0" y1="' + (Y - 60) + '" x2="0" y2="' + (Y + RL) + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6ff5ea" stop-opacity=".8"/><stop offset=".45" stop-color="#2f8fe6" stop-opacity=".62"/><stop offset="1" stop-color="#2b3fc0" stop-opacity=".7"/></linearGradient><linearGradient id="dream-2" x1="0" y1="' + (Y - 60) + '" x2="0" y2="' + (Y + RL) + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffa8e2" stop-opacity=".8"/><stop offset=".45" stop-color="#c352dc" stop-opacity=".62"/><stop offset="1" stop-color="#6a2fc0" stop-opacity=".7"/></linearGradient>';
    function pool(x, id) { var s = D.svg(x - 258, Y - 70, 516, 330, 1); s.add('<defs>' + DEF.split('</linearGradient>')[id - 1] + '</linearGradient></defs>'); var p = {x: x, back: s.el('path', {fill: 'url(#dream-' + id + ')', 'fill-opacity': 0.5}), face: s.el('path', {fill: 'url(#dream-' + id + ')', stroke: '#fff', 'stroke-opacity': 0.42, 'stroke-width': 2}), v: 0, go: 0, w: 0, up: 0}; p.low = []; p.air = [[-150, 5], [128, 6.5], [-88, 3.6], [172, 4]].map(function (c) { p.low.push(Y + Math.sqrt(238 * 238 - c[0] * c[0])); return s.el('circle', {cx: x + c[0], cy: Y + 400, r: c[1], fill: '#fff', 'fill-opacity': 0.2, stroke: '#fff', 'stroke-opacity': 0.6, 'stroke-width': 1.4}); }); return p; }
    var gasPool = pool(L, 1), airPool = pool(Q, 2);
    D.part('dream-glass', L, Y, 145, 145, 2);
    D.part('dream-glass', Q, Y, 145, 145, 2).go(0, 0, 0, -1, 1);

    /* 刻度：小圆点和数字 */
    var s = D.svg(-760, 200, 1520, 540);
    function dial(x, n, say, size, small, red) {
      return '<path d="' + dArc(x, Y, RR, A, B) + '" fill="none" stroke="#0c0838" stroke-opacity=".55" stroke-width="18" stroke-linecap="round"/><path d="' + dArc(x, Y, RR, A, B) + '" fill="none" stroke="#a9b4ff" stroke-opacity=".26" stroke-width="10" stroke-linecap="round"/>'
        + (red < 1 ? '<path d="' + dArc(x, Y, RR, A + (B - A) * red, B) + '" fill="none" stroke="#ff5c9a" stroke-opacity=".62" stroke-width="10" stroke-linecap="round"/>' : '')
        + dRun(n * small + 1, function (i) { var p = dAt(x, Y, 196, A + (B - A) * i / n / small), big = i % small === 0, hot = i / n / small >= red - 0.001; return '<circle cx="' + dNum(p[0]) + '" cy="' + dNum(p[1]) + '" r="' + (big ? 3.8 : 1.9) + '" fill="' + (hot ? '#ff8ab8' : big ? '#fff' : '#b9c0ff') + '"/>'; })
        + dRun(n + 1, function (i) { var a = A + (B - A) * i / n, q = a * Math.PI / 180, p = dAt(x, Y, 185 - Math.abs(Math.sin(q)) * say(i).length * size * 0.29 - Math.abs(Math.cos(q)) * size * 0.36, a); return text(dNum(p[0]), dNum(p[1] + size * 0.35), size, say(i), {c: i / n >= red - 0.001 ? '#ff9cc4' : '#f1f2ff'}); });
    }
    s.add(dial(L, R.n, R.say, R.n > 9 ? 35 : 40, R.n > 6 ? 5 : 10, R.red / R.most) + dial(Q, K.n, K.say, K.n > 11 ? 28 : 32, K.n > 9 ? 4 : 5, 2));
    var as = D.svg(-760, 230, 1520, 400, 1);
    as.add('<defs><linearGradient id="dream-a" x1="-684" y1="0" x2="-256" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5ff5e4"/><stop offset=".5" stop-color="#a98bff"/><stop offset="1" stop-color="#ff86c8"/></linearGradient><linearGradient id="dream-c" x1="256" y1="0" x2="684" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5ff5e4"/><stop offset=".5" stop-color="#a98bff"/><stop offset="1" stop-color="#ff86c8"/></linearGradient></defs>');
    function arc(id, w, o) { return as.el('path', {fill: 'none', stroke: 'url(#dream-' + id + ')', 'stroke-width': w, 'stroke-opacity': o, 'stroke-linecap': 'round'}); }
    var arcs = [arc('a', 30, 0.26), arc('a', 11, 1), arc('c', 30, 0.26), arc('c', 11, 1)], hot = as.el('path', {d: dArc(L, Y, RR, at(R.red, R.most), B), fill: 'none', stroke: '#ff5c9a', 'stroke-width': 26, 'stroke-linecap': 'round', opacity: 0});
    var hand1 = D.part('dream-hand', L, Y, 24, 238), hand2 = D.part('dream-hand', Q, Y, 24, 238);

    /* 数字 */
    var n1 = D.svg(L - 150, Y - 66, 300, 104, 1), n2 = D.svg(Q - 150, Y - 84, 300, 130, 1), BIG = {'text-anchor': 'middle', 'font-family': 'Fredoka', fill: '#fff', stroke: '#17114f', 'stroke-opacity': 0.5, 'stroke-width': 9, 'stroke-linejoin': 'round', 'paint-order': 'stroke'};
    var rpm = n1.el('text', BIG).a('x', L).a('y', Y + 24).a('font-size', 90), kmh = n2.el('text', BIG).a('x', Q).a('y', Y + 34).a('font-size', 132), blow = E.turbo || E.blower;
    D.svg(-640, Y - 110, 1280, 290).add(text(L, Y - 74, 27, R.unit, {c: '#c3caff'}) + text(L, Y + 66, 30, 'r/min', {c: '#d9ddff'}) + text(Q, Y + 78, 34, 'km/h', {c: '#f0dcff'}) + text(L, Y + 150, 29, '油门', {cn: 1}) + text(Q, Y + 150, 29, blow ? E.turbo ? '涡轮' : '增压' : '进气', {cn: 1}));

    /* 泡下面垫着的云 */
    var bed = [D.part('dream-cloud1', L - 40, 764, 180, 118, 1.06), D.part('dream-cloud1', Q + 40, 764, 180, 118, 1.06), D.part('dream-cloud2', L + 150, 760, 135, 92, 0.8), D.part('dream-cloud2', Q - 150, 760, 135, 92, 0.8)];

    /* ---- 睡莲：中间是挡位，两边的叶子上是数字 ---- */
    var rip = D.svg(-300, 880, 600, 110, 1), rings = [0, 1].map(function () { return rip.el('ellipse', {cx: 0, cy: 942, rx: 1, ry: 1, fill: 'none', stroke: '#ffd6f4', 'stroke-width': 2.4, opacity: 0}); });
    var lotus = D.part('dream-lotus', 0, 938, 150, 108, 0.96);
    D.svg(-120, 750, 240, 240).add('<defs><radialGradient id="dream-o"><stop offset=".3" stop-color="#ffb0ee" stop-opacity=".62"/><stop offset="1" stop-color="#ff8fe0" stop-opacity="0"/></radialGradient></defs><circle cx="0" cy="868" r="112" fill="url(#dream-o)"/>');
    var orb = D.div(0, 868, 0, 0, 'will-change:transform');
    into(orb, D.part('dream-orb', 0, 0, 66, 66));
    var os = D.svg(-66, -66, 132, 132, 1);
    into(orb, os.box);
    os.add('<defs><radialGradient id="dream-s"><stop offset=".3" stop-color="#ff4f86" stop-opacity=".25"/><stop offset="1" stop-color="#ff4f86" stop-opacity=".95"/></radialGradient></defs>');
    var stop = os.el('circle', {cx: 0, cy: 0, r: 61, fill: 'url(#dream-s)', opacity: 0}), gear = os.el('text', {x: 0, y: 29, 'text-anchor': 'middle', 'font-family': 'Fredoka', 'font-size': 84, fill: '#fff'}), was = '', pop = 0, wave = 9;
    function pad(x, y, name, unit) {
      var b = D.div(x, y, 0, 0, 'will-change:transform'), s = D.svg(-145, -52, 290, 104, 1);
      into(b, x < 0 ? D.part('dream-pad', 0, 0, 145, 52) : D.part('dream-pad', 0, 0, 145, 52).go(0, 0, 0, -1, 1));
      into(b, s.box);
      s.add('<defs><radialGradient id="dream-p"><stop offset=".3" stop-color="#101453" stop-opacity=".72"/><stop offset="1" stop-color="#101453" stop-opacity="0"/></radialGradient></defs><ellipse cx="0" cy="-1" rx="138" ry="42" fill="url(#dream-p)"/>' + text(-100, 10, 28, name, {cn: 1, to: 'start', c: '#c9f7ee'}) + (unit ? text(106, 12, 26, unit, {to: 'end', c: '#d5dcff'}) : ''));
      return {box: b, y: y, val: s.el('text', {x: unit ? unit.length > 2 ? 34 : 62 : 104, y: 13, 'text-anchor': 'end', 'font-family': 'Fredoka', 'font-size': 38, fill: '#fff'})};
    }
    var peak = pad(-516, 922, '峰值'), best = pad(516, 922, '零百'), pads = [peak, best], gone, top;
    if (wide) { gone = pad(-962, 918, '里程', 'km'); top = pad(962, 918, '极速', 'km/h'); pads.push(gone, top); }

    /* ---- 名字 ---- */
    D.svg(-330, 10, 660, 120).add('<defs><radialGradient id="dream-n"><stop offset="0" stop-color="#0d0b3c" stop-opacity=".6"/><stop offset="1" stop-color="#0d0b3c" stop-opacity="0"/></radialGradient></defs><ellipse cx="0" cy="70" rx="320" ry="56" fill="url(#dream-n)"/>' + text(0, 66, 36, E.name, {cn: 1}) + text(0, 102, 26, E.brief, {cn: 1, c: '#cfd0ff'}));

    var idle = E.idle || E.red * 0.08, rise = 0, swim = 0, flow = 0, far = 0, mood = -1, hold = 0, wait = 0, tilt = 0, tiltV = 0, spin = 0;
    /** 光水：高低 v，跟着横向 G 晃 */
    function fill(p, v, dt, t) {
      p.go += ((v - p.v) * 60 - p.go * 9) * dt; p.v = dLim(p.v + p.go * dt, 0, 1.04); p.w = near(p.w, Math.min(1, Math.abs(p.go) * 0.6), dt * 3);
      var y0 = Y + 176 - 178 * p.v, amp = 3 + p.w * 8 + p.v * 2, half = Math.sqrt(RL * RL - (y0 - Y) * (y0 - Y)), k, j, d, X, y, px, py, lean = tilt * 0.16;
      for (k = 0; k < 2; k++) {
        d = '';
        for (j = 0; j <= 8; j++) {
          X = -half + half * 2 * j / 8; y = dLim(y0 + X * lean * (k ? 1 : 0.7) + amp * Math.sin(X * 0.026 + t * (k ? 3.1 : -2.3) + k * 2), Y - 66, Y + RL - 8);
          if (!j || j === 8) X = (j ? 1 : -1) * Math.sqrt(RL * RL - (y - Y) * (y - Y));
          if (!j) d = 'M' + dNum(p.x + X) + ' ' + dNum(y); else if (j < 8) d += j === 1 ? '' : 'Q' + dNum(p.x + px) + ' ' + dNum(py) + ' ' + dNum(p.x + (px + X) / 2) + ' ' + dNum((py + y) / 2); else d += 'Q' + dNum(p.x + px) + ' ' + dNum(py) + ' ' + dNum(p.x + X) + ' ' + dNum(y);
          px = X; py = y;
        }
        (k ? p.face : p.back).a('d', d + 'A' + RL + ' ' + RL + ' 0 ' + (y0 < Y ? 1 : 0) + ' 1 ' + d.slice(1, d.indexOf('Q')) + 'z');
      }
      p.up += dt * (0.1 + p.v * 0.42);
      for (k = 0; k < 4; k++) { j = (p.up * (1 + k * 0.13) + k * 0.27) % 1; y = p.low[k] - j * (p.low[k] - y0 - 12); p.air[k].a('cy', y > y0 + 11 ? dNum(y) : Y + 400); }
    }

    return function (v) {
      var r = dLim((v.rpm - idle) / (E.red - idle), 0, 1), run2 = v.on && v.rpm > 1, dt = dLim(v.dt || 0.016, 0, 0.1), t = v.t, fast = dLim(v.kmh / 200, 0, 1.4), i, p, k, x, y, q;
      n++;
      var first = n < 5, odd = n % 2 === 1 || first, even = n % 2 === 0 || first;
      rise += dt * (run2 ? 0.022 + r * 0.16 : 0.008);
      swim += dt * (2.2 + v.kmh / 26 + r * 5);
      flow += dt * (60 + r * 190);
      far += dt * (6 + v.kmh * 1.1);
      tiltV += ((dLim(v.lat, -1.4, 1.4) - tilt) * 40 - tiltV * 4) * dt; tilt += tiltV * dt;

      /* ---- 每一帧：指针、弧光、鲸鱼 ---- */
      var a = at(v.rpm, R.most), c = at(v.kmh, K.most), wig = v.cut ? Math.sin(t * 90) : 0;
      hand1.go(a + wig * 1.2);
      p = a > A + 0.8 ? dArc(L, Y, RR, A, a) : ''; arcs[0].a('d', p); arcs[1].a('d', p);
      if (even) { hand2.go(c); p = c > A + 0.8 ? dArc(Q, Y, RR, A, c) : ''; arcs[2].a('d', p); arcs[3].a('d', p); }
      spin = near(spin, v.launch ? -1 : dLim(v.g, -1.2, 1.2), dt * 4);
      whale.go(Math.cos(t * 1.1) * 2.4 - spin * 7 + (v.launch ? Math.sin(t * 24) * 1.6 : 0), 6 + spin * 22 + wig * 2, Math.sin(t * 1.1) * 8 - v.flash * 16);
      tail.go(Math.sin(swim) * (7 + 6 * fast + r * 5) + (v.launch ? Math.sin(t * 24) * 9 : 0));

      if (odd) {
        rpm.say(Math.round(v.rpm / 10) * 10); kmh.say(Math.round(v.kmh));
        rpm.a('fill', v.cut ? '#ffc0dc' : '#fff');
        fill(gasPool, dLim(v.gas, 0, 1), dt * 2, t);
        fin.go(Math.sin(swim * 0.55) * 13 - 4);
        k = dGear(v);
        if (k !== was) { if (was) { pop = 1; wave = 0; } was = k; gear.say(k); }
        peak.val.say(Math.round(v.peak)); best.val.say(v.best ? v.best.toFixed(1) + ' s' : '-.-');
        if (wide) { gone.val.say((v.dist / 1000).toFixed(2)); top.val.say(Math.round(v.top || 0)); }
      }
      if (even) fill(airPool, dLim((blow ? v.boost : v.load) / 100, 0, 1), dt * 2, t + 5);

      /* 挡位：换挡弹一下，水面起一圈；刹车发红 */
      if (v.launch) pop = Math.max(pop, 0.5 + 0.5 * Math.sin(t * 9));
      pop = pop < 0.01 ? 0 : near(pop, 0, dt * 7); wave += dt;
      if (odd || pop) orb.go(0, 0, Math.sin(t * 1.3) * 3, 1 + pop * 0.16);
      stop.a('opacity', v.brake ? 0.85 : 0);
      if (wave < 1.6 || first) for (i = 0; i < 2; i++) { p = dLim((wave - i * 0.22) / 1.1, 0, 1); rings[i].a('rx', Math.round(110 + p * 170)).a('ry', Math.round(20 + p * 28)).a('opacity', dNum((p ? 1 - p : 0) * 8) / 10); }

      /* 鲸鱼的眼睛：睡、睁、笑、发亮、挤成一条 */
      hold = v.cut ? 0.6 : hold - dt;
      k = !run2 ? 0 : hold > 0 ? 4 : v.launch || r > 0.7 ? 3 : r > 0.34 ? 2 : 1;
      wait = k < mood && mood !== 4 ? wait + dt : 0;
      if (mood < 0 || k > mood || mood === 4 && k !== 4 || wait > 0.35) mood = k;
      q = mood === 1 && t % 3.8 < 0.14 ? 0 : mood;
      for (i = 0; i < 5; i++) eyes[i].css('opacity', i === q ? 1 : 0);
      zs.box.fade(mood ? 0 : 1);
      if (!mood) for (i = 0; i < 3; i++) { p = (t * 0.34 + i / 3) % 1; zz[i].say('z').a('x', dNum(100 + p * 60 + Math.sin(p * 9) * 6)).a('y', dNum(276 - p * 96)).a('font-size', Math.round(30 + p * 32)).a('fill-opacity', dNum(Math.sin(p * Math.PI) * 10) / 10); }

      /* ---- 隔一帧：喷出来的星星、星尘、灯 ---- */
      q = run2 ? 0.3 + r * 0.9 : 0;
      for (i = n % 2; i < 7; i += 2) { p = (t * (0.5 + r * 0.55) + i / 7) % 1; k = (i % 3 - 1) * 0.7 + (i % 2 ? 0.3 : -0.3); spray[i].go(p * 200, 48 + k * p * (34 + 62 * r), -62 - (34 + 96 * r) * (p * 2.5 - p * p * 1.7), 0.28 + 0.4 * Math.sin(p * Math.PI) * (0.6 + r * 0.7)).fade(q * Math.sin(p * Math.PI) * 1.3); }
      for (i = n % 2; i < 8; i += 2) { if (v.kmh < 2) { dust[i].fade(0); continue; } k = 0.6 + (i % 4) * 0.25; x = HW - wrap(far * k * 4 + i * HW * 0.264, HW * 2); dust[i].go(0, x, 150 + (i * 137 % 420), 0.5 + fast * 5 * k, 0.32).fade((0.35 + fast * 0.6) * dLim((HW - Math.abs(x)) / 160, 0, 1)); }
      for (i = n % 2; i < lamps.length; i += 2) { q = lamps[i]; p = (q.at + rise * q.k) % 1; k = Math.sin(t * (2 + r * 4) + q.turn * 1.9); q.p.go(Math.sin(t * 0.7 + q.turn) * 5, q.x + Math.sin(t * 0.5 + q.turn * 2) * 14, 770 - p * 860, 1 - k * 0.045, 1 + k * 0.07).fade(Math.min(p * 7, (1 - p) * 5, 1)); }
      p = Math.round(flow) % 160; for (i = 0; i < falls.length; i++) falls[i].go(0, 0, p);

      /* 放炮：左右轮着飞过一颗流星，飞四分之三秒，两颗可以同时在天上 */
      if (v.flash > 0.6 && (v.shots !== shot || comets[0].life <= 0 && comets[1].life <= 0)) { shot = v.shots; turn = 1 - turn; q = comets[turn]; q.life = 1; q.x = shot % 2 ? -650 : 240; q.y = 28 + shot * 0.618 % 1 * 46; }
      for (i = 0; i < 2; i++) { q = comets[i]; if (q.life <= 0) continue; q.life -= dt / 0.75; p = 1 - q.life; q.p.go(17, q.x + p * 440, q.y + p * 135, 1 + 0.35 * Math.sin(p * Math.PI)).fade(q.life <= 0 ? 0 : Math.min(1, p * 9, q.life * 3)); }

      /* ---- 四帧轮一次：远的、慢的 ---- */
      i = n % 4;
      if (i === 0 || first) {
        k = v.launch ? 0.25 + 0.2 * Math.sin(t * 9) : 0;
        glow1.fade(run2 ? 0.14 + r * r * 0.72 + v.flash * 0.2 + k : 0.05); glow2.fade(run2 ? 0.12 + Math.min(1, fast) * 0.62 + k : 0.05);
        aura.fade(run2 ? dLim((r - 0.3) * 1.6, 0, 1) * (0.86 + 0.14 * Math.sin(t * 2.3)) : 0); hot.a('opacity', v.cut ? dNum((0.36 + 0.22 * Math.sin(t * 30)) * 10) / 10 : 0);
        isle.go(Math.sin(t * 0.6) * 0.6, 0, Math.sin(t * 0.8) * 5);
      }
      if (i === 1 || first) warm.box.fade(run2 ? 0.25 + r * 0.75 : 0.12);
      for (k = first ? 0 : n % 2; k < 4; k += first ? 1 : 2) clouds[k][0].go(0, 1500 - wrap(clouds[k][1] + t * clouds[k][2] + v.dist * clouds[k][3], 3400), 0);
      if (i === 2 || first) { for (k = 0; k < 4; k++) bed[k].go(0, Math.sin(t * 0.4 + k * 1.7) * 9, 0); for (k = 0; k < pads.length; k++) pads[k].box.go(0, 0, Math.sin(t * 1.1 + k * 1.6) * 2.4); lotus.go(0, 0, Math.sin(t * 1.1) * 1.6); }
      if (i === 3 || first) { for (k = 0; k < 3; k++) { p = (t * 0.9 + k / 3) % 1; foam[k].go(0, 0, 0, 1.2 + p * 3, 0.5 + p * 0.5).fade((1 - p) * 0.95); } if (beam) { k = Math.sin(t * 0.55); beam.box.go(0, 0, 0, k || 0.01, 1).fade(0.35 + 0.65 * Math.abs(k)); } }
      for (i = n % 7; i < sky.length; i += 7) sky[i].fade(0.6 + 0.4 * Math.sin(t * (1.3 + i % 3 * 0.5) + i * 2.4));
    };
  }
};
