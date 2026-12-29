'use strict';
/* 哥特：一条走不完的尖拱长廊，两扇玫瑰花窗做表，红光从石头花格后面透出来。全是代码画的 */
(() => {
  const X = 1400, W = 2800, H = 1000, GX = 486, GY = 505;
  const both = f => { f(-1); f(1); };

  /* ---- 小工具 ---- */

  /** 只算一小块的立体形状；o.drop 是影子，只落在已经画了东西的地方 */
  function block(g, x0, y0, w, h, draw, mat, o = {}) {
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    const m = (n, x, y, out) => mat(n, x + x0, y + y0, out), b = o.bump, c = relief(w, h, G => { G.translate(-x0, -y0); draw(G); }, m, {...o, shadow: 0, bump: b && ((x, y) => b(x + x0, y + y0))}), d = o.drop;
    if (d) { g.save(); g.globalCompositeOperation = 'source-atop'; g.shadowColor = d.color || 'rgba(0,0,0,.8)'; g.shadowBlur = d.blur; g.shadowOffsetX = 5000 + (d.x || 0); g.shadowOffsetY = d.y; g.drawImage(c, x0 - 5000, y0); g.restore(); }
    g.drawImage(c, x0, y0);
  }
  /** 尖拱的线：中心 x，y=s 起拱，半宽 a，柱脚到 b；r 越大越尖 */
  function ogive(G, x, s, a, b, r = 1.35) { const R = a * r, t = Math.acos((R - a) / R); G.moveTo(x - a, b); G.lineTo(x - a, s); G.arc(x - a + R, s, R, Math.PI, Math.PI + t); G.arc(x + a - R, s, R, -t, 0); G.lineTo(x + a, b); }
  const top = (s, a, r = 1.35) => s - a * Math.sqrt(2 * r - 1);
  /** n 瓣的花形孔 */
  function foil(G, x, y, r, n, rot = -Math.PI / 2) { const k = Math.sin(Math.PI / n), d = r / (1 + k), q = d * k, f = Math.PI / 2 + Math.PI / n; for (let i = 0; i < n; i++) { const t = rot + i / n * TAU, cx = x + d * Math.cos(t), cy = y + d * Math.sin(t); G.moveTo(cx + q * Math.cos(t - f), cy + q * Math.sin(t - f)); G.arc(cx, cy, q, t - f, t + f); } }
  /** 画线条做成圆棱：path 可以是一串 */
  const line = (w, ...paths) => G => { G.lineWidth = w; for (const p of paths) { G.beginPath(); p(G); G.stroke(); } };

  /* ---- 材质：一套真的，一套只收红光（做透光的亮边） ---- */

  const COLD = [[0, '#030305'], [0.22, '#101116'], [0.45, '#2a2c34'], [0.66, '#5a5e69'], [0.85, '#a3a8b2'], [1, '#eef0f4']];
  const REAL = (() => {
    const n = noise(3), m = noise(4), c = noise(5), rock = k => (x, y, o) => { const v = n(x / 60, y / 60, 4), q = m(x / 13, y / 13), z = Math.pow(1 - Math.abs(c(x / 90, y / 90, 3)), 26), e = k * (1 + 0.30 * v + 0.12 * q - 0.45 * z); o[0] = 70 * e; o[1] = 70 * e; o[2] = 82 * e; }, beat = (x, y) => 1 + 0.12 * n(x / 26, y / 26, 2);
    return {
      real: 1, c: s => s, stone: MAT.matte(rock(1.18), {spec: 0.20, sharp: 8, amb: 0.26}), deep: MAT.matte(rock(0.62), {spec: 0.10, sharp: 8, amb: 0.30}), iron: MAT.metal(COLD, {gain: 1.24, tex: beat}), steel: MAT.metal(COLD, {gain: 1.6, tex: beat}), plate: MAT.metal(COLD, {gain: 0.56, tex: beat}),
      wax: MAT.matte((x, y, o) => { const k = 1 + 0.12 * n(x / 5, y / 24, 2); o[0] = 186 * k; o[1] = 164 * k; o[2] = 138 * k; }, {spec: 0.25, sharp: 14, amb: 0.34}), rough: (x, y) => 1.7 * m(x / 11, y / 11), hammer: (x, y) => 3.0 * Math.abs(n(x / 27, y / 27))
    };
  })();
  /** 灯在哪：两扇花窗、长廊、两翼的窗 */
  const LAMPS = [[-GX, GY, 360, 152], [GX, GY, 360, 152], [0, 560, 460, 0], [-972, 560, 420, 0], [972, 560, 420, 0]];
  const glow = (n, x, y, o) => { let s = 0; for (const [lx, ly, R, r] of LAMPS) { const dx = lx - x, dy = ly - y, d = Math.hypot(dx, dy) || 1; if (d > R) continue; const f = 1 - d / R; s += Math.max(0, (n[0] * dx + n[1] * dy) / d) * f * f * 2.6 + (d < r ? 0.75 * (1 - n[2]) : 0); } o[0] = o[1] = o[2] = 255 * Math.min(1, s); };
  const LIGHT = {real: 0, c: () => '#000', stone: glow, deep: glow, iron: glow, steel: glow, plate: glow, wax: glow, rough: () => 0, hammer: () => 0};

  /* ---- 石头构件 ---- */

  /** 圆柱，带柱头和柱脚 */
  function shaft(g, M, x, y0, y1, w, mat = M.stone) {
    block(g, x - w / 2 - 2, y0, w + 4, y1 - y0, G => G.fillRect(x - w / 2, y0, w, y1 - y0), mat, {bevel: w / 2, smooth: 1, bump: M.rough, drop: {blur: 8, y: 0, color: 'rgba(0,0,0,.7)'}});
    const step = (y, k, h) => block(g, x - k / 2 - 3, y - 2, k + 6, h + 4, G => { rr(G, x - k / 2, y, k, h, Math.min(h, 7) / 2); G.fill(); }, mat, {bevel: h / 2.2, smooth: 1, drop: {blur: 5, y: 3}});
    step(y0 + 12, w + 5, 5); step(y0, w + 9, 9); step(y0 - 7, w + 15, 8);
    step(y1 - 24, w + 6, 6); step(y1 - 17, w + 12, 9); step(y1 - 8, w + 18, 10);
  }
  /** 小尖塔：身子、人字顶、带卷叶的尖 */
  function pinnacle(g, M, x, yb, w, h) {
    const y1 = yb - h * 0.26;
    block(g, x - w, yb - h - 26, 2 * w, h + 32, G => {
      G.fillRect(x - w / 2, y1, w, yb - y1); poly(G, [[x - w * 0.72, y1 + 6], [x, y1 - w * 0.9], [x + w * 0.72, y1 + 6]]); G.fill();
      poly(G, [[x - w * 0.42, y1 - 4], [x - 1.2, yb - h], [x + 1.2, yb - h], [x + w * 0.42, y1 - 4]]); G.fill();
      for (let i = 1; i < 7; i++) { const t = i / 7, y = mix(y1 - 10, yb - h + 6, t), q = w * 0.42 * (1 - t) + 2; for (const s of [-1, 1]) { G.beginPath(); G.ellipse(x + s * (q + 2.5), y - 3, 3.6, 5.6, s * 0.7, 0, TAU); G.fill(); } }
      poly(G, [[x, yb - h - 24], [x + 6, yb - h - 12], [x, yb - h], [x - 6, yb - h - 12]]); G.fill();
    }, M.stone, {bevel: 5, k: 1.25, smooth: 1, bump: M.rough, drop: {blur: 9, y: 4}});
    block(g, x - w / 2, y1 + 8, w, yb - y1 - 8, line(2.6, G => ogive(G, x, y1 + 28, w * 0.24, yb - 4, 1.3)), M.stone, {bevel: 1.3});
  }
  /** 拱外沿的卷叶 */
  function crockets(g, M, x, s, a, r, n) {
    const R = a * r, t = Math.acos((R - a) / R), A = top(s, a, r);
    block(g, x - a - 24, A - 40, 2 * a + 48, s - A + 50, G => {
      for (let i = 1; i <= n; i++) for (const m of [-1, 1]) { const q = i / (n + 0.6) * t, px0 = x + m * (-a + R - R * Math.cos(q)) * 1, cx = x - m * (a - R) * -1, bx = x + m * (R - a) * -1; const ax = x - m * (R - a) + m * R * Math.cos(q), ay = s - R * Math.sin(q), dx = m * Math.cos(q), dy = -Math.sin(q); G.beginPath(); G.ellipse(ax + dx * 5, ay + dy * 5 - 2, 4.6, 7.4, Math.atan2(dy, dx) + 1.0 * m, 0, TAU); G.fill(); disc(G, ax + dx * 9 - 2 * m * 0, ay + dy * 9 - 6, 3.6); }
      poly(G, [[x, A - 34], [x + 8, A - 18], [x + 3, A - 8], [x + 9, A + 4], [x - 9, A + 4], [x - 3, A - 8], [x - 8, A - 18]]); G.fill();
    }, M.stone, {bevel: 4, k: 1.2, smooth: 1, drop: {blur: 5, y: 3}});
  }
  /** 尖刺：从半径 r0 伸到 r1，根部宽 w，两边往里凹 */
  function thorn(G, x, y, a, r0, r1, w) { G.save(); G.translate(x, y); G.rotate(a * RAD); G.beginPath(); G.moveTo(-w / 2, -r0); G.quadraticCurveTo(-w * 0.19, -r0 - (r1 - r0) * 0.42, 0, -r1); G.quadraticCurveTo(w * 0.19, -r0 - (r1 - r0) * 0.42, w / 2, -r0); G.closePath(); G.fill(); G.restore(); }

  /* ---- 表：石头花格 + 铁圈 + 尖刺。中间的孔是透的 ---- */

  function rose(G, x, y, w, thin) { // 十二瓣的花窗。thin = 只画细的那层
    const at = (r, a) => [x + r * Math.sin(a * RAD), y - r * Math.cos(a * RAD)];
    G.lineWidth = w;
    for (let i = 0; i < 12; i++) {
      const a = i * 30;
      if (!thin) {
        G.beginPath(); G.moveTo(...at(30, a)); G.lineTo(...at(90, a)); G.stroke();
        G.beginPath(); G.arc(...at(90, a + 15), 23.4, (a + 15 - 180) * RAD, (a + 15) * RAD); G.stroke();
        G.beginPath(); G.arc(...at(130, a), 15.5, 0, TAU); G.stroke();
      } else { const p = at(130, a), q = at(91, a + 15), k = at(140, a + 15); G.beginPath(); foil(G, p[0], p[1], 12.5, 4, (a + 45) * RAD); G.stroke(); G.beginPath(); foil(G, q[0], q[1], 19.5, 3, (a - 75) * RAD); G.stroke(); G.beginPath(); G.moveTo(...at(52, a + 15)); G.lineTo(...at(72, a + 15)); G.stroke(); G.beginPath(); G.arc(k[0], k[1], 5.5, 0, TAU); G.stroke(); }
    }
    if (!thin) { G.beginPath(); G.arc(x, y, 32, 0, TAU); G.stroke(); }
  }
  function gauge(g, M, x) {
    const y = GY, ringed = (a, b) => G => ring(G, x, y, b, a), at = (r, a) => [x + r * Math.sin(a * RAD), y - r * Math.cos(a * RAD)];
    /* 尖刺先画，根压在圈底下 */
    block(g, x - 300, y - 300, 600, 600, G => { for (let i = 0; i < 24; i++) if (i % 6) thorn(G, x, y, i * 15, 240, i % 3 ? (i % 2 ? 279 : 285) : 296, i % 3 ? 26 : 38); }, M.steel, {bevel: 7, k: 1.4, kind: 'flat', drop: {blur: 9, y: 6}});
    block(g, x - 300, y - 300, 600, 600, ringed(150, 262), M.plate, {bevel: 5, smooth: 1, bump: M.hammer, drop: {blur: 26, y: 12, color: 'rgba(0,0,0,.95)'}});
    if (M.real) { g.save(); g.strokeStyle = 'rgba(190,196,214,.10)'; g.lineWidth = 1; for (const r of [166, 204]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); } g.fillStyle = radial(g, x, y - 90, 60, 300, [[0, 'rgba(150,158,180,.10)'], [1, 'rgba(0,0,0,.32)']]); g.beginPath(); g.arc(x, y, 240, 0, TAU); g.arc(x, y, 152, 0, TAU, true); g.fill(); g.restore(); }
    block(g, x - 160, y - 160, 320, 320, G => rose(G, x, y, 3.6, 1), M.iron, {bevel: 1.8, k: 1.3, smooth: 0});
    block(g, x - 160, y - 160, 320, 320, G => rose(G, x, y, 7.5), M.steel, {bevel: 3.8, k: 1.25, smooth: 1});
    block(g, x - 170, y - 170, 340, 340, ringed(145, 158), M.steel, {bevel: 6.5, k: 1.1, drop: {blur: 7, y: 4}});
    block(g, x - 270, y - 270, 540, 540, ringed(238, 262), M.iron, {bevel: 4, drop: {blur: 9, y: 5}});
    block(g, x - 270, y - 270, 540, 540, G => { G.lineWidth = 8.6; G.lineCap = 'round'; for (let i = 0; i < 84; i++) { G.beginPath(); G.moveTo(...at(243, i * 360 / 84)); G.quadraticCurveTo(...at(247, (i + 1.05) * 360 / 84), ...at(253.5, (i + 1.5) * 360 / 84)); G.stroke(); } }, M.steel, {bevel: 4.4, k: 1.1, smooth: 1});
    block(g, x - 270, y - 270, 540, 540, ringed(236, 241.5), M.steel, {bevel: 2.8, k: 1.2, drop: {blur: 6, y: 3}});
    block(g, x - 270, y - 270, 540, 540, ringed(256, 265), M.steel, {bevel: 4.5, k: 1.1});
    /* 上下左右四座尖塔，嵌红宝石 */
    for (let i = 0; i < 4; i++) {
      const a = i * 90, p = at(250, a);
      block(g, x - 300, y - 300, 600, 600, G => { thorn(G, x, y, a, 232, 296, 60); G.save(); G.translate(...p); G.rotate(a * RAD); poly(G, [[0, -26], [17, 0], [0, 22], [-17, 0]]); G.fill(); G.restore(); }, M.steel, {bevel: 9, k: 1.35, kind: 'flat', drop: {blur: 8, y: 5}});
      if (M.real) { g.save(); g.translate(...p); g.rotate(a * RAD); poly(g, [[0, -13], [8.5, 0], [0, 12], [-8.5, 0]]); g.fillStyle = '#0a0203'; g.fill(); poly(g, [[0, -11], [7, 0], [0, 10], [-7, 0]]); g.fillStyle = '#8e0f1a'; g.fill(); poly(g, [[0, -11], [-7, 0], [0, 0]]); g.fillStyle = '#ff6a5c'; g.fill(); poly(g, [[0, 10], [7, 0], [0, 0]]); g.fillStyle = '#4a040c'; g.fill(); g.restore(); }
    }
  }

  /* ---- 车速的盾牌 ---- */

  function shield(G, k = 1) {
    G.save(); G.translate(0, 150); G.scale(k, k); G.translate(0, -150);
    G.moveTo(0, 18); G.quadraticCurveTo(34, 46, 92, 44); G.quadraticCurveTo(140, 42, 178, 22); G.quadraticCurveTo(160, 66, 172, 112); G.bezierCurveTo(186, 176, 120, 236, 0, 294);
    G.bezierCurveTo(-120, 236, -186, 176, -172, 112); G.quadraticCurveTo(-160, 66, -178, 22); G.quadraticCurveTo(-140, 42, -92, 44); G.quadraticCurveTo(-34, 46, 0, 18); G.closePath(); G.restore();
  }

  /* ---- 正面的整堵墙。孔是透的，后面的光和长廊透得过来 ---- */

  function front(g, M) {
    const hole = path => { g.save(); g.globalCompositeOperation = M.real ? 'destination-out' : 'source-over'; g.fillStyle = '#000'; g.beginPath(); path(g); g.fill(); g.restore(); };
    /* 石墙 */
    g.fillStyle = M.c('#101015'); g.fillRect(-X, 0, W, H);
    if (M.real) {
      const n = noise(9); g.imageSmoothingQuality = 'high';
      g.drawImage(px(W / 4, H / 4, (x, y, o) => { const v = n(x / 24, y / 24, 4), k = 25 + 13 * v; o[0] = k; o[1] = k; o[2] = k * 1.18; }), -X, 0, W, H);
      const r = rng(6); for (let y = 100, j = 0; y < 900; y += 66, j++) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-X, y, W, 2.5); g.fillStyle = 'rgba(170,176,196,.07)'; g.fillRect(-X, y + 2.5, W, 1.2); for (let x = -X + (j % 2) * 60; x < X; x += 100 + 40 * r()) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, y, 2.5, 66); g.fillStyle = 'rgba(170,176,196,.06)'; g.fillRect(x + 2.5, y, 1.2, 66); } }
    }
    /* 拱里凹进去的暗处、透光的孔 */
    both(m => { g.fillStyle = M.c(linear(g, 0, 150, 0, 900, [[0, '#050507'], [0.5, '#0a0a0e'], [1, '#060608']])); g.beginPath(); ogive(g, m * GX, 485, 262, 900, 1.25); g.fill(); });
    hole(G => ogive(G, 0, 440, 178, 900, 1.35)); both(m => { hole(G => { G.arc(m * GX, GY, 152, 0, TAU); }); hole(G => ogive(G, m * 972, 430, 150, 800, 1.3)); });

    /* 拱肩上的三叶花 */
    both(m => { for (const [x, y, r, n] of [[m * 281, 158, 44, 3], [m * 691, 158, 44, 3], [m * 236, 232, 17, 4], [m * 738, 232, 17, 4]]) {
      block(g, x - r - 12, y - r - 12, 2 * r + 24, 2 * r + 24, line(r > 20 ? 7 : 4, G => G.arc(x, y, r, 0, TAU)), M.stone, {bevel: r > 20 ? 3.5 : 2, bump: M.rough}); if (M.real) { g.fillStyle = 'rgba(2,2,4,.75)'; disc(g, x, y, r - 3); }
      block(g, x - r - 12, y - r - 12, 2 * r + 24, 2 * r + 24, line(r > 20 ? 5 : 3, G => foil(G, x, y, r - 4, n)), M.stone, {bevel: 2.5, k: 1.2}); } });
    /* 两翼的大窗：三个窄拱，上面一朵六瓣花 */
    both(m => {
      const x = m * 972, B = [x - 200, 180, 400, 640], t = r => ({bevel: r, k: 1.2, smooth: 1, bump: M.rough});
      block(g, ...B, line(4, ...[-100, 0, 100].map(d => G => { foil(G, x + d, 474, 36, 3); }), G => foil(G, x, 336, 49, 6), G => foil(G, x - 84, 392, 20, 3), G => foil(G, x + 84, 392, 20, 3)), M.stone, t(2));
      block(g, ...B, line(9, ...[-100, 0, 100].map(d => G => ogive(G, x + d, 480, 47, 800, 1.3)), G => G.arc(x, 336, 56, 0, TAU), G => { G.moveTo(x - 150, 640); G.lineTo(x + 150, 640); }), M.stone, t(4.5));
      block(g, ...B, line(16, G => ogive(G, x, 430, 157, 806, 1.3)), M.stone, {...t(8), drop: {blur: 12, y: 6}}); block(g, ...B, line(8, G => ogive(G, x, 430, 174, 806, 1.3)), M.stone, t(4)); crockets(g, M, x, 430, 180, 1.3, 6);
      block(g, x - 200, 796, 400, 26, G => { rr(G, x - 192, 800, 384, 16, 5); G.fill(); }, M.stone, {bevel: 7, bump: M.rough, drop: {blur: 10, y: 6}});
      block(g, x - 200, 822, 400, 80, line(5, ...[-144, -96, -48, 0, 48, 96, 144].map(d => G => ogive(G, x + d, 862, 21, 900, 1.25))), M.stone, {bevel: 2.5});
      /* 再往外一扇暗窗 */
      const z = m * 1284; if (M.real) { g.fillStyle = '#050507'; g.beginPath(); ogive(g, z, 460, 84, 800, 1.5); g.fill(); }
      block(g, z - 120, 240, 240, 580, line(7, G => ogive(G, z - 42, 520, 38, 800, 1.4), G => ogive(G, z + 42, 520, 38, 800, 1.4), G => G.arc(z, 420, 34, 0, TAU)), M.deep, {bevel: 3.5}); block(g, z - 120, 240, 240, 580, line(4, G => foil(G, z, 420, 30, 4)), M.deep, {bevel: 2});
      block(g, z - 120, 240, 240, 580, line(14, G => ogive(G, z, 460, 90, 806, 1.5)), M.deep, {bevel: 7});
      shaft(g, M, m * 1164, 400, 894, 22); shaft(g, M, m * 1190, 400, 894, 15, M.deep); shaft(g, M, m * 1388, 400, 894, 24, M.deep); pinnacle(g, M, m * 1168, 398, 30, 270);
    });

    /* 两块表的大拱 */
    both(m => {
      const x = m * GX, B = [x - 310, 90, 620, 420], t = r => ({bevel: r, k: 1.2, smooth: 1, bump: M.rough});
      block(g, ...B, line(6, G => ogive(G, x, 485, 258, 505, 1.25)), M.iron, t(3)); block(g, ...B, line(15, G => ogive(G, x, 485, 271, 505, 1.25)), M.stone, {...t(7.5), drop: {blur: 14, y: 8}}); block(g, ...B, line(8, G => ogive(G, x, 485, 285, 505, 1.25)), M.stone, t(4));
      crockets(g, M, x, 485, 290, 1.25, 9);
    });
    /* 长廊的门框和两边的束柱 */
    block(g, -230, 160, 460, 290, line(16, G => ogive(G, 0, 440, 187, 450, 1.35)), M.stone, {bevel: 8, k: 1.2, bump: M.rough, drop: {blur: 12, y: 6}}); block(g, -230, 160, 460, 290, line(8, G => ogive(G, 0, 440, 201, 450, 1.35)), M.stone, {bevel: 4});
    both(m => { shaft(g, M, m * 222, 440, 896, 13, M.deep); shaft(g, M, m * 206, 440, 896, 15); shaft(g, M, m * 187, 440, 896, 20); shaft(g, M, m * 744, 440, 896, 13, M.deep); shaft(g, M, m * 764, 440, 896, 24); pinnacle(g, M, m * 764, 436, 34, 318); pinnacle(g, M, m * 214, 436, 28, 300); });

    /* 外面的翼往里暗下去 */
    if (M.real) both(m => { g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = linear(g, m * 1080, 0, m * 1400, 0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.78)']]); g.fillRect(m > 0 ? 1080 : -1400, 0, 320, H); g.restore(); });

    /* 顶上一条铁檐，挂着一排刺 */
    g.fillStyle = M.c(linear(g, 0, 0, 0, 70, [[0, '#08080b'], [1, '#17171d']])); g.fillRect(-X, 0, W, 68);
    if (M.real) both(m => { g.save(); g.strokeStyle = 'rgba(160,166,186,.20)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { g.beginPath(); foil(g, m * (812 + i * 44), 34, 17, 4, Math.PI / 4); g.stroke(); } g.restore(); });
    block(g, -X, 74, W, 40, G => { for (let i = -24; i <= 24; i++) { const x = i * 58; poly(G, [[x - 8, 74], [x + 8, 74], [x + 3, 88], [x, 108], [x - 3, 88]]); G.fill(); } }, M.iron, {bevel: 5, k: 1.3, kind: 'flat', drop: {blur: 6, y: 4}});
    block(g, -X, 60, W, 30, G => G.fillRect(-X, 64, W, 14), M.iron, {bevel: 7, k: 1.1, drop: {blur: 12, y: 6}}); block(g, -X, 78, W, 10, G => G.fillRect(-X, 80, W, 5), M.iron, {bevel: 2.5});

    /* 底下的石台，嵌两块铁板放字 */
    g.fillStyle = M.c(linear(g, 0, 896, 0, 1000, [[0, '#1d1d24'], [0.3, '#131318'], [1, '#09090c']])); g.fillRect(-X, 896, W, 104);
    if (M.real) both(m => { g.save(); g.strokeStyle = 'rgba(160,166,186,.22)'; g.lineWidth = 2.4; for (let i = 0; i < 12; i++) { g.beginPath(); foil(g, m * (822 + i * 52), 954, 21, 4, Math.PI / 4); g.stroke(); } g.restore(); });
    block(g, -X, 886, W, 30, G => G.fillRect(-X, 890, W, 16), M.stone, {bevel: 7, bump: M.rough, drop: {blur: 14, y: 7}});
    both(m => { const x0 = m > 0 ? 112 : -752; g.fillStyle = M.c('#08080b'); rr(g, x0, 920, 640, 66, 8); g.fill(); block(g, x0 - 8, 912, 656, 82, line(4.5, G => { rr(G, x0, 920, 640, 66, 8); }), M.iron, {bevel: 2.3, k: 1.3}); });

    /* 挡位的小龛 */
    g.fillStyle = M.c(radial(g, 0, 900, 10, 120, [[0, '#26090c'], [1, '#09070a']])); g.beginPath(); ogive(g, 0, 890, 80, 992, 1.3); g.closePath(); g.fill();
    block(g, -110, 760, 220, 240, G => { thorn(G, 0, 792, 0, -4, 28, 26); both(m => thorn(G, m * 84, 900, m * 90, -2, 24, 26)); }, M.steel, {bevel: 7, kind: 'flat', k: 1.3, drop: {blur: 7, y: 4}});
    block(g, -110, 760, 220, 240, line(13, G => { ogive(G, 0, 890, 84, 990, 1.3); G.closePath(); }), M.steel, {bevel: 6.5, k: 1.15, drop: {blur: 12, y: 6}}); block(g, -110, 760, 220, 240, line(3, G => { ogive(G, 0, 890, 72, 980, 1.3); G.closePath(); }), M.iron, {bevel: 1.5});

    both(m => gauge(g, M, m * GX));

    /* 烛台：一根弯铁，十支蜡烛 */
    both(m => {
      const x = m * GX; for (let i = 0; i < 10; i++) { const cx = x + (i - 4.5) * 36, y = wick(i); block(g, cx - 14, y - 6, 28, 890 - y, G => { rr(G, cx - 9, y, 18, 874 - y, 4); G.fill(); G.beginPath(); G.ellipse(cx - 6 + 4 * (i % 4), y + 9 + 5 * (i % 3), 3.6, 11 + 3 * (i % 2), 0, 0, TAU); G.fill(); }, M.wax, {bevel: 8, smooth: 1, drop: {blur: 7, y: 3}}); if (M.real) { g.fillStyle = '#1a120c'; g.fillRect(cx - 1, y - 7, 2, 8); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(cx - 9, y + 16, 18, 858 - y); } }
      block(g, x - 200, 860, 400, 40, G => { G.fillRect(x - 184, 880, 368, 8); for (let i = 0; i < 10; i++) { const cx = x + (i - 4.5) * 36; poly(G, [[cx - 14, 868], [cx + 14, 868], [cx + 8, 882], [cx - 8, 882]]); G.fill(); } for (const s of [-1, 1]) { disc(G, x + s * 188, 881, 8); } }, M.iron, {bevel: 5, k: 1.25, drop: {blur: 7, y: 4}});
    });

    /* 盾牌 */
    g.save(); if (M.real) { g.globalCompositeOperation = 'source-atop'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 40; g.shadowOffsetY = 14; } g.beginPath(); shield(g); g.fillStyle = M.c('#0b090c'); g.fill(); g.restore();
    g.fillStyle = M.c(radial(g, 0, 140, 10, 210, [[0, '#2c0b0f'], [0.6, '#160a0e'], [1, '#08070a']])); g.beginPath(); shield(g); g.fill();
    block(g, -230, 0, 460, 330, G => { both(m => { G.save(); G.translate(m * 172, 28); G.rotate(m * 52 * RAD); thorn(G, 0, 0, 0, -8, 34, 26); G.restore(); thorn(G, m * 160, 128, m * 90, 0, 48, 34); G.save(); G.translate(m * 92, 44); thorn(G, 0, 0, 0, -4, 22, 18); G.restore(); }); thorn(G, 0, 270, 180, 0, 56, 34); thorn(G, 0, 40, 0, 0, 38, 30); }, M.steel, {bevel: 8, kind: 'flat', k: 1.35, drop: {blur: 9, y: 6}});
    block(g, -230, 0, 460, 330, line(15, G => shield(G)), M.steel, {bevel: 7.5, k: 1.15, drop: {blur: 10, y: 6}}); block(g, -230, 0, 460, 330, line(3.6, G => shield(G, 0.87)), M.iron, {bevel: 1.8, k: 1.3});
    if (M.real) for (const [x, y] of [[0, 294], [0, 22]]) { g.fillStyle = '#0a0203'; disc(g, x, y, 11); g.fillStyle = radial(g, x - 3, y - 3, 0, 10, [[0, '#ff9a8a'], [0.35, '#d3182a'], [1, '#4a040c']]); disc(g, x, y, 9); }
  }
  /** 第 i 支蜡烛的顶在哪。现场的代码里有同样一份 */
  const wick = i => Math.round(GY + Math.sqrt(304 * 304 - Math.pow((i - 4.5) * 36, 2)) + 26);

  piece('gothic-front', W, H, g => { g.translate(X, 0); front(g, REAL); }, 0.6);
  /** 透过来的红光照在石头棱上：小图放大用，只有一种红，亮度放在透明度里 */
  piece('gothic-lit', 900, 400, g => {
    const c = layer(W, H, G => { G.translate(X, 0); front(G, LIGHT); }), s = layer(900, 400, G => { G.imageSmoothingQuality = 'high'; G.drawImage(c, 275, 0, 2250, 1000, 0, 0, 900, 400); }), d = s.getContext('2d').getImageData(0, 0, 900, 400).data;
    g.drawImage(px(900, 400, (x, y, o) => { const v = d[(y * 900 + x) * 4]; o[0] = 255; o[1] = 48; o[2] = 40; o[3] = v < 12 ? 0 : Math.min(255, Math.round(v * 1.1 / 16) * 16); }), 0, 0);
  }, 0.5);

  /* ---- 会动的东西 ---- */

  /** 花窗玻璃：红的为主，边上小圆是琥珀和紫 */
  piece('gothic-glass', 320, 320, g => {
    const n = noise(21), q = ramp([[0, '#fff0c0'], [0.14, '#ff8a4a'], [0.34, '#f0281c'], [0.66, '#b00c1c'], [1, '#4c0512']]);
    g.drawImage(px(320, 320, (x, y, o) => {
      const dx = x - 160, dy = y - 160, r = Math.hypot(dx, dy), a = (Math.atan2(dx, -dy) / RAD + 360) % 360, k = Math.round(a / 30) * 30, cx = 130 * Math.sin(k * RAD), cy = -130 * Math.cos(k * RAD), e = Math.hypot(dx - cx, dy - cy), cell = Math.floor(r / 17) * 7 + Math.floor(a / 15) * 13, j = Math.abs(Math.sin(cell * 12.9898) * 43758.5) % 1;
      q(clamp(r / 158 + 0.10 * n(x / 24, y / 24, 3)), o); let l = 0.80 + 0.36 * j + 0.22 * n(x / 9, y / 9, 2);
      if (e < 15) { const amber = (k / 30) % 2; o[0] = amber ? 255 : 150; o[1] = amber ? 150 : 34; o[2] = amber ? 50 : 96; }
      const lead = Math.min(Math.abs(r % 17 - 8.5) < 7.9 ? 9 : 0, 9); if (!lead && r > 34 && r < 118) l *= 0.45;
      o[0] = Math.min(255, o[0] * l); o[1] = Math.min(255, o[1] * l); o[2] = Math.min(255, o[2] * l); o[3] = 255 * clamp(159 - r);
    }), 0, 0);
  }, 0.72);
  /** 两翼窗子的玻璃：菱形小块 */
  piece('gothic-pane', 168, 300, g => {
    const n = noise(27), q = ramp([[0, '#3a0410'], [0.35, '#8e0c1c'], [0.7, '#d01c20'], [1, '#ff7a56']]);
    g.imageSmoothingQuality = 'high'; g.drawImage(px(504, 900, (x, y, o) => { x /= 3; y /= 3; const u = (x + y * 0.62) / 14, v = (x - y * 0.62) / 14, i = Math.floor(u), j = Math.floor(v), h = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1, e = Math.min(u - i, v - j, 1 - u + i, 1 - v + j), c = Math.exp(-(Math.pow((x - 84) / 80, 2) + Math.pow((y - 170) / 150, 2))); q(clamp(0.10 + 0.62 * c + 0.30 * (h - 0.5) + 0.12 * n(x / 20, y / 20, 2)), o); const l = 0.34 + 0.66 * ease(0.05, 0.12, e); o[0] *= l; o[1] *= l; o[2] *= l; }), 0, 0, 168, 300);
  }, 0.6);

  /** 长廊里的一道拱：60 像素一米，眼睛的高度在 y=430，背后有红光 */
  piece('gothic-arch', 540, 540, g => {
    const n = noise(33), rim = (n0, x, y, o) => { const v = 1 + 0.35 * n(x / 26, y / 26, 3) + 0.14 * n(x / 5, y / 5, 2), d = clamp((n0[0] * L1[0] + n0[1] * L1[1] + n0[2] * L1[2] + 0.2) / 1.2), dx = 270 - x, dy = 400 - y, l = Math.hypot(dx, dy) || 1, f = Math.max(0, (n0[0] * dx + n0[1] * dy) / l), b = (0.35 + 0.8 * d) * v; o[0] = Math.min(255, 40 * b + 255 * Math.pow(f, 1.6) * 0.95); o[1] = 37 * b + 74 * Math.pow(f, 1.8); o[2] = 44 * b + 40 * Math.pow(f, 2); };
    g.save(); g.beginPath(); ogive(g, 270, 330, 252, 534, 1.3); ogive(g, 270, 330, 192, 534, 1.35); g.fillStyle = '#0e0c10'; g.fill('evenodd'); g.restore();
    const B = [0, 0, 540, 540]; block(g, ...B, line(16, G => ogive(G, 270, 330, 200, 340, 1.35)), rim, {bevel: 8, k: 1.1}); block(g, ...B, line(9, G => ogive(G, 270, 330, 217, 340, 1.33)), rim, {bevel: 4.5}); block(g, ...B, line(14, G => ogive(G, 270, 330, 236, 340, 1.31)), rim, {bevel: 7});
    block(g, ...B, line(5, ...[-1, 1].flatMap(m => [0.12, 0.29, 0.46, 0.63, 0.80].map(t => G => { const R = 192 * 1.35, q = t * 1.31, x = 270 - m * (R - 192) + m * R * Math.cos(q), y = 330 - R * Math.sin(q); G.arc(x - m * 2 * Math.cos(q), y + 2 * Math.sin(q), 18, 0, TAU); }))), rim, {bevel: 2.5});
    for (const m of [-1, 1]) { for (const [d, w] of [[238, 16], [219, 12], [201, 18]]) { const x = 270 + m * d; block(g, x - w, 326, 2 * w, 210, G => { G.fillRect(x - w / 2, 330, w, 200); for (const [y, k, h] of [[326, 7, 9], [338, 3, 5], [512, 4, 7], [520, 8, 12]]) { rr(G, x - w / 2 - k / 2, y, w + k, h, 3); G.fill(); } }, rim, {bevel: w / 2, k: 1.1}); }
      const x = 270 + m * 219; g.fillStyle = radial(g, x, 412, 0, 44, [[0, 'rgba(255,206,130,.85)'], [0.25, 'rgba(255,130,60,.36)'], [1, 'rgba(255,70,30,0)']]); disc(g, x, 412, 44); g.fillStyle = '#e8d7b4'; g.fillRect(x - 3.5, 424, 7, 18); g.fillStyle = '#0a0809'; g.fillRect(x - 9, 442, 18, 4); g.fillStyle = '#fff3c8'; g.beginPath(); g.ellipse(x, 414, 3.4, 9, 0, 0, TAU); g.fill(); }
  }, 0.72);

  /** 剑：转轴在 (32, 250)，剑尖在上 */
  piece('gothic-sword', 64, 356, g => {
    const blade = k => [[32, 12 - k * 1.5], [38.5 + k, 34], [41 + k, 200], [23 - k, 200], [25.5 - k, 34]];
    g.save(); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 6; g.shadowOffsetX = 3; g.shadowOffsetY = 3; poly(g, blade(2.4)); g.fillStyle = '#060507'; g.fill(); g.restore();
    poly(g, [[32, 13], [32, 200], [23, 200], [25.5, 34]]); g.fillStyle = linear(g, 0, 12, 0, 200, [[0, '#ffffff'], [0.6, '#f3eeee'], [1, '#c9c4ca']]); g.fill();
    poly(g, [[32, 13], [38.5, 34], [41, 200], [32, 200]]); g.fillStyle = linear(g, 0, 12, 0, 200, [[0, '#d9d5da'], [0.6, '#a5a0a9'], [1, '#77727d']]); g.fill();
    g.fillStyle = linear(g, 0, 40, 0, 200, [[0, 'rgba(255,60,40,0)'], [0.25, '#ff4632'], [1, '#a80f16']]); poly(g, [[32, 44], [34.4, 200], [29.6, 200]]); g.fill();
    g.drawImage(relief(64, 356, G => { G.beginPath(); G.moveTo(4, 186); G.quadraticCurveTo(12, 208, 32, 204); G.quadraticCurveTo(52, 208, 60, 186); G.quadraticCurveTo(58, 218, 32, 220); G.quadraticCurveTo(6, 218, 4, 186); G.closePath(); G.fill(); G.fillRect(27, 214, 10, 106); poly(G, [[32, 306], [44, 322], [32, 350], [20, 322]]); G.fill(); }, MAT.metal(COLD, {gain: 1.55}), {bevel: 6, k: 1.3, kind: 'flat', smooth: 1}), 0, 0);
    poly(g, [[32, 313], [37.5, 322], [32, 336], [26.5, 322]]); g.fillStyle = '#c1121f'; g.fill();
  }, 0.84);
  /** 剑柄上的铁扣，中间一颗红宝石 */
  piece('gothic-hub', 84, 84, g => {
    g.drawImage(relief(84, 84, G => { for (let i = 0; i < 6; i++) thorn(G, 42, 42, i * 60 + 30, 26, 40, 22); disc(G, 42, 42, 31); }, MAT.metal(COLD, {gain: 1.35}), {bevel: 8, k: 1.25}), 0, 0); g.fillStyle = '#060507'; disc(g, 42, 42, 20);
    g.drawImage(relief(84, 84, G => ring(G, 42, 42, 22, 17), MAT.metal(COLD, {gain: 1.6}), {bevel: 2.5}), 0, 0); g.fillStyle = radial(g, 36, 34, 0, 20, [[0, '#ffd0c0'], [0.22, '#ff4a3c'], [0.6, '#a80d1a'], [1, '#30030a']]); disc(g, 42, 42, 16.5);
  }, 0.84);
  /** 烛火：根在 (32, 80) */
  piece('gothic-flame', 64, 96, g => {
    g.fillStyle = radial(g, 32, 60, 0, 32, [[0, 'rgba(255,160,70,.62)'], [0.4, 'rgba(255,104,40,.26)'], [1, 'rgba(255,80,20,0)']]); disc(g, 32, 60, 32);
    const drop = (h, w, y) => { g.beginPath(); g.moveTo(32 + w * 0.12, y - h); g.bezierCurveTo(32 + w * 0.45, y - h * 0.66, 32 + w * 1.2, y - h * 0.34, 32 + w * 0.62, y - h * 0.07); g.quadraticCurveTo(32, y + 3, 32 - w * 0.62, y - h * 0.07); g.bezierCurveTo(32 - w * 1.2, y - h * 0.34, 32 - w * 0.35, y - h * 0.6, 32 + w * 0.12, y - h); g.closePath(); };
    drop(56, 10, 80); g.fillStyle = linear(g, 0, 24, 0, 82, [[0, 'rgba(255,60,20,.5)'], [0.35, '#ff7d28'], [0.75, '#ffab46'], [1, 'rgba(90,110,255,.65)']]); g.fill(); drop(40, 6.6, 78); g.fillStyle = linear(g, 0, 38, 0, 80, [[0, '#ffc860'], [0.5, '#fff6d4'], [1, '#ffd890']]); g.fill();
  }, 0.84);
  /** 烟：小图，放大用 */
  piece('gothic-smoke', 200, 100, g => {
    const a = noise(41), b = noise(42); g.drawImage(px(200, 100, (x, y, o) => { const u = x / 100 - 1, v = y / 50 - 1, p = a(x / 50, y / 50, 2), q = a(x / 50 + 7, y / 50 + 3, 2), s = b(x / 46 + 1.1 * p, y / 30 + 1.1 * q, 3), r = 1 - Math.abs(b(x / 40 + 1.3 * q + 9, y / 26 + 1.3 * p, 2)), e = clamp(1 - Math.pow(Math.hypot(u, v), 1.8)); o[0] = 184; o[1] = 174; o[2] = 182; o[3] = 6 * Math.round(26 * e * clamp(0.75 * ease(-0.25, 0.7, s) + 0.35 * Math.pow(r, 4) * ease(-0.4, 0.4, s))); }), 0, 0);
  }, 0.5);
})();
