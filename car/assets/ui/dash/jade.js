/* 国风：青绿山水的夜，两块玉璧做表，一条发光的河 */
LOOK.jade = {
  pics: ['jade-bg', 'jade-dial', 'jade-needle', 'jade-cloud', 'jade-mist', 'jade-boat', 'jade-lamp'], fonts: ['Cinzel', 'Brush'], tone: '#07111f',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, GX = 474, GY = 486, A = -135, B = 135, blow = E.turbo || E.blower, i;
    var GOLD = '#ffe9b0', SOFT = '#e6c98c', DARK = '#04261a', RED = '#ff5a3c';
    var rev = function (v) { return A + (B - A) * dLim(v / R.most, 0, 1.01); }, spd = function (v) { return A + (B - A) * dLim(v / K.most, 0, 1.01); };
    var RND = [], seed = 11;
    for (i = 0; i < 256; i++) { seed = seed * 16807 % 2147483647; RND.push(seed / 2147483647); }
    var rnd = function (n) { return RND[n & 255]; };
    /** 字。f = 字体，edge = 描边的颜色 */
    var word = function (x, y, t, z, f, o) { o = o || {}; return '<text x="' + x + '" y="' + y + '" font-size="' + z + '" fill="' + (o.fill || GOLD) + '" text-anchor="' + (o.to || 'middle') + '" font-family="' + f + '" font-weight="' + (f === 'H' ? 700 : 400) + '"' + (o.edge ? ' stroke="' + o.edge + '" stroke-width="' + (o.w || 6) + '" stroke-linejoin="round" paint-order="stroke"' : '') + '>' + t + '</text>'; };

    /* ---- 山水 ---- */
    D.div(-1400, -600, 2800, 602, 'background:#07111f');                    // 窄屏上下露出来的地方
    D.div(-1400, 998, 2800, 600, 'background:#07111f');
    D.pic('jade-bg', 0, 500);
    var dusk = D.div(-1400, 72, 2800, 836, 'background:linear-gradient(rgba(4,10,22,.55),rgba(4,10,22,.85));will-change:opacity');   // 怠速时整幅画暗一点
    var halo = D.div(-330, -86, 660, 660, 'background:radial-gradient(closest-side,rgba(255,246,214,.55),rgba(255,240,200,.22) 38%,rgba(255,240,200,0));will-change:opacity');
    var shine = D.div(-170, 500, 380, 480, 'background:radial-gradient(closest-side,rgba(255,226,150,.55),rgba(255,214,128,.16) 55%,rgba(255,206,110,0));will-change:opacity');

    /* 河在地上：z 是多远，off 是离河心多少（河宽一半 = 1）。和底图里的河是同一条 */
    var bend = function (z) { return (26 + 74 * Math.exp(-z / 16)) * Math.sin(2.7 * Math.log(z) - 3.1); };
    var S = D.svg(-240, 470, 480, 400, 1), half = S.el('g', {transform: 'scale(.5)'});
    S.add('<defs><linearGradient id="jade-f" gradientUnits="userSpaceOnUse" x1="0" y1="960" x2="0" y2="1740"><stop offset="0" stop-color="#fffbe6" stop-opacity="0"/><stop offset=".12" stop-color="#fffbe6"/><stop offset=".8" stop-color="#fff0bd"/><stop offset="1" stop-color="#ffe39a" stop-opacity="0"/></linearGradient></defs>');
    var inside = function (o) { var n = new Node1(document.createElementNS(D_NS, 'path')); for (var k in o) n.a(k, o[k]); half.el.appendChild(n.el); return n; };
    var threads = [11, 6.5, 3.2].map(function (w) { return inside({fill: 'none', stroke: 'url(#jade-f)', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.9}); });
    var pools = [0, 1, 2].map(function () { return D.div(-130, -46, 260, 92, 'background:radial-gradient(closest-side,rgba(255,253,236,.95),rgba(255,240,190,.45) 45%,rgba(255,226,150,0));will-change:transform'); });
    var boats = [0, 1].map(function () { return D.part('jade-boat', 0, 0, 65, 78); });
    var mist = [[-1, 566, 2.6, 0.62], [1, 604, 2.1, 0.55], [-1, 640, 2.9, 0.42]].map(function (m) { var n = D.part('jade-mist', 0, m[1], 180, 45, m[2]); n.fade(m[3]); return n; });

    /* ---- 两块玉璧 ---- */
    D.part('jade-dial', -GX, GY, 300, 300); D.part('jade-dial', GX, GY, 300, 300);
    /* 玉里透出来的光：转速越高越亮 */
    var lit = [-1, 1].map(function (m) {
      var s = D.svg(m * GX - 240, GY - 240, 480, 480);
      s.add('<defs><radialGradient id="jade-l' + (m > 0 ? 2 : 1) + '" gradientUnits="userSpaceOnUse" cx="' + m * GX + '" cy="' + GY + '" r="236"><stop offset=".56" stop-color="#b6ffd8" stop-opacity="0"/><stop offset=".78" stop-color="#b6ffd8" stop-opacity=".46"/><stop offset=".94" stop-color="#d9ffe4" stop-opacity=".30"/><stop offset="1" stop-color="#d9ffe4" stop-opacity="0"/></radialGradient></defs><circle cx="' + m * GX + '" cy="' + GY + '" r="236" fill="url(#jade-l' + (m > 0 ? 2 : 1) + ')"/>');
      s.box.css('willChange', 'opacity');
      return s.box;
    });
    /* 走过的一段：刻度后面亮起来 */
    var L = D.svg(-GX - 240, GY - 240, 480, 480, 1), Q = D.svg(GX - 240, GY - 240, 480, 480, 1);
    var fan = function (id, x, col) { return '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + x + '" cy="' + GY + '" r="235"><stop offset=".60" stop-color="' + col + '" stop-opacity="0"/><stop offset=".88" stop-color="' + col + '" stop-opacity=".34"/><stop offset="1" stop-color="' + col + '" stop-opacity=".85"/></radialGradient>'; };
    L.add('<defs>' + fan('jade-a', -GX, '#fff0b4') + fan('jade-r', -GX, '#ff5136') + '</defs>'); Q.add('<defs>' + fan('jade-b', GX, '#fff0b4') + '</defs>');
    var sweep = L.el('path', {fill: 'url(#jade-a)'}), over = L.el('path', {fill: 'url(#jade-r)'}), sweep2 = Q.el('path', {fill: 'url(#jade-b)'});
    var limit = L.el('path', {d: dRing(-GX, GY, 222, 236, A, B), fill: '#ff4a30', 'fill-opacity': 0.5, opacity: 0});

    /* 刻度和数字：嵌进去的金子，底下压一道暗线 */
    var s = D.svg(-783, 0, 1566, 1000), sub = R.n > 8 ? 5 : 10, kn = K.each === 40 ? 4 : 2;
    var face = function (x, n, m, say, hot, z) {
      var a = dTicks(x, GY, 214, 232, A, B, n * m, m), b = dTicks(x, GY, 205, 233, A, B, n);
      return '<path d="' + a + '" stroke="' + DARK + '" stroke-width="5" stroke-opacity=".6"/><path d="' + b + '" stroke="' + DARK + '" stroke-width="9.5" stroke-opacity=".6"/><path d="' + a + '" stroke="#f3d48c" stroke-width="2.4"/><path d="' + b + '" stroke="#fff0c2" stroke-width="5.5"/>'
        + dRun(n + 1, function (i) { var p = dAt(x, GY, z < 40 ? 176 : 178, A + (B - A) * i / n); return word(dNum(p[0]), dNum(p[1] + z * 0.35), say(i), z, 'Cinzel', {fill: hot(i) ? '#ff8a6a' : '#fff3cf', edge: DARK, w: 7}); });
    };
    s.add('<path d="' + dRing(-GX, GY, 224, 235, rev(R.red), B) + '" fill="#d8331f" stroke="#7a130a" stroke-width="1.5"/>'
      + face(-GX, R.n, sub, R.say, function (i) { return i * R.each >= R.red; }, R.n > 9 ? 42 : 48) + face(GX, K.n, kn, K.say, function () { return false; }, K.n > 10 ? 28 : K.n > 7 ? 32 : 37));

    /* 珠子：一颗颗亮起来 */
    s.add('<defs><radialGradient id="jade-o" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#5a8f78"/><stop offset=".5" stop-color="#1b4a3a"/><stop offset="1" stop-color="#071c16"/></radialGradient><radialGradient id="jade-m" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#c9ffe0"/><stop offset="1" stop-color="#2fbf86"/></radialGradient><radialGradient id="jade-c" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#ffd2b8"/><stop offset="1" stop-color="#e0402a"/></radialGradient></defs>');
    var beads = function (x, a, b, n, id) {
      var on = [], was = 0, j, p, c;
      for (j = 0; j < n; j++) { p = dAt(x, GY, 299, a + (b - a) * j / (n - 1)); c = {cx: dNum(p[0]), cy: dNum(p[1]), r: 9}; s.el('circle', c).a('fill', 'url(#jade-o)'); on.push(s.el('circle', c).a('fill', 'url(#' + id + ')').a('opacity', 0)); }
      return function (k) { k = Math.round(dLim(k, 0, 1) * n * 5) / 5; if (k === was) return; was = k; for (var q = 0; q < n; q++) on[q].a('opacity', Math.round(dLim(k - q, 0, 1) * 5) / 5); };
    };
    var air = beads(-GX, 210, 150, 15, 'jade-m'), gas = beads(GX, 210, 184, 7, 'jade-m'), stop = beads(GX, 176, 150, 7, 'jade-c');
    var tag = function (x, t) { return word(x, 846, t, 36, 'Brush', {edge: '#06121f', w: 8}); };
    s.add(tag(-GX, blow ? (E.turbo ? '涡轮' : '增压') : '进气') + tag(GX - 72, '油门') + tag(GX + 72, '刹车'));

    var pin = D.part('jade-needle', -GX, GY, 30, 240), pin2 = D.part('jade-needle', GX, GY, 30, 240);
    /* 漆面上的大字 */
    var c = D.svg(-GX - 120, GY - 120, 240, 240, 1), e = D.svg(GX - 120, GY - 120, 240, 240, 1);
    var ink = function (id, y0, y1) { return '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + y0 + '" x2="0" y2="' + y1 + '"><stop offset="0" stop-color="#fffbe4"/><stop offset=".5" stop-color="#ffe19a"/><stop offset="1" stop-color="#d49b45"/></linearGradient></defs>'; };
    c.add(ink('jade-g', GY - 50, GY + 50) + word(-GX, GY - 66, R.unit, 28, 'Cinzel', {fill: SOFT})); e.add(ink('jade-k', GY - 42, GY + 40) + word(GX, GY + 80, 'KM/H', 28, 'Cinzel', {fill: SOFT}));
    var digit = function (box, x, y, z, f) { return box.el('text', {x: x, y: y, 'text-anchor': 'middle', 'font-family': 'Cinzel', 'font-size': z, fill: f}); };
    var gear = digit(c, -GX, GY + 43, 126, 'url(#jade-g)'), rpm = digit(c, -GX, GY + 88, 36, GOLD), kmh = digit(e, GX, GY + 35, 104, 'url(#jade-k)');

    /* ---- 金粉、浮着的金云、两翼的宫灯 ---- */
    var dust = D.svg(-783, 130, 1566, 780, 1), gold1 = dust.el('path', {fill: 'none', stroke: '#ffd98a', 'stroke-width': 3.4, 'stroke-linecap': 'round'}), gold2 = dust.el('path', {fill: 'none', stroke: '#ffecb4', 'stroke-width': 5.4, 'stroke-linecap': 'round'});
    var burst = D.svg(-783, 130, 1566, 740, 1), spark = burst.el('path', {fill: 'none', stroke: '#ffd27a', 'stroke-width': 3.6, 'stroke-linecap': 'round'});
    var clouds = [[-640, 188, 0.62, 1], [646, 194, 0.58, -1], [-214, 806, 0.5, -1], [222, 812, 0.5, 1]].map(function (q) { return {n: D.part('jade-cloud', q[0], q[1], 190, 85), k: q[2], m: q[3]}; });
    var lamps = D.wide ? [[-930, 1], [930, 1], [-1072, 0.7], [1072, 0.7]].map(function (q, i) {
      var g = D.div(q[0] - 170 * q[1], 60 + 2 * q[1], 340 * q[1], 340 * q[1], 'background:radial-gradient(closest-side,rgba(255,190,100,.6),rgba(255,150,70,.2) 50%,rgba(255,140,60,0));will-change:opacity');
      return {n: D.part('jade-lamp', q[0], 62, 85, 0, q[1]), g: g, p: i};
    }) : [];

    /* ---- 上下两条边 ---- */
    var T = D.svg(-1400, 0, 2800, 1000), text = function (x, y, z, to, f) { return T.el('text', {x: x, y: y, 'font-size': z, 'text-anchor': to, 'font-family': f || 'Cinzel', fill: GOLD}); };
    T.add(word(0, 54, E.name, 38, 'H') + word(0, 100, E.brief, 29, 'H', {fill: SOFT}));
    T.add(word(-732, 972, '峰值', 38, 'Brush', {to: 'start', fill: SOFT}) );
    var clock = text(-732, 48, 38, 'start'), peak = text(-640, 972, 38, 'start');
    /** 右边靠齐的一行：名字、数、单位 */
    var line = function (x, y, a, b, f) {
      var t = text(x, y, 38, 'end'), n = [[a + ' ', 'Brush', SOFT], ['', 'Cinzel', GOLD], [' ' + b, f, SOFT]].map(function (q) { var s = new Node1(document.createElementNS(D_NS, 'tspan')); s.a('font-family', q[1]).a('fill', q[2]).say(q[0]); t.el.appendChild(s.el); return s; });
      return n[1];
    };
    var far = line(732, 48, '里程', '公里', 'Brush'), best = line(732, 972, '零百', 's', 'Cinzel');
    /* 三盏小灯 */
    var lamp = [[-176, '弹射', '#6dffb0'], [0, '换挡', '#ffd76a'], [176, '断油', '#ff5a3c']].map(function (q) {
      T.add('<circle cx="' + (q[0] - 44) + '" cy="932" r="13" fill="#050d18" stroke="#d9ae5c" stroke-width="3"/>' + word(q[0] - 20, 945, q[1], 38, 'Brush', {to: 'start', fill: SOFT}));
      var g = T.el('g', {opacity: 0}); g.el.innerHTML = '<circle cx="' + (q[0] - 44) + '" cy="932" r="26" fill="' + q[2] + '" fill-opacity=".22"/><circle cx="' + (q[0] - 44) + '" cy="932" r="18" fill="' + q[2] + '" fill-opacity=".35"/><circle cx="' + (q[0] - 44) + '" cy="932" r="10" fill="' + q[2] + '"/><circle cx="' + (q[0] - 47) + '" cy="928" r="3.4" fill="#fff"/>';
      return g;
    });
    var X2 = D.wide && {top: text(-880, 972, 36, 'start'), run: text(1120, 972, 36, 'end')};
    if (X2) T.add(word(-1120, 972, '极速', 38, 'Brush', {to: 'start', fill: SOFT}) + word(884, 972, '用时', 38, 'Brush', {to: 'start', fill: SOFT}));

    var power = 0, turn = 0, last = [];
    return function (v) {
      var live = v.on ? 1 : 0, full = dLim(v.load / 100, 0, 1), hot = dLim(v.rpm / E.red, 0, 1), i, z, k, p, d, w, x, y, n, h, a, b;
      power += (live * (0.12 + 0.88 * full * (0.35 + 0.65 * hot)) - power) * (turn < 2 ? 1 : 0.12);
      turn++;
      dusk.fade(0.62 - 0.62 * power); halo.fade(0.25 + 0.75 * power); shine.fade(live * dLim(0.12 + 0.7 * power + 0.3 * v.flash, 0, 1));
      for (i = 0; i < 2; i++) lit[i].fade(live * (0.06 + 0.94 * power * hot));

      /* 河上的光往这边流，越快越长 */
      k = v.dist * 0.42; p = 0.5 + Math.min(1.6, v.kmh * 0.008); d = ''; w = ''; h = '';
      for (i = Math.ceil((k + 3) / 0.95); (z = i * 0.95 - k) < 27; i++) {
        n = (rnd(i * 3) - 0.5) * 1.7; a = p * (0.5 + rnd(i * 7)) * (0.35 + z * 0.045); b = '';
        for (x = 0; x < 4; x++) { y = z + a * x; b += (x ? 'L' : 'M') + Math.round((bend(y) + n * 250 / y) * 2) + ' ' + Math.round(948 + 2760 / y); }
        if (z < 6) d += b; else if (z < 12) w += b; else h += b;
      }
      threads[0].a('d', d); threads[1].a('d', w); threads[2].a('d', h); S.box.fade(live * (0.4 + 0.6 * power));
      for (i = 0; i < 3; i++) { z = 3.2 + 26 * (1 - (k / 26 + i / 3) % 1); pools[i].go(0, bend(z), 474 + 1380 / z, 3.1 / z).fade(live * Math.min(1, (z - 3.2) * 0.8) * (0.25 + 0.6 * power)); }
      /* 河灯顺着河走远，走没了再从近处来 */
      for (i = 0; i < 2; i++) {
        k = (v.dist / 1500 + 0.08 + i * 0.5) % 1; z = 3.7 * Math.pow(11, k);
        boats[i].go(2.5 * Math.sin(v.t * 1.3 + i * 2), bend(z) + 0.18 * Math.sin(v.t * 0.5 + i) * 250 / z, 474 + 1380 / z + 2 * Math.sin(v.t * 1.7 + i), Math.min(1.05, 4.1 / z)).fade(Math.min(1, k * 14, (1 - k) * 6));
      }
      if (turn % 2) for (i = 0; i < 3; i++) mist[i].go(0, (i - 1) * 300 + 240 * Math.sin(v.t * (0.045 + 0.017 * i) + i * 2.1), 0);
      if (turn % 2 === 0 || turn === 1) for (i = 0; i < 4; i++) clouds[i].n.go(0, 9 * Math.sin(v.t * 0.31 + i * 1.7) + dLim(v.lat, -1.5, 1.5) * 8 * (i < 2 ? 1 : 1.6), 3 * Math.sin(v.t * 0.43 + i), clouds[i].k * clouds[i].m, clouds[i].k);

      /* 表 */
      n = dLim(v.rpm, 0, R.most);
      if (n !== last[0]) { last[0] = n; sweep.a('d', n > 0 ? dRing(-GX, GY, 139, 233, A, rev(Math.min(n, R.red))) : ''); over.a('d', n > R.red ? dRing(-GX, GY, 139, 233, rev(R.red), rev(n)) : ''); }
      if (v.kmh !== last[1]) { last[1] = v.kmh; sweep2.a('d', v.kmh > 0.5 ? dRing(GX, GY, 139, 233, A, spd(v.kmh)) : ''); }
      limit.a('opacity', v.cut ? dNum(0.5 + 0.4 * Math.sin(v.t * 40)) : 0);
      pin.go(rev(v.rpm) + (v.cut ? Math.sin(v.t * 90) * 0.7 : 0)); pin2.go(spd(v.kmh));
      gear.say(dGear(v)).a('fill', v.cut ? '#ff9a80' : 'url(#jade-g)'); rpm.say(Math.round(v.rpm / 10) * 10); kmh.say(Math.round(v.kmh));
      air(blow ? v.boost / 140 : full); gas(v.gas); stop(v.brake);

      /* 金粉：转速高了才扬起来，回火时炸开一把 */
      k = live * dLim((hot - 0.55) * 2.4 * (0.4 + 0.6 * full) + v.flash * 0.6, 0, 1); dust.box.fade(k);
      if (k > 0.01) {
        d = ''; w = '';
        for (i = 0; i < 40; i++) {
          p = (v.t * (0.07 + 0.10 * rnd(i)) + rnd(i + 40)) % 1; x = (rnd(i + 80) - 0.5) * 620 * (1 + 0.8 * p) + 26 * Math.sin(v.t * 0.9 + i); y = 880 - 680 * p + 40 * (rnd(i + 120) - 0.5);
          a = 'M' + Math.round(x) + ' ' + Math.round(y) + 'h.1'; if (i % 5) d += a; else w += a;
        }
        gold1.a('d', d); gold2.a('d', w);
      }
      burst.box.fade(v.flash * 1.3);
      if (v.flash > 0.01) {
        d = '';
        for (i = 0; i < 40; i++) { a = rnd(i + 7) * 360; k = 282 + 74 * (1 - v.flash) * (0.4 + rnd(i + 31)); x = i % 2 ? GX : -GX; d += 'M' + dPt(dAt(x, GY, k, a)) + 'L' + dPt(dAt(x, GY, k + 4 + 16 * rnd(i + 60) * v.flash, a)); }
        spark.a('d', d);
      }
      for (i = 0; i < lamps.length; i++) { lamps[i].n.go(dLim(v.lat, -1.5, 1.5) * 5 + 1.6 * Math.sin(v.t * 1.1 + i * 1.3)); lamps[i].g.fade(live * dLim(0.25 + 0.65 * v.gas + 0.4 * v.flash, 0, 1)); }

      /* 边上的字和灯 */
      if (turn % 30 === 1) clock.say(dClock());
      far.say((v.dist / 1000).toFixed(v.dist < 99950 ? 2 : 1)); peak.say(Math.round(v.peak)); best.say(v.best ? v.best.toFixed(1) : '-.-');
      lamp[0].a('opacity', v.launch ? 1 : 0); lamp[1].a('opacity', v.shift ? 1 : 0); lamp[2].a('opacity', v.cut ? 1 : 0);
      if (X2) { X2.top.say(Math.round(v.top)); X2.run.say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2)); }
    };
  }
};
