/* 喵喵 */
LOOK.cat = {
  pics: ['cat-bg', 'cat-hills', 'cat-sail', 'cat-balloon', 'cat-cloud1', 'cat-cloud2', 'cat-tree1', 'cat-tree2', 'cat-tree3', 'cat-bush', 'cat-tulip', 'cat-sign', 'cat-wheels', 'cat-car', 'cat-stop', 'cat-puff', 'cat-star', 'cat-heart',
    'cat-dialp', 'cat-dialm', 'cat-bigp', 'cat-bigm', 'cat-hub', 'cat-fish', 'cat-wand', 'cat-head', 'cat-eara', 'cat-earb', 'cat-f0', 'cat-f1', 'cat-f2', 'cat-f3', 'cat-f4', 'cat-e1', 'cat-e3', 'cat-e4', 'cat-drop', 'cat-band', 'cat-paw', 'cat-name', 'cat-nap', 'cat-kit', 'cat-tail', 'cat-yarn'],
  fonts: ['Fredoka'], tone: '#4a4366',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, A = -135, B = 135, L = -470, Q = 470, Y = 470, HY = 430, INK = '#5d3a49', RED = '#e2486c';
    function at(v, most) { return A + (B - A) * dLim(v / most, 0, 1.015); }
    function near(a, b, k) { return a + (b - a) * dLim(k, 0, 1); }
    var i, clouds = [], n = 0;

    /* ---- 天、山、草地 ---- */
    D.div(-1400, -500, 2800, 502, 'background:#a5d6f3');
    D.pic('cat-bg', 0, 500);
    D.div(-1400, -1, 2800, 90, 'background:linear-gradient(#a5d6f3,rgba(165,214,243,0))');
    [['cat-cloud1', -1000, 96, 0.9, 5], ['cat-cloud2', -300, 150, 0.8, 8], ['cat-cloud1', 330, 84, 0.62, 6], ['cat-cloud2', 1080, 120, 1.05, 7]].forEach(function (c) { clouds.push([D.part(c[0], 0, c[2], 0, 0, c[3]), c[1], c[4]]); });
    var hills = D.part('cat-hills', 0, HY, 1400, 262), sail = D.part('cat-sail', -92, HY - 127, 75, 75, 0.56), spin = 0, sway = 0, was0 = 9;
    var balls = [[D.part('cat-balloon', 132, 236, 75, 82, 0.56), 0], [D.part('cat-balloon', 962, 150, 75, 82, 0.94), 2]];
    /* 草地上一条深一条浅，往后跑 */
    var strips = [];
    for (i = 0; i < 4; i++) strips.push(D.div(-1400, 0, 2800, 100, 'background:#fff;opacity:.12;transform-origin:0 0;will-change:transform'));

    /* ---- 路 ---- */
    var road = {x: 0, y: HY, f: 912, eye: 5, near: 10, far: 330}, rs = D.svg(-430, HY, 860, 440, 1);
    rs.add('<defs><linearGradient id="cat-r" x1="0" y1="' + HY + '" x2="0" y2="880" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#efe4f3"/><stop offset=".35" stop-color="#d9c9e6"/><stop offset="1" stop-color="#bfaad6"/></linearGradient></defs>');
    rs.add('<defs><linearGradient id="cat-v" x1="0" y1="' + HY + '" x2="0" y2="880" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7fc48f" stop-opacity="0"/><stop offset=".3" stop-color="#7fc48f" stop-opacity=".4"/><stop offset="1" stop-color="#74b985" stop-opacity=".8"/></linearGradient></defs>');
    var kerb = rs.el('path', {fill: '#fff3ee', stroke: 'url(#cat-v)', 'stroke-width': 22, 'stroke-linejoin': 'round', 'paint-order': 'stroke'}), face = rs.el('path', {fill: 'url(#cat-r)'}), rib = rs.el('path', {fill: '#f7a5b6'}), seam = rs.el('path', {fill: '#fff'});
    /** 路面和两边的白边，一次算出来 */
    function lay(o) {
      var a = '', b = '', c = '', d = '';
      for (var i = 0; i < 14; i++) {
        var z = 10 * Math.pow(33, i / 13), m = o.at(0, z), k = 912 / z, y = dNum(m[1]);
        a += (i ? 'L' : 'M') + dNum(m[0] - 3.75 * k) + ' ' + y; b = 'L' + dNum(m[0] + 3.75 * k) + ' ' + y + b;
        c += (i ? 'L' : 'M') + dNum(m[0] - 3.3 * k) + ' ' + y; d = 'L' + dNum(m[0] + 3.3 * k) + ' ' + y + d;
      }
      kerb.a('d', a + b + 'z'); face.a('d', c + d + 'z');
    }
    /** 路上成对的短条：离正中 off 米，宽 w，长 len，每 gap 米一条，画到 far 米为止 */
    function marks(o, d, off, w, len, gap, far) {
      for (var s = Math.floor((d + 10) / gap) * gap, p = ''; s < d + far; s += gap) {
        var a = Math.max(10, s - d), b = s + len - d;
        if (b <= 10) continue;
        var m = o.at(0, a), n = o.at(0, b), k = 912 / a, q = 912 / b;
        for (var i = -1; i < 2; i += 2) p += 'M' + Math.round(m[0] + (i * off - w) * k) + ' ' + Math.round(m[1]) + 'L' + dNum(n[0] + (i * off - w) * q) + ' ' + dNum(n[1]) + 'H' + dNum(n[0] + (i * off + w) * q) + 'L' + Math.round(m[0] + (i * off + w) * k) + ' ' + Math.round(m[1]) + 'z';
      }
      return p;
    }

    /* ---- 路边的树、花、牌子：一格 15 米，跑过去的回到最远处 ---- */
    var side = D.div(0, 0, 0, 0, 'z-index:0'), things = [], KINDS = [['cat-tree1', 110, 244, 4.4], ['cat-tulip', 95, 124, 1.5], ['cat-tree2', 110, 244, 4], ['cat-bush', 110, 134, 1.9], ['cat-tree3', 85, 244, 4.6], ['cat-sign', 80, 184, 2.3], ['cat-tree2', 110, 244, 4.6], ['cat-bush', 110, 134, 1.6], ['cat-tree1', 110, 244, 3.8], ['cat-tulip', 95, 124, 1.7], ['cat-tree3', 85, 244, 4], ['cat-bush', 110, 134, 2], ['cat-tree1', 110, 244, 4.8], ['cat-tulip', 95, 124, 1.5]], STEP = 16, LOT = KINDS.length;
    if (D.wide) KINDS = KINDS.concat([['cat-tree2', 110, 244, 5], ['cat-tree3', 85, 244, 5.2], ['cat-bush', 110, 134, 2.4], ['cat-tree1', 110, 244, 5], ['cat-tulip', 95, 124, 2], ['cat-tree1', 110, 244, 4.6]]);
    KINDS.forEach(function (k, i) { var p = D.part(k[0], 0, 0, k[1], k[2]); p.css('position', 'absolute'); side.el.appendChild(p.el); things.push({p: p, big: k[3] / k[2], low: k[3] < 2.5, i: i < LOT ? i : (i - LOT) * 2 + 1, out: i >= LOT ? (i * 7 % 5) * 3.4 + 12 : 0}); });

    /* ---- 小车 ---- */
    var CX = 0, CY = 752, k0 = 0.84, puffs = [], burst = [], phase = 0;
    var wheels = D.part('cat-wheels', CX, CY, 130, 208, k0);
    for (i = 0; i < 3; i++) puffs.push(D.part('cat-puff', 0, 0, 45, 44));
    var car = D.part('cat-car', CX, CY - 7, 130, 208, k0), stop1 = D.part('cat-stop', CX, CY - 7, 110, 110, k0), stop2 = D.part('cat-stop', CX, CY - 7, -20, 110, k0);
    for (i = 0; i < 6; i++) burst.push(D.part(i % 2 ? 'cat-heart' : 'cat-star', 0, 0, 22, 22));

    /* ---- 两只大圆表 ---- */
    function shade(id, color, a, from) { return '<radialGradient id="' + id + '"><stop offset="' + from + '" stop-color="' + color + '" stop-opacity="' + a + '"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient>'; }
    D.svg(-790, 160, 1580, 700).add('<defs>' + shade('cat-s', '#3f6b52', 0.38, 0) + shade('cat-u', '#6d3f5c', 0.5, 0.86) + shade('cat-w', '#a5627c', 0.5, 0.6) + '</defs>' + [L, Q].map(function (x) { return '<ellipse cx="' + x + '" cy="815" rx="250" ry="34" fill="url(#cat-s)"/><circle cx="' + x + '" cy="' + (Y + 16) + '" r="304" fill="url(#cat-u)"/>'; }).join(''));
    /** 表后面的一团光：转速、车速高了亮起来 */
    function halo(x, id) { var h = D.svg(x - 350, Y - 350, 700, 700); h.add('<defs><radialGradient id="' + id + '"><stop offset=".78" stop-color="#fffbd6"/><stop offset=".86" stop-color="#fff3b0" stop-opacity=".7"/><stop offset="1" stop-color="#fff0b8" stop-opacity="0"/></radialGradient></defs><circle cx="' + x + '" cy="' + Y + '" r="348" fill="url(#' + id + ')"/>'); h.box.css('willChange', 'opacity'); return h.box; }
    var glow1 = halo(L, 'cat-g1'), glow2 = halo(Q, 'cat-g2');
    var ears = [[L, 'cat-bigp', -1], [L, 'cat-bigp', 1], [Q, 'cat-bigm', -1], [Q, 'cat-bigm', 1]].map(function (e) { return [D.part(e[1], e[0] + e[2] * 135, Y - 209, 86, 170), e[2]]; });
    D.pic('cat-dialp', L, Y + 5);
    D.pic('cat-dialm', Q, Y + 5);
    var s = D.svg(-760, 170, 1520, 600), N = R.n * (R.n > 6 ? 4 : R.n > 5 ? 6 : 8), M = K.n > 7 ? K.n * 4 : K.n * 6;
    /** 一圈糖豆：n 颗，按走到几成上色 */
    function beads(x, n, tone) {
      var gap = 2.1, one = (B - A) / n;
      return '<path d="' + dArc(x, Y, 205, A, B) + '" fill="none" stroke="#c98f96" stroke-opacity=".20" stroke-width="27" stroke-linecap="round"/><path d="' + dArc(x, Y, 205, A, B) + '" fill="none" stroke="#fffaf4" stroke-width="21" stroke-linecap="round"/>'
        + dRun(n, function (i) { var a = A + one * i + gap, b = A + one * (i + 1) - gap, c = tone((i + 0.5) / n); return '<path d="' + dArc(x, Y, 205, a, b) + '" fill="none" stroke="' + c[1] + '" stroke-width="14" stroke-linecap="round"/><path d="' + dArc(x, Y, 206, a, b) + '" fill="none" stroke="' + c[0] + '" stroke-width="11" stroke-linecap="round"/><path d="' + dArc(x, Y, 208.5, a, b) + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.6" stroke-linecap="round"/>'; });
    }
    var MINT = ['#8fdcc0', '#6cc3a5'], LEMON = ['#ffd77a', '#eab953'], PINK = ['#fb8fa6', '#e56a86'];
    function digits(x, n, say, size, red) { return dRun(n + 1, function (i) { var a = A + (B - A) * i / n, p = dAt(x, Y, 153 + (n > 9 && size < 36 ? 1 : 0), a), t = dAt(x, Y, 221, a); return '<circle cx="' + dNum(t[0]) + '" cy="' + dNum(t[1]) + '" r="4" fill="' + (red(i) ? RED : '#b98a99') + '"/><text x="' + dNum(p[0]) + '" y="' + dNum(p[1] + size * 0.35) + '" font-size="' + size + '" text-anchor="middle" font-family="Fredoka" fill="' + (red(i) ? RED : INK) + '">' + say(i) + '</text>'; }); }
    s.add(beads(L, N, function (k) { k *= R.most; return k > R.red ? PINK : k > R.red * 0.7 ? LEMON : MINT; }) + digits(L, R.n, R.say, R.n > 9 ? 40 : 46, function (i) { return i * R.each >= R.red; })
      + beads(Q, M, function (k) { return k > 0.82 ? PINK : k > 0.55 ? LEMON : MINT; }) + digits(Q, K.n, K.say, K.n > 11 ? 30 : K.n > 9 ? 32 : 35, function () { return false; }));
    /* 没走到的糖豆盖一层奶油色，看着就淡了 */
    var cs = D.svg(-760, 200, 1520, 480, 1), cover1 = cs.el('path', {fill: 'none', stroke: '#fff6ec', 'stroke-opacity': 0.8, 'stroke-width': 18, 'stroke-linecap': 'round'}), cover2 = cs.el('path', {fill: 'none', stroke: '#fff6ec', 'stroke-opacity': 0.8, 'stroke-width': 18, 'stroke-linecap': 'round'});
    var fish = D.part('cat-fish', L, Y, 32, 220), wand = D.part('cat-wand', Q, Y, 37, 220);
    D.svg(Q - 150, Y - 150, 300, 310).add('<circle cx="' + Q + '" cy="' + (Y + 9) + '" r="127" fill="url(#cat-u)"/>');
    D.pic('cat-hub', Q, Y + 3, {s: 0.95});

    /* ---- 猫头：整个装在一个盒子里一起动 ---- */
    var cat = D.div(L, Y + 2, 0, 0, 'will-change:transform');
    function piece(name, x, y, ox, oy, k) { var p = D.part(name, x, y, ox, oy, k); p.css('position', 'absolute'); cat.el.appendChild(p.el); return p; }
    var ka = 0.78, ear1 = piece('cat-eara', -58, -39, 47, 92, ka), ear2 = piece('cat-earb', 58, -39, 47, 92, ka);
    piece('cat-head', 0, 0, 130, 124, ka);
    var FY = 10, mouths = [0, 1, 2, 3, 4].map(function (n) { return piece('cat-f' + n, 0, FY, 105, 65, ka); }), eyes = {1: [piece('cat-e1', 0, FY, 70, 30, ka)], 3: [piece('cat-e3', 0, FY, 75, 32, ka)], 4: [piece('cat-e4', -44 * ka, FY - 1, 24, 24, ka), piece('cat-e4', 44 * ka, FY - 1, 24, 24, ka)]};
    var sweat = [piece('cat-drop', 70, -42, 15, 21, 0.8), piece('cat-drop', -76, -34, 15, 21, 0.66)];
    var bs0 = D.svg(L - 20, Y, 70, 60, 1), zs = D.svg(L - 20, 60, 160, 190, 1), zz = [0, 1, 2].map(function () { return zs.el('text', {x: 0, y: 0, 'font-family': 'Fredoka', 'text-anchor': 'middle', fill: '#8d7bd0'}); }), bub = bs0.el('circle', {cx: L + 14, cy: Y + 30, r: 1, fill: '#d6f0fb', 'fill-opacity': 0.75, stroke: '#8cc6e6', 'stroke-width': 2});
    var mood = -1, hold = 0, wait = 0, show = [0, 0, 0, 0, 0], flick = 0;

    /* ---- 数字 ---- */
    var n1 = D.svg(L - 110, Y + 95, 220, 110, 1), rpm = n1.el('text', {x: L, y: Y + 152, 'text-anchor': 'middle', 'font-family': 'Fredoka', 'font-size': 50, fill: INK});
    s.add('<text x="' + L + '" y="' + (Y + 184) + '" text-anchor="middle" font-family="Fredoka" font-size="27" fill="#a77d8b">' + R.unit + ' r/min</text>');
    var n2 = D.svg(Q - 115, Y - 80, 230, 140, 1), kmh = n2.el('text', {x: Q, y: Y + 34, 'text-anchor': 'middle', 'font-family': 'Fredoka', 'font-size': 122, fill: '#e2607f'});
    D.svg(Q - 100, Y + 40, 200, 50).add('<text x="' + Q + '" y="' + (Y + 74) + '" text-anchor="middle" font-family="Fredoka" font-size="34" fill="#8a6a77">km/h</text>');

    /* ---- 冒出来的星星和爱心 ---- */
    var joy = [], happy = 0;
    for (i = 0; i < 6; i++) joy.push(D.part(i % 3 === 1 ? 'cat-heart' : 'cat-star', 0, 0, 22, 22));

    /* ---- 宽屏两翼：睡着的猫，和看毛线球的猫。球跟着横向 G 滚 ---- */
    var nap = D.part('cat-nap', -975, 868, 158, 182), tail = D.part('cat-tail', 1040, 872, 14, 152), kit = D.part('cat-kit', 1002, 876, 112, 272, 0.95), yarn = D.part('cat-yarn', 852, 832, 60, 60, 0.9), roll = 0;

    /* ---- 下面的花边毯子 ---- */
    D.div(-1440, 846, 2880, 160, 'background:url(dash/cat-band.webp) repeat-x');
    D.div(-1400, 1000, 2800, 500, 'background:#f6e2d6');
    var b = D.svg(-1200, 900, 2400, 100), blow = E.turbo || E.blower;
    function pocket(x, w, mint) { return '<rect x="' + x + '" y="926" width="' + w + '" height="60" rx="30" fill="#e7b9b4" fill-opacity=".45"/><rect x="' + x + '" y="928" width="' + w + '" height="60" rx="30" fill="#fffdf9"/><rect x="' + (x + 5) + '" y="933" width="' + (w - 10) + '" height="50" rx="25" fill="none" stroke="' + (mint ? '#8fd3bd' : '#f3a6b6') + '" stroke-width="2.4" stroke-dasharray="9 8" stroke-linecap="round"/>'; }
    function word(x, y, t, w, c) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="28" text-anchor="' + (w || 'start') + '" fill="' + (c || '#8a6473') + '">' + t + '</text>'; }
    function tube(x, w) { return '<rect x="' + x + '" y="944" width="' + w + '" height="28" rx="14" fill="#f3e3dc"/><rect x="' + (x + 2) + '" y="944" width="' + (w - 4) + '" height="9" rx="4.5" fill="#caa39b" fill-opacity=".28"/>'; }
    b.add(pocket(-744, 250) + word(-718, 968, '峰值') + pocket(-478, 344) + word(-452, 968, '油门') + tube(-382, 222)
      + pocket(134, 344, 1) + word(160, 968, blow ? (E.turbo ? '涡轮' : '增压') : '进气') + tube(230, 222) + pocket(494, 250, 1) + word(520, 968, '零百')
      + (D.wide ? pocket(-1146, 350) + word(-1120, 968, '里程') + pocket(796, 350, 1) + word(822, 968, '极速') : ''));
    var bs = D.svg(-1200, 930, 2400, 60, 1), gasBar = bs.el('rect', {x: -382, y: 944, width: 28, height: 28, rx: 14, fill: '#fb8fa6'}), airBar = bs.el('rect', {x: 230, y: 944, width: 28, height: 28, rx: 14, fill: '#7dd0b4'});
    bs.add('<path d="M-366 951h186M246 951h186" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>');
    function val(x) { return bs.el('text', {x: x, y: 970, 'text-anchor': 'end', 'font-family': 'Fredoka', 'font-size': 38, fill: INK}); }
    var peak = val(-516), best = val(722), gone = val(-822), top = val(1120);
    D.svg(-130, 780, 260, 230).add('<ellipse cx="0" cy="912" rx="116" ry="104" fill="url(#cat-w)"/>');
    var paw = D.part('cat-paw', 0, 902, 115, 112), gs = D.svg(-70, 880, 140, 100, 1), gear = gs.el('text', {x: 0, y: 958, 'text-anchor': 'middle', 'font-family': 'Fredoka', 'font-size': 84, fill: '#fff'}), was = '', press = 0;

    /* ---- 名牌 ---- */
    D.svg(-270, 20, 540, 140).add([34, 24, 14, 6].map(function (w) { return '<rect x="-230" y="44" width="460" height="90" rx="44" fill="none" stroke="#8a5a78" stroke-opacity=".07" stroke-width="' + w + '"/>'; }).join(''));
    [-120, 120].forEach(function (x) { D.div(x - 7.5, -500, 15, 503, 'background:linear-gradient(90deg,#8cc4ae,#a5d9c6 40%,#8cc4ae)'); });
    D.pic('cat-name', 0, 64);
    D.svg(-240, 40, 480, 90).add('<g text-anchor="middle" font-family="H" font-weight="700"><text x="0" y="76" font-size="34" fill="' + INK + '">' + E.name + '</text><text x="0" y="110" font-size="26" fill="#a77d8b">' + E.brief + '</text></g>');

    var idle = E.idle || E.red * 0.08;
    return function (v) {
      var r = dLim((v.rpm - idle) / (E.red - idle), 0, 1), run = v.on && v.rpm > 1, dt = dLim(v.dt || 0.016, 0, 0.1), t = v.t, fast = dLim(v.kmh / 200, 0, 1), i, p, z, y, y2, k, h;
      n++;
      var even = n % 2 === 0 || n < 5, odd = n % 2 === 1 || n < 5;                 // 要紧的每帧都动，别的单双帧轮着来

      /* ---- 每一帧：路、草地、路边的东西、小车、指针 ---- */
      for (i = 0; i < 4; i++) { z = 9 + (((i * 30 - v.dist) % 120) + 120) % 120; y = HY + 4560 / (z + 15); y2 = HY + 4560 / z; strips[i].go(0, 0, y, 1, (y2 - y) / 100); }
      var o = dRoad(road, v);
      if (even) lay(o);                                                            // 边线弯得慢，隔一帧算一次
      rib.a('d', marks(o, v.dist, 3.52, 0.23, 3.4, 7, 48)); seam.a('d', marks(o, v.dist, 1.25, 0.09, 4, 9, 58));
      for (i = 0; i < things.length; i++) {
        p = things[i]; k = Math.ceil((v.dist + 7 - p.i * STEP) / (STEP * LOT)); z = p.i * STEP + k * STEP * LOT - v.dist; h = p.i + k * LOT;
        if (h !== p.h) { p.h = h; p.p.css('zIndex', 90000 - h % 80000); } else if (z > 50 && (n + i) % 4 || p.out && (n + i) % 2) continue;        // 远的动得慢，四帧挪一次；两边的隔一帧
        k = o.at((h % 2 ? 1 : -1) * ((p.low ? 4.7 : 5.6) + (h * 7 % 5) * 0.7 + p.out), z);
        p.p.go(0, k[0], k[1], 912 / z * p.big).fade(z < 12 ? (z - 7) / 3 : (STEP * LOT - z) / 40);
      }
      /* 小车：跟着路，弯里侧一点，一直在颠 */
      var bob = run ? Math.sin(t * 13) * (0.7 + fast * 1.6) + Math.sin(t * 47) * (0.3 + v.load * 0.006) : 0, lean = dLim(v.lat, -1.5, 1.5), cx = o.at(0, 14)[0] + lean * 9, wig = v.launch ? Math.sin(t * 21) : 0;     // 弹射起步前：压低，左右晃
      wheels.go(0, cx, 0);
      car.go(-lean * 3.2 + wig * 1.8, cx + wig * 4, bob + (v.launch ? 5 : dLim(v.g, -1.5, 1.5) * 3), v.launch ? 1.03 : undefined, v.launch ? 0.965 : undefined);
      if (v.brake) { stop1.go(-lean * 3.2, cx, bob).fade(1); stop2.go(-lean * 3.2, cx, bob).fade(1); } else { stop1.fade(0); stop2.fade(0); }
      var a = at(v.rpm, R.most), c = at(v.kmh, K.most);
      fish.go(a + (v.cut ? Math.sin(t * 90) * 1.4 : 0)); wand.go(c);

      /* ---- 单帧：糖豆、数字、下面一排 ---- */
      if (odd) {
        cover1.a('d', a > B - 1.5 ? '' : dArc(L, Y, 205, a + 1.5, B)); cover2.a('d', c > B - 1.5 ? '' : dArc(Q, Y, 205, c + 1.5, B));
        rpm.say(Math.round(v.rpm / 10) * 10);
        kmh.say(Math.round(v.kmh));
        gasBar.a('width', Math.round(28 + 194 * dLim(v.gas, 0, 1)));
        airBar.a('width', Math.round(28 + 194 * dLim((blow ? v.boost : v.load) / 100, 0, 1)));
        peak.say(Math.round(v.peak));
        best.say(v.best ? v.best.toFixed(1) + ' s' : '-.-');
        if (D.wide) { gone.say((v.dist / 1000).toFixed(2) + ' km'); top.say(Math.round(v.top || 0) + ' km/h'); }
        k = dGear(v);
        if (k !== was) { if (was) press = 1; was = k; gear.say(k); }
      }
      if (v.launch) press = Math.max(press, 0.5 + 0.5 * Math.sin(t * 9));
      if (press) { press = press < 0.01 ? 0 : near(press, 0, dt * 9); p = 1 - press * 0.13; paw.go(0, 0, press * 5, p); gs.box.go(0, 0, press * 5, p); }

      /* 猫：睡、醒、开心、兴奋、晕。往上变得快，往回慢半拍 */
      hold = v.cut ? 0.7 : hold - dt;
      var want = !run ? 0 : v.launch ? 3 : hold > 0 ? 4 : r > 0.68 ? 3 : r > 0.3 ? 2 : r > 0.05 || v.gas > 0.05 ? 1 : 0;
      wait = want < mood && mood !== 4 ? wait + dt : 0;
      if (mood < 0) { mood = want; show[mood] = 1; } else if (want > mood || mood === 4 && want !== 4 || wait > 0.35) mood = want;
      for (i = 0; i < 5; i++) { k = i === mood ? 1 : 0; if (show[i] === k && n > 4) continue; show[i] = Math.abs(show[i] - k) < 0.02 ? k : near(show[i], k, dt * 14); mouths[i].fade(show[i]); if (eyes[i]) for (h = 0; h < eyes[i].length; h++) eyes[i][h].fade(show[i]); }
      happy = near(happy, run ? dLim((r - 0.55) * 3, 0, 1) : 0, dt * 5);
      sway = near(sway, -dLim(v.lat, -1.5, 1.5) * 26, dt * 2);
      spin += dt * (16 + v.kmh * 0.9 + r * 60);
      phase += dt * (0.9 + r * 2.2);

      /* ---- 双帧：猫、远处、光、冒出来的小东西 ---- */
      if (!even) return;
      cat.go([Math.sin(t * 0.8) * 1.5, Math.sin(t * 1.4) * 1.2, Math.sin(t * 5.4) * 3, Math.sin(t * 10) * 2.4, Math.sin(t * 8) * 5][mood], mood === 4 ? Math.cos(t * 8) * 4 : 0, [Math.sin(t * 1.7) * 2, 0, -Math.abs(Math.sin(t * 5.4)) * 4, -Math.abs(Math.sin(t * 10)) * 7, 0][mood], 1 + (mood ? 0.004 : 0.014) * Math.sin(t * 1.7));
      var ex = Math.sin(a * Math.PI / 180) * 5, ey = -Math.cos(a * Math.PI / 180) * 4, wink = t % 3.4 < 0.13 ? 0.12 : 1;
      if (show[1]) eyes[1][0].go(0, ex, ey, 1, wink);
      if (show[3]) { p = 1 + 0.05 * Math.sin(t * 14); eyes[3][0].go(0, ex * 0.6, ey * 0.6, p, p * wink); }
      if (show[4]) { eyes[4][0].go(t * 420 % 360); eyes[4][1].go(-t * 420 % 360); }
      for (i = 0; i < 2; i++) if (!show[4]) sweat[i].fade(0); else { p = (t * 1.5 + i * 0.5) % 1; sweat[i].go(i ? 14 : -14, (i ? -1 : 1) * p * 12, p * 34, 0.7 + p * 0.3).fade(show[4] * (1 - p) * 1.4); }
      zs.box.fade(show[0]); bs0.box.fade(show[0]);
      if (show[0]) { for (i = 0; i < 3; i++) { p = (t * 0.34 + i / 3) % 1; zz[i].say('z').a('x', dNum(L + 6 + p * 74 + Math.sin(p * 9) * 6)).a('y', dNum(192 - p * 104)).a('font-size', Math.round(34 + p * 34)).a('fill-opacity', dNum(Math.sin(p * Math.PI) * 10) / 10); } bub.a('r', dNum(11 + 7 * Math.sin(t * 1.7))); }
      /* 放炮抖耳朵，平时隔一会儿也动一下 */
      if (t - flick > 5.2 || t < flick) flick = t;
      k = t - flick < 0.4 ? Math.sin((t - flick) * 32) * 5 * (1 - (t - flick) / 0.4) : 0;
      for (i = 0; i < 4; i++) ears[i][0].go(ears[i][1] * (24 + v.flash * (7 + 8 * Math.sin(t * 60 + i))) + (i % 3 ? 0 : k));
      k = v.flash * 14 * Math.sin(t * 60) + (mood === 4 ? 16 : 0) + (mood ? 0 : 8) + (v.launch ? 26 : 0);
      ear1.go(-13 - k); ear2.go(13 + k);

      h = n >> 1;
      if (h % 2 || n < 5) {
        for (i = 0; i < 4; i++) if (n < 5 || (h >> 1) % 4 === i) { p = clouds[i]; p[0].go(0, ((p[1] + t * p[2] + 6400) % 3200) - 1700, 0); }
        p = balls[(h >> 1) % 2]; p[0].go(Math.sin(t * 0.7 + p[1]) * 3, was0 * 0.6 + Math.sin(t * 0.31 + p[1]) * 12, Math.sin(t * 0.9 + p[1]) * 9);
        if (Math.abs(sway - was0) > 0.3) { was0 = sway; hills.go(0, sway, 0); }
        if (D.wide) { roll = near(roll, dLim(v.lat, -1.2, 1.2) * 46, dt * 20); kit.go(roll * -0.05, 0, 0); nap.go(0, 0, 0, 1, 1 + 0.012 * Math.sin(t * 1.5)); }
      } else {
        glow1.fade(run ? 0.06 + r * r * 0.8 + (v.cut ? 0.15 * Math.sin(t * 40) : 0) + (v.launch ? 0.3 + 0.2 * Math.sin(t * 9) : 0) : 0); glow2.fade(run ? fast * fast * 0.7 : 0);
        if (D.wide) { yarn.go(roll * 1.27, roll, 0); tail.go(Math.sin(t * (2 + r * 3)) * 9); }
      }
      sail.go(spin % 360, was0, 0);
      i = h % 3; p = (phase + i / 3) % 1;
      puffs[i].go(0, cx + (i % 2 ? 34 : -34) * (1 + p * 0.5), CY - 8 + p * 26 - p * p * 34, 0.16 + p * (0.34 + r * 0.3 + (v.launch ? 0.5 : 0))).fade(run ? (1 - p) * (0.75 + v.flash * 0.25) : 0);
      for (i = 0; i < 6; i++) if (v.flash < 0.02) burst[i].fade(0); else { p = 1 - v.flash; k = (i * 60 + v.shots * 37) * Math.PI / 180; burst[i].go(i * 50 + p * 160, cx + (i % 2 ? 34 : -34) + Math.cos(k) * p * 96, CY - 14 + Math.sin(k) * p * 52 - p * 20, 0.3 + v.flash * 0.75).fade(v.flash * 1.6); }
      /* 高兴了冒星星和爱心 */
      if (happy < 0.02) for (i = 0; i < 6; i++) joy[i].fade(0);
      else for (i = h % 2; i < 6; i += 2) { p = (t * 0.7 + i * 0.377) % 1; k = (i % 3 - 1) * 92 + (i < 3 ? L : Q); joy[i].go(Math.sin(t * 3 + i) * 24, k + Math.sin(p * 6 + i) * 14, 214 - p * 130 - (i % 2) * 14, 0.45 + 0.55 * Math.sin(p * Math.PI)).fade(happy * Math.sin(p * Math.PI) * 1.2); }
    };
  }
};
