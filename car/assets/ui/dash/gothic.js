/* 哥特：走不完的尖拱长廊，两扇玫瑰花窗做表，红光从花格后面透出来 */
LOOK.gothic = {
  pics: ['gothic-front', 'gothic-lit', 'gothic-glass', 'gothic-pane', 'gothic-arch', 'gothic-sword', 'gothic-hub', 'gothic-flame', 'gothic-smoke'], fonts: ['Gotisch', 'Cinzel'], tone: '#060608',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, GX = 486, GY = 505, A = -135, B = 135, HOR = 520, F = 600, blow = E.turbo || E.blower, i;
    var INK = '#f1e9e2', DIM = '#b3aaa8', RED = '#ff4a38', DARK = '#070608', ROMAN = ['N', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
    var rev = function (v) { return A + (B - A) * dLim(v / R.most, 0, 1.01); }, spd = function (v) { return A + (B - A) * dLim(v / K.most, 0, 1.01); };
    var RND = [], seed = 5;
    for (i = 0; i < 256; i++) { seed = seed * 16807 % 2147483647; RND.push(seed / 2147483647); }
    var rnd = function (n) { return RND[n & 255]; };
    var word = function (x, y, t, z, f, o) { o = o || {}; return '<text x="' + x + '" y="' + y + '" font-size="' + z + '" fill="' + (o.fill || INK) + '" text-anchor="' + (o.to || 'middle') + '" font-family="' + f + '" font-weight="' + (f === 'H' ? 700 : 400) + '"' + (o.edge ? ' stroke="' + DARK + '" stroke-width="' + o.edge + '" stroke-linejoin="round" paint-order="stroke"' : '') + '>' + t + '</text>'; };

    /* ---- 长廊：地砖、一道道拱，都往身后走；路怎么弯，它就怎么弯 ---- */
    var hall = D.div(0, 0, 0, 0, 'z-index:0;will-change:transform');
    var into = function (n) { var b = n.box || n; b.css('position', 'absolute').css('maxWidth', 'none'); hall.el.appendChild(b.el); return n; };
    into(D.div(-240, 150, 480, 750, 'background:linear-gradient(#070508,#0c0709 45%,#0a0607)'));
    var far = into(D.div(-260, 195, 520, 520, 'background:radial-gradient(closest-side,rgba(255,214,176,1),rgba(255,92,64,.85) 13%,rgba(206,20,26,.55) 38%,rgba(120,8,16,.22) 68%,rgba(90,0,10,0));will-change:transform,opacity'));
    var end = into(D.part('gothic-glass', 0, HOR - 26, 160, 160, 0.17));
    var S = into(D.svg(-240, 500, 480, 410, 1));
    S.add('<defs><linearGradient id="gothic-f" gradientUnits="userSpaceOnUse" x1="0" y1="526" x2="0" y2="900"><stop offset="0" stop-color="#ff4a38" stop-opacity=".9"/><stop offset=".16" stop-color="#a81a18" stop-opacity=".8"/><stop offset=".6" stop-color="#4a0c10" stop-opacity=".8"/><stop offset="1" stop-color="#1c0609"/></linearGradient><linearGradient id="gothic-t" gradientUnits="userSpaceOnUse" x1="0" y1="526" x2="0" y2="900"><stop offset="0" stop-color="#1c0507" stop-opacity=".6"/><stop offset=".3" stop-color="#120509"/><stop offset="1" stop-color="#0b080b"/></linearGradient></defs>');
    var floor = S.el('path', {fill: 'url(#gothic-f)'}), tile = S.el('path', {fill: 'url(#gothic-t)'});
    var N = 8, GAP = 9, arch = [], num = [];
    for (i = 0; i < N; i++) arch.push(into(D.part('gothic-arch', 0, 0, 270, 430)));
    var gloom = into(D.div(-240, 150, 480, 760, 'z-index:2000000;background:linear-gradient(rgba(4,3,5,.78),rgba(4,3,5,.55) 50%,rgba(4,3,5,.8));will-change:opacity'));
    var fog = [[0, 590, 2.2], [0, 770, 2.6]].map(function (q) { return into(D.part('gothic-smoke', q[0], q[1], 100, 50, q[2])).css('zIndex', 2000001).fade(0.35); });

    /* ---- 花窗后面的光：一张暗的垫着，一张亮的跟着油门 ---- */
    var glass = [], panes = [];
    [-1, 1].forEach(function (m) {
      D.div(m * GX - 160, GY - 160, 320, 320, 'background:#050304;border-radius:160px');
      D.pic('gothic-glass', m * GX, GY, {a: 0.16}); glass.push(D.pic('gothic-glass', m * GX, GY).css('willChange', 'opacity'));
      if (D.wide) { D.div(m * 972 - 156, 210, 312, 600, 'background:#050304'); D.pic('gothic-pane', m * 972, 520, {s: 2, a: 0.15}); panes.push(D.pic('gothic-pane', m * 972, 520, {s: 2}).css('willChange', 'opacity')); }
    });

    D.pic('gothic-front', 0, 500);
    D.div(-1400, -600, 2800, 602, 'background:#08080b'); D.div(-1400, 998, 2800, 600, 'background:#09090c');          // 窄屏上下露出来的地方
    var rim = D.pic('gothic-lit', 0, 500, {s: 2.5}).css('willChange', 'opacity');
    var halo = [-1, 1].map(function (m) { return D.div(m * GX - 300, GY - 300, 600, 600, 'background:radial-gradient(closest-side,rgba(255,48,44,.40),rgba(255,30,34,.19) 45%,rgba(220,10,20,0));will-change:opacity'); });

    /* ---- 刻度和数字 ---- */
    var L = D.svg(-GX - 240, GY - 240, 480, 480, 1), Q = D.svg(GX - 240, GY - 240, 480, 480, 1);
    var fan = function (id, x, a, b) { return '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + x + '" cy="' + GY + '" r="237"><stop offset=".67" stop-color="' + a + '" stop-opacity="0"/><stop offset=".90" stop-color="' + a + '" stop-opacity=".30"/><stop offset="1" stop-color="' + b + '" stop-opacity=".95"/></radialGradient>'; };
    L.add('<defs>' + fan('gothic-a', -GX, '#ff2426', '#ff5048') + fan('gothic-r', -GX, '#ff7a30', '#ffd27a') + '</defs>'); Q.add('<defs>' + fan('gothic-b', GX, '#ff2426', '#ff5048') + '</defs>');
    var sweep = L.el('path', {fill: 'url(#gothic-a)'}), over = L.el('path', {fill: 'url(#gothic-r)'}), sweep2 = Q.el('path', {fill: 'url(#gothic-b)'});
    var limit = L.el('path', {d: dRing(-GX, GY, 228, 238, A, B), fill: '#ff5a3a', 'fill-opacity': 0.8, opacity: 0});
    var s = D.svg(-783, 0, 1566, 1000), sub = R.n > 8 ? 5 : 10, kn = K.each === 40 ? 4 : 2;
    var face = function (x, n, m, say, hot, z) {
      return '<path d="' + dTicks(x, GY, 220, 236, A, B, n * m, m) + '" stroke="#b9b2b4" stroke-width="2.4"/>'
        + '<path d="' + dRun(n + 1, function (i) { var a = A + (B - A) * i / n; return 'M' + dPt(dAt(x, GY, 236, a - 1.5)) + 'L' + dPt(dAt(x, GY, 208, a)) + 'L' + dPt(dAt(x, GY, 236, a + 1.5)) + 'z'; }) + '" fill="#f6f0ec"/>'
        + dRun(n + 1, function (i) { var p = dAt(x, GY, z < 50 ? 183 : 184, A + (B - A) * i / n); return word(dNum(p[0]), dNum(p[1] + z * 0.34), say(i), z, 'Gotisch', {fill: hot(i) ? '#ff6a55' : INK, edge: 6}); });
    };
    s.add('<path d="' + dRing(-GX, GY, 228, 237, rev(R.red), B) + '" fill="#d3182a"/>'
      + face(-GX, R.n, sub, R.say, function (i) { return i * R.each >= R.red; }, R.n > 9 ? 52 : 60) + face(GX, K.n, kn, K.say, function () { return false; }, K.n > 10 ? 36 : K.n > 7 ? 41 : 46));
    var rpm = D.svg(-GX - 110, GY + 148, 220, 56, 1).el('text', {x: -GX, y: GY + 198, 'font-size': 60, 'text-anchor': 'middle', 'font-family': 'Gotisch', fill: INK});
    s.add(word(-GX, GY + 226, R.unit, 27, 'Gotisch', {fill: DIM, edge: 6}) + word(GX, GY + 208, 'km/h', 32, 'Gotisch', {fill: DIM, edge: 6}));

    var pin = D.part('gothic-sword', -GX, GY, 32, 250), pin2 = D.part('gothic-sword', GX, GY, 32, 250);
    D.pic('gothic-hub', -GX, GY); D.pic('gothic-hub', GX, GY);

    /* ---- 烛火：亮几支就是多少 ---- */
    var wick = function (i) { return Math.round(GY + Math.sqrt(304 * 304 - Math.pow((i - 4.5) * 36, 2)) + 26); }, fire = [];
    [-1, 1].forEach(function (m) { for (var j = 0; j < 10; j++) fire.push({n: D.part('gothic-flame', m * GX + (j - 4.5) * 36, wick(j) - 2, 32, 80).fade(0), k: 0}); });
    var plate = function (x, t) { var w = t.length * 30 + 26; return '<path d="M' + (x - w / 2) + ' 866h' + w + 'l8 17l-8 17h' + -w + 'l-8 -17z" fill="#0b0a0d" stroke="#8d8890" stroke-width="2.5"/>' + word(x, 893, t, 28, 'H', {fill: '#d8cfca'}); };
    s.add(plate(-GX, blow ? (E.turbo ? '涡轮' : '增压') : '进气') + plate(GX - 92, '油门') + plate(GX + 92, '刹车'));

    /* ---- 盾牌、挡位、边上的字 ---- */
    var T = D.svg(-1400, 0, 2800, 1000), text = function (x, y, z, to, f) { return T.el('text', {x: x, y: y, 'font-size': z, 'text-anchor': to, 'font-family': 'Gotisch', fill: f || INK}); };
    T.add('<defs><linearGradient id="gothic-m" gradientUnits="userSpaceOnUse" x1="0" y1="62" x2="0" y2="186"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#efe6e2"/><stop offset="1" stop-color="#a89ca0"/></linearGradient></defs>');
    var kmhGlow = text(0, 174, 172, 'middle', 'none').a('stroke', '#ff3524').a('stroke-width', 9).a('stroke-linejoin', 'round').a('stroke-opacity', 0.35), kmh = text(0, 174, 172, 'middle', 'url(#gothic-m)');
    T.add(word(0, 232, 'km/h', 34, 'Gotisch', {fill: DIM}));
    var gear = text(0, 966, 122, 'middle').a('font-family', 'Cinzel');
    T.add(word(-735, 46, E.name, 34, 'H', {to: 'start'}) + word(735, 46, E.brief, 29, 'H', {to: 'end', fill: DIM})
      + word(-730, 963, '峰值', 28, 'H', {to: 'start', fill: DIM}) + word(-398, 963, '里程', 28, 'H', {to: 'start', fill: DIM}) + word(136, 963, '零百', 28, 'H', {to: 'start', fill: DIM}) + word(446, 963, '极速', 28, 'H', {to: 'start', fill: DIM}));
    var peak = text(-440, 967, 50, 'end'), dist = text(-136, 967, 50, 'end'), best = text(408, 967, 50, 'end'), most = text(730, 967, 50, 'end');
    var lamp = [[-372, '弹射', '#ffb03a'], [310, '断油', '#ff3a28']].map(function (q) {
      T.add('<circle cx="' + q[0] + '" cy="36" r="12" fill="#0a0506" stroke="#8d8890" stroke-width="3"/>' + word(q[0] + 22, 46, q[1], 28, 'H', {to: 'start', fill: DIM}));
      var g = T.el('g', {opacity: 0}); g.el.innerHTML = '<circle cx="' + q[0] + '" cy="36" r="26" fill="' + q[2] + '" fill-opacity=".22"/><circle cx="' + q[0] + '" cy="36" r="17" fill="' + q[2] + '" fill-opacity=".4"/><circle cx="' + q[0] + '" cy="36" r="9.5" fill="' + q[2] + '"/><circle cx="' + (q[0] - 3) + '" cy="33" r="3" fill="#fff"/>';
      return g;
    });

    /* ---- 火星和烟 ---- */
    var ash = D.svg(-783, 130, 1566, 780, 1), hot1 = ash.el('path', {fill: 'none', stroke: '#ff7a2c', 'stroke-width': 2, 'stroke-linecap': 'round'}), hot2 = ash.el('path', {fill: 'none', stroke: '#ffc070', 'stroke-width': 2.8, 'stroke-linecap': 'round'});
    var smoke = [[-560, 740, 3.6], [540, 690, 4], [0, 330, 4]].map(function (q) { return {n: D.part('gothic-smoke', q[0], q[1], 100, 50, q[2]).fade(0.3)}; });

    var power = 0, flare = 0, turn = 0, last = [];
    return function (v) {
      var live = v.on ? 1 : 0, full = dLim(v.load / 100, 0, 1), hot = dLim(v.rpm / E.red, 0, 1), i, j, z, k, x, y, a, b, c, d, w, n, p, q;
      power += (live * (0.10 + 0.90 * full * (0.35 + 0.65 * hot)) - power) * (turn < 2 ? 1 : 0.14); flare = live * dLim(power + 0.2 * v.flash, 0, 1);
      turn++;

      /* 长廊：第几道拱就是第几层，走到身后才搬到最前面、换个号；远的隔一帧动一次 */
      w = dRoad({x: 0, y: HOR, f: F, eye: 1.7, near: 2.5, far: 100}, v); q = v.way * 0.3;
      for (i = 0; i < N; i++) {
        n = Math.ceil((q - i * GAP) / (N * GAP)) * N + i; z = 8 + n * GAP - q;
        if (n !== num[i]) { num[i] = n; arch[i].css('zIndex', 1000000 - n); } else if (z > 35 && (i + turn) % 2) continue;
        arch[i].go(0, w.at(0, z)[0], HOR, F / z / 60).fade((80 - z) / 20);
      }
      /* 地砖：黑红相间。一排只算两个点，格子按宽度往两边摆，看不见的不画 */
      d = ''; i = Math.floor((q + 2.5) / 1.7); p = w.at(0, 2.5); n = w.at(1.7, 2.5)[0] - p[0];
      for (; (z = i * 1.7 - q) < 33; i++) {
        b = z + 1.7; k = 240 / F * b / 1.7; y = w.at(0, b); x = w.at(1.7, b)[0] - y[0]; a = ' ' + Math.round(p[1]) + 'H';
        for (j = (i & 1) - 4; j < 4; j += 2) if (j <= k && j + 1 >= -k) d += 'M' + Math.round(p[0] + j * n) + a + Math.round(p[0] + (j + 1) * n) + 'L' + Math.round(y[0] + (j + 1) * x) + ' ' + Math.round(y[1]) + 'H' + Math.round(y[0] + j * x) + 'z';
        p = y; n = x;
      }
      tile.a('d', d); if (turn % 2) floor.a('d', w.face(-6.8, 6.8));
      c = w.at(0, 78)[0]; far.go(0, c, 0, 0.55 + 0.45 * flare + 0.2 * v.flash).fade(0.25 + 0.75 * flare); end.go(0, c, 0).fade(0.3 + 0.7 * flare); gloom.fade(0.75 - 0.75 * flare);

      /* 透过花格的光 */
      k = flare;
      if (turn % 2 || turn < 3) { glass[0].fade(k * (0.3 + 0.7 * hot)); glass[1].fade(k * (0.45 + 0.55 * full)); rim.fade(k); }
      if (turn % 2 === 0 || turn < 3) { halo[0].fade(k * k * hot); halo[1].fade(k * k * full); for (i = 0; i < panes.length; i++) panes[i].fade(0.08 + 0.9 * k); }

      /* 表 */
      n = dLim(v.rpm, 0, R.most);
      if (n !== last[0]) { last[0] = n; sweep.a('d', n > 0 ? dRing(-GX, GY, 159, 237, A, rev(Math.min(n, R.red))) : ''); over.a('d', n > R.red ? dRing(-GX, GY, 159, 237, rev(R.red), rev(n)) : ''); }
      if (v.kmh !== last[1]) { last[1] = v.kmh; sweep2.a('d', v.kmh > 0.5 ? dRing(GX, GY, 159, 237, A, spd(v.kmh)) : ''); }
      limit.a('opacity', dNum(v.lim * v.beat));
      pin.go(rev(v.rpm)); pin2.go(spd(v.kmh));
      rpm.say(v.num); y = v.spd; kmh.say(y); kmhGlow.say(y).a('stroke-opacity', dNum(0.15 + 0.5 * flare));
      y = dGear(v); y = y > 0 ? ROMAN[y] || y : y; gear.say(y).a('font-size', [122, 122, 104, 84, 68][y.length]).a('y', [966, 966, 963, 958, 954][y.length]).a('fill', v.shift ? '#ffb03a' : v.cut ? '#ff7a66' : INK);

      /* 烛火：一半一半轮着抖 */
      for (i = 0; i < 20; i++) {
        j = i % 10; q = i < 10 ? (blow ? v.boost / 140 : full) * 10 - j : j < 5 ? v.gas * 5 - j : v.brake * 5 - (j - 5); q = live * dLim(q, 0, 1);
        z = fire[i]; if (q === z.k && (q === 0 || (i + turn) % 3)) continue;
        z.k = q; z.n.fade(q > 0.04 ? 1 : 0); if (q > 0.04) z.n.go(4 * Math.sin(v.t * 9 + i * 1.7), 0, 0, 0.55 + 0.4 * q, (0.5 + 0.45 * q) * (1 + 0.10 * Math.sin(v.t * 17 + i * 2.3)) + 0.3 * v.flash);
      }

      /* 火星：油门大了才飞，回火时多一把 */
      k = live * dLim(Math.max((full * hot - 0.3) * 1.6, v.flash * 1.6), 0, 1); ash.box.fade(k);
      if (k > 0.01) {
        d = ''; w = '';
        for (i = 0; i < 34; i++) { p = (v.t * (0.12 + 0.16 * rnd(i)) + rnd(i + 40)) % 1; x = (i % 3 ? (i % 2 ? GX : -GX) : 0) + (rnd(i + 80) - 0.5) * 420 + 30 * Math.sin(v.t * 1.3 + i) * p; y = 880 - 660 * p; a = 'M' + Math.round(x) + ' ' + Math.round(y) + 'l' + Math.round(4 * Math.cos(v.t * 1.3 + i)) + ' ' + -Math.round((2 + 6 * rnd(i + 9)) * (1 + 1.5 * v.flash)); if (i % 5) d += a; else w += a; }
        if (v.puff > 0.04) for (i = 0; i < 26; i++) { a = i * 2.4; b = 22 + (40 + 105 * rnd(i + 120)) * (1.15 - v.puff * 0.75); k = 8 + 22 * v.puff * rnd(i + 160); x = Math.cos(a); y = Math.sin(a); a = 'M' + Math.round(c + b * x) + ' ' + Math.round(HOR - 26 + b * y * 1.25) + 'l' + Math.round(k * x) + ' ' + Math.round(k * y * 1.25); if (i % 3) w += a; else d += a; }
        hot1.a('d', d); hot2.a('d', w);
      }
      i = turn % 5; if (i < 3) smoke[i].n.go(8 * Math.sin(v.t * 0.05 + i), 200 * Math.sin(v.t * (0.05 + 0.013 * i) + i * 2), 24 * Math.sin(v.t * 0.07 + i)).fade(0.28 + 0.24 * flare); else fog[i - 3].go(0, 70 * Math.sin(v.t * 0.11 + i * 2), 0).fade(0.35 + 0.35 * flare);

      peak.say(Math.round(v.peak)); dist.say((v.dist / 1000).toFixed(v.dist < 99950 ? 2 : 1) + ' km'); best.say(v.best ? v.best.toFixed(1) + ' s' : '-.-'); most.say(Math.round(v.top));
      lamp[0].a('opacity', v.launch ? 1 : 0); lamp[1].a('opacity', v.cut ? 1 : 0);
    };
  }
};
