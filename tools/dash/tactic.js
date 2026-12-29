/* 战术：装甲板框、六角大屏、看得见骨架的方盒子越野车、雷达 */
(() => {
  const X = 1400, W = 2800, T = Math.tan(30 * RAD), MID = 502, CY = '#57e6f5', AM = '#ffc23c', RE = '#ff4b3e';

  /* ---- 越野车：一堆三维的面（米，x 往右 y 往上 z 往前），逐点比远近，再把棱线描亮 ---- */
  const EYE = 3.2, HOR = 430, F = 900, BACK = 6.3, CX0 = -200, CY0 = 500, UP = 0.21;                        // 眼睛多高、地平线、视角、离车尾多远、图的左上角在舞台哪里、车身抬高多少
  /** faces: [{p 点, c 底色, a 透明度, e 棱线多亮}]，bars: [{p 两点或更多, e}] 只有线。S 画几倍大再缩小 */
  function render(w, h, faces, bars, top = CY0, S = 3) {
    const n = w * S, m = h * S, Z = new Float32Array(n * m), img = layer(n, m, () => { }), G = img.getContext('2d'), d = G.createImageData(n, m), q = d.data, edges = new Map();
    const at = p => { const k = F / (p[2] + BACK); return [(p[0] * k - CX0) * S, (HOR + (EYE - p[1]) * k - top) * S, 1 / (p[2] + BACK)]; };
    const Lx = norm(-0.5, 0.8, -0.55);
    for (const f of faces) {
      const P = f.p.map(at), a = f.p[0], b = f.p[1], c = f.p[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let N = norm(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      const eye = norm(-a[0], EYE - a[1], -BACK - a[2]); let see = N[0] * eye[0] + N[1] * eye[1] + N[2] * eye[2];
      if (see < 0) { N = N.map(t => -t); see = -see; }
      /* 远近：1/z 在屏幕上是平的，三点定一个面 */
      let best = null; for (let i = 1; i < P.length - 1; i++) { const D = (P[i][0] - P[0][0]) * (P[i + 1][1] - P[0][1]) - (P[i + 1][0] - P[0][0]) * (P[i][1] - P[0][1]); if (!best || Math.abs(D) > Math.abs(best[0])) best = [D, i]; }
      if (Math.abs(best[0]) < 1e-3) continue;
      const [D, i1] = best, A = P[0], B = P[i1], C = P[i1 + 1], gx = ((B[2] - A[2]) * (C[1] - A[1]) - (C[2] - A[2]) * (B[1] - A[1])) / D, gy = ((C[2] - A[2]) * (B[0] - A[0]) - (B[2] - A[2]) * (C[0] - A[0])) / D;
      const lit = 0.24 + 0.86 * Math.max(0, N[0] * Lx[0] + N[1] * Lx[1] + N[2] * Lx[2]), rim = Math.pow(1 - see, 2) * 0.55, base = hex(f.c || '#0f3a48'), glow = hex(CY), al = (f.a === undefined ? 0.94 : f.a) * 255, lift = f.lift || 0;
      const y0 = Math.max(0, Math.ceil(Math.min(...P.map(p => p[1])) - 0.5)), y1 = Math.min(m - 1, Math.floor(Math.max(...P.map(p => p[1])) - 0.5));
      for (let y = y0; y <= y1; y++) {
        const X1 = []; for (let i = 0; i < P.length; i++) { const s = P[i], t = P[(i + 1) % P.length], yy = y + 0.5; if ((s[1] <= yy) !== (t[1] <= yy)) X1.push(s[0] + (yy - s[1]) * (t[0] - s[0]) / (t[1] - s[1])); }
        X1.sort((s, t) => s - t);
        for (let j = 0; j + 1 < X1.length; j += 2) for (let x = Math.max(0, Math.ceil(X1[j] - 0.5)); x <= Math.min(n - 1, X1[j + 1] - 0.5); x++) {
          const z = A[2] + gx * (x + 0.5 - A[0]) + gy * (y + 0.5 - A[1]) + lift * 1e-4, k = y * n + x; if (z <= Z[k]) continue; Z[k] = z;
          const g = lit * (1.12 - 0.42 * y / m) * (y % (S * 3) < S ? 0.88 : 1.04), o = k * 4;
          for (let c = 0; c < 3; c++) q[o + c] = Math.min(255, base[c] * g + glow[c] * rim * 0.5); q[o + 3] = al;
        }
      }
      if (f.e !== 0) for (let i = 0; i < P.length; i++) { const s = f.p[i], t = f.p[(i + 1) % P.length], key = [s, t].map(p => p.map(v => Math.round(v * 500)).join()).sort().join('|'), e = f.e === undefined ? 0.8 : f.e; if (!edges.has(key) || edges.get(key).e < e) edges.set(key, {p: [s, t], e, c: f.l}); }
    }
    G.putImageData(d, 0, 0);
    /* 棱线：露出来的描亮，被挡住的留一点影子 */
    const L = cv(n, m), l = L.getContext('2d'); l.lineCap = 'round'; l.strokeStyle = '#9ff6ff';
    const all = [...edges.values()]; (bars || []).forEach(b => { for (let i = 0; i + 1 < b.p.length; i++) all.push({p: [b.p[i], b.p[i + 1]], e: b.e, w: b.w, c: b.c}); });
    for (const e of all) {
      const a = at(e.p[0]), b = at(e.p[1]), len = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])), k = Math.ceil(len / 1.5); let from = null, was = null; l.strokeStyle = e.c || '#9ff6ff';
      const end = (t, seen) => { l.globalAlpha = seen ? e.e : e.e * 0.05; l.lineWidth = S * (e.w || 0.55 + 0.75 * e.e); l.beginPath(); l.moveTo(mix(a[0], b[0], from), mix(a[1], b[1], from)); l.lineTo(mix(a[0], b[0], t), mix(a[1], b[1], t)); l.stroke(); };
      for (let i = 0; i <= k; i++) {
        const t = i / k, x = Math.round(mix(a[0], b[0], t) - 0.5), y = Math.round(mix(a[1], b[1], t) - 0.5), z = mix(a[2], b[2], t) + 0.0011; let seen = false;
        for (const [p, r] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const u = x + p, v = y + r; if (u < 0 || v < 0 || u >= n || v >= m || z >= Z[v * n + u]) { seen = true; break; } }
        if (was === null) { was = seen; from = t; } else if (seen !== was) { end(t, was); was = seen; from = t; }
      }
      if (was !== null) end(1, was);
    }
    return layer(w, h, g => { g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45; g.drawImage(soft(L, 2 * S), 0, 0, w, h); g.restore(); g.drawImage(L, 0, 0, w, h); });
  }
  const loft = (A, B, o) => A.map((p, i) => Object.assign({p: [p, A[(i + 1) % A.length], B[(i + 1) % B.length], B[i]]}, o));
  /** 俯视的一圈，四个角削掉 ch */
  const plan = (y, x0, x1, z0, z1, ch) => [[x0 + ch, y, z0], [x1 - ch, y, z0], [x1, y, z0 + ch], [x1, y, z1 - ch], [x1 - ch, y, z1], [x0 + ch, y, z1], [x0, y, z1 - ch], [x0, y, z0 + ch]];
  const block = (x0, x1, y0, y1, z0, z1, o, ch = 0.001) => { const a = plan(y0, x0, x1, z0, z1, ch), b = plan(y1, x0, x1, z0, z1, ch); return [...loft(a, b, o), Object.assign({p: b}, o), Object.assign({p: a}, o)]; };
  /** 贴在车尾那一面上的一块（pts 是 x y），z(y) 说那一面在哪 */
  const plate = (pts, z, o) => Object.assign({p: pts.map(p => [p[0], p[1], z(p[1])])}, o);
  const both = pts => [pts, pts.map(p => [-p[0], p[1]])];
  /** 横着的圆柱：轮胎。r 半径，h 半宽，lug 花纹几块 */
  function drum(x, y, z, r, h, n, o, lug) {
    const f = [], at = (i, s, R) => [x + s * h, y + R * Math.sin(i / n * TAU), z - R * Math.cos(i / n * TAU)];
    for (let i = 0; i < n; i++) { f.push(Object.assign({p: [at(i, -0.8, r), at(i, 0.8, r), at(i + 1, 0.8, r), at(i + 1, -0.8, r)]}, o)); for (const s of [-1, 1]) f.push(Object.assign({p: [at(i, s * 0.8, r), at(i, s, r * 0.93), at(i + 1, s, r * 0.93), at(i + 1, s * 0.8, r)]}, o, {e: 0.35})); }
    for (const s of [-1, 1]) f.push(Object.assign({p: Array.from({length: n}, (_, i) => at(i, s, r * 0.93))}, o, {e: 0.5}));
    return f;
  }
  const BODY = '#12485a', DEEP = '#0a2a36', GLASS = '#07202c', TYRE = '#0b2630';
  function body() {
    const f = [], bars = [], add = a => f.push(...a), rear = () => -0.004;
    /* 下半截车身、腰线 */
    const p1 = plan(0.60, -0.86, 0.86, 0.04, 4.4, 0.12), p2 = plan(0.70, -0.92, 0.92, 0, 4.5, 0.13), p3 = plan(1.14, -0.92, 0.92, 0, 4.5, 0.13), p4 = plan(1.23, -0.87, 0.87, 0.04, 4.4, 0.12);
    add(loft(p1, p2, {c: DEEP, e: 0.55})); add(loft(p2, p3, {c: BODY, e: 0.75})); add(loft(p3, p4, {c: BODY, e: 0.8})); f.push({p: p4, c: BODY, e: 0.6}, {p: p1, c: DEEP, e: 0.3});
    /* 座舱：往上收一点，车顶边削一刀 */
    const c1 = plan(1.23, -0.83, 0.83, 0.05, 3.1, 0.10), c2 = plan(1.82, -0.75, 0.75, 0.15, 2.72, 0.09), c3 = plan(1.92, -0.67, 0.67, 0.25, 2.6, 0.08), back = y => 0.05 + (y - 1.23) / 0.59 * 0.10 - 0.006;
    add(loft(c1, c2, {c: BODY, e: 0.8})); add(loft(c2, c3, {c: BODY, e: 0.9})); f.push({p: c3, c: '#175a6e', e: 0.9});
    for (let i = 0; i < 5; i++) { const x = -0.48 + i * 0.24; f.push({p: [[x - 0.05, 1.935, 0.36], [x + 0.05, 1.935, 0.36], [x + 0.05, 1.935, 2.45], [x - 0.05, 1.935, 2.45]], c: '#1d6b80', e: 0.35}); }     // 车顶的筋
    f.push(plate([[-0.60, 1.31], [0.60, 1.31], [0.62, 1.36], [0.56, 1.75], [0.52, 1.78], [-0.52, 1.78], [-0.56, 1.75], [-0.62, 1.36]], back, {c: GLASS, e: 0.75, lift: 1}));                              // 后窗
    f.push(plate([[-0.40, 1.42], [-0.10, 1.74], [-0.22, 1.74], [-0.50, 1.44]], y => back(y) - 0.002, {c: '#1b5a6c', e: 0, lift: 2}));
    /* 尾门、尾灯、把手 */
    f.push(plate([[-0.62, 0.74], [0.62, 0.74], [0.66, 0.78], [0.66, 1.10], [-0.66, 1.10], [-0.66, 0.78]], rear, {c: '#155064', e: 0.6, lift: 1}));
    both([[0.69, 0.76], [0.785, 0.76], [0.785, 1.12], [0.69, 1.12]]).forEach(p => { f.push(plate(p, rear, {c: '#7a2026', e: 0.8, l: '#ff9a8c', lift: 2})); });
    for (const s of [-1, 1]) for (const y of [0.88, 1.0]) bars.push({p: [[s * 0.69, y, -0.012], [s * 0.785, y, -0.012]], e: 0.6});
    f.push(plate([[0.46, 0.94], [0.60, 0.94], [0.60, 1.0], [0.46, 1.0]], y => -0.01, {c: DEEP, e: 0.6, lift: 2}));
    /* 备胎：外胎、轮圈、六角盖 */
    const wheel = (r, z, n, k = 0) => Array.from({length: n}, (_, i) => [r * Math.sin((i + k) / n * TAU), 1.02 + r * Math.cos((i + k) / n * TAU), z]);
    const w0 = wheel(0.37, -0.02, 32), w1 = wheel(0.40, -0.08, 32), w2 = wheel(0.40, -0.22, 32), w3 = wheel(0.35, -0.27, 32), w4 = wheel(0.255, -0.27, 32), w5 = wheel(0.235, -0.22, 32);
    add(loft(w0, w1, {c: TYRE, e: 0.3})); add(loft(w1, w2, {c: TYRE, e: 0.42})); add(loft(w2, w3, {c: '#0e303c', e: 0.42})); add(loft(w3, w4, {c: '#0c2c38', e: 0})); add(loft(w4, w5, {c: '#175567', e: 0.3})); f.push({p: w5, c: '#0f3c4b', e: 0.6});
    for (const [w, e] of [[w3, 0.8], [w4, 0.95], [w2, 0.7]]) bars.push({p: [...w, w[0]].map(p => [p[0], p[1], p[2] - 0.004]), e});
    const h1 = wheel(0.15, -0.225, 6, 0.5), h2 = wheel(0.115, -0.265, 6, 0.5); add(loft(h1, h2, {c: '#1f6a7e', e: 0.7})); f.push({p: h2, c: '#1a5f73', e: 0.95});
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = (r, z, t = 0) => [r * Math.sin(a + t), 1.02 + r * Math.cos(a + t), z]; f.push({p: [p(0.15, -0.224, -0.22), p(0.225, -0.224, -0.13), p(0.225, -0.224, 0.13), p(0.15, -0.224, 0.22)], c: '#1b5f72', e: 0.55, lift: 1}); }
    /* 后杠：中间低两头翘，好让轮胎露出来；一只方口、两只拖车钩 */
    const cut = (x, q) => q.map(p => [x, p[0], p[1]]), mid = [[0.49, -0.12], [0.55, -0.20], [0.68, -0.20], [0.73, -0.15], [0.73, 0.2], [0.49, 0.2]], tip = [[0.63, 0.02], [0.655, -0.05], [0.70, -0.05], [0.73, -0.01], [0.73, 0.2], [0.63, 0.2]];
    add(loft(cut(-0.60, mid), cut(0.60, mid), {c: '#0f3d4c', e: 0.85}));
    for (const s of [-1, 1]) { add(loft(cut(s * 0.60, mid), cut(s * 1.02, tip), {c: '#0d3542', e: 0.85})); f.push({p: cut(s * 1.02, tip), c: '#165468', e: 0.8}); }
    add(block(-0.09, 0.09, 0.52, 0.65, -0.28, -0.1, {c: '#0d3442', e: 0.8}, 0.01)); f.push({p: [[-0.05, 0.545, -0.285], [0.05, 0.545, -0.285], [0.05, 0.625, -0.285], [-0.05, 0.625, -0.285]], c: '#04141b', e: 0.7, lift: 2});
    for (const s of [-1, 1]) {
      add(block(s * 0.50 - 0.035, s * 0.50 + 0.035, 0.52, 0.67, -0.30, -0.1, {c: '#6b5215', e: 0.85, l: '#ffd77a'}, 0.01));
      f.push({p: [[s * 0.18, 0.575, -0.206], [s * 0.40, 0.575, -0.206], [s * 0.38, 0.65, -0.206], [s * 0.20, 0.65, -0.206]], c: DEEP, e: 0.45, lift: 2});
      /* 轮眉：折出来的方块 */
      const e1 = [[0.90, 0.76, 0.16], [1.10, 0.74, 0.20], [1.10, 0.94, 0.30], [0.90, 0.98, 0.26]], e2 = [[0.90, 0.76, 1.45], [1.10, 0.74, 1.40], [1.10, 0.94, 1.30], [0.90, 0.98, 1.33]], m = p => p.map(q => [q[0] * s, q[1], q[2]]);
      add(loft(m(e1), m(e2), {c: '#114455', e: 0.75})); f.push({p: m(e1), c: '#0f3f4f', e: 0.9});
      const r1 = [[0.90, 0.70, 3.0], [1.10, 0.70, 3.05], [1.10, 1.0, 3.2], [0.90, 1.03, 3.15]], r2 = r1.map(p => [p[0], p[1], p[2] + 1.0]); add(loft(m(r1), m(r2), {c: '#0f3c4b', e: 0.5})); f.push({p: m(r1), c: '#0d3644', e: 0.6});
      /* 后视镜 */
      add(block(Math.min(s * 0.94, s * 1.12), Math.max(s * 0.94, s * 1.12), 1.34, 1.54, 2.72, 2.80, {c: '#134a5b', e: 0.8}, 0.015)); bars.push({p: [[s * 0.84, 1.32, 2.76], [s * 0.96, 1.40, 2.76]], e: 0.6});
      bars.push({p: [[s * 0.30, 1.15, -0.004], [s * 0.88, 1.15, 0.03]], e: 0.3});
    }
    /* 涉水管 */
    add(block(0.87, 0.94, 1.18, 1.98, 2.78, 2.86, {c: '#114455', e: 0.7}, 0.01)); add(block(0.85, 0.97, 1.98, 2.10, 2.70, 2.90, {c: '#175567', e: 0.85}, 0.02));
    /* 行李架：一圈管子、横杠、箱子、灯 */
    const R = 2.03, tube = (a, b, t = 0.018) => { const c = [Math.min(a[0], b[0]) - t, Math.max(a[0], b[0]) + t, Math.min(a[1], b[1]) - t, Math.max(a[1], b[1]) + t, Math.min(a[2], b[2]) - t, Math.max(a[2], b[2]) + t]; add(block(...c, {c: '#1b6176', e: 0.62}, 0.004)); };
    tube([-0.66, R, 0.18], [0.66, R, 0.18]); tube([-0.66, R, 2.55], [0.66, R, 2.55]); tube([-0.66, R, 0.18], [-0.66, R, 2.55]); tube([0.66, R, 0.18], [0.66, R, 2.55]);
    for (let i = 1; i < 6; i++) tube([-0.66, R - 0.02, 0.18 + i * 0.395], [0.66, R - 0.02, 0.18 + i * 0.395], 0.011);
    for (const x of [-0.66, 0.66]) for (const z of [0.24, 1.3, 2.4]) tube([x, 1.9, z], [x, R, z], 0.014);
    add(block(-0.50, 0.06, 2.05, 2.23, 0.48, 1.45, {c: '#155064', e: 0.85}, 0.05)); for (const x of [-0.36, -0.08]) bars.push({p: [[x, 2.05, 0.474], [x, 2.235, 0.474], [x, 2.235, 1.45]], e: 0.6});
    add(block(0.16, 0.50, 2.05, 2.19, 0.55, 1.05, {c: '#114455', e: 0.8}, 0.03)); bars.push({p: [[0.33, 2.05, 0.544], [0.33, 2.195, 0.544], [0.33, 2.195, 1.05]], e: 0.5});
    add(block(-0.60, 0.60, 2.06, 2.15, 2.5, 2.6, {c: '#6b5215', e: 0.8, l: '#ffe0a0'}, 0.015));
    for (const x of [-0.56, 0.56]) { add(block(x - 0.05, x + 0.05, 1.97, 2.06, 0.10, 0.17, {c: '#1f6e84', e: 0.9}, 0.01)); }
    const pipe = r => Array.from({length: 12}, (_, i) => [0.70 + r * Math.cos(i / 12 * TAU), 0.42 + r * Math.sin(i / 12 * TAU)]), o1 = pipe(0.05); add(loft(o1.map(p => [p[0], p[1], -0.12]), o1.map(p => [p[0], p[1], 0.5]), {c: '#1b6176', e: 0.4})); f.push({p: pipe(0.036).map(p => [p[0], p[1], -0.121]), c: '#04141b', e: 0.9, lift: 2});   // 排气管
    f.concat(bars).forEach(a => { a.p = a.p.map(p => [p[0], p[1] + UP, p[2]]); });
    return [f, bars];
  }
  /** 轮胎和车桥，不跟着车身晃 */
  function tyres() {
    const f = [], bars = [];
    for (const [z, x] of [[3.7, 0.86], [0.80, 0.88]]) {
      for (const s of [-1, 1]) f.push(...drum(s * x, 0.50, z, 0.50, 0.17, 30, {c: TYRE, e: 0.30}));
      f.push(...block(-0.70, 0.70, 0.44, 0.55, z - 0.05, z + 0.05, {c: '#114455', e: 0.6}, 0.01));
      const d = Array.from({length: 10}, (_, i) => [0.10 + 0.15 * Math.cos(i / 10 * TAU), 0.50 + 0.15 * Math.sin(i / 10 * TAU)]);
      f.push(...loft(d.map(p => [p[0], p[1], z - 0.10]), d.map(p => [p[0], p[1], z + 0.1]), {c: '#144c5e', e: 0.5}), {p: d.map(p => [mix(0.1, p[0], 0.7), mix(0.50, p[1], 0.7), z - 0.17]), c: '#1a5d71', e: 0.8}, ...loft(d.map(p => [p[0], p[1], z - 0.10]), d.map(p => [mix(0.1, p[0], 0.7), mix(0.50, p[1], 0.7), z - 0.17]), {c: '#134a5b', e: 0.4}));
      for (const s of [-1, 1]) { bars.push({p: [[s * 0.50, 0.50, z - 0.12], [s * 0.44, 0.92, z - 0.10]], e: 0.9, w: 2.4}); for (let i = 0; i < 9; i++) bars.push({p: [[s * 0.50 - 0.05, 0.52 + i * 0.04, z - 0.13], [s * 0.50 + 0.04, 0.54 + i * 0.04, z - 0.13]], e: 0.6}); }
    }
    return [f, bars];
  }
  const LOW = 690;                                                                           // 轮胎那张图从舞台多高开始
  piece('tactic-car', 400, 350, (g, w, h) => { const [f, b] = body(); g.drawImage(render(w, h, f, b), 0, 0); }, 0.8);
  piece('tactic-tyres', 400, 180, (g, w, h) => { const [f, b] = tyres(); g.drawImage(render(w, h, f, b, LOW), 0, 0); }, 0.8);

  /* ---- 底板。坐标都是舞台的（x 正中为 0），画的时候往右挪 X ---- */
  const GUN = [[0, '#020405'], [0.2, '#0c1317'], [0.42, '#223038'], [0.62, '#4a5b65'], [0.82, '#93a6b1'], [1, '#eaf5f9']];
  const edge = (off, y) => 690 - off - Math.abs(y - MID) * T;                                 // 六角大屏的斜边：离转速条正中往里 off 处的 x
  const six = (off, a, b) => [[-edge(off, a), a], [edge(off, a), a], [edge(off, MID), MID], [edge(off, b), b], [-edge(off, b), b], [-edge(off, MID), MID]];
  const leg = (s, o1, o2, a, b) => { const y = a < MID && b > MID ? [a, MID, b] : [a, b]; return [...y.map(v => [s * edge(o1, v), v]), ...y.reverse().map(v => [s * edge(o2, v), v])]; };
  const path = (g, pts) => poly(g, pts.map(p => [p[0] + X, p[1]]));
  const flip = pts => pts.map(p => [-p[0], p[1]]);
  /** 削角的方块 */
  const chop = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
  /** 离最近的蜂窝格边有多远。s 格子边长 */
  function comb(x, y, s) {
    const w = 3 * s, h = s * Math.sqrt(3), f = (a, b) => { const u = Math.abs((((x - a) % w) + 1.5 * w) % w - w / 2), v = Math.abs((((y - b) % h) + 1.5 * h) % h - h / 2); return Math.max(v, u * 0.866 + v * 0.5); };
    return s * 0.866 - Math.min(f(0, 0), f(1.5 * s, h / 2));
  }
  /** 一块立体的件，只算它占的那一片 */
  function put(g, box, draw, mat, o = {}) {
    const [x, y, w, h] = box, c = relief(w, h, q => { q.translate(-x, -y); draw(q); }, (n, u, v, out) => mat(n, u + x, v + y, out), Object.assign({}, o, o.bump ? {bump: (u, v) => o.bump(u + x, v + y)} : {}));
    g.save(); g.shadowColor = `rgba(0,0,0,${o.dark || 0.8})`; g.shadowBlur = o.drop === undefined ? 20 : o.drop; g.shadowOffsetY = o.down === undefined ? 7 : o.down; g.drawImage(c, x, y); g.restore();
  }
  /** 往下凹的槽：里面填色，上左暗、下右亮 */
  function sink(g, pts, fill, o = {}) {
    g.save(); path(g, pts); g.fillStyle = fill; g.fill(); g.clip();
    path(g, pts); g.lineWidth = o.w || 14; g.strokeStyle = 'rgba(0,0,0,.55)'; g.filter = `blur(${o.b || 5}px)`; g.translate(2, 4); g.stroke(); g.restore();
    g.save(); path(g, pts); g.lineWidth = 1.5; g.strokeStyle = linear(g, 0, Math.min(...pts.map(p => p[1])), 0, Math.max(...pts.map(p => p[1])), [[0, 'rgba(0,0,0,.9)'], [0.5, 'rgba(120,150,165,.22)'], [1, 'rgba(190,220,235,.55)']]); g.stroke(); g.restore();
  }
  /** 警示条：旧漆 */
  const worn = noise(91);
  function hazard(g, pts, o = {}) {
    const xs = pts.map(p => p[0] + X), ys = pts.map(p => p[1]), x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), w = Math.ceil(Math.max(...xs)) - x0, h = Math.ceil(Math.max(...ys)) - y0, st = o.st || 26;
    const c = px(w, h, (x, y, q) => { const t = (((x + (o.back ? -1 : 1) * y) % st) + st) % st, on = clamp(Math.min(t, st / 2 - t) + 0.5), wear = ease(0.12, 0.42, worn((x + x0) / 26, (y + y0) / 9, 3)), k = 1 - 0.30 * y / h; q[0] = mix(17, 214, on) * k; q[1] = mix(20, 160, on) * k; q[2] = mix(22, 38, on) * k; for (let i = 0; i < 3; i++) q[i] = mix(q[i], [34, 42, 47][i], wear * 0.75); });
    g.save(); path(g, pts); g.clip(); g.globalAlpha = o.a || 0.9; g.drawImage(c, x0, y0); g.restore();
    g.save(); path(g, pts); g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.8)'; g.stroke(); g.translate(0, 1.5); path(g, pts); g.lineWidth = 1; g.strokeStyle = 'rgba(170,200,215,.25)'; g.stroke(); g.restore();
  }
  /** 等高线 */
  function hills(g, x, y, w, h, seed, cut) {
    const n = noise(seed), s = 5, f = (i, j) => n((x + i * s) / 150, (y + j * s) / 150, 4), a = Math.ceil(w / s), b = Math.ceil(h / s), V = Array.from({length: b + 1}, (_, j) => Array.from({length: a + 1}, (_, i) => f(i, j)));
    for (let k = -18; k <= 18; k++) {
      const L = k * cut; g.beginPath();
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
        const c = [V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]], p = [], at = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (let e = 0; e < 4; e++) { const u = c[e], v = c[(e + 1) % 4]; if ((u < L) !== (v < L)) { const t = (L - u) / (v - u), P = at[e], Q = at[(e + 1) % 4]; p.push([X + x + (i + mix(P[0], Q[0], t)) * s, y + (j + mix(P[1], Q[1], t)) * s]); } }
        for (let e = 0; e + 1 < p.length; e += 2) { g.moveTo(p[e][0], p[e][1]); g.lineTo(p[e + 1][0], p[e + 1][1]); }
      }
      g.lineWidth = k % 4 ? 1 : 1.9; g.strokeStyle = rgba(CY, k % 4 ? 0.22 : 0.42); g.stroke();
    }
  }
  /** 正六角形，左右尖 */
  const hexa = (x, y, r) => Array.from({length: 6}, (_, i) => [x + r * Math.cos(i * TAU / 6), y + r * Math.sin(i * TAU / 6)]);

  piece('tactic-bg', W, 1000, (g, w, h) => {
    const cast = noise(12), big = noise(5), paint = c => MAT.matte((() => { const b = hex(c); return (x, y, q) => { const k = 1 + 0.10 * big(x / 240, y / 240, 2) + 0.05 * cast(x / 3, y / 3); q[0] = b[0] * k; q[1] = b[1] * k; q[2] = b[2] * k; }; })(), {spec: 0.42, sharp: 16, amb: 0.36});
    const steel = MAT.metal(GUN, {gain: 0.86, tex: brushed(9, 0.10, 110)}), rough = (x, y) => 0.5 * cast(x / 2.6, y / 2.6);
    /* 底：刻了蜂窝的复合板 */
    const cell = paint('#1a252b');
    g.drawImage(relief(w, h, q => q.fillRect(0, 0, w, h), (n, x, y, o) => { cell(n, x, y, o); const k = 0.42 + 0.58 * ease(0.6, 3.4, comb(x, y, 21)); o[0] *= k; o[1] *= k; o[2] *= k; }, {bevel: 1, smooth: 0, bump: (x, y) => 2.4 * ease(0.8, 3.6, comb(x, y, 21)) + 0.25 * cast(x / 2, y / 2)}), 0, 0);
    const both = f => { f(1); f(-1); }, m = (s, pts) => s > 0 ? pts : flip(pts);

    /* 两翼：外框、蜂窝网、小屏、六角盖板 */
    both(s => {
      const bx = s > 0 ? X + 836 : X - 1164, fr = m(s, chop(846, 92, 1150, 908, 34));
      put(g, [bx, 80, 328, 840], q => { path(q, fr); q.fill(); }, paint('#1d292f'), {bevel: 9, kind: 'flat', smooth: 1.4, bump: rough});
      const mesh = m(s, chop(868, 114, 1128, 296, 20)); sink(g, mesh, '#070c0f');
      g.save(); path(g, mesh); g.clip(); for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) { const x = 872 + i * 24, y = 118 + j * 27.7 * 0.8 + (i % 2) * 11; path(g, hexa(s * x, y, 12.4)); g.fillStyle = linear(g, 0, y - 11, 0, y + 11, [[0, '#2b3a42'], [0.35, '#141c21'], [1, '#0a1013']]); g.fill(); path(g, hexa(s * x, y + 1, 8.6)); g.fillStyle = '#020405'; g.fill(); g.lineWidth = 1; g.strokeStyle = 'rgba(130,165,180,.28)'; g.beginPath(); g.moveTo(X + s * x - 4.3, y + 8.4); g.lineTo(X + s * x + 4.3, y + 8.4); g.stroke(); } g.restore();
      const scr = m(s, chop(868, 322, 1128, 694, 26)); sink(g, scr, '#06131a', {w: 26, b: 9});
      g.save(); path(g, scr); g.clip(); g.fillStyle = radial(g, X + s * 1000, 508, 20, 260, [[0, 'rgba(38,120,138,.34)'], [1, 'rgba(10,40,50,0)']]); g.fillRect(0, 300, w, 420); hills(g, s > 0 ? 868 : -1128, 322, 260, 372, 31 + s, 0.075); g.fillStyle = linear(g, 0, 322, 0, 694, [[0, 'rgba(255,255,255,.07)'], [0.3, 'rgba(255,255,255,0)']]); g.fillRect(0, 322, w, 372); g.restore();
      for (const [x, y] of [[935, 790], [1013, 745], [1013, 835], [1091, 790]]) put(g, [X + s * x - 60, y - 56, 120, 112], q => { path(q, hexa(s * x, y, 47)); q.fill(); }, paint('#25333a'), {bevel: 8, kind: 'flat', smooth: 1.2, bump: rough, drop: 9, down: 4});
      for (const [x, y] of [[935, 790], [1013, 745], [1013, 835], [1091, 790]]) bolt(g, X + s * x, y, 9, GUN);
      hazard(g, m(s, [[884, 728], [958, 728], [946, 744], [884, 744]]), {back: s < 0}); hazard(g, m(s, [[1080, 852], [1116, 852], [1116, 868], [1068, 868]]), {back: s < 0});
      for (const [x, y] of [[866, 308], [1130, 308], [866, 708], [1130, 708]]) bolt(g, X + s * x, y, 6, GUN);
      /* 再往外：竖筋、散热槽 */
      put(g, [s > 0 ? X + 1160 : 0, 60, 240, 880], q => { path(q, m(s, chop(1168, 74, 1212, 926, 12))); q.fill(); path(q, m(s, chop(1230, 120, 1420, 880, 40))); q.fill(); }, paint('#192329'), {bevel: 8, kind: 'flat', smooth: 1.3, bump: rough});
      for (let i = 0; i < 9; i++) sink(g, m(s, chop(1262, 190 + i * 70, 1390, 214 + i * 70, 10)), '#04080a', {w: 8, b: 3});
      hazard(g, m(s, chop(1178, 430, 1202, 574, 6)), {back: s < 0});
    });

    /* 两根立柱：普通屏幕只露出里面一条边 */
    both(s => {
      put(g, [s > 0 ? X + 746 : X - 850, 30, 104, 940], q => { path(q, m(s, [[757, 40], [838, 40], [838, 400], [826, 412], [826, 592], [838, 604], [838, 960], [757, 960]])); q.fill(); }, paint('#223037'), {bevel: 8, kind: 'flat', smooth: 1.3, bump: rough});
      sink(g, m(s, chop(766, 150, 776, 420, 3)), '#04080a', {w: 5, b: 2}); sink(g, m(s, chop(766, 584, 776, 854, 3)), '#04080a', {w: 5, b: 2});
      hazard(g, m(s, chop(793, 424, 817, 580, 6)), {back: s > 0});
      for (const y of [110, 250, 380, 624, 754, 894]) bolt(g, X + s * 806, y, 8, GUN);
    });

    /* 六角大屏的外框 */
    const hole = q => { path(q, six(39, 104, 900)); }, frame = q => { path(q, six(-57, 80, 924)); q.fill(); q.globalCompositeOperation = 'destination-out'; hole(q); q.fill(); q.globalCompositeOperation = 'source-over'; };
    put(g, [X - 760, 66, 1520, 872], frame, paint('#26353c'), {bevel: 8, kind: 'flat', smooth: 1.3, bump: rough, drop: 30, down: 10});
    /* 屏幕里面：夜里的地和天，远处发青 */
    g.save(); hole(g); g.clip(); g.fillStyle = linear(g, 0, 104, 0, 900, [[0, '#050d12'], [0.24, '#07161c'], [0.40, '#0f3942'], [0.412, '#0c2a32'], [0.52, '#081a20'], [1, '#040a0d']]); g.fillRect(0, 0, w, h);
    g.save(); g.translate(X, 800); g.scale(1, 0.36); g.fillStyle = radial(g, 0, 0, 10, 520, [[0, 'rgba(60,190,210,.30)'], [0.5, 'rgba(30,110,125,.16)'], [1, 'rgba(10,40,50,0)']]); g.fillRect(-600, -600, 1200, 1200); g.restore();
    g.fillStyle = radial(g, X, 300, 10, 420, [[0, 'rgba(30,96,110,.26)'], [1, 'rgba(10,40,50,0)']]); g.fillRect(0, 0, w, 430);
    g.strokeStyle = 'rgba(120,200,215,.17)'; g.lineWidth = 1.3; g.beginPath(); for (let i = -4; i <= 4; i++) for (const y of [180, 300, 620, 740]) { const x = X + i * 124; g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.moveTo(x, y - 6); g.lineTo(x, y + 6); } g.stroke();
    g.beginPath(); g.moveTo(X - 330, 104); g.lineTo(X - 90, 104); g.lineTo(X - 470, 900); g.lineTo(X - 640, 900); g.closePath(); g.fillStyle = 'rgba(190,240,250,.022)'; g.fill();
    g.save(); g.filter = 'blur(16px)'; hole(g); g.lineWidth = 46; g.strokeStyle = 'rgba(0,0,0,.72)'; g.stroke(); g.restore();
    g.restore();
    /* 屏幕边上一圈亮边：抛光的唇、屏幕映上去的青光 */
    g.save(); hole(g); g.lineWidth = 5; g.strokeStyle = '#060a0c'; g.stroke(); g.lineWidth = 1.6; g.strokeStyle = linear(g, 0, 104, 0, 900, [[0, 'rgba(70,100,112,.8)'], [0.5, 'rgba(110,150,165,.8)'], [1, 'rgba(190,225,238,.9)']]); g.stroke(); g.restore();
    /* 灯槽 */
    for (const p of [leg(-1, -32, 32, 129, 875), leg(1, -32, 32, 129, 488), leg(1, -32, 32, 516, 875)]) sink(g, p, '#04090c', {w: 18, b: 6});
    both(s => {
      for (const y of [112, 892]) bolt(g, X + s * (edge(-10, y) - 8), y, 6.5, GUN);
      for (const y of [250, 390, 614, 754]) bolt(g, X + s * edge(-45, y), y, 5, GUN);
      /* 接缝 */
      g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 2; for (const y of [320, 684]) { g.beginPath(); g.moveTo(X + s * edge(-57, y), y); g.lineTo(X + s * edge(-34, y), y); g.stroke(); }
      g.strokeStyle = 'rgba(170,200,215,.3)'; g.lineWidth = 1; for (const y of [321.6, 685.6]) { g.beginPath(); g.moveTo(X + s * edge(-57, y), y); g.lineTo(X + s * edge(-34, y), y); g.stroke(); }
    });

    /* 上下两根横梁，中间各一块牌子 */
    const top = [[-1440, -40], [1440, -40], [1440, 60], [372, 60], [350, 98], [-350, 98], [-372, 60], [-1440, 60]], low = [[-1440, 1040], [1440, 1040], [1440, 942], [372, 942], [350, 904], [-350, 904], [-372, 942], [-1440, 942]];
    put(g, [0, -20, w, 132], q => { path(q, top); q.fill(); }, paint('#223037'), {bevel: 8, kind: 'flat', smooth: 1.3, bump: rough, drop: 22}); put(g, [0, 890, w, 130], q => { path(q, low); q.fill(); }, paint('#223037'), {bevel: 8, kind: 'flat', smooth: 1.3, bump: rough, drop: 22, down: -4});
    sink(g, [[-322, 8], [322, 8], [322, 56], [304, 88], [-304, 88], [-322, 56]], '#050d11'); sink(g, [[-304, 914], [304, 914], [322, 946], [322, 992], [-322, 992], [-322, 946]], '#050d11');
    both(s => {
      sink(g, m(s, [[566, 11], [748, 11], [748, 49], [548, 49]]), '#050d11', {w: 10, b: 4});
      hazard(g, m(s, [[404, 18], [526, 18], [514, 42], [392, 42]]), {back: s < 0}); hazard(g, m(s, [[392, 960], [514, 960], [526, 984], [404, 984]]), {back: s < 0});
      for (let i = 0; i < 6; i++) sink(g, m(s, [[560 + i * 30, 958], [576 + i * 30, 958], [566 + i * 30, 986], [550 + i * 30, 986]]), '#04080a', {w: 6, b: 2});
      for (const x of [384, 540, 880, 1100]) { bolt(g, X + s * x, 30, 6, GUN); bolt(g, X + s * x, 972, 6, GUN); }
      for (let i = 0; i < 4; i++) { sink(g, m(s, [[620 + i * 28, 82], [636 + i * 28, 82], [624 + i * 28, 104], [608 + i * 28, 104]]), '#04080a', {w: 5, b: 2}); sink(g, m(s, [[608 + i * 28, 898], [624 + i * 28, 898], [636 + i * 28, 920], [620 + i * 28, 920]]), '#04080a', {w: 5, b: 2}); }
    });
    /* 上下沿收黑，窄屏幕上接得住 */
    g.fillStyle = linear(g, 0, 0, 0, h, [[0, '#04080a'], [0.012, 'rgba(4,8,10,0)'], [0.988, 'rgba(4,8,10,0)'], [1, '#04080a']]); g.fillRect(0, 0, w, h);
    g.fillStyle = linear(g, 0, 0, w, 0, [[0, 'rgba(3,6,8,.85)'], [0.16, 'rgba(3,6,8,0)'], [0.84, 'rgba(3,6,8,0)'], [1, 'rgba(3,6,8,.85)']]); g.fillRect(0, 0, w, h);
    grain(g, w, h, 0.03);
  }, 0.8);

  /** 六角小表的壳：外圈金属、一道灯槽、里面深色玻璃 */
  piece('tactic-hex', 192, 172, (g, w, h) => {
    const x = w / 2 - X, y = h / 2 - 4, cast = noise(12);
    put(g, [0, 0, w, h], q => { path(q, hexa(x, y, 84)); q.fill(); }, MAT.metal(GUN, {gain: 0.9, tex: brushed(9, 0.10, 60)}), {bevel: 9, kind: 'flat', smooth: 1.2, bump: (u, v) => 0.4 * cast(u / 2.6, v / 2.6), drop: 9, down: 4});
    sink(g, hexa(x, y, 75), '#04090c', {w: 6, b: 2});
    put(g, [0, 0, w, h], q => { path(q, hexa(x, y, 63)); q.fill(); }, MAT.metal(GUN, {gain: 0.8}), {bevel: 4, kind: 'flat', drop: 3, down: 1});
    sink(g, hexa(x, y, 59), '#06141a', {w: 9, b: 4});
    g.save(); path(g, hexa(x, y, 58)); g.clip(); g.fillStyle = radial(g, w / 2, h / 2 + 24, 4, 74, [[0, 'rgba(46,150,170,.36)'], [1, 'rgba(10,40,50,0)']]); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(200,240,250,.05)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.66, 0); g.lineTo(w * 0.30, h); g.lineTo(0, h); g.fill(); g.restore();
  }, 0.84);

  /** 扫描波束：前沿一条亮线，后面拖着淡下去 */
  piece('tactic-beam', 320, 320, (g, w) => {
    const c = w / 2, b = hex(CY);
    g.drawImage(px(w, w, (x, y, o) => { const u = x + 0.5 - c, v = y + 0.5 - c, r = Math.hypot(u, v) / c, a = ((Math.atan2(u, -v) + TAU) % TAU) / RAD, back = (360 - a) % 360, f = back < 80 ? Math.pow(1 - back / 80, 1.8) * 0.62 : 0, line = Math.exp(-Math.pow(Math.min(back, 360 - back) * RAD * r * c / 1.5, 2)) * 0.9; o[0] = mix(b[0], 220, line * 0.7); o[1] = b[1]; o[2] = b[2]; o[3] = 255 * clamp(Math.max(f, line) * ease(1, 0.96, r) * (0.35 + 0.65 * ease(0, 0.5, r))); }), 0, 0);
  }, 0.72);

  /** 远处的山：打了光的三角面，棱线描亮，两头淡出去 */
  piece('tactic-far', 1080, 120, (g, w, h) => {
    const n = noise(64), rise = (x, z) => { const v = ease(12, 70, Math.abs(x)); return v * (6 + 26 * Math.pow(clamp(0.55 + 0.75 * n(x / 46, z / 60, 3)), 1.6)) * (0.55 + 0.45 * z / 260); };
    const Z = Array.from({length: 13}, (_, i) => 270 - i * 15), at = (u, z) => { const x = u * z / 820; return [w / 2 + u, h - 4 - rise(x, z) * 820 / z, x, z, rise(x, z)]; };
    for (let i = 0; i + 1 < Z.length; i++) for (let j = -22; j < 22; j++) {
      const s = 25, q = (i % 2) * s / 2, a = at(j * s + q, Z[i]), b = at(j * s + s + q, Z[i]), c = at(j * s + s + s / 2 - q, Z[i + 1]), d = at(j * s + s / 2 - q, Z[i + 1]);
      for (const t of i % 2 ? [[a, d, c], [a, c, b]] : [[a, d, b], [b, d, c]]) {
        const [A, B, C] = t, U = [B[2] - A[2], B[4] - A[4], B[3] - A[3]], V = [C[2] - A[2], C[4] - A[4], C[3] - A[3]]; let N = norm(U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]); if (N[1] < 0) N = N.map(v => -v);
        const l = clamp(0.12 + 0.95 * Math.max(0, N[0] * -0.62 + N[1] * 0.5 + N[2] * -0.6)), f = i / Z.length, c3 = [10, 46, 56].map((v, k) => mix([20, 70, 82][k], v * 0.55 + [40, 150, 170][k] * l * 0.62, 0.45 + 0.55 * f));
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.fillStyle = rgba(c3, 1); g.fill(); g.lineWidth = 0.9; g.strokeStyle = rgba(CY, 0.13 + 0.30 * f * (0.35 + l)); g.stroke();
      }
    }
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = linear(g, 0, 0, w, 0, [[0, 'rgba(0,0,0,0)'], [0.13, '#000'], [0.87, '#000'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, w, h); g.fillStyle = linear(g, 0, h - 14, 0, h, [[0, '#000'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, w, h);
  }, 0.8);

  /** 踩下去才亮的那层光：只有八分之一大，放大了正好是柔的 */
  piece('tactic-lit', 350, 125, (g, w, h) => {
    const c = layer(W / 2, 500, q => {
      q.scale(0.5, 0.5); q.lineJoin = 'round';
      q.save(); path(q, six(39, 104, 900)); q.clip(); q.globalAlpha = 0.5; path(q, six(39, 104, 900)); q.lineWidth = 70; q.strokeStyle = CY; q.stroke(); q.restore();
      q.globalAlpha = 0.5; for (const s of [-1, 1]) { path(q, leg(s, -48, -30, 110, 894)); q.fillStyle = CY; q.fill(); for (const [a, b] of [[150, 420], [584, 854]]) { path(q, chop(s * 771 - 9, a, s * 771 + 9, b, 3)); q.fill(); } }
      q.globalAlpha = 0.55; q.save(); q.translate(X, 790); q.scale(1, 0.34); q.fillStyle = radial(q, 0, 0, 0, 470, [[0, CY], [0.5, 'rgba(87,230,245,.45)'], [1, 'rgba(87,230,245,0)']]); q.fillRect(-500, -500, 1000, 1000); q.restore();
      q.globalAlpha = 0.42; q.fillStyle = linear(q, 0, 350, 0, 470, [[0, 'rgba(87,230,245,0)'], [0.62, CY], [0.7, 'rgba(87,230,245,.5)'], [1, 'rgba(87,230,245,0)']]); q.save(); path(q, six(90, 104, 900)); q.clip(); q.fillRect(0, 350, W, 120); q.restore();
    });
    g.imageSmoothingQuality = 'high'; g.drawImage(soft(c, 14), 0, 0, w, h);
  }, 0.72);

  /** 踩刹车时尾灯晕开的红光。和车身一样大，四分之一的点数 */
  piece('tactic-stop', 100, 88, (g, w, h) => {
    g.scale(0.25, 0.25); for (const s of [-1, 1]) { const x = 200 + s * 105.5, y = 216; g.save(); g.translate(x, y); g.scale(1, 1.25); g.fillStyle = radial(g, 0, 0, 0, 64, [[0, 'rgba(255,120,100,.95)'], [0.25, 'rgba(255,60,48,.6)'], [1, 'rgba(255,40,30,0)']]); g.fillRect(-80, -80, 160, 160); g.restore(); }
  }, 0.8);
})();
