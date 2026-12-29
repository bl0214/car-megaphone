'use strict';
/* 国风：青绿山水的夜，两块玉璧做表，一条发光的河。全是噪声和曲线画的 */
(() => {
  const X = 1400, W = 2800, H = 1000, GX = 474, GY = 486;

  /* ---- 小工具 ---- */

  /** 只算一小块的立体形状；o.drop 是影子，只落在已经画了东西的地方 */
  function block(g, x0, y0, w, h, draw, mat, o = {}) {
    const m = (n, x, y, out) => mat(n, x + x0, y + y0, out), b = o.bump, c = relief(w, h, G => { G.translate(-x0, -y0); draw(G); }, m, {...o, shadow: 0, bump: b && ((x, y) => b(x + x0, y + y0))}), d = o.drop;
    if (d) { g.save(); g.globalCompositeOperation = 'source-atop'; g.shadowColor = d.color || 'rgba(0,0,0,.7)'; g.shadowBlur = d.blur; g.shadowOffsetX = 5000 + (d.x || 0); g.shadowOffsetY = d.y; g.drawImage(c, x0 - 5000, y0); g.restore(); }
    g.drawImage(c, x0, y0);
  }
  /** 灰度画当高低用：白高黑低 */
  function height(w, h, paint, blur = 0.8) {
    let c = layer(w, h, g => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); paint(g); }); if (blur) c = soft(c, blur);
    const d = c.getContext('2d').getImageData(0, 0, w, h).data, a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
    return (x, y) => a[y * w + x] || 0;
  }
  /** 粗细会变的一笔：P = [x, y, 粗] */
  function brush(g, P) {
    const L = [], R = [];
    P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * p[2] / 2, ny = (b[0] - a[0]) / d * p[2] / 2; L.push([p[0] + nx, p[1] + ny]); R.unshift([p[0] - nx, p[1] - ny]); });
    poly(g, [...L, ...R]); g.fill();
    for (const p of [P[0], P[P.length - 1]]) disc(g, p[0], p[1], p[2] / 2);
  }
  /** 往里卷的一笔：从 a0 起转 turn（正 = 顺时针），半径 R 收到 r，粗细 w0 到 w1 */
  function curl(x, y, R, r, a0, turn, w0, w1) {
    const P = []; for (let i = 0; i <= 40; i++) { const t = i / 40, q = mix(R, r, Math.pow(t, 0.75)), a = a0 + turn * t; P.push([x + q * Math.cos(a), y + q * Math.sin(a), mix(w0, w1, t) * Math.min(1, 0.2 + t * 7)]); } return P;
  }
  /** 过这几个点的顺滑曲线，每段 k 份。点可以带粗细 */
  function flow(P, k = 14) {
    const o = [], n = P.length;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < k + (i === n - 2 ? 1 : 0); j++) { const t = j / k, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)]; o.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
    return o;
  }

  /* ---- 祥云：几道往里卷的粗线搭成云头，线的另一头拖成尾巴 ---- */

  /** curl = [x, y, 半径, 收到多小, 从几度开始, 转几圈, 粗, 细]；flow = 尾巴 [x, y, 粗]；body = 云的身子（圆） */
  const CLOUD = {
    /* 对称的如意云头，底线顺着圆边往上弯 */
    head: {curl: [[35, -2, 32, 7, 218, 1.30, 9, 6], [-35, -2, 32, 7, -38, -1.30, 9, 6], [82, 8, 18, 5, 212, 1.18, 6.5, 5], [-82, 8, 18, 5, -32, -1.18, 6.5, 5]],
      flow: [[[-124, 2, 2], [-88, 30, 7], [-42, 41, 9], [0, 44, 11], [42, 41, 9], [88, 30, 7], [124, 2, 2]], [[0, -40, 3], [0, -32, 10], [0, -22, 6], [0, -14, 2]], [[0, 6, 2], [0, 17, 11], [0, 28, 5]]],
      body: [[35, -2, 32], [-35, -2, 32], [82, 8, 18], [-82, 8, 18], [0, 16, 30]]},
    /* 往右飘的长云 */
    long: {curl: [[-70, 6, 36, 8, 92, 1.22, 7, 5], [-70, 6, 27, 12, 120, 0.72, 2.2, 1.6], [-20, -28, 32, 7, 150, 1.26, 6.5, 5], [-20, -28, 23, 11, 180, 0.66, 2, 1.5], [32, -8, 25, 6, 160, 1.24, 5.5, 4.5], [-118, 18, 22, 5, 12, -1.22, 5.5, 4.5], [74, 8, 17, 4, 165, 1.2, 4.5, 3.5], [-6, 8, 19, 5, 175, 1.15, 4.5, 3.5]],
      flow: [[[-72, 42, 7], [-20, 47, 8], [50, 40, 7], [116, 30, 5], [186, 36, 1.2]], [[-96, 52, 1.2], [-40, 60, 4], [40, 56, 4], [120, 47, 1.2]], [[40, 26, 1.2], [84, 26, 4.5], [130, 14, 3.5], [176, 17, 1]], [[-150, 44, 1], [-118, 42, 4], [-84, 44, 3]]],
      body: [[-70, 6, 36], [-20, -28, 32], [32, -8, 25], [-118, 18, 22], [74, 8, 17], [-40, 18, 30], [6, 14, 30], [50, 18, 18]]},
    /* 小的 */
    small: {curl: [[0, 0, 26, 6, 95, 1.2, 6, 4.5], [0, 0, 18, 9, 120, 0.7, 1.8, 1.4], [35, 4, 18, 5, 165, 1.2, 4.5, 3.5], [-34, 9, 17, 4, 12, -1.2, 4.5, 3.5]],
      flow: [[[0, 26, 5.5], [36, 32, 6.5], [80, 24, 4.5], [124, 28, 1]], [[-34, 36, 1], [10, 42, 3.5], [60, 40, 1]]], body: [[0, 0, 26], [35, 4, 18], [-34, 9, 17], [16, 16, 20]]}
  };
  const lines = c => [...c.curl.map(q => curl(q[0], q[1], q[2], q[3], q[4] * RAD, q[5] * TAU, q[6], q[7])), ...c.flow.map(f => flow(f))];
  /** 只画云的线。k 整体加粗 */
  function scroll(g, c, k = 1) { for (const P of lines(c)) brush(g, P.map(p => [p[0], p[1], p[2] * k])); for (const q of c.curl) { const P = curl(q[0], q[1], q[2], q[3], q[4] * RAD, q[5] * TAU, 1, 1)[40]; disc(g, P[0], P[1], q[7] * 0.78 * k); } }
  /** 金线云：身子一层淡金雾，线是打出来的金丝。画在 g 上 (x, y)，m = -1 左右翻 */
  function golden(g, c, x, y, k = 1, m = 1, fog = 0.8, gain = 1.25) {
    const w = 420 * k, h = 210 * k, at = G => { G.translate(w / 2, h / 2); G.scale(k * m, k); }, mist = layer(w, h, G => { G.save(); at(G); G.fillStyle = '#fff'; body(G, c); G.restore(); });
    g.save(); g.globalAlpha *= fog; g.drawImage(within(layer(w, h, G => { G.fillStyle = linear(G, 0, h * 0.18, 0, h * 0.78, [[0, 'rgba(150,112,48,.9)'], [0.5, 'rgba(92,74,42,.55)'], [1, 'rgba(60,60,60,0)']]); G.fillRect(0, 0, w, h); }), soft(mist, 1.5 * k)), x - w / 2, y - h / 2); g.restore();
    g.drawImage(relief(w, h, G => { at(G); scroll(G, c, k < 0.7 ? 1.25 : 1); }, MAT.metal(GOLD, {gain}), {bevel: 4 * k, smooth: 1, k: 1.1}), x - w / 2, y - h / 2);
  }
  /** 云的身子 */
  function body(g, c) { for (const p of c.body) disc(g, p[0], p[1], p[2]); for (const f of c.flow) brush(g, flow(f)); }

  /* ---- 玉 ---- */

  /** 玉的颜色：揉开的噪声当云絮，细的亮纹当石筋 */
  function marble(seed, tones, size = 1) {
    const a = noise(seed), b = noise(seed + 1), c = noise(seed + 2), hue = ramp(tones);
    return (x, y, o, add = 0) => {
      x /= size; y /= size;
      const p = a(x / 150, y / 150, 3), q = a(x / 150 + 9.2, y / 150 + 5.1, 3), v = b(x / 95 + 1.7 * p, y / 95 + 1.7 * q, 4), k = 1 - Math.abs(c(x / 130 + 1.2 * q, y / 130 - 1.2 * p, 4)), d = 1 - Math.abs(c(x / 90 + 1.4 * p + 40, y / 90 + 1.1 * q, 3));
      hue(0.44 + 0.30 * v + 0.10 * b(x / 21 + 2 * q, y / 21 + 2 * p, 2) + 0.17 * Math.pow(k, 11) - 0.10 * Math.pow(d, 16) + add, o);
    };
  }
  const GREEN = [[0, '#0a3023'], [0.22, '#124a36'], [0.44, '#226a4e'], [0.64, '#42906e'], [0.84, '#86c4a2'], [1, '#d6f0dc']];
  /** 玉的光：漫反射弱，薄的地方透亮，面上一层油润的高光 */
  function jade(stone, glow) {
    return (n, x, y, out) => {
      stone(x, y, out, glow ? glow(x, y) : 0);
      const d = clamp((n[0] * L1[0] + n[1] * L1[1] + n[2] * L1[2] + 0.2) / 1.2), rx = 2 * n[2] * n[0], ry = 2 * n[2] * n[1], rz = 2 * n[2] * n[2] - 1, a = Math.max(0, rx * L1[0] + ry * L1[1] + rz * L1[2]), b = Math.max(0, rx * L2[0] + ry * L2[1] + rz * L2[2]);
      const w = 0.50 + 0.72 * d, s = 0.42 * Math.pow(a, 34) + 0.10 * Math.pow(a, 6), t = 0.30 * Math.pow(b, 5) + 0.16 * (1 - n[2]);
      out[0] = Math.min(255, out[0] * w + 235 * s + 90 * t); out[1] = Math.min(255, out[1] * w + 255 * s + 210 * t); out[2] = Math.min(255, out[2] * w + 240 * s + 140 * t);
    };
  }

  /* ---- 表盘：金圈 600×600，圆心 300 ---- */

  function dial(g) {
    const c = 300, ringed = (r1, r2) => G => ring(G, c, c, r2, r1), gold = MAT.metal(GOLD, {gain: 1.2, tex: spun(c, c, 5, 0.08)});
    /* 玉环，下面刻一朵云，里圈一排乳丁 */
    const cut = height(600, 600, G => {
      G.fillStyle = '#fff'; G.save(); G.translate(c, c + 184); G.scale(0.98, 0.98); scroll(G, CLOUD.head, 1.25); G.restore();
      for (let i = 0; i < 48; i++) { const a = (i + 0.5) / 48 * TAU, x = c + 149 * Math.sin(a), y = c - 149 * Math.cos(a); disc(G, x, y, 4.6); }
    }, 0), high = (() => { const m = layer(600, 600, G => { G.fillStyle = '#fff'; G.save(); G.translate(c, c + 184); G.scale(0.98, 0.98); scroll(G, CLOUD.head, 1.25); G.restore(); for (let i = 0; i < 48; i++) { const a = (i + 0.5) / 48 * TAU; disc(G, c + 149 * Math.sin(a), c - 149 * Math.cos(a), 4.6); } }), d = depth(alphaOf(m), 600, 600); const H = smear(d.map(v => 4.6 * Math.sqrt(1 - Math.pow(1 - Math.min(1, v / 4.6), 2))), 600, 600, 1); return (x, y) => H[y * 600 + x]; })(),
      deep = (() => { const a = smear(Float32Array.from({length: 360000}, (_, i) => cut(i % 600, i / 600 | 0)), 600, 600, 5); return (x, y) => clamp(a[y * 600 + x] * 1.5 - cut(x, y)); })();
    const stone = marble(21, GREEN), r = (x, y) => Math.hypot(x - c, y - c);
    block(g, 60, 60, 480, 480, ringed(130, 240), jade(stone, (x, y) => 0.15 * Math.exp(-Math.pow((r(x, y) - 192) / 30, 2)) - 0.06 + 0.12 * cut(x, y) - 0.34 * deep(x, y)), {bevel: 20, k: 1.15, smooth: 2, bump: (x, y) => 1.5 * high(x, y)});
    /* 外圈：两道金边夹一圈回纹 */
    const fret = height(600, 600, G => {
      G.strokeStyle = '#fff'; G.lineWidth = 2.4; G.lineCap = 'square'; G.lineJoin = 'miter';
      for (let i = 0; i < 60; i++) { G.save(); G.translate(c, c); G.rotate(i / 60 * TAU); G.translate(0, -256); G.beginPath(); [[-13, 6], [-13, -7], [7, -7], [7, 3], [-6, 3], [-6, -2.5], [1.5, -2.5]].forEach((p, j) => j ? G.lineTo(p[0], p[1]) : G.moveTo(p[0], p[1])); G.stroke(); G.restore(); }
    }, 0.5);
    block(g, 20, 20, 560, 560, ringed(236, 278), gold, {bevel: 10, k: 1.15, smooth: 1.4, bump: (x, y) => { const q = r(x, y); return 3.2 * fret(x, y) - 4 * ease(266, 264, q) * ease(246, 248, q); }, drop: {blur: 14, y: 5, color: 'rgba(2,16,10,.85)'}});
    /* 里圈 */
    block(g, 160, 160, 280, 280, ringed(120, 136), gold, {bevel: 8, k: 1.2, smooth: 1, drop: {blur: 10, y: 5, color: 'rgba(2,16,10,.85)'}});
    /* 圈上嵌四颗玉 */
    for (const a of [45, 135, 225, 315]) { const x = c + 257 * Math.sin(a * RAD), y = c - 257 * Math.cos(a * RAD); block(g, x - 24, y - 24, 48, 48, G => ring(G, x, y, 17, 11), MAT.metal(GOLD, {gain: 1.3}), {bevel: 3, drop: {blur: 5, y: 2}}); block(g, x - 14, y - 14, 28, 28, G => disc(G, x, y, 11.5), jade(marble(5, GREEN, 0.4), () => 0.12), {bevel: 11, kind: 'dome', smooth: 1}); }
    /* 顶上一朵金云 */
    const clasp = {body: [[0, 0, 25], [-33, 7, 16], [33, 7, 16], [-58, 13, 9], [58, 13, 9]], curl: [[-34, 6, 14, 3, -60, -1.2, 4.6, 3.6], [34, 6, 14, 3, 240, 1.2, 4.6, 3.6]], flow: []}, top = G => G.translate(c, 40);
    block(g, c - 90, 0, 180, 84, G => { top(G); body(G, clasp); }, MAT.metal(GOLD, {gain: 0.8}), {bevel: 6, drop: {blur: 7, y: 4, color: 'rgba(10,6,0,.9)'}});
    block(g, c - 90, 0, 180, 84, G => { top(G); scroll(G, clasp); disc(G, -60, 13, 4); disc(G, 60, 13, 4); ring(G, 0, 0, 24, 17); }, MAT.metal(GOLD, {gain: 1.4}), {bevel: 3.5, k: 1.3, drop: {blur: 3, y: 2, color: 'rgba(30,14,0,.9)'}});
    block(g, c - 20, 20, 40, 40, G => disc(G, c, 40, 17.5), jade(marble(8, GREEN, 0.5), () => 0.16), {bevel: 17, kind: 'dome', smooth: 1});
    /* 放珠子的槽 */
    const slot = (G, r1, r2, d) => { G.beginPath(); G.arc(c, c, r2, (90 - d) * RAD, (90 + d) * RAD); G.arc(c + (r1 + r2) / 2 * Math.cos((90 + d) * RAD), c + (r1 + r2) / 2 * Math.sin((90 + d) * RAD), (r2 - r1) / 2, (90 + d) * RAD, (270 + d) * RAD); G.arc(c, c, r1, (90 + d) * RAD, (90 - d) * RAD, true); G.arc(c + (r1 + r2) / 2 * Math.cos((90 - d) * RAD), c + (r1 + r2) / 2 * Math.sin((90 - d) * RAD), (r2 - r1) / 2, (270 - d) * RAD, (90 - d) * RAD); G.closePath(); };
    g.save(); g.globalCompositeOperation = 'destination-over'; slot(g, 284, 314, 33); g.fillStyle = '#0a1628'; g.fill(); g.restore();
    block(g, 90, 520, 420, 110, G => { slot(G, 286, 312, 33); G.lineWidth = 5; G.stroke(); }, MAT.metal(GOLD, {gain: 1.2}), {bevel: 2.5, k: 1.2});
    /* 漆面 */
    g.fillStyle = radial(g, c, c - 30, 10, 130, [[0, '#1d3557'], [0.6, '#122340'], [1, '#070f20']]); disc(g, c, c, 121);
  }
  piece('jade-dial', 600, 624, dial, 0.8);
  piece('jade-cloud', 380, 170, g => { g.translate(-12, 0); golden(g, CLOUD.long, 190, 92, 1); }, 0.78);

  /* ---- 山水 ---- */

  /** 山的轮廓，从左脚到右脚。p q 是左右两边的陡法：大的圆头陡壁，小的尖 */
  function crest(xc, yt, hw, yf, p, q, n, sd) {
    const P = [], h = yf - yt, m = Math.max(12, Math.round(hw / 5));
    for (let i = -m; i <= m; i++) { const t = i / m, e = Math.abs(t); P.push([xc + t * hw * (1 + 0.10 * n(t * 2 + sd, 7.7, 2)), yt + h * Math.max(0, Math.pow(e, t < 0 ? p : q) + (0.13 * n(t * 2.7 + sd, sd * 1.7, 3) + 0.045 * n(t * 10 + sd, 4.4, 2)) * (0.25 + e) * (1.15 - e))]); }
    return P;
  }
  const tone = (c, a) => rgba(c, a), blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const AZUR = [[9, 42, 74], [34, 104, 150], [104, 164, 184]], MALA = [[8, 56, 52], [36, 124, 98], [122, 178, 146]], OCHRE = [150, 116, 72], INK = [5, 13, 22];
  /** 一片石头：上沿颜色最浓，往下淡成赭石，再化进雾里；朝月亮的一边亮。上沿一道墨、一道金 */
  function slab(g, P, y0, y1, k, side, o) {
    const x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0])), C = [0, 1, 2].map(i => blend(blend(AZUR[i], MALA[i], k), o.air, o.far)), oc = blend(OCHRE, o.air, o.far), w = Math.ceil(x1 - x0) + 4, c = cv(w, Math.ceil(y1 - y0) + 44), G0 = g, path = () => { poly(g, [...P, [x1, y1 + 2], [x0, y1 + 2]]); };
    g = c.getContext('2d'); g.translate(2 - x0, 40 - y0);
    path(); g.fillStyle = linear(g, 0, y0, 0, y1, [[0, tone(C[1], 1)], [0.10, tone(C[1], 1)], [0.38, tone(blend(C[1], C[2], 0.5), 1)], [0.66, tone(blend(C[2], oc, 0.62), 0.92)], [1, tone(oc, 0.10)]]); g.fill();
    path(); g.fillStyle = linear(g, side > 0 ? x0 : x1, 0, side > 0 ? x1 : x0, 0, [[0, tone(C[0], 0.92)], [0.36, tone(C[0], 0.42)], [0.62, tone(C[0], 0)], [0.82, tone([206, 236, 220], 0)], [1, tone([206, 236, 220], 0.30)]]); g.fill();
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = linear(g, 0, y0, 0, y1, [[0, '#000'], [0.5, '#000'], [1, 'rgba(0,0,0,0)']]); g.fillRect(x0 - 2, y0 - 40, w, y1 - y0 + 44); G0.drawImage(c, x0 - 2, y0 - 40);
  }
  /** 一座山：一片压一片的石头。[中心, 山顶, 半宽, 山脚, 青 0 ~ 绿 1, 左陡, 右陡] */
  function mount(G, [xc, yt, hw, yf, hue, p = 1.6, q = 1.6], o, r) {
    const n = o.n, h = yf - yt, side = xc < 0 ? 1 : -1, w = hw * 2.5, c = layer(w, h + 60, g => {
      g.translate(w / 2 - xc, 30 - yt);
      const edge = (P, a) => { const S = P.filter((_, i) => i > 1 && i < P.length - 2); g.fillStyle = tone(INK, 0.62 * a * (1 - o.far)); brush(g, S.map((p, i) => [p[0], p[1] + 1.4, 3.4 * (0.6 + 0.8 * Math.abs(n(i * 0.3, p[0] * 0.01, 2)))])); g.fillStyle = tone([240, 200, 116], o.gold * a); brush(g, S.map((p, i) => [p[0], p[1], Math.max(0.3, o.line * (0.75 + 1.1 * n(i * 0.21 + 5, p[1] * 0.02, 2)))])); };
      const ribs = (P, H, m) => { for (let i = 0; i < m; i++) { const j = 2 + r() * (P.length - 4) | 0, a = P[j], t = (j / (P.length - 1) - 0.5) * 2, l = H * (0.22 + 0.5 * r()), b = hw * 0.16 * t; g.fillStyle = tone(INK, (0.16 + 0.22 * r()) * (1 - o.far)); brush(g, flow([[a[0], a[1] + 3, 1], [a[0] + b * 0.5 + 3 * (r() - 0.5), a[1] + l * 0.4, 2.2 + 1.6 * r()], [a[0] + b * 1.1 + 6 * (r() - 0.5), a[1] + l * 0.8, 1.6], [a[0] + b * 1.3, a[1] + l, 0.4]], 5)); } };
      const moss = (P, m) => { for (let i = 0; i < m; i++) { const a = P[2 + r() * (P.length - 4) | 0]; for (let j = 0; j < 5; j++) { g.fillStyle = tone(blend([10, 40, 38], [58, 118, 84], r()), 0.9 * (1 - o.far)); disc(g, a[0] + 13 * (r() - 0.5), a[1] - 2.5 * r() + 2, 1.2 + 1.7 * r()); } } };
      const B = crest(xc, yt, hw, yf, p, q, n, r() * 90);
      slab(g, B, yt, yf, hue, side, o); g.save(); poly(g, [...B, [xc + hw * 1.2, yf], [xc - hw * 1.2, yf]]); g.clip(); ribs(B, h * 0.7, hw / 7 * o.rib);
      const rows = o.rows;
      for (let j = 0; j < rows; j++) {
        const t = 0.13 + 0.70 * (j + 0.4 * r()) / rows, half = hw * Math.pow(t, 1 / ((p + q) / 2)), m = 1 + Math.round(1.1 * j + r()), L = [];
        for (let i = 0; i < m; i++) L.push([xc + half * (m === 1 ? 0.5 * (r() - 0.5) : -0.86 + 1.72 * (i + 0.5 * (r() - 0.5) + 0.0) / (m - 1)), yt + h * (t + 0.10 * (r() - 0.5))]);
        L.sort((a, b) => a[1] - b[1]);
        for (const [x, y] of L) { const pw = hw * (0.24 + 0.24 * r()) * (0.75 + 0.4 * t), ph = h * (0.26 + 0.22 * r()), Q = crest(x, y, pw, y + ph, 1.1 + 1.1 * r(), 1.1 + 1.1 * r(), n, r() * 90); slab(g, Q, y, y + ph, clamp(hue + 0.7 * (r() - 0.5)), side, o); ribs(Q, ph, pw / 8 * o.rib); edge(Q, 0.8); if (o.moss) moss(Q, 1.5 * r() * o.moss); }
      }
      g.restore(); edge(B, 1); if (o.moss) moss(B, hw / 26 * o.moss);
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = linear(g, 0, yt, 0, yf, [[0, '#000'], [o.fog, '#000'], [mix(o.fog, 1, 0.6), 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(xc - w, yt - 40, 2 * w, h + 80);
    });
    G.drawImage(c, xc - w / 2, yt - 30);
  }
  const range = (g, list, o) => { const r = rng(o.seed); o.n = noise(o.seed); for (const m of list) mount(g, m, o, r); };
  /** 一条雾：低分辨率画了再放大 */
  function mist(g, y, h, seed, amt, color = '#9db8c2', k = 5) {
    const n = noise(seed), C = hex(color), w = 700, hh = Math.ceil(h / 4), c = px(w, hh, (x, yy, o) => { const t = yy / hh * 2 - 1, v = Math.exp(-t * t * k) * ease(-0.42, 0.5, n(x / 80, yy / 12, 4)); o[0] = C[0]; o[1] = C[1]; o[2] = C[2]; o[3] = 255 * amt * v; });
    g.save(); g.imageSmoothingQuality = 'high'; g.drawImage(c, -X, y, W, h); g.restore();
  }

  /** 河躺在地上：z 是多远，off 是离河心多少（河宽一半 = 1）。现场的代码里有同样一份 */
  const river = (z, off) => [(26 + 74 * Math.exp(-z / 16)) * Math.sin(2.7 * Math.log(z) - 3.1) + off * 250 / z, 474 + 1380 / z];
  /** 顺着河的一条带子：a b 是左右边（河宽一半 = 1） */
  function water(g, a, b, z0 = 2.7, z1 = 140) { const l = [], r = [], n = 120; for (let i = 0; i <= n; i++) { const z = z0 * Math.pow(z1 / z0, i / n); l.push(river(z, a)); r.unshift(river(z, b)); } poly(g, [...l, ...r]); }

  /** 松：弯的干，一层层平着的松针 */
  function pine(g, x, y, k, lean, seed) {
    const r = rng(seed), T = flow([[0, 0, 13], [lean * 14, -34, 10], [lean * 4, -70, 8], [lean * 30, -104, 6], [lean * 26, -136, 3.5]].map(p => [x + p[0] * k, y + p[1] * k, p[2] * k]), 8);
    const pad = (cx, cy, w) => { for (let layerN = 0; layerN < 2; layerN++) for (let i = 0; i < w * 0.62; i++) { const u = (r() * 2 - 1), px0 = cx + u * w, py = cy + (1 - u * u) * -w * 0.16 * r() + 3 * k; const up = layerN && r() < 0.6; g.strokeStyle = up ? tone(blend([40, 104, 84], [120, 178, 130], r()), 0.85) : tone(blend([6, 26, 30], [16, 58, 54], r()), 0.95); g.lineWidth = (up ? 0.9 : 1.3) * k; for (let j = 0; j < 7; j++) { const a = (-90 + (j - 3) * 24 + 10 * (r() - 0.5)) * RAD, l = (7 + 5 * r()) * k; g.beginPath(); g.moveTo(px0, py); g.lineTo(px0 + Math.cos(a) * l, py + Math.sin(a) * l * 0.8); g.stroke(); } } };
    const limb = (t, dx, dy, w) => { const a = T[Math.round(t * (T.length - 1))]; g.fillStyle = '#1a1512'; brush(g, flow([[a[0], a[1], 5 * k], [a[0] + dx * 0.5 * k, a[1] + (dy * 0.2 + 5) * k, 3.4 * k], [a[0] + dx * k, a[1] + dy * k, 1.6 * k]], 6)); return [a[0] + dx * k, a[1] + dy * k - 4 * k, w * k]; };
    g.fillStyle = '#15110f'; brush(g, T); g.fillStyle = 'rgba(150,116,76,.45)'; brush(g, T.map(p => [p[0] + lean * p[2] * 0.22, p[1], p[2] * 0.28]));
    const pads = [limb(0.42, -58 * lean, -14, 40), limb(0.55, 62 * lean, -4, 44), limb(0.72, -44 * lean, -16, 34), limb(0.86, 46 * lean, -8, 30), [T[T.length - 1][0], T[T.length - 1][1] - 4 * k, 36 * k]];
    for (const p of pads) pad(...p);
  }
  /** 山上的亭子：翘角的顶，里面亮着灯 */
  function kiosk(g, x, y, k) {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = radial(g, 0, -16, 0, 60, [[0, 'rgba(255,200,110,.55)'], [1, 'rgba(255,190,90,0)']]); disc(g, 0, -16, 60);
    g.fillStyle = '#ffd98c'; g.fillRect(-17, -30, 34, 28); g.fillStyle = '#7c2a1c'; for (const q of [-19, -7, 5, 17]) g.fillRect(q - 1.5, -32, 3.4, 32); g.fillStyle = '#4a1a14'; g.fillRect(-22, -4, 44, 4); g.fillStyle = '#8b8f86'; g.fillRect(-26, 0, 52, 5);
    const roof = () => { g.beginPath(); g.moveTo(-38, -34); g.quadraticCurveTo(-20, -36, -5, -56); g.lineTo(5, -56); g.quadraticCurveTo(20, -36, 38, -34); g.quadraticCurveTo(30, -28, 0, -29); g.quadraticCurveTo(-30, -28, -38, -34); g.closePath(); };
    roof(); g.fillStyle = linear(g, 0, -58, 0, -28, [[0, '#2c5c66'], [0.6, '#17353f'], [1, '#0c1e26']]); g.fill(); g.strokeStyle = '#e8c06c'; g.lineWidth = 1.6; g.stroke(); g.fillStyle = '#f0ca78'; disc(g, 0, -60, 3.4); g.fillRect(-1, -60, 2, 6);
    g.restore();
  }

  /** 海水纹：一层层半圆的浪，深蓝底，细金线 */
  function waves(g, x0, y0, x1, y1, r = 24) {
    for (let j = 0, y = y0; y < y1 + r; y += r * 0.5, j++) for (let x = x0 - (j % 2 ? r : 0); x < x1 + r; x += 2 * r) {
      g.fillStyle = '#0e2038'; disc(g, x, y + r * 0.2, r); g.lineWidth = 1;
      [1, 0.76, 0.52, 0.28].forEach((k, i) => { g.strokeStyle = i ? 'rgba(112,150,186,.20)' : 'rgba(222,178,96,.30)'; g.beginPath(); g.arc(x, y + r * 0.2, r * k - 0.6, Math.PI, TAU); g.stroke(); });
    }
  }
  /** 上下的边：中间鼓出一块匾，角往里凹 */
  function border(g, up) {
    const e = up ? 1 : -1, y0 = up ? -20 : H + 20, y1 = up ? 66 : H - 86, y2 = up ? 126 : H - 142, a = 300, n = 26;
    const path = (G, d) => { const Y1 = y1 - e * d, Y2 = y2 - e * d, A = a - d; G.moveTo(-X - 20, Y1); G.lineTo(-A, Y1); G.lineTo(-A, Y2 - e * n); G.arc(-A, Y2, n, up ? -Math.PI / 2 : Math.PI / 2, 0, !up); G.lineTo(A - n, Y2); G.arc(A, Y2, n, Math.PI, up ? -Math.PI / 2 : Math.PI / 2, !up); G.lineTo(A, Y1); G.lineTo(X + 20, Y1); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 26; g.shadowOffsetY = e * 6; g.beginPath(); path(g, 0); g.lineTo(X + 20, y0); g.lineTo(-X - 20, y0); g.closePath(); g.fillStyle = '#0c1c32'; g.fill(); g.restore();
    g.save(); g.beginPath(); path(g, 0); g.lineTo(X + 20, y0); g.lineTo(-X - 20, y0); g.closePath(); g.clip(); waves(g, -X, up ? -10 : H - 150, X, up ? 130 : H);
    /* 字底下的纹压暗 */
    g.fillStyle = linear(g, 0, y1, 0, up ? 0 : H, [[0, 'rgba(9,22,40,.35)'], [0.35, 'rgba(9,22,40,.72)'], [1, 'rgba(6,15,28,.86)']]); g.fillRect(-X, Math.min(y0, y1), W, Math.abs(y1 - y0)); g.fillStyle = 'rgba(9,22,40,.74)'; g.fillRect(-a, Math.min(y1, y2), 2 * a, Math.abs(y2 - y1)); g.restore();
    const gold = MAT.metal(GOLD, {gain: 1.25}), yy = Math.min(y1, y2) - 14;
    block(g, -X, yy, W, 90, G => { G.lineWidth = 6; G.beginPath(); path(G, 0); G.stroke(); }, gold, {bevel: 3, k: 1.3});
    block(g, -X, yy, W, 90, G => { G.lineWidth = 1.8; G.beginPath(); path(G, 9); G.stroke(); }, gold, {bevel: 1, smooth: 0});
  }

  piece('jade-bg', W, H, g => {
    /* 天和月亮 */
    g.fillStyle = linear(g, 0, 0, 0, 640, [[0, '#0a1526'], [0.4, '#143049'], [0.75, '#2f5266'], [1, '#43656f']]); g.fillRect(0, 0, W, H);
    g.translate(X, 0);
    g.fillStyle = radial(g, 0, 244, 40, 800, [[0, 'rgba(222,230,212,.70)'], [0.14, 'rgba(164,194,196,.40)'], [0.5, 'rgba(90,130,150,.14)'], [1, 'rgba(60,100,130,0)']]); g.fillRect(-X, 0, W, H);
    const r = rng(8); for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 2700, y = 90 + 300 * r(); if (Math.abs(x) < 260) continue; g.fillStyle = `rgba(232,236,220,${0.2 + 0.5 * r()})`; disc(g, x, y, 0.7 + 0.9 * r()); }
    const mn = noise(77), M = 84;
    g.drawImage(px(2 * M + 4, 2 * M + 4, (x, y, o) => { const dx = x - M - 2, dy = y - M - 2, d = Math.hypot(dx, dy), v = 0.5 + 0.5 * mn(x / 46, y / 46, 4), e = 1 - 0.13 * ease(0.2, 0.75, v) - 0.10 * ease(0.6, 1, d / M); o[0] = 253 * e; o[1] = 247 * e; o[2] = 222 * e; o[3] = 255 * clamp((M - d) / 2 + 0.5); }), -M - 2, 244 - M - 2);
    mist(g, 130, 170, 91, .42, '#5d8296', 4); mist(g, 236, 120, 92, .5, '#7fa0ac', 5);
    golden(g, CLOUD.long, -190, 178, 0.62, 1, 0.8, 1.1); golden(g, CLOUD.small, 176, 206, 0.6, -1, 0.8, 1.1);
    /* 远山到近山，一层山一层雾 */
    const air = [116, 150, 164];
    range(g, [[-1300, 262, 250, 640, .1, 1.3, 1.7], [-960, 300, 230, 640, .4, 1.8, 1.2], [-640, 236, 240, 640, .1, 1.5, 1.5], [-300, 352, 170, 640, .5, 1.3, 1.6], [-120, 420, 120, 640, .2, 1.4, 1.4], [150, 410, 130, 640, .4, 1.3, 1.7], [330, 338, 180, 640, .1, 1.7, 1.2], [680, 232, 240, 640, .5, 1.4, 1.6], [1000, 292, 240, 640, .1, 1.3, 1.8], [1310, 256, 240, 640, .4]], {seed: 31, rows: 3, rib: .5, gold: .30, line: 1, far: .62, air, fog: .35, moss: 0});
    mist(g, 420, 190, 41, .7, '#90aeb8');
    range(g, [[-1180, 196, 190, 720, .1, 1.9, 1.3], [-800, 158, 200, 720, .8, 1.3, 1.9], [-1010, 330, 170, 720, .6, 1.5, 1.5], [-240, 372, 120, 700, .2, 2.1, 1.3], [-150, 452, 88, 690, .85, 1.5, 1.7], [208, 384, 128, 700, .8, 1.3, 2], [132, 470, 78, 690, .15, 1.6, 1.4], [820, 166, 200, 720, .15, 1.9, 1.3], [1030, 322, 170, 720, .8, 1.5, 1.6], [1200, 190, 190, 720, .3, 1.3, 1.9]], {seed: 38, rows: 5, rib: .9, gold: .62, line: 1.4, far: .24, air, fog: .5, moss: .8});
    kiosk(g, 128, 474, 0.62);
    mist(g, 560, 170, 43, .72, '#8fb0ba');
    /* 河 */
    g.fillStyle = linear(g, 0, 520, 0, 900, [[0, 'rgba(20,48,58,0)'], [0.25, 'rgba(18,46,56,.75)'], [1, 'rgba(6,20,30,.95)']]); g.fillRect(-X, 500, W, 500);
    const glow = layer(W / 4, H / 4, G => { G.scale(0.25, 0.25); G.translate(X, 0); G.filter = 'blur(9px)'; G.fillStyle = 'rgba(255,206,120,.9)'; water(G, -1.25, 1.25); G.fill(); });
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.72; g.drawImage(glow, -X, 0, W, H); g.restore();
    water(g, -1.07, 1.07); g.fillStyle = 'rgba(8,16,22,.85)'; g.fill();
    water(g, -1, 1); g.fillStyle = linear(g, 0, 480, 0, 900, [[0, '#fffbe6'], [0.10, '#ffeab4'], [0.3, '#f0cb80'], [0.62, '#cfa65e'], [1, '#a5834a']]); g.fill();
    for (const [a, b, q] of [[-1, -0.86, .5], [0.86, 1, .5], [-0.34, 0.30, .16]]) { water(g, a, b); g.fillStyle = linear(g, 0, 480, 0, 900, [[0, 'rgba(255,250,226,0)'], [0.2, `rgba(255,240,196,${q})`], [1, `rgba(255,226,150,${q})`]]); g.fill(); }
    g.save(); water(g, -1, 1); g.clip(); const rn = rng(5); for (let i = 0; i < 300; i++) { const z = 2.8 * Math.pow(34, Math.pow(rn(), 0.8)), o = rn() * 2 - 1, [x, y] = river(z, o * 0.96), l = (24 + 70 * rn()) / z * 3; g.fillStyle = `rgba(255,236,186,${(0.10 + 0.32 * rn()) * (1 - 0.6 * Math.abs(o))})`; g.beginPath(); g.ellipse(x, y, l, Math.max(0.5, 5.4 / z), 0, 0, TAU); g.fill(); } g.restore();
    /* 近处两边的石头和松 */
    range(g, [[-1340, 420, 230, 1000, .7, 1.4, 1.9], [-1000, 486, 220, 1000, .1, 1.9, 1.4], [-700, 470, 230, 1000, .8, 1.5, 1.5], [-420, 600, 210, 1000, .2, 1.6, 1.6], [-236, 640, 120, 990, .8, 1.5, 2.1], [700, 480, 230, 1000, .2, 1.5, 1.5], [430, 606, 210, 1000, .8, 1.6, 1.6], [262, 668, 124, 990, .15, 2.1, 1.5], [1000, 480, 220, 1000, .8, 1.4, 1.9], [1340, 424, 230, 1000, .1, 1.9, 1.4]], {seed: 53, rows: 5, rib: 1.3, gold: .9, line: 1.9, far: .03, air, fog: .72, moss: 1.2});
    range(g, [[96, 612, 22, 648, .7], [-34, 622, 26, 662, .2], [-6, 684, 30, 744, .8], [-46, 706, 26, 752, .1], [150, 690, 28, 748, .3], [188, 712, 24, 760, .8], [-70, 772, 42, 848, .3, 1.8, 1.4], [-112, 800, 34, 862, .8], [142, 784, 36, 856, .75, 1.4, 1.8], [176, 806, 30, 866, .2]], {seed: 71, rows: 2, rib: 1.2, gold: 1, line: 1.5, far: 0, air, fog: .82, moss: 1.6});
    mist(g, 730, 170, 47, .42, '#7f9dab', 6);
    range(g, [[-330, 800, 190, 1010, .2, 1.8, 1.5], [-178, 834, 90, 1000, .75, 1.4, 1.6], [352, 806, 190, 1010, .7, 1.5, 1.8], [214, 846, 84, 1000, .1, 1.6, 1.4], [-820, 800, 230, 1010, .6], [830, 796, 230, 1010, .3], [-1230, 790, 230, 1010, .2], [1230, 800, 230, 1010, .7]], {seed: 61, rows: 4, rib: 1.5, gold: 1, line: 2.1, far: 0, air, fog: .9, moss: 1.4});
    pine(g, -214, 800, 1.0, 1, 3); pine(g, 246, 812, 0.94, -1, 9); pine(g, -884, 822, 1.25, -1, 15); pine(g, 906, 818, 1.2, 1, 21);
    golden(g, CLOUD.long, -985, 602, 0.8, 1, 0.9); golden(g, CLOUD.long, 1000, 590, 0.8, -1, 0.9);
    for (const x of [-GX, GX]) { g.fillStyle = radial(g, x, GY + 14, 250, 345, [[0, 'rgba(3,9,18,.86)'], [0.35, 'rgba(3,9,18,.62)'], [1, 'rgba(3,9,18,0)']]); disc(g, x, GY + 14, 345); }
    border(g, true); border(g, false);
  }, 0.74);

  /* ---- 会动的东西 ---- */

  /** 指针：转轴在 (30, 240)，骑在里圈上的一个云头，伸出一根细金刃 */
  piece('jade-needle', 60, 146, g => {
    const gold = MAT.metal(GOLD, {gain: 1.55}), tip = 5, base = 116;
    g.save(); g.shadowColor = 'rgba(0,16,8,.95)'; g.shadowBlur = 6; g.shadowOffsetX = 3; g.shadowOffsetY = 3; poly(g, [[27.4, tip - 1], [32.6, tip - 1], [41.5, 86], [34, base], [26, base], [18.5, 86]]); g.fillStyle = '#1d0d02'; g.fill(); g.restore();
    poly(g, [[29, tip + 1.5], [30, tip + 1.5], [30, base], [28, base], [21, 86]]); g.fillStyle = linear(g, 0, tip, 0, base, [[0, '#ffffff'], [0.5, '#fffbe6'], [1, '#ffe9a8']]); g.fill();
    poly(g, [[30, tip + 1.5], [31, tip + 1.5], [39, 86], [32, base], [30, base]]); g.fillStyle = linear(g, 0, tip, 0, base, [[0, '#ffe7a0'], [0.5, '#f2bb4c'], [1, '#b87722']]); g.fill();
    g.save(); g.shadowColor = 'rgba(0,10,20,.9)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
    g.drawImage(relief(60, 146, G => { G.translate(30, 117); G.scale(0.72, 0.72); body(G, {body: [[0, 1, 17], [-19, 7, 12], [19, 7, 12]], flow: []}); }, MAT.metal(GOLD, {gain: 1.0}), {bevel: 5}), 0, 0); g.restore();
    g.drawImage(relief(60, 146, G => { G.translate(30, 117); G.scale(0.72, 0.72); scroll(G, {curl: [[-19, 7, 11, 3, -70, -1.1, 5, 4], [19, 7, 11, 3, 250, 1.1, 5, 4]], flow: [[[0, -17, 2], [0, -5, 9], [0, 14, 3]]]}); }, gold, {bevel: 2.5, k: 1.3}), 0, 0);
  }, 0.84);

  /** 河灯：一朵莲花，花心点着灯。贴水的地方在 (65, 78) */
  piece('jade-boat', 130, 100, g => {
    const petal = (a, l, w, hot) => { g.save(); g.translate(65, 76); g.rotate(a * RAD); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, -l * 0.25, -w * 0.9, -l * 0.7, 0, -l); g.bezierCurveTo(w * 0.9, -l * 0.7, w, -l * 0.25, 0, 0); g.closePath(); g.fillStyle = linear(g, 0, 0, 0, -l, hot ? [[0, '#fff2b8'], [0.4, '#ffc977'], [0.75, '#f08a78'], [1, '#d85f78']] : [[0, '#ffd98a'], [0.45, '#e98a5e'], [0.8, '#c65a70'], [1, '#a4405e']]); g.fill(); g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,226,170,.85)'; g.stroke(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(150,40,50,.35)'; for (const k of [-0.35, 0, 0.35]) { g.beginPath(); g.moveTo(0, -l * 0.12); g.quadraticCurveTo(w * k * 1.3, -l * 0.5, w * k * 0.35, -l * 0.86); g.stroke(); } g.restore(); };
    g.fillStyle = 'rgba(8,34,30,.85)'; g.beginPath(); g.ellipse(65, 80, 50, 9, 0, 0, TAU); g.fill();
    for (const a of [-62, 62, -40, 40, -18, 18]) petal(a, 50, 13, 0);
    g.fillStyle = radial(g, 65, 50, 0, 40, [[0, 'rgba(255,250,220,1)'], [0.3, 'rgba(255,220,130,.85)'], [1, 'rgba(255,180,80,0)']]); disc(g, 65, 50, 40);
    for (const a of [-86, 86, -56, 56, -28, 28, 0]) petal(a, 40, 12, 1);
  }, 0.84);

  /** 宫灯：从 (85, 0) 吊下来，红绸，金箍，流苏 */
  piece('jade-lamp', 170, 420, g => {
    const gold = MAT.metal(GOLD, {gain: 1.35}), cx = 85, cy = 172, rx = 70, ry = 60;
    g.fillStyle = '#caa052'; g.fillRect(cx - 1.5, 0, 3, 90);
    g.fillStyle = '#b3271c'; for (let i = 0; i < 34; i++) { const u = (i / 33 - 0.5) * 2; g.strokeStyle = i % 3 ? `rgb(${150 + 60 * Math.cos(u * 1.4) | 0},${30 + 14 * (i % 4)},28)` : '#e8643e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + u * 9, 262); g.bezierCurveTo(cx + u * 13, 300, cx + u * 14, 350, cx + u * (13 + 2 * Math.sin(i * 7)), 404 + 8 * Math.cos(i * 5)); g.stroke(); }
    g.drawImage(px(170, 250, (x, y, o) => {
      const u = (x - cx) / rx, v = (y - cy) / ry, d = u * u + v * v; if (d > 1) { o[3] = 0; return; }
      const w = Math.sqrt(Math.max(0, 1 - v * v)), f = Math.asin(clamp(u / Math.max(0.02, w), -1, 1)), rib = Math.pow(Math.abs(Math.cos(f * 5)), 22), l = Math.exp(-(u * u * 1.5 + (v - 0.12) * (v - 0.12) * 2.4) * 1.9), z = Math.sqrt(1 - d);
      const q = [[96, 12, 12], [204, 38, 22], [255, 150, 56], [255, 236, 168]], t = clamp(0.25 + 0.95 * l - 0.35 * (1 - z)) * 3, i = Math.min(2, t | 0), k = t - i;
      for (let j = 0; j < 3; j++) o[j] = mix(mix(q[i][j], q[i + 1][j], k), [236, 186, 92][j], rib * 0.75); o[3] = 255 * clamp((1 - d) * 26);
    }), 0, 0);
    const cap = (y, w1, w2, h) => { g.drawImage(relief(170, 420, G => { poly(G, [[cx - w1, y], [cx + w1, y], [cx + w2, y + h], [cx - w2, y + h]]); G.fill(); }, gold, {bevel: 5, k: 1.2}), 0, 0); };
    cap(98, 12, 30, 16); cap(112, 34, 34, 8); cap(224, 34, 34, 8); cap(232, 28, 10, 14); cap(252, 11, 11, 12);
    g.drawImage(relief(170, 120, G => { disc(G, cx, 66, 11); disc(G, cx, 88, 7); }, gold, {bevel: 7}), 0, 0);
    g.drawImage(relief(170, 420, G => disc(G, cx, 250, 9), jade(marble(8, GREEN, 0.5), () => 0.2), {bevel: 9, kind: 'dome'}), 0, 0);
  }, 0.82);

  /** 飘着的雾：小图，放大三倍用 */
  piece('jade-mist', 360, 90, g => {
    const n = noise(61); g.drawImage(px(360, 90, (x, y, o) => { const u = x / 180 - 1, v = y / 45 - 1, e = clamp(1 - Math.pow(Math.abs(u), 2.4)) * Math.exp(-v * v * 4.2) * clamp((1 - Math.abs(v)) * 5); o[0] = 176; o[1] = 204; o[2] = 212; o[3] = 5 * Math.round(38 * e * ease(-0.4, 0.55, n(x / 64, y / 13, 3))); }), 0, 0);
  }, 0.5);
})();
