/* 越野拉力：夜里的林间砂石路，两块钢圈大表装在仪表台上，溅着泥 */
(() => {
  const X = 1400, W = 2800, H = 1000, HOR = 445, F = 700, EYE = 2;      // 地平线高度、视角、眼睛离地几米，和 rally.js 里画路用的一样
  const GX = 474, GY = 498;                                              // 大表的圆心
  const both = (g, fn) => [-1, 1].forEach(s => { g.save(); g.translate(X, 0); g.scale(s, 1); fn(g, s); g.restore(); });
  const line = (g, a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  const shade = (a, b, t, k = 1) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.min(255, mix(v, q[i], t) * k) | 0)})`; };

  /** 立体的一块，画在大图的 (x0, y0) 起 w×h 里。影子只落在已经画好的东西上，不落到窗外：窗外是会动的，也省地方 */
  function block(g, x0, y0, w, h, draw, mat, o = {}) {
    const m = (n, x, y, out) => mat(n, x + x0, y + y0, out), b = o.bump, c = relief(w, h, G => { G.translate(-x0, -y0); draw(G); }, m, {...o, shadow: 0, bump: b && ((x, y) => b(x + x0, y + y0))}), d = o.drop;
    if (d) { g.save(); g.globalCompositeOperation = 'source-atop'; g.shadowColor = d.color || 'rgba(0,0,0,.85)'; g.shadowBlur = d.blur; g.shadowOffsetX = 5000 + (d.x || 0); g.shadowOffsetY = d.y; g.drawImage(c, x0 - 5000, y0); g.restore(); }
    g.drawImage(c, x0, y0);
  }

  /* ---- 树 ---- */

  /** 远处的云杉：一个锯齿边的尖 */
  function spruce(g, r, x, y, h) {
    const w = h * (0.15 + 0.07 * r()), n = Math.max(4, h / 7 | 0), L = [], R = [];
    for (let i = 1; i <= n; i++) { const t = i / n, yy = y - h * (1 - t * 0.94); L.push([x - w * t * (0.75 + 0.5 * r()), yy + h * 0.03], [x - w * t * 0.42, yy]); R.push([x + w * t * (0.75 + 0.5 * r()), yy + h * 0.03], [x + w * t * 0.42, yy]); }
    poly(g, [[x, y - h], ...L, [x - h * 0.012, y], [x + h * 0.012, y], ...R.reverse()]); g.fill();
  }
  /** 近一点的松树：一根根枝往下垂，枝上挂针叶。lit = 车灯照到的有多亮 */
  function pine(g, r, x, y, h, dark, lit) {
    const wide = h * (0.16 + 0.07 * r()), n = Math.max(14, h / 9 | 0), lean = (r() - 0.5) * h * 0.03, u = h / 420;
    g.save(); g.lineCap = 'round'; g.strokeStyle = dark; g.lineWidth = Math.max(1.2, h * 0.017); line(g, x, y, x + lean, y - h * 0.98);
    for (let i = 0; i < n; i++) {
      const t = i / n, yy = y - h * (0.17 + 0.83 * t), L = wide * Math.pow(1 - t, 0.72) * (0.5 + 0.62 * r()), X0 = x + lean * (0.17 + 0.83 * t);
      for (const s of [-1, 1]) {
        const l = L * (0.65 + 0.5 * r()), d = l * (0.2 + 0.3 * r()), q = [];
        for (let k = 0, m = Math.max(4, l / (4.4 * u) | 0); k <= m; k++) { const v = k / m; q.push([X0 + s * l * v, yy + d * v * v]); }
        g.strokeStyle = dark; g.lineWidth = 1.5 * u; g.beginPath(); q.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
        g.lineWidth = 1.7 * u; g.beginPath(); q.forEach(p => { g.moveTo(p[0], p[1]); g.lineTo(p[0] + s * (1 + 5 * r()) * u, p[1] + (5 + 12 * r()) * u); }); g.stroke();
        const a = lit * Math.exp(-Math.pow((yy + 30 - HOR) / 190, 2));
        if (a > 0.03) { g.strokeStyle = `rgba(150,146,92,${a})`; g.lineWidth = 1.1 * u; g.beginPath(); q.forEach(p => { if (r() < 0.5) { g.moveTo(p[0], p[1]); g.lineTo(p[0] + s * 4 * r() * u, p[1] + (3 + 8 * r()) * u); } }); g.stroke(); }
      }
    }
    g.restore();
  }

  /** 车灯照到地上某一点有多亮：a 偏多少（横比纵），z 多远 */
  const beam = (a, z) => (0.95 * Math.exp(-Math.pow(a / 0.40, 2)) + 0.3 * Math.exp(-Math.pow(a / 0.95, 2))) * ease(2.6, 7, z) / (1 + Math.pow(z / 27, 2));

  piece('rally-bg', W, H, g => {
    const r = rng(41), na = noise(3), nb = noise(8), nc = noise(15);
    /* 天刚黑，地平线上还剩一点光 */
    const SK = ramp([[0, '#05090f'], [0.3, '#0a141d'], [0.6, '#142730'], [0.83, '#2c4043'], [1, '#5b5c4b']]);
    g.imageSmoothingQuality = 'high';
    g.drawImage(px(W / 2, 250, (x, y, o) => {
      x *= 2; y *= 2;
      const t = y / 470, glow = Math.exp(-Math.pow((x - X) / 560, 2)) * ease(0.42, 1, t), c = ease(0.02, 0.55, na(x / 540 + 3, y / 62, 5)), k = 1 - 0.42 * c * ease(1.1, 0.4, t);
      SK(t, o);
      o[0] = o[0] * k + 86 * glow * (1 - 0.4 * c); o[1] = o[1] * k + 46 * glow * (1 - 0.5 * c); o[2] = o[2] * k + 12 * glow;
    }), 0, 0, W, 500);
    for (let i = 0; i < 260; i++) { const x = r() * W, y = 330 * Math.pow(r(), 1.5), a = (0.15 + 0.85 * r() * r()) * (1 - y / 350); g.fillStyle = `rgba(214,228,240,${a})`; disc(g, x, y, 0.6 + 0.8 * r()); }
    /* 雾：隔在一层层树中间 */
    const fog = (y0, y1, a, seed) => {
      const n = noise(seed);
      g.drawImage(px(W / 4, (y1 - y0) / 4, (x, y, o) => { const t = y * 4 / (y1 - y0); o[0] = 118; o[1] = 132; o[2] = 122; o[3] = 255 * a * Math.sin(t * Math.PI) * clamp(0.55 + 0.75 * n(x / 60, y / 9, 3)); }), 0, y0, W, y1 - y0);
    };
    /* 远山和一排排树尖 */
    const row = (step, base, lo, hi, gap, col, hill, big) => {
      g.fillStyle = col;
      if (hill) { g.beginPath(); g.moveTo(0, HOR + 60); for (let x = 0; x <= W; x += 8) g.lineTo(x, base - hill * (0.5 + na(x / 420 + base, 7, 3)) * ease(40, 700, Math.abs(x - X))); g.lineTo(W, HOR + 60); g.fill(); }
      for (let x = -40; x < W + 40; x += step * (0.6 + 0.8 * r())) {
        const d = Math.abs(x - X); if (d < gap * (0.8 + 0.5 * r())) continue;
        const y = base - (hill ? hill * (0.5 + na(x / 420 + base, 7, 3)) * ease(40, 700, d) - 4 : 0) + 6 * r(), h = mix(lo, hi, r()) * mix(0.75, 1.12, ease(gap, gap + 900, d));
        if (big) pine(g, r, x, y, h, col, big * Math.exp(-Math.pow((d - gap) / 330, 2))); else spruce(g, r, x, y, h);
      }
    };
    row(7, 442, 20, 40, 0, '#33413f', 70); fog(360, 480, 0.42, 31);
    row(11, 454, 44, 82, 26, '#1f2d2c', 46); fog(380, 500, 0.36, 32);
    row(19, 468, 90, 170, 96, '#131e1d', 14, 0.35); fog(410, 520, 0.30, 33);
    /* 地：按透视铺的苔藓和落叶，车灯照着中间 */
    g.drawImage(px(W, 440, (x, y, o) => {
      const dy = y + 0.6, z = EYE * F / dy, wx = (x - X) * z / F, L = beam((x - X) / F, z) * 1.25, near = ease(46, 9, z);
      const t = clamp(0.5 + 0.62 * nb(wx * 0.8, z * 0.8, 4) + 0.5 * near * nc(wx * 5, z * 5, 3)), q = z > 60 ? ease(140, 60, z) : 1;
      o[0] = 6 + mix(38, 118, t) * L; o[1] = 9 + mix(38, 104, t) * L; o[2] = 9 + mix(24, 60, t) * L; o[3] = 255 * q;
    }), 0, HOR);
    /* 草：从远到近一根根画 */
    g.lineCap = 'round';
    for (let i = 0, N = 15000; i < N; i++) {
      const z = 74 * Math.pow(4.6 / 74, i / N), s = r() < 0.5 ? -1 : 1, wx = s * (2 + 11 * Math.pow(r(), 1.4)), k = F / z, x = X + wx * k, y = HOR + EYE * k, L = beam((x - X) / F, z) * 1.5;
      if (L < 0.05 || x < 0 || x > W || y > 880) continue;
      const h = (0.08 + 0.42 * r() * r()) * k, c = r();
      g.strokeStyle = `rgba(${mix(70, 196, c) * L + 6 | 0},${mix(70, 176, c) * L + 9 | 0},${mix(34, 104, c) * L + 7 | 0},.9)`; g.lineWidth = Math.max(0.7, 0.014 * k);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * h * 0.4, y - h * 0.6, x + (r() - 0.5) * h * 1.1, y - h); g.stroke();
    }
    row(46, 492, 240, 420, 250, '#0c1514', 0, 0.42);
    row(84, 530, 470, 720, 520, '#070d0d', 0, 0.16);
    /* 台子底下看不见，涂平省地方 */
    g.fillStyle = '#0a0c0c'; g.fillRect(0, 880, W, 120);
    vignette(g, W, H, 0.42, 0.85); grain(g, W, 880, 0.035);
  }, 0.7);

  /* ---- 路边的树：车灯正面照着，越往上越暗。40 点 = 1 米 ---- */

  function trunk(w, h, seed, r0, r1, birch) {
    const a = noise(seed), b = noise(seed + 1), c = noise(seed + 2);
    return px(w, h, (x, y, o) => {
      const t = 1 - y / h, cx = w / 2 + w * 0.07 * a(t * 2.2, 3), hw = mix(r0, r1, t) + r0 * 0.7 * Math.exp(-t * 26), u = (x - cx) / hw;
      if (Math.abs(u) >= 1) { o[3] = 0; return; }
      const nz = Math.sqrt(1 - u * u), L = mix(1.08, 0.05, ease(0.10, 0.62, t)), lum = (0.10 + 1.0 * Math.pow(nz, 1.15)) * L * (1 - 0.20 * u);
      if (birch) {
        const mark = ease(0.34, 0.5, b(x / 10 + 40, y / 2.2, 2)), scar = ease(0.38, 0.52, c(x / 12, y / 15, 3)), k = (1 - 0.66 * mark) * (1 - 0.8 * scar) * (0.94 + 0.10 * a(x / 3, y / 24));
        o[0] = 238 * lum * k + 8; o[1] = 229 * lum * k + 11; o[2] = 206 * lum * k + 13;
      } else {
        const crack = Math.abs(b(x / 3.6 + a(x / 14, y / 16), y / 15, 2)), k = 0.62 + 0.62 * ease(0, 0.22, crack), red = clamp(0.4 + 0.7 * c(x / 26, y / 50, 2) + 0.5 * t);
        o[0] = mix(134, 160, red) * lum * k + 6; o[1] = mix(116, 112, red) * lum * k + 9; o[2] = mix(96, 74, red) * lum * k + 10;
      }
      o[3] = 255 * clamp((1 - Math.abs(u)) * hw);
    });
  }
  /** 树根下的草 */
  function grass(g, r, x, y, w, h, n, k = 1) {
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const u = (r() + r() - 1) * w, l = h * (0.25 + 0.75 * r()) * (1 - 0.6 * Math.pow(Math.abs(u) / w, 2)), c = r(); g.strokeStyle = shade('#2c2f1a', '#c3b878', c, k); const y0 = y - 9 * r(); g.lineWidth = 1 + 1.2 * r(); g.beginPath(); g.moveTo(x + u, y0); g.quadraticCurveTo(x + u + (r() - 0.5) * 8, y0 - l * 0.6, x + u + (r() - 0.5) * l * 0.8, y0 - l); g.stroke(); }
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = linear(g, 0, y - 12, 0, y, [[0, 'rgba(0,0,0,0)'], [1, '#000']]); g.fillRect(0, y - 12, x * 2, 12); g.restore();
  }
  piece('rally-pine', 180, 550, (g, w, h) => {
    const r = rng(77);
    /* 后面的枝叶 */
    for (let i = 0; i < 46; i++) {
      const t = 0.42 + 0.58 * i / 46, s = i % 2 ? 1 : -1, y = h * (1 - t), l = (20 + 62 * r()) * Math.pow(1.02 - t, 0.45) * 1.2, d = l * (0.15 + 0.3 * r()), k = mix(1, 0.32, ease(0.4, 0.7, t));
      for (let j = 0; j < 22; j++) { const v = j / 22, X0 = w / 2 + s * l * v, Y0 = y + d * v * v; g.strokeStyle = shade('#0c1512', '#5b6238', r() * 0.8, k); g.lineWidth = 2.6; line(g, X0, Y0, X0 + s * (2 + 5 * r()), Y0 + 4 + 9 * r()); }
    }
    /* 枯枝 */
    for (let i = 0; i < 9; i++) { const t = 0.14 + 0.32 * r(), s = r() < 0.5 ? -1 : 1, y = h * (1 - t), l = 12 + 28 * r(); g.strokeStyle = shade('#3a2c20', '#8f785e', r(), mix(1, 0.3, ease(0.2, 0.5, t))); g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * l * 0.6, y - 2, w / 2 + s * l, y + 8 * r()); g.stroke(); }
    g.drawImage(trunk(w, h, 5, 14, 6), 0, 0);
    grass(g, r, w / 2, h, 44, 32, 50);
  }, 0.62);
  piece('rally-birch', 140, 550, (g, w, h) => {
    const r = rng(19);
    g.drawImage(trunk(w, h, 23, 10, 5, true), 0, 0);
    g.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const t = 0.32 + 0.66 * i / 34, s = i % 2 ? 1 : -1, y = h * (1 - t), l = 18 + 42 * r(), k = mix(1, 0.3, ease(0.36, 0.66, t));
      g.strokeStyle = shade('#1a1712', '#6d6048', r(), k); g.lineWidth = 1.5; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * l * 0.6, y - l * 0.5, w / 2 + s * l, y - l * 0.1 + 12 * r()); g.stroke();
      for (let j = 0; j < 15; j++) { const v = 0.35 + 0.7 * r(); g.fillStyle = shade('#141c10', '#8a8a48', r(), k); g.beginPath(); g.ellipse(w / 2 + s * l * v + 5 * r(), y - l * 0.42 * v * (1.35 - v) + 18 * r(), 2 + 1.8 * r(), 1.5 + 1.1 * r(), r() * 3, 0, TAU); g.fill(); }
    }
    grass(g, r, w / 2, h, 34, 30, 40);
  }, 0.62);
  piece('rally-bush', 210, 96, (g, w, h) => {
    const r = rng(5);
    grass(g, r, w / 2, h, w * 0.46, h * 0.8, 130, 0.62); grass(g, r, w / 2, h, w * 0.44, h * 0.6, 120, 1);
    for (let i = 0; i < 90; i++) { const u = (r() + r() - 1) * w * 0.40, y = h - 16 - 50 * r() * (1 - Math.pow(Math.abs(u) / w * 2, 2)); g.fillStyle = shade('#3a4020', '#b9b070', r()); g.beginPath(); g.ellipse(w / 2 + u, y, 2 + 2.2 * r(), 1 + r(), (r() - 0.5) * 2.4, 0, TAU); g.fill(); }
  }, 0.62);
  /* 砂石：按透视画的一片颗粒，两张交替放大，看着就是路面往后走。上沿正中是路的尽头 */
  piece('rally-grit', 400, 200, (g, w, h) => {
    const n = noise(71), m = noise(72), f = noise(73);
    g.drawImage(px(w, h, (x, y, o) => {
      const dy = (y + 0.5) * 2, z = EYE * F / dy, wx = (x - w / 2) * 2 * z / F, a = Math.abs(x - w / 2) * 2 / dy;
      const v = 0.75 * n(wx * 9, z * 4.6, 2) + 0.7 * m(wx * 21, z * 11) + 0.35 * f(wx * 2.4, z * 1.5, 2), k = ease(1.10, 0.96, a) * ease(26, 74, dy) * ease(400, 372, dy);
      o[0] = 34; o[1] = 25; o[2] = 14; o[3] = Math.round(clamp((v - 0.02) * 1.25, 0, 0.72) * k * 9) / 9 * 255;
    }), 0, 0);
  }, 0.5);
  /* 灯光里的薄雾 */
  piece('rally-beam', 240, 100, (g, w, h) => {
    const n = noise(61);
    g.drawImage(px(w, h, (x, y, o) => { const a = (x - w / 2) / 64, b = (y - h * 0.5) / 17, v = Math.exp(-a * a - b * b) * (0.8 + 0.5 * n(x / 23, y / 8, 2)); o[0] = 255; o[1] = 240; o[2] = 208; o[3] = 235 * clamp(v) * ease(w / 2, w / 2 - 35, Math.abs(x - w / 2)) * ease(h / 2, h / 2 - 17, Math.abs(y - h / 2)); }), 0, 0);
  }, 0.7);

  /* ---- 仪表台 ---- */

  /** 等高线：把噪声当地形，每隔一样高画一条，五条里一条粗的 */
  function contour(w, h, seed, size, n) {
    const f = noise(seed), a = new Float32Array((w + 1) * (h + 1));
    for (let y = 0, i = 0; y <= h; y++) for (let x = 0; x <= w; x++, i++) a[i] = f(x / size, y / size, 2) * n;
    return px(w, h, (x, y, o) => { const i = y * (w + 1) + x, v = a[i], k = Math.round(v), g = Math.hypot(a[i + 1] - v, a[i + w + 1] - v); o[0] = o[1] = o[2] = 255; o[3] = 255 * clamp((k % 5 ? 0.62 : 1.05) + 0.5 - Math.abs(v - k) / Math.max(g, 0.004)) * (k % 5 ? 0.62 : 1); });
  }
  /**
   * 泥。list = [[x, y, 往哪个方向甩, 散开多少, 甩多远, 几滴, 中间那块多大]]：中间一块边缘破碎的，外面一圈大大小小的点子
   */
  function mud(w, h, seed, list) {
    const r = rng(seed), n = noise(seed + 5), m = noise(seed + 9), q = noise(seed + 13);
    const core = layer(w, h, g => { for (const [x, y, dir, , far, , big] of list) for (let i = 0; i < 9; i++) { const t = r(), a = dir * RAD + (r() - 0.5) * 0.9, d = far * 0.42 * t, s = big * (1.25 - 0.8 * t) * (0.6 + 0.7 * r()); g.fillStyle = radial(g, x + Math.cos(a) * d, y + Math.sin(a) * d, 0, s * 1.7, [[0, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]); disc(g, x + Math.cos(a) * d, y + Math.sin(a) * d, s * 1.7); } });
    const a = alphaOf(core), rough = (x, y) => 0.62 * n(x / 26, y / 26, 5) + 0.26 * m(x / 7, y / 7, 2);
    const mask = layer(w, h, g => {
      g.drawImage(px(w, h, (x, y, o) => { const v = a[y * w + x]; o[0] = o[1] = o[2] = 255; o[3] = v < 0.02 ? 0 : 255 * ease(0.42, 0.50, v + rough(x, y) * 0.9); }), 0, 0);
      g.fillStyle = '#fff';
      for (const [x, y, dir, wide, far, num, big] of list) for (let i = 0; i < num; i++) {
        const t = Math.pow(r(), 0.85), an = dir * RAD + (r() + r() + r() - 1.5) * wide * RAD, d = big * 0.6 + far * t, s = 0.7 + (big * 0.30) * Math.pow(r(), 5) * (1.15 - t) + 1.6 * r() * r(), X0 = x + Math.cos(an) * d, Y0 = y + Math.sin(an) * d;
        g.beginPath(); g.ellipse(X0, Y0, s * (1 + 0.9 * r() * t), s, an, 0, TAU); g.fill();
        if (s > 3) for (let j = 0; j < 4; j++) { const b = r() * TAU; disc(g, X0 + Math.cos(b) * s * 0.9, Y0 + Math.sin(b) * s * 0.9, s * (0.25 + 0.35 * r())); }
      }
    });
    const film = px(w, h, (x, y, o) => { const v = a[y * w + x]; o[0] = 132; o[1] = 110; o[2] = 80; o[3] = v < 0.02 ? 0 : 255 * 0.42 * ease(0.06, 0.55, v + rough(x, y) * 0.55); });
    const body = relief(w, h, mask, MAT.matte((x, y, o) => { const t = clamp(0.48 + 0.75 * q(x / 30, y / 30, 4)), d = 0.86 + 0.3 * m(x / 3, y / 3); o[0] = mix(70, 142, t) * d; o[1] = mix(55, 118, t) * d; o[2] = mix(40, 86, t) * d; }, {spec: 0.05, amb: 0.42, sharp: 5}), {bevel: 3.4, smooth: 0.8, k: 0.9, bump: (x, y) => 1.5 * m(x / 6, y / 6, 2) + 2.2 * q(x / 17, y / 17, 2), shadow: {blur: 4, x: 1, y: 2, color: 'rgba(0,0,0,.7)'}});
    return layer(w, h, g => { g.drawImage(film, 0, 0); g.globalAlpha = 0.94; g.drawImage(body, 0, 0); });
  }
  /** 浮灰：amount(x, y) 0~1 */
  function dust(w, h, seed, amount) { const n = noise(seed), m = noise(seed + 1); return px(w, h, (x, y, o) => { const a = amount(x, y); o[0] = 168; o[1] = 142; o[2] = 106; o[3] = a <= 0 ? 0 : 255 * clamp(a * (0.62 + 0.55 * n(x / 60, y / 30, 4) + 0.30 * m(x / 1.7, y / 1.7))); }); }

  /** 往里斜下去的一圈：左上暗，右下接着光 */
  function cone(w, r1, r2, tones, gain) { const c = w / 2, m = MAT.metal(tones, {gain}), n = [0, 0, 1]; return px(w, w, (x, y, o) => { const dx = x - c, dy = y - c, d = Math.hypot(dx, dy); if (d > r1 + 1 || d < r2 - 1) { o[3] = 0; return; } n[0] = -dx / d * 0.74; n[1] = -dy / d * 0.74; n[2] = 0.67; m(n, x, y, o); o[3] = 255 * clamp(r1 - d + 0.5) * clamp(d - r2 + 0.5); }); }
  /** 一块圆表的壳：胎纹一样的黑外圈、上一圈螺丝的厚钢圈、里面的黑盘。画在 (cx, cy)，R 是最外面 */
  function gauge(g, cx, cy, R, seed, nb, base) {
    const w = Math.ceil(R * 2 + 70), c = w / 2, k = R / 290, scr = noise(seed), spin = noise(seed + 1), teeth = Math.round(38 * Math.sqrt(k)), f = R - 66 * k;
    if (base) { g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = radial(g, cx, cy + 14 * k, R * 0.9, R * 1.2, [[0, 'rgba(0,0,0,.95)'], [0.45, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]); disc(g, cx, cy + 14 * k, R * 1.2); g.restore(); }
    g.drawImage(layer(w, w, G => {
      /* 外圈：一块块橡胶 */
      G.drawImage(relief(w, w, q => { q.beginPath(); for (let i = 0; i < teeth; i++) { const a = i * TAU / teeth, b = TAU / teeth; q.arc(c, c, R - (i % 2 ? 3 * k : 0), a, a + b * 0.66); q.arc(c, c, R - 11 * k, a + b * 0.72, a + b * 0.94); } q.closePath(); q.arc(c, c, R - 40 * k, 0, TAU, true); q.fill(); }, MAT.matte('#262a2a', {spec: 0.42, sharp: 14, amb: 0.25}), {bevel: 7 * k, smooth: 1, bump: (x, y) => 0.4 * scr(x / 3, y / 3)}), 0, 0);
      /* 钢圈：平面上车出来的细纹，加几道划痕 */
      const lathe = (x, y) => { const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return (1.32 + 0.16 * spin(d * 0.9, 3) + 0.62 * Math.pow(Math.abs(Math.cos(a - 2.25)), 9) + 0.34 * Math.pow(Math.abs(Math.cos(a - 0.75)), 16) - 0.22 * Math.pow(Math.abs(Math.sin(a - 2.25)), 4)) * (1 - 0.30 * ease(0.36, 0.58, scr(x / 110, y / 4.5, 2)) - 0.24 * ease(0.4, 0.6, scr(y / 80 + 50, x / 4, 2)) + 0.10 * scr(x / 40, y / 40, 3)); };
      G.drawImage(relief(w, w, q => ring(q, c, c, R - 15 * k, R - 58 * k), MAT.metal(STEEL, {gain: 1.08, tex: lathe}), {bevel: 8 * k, kind: 'flat', smooth: 1.2, shadow: {blur: 9 * k, y: 4 * k}}), 0, 0);
      G.lineWidth = 1.6 * k; [[R - 24.5 * k, 'rgba(0,0,0,.6)'], [R - 25.8 * k, 'rgba(255,255,255,.16)'], [R - 48.5 * k, 'rgba(0,0,0,.6)'], [R - 49.8 * k, 'rgba(255,255,255,.16)']].forEach(([q, col]) => { G.strokeStyle = col; G.beginPath(); G.arc(c, c, q, 0, TAU); G.stroke(); });
      for (let i = 0; i < nb; i++) { const a = (i + 0.5) * TAU / nb, x = c + Math.cos(a) * (R - 37 * k), y = c + Math.sin(a) * (R - 37 * k); G.fillStyle = linear(G, x, y - 13 * k, x, y + 13 * k, [[0, 'rgba(0,0,0,.85)'], [1, 'rgba(255,255,255,.22)']]); disc(G, x, y, 13 * k); bolt(G, x, y, 9.4 * k); }
      /* 里面的斜坡和黑盘 */
      G.drawImage(cone(w, R - 57 * k, f, DARK, 1.05), 0, 0);
      G.fillStyle = radial(G, c, c - 40 * k, 10, f * 1.1, [[0, '#222a2c'], [0.5, '#12181a'], [0.82, '#0a0e0f'], [1, '#040606']]); disc(G, c, c, f + 0.5);
      G.save(); G.beginPath(); G.arc(c, c, f, 0, TAU); G.clip(); G.globalAlpha = 0.13; G.drawImage(tint(contour(w, w, seed + 20, 150 * k, 9), '#9fc4ad'), 0, 0); G.restore();
      G.fillStyle = radial(G, c + 7 * k, c + 15 * k, f * 0.84, f * 1.07, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.9)']]); disc(G, c, c, f);
      glass(G, c, c, f, 0.075);
    }), cx - c, cy - c);
  }
  /** 切了角的框 */
  const cut = (g, x, y, w, h, c) => poly(g, [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]);
  /** 小牌子：钢框，里面凹下去 */
  function tag(g, x, y, w, h, seed) {
    const p = 14, c = relief(w + p * 2, h + p * 2, q => { cut(q, p, p, w, h, 13); q.fill(); q.globalCompositeOperation = 'destination-out'; cut(q, p + 8, p + 8, w - 16, h - 16, 9); q.fill(); }, MAT.metal(STEEL, {gain: 0.62, tex: brushed(seed, 0.2, 60)}), {bevel: 5, smooth: 0.8, shadow: {blur: 9, y: 4}});
    g.fillStyle = linear(g, 0, y, 0, y + h, [[0, '#050707'], [0.35, '#0c1111'], [1, '#161d1c']]); cut(g, x + 4, y + 4, w - 8, h - 8, 10); g.fill();
    g.drawImage(c, x - p, y - p);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x + 12, y + 8, w - 24, 5);
  }

  /** 台面和门板的外形（右半边） */
  const top = [[0, 808], [146, 808], [168, 798], [236, 652], [300, 400], [690, 352], [772, 352], [786, 360], [842, 436], [862, 446], [1400, 486]];
  const TAGS = [[-728, 178], [-526, 332], [-170, 340], [194, 332], [550, 178]];

  piece('rally-dash', W, H, g => {
    const HI = brushed(9, 0.12, 150), sand = noise(33), foam = noise(90), grit = (x, y) => 0.22 * sand(x / 2.6, y / 2.6);
    /* 车身立柱和防滚架的钢管 */
    const paint = MAT.matte('#5a6462', {spec: 0.5, sharp: 18, amb: 0.3}), P = t => [mix(838, 1118, t), mix(520, 8, t)];
    const tube = (pts, rad, mat, o = {}) => [-1, 1].forEach(s => block(g, s < 0 ? 0 : 2150, 0, 650, 560, q => { q.translate(X, 0); q.scale(s, 1); q.lineWidth = rad * 2; poly(q, pts, false); q.stroke(); }, mat, {bevel: rad, smooth: 1, drop: {blur: 16, y: 8}, ...o}));
    [-1, 1].forEach(s => block(g, s < 0 ? 0 : 2150, 0, 650, 560, q => { q.translate(X, 0); q.scale(s, 1); poly(q, [[884, 540], [986, 540], [1300, -30], [1166, -30]]); q.fill(); }, MAT.matte('#1a1f20', {spec: 0.22}), {bevel: 16}));
    tube([[1118, 8], [1420, 250]], 24, paint); block(g, 0, 0, W, 44, q => q.fillRect(-20, -16, W + 40, 48), paint, {bevel: 24, smooth: 1, drop: {blur: 16, y: 8}}); tube([[838, 520], [1118, 8]], 24, paint);
    /* 管子外面包的海绵，三道扎带 */
    tube([P(0.3), P(0.84)], 33, MAT.matte('#191c1d', {spec: 0.16, sharp: 5}), {bump: (x, y) => 0.7 * foam(x / 3, y / 3, 2)});
    [0.36, 0.57, 0.78].forEach(t => tube([P(t), P(t + 0.018)], 36, MAT.matte('#343a3a', {spec: 0.6}), {bevel: 5}));
    /* 焊接的节点板 */
    [-1, 1].forEach(s => block(g, X + s * 1105 - 105, 0, 210, 90, q => { q.translate(X, 0); q.scale(s, 1); poly(q, [[1010, 0], [1200, 0], [1180, 60], [1118, 78], [1066, 60]]); q.fill(); }, MAT.metal(DARK, {gain: 1.15, tex: brushed(4, 0.12, 60)}), {bevel: 6, drop: {blur: 10, y: 5}}));
    both(g, q => [[1060, 26], [1118, 50], [1170, 26]].forEach(p => bolt(q, p[0], p[1], 9)));

    /* 主板：喷了砂纹漆的钢板，刻着等高线 */
    const plate = relief(W, 700, G => { G.translate(0, -330); both(G, q => { poly(q, [...top, [1400, 1050], [0, 1050]]); q.fill(); }); }, MAT.matte('#2f3738', {spec: 0.34, sharp: 12, amb: 0.34}), {bevel: 13, smooth: 1.6, bump: grit}), lines = contour(W, 700, 51, 300, 17);
    g.drawImage(plate, 0, 330);
    g.globalAlpha = 0.6; g.drawImage(within(tint(lines, '#000'), plate), 0, 328.4); g.globalAlpha = 0.46; g.drawImage(within(tint(lines, '#9db8a4'), plate), 0, 330); g.globalAlpha = 1;
    /* 压暗下面和两头 */
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = linear(g, 0, 330, 0, 1000, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(0,0,0,.22)'], [1, 'rgba(0,0,0,.5)']]); g.fillRect(0, 330, W, 670); g.fillStyle = radial(g, X, 500, 700, 1500, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.45)']]); g.fillRect(0, 0, W, H); g.restore();
    /* 门板：压出来的筋、螺丝 */
    [-1, 1].forEach(s => block(g, s < 0 ? 0 : 2180, 480, 620, 380, q => { q.translate(X, 0); q.scale(s, 1); cut(q, 800, 498, 350, 340, 34); q.fill(); cut(q, 1178, 512, 260, 326, 34); q.fill(); }, MAT.matte('#293031', {spec: 0.3, sharp: 12, amb: 0.34}), {bevel: 9, smooth: 2, bump: grit, drop: {blur: 14, y: 6}}));
    both(g, q => [[826, 524], [1124, 524], [826, 812], [1124, 812], [1204, 538], [1204, 812], [1376, 538], [1376, 812]].forEach(p => bolt(q, p[0], p[1], 9)));
    /* 下面一条压条，小牌子嵌在里面 */
    block(g, 0, 800, W, 230, G => both(G, q => { poly(q, [[0, 820], [560, 820], [596, 842], [1420, 842], [1420, 1060], [0, 1060]]); q.fill(); }), MAT.metal(DARK, {gain: 0.92, tex: HI}), {bevel: 10, smooth: 1.4, drop: {blur: 18, y: -4}});
    TAGS.forEach(([x, w], i) => tag(g, X + x, 852, w, 104, 60 + i));
    both(g, q => { [[772, 872], [772, 960], [1130, 872], [1130, 960]].forEach(p => bolt(q, p[0], p[1], 9)); });

    /* 大表、翼上的小表 */
    gauge(g, X - GX, GY, 284, 7, 16, 1); gauge(g, X + GX, GY, 284, 107, 16, 1);
    gauge(g, X - 975, 668, 150, 207, 8, 1); gauge(g, X + 975, 668, 150, 307, 8, 1);

    /* 路书屏：两只夹子挂在横管上 */
    block(g, X - 220, 0, 440, 100, q => both(q, G => { poly(G, [[142, -8], [204, -8], [204, 58], [190, 86], [156, 86], [142, 58]]); G.fill(); }), MAT.metal(DARK, {gain: 1.2, tex: brushed(14, 0.14, 40)}), {bevel: 7, drop: {blur: 10, y: 5}});
    [-173, 173].forEach(x => bolt(g, X + x, 26, 10));
    const pw = 492, ph = 250;
    g.fillStyle = linear(g, 0, 66, 0, 316, [[0, '#060908'], [0.4, '#0d1412'], [1, '#121b18']]); cut(g, X - pw / 2 + 8, 70, pw - 16, ph - 16, 26); g.fill();
    g.save(); cut(g, X - pw / 2 + 10, 72, pw - 20, ph - 20, 26); g.clip(); g.globalAlpha = 0.24; g.drawImage(tint(contour(pw, ph, 71, 170, 11), '#7fd0a4'), X - pw / 2, 62); g.restore();
    block(g, X - pw / 2 - 4, 58, pw + 8, ph + 8, q => { cut(q, X - pw / 2, 62, pw, ph, 30); q.fill(); q.globalCompositeOperation = 'destination-out'; cut(q, X - pw / 2 + 17, 79, pw - 34, ph - 34, 22); q.fill(); }, MAT.metal(DARK, {gain: 1.35, tex: brushed(17, 0.12, 80)}), {bevel: 8, smooth: 1.2, drop: {blur: 16, y: 7}});
    [[-225, 83], [225, 83], [-225, 291], [225, 291]].forEach(p => bolt(g, X + p[0], p[1], 6.5));

    /* 灰：积在板子上沿和角落里 */
    const Y0 = 340, h = H - Y0, dirt = noise(140), body = layer(W, h, G => G.drawImage(g.canvas, 0, -Y0));
    const film = dust(W, h, 141, (x, y) => {
      y += Y0;
      const d = Math.abs(x - X), up = 0.30 * ease(60, 0, Math.abs(y - (d < 842 ? 372 : 470 + (d - 842) * 0.07))) * ease(640, 760, d), low = 0.26 * ease(620, 1000, y) * ease(160, 760, d), g1 = Math.hypot(d - GX, y - GY), rim = ease(220, 236, g1) * ease(304, 282, g1) * 0.26 * ease(330, 760, y), hole = g1 < 217 || y > 862 && y < 946 && d < 734 || Math.hypot(d - 975, y - 668) < 118;
      return hole ? 0 : Math.max(0, up + low + rim) * (0.7 + 0.6 * dirt(x / 200, y / 200, 2));
    });
    g.drawImage(within(film, body), 0, Y0);
    /* 泥：从下面两角甩上来，左右不一样 */
    const M = mud(W, h, 301, [
      [X - 722, 742, -58, 60, 330, 520, 30], [X - 640, 792, -14, 46, 330, 260, 17], [X - 262, 700, -110, 50, 200, 120, 9], [X - 742, 420, -40, 70, 170, 130, 10],
      [X + 732, 700, -132, 60, 300, 380, 23], [X + 610, 790, -168, 44, 360, 300, 17], [X + 752, 400, -170, 50, 170, 90, 9], [X + 250, 716, -70, 50, 150, 70, 7],
      [X - 1130, 900, -76, 60, 440, 420, 24], [X + 1090, 930, -104, 60, 460, 460, 26], [X - 850, 520, -60, 80, 170, 120, 9], [X + 1240, 600, -120, 70, 260, 160, 15], [X - 1320, 640, -40, 70, 260, 160, 15]].map(a => [a[0], a[1] - Y0, ...a.slice(2)]));
    /* 看读数的地方不要泥 */
    const keep = layer(W, h, q => {
      q.drawImage(M, 0, 0); q.translate(0, -Y0); q.globalCompositeOperation = 'destination-out';
      const hole = (x, y, a, b) => { q.fillStyle = radial(q, x, y, a, b, [[0, '#000'], [1, 'rgba(0,0,0,0)']]); disc(q, x, y, b); };
      [-1, 1].forEach(s => { hole(X + s * GX, GY, 207, 220); hole(X + s * 975, 668, 100, 116); }); q.fillStyle = '#000'; TAGS.forEach(([x, w]) => { cut(q, X + x + 14, 866, w - 28, 76, 6); q.fill(); });
    });
    g.drawImage(within(keep, body), 0, Y0);
  }, 0.77);

  /* 表中间的盘，压在指针上面 */
  piece('rally-hub', 270, 270, (g, w) => {
    const c = w / 2;
    g.fillStyle = radial(g, c, c + 6, 100, 134, [[0, 'rgba(0,0,0,.9)'], [1, 'rgba(0,0,0,0)']]); disc(g, c, c + 4, 131);
    g.drawImage(relief(w, w, q => ring(q, c, c, 119, 106), MAT.metal(STEEL, {gain: 0.6, tex: spun(c, c, 8, 0.06)}), {bevel: 6}), 0, 0);
    g.fillStyle = radial(g, c, c - 40, 6, 118, [[0, '#262e30'], [0.6, '#12181a'], [1, '#080b0c']]); disc(g, c, c, 107);
    g.save(); g.beginPath(); g.arc(c, c, 107, 0, TAU); g.clip(); g.globalAlpha = 0.10; g.drawImage(tint(contour(w, w, 88, 90, 7), '#9fc4ad'), 0, 0); g.restore();
    glass(g, c, c, 107, 0.07);
  }, 0.84);
  /* 指针：转轴在离下端 30 的地方，向上画 */
  piece('rally-needle', 50, 260, (g, w, h) => {
    const c = w / 2, body = relief(w, h, q => { poly(q, [[c - 2.2, 12], [c + 2.2, 12], [c + 9, 120], [c + 11, h - 14], [c - 11, h - 14], [c - 9, 120]]); q.fill(); }, MAT.matte((x, y, o) => { const t = ease(150, 100, y); o[0] = mix(60, 255, t); o[1] = mix(64, 238, t); o[2] = mix(62, 205, t); }, {spec: 0.6, amb: 0.72}), {bevel: 6});
    g.save(); g.filter = 'blur(6px)'; g.globalAlpha = 0.6; g.drawImage(tint(body, '#ffdf9c'), 0, 0); g.restore();
    g.save(); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8; g.shadowOffsetX = 4; g.shadowOffsetY = 5; g.drawImage(body, 0, 0); g.restore();
  }, 0.86);
})();
