/* 流光：黑缎子、香槟金、玻璃卡片、机刻花纹的挡位牌 */
(() => {
  const X = 1400, W = 2800, GEM = 548;                                                       // GEM 挡位牌的中心有多高，光都从这里出来
  const CHAMP = [[0, '#0b0805'], [0.18, '#2e2318'], [0.38, '#6f5537'], [0.56, '#b39064'], [0.74, '#e3ca9c'], [0.88, '#faeed2'], [1, '#fffdf6']];
  /** 横贯整个画面的大弧线：两边的刻度都在上面 */
  const arc = x => -2300 + Math.sqrt(3010 * 3010 - x * x), flow = x => arc(x) - 160;

  /** 黑缎子：先算高低，再当成一块被光线照着的布。w h 是半大的 */
  function satin(w, h) {
    const a = noise(3), b = noise(8), c = noise(21), A = new Float32Array((w + 2) * (h + 2));
    const f = (x, y) => { const v = y - flow(x), q = v * 0.86 + 95 * a(x / 640, y / 560, 2) + x * 0.10; return 46 * Math.sin(q / 92 + 1.8 * b(x / 760, y / 620)) + 20 * Math.sin(q / 43 + 2.6 * a(x / 520 + 9, y / 420)) + 5 * Math.sin(q / 17 + 3.2 * c(x / 420, y / 300)); };
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) A[y * (w + 2) + x] = f(x * 2 - X, y * 2);
    return px(w, h, (x, y, o) => {
      const i = y * (w + 2) + x, sx = x * 2 - X, sy = y * 2, n = norm(-(A[i + 1] - A[i]) * 0.55, -(A[i + w + 2] - A[i]) * 0.55, 1), d = sy - flow(sx);
      const l = norm(-sx * 0.0005, -d / 330, 0.62), hh = norm(l[0], l[1], l[2] + 1), s = Math.max(0, n[0] * hh[0] + n[1] * hh[1] + n[2] * hh[2]), dif = Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
      const near = Math.exp(-Math.pow(d / 300, 2)), wide = Math.exp(-Math.pow(sx / 1250, 2)), k = 0.16 + 0.84 * near * (0.45 + 0.55 * wide), sheen = Math.pow(s, 30) * 0.66 + Math.pow(s, 7) * 0.17;
      const top = Math.max(0, n[0] * -0.35 + n[1] * -0.8 + n[2] * 0.42), cool = Math.pow(top, 9) * 0.20;
      o[0] = 7 + 150 * sheen * k + 34 * cool + 7 * dif; o[1] = 7 + 118 * sheen * k + 37 * cool + 6.4 * dif; o[2] = 9.5 + 78 * sheen * k + 46 * cool + 6.6 * dif;
    });
  }

  piece('flow-bg', W, 1000, (g, w, h) => {
    g.imageSmoothingQuality = 'high'; g.drawImage(satin(w / 2, h / 2), 0, 0, w, h);
    for (const q of [-1, 1]) { g.save(); g.translate(X + q * 590, 214); g.scale(1, 0.62); g.fillStyle = radial(g, 0, 0, 40, 330, [[0, 'rgba(6,6,8,.62)'], [0.5, 'rgba(6,6,8,.4)'], [1, 'rgba(6,6,8,0)']]); g.fillRect(-340, -340, 680, 680); g.restore(); }
    /* 路的两旁和正下方压暗，路才干净 */
    g.save(); g.filter = 'blur(38px)'; poly(g, [[X - 70, GEM + 10], [X + 70, GEM + 10], [X + 520, 1120], [X - 520, 1120]]); g.fillStyle = 'rgba(5,5,7,.86)'; g.fill(); g.restore();
    /* 挡位牌后面的一团暖光，地平线上拉出去 */
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(X, GEM);
    g.save(); g.scale(1, 0.62); g.fillStyle = radial(g, 0, 0, 0, 520, [[0, 'rgba(214,176,118,.40)'], [0.3, 'rgba(150,112,66,.22)'], [1, 'rgba(60,42,22,0)']]); g.fillRect(-600, -600, 1200, 1200); g.restore();
    g.save(); g.scale(1, 0.05); g.fillStyle = radial(g, 0, 0, 0, 640, [[0, 'rgba(255,232,190,.42)'], [0.4, 'rgba(200,160,100,.16)'], [1, 'rgba(120,90,50,0)']]); g.fillRect(-700, -700, 1400, 1400); g.restore(); g.restore();
    /* 机刻花纹：绕着正中的细线玫瑰 */
    g.save(); g.translate(X, 300); g.lineWidth = 0.9;
    for (const [R, A, n, m, al] of [[262, 30, 20, 9, 0.17], [312, 26, 28, 9, 0.13], [360, 24, 36, 9, 0.09], [408, 24, 44, 9, 0.05]]) for (let k = 0; k < m; k++) { g.strokeStyle = `rgba(236,212,168,${al})`; g.beginPath(); for (let i = 0; i <= 1600; i++) { const t = i / 1600 * TAU, r = R + A * Math.cos(n * t + k / m * TAU), x = 1.12 * r * Math.cos(t), y = 0.92 * r * Math.sin(t); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    g.restore();
    /* 金粉：越靠近光越多 */
    const r = rng(17); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 900; i++) { const x = (r() + r() + r()) / 3 * 3000 - 1500, d = (r() + r() + r() - 1.5) * 330, y = flow(clamp(x, -1400, 1400)) + d, s = 0.5 + 1.5 * r() * r() * r(), a = (0.12 + 0.6 * r() * r()) * Math.exp(-Math.pow(d / 260, 2)); g.fillStyle = `rgba(255,${222 + r() * 26 | 0},${170 + r() * 50 | 0},${a.toFixed(3)})`; disc(g, X + x, y, s); }
    g.restore();
    /* 上下收黑 */
    g.fillStyle = linear(g, 0, 0, 0, h, [[0, '#060608'], [0.09, 'rgba(6,6,8,.45)'], [0.2, 'rgba(6,6,8,0)'], [0.8, 'rgba(6,6,8,0)'], [0.94, 'rgba(6,6,8,.6)'], [1, '#060608']]); g.fillRect(0, 0, w, h);
    g.fillStyle = linear(g, 0, 0, w, 0, [[0, 'rgba(6,6,8,.9)'], [0.14, 'rgba(6,6,8,.1)'], [0.86, 'rgba(6,6,8,.1)'], [1, 'rgba(6,6,8,.9)']]); g.fillRect(0, 0, w, h);
    grain(g, w, h, 0.035);
  }, 0.86);

  /** 一块玻璃：抛光的金边、有厚度的斜口、斜着一道反光、下面映上来的暖光 */
  function pane(g, w, h, x, y, a, b, r, wire) {
    const box = (q, d) => rr(q, x + d, y + d, a - 2 * d, b - 2 * d, r - d * 0.8);
    g.save(); box(g, 0); g.clip(); g.fillStyle = linear(g, 0, y, 0, y + b, [[0, 'rgba(38,34,31,.88)'], [0.45, 'rgba(17,16,17,.88)'], [1, 'rgba(12,11,12,.88)']]); g.fillRect(0, 0, w, h);
    g.fillStyle = radial(g, x + a * 0.18, y, 0, a * 0.8, [[0, 'rgba(255,240,214,.20)'], [1, 'rgba(255,240,214,0)']]); g.fillRect(0, 0, w, h);
    g.save(); g.translate(x + a / 2, y + b); g.scale(1, 0.42); g.fillStyle = radial(g, 0, 0, 0, a * 0.62, [[0, 'rgba(232,196,138,.34)'], [1, 'rgba(232,196,138,0)']]); g.fillRect(-a, -a, 2 * a, 2 * a); g.restore();
    poly(g, [[x + a * 0.50, y], [x + a * 0.80, y], [x + a * 0.80 - b * 0.55, y + b], [x + a * 0.50 - b * 0.55, y + b]]); g.fillStyle = linear(g, 0, y, 0, y + b, [[0, 'rgba(255,250,238,.085)'], [1, 'rgba(255,250,238,.012)']]); g.fill();
    poly(g, [[x + a * 0.84, y], [x + a * 0.88, y], [x + a * 0.88 - b * 0.55, y + b], [x + a * 0.84 - b * 0.55, y + b]]); g.fill();
    /* 斜口：上沿亮，下沿收暗又泛一点金 */
    box(g, wire + 4.5); g.lineWidth = 8; g.strokeStyle = linear(g, x, y, x + a * 0.5, y + b, [[0, 'rgba(255,244,222,.17)'], [0.4, 'rgba(255,244,222,.035)'], [1, 'rgba(228,190,130,.12)']]); g.stroke();
    box(g, wire + 9); g.lineWidth = 1; g.strokeStyle = linear(g, x, y, x + a, y + b, [[0, 'rgba(255,246,226,.34)'], [0.45, 'rgba(255,246,226,.05)'], [1, 'rgba(240,206,150,.26)']]); g.stroke(); g.restore();
    g.drawImage(relief(w, h, q => { box(q, 0); q.fill(); q.globalCompositeOperation = 'destination-out'; box(q, wire); q.fill(); }, MAT.metal(CHAMP, {gain: 1.08}), {bevel: wire * 0.6, smooth: 0.6}), 0, 0);
  }
  piece('flow-card', 432, 332, (g, w, h) => pane(g, w, h, 6, 6, 420, 320, 34, 4), 0.84);
  piece('flow-chip', 366, 176, (g, w, h) => pane(g, w, h, 5, 5, 356, 166, 26, 3), 0.84);

  /** 挡位牌：滚花的金圈、刻了放射波纹的黑底 */
  piece('flow-gem', 208, 208, (g, w, h) => {
    const c = w / 2, R = 100, at = (x, y) => [Math.hypot(x + 0.5 - c, y + 0.5 - c), Math.atan2(y + 0.5 - c, x + 0.5 - c)];
    g.drawImage(relief(w, h, q => ring(q, c, c, R, 82), MAT.metal(CHAMP, {gain: 1.02}), {bevel: 9, smooth: 0.7, bump: (x, y) => { const [r, a] = at(x, y); return r > 90 ? 1.5 * Math.cos(a * 100) * ease(90, 92, r) : 0; }}), 0, 0);
    g.fillStyle = '#050506'; disc(g, c, c, 82);
    const face = MAT.metal([[0, '#050404'], [0.25, '#14100c'], [0.5, '#35291c'], [0.75, '#7a6040'], [1, '#d9bd8c']], {gain: 0.92});
    g.drawImage(relief(w, h, q => disc(q, c, c, 80), (n, x, y, o) => { face(n, x, y, o); const [r, a] = at(x, y), k = (0.55 + 0.45 * Math.pow(Math.abs(Math.cos(a - 2.25)), 5) * 1.6) * (0.35 + 0.65 * ease(34, 80, r)); o[0] *= k; o[1] *= k; o[2] *= k; }, {bevel: 3, smooth: 0, bump: (x, y) => { const [r, a] = at(x, y); return 1.15 * Math.sin(r * 0.95 + 2.6 * Math.cos(a * 16)); }}), 0, 0);
    g.fillStyle = radial(g, c, c, 10, 60, [[0, 'rgba(6,5,5,.82)'], [0.7, 'rgba(6,5,5,.6)'], [1, 'rgba(6,5,5,0)']]); disc(g, c, c, 60);
    g.drawImage(relief(w, h, q => ring(q, c, c, 82, 78.5), MAT.metal(CHAMP, {gain: 1.15}), {bevel: 1.6, smooth: 0.4}), 0, 0);
    glass(g, c, c, 78, 0.13);
  }, 0.88);

  /** 踩下去才亮的光：沿着两边的光流，还有地上的倒影。八分之一大 */
  piece('flow-lit', 350, 125, (g, w, h) => {
    const c = layer(W / 2, 500, q => {
      q.scale(0.5, 0.5); q.lineCap = 'round'; const L = '#eec88c';
      q.globalAlpha = 0.34; q.strokeStyle = linear(q, 0, 0, W, 0, [[0, 'rgba(238,200,140,0)'], [0.16, 'rgba(238,200,140,.7)'], [0.3, L], [0.7, L], [0.84, 'rgba(238,200,140,.7)'], [1, 'rgba(238,200,140,0)']]);
      for (const [lw, a] of [[190, 0.22], [90, 0.34]]) { q.globalAlpha = a; q.lineWidth = lw; q.beginPath(); for (let x = -1400; x <= 1400; x += 20) q.lineTo(X + x, flow(x)); q.stroke(); }
      q.globalAlpha = 0.6; q.save(); q.translate(X, GEM); q.scale(1, 0.55); q.fillStyle = radial(q, 0, 0, 0, 420, [[0, '#ffe6bb'], [0.35, 'rgba(238,200,140,.5)'], [1, 'rgba(238,200,140,0)']]); q.fillRect(-500, -500, 1000, 1000); q.restore();
      q.globalAlpha = 0.34; q.fillStyle = linear(q, 0, 600, 0, 1000, [[0, 'rgba(238,200,140,.9)'], [1, 'rgba(238,200,140,.25)']]); poly(q, [[X - 26, 600], [X + 26, 600], [X + 250, 1010], [X - 250, 1010]]); q.fill();
    });
    g.imageSmoothingQuality = 'high'; g.drawImage(soft(c, 20), 0, 0, w, h);
  }, 0.72);

  /** 路边的柔光：四分之一大，跟着路斜过来斜过去。上沿对着地平线 */
  piece('flow-road', 410, 162, (g, w, h) => {
    const c = w / 2, at = (m, y) => c + m / 4.2 * y;                                          // 眼睛离地 4.2 米：偏 m 米的线
    const side = q => [-1, 1].forEach(s => { q.beginPath(); q.moveTo(c, 0); q.lineTo(at(s * 3.32, h), h); q.lineTo(at(s * 3.68, h), h); q.closePath(); q.fill(); });
    const a = soft(layer(w, h, q => { q.fillStyle = '#f0c98c'; side(q); }), 6), b = soft(layer(w, h, q => { q.fillStyle = '#ffe9c4'; side(q); }), 1.6);
    g.globalAlpha = 0.62; g.drawImage(a, 0, 0); g.globalAlpha = 0.34; g.drawImage(b, 0, 0); g.globalAlpha = 1;
    g.save(); poly(g, [[c, 0], [at(-3.3, h), h], [at(3.3, h), h]]); g.clip(); for (const s of [-1, 1]) { g.fillStyle = linear(g, at(s * 3.3, h * 0.6), 0, at(s * 1.2, h * 0.6), 0, [[0, 'rgba(226,184,120,.20)'], [1, 'rgba(226,184,120,0)']]); poly(g, [[c, 0], [at(s * 3.3, h), h], [at(s * 1.0, h), h]]); g.fill(); } g.restore();
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = linear(g, 0, 0, 0, h, [[0, 'rgba(0,0,0,0)'], [0.06, 'rgba(0,0,0,.9)'], [0.5, '#000'], [0.72, 'rgba(0,0,0,.75)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, w, h);
  }, 0.78);
})();
