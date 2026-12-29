/* 喵喵：软乎乎的玩具世界。两只猫耳朵的大圆表，中间是山坡、小屋和一条路 */
(() => {
  const X = 1400;

  /* ---- 小小的三维：形状用「离表面还有多远」来说，一点一点走光线，画出来像软胶玩具 ----
   * x 往右，y 往下，z 朝着人，单位就是像素。dream.js 也用这一套（window.CLAY）。 */
  const sq = Math.sqrt;
  const S3 = {
    ball: (x, y, z, r) => sq(x * x + y * y + z * z) - r,
    /** 椭球：三个半径 */
    egg: (x, y, z, a, b, c) => { const p = x / a, q = y / b, r = z / c, k = sq(p * p + q * q + r * r), m = sq(p * p / a / a + q * q / b / b + r * r / c / c); return m < 1e-6 ? -Math.min(a, b, c) : k * (k - 1) / m; },
    /** 圆角方块：三个半边长，圆角 r */
    box: (x, y, z, a, b, c, r) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r, u = p > 0 ? p : 0, v = q > 0 ? q : 0, w = s > 0 ? s : 0; return sq(u * u + v * v + w * w) + Math.min(Math.max(p, q, s), 0) - r; },
    /** 两头粗细不同的棒 */
    rod: (x, y, z, ax, ay, az, bx, by, bz, r, R) => { const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az, t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)), u = px - dx * t, v = py - dy * t, w = pz - dz * t; return sq(u * u + v * v + w * w) - (r + ((R === undefined ? r : R) - r) * t); },
    /** 正对着人的圈 */
    hoop: (x, y, z, R, r) => { const k = sq(x * x + y * y) - R; return sq(k * k + z * z) - r; },
    /** 竖着的圆柱：半径 r，半高 h，倒角 e */
    can: (x, y, z, r, h, e) => { const p = sq(x * x + z * z) - r + e, q = Math.abs(y) - h + e, u = p > 0 ? p : 0, v = q > 0 ? q : 0; return sq(u * u + v * v) + Math.min(Math.max(p, q), 0) - e; },
    /** 朝着人的圆片 */
    coin: (x, y, z, r, h, e) => { const p = sq(x * x + y * y) - r + e, q = Math.abs(z) - h + e, u = p > 0 ? p : 0, v = q > 0 ? q : 0; return sq(u * u + v * v) + Math.min(Math.max(p, q), 0) - e; },
    /** 粘在一起，k 是接缝多圆 */
    join: (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
    /** 挖掉 b */
    cut: (a, b, k) => { const h = Math.max(k - Math.abs(-a - b), 0) / k; return Math.max(a, -b) + h * h * k * 0.25; }
  };
  const lin = new Float32Array(256).map((_, i) => Math.pow(i / 255, 2.2)), LIN = s => hex(s).map(v => lin[v]);
  const fur = noise(77);
  /**
   * 画一个玩具。o.d(x,y,z) 离表面多远；o.c(x,y,z,m,n) 往 m 里写颜色（用 paint、blend）、高光 m.spec m.sharp、绒毛 m.fuzz、自己发亮 m.glow
   * o.x o.y 原点在图上哪里；tilt 从上往下看几度，turn 转几度；r 整个东西装进多大的球；top 最靠前的地方离原点多远；zoom 放大
   * m.fog 蒙上几成 air 的颜色（远处）；near(x) 每条光线开始前叫一声，好只算附近的东西
   * 先一个点走一条光线，再把边上和颜色跳得厉害的点细分成 dots×dots 份，边就干净了
   */
  function toy(w, h, o) {
    const zoom = o.zoom || 1, R = o.r || Math.max(w, h) / zoom, top = o.top || R, OX = o.x === undefined ? w / 2 : o.x, OY = o.y === undefined ? h / 2 : o.y;
    const t = (o.tilt || 0) * RAD, a = (o.turn || 0) * RAD, ct = Math.cos(t), st = Math.sin(t), ca = Math.cos(a), sa = Math.sin(a);
    /* 从画面的方向转到东西自己的方向 */
    const turn = (x, y, z) => { const Y = y * ct - z * st, Z = y * st + z * ct; return [x * ca + Z * sa, Y, -x * sa + Z * ca]; };
    const V = turn(0, 0, -1), L = turn(...norm(...(o.light || [-0.5, -0.78, 0.62]))), L2 = turn(...norm(0.75, 0.25, 0.35)), UP = turn(0, -1, 0), EYE = [-V[0], -V[1], -V[2]], HALF = norm(L[0] + EYE[0], L[1] + EYE[1], L[2] + EYE[2]);
    const key = o.key || [0.98, 0.92, 0.84], sky = o.sky || [0.42, 0.45, 0.54], low = o.low || [0.52, 0.37, 0.36], expo = o.expo || 1, out = [0, 0, 0], d = o.d, m = {r: 1, g: 1, b: 1, spec: 0.2, sharp: 30, fuzz: 0, glow: 0, fog: 0}, n = [0, 0, 1], air = LIN(o.air || '#ffffff'), wrap = o.wrap || [0.5, 0.34, 0.3], hairy = o.fur || 0, reach = o.reach || 90, aoz = o.ao || 1.6;
    /** 画面上一点的颜色写进 out（0~255），没碰到东西返回 false */
    function look(px, py) {
      const sx = (px - OX) / zoom, sy = (py - OY) / zoom, p = turn(sx, sy, top);
      if (o.near) o.near(sx);
      let x = p[0], y = p[1], z = p[2], T = 0, D = 1e9;
      for (let s = 0; s < 90 && T < top + R; s++) { D = d(x, y, z); if (D < 0.12) break; T += D * 0.94; x = p[0] + V[0] * T; y = p[1] + V[1] * T; z = p[2] + V[2] * T; }
      if (D > 0.6) return false;
      const E = 0.6, A = d(x + E, y - E, z - E), B = d(x - E, y - E, z + E), C = d(x - E, y + E, z - E), F = d(x + E, y + E, z + E);
      let nx = A - B - C + F, ny = -A - B + C + F, nz = -A + B - C + F, l = 1 / sq(nx * nx + ny * ny + nz * nz || 1); nx *= l; ny *= l; nz *= l;
      n[0] = nx; n[1] = ny; n[2] = nz;
      m.spec = 0.2; m.sharp = 30; m.fuzz = m.glow = m.fog = 0;
      o.c(x, y, z, m, n);
      if (hairy && m.fuzz) { const f = m.fuzz * hairy; nx += f * fur(px * 0.55, py * 0.55, 2); ny += f * fur(px * 0.55 + 40, py * 0.55, 2); l = 1 / sq(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l; }
      /* 影子：朝着光走一段，看被挡掉多少 */
      let sh = 1; for (let u = 3, v = 0; v < 18 && u < reach; v++) { const D = d(x + nx * 1.2 + L[0] * u, y + ny * 1.2 + L[1] * u, z + nz * 1.2 + L[2] * u), f = 0.5 + 0.5 * D / (u * 0.22); if (f < sh) sh = f; if (sh < 0.02) break; u += Math.max(2, Math.min(D, 14)); }
      sh = sh < 0 ? 0 : sh * sh * (3 - 2 * sh);
      /* 缝里发暗 */
      let ao = 0; for (let u = 1; u <= 4; u++) { const D = u * u * aoz; ao += (D - d(x + nx * D, y + ny * D, z + nz * D)) / (D * (1 + u * 0.5)); }
      ao = clamp(1 - ao * 0.55, 0.12, 1);
      const nl = nx * L[0] + ny * L[1] + nz * L[2], up = nx * UP[0] + ny * UP[1] + nz * UP[2], nv = clamp(nx * EYE[0] + ny * EYE[1] + nz * EYE[2]), hl = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), back = Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]);
      const sp = m.spec * (Math.pow(hl, m.sharp) * (0.25 + 0.75 * sh) * 1.6 + 0.5 * Math.pow(1 - nv, 5)), fz = m.fuzz * Math.pow(1 - nv, 2.2) * (0.55 + 0.45 * up) * ao, B2 = [m.r, m.g, m.b];
      let big = 0;
      for (let u = 0; u < 3; u++) {
        const df = clamp((nl + wrap[u]) / (1 + wrap[u]));
        out[u] = (B2[u] * (key[u] * df * df * mix(0.2, 1, sh) + sky[u] * (0.55 + 0.45 * up) * ao + low[u] * (0.5 - 0.5 * up) * ao + 0.14 * back * ao + m.glow) + sp + fz * (0.3 + 0.7 * B2[u])) * expo;
        if (m.fog) out[u] = mix(out[u], air[u], m.fog);
        if (out[u] > big) big = out[u];
      }
      /* 太亮的地方整体压下来，颜色不变味 */
      const best = big < 0.62 ? big : 0.62 + 0.38 * (1 - Math.exp((0.62 - big) / 0.38)), kk = big ? best / big : 1, pale = clamp((big - best) * 0.22, 0, 0.6);
      for (let u = 0; u < 3; u++) out[u] = 255 * Math.pow(mix(out[u] * kk, best, pale), 1 / 2.2);
      return true;
    }
    const c = cv(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), q = img.data, N = o.dots || 3, was = new Uint8ClampedArray(q.length);
    for (let j = 0, i = 0; j < h; j++) for (let e = 0; e < w; e++, i += 4) if (look(e + 0.5, j + 0.5)) { was[i] = out[0]; was[i + 1] = out[1]; was[i + 2] = out[2]; was[i + 3] = 255; }
    const far = (i, j) => Math.abs(was[i] - was[j]) + Math.abs(was[i + 1] - was[j + 1]) + Math.abs(was[i + 2] - was[j + 2]) + 3 * Math.abs(was[i + 3] - was[j + 3]) > 30;
    q.set(was);
    for (let j = 0, i = 0; j < h; j++) for (let e = 0; e < w; e++, i += 4) if (e && far(i, i - 4) || e < w - 1 && far(i, i + 4) || j && far(i, i - w * 4) || j < h - 1 && far(i, i + w * 4)) {
      let r = 0, G = 0, b = 0, k = 0;
      for (let u = 0; u < N * N; u++) if (look(e + (u % N + 0.5) / N, j + ((u / N | 0) + 0.5) / N)) { r += out[0]; G += out[1]; b += out[2]; k++; }
      q[i] = k ? r / k : 0; q[i + 1] = k ? G / k : 0; q[i + 2] = k ? b / k : 0; q[i + 3] = 255 * k / N / N;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const inks = {}, paint = (m, s) => { const c = inks[s] || (inks[s] = LIN(s)); m.r = c[0]; m.g = c[1]; m.b = c[2]; }, blend = (m, s, t) => { const c = inks[s] || (inks[s] = LIN(s)); m.r = mix(m.r, c[0], t); m.g = mix(m.g, c[1], t); m.b = mix(m.b, c[2], t); };
  /** 贴上去，底下带影子 */
  function drop(g, c, x, y, o = {}) { g.save(); g.shadowColor = o.color || 'rgba(120,60,80,.35)'; g.shadowBlur = o.blur === undefined ? 16 : o.blur; g.shadowOffsetY = o.dy === undefined ? 8 : o.dy; g.shadowOffsetX = o.dx || 0; g.drawImage(c, x, y); g.restore(); }
  /** 半透明的地方只留十来档：软影子的透明度是无损存的，档数一多文件就大 */
  function thin(c, step = 22) { return layer(c.width, c.height, g => { const G = c.getContext('2d').getImageData(0, 0, c.width, c.height), d = G.data; for (let i = 3; i < d.length; i += 4) if (d[i] < 236) d[i] = Math.round(d[i] / step) * step; g.putImageData(G, 0, 0); }); }
  window.CLAY = {S3, toy, paint, blend, thin, drop, LIN};

  /* ---- 猫头：一只三花猫 ---- */
  const {ball, egg, box, rod, hoop, can, coin, join, cut} = S3;
  const CREAM = '#fff0de', APRI = '#f7b680', COCOA = '#bd8d7a', BLUSH = '#f79aa8', PINK = '#f9b7c4', ROSE = '#ef8ba4', MINT = '#a9dfcb', DEEP = '#6fc2aa', BUTTER = '#ffdc8c', PLUM = '#5d3a49';
  /* 头：大椭球加两边腮帮子，左右各两撮毛 */
  const head = (x, y, z) => { const a = Math.abs(x); return join(join(join(egg(x, y + 6, z, 101, 86, 80), join(egg(x - 46, y - 24, z - 14, 56, 46, 50), egg(x + 46, y - 24, z - 14, 56, 46, 50), 60), 40), join(rod(a, y, z, 80, 6, 0, 122, 1, 0, 17, 1.5), rod(a, y, z, 80, 30, 0, 119, 34, 0, 17, 1.5), 5), 12), egg(x, y - 31, z - 62, 27, 14, 16), 16); };
  const hair = (x, y, z) => Math.min(rod(x, y, z, 0, -84, 8, -10, -108, 10, 10, 1.5), rod(x, y, z, 6, -84, 8, 11, -113, 10, 10, 1.5), rod(x, y, z, 13, -82, 8, 30, -104, 10, 9, 1.5));
  piece('cat-head', 260, 230, g => {
    g.drawImage(toy(260, 230, {x: 130, y: 124, r: 150, fur: 0.14, low: [0.62, 0.44, 0.42], d: (x, y, z) => join(head(x, y, z), hair(x, y, z), 10), c: (x, y, z, m) => {
      paint(m, CREAM);
      /* 两块花斑，边上毛茸茸的 */
      const e = 5 * fur(x * 0.09, y * 0.09, 2), l = Math.hypot((x + 70) / 58, (y + 58) / 50) + e * 0.03, r = Math.hypot((x - 80) / 46, (y + 58) / 42) + e * 0.03;
      blend(m, APRI, ease(1.06, 0.92, l)); blend(m, COCOA, ease(1.07, 0.9, r));
      if (y < -84) blend(m, APRI, ease(-84, -100, y) * 0.9);
      blend(m, BLUSH, 0.6 * ease(1, 0.2, Math.hypot((Math.abs(x) - 74) / 26, (y - 28) / 18)));
      m.fuzz = 0.5; m.spec = 0.03; m.sharp = 12;
    }}), 0, 0);
  }, 0.86);
  /* 耳朵：两个大圆交出来的尖角，磨圆，像小枕头；前面微微凹，里面是粉的 */
  const lens = (x, y, c, r, k) => { const a = sq((x - c) * (x - c) + y * y) - r, b = sq((x + c) * (x + c) + y * y) - r, h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const ear = (w, h, k, out, inner, o = {}) => {
    const at = (x, y) => lens(x / k, y / k - 34, 44, 91, 16), body = (x, y, z) => { const d = Math.max(at(x, y) * k + 24 * k, 0), D = sq(d * d + z * z * 1.6) - 24 * k; return Math.max(D, y - 48 * k); };
    return toy(w, h, Object.assign({fur: 0.12, r: Math.max(w, h) * 0.8, ao: 1.2, d: (x, y, z) => (body(x, y, z) + (z > 0 ? 5 * k * ease(-9, -26, at(x, y)) : 0)) * 0.7, c: (x, y, z, m) => { paint(m, out); if (z > 0) blend(m, inner, ease(-12, -15.5, at(x, y) + 1.5 * fur(x * 0.16, y * 0.16, 2))); m.fuzz = 0.55; m.spec = 0.04; m.sharp = 14; }}, o));
  };
  piece('cat-eara', 100, 112, g => g.drawImage(ear(100, 112, 1, APRI, PINK, {x: 47, y: 56}), 0, 0), 0.86);
  piece('cat-earb', 100, 112, g => g.drawImage(ear(100, 112, 1, COCOA, PINK, {x: 47, y: 56}), 0, 0), 0.86);

  /* ---- 表情：眼睛和嘴，画在脸上。中心是两眼之间往下一点 ---- */
  const FW = 210, FH = 130, face = (name, draw, w = FW, h = FH) => piece('cat-' + name, w, h, (g, W, H) => { g.translate(W / 2, H / 2); g.lineCap = g.lineJoin = 'round'; draw(g); }, 0.9);
  const ink = (g, w, fn, c = PLUM) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); fn(g); g.stroke(); };
  const nose = g => { g.fillStyle = linear(g, 0, 8, 0, 22, [[0, '#f79bac'], [1, '#d96b83']]); g.beginPath(); g.moveTo(-9, 11); g.quadraticCurveTo(0, 7, 9, 11); g.quadraticCurveTo(8, 20, 0, 22); g.quadraticCurveTo(-8, 20, -9, 11); g.fill(); g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(-3, 12.5, 3, 1.6, -0.2, 0, TAU); g.fill(); };
  const beard = g => [-1, 1].forEach(s => [[-3, 8], [6, 9], [15, 8]].forEach(([y, b], i) => { ink(g, 2.4, G => { G.moveTo(s * 66, y + 6 + i * 3); G.quadraticCurveTo(s * 82, y + i * 4, s * 101, y - 5 + i * 9); }, 'rgba(93,58,73,.5)'); }));
  const omega = (g, y = 23, w = 11, h = 9) => ink(g, 4, G => { G.moveTo(-w * 2, y + 1); G.quadraticCurveTo(-w * 1.6, y + h + 3, -w * 0.8, y + h); G.quadraticCurveTo(-1, y + h - 2, 0, y); G.quadraticCurveTo(1, y + h - 2, w * 0.8, y + h); G.quadraticCurveTo(w * 1.6, y + h + 3, w * 2, y + 1); });
  const grin = (g, w, h, y = 27) => {
    const lip = () => { g.beginPath(); g.moveTo(-w, y); g.quadraticCurveTo(-w * 0.45, y + 8, 0, y); g.quadraticCurveTo(w * 0.45, y + 8, w, y); g.bezierCurveTo(w, y + h * 0.9, w * 0.5, y + h, 0, y + h); g.bezierCurveTo(-w * 0.5, y + h, -w, y + h * 0.9, -w, y); g.closePath(); };
    g.save(); lip(); g.fillStyle = linear(g, 0, y, 0, y + h, [[0, '#7c2f44'], [1, '#b04a62']]); g.fill(); g.clip(); g.fillStyle = '#ffa3b1'; g.beginPath(); g.ellipse(0, y + h * 1.05, w * 0.7, h * 0.55, 0, 0, TAU); g.fill(); g.restore();
    lip(); g.strokeStyle = PLUM; g.lineWidth = 4; g.stroke();
  };
  const eyeball = (g, x, y, a, b) => { g.save(); g.translate(x, y); g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, TAU); g.fillStyle = linear(g, 0, -b, 0, b, [[0, '#3a1f2c'], [0.5, '#5b3243'], [1, '#b06f72']]); g.fill(); g.clip(); g.fillStyle = 'rgba(255,196,150,.55)'; g.beginPath(); g.ellipse(0, b * 0.95, a * 0.86, b * 0.62, 0, 0, TAU); g.fill(); g.restore(); };
  const dot = (g, x, y, r, c = '#fff') => { g.fillStyle = c; disc(g, x, y, r); };
  const star = (g, x, y, r, c, n = 5, deep = 0.48) => { g.save(); g.translate(x, y); g.fillStyle = g.strokeStyle = c; g.lineWidth = r * 0.28; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, k = i % 2 ? r * deep : r; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); g.fill(); g.stroke(); g.restore(); };
  /* 睡着、醒着、开心、兴奋、发晕。会动的眼睛单独一张 */
  face('f0', g => { beard(g); [-1, 1].forEach(s => { ink(g, 5.4, G => { G.moveTo(s * 44 - 17, -3); G.quadraticCurveTo(s * 44, 12, s * 44 + 17, -3); }); ink(g, 3.4, G => { G.moveTo(s * 59, 0); G.lineTo(s * 65, 4); G.moveTo(s * 53, 5); G.lineTo(s * 57, 10); }); }); nose(g); omega(g, 23, 8, 6); });
  face('f1', g => { beard(g); nose(g); omega(g); });
  face('e1', g => [-1, 1].forEach(s => { eyeball(g, s * 44, 0, 16, 19); dot(g, s * 44 - 5, -7, 6.4); dot(g, s * 44 + 6, 6, 3.2, 'rgba(255,255,255,.9)'); }), 140, 60);
  face('f2', g => { beard(g); [-1, 1].forEach(s => ink(g, 6.4, G => { G.moveTo(s * 44 - 18, 5); G.quadraticCurveTo(s * 44, -21, s * 44 + 18, 5); })); nose(g); grin(g, 19, 22); });
  face('f3', g => { beard(g); nose(g); grin(g, 24, 32, 26); });
  face('e3', g => [-1, 1].forEach(s => { eyeball(g, s * 44, 0, 21, 24); star(g, s * 44 - 1, -1, 11, '#ffe27a'); star(g, s * 44 - 1, -1, 6, '#fff6cf'); dot(g, s * 44 - 11, -13, 4); dot(g, s * 44 + 12, 13, 3); }), 150, 64);
  face('f4', g => { beard(g); nose(g); ink(g, 4.4, G => { G.moveTo(-23, 34); for (let i = 0; i < 4; i++) { const x = -23 + i * 11.5; G.quadraticCurveTo(x + 2.9, i % 2 ? 42 : 26, x + 5.75, 34); G.quadraticCurveTo(x + 8.6, i % 2 ? 26 : 42, x + 11.5, 34); } }); });
  face('e4', g => ink(g, 5, G => { for (let i = 0; i <= 80; i++) { const a = i / 80 * TAU * 2.35, r = 2 + i / 80 * 17; G.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }), 48, 48);
  /* 汗珠 */
  piece('cat-drop', 30, 42, g => { g.beginPath(); g.moveTo(15, 3); g.bezierCurveTo(20, 14, 26, 19, 26, 27); g.arc(15, 27, 11, 0, Math.PI); g.bezierCurveTo(4, 19, 10, 14, 15, 3); g.fillStyle = linear(g, 0, 3, 0, 40, [[0, '#e2f6ff'], [1, '#79c7ee']]); g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#5fa9d4'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(11, 27, 2.6, 5, 0.2, 0, TAU); g.fill(); }, 0.9);

  /* ---- 大圆表：一圈缝着线的软垫，趴着两只爪子，里面是奶油色的盘 ---- */
  const DW = 600, DH = 610, DC = 300, RING = 250;
  function dial(skin, deep, seam, paw) {
    const paws = [-1, 1].map(s => [Math.sin(152 * RAD) * RING * s, -Math.cos(152 * RAD) * RING, s]);
    const quilt = (x, y) => { const a = Math.atan2(y, x) / TAU * 28; return 1.6 * Math.pow(Math.abs(Math.cos(a * Math.PI)), 14); };
    const pad = (x, y, z) => hoop(x, y, z, RING, 27) + quilt(x, y);
    const toes = (x, y, z) => { let d = 1e9; for (const [px, py, s] of paws) { const u = x - px, v = y - py, w = z - 26; if (u * u + v * v > 6400) { d = Math.min(d, sq(u * u + v * v) - 60); continue; } let k = egg(u, v + 4, w, 36, 31, 24); for (const t of [-20, 0, 20]) k = join(k, egg(u - t, v - (t ? 17 : 22), w - 6, 13, 15, 17), 5); d = Math.min(d, k); } return d; };
    const face = (x, y, z) => coin(x, y, z + 12, 236, 4, 3), rim = (x, y, z) => hoop(x, y, z - 2, 221, 4.5);
    const c = toy(DW, DH, {x: DC, y: DC, r: 340, top: 80, fur: 0.12, reach: 60, ao: 2.2, light: [-0.45, -0.85, 0.75], d: (x, y, z) => Math.min(pad(x, y, z) * 0.9, toes(x, y, z), face(x, y, z), rim(x, y, z)), c: (x, y, z, m) => {
      const a = pad(x, y, z), b = toes(x, y, z), f = face(x, y, z), r = rim(x, y, z), k = Math.min(a, b, f, r);
      if (k === b) { paint(m, paw); m.fuzz = 0.5; m.spec = 0.03; }
      else if (k === f) { paint(m, '#fff6ea'); const q = sq(x * x + y * y); blend(m, skin, 0.28 * ease(170, 238, q)); m.spec = 0; m.glow = 0.36; }
      else if (k === r) { paint(m, '#fffaf2'); m.spec = 0.5; m.sharp = 40; }
      else { paint(m, skin); blend(m, deep, 0.55 * clamp(quilt(x, y) / 1.6)); m.fuzz = 0.55; m.spec = 0.05; m.sharp = 14; }
    }});
    return layer(DW, DH, g => {
      g.drawImage(c, 0, 0);
      /* 一圈缝线 */
      g.save(); g.translate(DC, DC); g.lineCap = 'round';
      for (let i = 0; i < 112; i++) { const a = (i + 0.5) / 112 * TAU; if (i % 4 === 3 || paws.some(p => Math.hypot(Math.cos(a) * 262 - p[0], Math.sin(a) * 262 - p[1]) < 46)) continue; g.strokeStyle = 'rgba(110,50,75,.22)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 1.6, 262, a - 0.0115, a + 0.0115); g.stroke(); g.strokeStyle = seam; g.beginPath(); g.arc(0, 0, 262, a - 0.0115, a + 0.0115); g.stroke(); }
      /* 爪子缝 */
      g.strokeStyle = 'rgba(120,70,80,.55)'; g.lineWidth = 3; paws.forEach(([x, y]) => [-10, 10].forEach(t => { g.beginPath(); g.moveTo(x + t, y + 15); g.lineTo(x + t * 1.05, y + 30); g.stroke(); }));
      g.restore();
    });
  }
  piece('cat-dialp', DW, DH, g => g.drawImage(dial('#f9b4c3', '#e98da5', '#fff3f1', CREAM), 0, 0), 0.84);
  piece('cat-dialm', DW, DH, g => g.drawImage(dial('#aee3d0', '#7cc8b0', '#f6fff9', CREAM), 0, 0), 0.84);
  /* 表上的大耳朵 */
  piece('cat-bigp', 180, 200, g => g.drawImage(ear(180, 200, 1.75, '#f9b4c3', '#ffd9d6', {x: 86, y: 100}), 0, 0), 0.84);
  piece('cat-bigm', 180, 200, g => g.drawImage(ear(180, 200, 1.75, '#aee3d0', '#ffd3d4', {x: 86, y: 100}), 0, 0), 0.84);

  /* ---- 远处的山坡：一层层软坡，坡上有田垄、小屋、树。横着分成一栏一栏，每条光线只算附近的东西 ---- */
  function village(w, h, ox, oy) {
    const all = [], seed = rng(12), cols = {}, put = (x, r, d, c, y, z) => all.push({x, r, d, c, y, z});                     // 给了 y z 的先看包围球，离得远就不细算
    /* 坡：中心、半径、颜色、雾、田垄 */
    const hill = (cx, cz, a, b, c, color, fog, o = {}) => put(cx, a, (x, y, z) => { const u = x - cx, v = z - cz; let d = egg(u, y, v, a, b, c); if (o.rows && d < 8) d -= rows(u, v, o) * 1.8; return d * 0.9; }, (x, y, z, m) => {
      const u = x - cx, v = z - cz; paint(m, color); if (o.top) blend(m, o.top, ease(-b * 0.35, -b, y) * 0.8);
      if (o.rows) blend(m, o.rows, ease(0.1, 0.5, rows(u, v, o)));
      m.fuzz = 0.35; m.spec = 0; m.fog = fog;
    });
    const rows = (u, v, o) => { const a = Math.atan2(u - (o.at || 0), v + (o.back || 260)) / RAD; if (a < o.from || a > o.to) return 0; const s = Math.sin(a * (o.dense || 1.7)); return s > 0 ? s * ease(0, 1.5, Math.min(a - o.from, o.to - a)) : 0; };
    const tree = (x0, y0, z0, s, color, fog, kind = 0) => put(x0, 30 * s, (x, y, z) => {
      const u = x - x0, v = y - y0, w = z - z0, t = rod(u, v, w, 0, 4, 0, 0, -20 * s, 0, 3.2 * s, 2.4 * s);
      return Math.min(t, kind ? join(join(rod(u, v, w, 0, -14 * s, 0, 0, -26 * s, 0, 15 * s, 9 * s), rod(u, v, w, 0, -28 * s, 0, 0, -39 * s, 0, 11 * s, 6 * s), 3), rod(u, v, w, 0, -41 * s, 0, 0, -52 * s, 0, 7 * s, 1.5 * s), 3) : join(join(ball(u, v + 34 * s, w, 16 * s), ball(u - 10 * s, v + 25 * s, w + 2, 11 * s), 6 * s), ball(u + 11 * s, v + 26 * s, w + 1, 10 * s), 6 * s));
    }, (x, y, z, m) => { paint(m, y - y0 > -13 * s && Math.hypot(x - x0, z - z0) < 5 * s ? '#a87762' : color); m.fuzz = 0.4; m.spec = 0; m.fog = fog; }, y0 - 26 * s, z0);
    const house = (x0, y0, z0, s, wall, top, fog, turn = 0.35, ears) => {
      const c = Math.cos(turn), n = Math.sin(turn);
      const slab = (u, v, w) => { const a = Math.abs(u) - 14, b = v + 47; return box(a * 0.78 + b * 0.62, b * 0.78 - a * 0.62, w, 22, 4, 27, 3); }, body = (u, v, w) => Math.min(box(u, v + 17, w, 23, 23, 22, 4), Math.max(Math.abs(u) * 0.62 - (v + 58) * 0.78, Math.abs(w) - 21, v + 34));
      const top2 = ears ? (u, v, w) => rod(Math.abs(u) - 11, v, w - 18, 0, -52, 0, 3, -68, 0, 7, 1.5) : (u, v, w) => box(u - 13, v + 58, w + 8, 4.5, 14, 4.5, 1.5);
      put(x0, 52 * s, (x, y, z) => { const p = (x - x0) / s, q = (z - z0) / s, u = p * c - q * n, w = p * n + q * c, v = (y - y0) / s; return Math.min(slab(u, v, w), body(u, v, w), top2(u, v, w)) * s * 0.9; }, (x, y, z, m) => {
        const p = (x - x0) / s, q = (z - z0) / s, u = p * c - q * n, w = p * n + q * c, v = (y - y0) / s, a = slab(u, v, w), b = body(u, v, w), e = top2(u, v, w);
        m.spec = 0.08; m.fog = fog; m.fuzz = 0.2;
        if (a < b && a < e) { paint(m, top); return; }
        if (e < b) { paint(m, ears ? top : '#f4e3da'); return; }
        paint(m, wall);
        if (w > 19) { if (Math.abs(u) < 7 && Math.hypot(u, Math.min(0, v + 14)) < 7) { paint(m, '#b9765f'); return; } if (Math.hypot(u, v + 37) < 5.5 || Math.max(Math.abs(Math.abs(u) - 15), Math.abs(v + 19)) < 3.6) { paint(m, '#ffe08a'); m.glow = 0.5; } }
        else if (Math.abs(u) > 21 && Math.max(Math.abs(Math.abs(w) - 9), Math.abs(v + 20)) < 4.5) { paint(m, '#ffe08a'); m.glow = 0.5; }
      }, y0 - 32 * s, z0);
    };
    const on = (x, H) => { /* 坡面在这里多高 */ const [cx, cz, a, b, c] = H, z = cz + c * 0.45, k = 1 - (x - cx) ** 2 / a / a - 0.2025; return [x, -b * sq(Math.max(0, k)) + 2, z]; };
    /* 最远：淡紫的圆山 */
    [[-1250, 200, 96], [-930, 230, 128], [-600, 260, 110], [-250, 210, 74], [40, 190, 92], [330, 230, 70], [640, 260, 118], [960, 220, 108], [1240, 230, 132]].forEach(([x, a, b], i) => hill(x, -720, a, b, 160, i % 2 ? '#c9c0ea' : '#bfcdf0', 0.42, {top: '#fff6fb'}));
    /* 第二层：薄荷和鹅黄 */
    const B = [[-1330, -470, 260, 84, 150], [-1010, -480, 300, 96, 160], [-640, -470, 300, 92, 160], [-150, -460, 260, 58, 150], [190, -470, 270, 70, 150], [600, -470, 300, 96, 160], [1000, -480, 300, 90, 160], [1330, -470, 250, 104, 150]];
    B.forEach((H, i) => hill(...H, ['#b9e4cf', '#d5ebba', '#aee0cc'][i % 3], 0.2, i % 2 ? {rows: '#cdb2ec', from: -26, to: 12, dense: 2.1} : {rows: '#f6e29a', from: -8, to: 30, dense: 2.1}));
    /* 第三层：草绿 */
    const C = [[-1200, -250, 330, 58, 150], [-820, -240, 300, 66, 150], [-420, -250, 330, 52, 150], [30, -240, 300, 34, 140], [450, -250, 330, 54, 150], [850, -240, 310, 62, 150], [1230, -250, 330, 60, 150]];
    C.forEach((H, i) => hill(...H, i % 2 ? '#a6dcae' : '#bfe5a8', 0.06, i % 2 ? {rows: '#f7aeba', from: 4, to: 34, dense: 1.9} : {rows: '#8fcf9f', from: -34, to: -4, dense: 1.9}));
    /* 平地 */
    put(0, 1500, (x, y, z) => Math.max(-y, -z - 330), (x, y, z, m) => { paint(m, '#b7e2a6'); m.spec = 0; m.fuzz = 0.2; });
    const LEAF = ['#86cfae', '#f7a9bb', '#6fc3b1', '#fbd58c', '#9ad8a0', '#f9bfca'];
    /* 小树：一丛一丛 */
    B.forEach((H, i) => { for (let k = 0; k < 6; k++) { const x = H[0] + (seed() - 0.5) * H[2] * 1.1, p = on(x, H); tree(p[0], p[1], p[2] + seed() * 20, 0.42 + seed() * 0.16, LEAF[seed() * 6 | 0], 0.2, seed() > 0.6 ? 1 : 0); } });
    C.forEach((H, i) => { for (let k = 0; k < 5; k++) { const x = H[0] + (seed() - 0.5) * H[2] * 1.2, p = on(x, H); if (Math.abs(x) < 240 && k > 1) continue; tree(p[0], p[1], p[2] + seed() * 30, 0.66 + seed() * 0.22, LEAF[seed() * 6 | 0], 0.06, seed() > 0.6 ? 1 : 0); } });
    /* 小屋：中间两座，两翼各几座 */
    [[-1262, B[0], 0.5, 1], [-1075, C[0], 0.86, 0], [-905, C[1], 0.8, 2], [-160, B[3], 0.56, 1], [104, C[3], 0.86, 0], [190, B[4], 0.6, 2], [905, C[5], 0.86, 1], [1085, C[6], 0.84, 0], [1240, B[7], 0.56, 2]].forEach(([x, H, s, k], i) => { const p = on(x, H); house(p[0], p[1] + 2, p[2] + 6, s, ['#fff3e4', '#ffe3e2', '#e6f1fb'][k], ['#f28b9b', '#8f9fdd', '#f2b36e'][k], H[4] === 160 || H[1] < -400 ? 0.18 : 0.04, i % 2 ? -0.42 : 0.42, i % 3 === 1); });
    /* 前排的树 */
    [-1370, -1180, -1120, -985, -860, 215, 262, -212, -262, 855, 985, 1010, 1160, 1330].forEach((x, i) => tree(x, 0, -86 + (i * 37 % 50), 0.95 + (i * 7 % 4) * 0.1, LEAF[i % 6], 0, i % 3 === 1 ? 1 : 0));
    /* 风车的塔，叶片在页面里转 */
    { const x0 = -92, y0 = -30, z0 = -170; put(x0, 54, (x, y, z) => { const u = x - x0, v = y - y0, w = z - z0; return Math.min(rod(u, v, w, 0, 0, 0, 0, -62, 0, 17, 10.5), rod(u, v, w, 0, -66, 0, 0, -80, 0, 13, 3)); }, (x, y, z, m) => { const v = y - y0, u = x - x0; paint(m, v < -69 ? '#f28b9b' : '#fff5ea'); if (v > -69 && z - z0 > 0) { if (Math.hypot(u, Math.min(0, v + 8)) < 6) paint(m, '#b9765f'); if (Math.hypot(u, v + 38) < 4.4) { paint(m, '#ffe08a'); m.glow = 0.4; } } m.fuzz = 0.2; m.spec = 0.08; m.fog = 0.03; }, y0 - 36, z0); }
    let near = all;
    const c = toy(w, h, {x: ox, y: oy, tilt: 10, r: 1300, top: 225, dots: 2, reach: 46, ao: 1.5, light: [-0.55, -0.72, 0.62], air: '#fdf0f2', low: [0.46, 0.44, 0.42],
      near: x => { const k = Math.round(x / 40); near = cols[k] || (cols[k] = all.filter(a => Math.abs(a.x - k * 40) < a.r + 60)); },
      d: (x, y, z) => { let m = 1e9; for (let i = 0; i < near.length; i++) { const a = near[i]; let v = -1; if (a.y !== undefined) { const p = x - a.x, q = y - a.y, r = z - a.z; v = sq(p * p + q * q + r * r) - a.r; } if (v < 6) v = a.d(x, y, z); if (v < m) m = v; } return m; },
      c: (x, y, z, m) => { let b = 1e9, o = near[0]; for (const a of near) { const v = a.d(x, y, z); if (v < b) { b = v; o = a; } } o.c(x, y, z, m); }});
    return layer(w, h, g => { g.drawImage(c, 0, 0); /* 下沿化进草地 */ g.globalCompositeOperation = 'destination-out'; g.fillStyle = linear(g, 0, oy + 6, 0, oy + 34, [[0, 'rgba(0,0,0,0)'], [1, '#000']]); g.fillRect(0, oy + 6, w, h); g.clearRect(0, oy + 34, w, h); });
  }
  piece('cat-hills', 2800, 300, (g, w) => g.drawImage(village(w, 300, X, 262), 0, 0), 0.8);

  /* ---- 路边会往后跑的东西。脚底都在图的下沿往上 14 ---- */
  const foot = (g, w, h, a = 0.26, k = 0.36) => { g.fillStyle = radial(g, 0, 0, 0, 1, [[0, `rgba(70,95,80,${a})`], [0.55, `rgba(70,95,80,${a * 0.6})`], [1, 'rgba(70,95,80,0)']]); g.save(); g.translate(w / 2 + w * 0.05, h - 16); g.scale(w * k, 13); disc(g, 0, 0, 1); g.restore(); };
  const plant = (name, w, h, o) => piece('cat-' + name, w, h, g => { foot(g, w, h, 0.3, o.wide || 0.36); g.drawImage(toy(w, h, Object.assign({x: w / 2, y: h - 16, r: Math.max(w, h), top: 90, tilt: 6, fur: 0.16, ao: 2}, o)), 0, 0); }, 0.8);
  const puff = (list, k) => (x, y, z) => { let d = 1e9; for (const [a, b, c, r] of list) d = join(d, ball(x - a, y - b, z - c, r), k); return d; };
  /* 圆树：开着小花 */
  const crown = puff([[0, -176, 0, 56], [-44, -140, 6, 42], [46, -142, 4, 40], [4, -128, 24, 44], [-20, -206, -4, 32], [26, -204, 0, 30]], 16), rnd = rng(5);
  const buds = Array.from({length: 24}, () => { const a = rnd() * TAU, b = rnd() * 1.3 + 0.12, p = [Math.cos(a) * Math.cos(b), -Math.sin(b), Math.abs(Math.sin(a) * Math.cos(b)) + 0.1]; let t = 20; while (t < 120 && crown(p[0] * t, -160 + p[1] * t, p[2] * t) < 0) t += 1; return [p[0] * t, -160 + p[1] * t, p[2] * t]; });
  const roundTree = (leaf, flower) => { const trunk = (x, y, z) => join(rod(x, y, z, 0, 6, 0, 0, -110, 0, 13, 8), rod(x, y, z, 0, -62, 0, 30, -104, 4, 6, 4), 8), bud = (x, y, z) => { let d = 1e9; for (const [a, b, c] of buds) { const k = ball(x - a, y - b, z - c, 6.4); if (k < d) d = k; } return d; };
    return {d: (x, y, z) => { const k = crown(x, y, z), t = Math.min(trunk(x, y, z), k); return k < 14 ? Math.min(t, bud(x, y, z)) : Math.min(t, k - 7); }, c: (x, y, z, m) => { const a = trunk(x, y, z), b = crown(x, y, z), c = bud(x, y, z); if (c < a && c < b) { paint(m, flower); m.spec = 0.1; } else if (a < b) { paint(m, '#b48672'); m.fuzz = 0.2; m.spec = 0.03; } else { paint(m, leaf); m.fuzz = 0.55; m.spec = 0.02; } }}; };
  plant('tree1', 220, 260, roundTree('#8fd6b4', '#fff4f2'));
  plant('tree2', 220, 260, roundTree('#f9b0c0', '#fff0c9'));
  /* 尖树：像一卷冰淇淋 */
  { const cone = (x, y, z) => { let d = 1e9; [[-58, 52, 31], [-104, 42, 27], [-144, 31, 23], [-178, 20, 18], [-206, 9, 14], [-226, 1, 8]].forEach(([b, r, e]) => { const p = sq(x * x + z * z), q = y - b; d = join(d, sq(Math.max(p - r * 0.55, 0) ** 2 + q * q * 1.5) - e, 7); }); return d * 0.8; }, trunk = (x, y, z) => rod(x, y, z, 0, 6, 0, 0, -50, 0, 12, 10);
    plant('tree3', 170, 260, {d: (x, y, z) => Math.min(cone(x, y, z), trunk(x, y, z)), c: (x, y, z, m) => { if (trunk(x, y, z) < cone(x, y, z)) paint(m, '#b48672'); else { paint(m, '#79cbbd'); blend(m, '#eafaf4', 0.55 * ease(0.15, 0.6, Math.sin((y + Math.atan2(z, x) * 7) * 0.137 + 1))); } m.fuzz = 0.5; m.spec = 0.03; }}); }
  /* 灌木：一团修剪成猫头的绿 */
  { const body = puff([[0, -46, 0, 46], [-42, -34, 6, 34], [42, -34, 6, 34]], 18), ears = (x, y, z) => { const a = Math.abs(x); return rod(a, y, z, 28, -74, 0, 40, -108, 0, 17, 4); }, bush = (x, y, z) => join(body(x, y, z), ears(x, y, z), 10);
    const spots = [[-58, -30, 30], [-34, -58, 34], [54, -44, 30], [22, -26, 42], [-14, -22, 44], [66, -20, 24], [0, -74, 34], [-70, -12, 16]];
    plant('bush', 220, 150, {wide: 0.42, d: (x, y, z) => { let d = bush(x, y, z); for (const [a, b, c] of spots) d = Math.min(d, ball(x - a, y - b, z - c, 7)); return d; }, c: (x, y, z, m) => { let k = 1e9; for (const [a, b, c] of spots) k = Math.min(k, ball(x - a, y - b, z - c, 7)); if (k < bush(x, y, z)) { paint(m, '#ffd98a'); m.spec = 0.1; } else { paint(m, '#a5dba0'); m.fuzz = 0.55; m.spec = 0.02; } }}); }
  /* 一丛郁金香 */
  { const T = [[-52, -56, 4, 0], [-22, -84, -8, 1], [10, -66, 14, 2], [40, -88, -4, 0], [62, -52, 10, 1]], C = ['#f58ea4', '#ffd27a', '#c6a5ec'];
    const cup = (x, y, z, t) => egg(x - t[0], y - t[1], z - t[2], 15, 19, 15) + 2.4 * Math.pow(Math.abs(Math.sin(1.5 * Math.atan2(z - t[2], x - t[0]) + 0.6)), 6), stem = (x, y, z, t) => rod(x, y, z, t[0] * 0.5, 4, 0, t[0], t[1] + 12, t[2], 3.6, 3), leaf = (x, y, z, t) => egg((x - t[0] * 0.62) * 0.9 + (y + 24) * 0.25, y + 24, (z - t[2] - 8), 7.5, 30, 5);
    plant('tulip', 190, 140, {wide: 0.34, d: (x, y, z) => { let d = 1e9; for (const t of T) d = Math.min(d, cup(x, y, z, t), stem(x, y, z, t), leaf(x, y, z, t)); return d * 0.85; }, c: (x, y, z, m) => { let b = 1e9; for (const t of T) { const q = cup(x, y, z, t); if (q < b) { b = q; paint(m, C[t[3]]); m.spec = 0.12; m.fuzz = 0.25; } } for (const t of T) { const q = Math.min(stem(x, y, z, t), leaf(x, y, z, t)); if (q < b) { b = q; paint(m, '#7cc793'); m.spec = 0.08; } } }}); }
  /* 路牌：木头杆子，牌子是一条鱼 */
  { const pole = (x, y, z) => rod(x, y, z, 0, 6, 0, 0, -160, 0, 6, 6), fish = (x, y, z) => join(egg(x + 6, y + 128, z - 9, 50, 28, 9), rod(x, y + 128, z - 9, 44, 0, 0, 64, 0, 0, 7, 15) + Math.abs(z - 9) * 0.2, 9);
    plant('sign', 160, 200, {wide: 0.2, d: (x, y, z) => Math.min(pole(x, y, z), fish(x, y, z)) * 0.8, c: (x, y, z, m) => { if (pole(x, y, z) < fish(x, y, z)) paint(m, '#c79a80'); else { paint(m, '#fff3e2'); const q = (x + 6) / 50, r = (y + 128) / 28; if (q * q + r * r > 0.74 && x < 40 || x > 52) paint(m, '#8fb8ec'); if (Math.hypot(x + 34, y + 133) < 5) paint(m, PLUM); if (x > -22 && x < 28 && Math.abs(y + 128) < 3.4 || [-10, 6, 22].some(t => Math.abs(x - t) < 2.6 && Math.abs(y + 128) < 12 - (t + 10) * 0.12)) paint(m, '#8fb8ec'); } m.spec = 0.15; }}); }

  /* ---- 云：棉花 ---- */
  [['cloud1', 300, 150, [[0, -46, 0, 46], [-52, -28, 6, 36], [54, -30, 4, 38], [-94, -14, 4, 24], [98, -14, 0, 26], [-22, -24, 24, 36], [26, -22, 26, 34], [24, -70, -10, 34]]], ['cloud2', 220, 110, [[-8, -30, 0, 34], [-46, -18, 4, 24], [36, -22, 4, 28], [66, -10, 0, 18], [10, -16, 18, 26]]]].forEach(([n, w, h, L]) => piece('cat-' + n, w, h, g => {
    const p = puff(L, 13);
    g.drawImage(toy(w, h, {x: w / 2, y: h - 26, r: w, top: 80, fur: 0.2, ao: 2.6, sky: [0.60, 0.62, 0.72], low: [0.78, 0.56, 0.66], d: (x, y, z) => Math.max(p(x, y, z), y - 14 + 0) - 0 , c: (x, y, z, m) => { paint(m, '#ffffff'); m.fuzz = 0.7; m.spec = 0; }}), 0, 0);
  }, 0.8));

  /* ---- 小圆车，从后面看。轮子单独一张，车身会颠 ---- */
  const CW = 260, CH = 230;
  piece('cat-wheels', CW, CH, g => {
    g.save(); g.translate(130, 206); g.scale(120, 17); g.fillStyle = radial(g, 0, 0, 0, 1, [[0, 'rgba(60,40,75,.55)'], [0.6, 'rgba(60,40,75,.32)'], [1, 'rgba(60,40,75,0)']]); disc(g, 0, 0, 1); g.restore();
    const w = (x, y, z) => { const a = Math.abs(x) - 70; return Math.min(sq(Math.max(sq((y - 0) ** 2 + (z - 10) ** 2) - 20, 0) ** 2 + Math.max(Math.abs(a) - 8, 0) ** 2) - 10, sq(Math.max(sq(y ** 2 + (z - 10) ** 2) - 12, 0) ** 2 + Math.max(Math.abs(a) - 15, 0) ** 2) - 5); };
    g.drawImage(toy(CW, CH, {x: 130, y: 177, r: 130, tilt: 9, d: w, c: (x, y, z, m) => { paint(m, '#5b5166'); m.spec = 0.12; m.sharp = 12; }}), 0, 0);
  }, 0.84);
  piece('cat-car', CW, CH, g => {
    const body = (x, y, z) => egg(x, y - 30, z, 100, 52, 92), low = (x, y, z) => box(x, y - 50, z, 84, 24, 80, 22), cab = (x, y, z) => egg(x, y + 28, z + 14, 74, 58, 72), roof = (x, y, z) => { const a = Math.abs(x); return rod(a, y, z, 38, -70, -10, 52, -100, -10, 17, 4.5); };
    const shell = (x, y, z) => join(join(body(x, y, z), low(x, y, z), 16), cab(x, y, z), 12), lamp = (x, y, z) => ball(Math.abs(x) - 63, y - 20, z - 63, 17), bump = (x, y, z) => rod(Math.abs(x), y, z, 0, 62, 80, 72, 58, 58, 9, 9), pipe = (x, y, z) => Math.max(ball(0, 0, 0, 0) + sq((Math.abs(x) - 40) ** 2 + (y - 75) ** 2) - 7, Math.abs(z - 76) - 16);
    const tail = (x, y, z) => rod(x, y, z, 0, 12, 84, 0, 12, 90, 12, 11), plate = (x, y, z) => box(x, y - 40, z - 88, 27, 11, 5, 4), wing = (x, y, z) => { const a = Math.abs(x) - 78; return egg(a, y - 52, z - 8, 26, 34, 44); };
    const glassy = (x, y, z) => { const e = Math.max(Math.abs(x) / 52, Math.abs(y + 28) / 30); return z > 0 ? Math.pow(Math.pow(Math.abs(x) / 53, 3.2) + Math.pow(Math.abs(y + 26) / 27, 3.2), 1 / 3.2) : 9; };
    const all = (x, y, z) => Math.min(join(shell(x, y, z), wing(x, y, z), 10), roof(x, y, z), lamp(x, y, z), bump(x, y, z), pipe(x, y, z), plate(x, y, z));
    g.drawImage(toy(CW, CH, {x: 130, y: 112, r: 150, tilt: 11, ao: 2, d: (x, y, z) => all(x, y, z) * 0.9, c: (x, y, z, m) => {
      const v = [join(shell(x, y, z), wing(x, y, z), 10), roof(x, y, z), lamp(x, y, z), bump(x, y, z), pipe(x, y, z), plate(x, y, z)], k = v.indexOf(Math.min(...v));
      m.spec = 0.55; m.sharp = 60;
      if (k === 0) {
        paint(m, '#ffe193');
        if (y < 2) blend(m, '#fff4e3', ease(2, -4, y));
        const q = glassy(x, y, z); if (q < 1.14) paint(m, '#fffaf2'); if (q < 1) { paint(m, '#7fa9cf'); blend(m, '#d6eefb', ease(20, -52, y + x * 0.35)); m.spec = 0.9; m.sharp = 90; }
        if (Math.abs(y - 4) < 2.4) paint(m, '#f0a9b4');
      } else if (k === 1) { paint(m, '#fff4e3'); if (z > -6 && Math.hypot((Math.abs(x) - 43) / 8, (y + 80) / 13) < 1) paint(m, '#f9b7c4'); m.spec = 0.2; }
      else if (k === 2) { paint(m, '#fffaf2'); const r = Math.hypot(Math.abs(x) - 63, y - 20); if (r < 12.5) { paint(m, '#ee6a80'); m.spec = 0.9; } }
      else if (k === 3) { paint(m, '#fffaf2'); }
      else if (k === 4) { paint(m, Math.hypot(Math.abs(x) - 40, y - 75) < 4.6 ? '#4a4252' : '#cfd3dc'); }
      else { paint(m, '#ffffff'); const p = (a, b, r) => Math.hypot(x - a, (y - b) * 1.05) < r; if (p(0, 42.5, 4.2) || p(-6.4, 37.5, 2.3) || p(-2.4, 34.6, 2.4) || p(2.4, 34.6, 2.4) || p(6.4, 37.5, 2.3)) paint(m, '#ee8fa6'); m.spec = 0.2; }
    }}), 0, 0);
  }, 0.86);
  /* 刹车灯亮的样子 */
  piece('cat-stop', 90, 90, G0 => G0.drawImage(thin(layer(90, 90, g => { g.fillStyle = radial(g, 45, 45, 0, 44, [[0, 'rgba(255,240,235,1)'], [0.22, 'rgba(255,96,110,.95)'], [0.4, 'rgba(255,80,100,.5)'], [1, 'rgba(255,80,100,0)']]); g.fillRect(0, 0, 90, 90); })), 0, 0), 0.8);

  /* ---- 挡位：一只大肉垫 ---- */
  piece('cat-paw', 230, 216, g => {
    const base = (x, y, z) => join(join(egg(x, y - 22, z, 84, 66, 34), egg(Math.abs(x) - 36, y + 48, z, 31, 38, 28), 20), egg(Math.abs(x) - 78, y + 12, z, 27, 34, 26), 18), pad = (x, y, z) => join(egg(x, y - 24, z - 27, 57, 44, 17), egg(Math.abs(x) - 30, y - 42, z - 25, 28, 22, 14), 14), bean = (x, y, z) => Math.min(egg(Math.abs(x) - 31, y + 53, z - 22, 15, 20, 11), egg((Math.abs(x) - 75) * 0.94 + (y + 18) * 0.34, (y + 18) * 0.94 - (Math.abs(x) - 75) * 0.34, z - 20, 13, 17, 10));
    const c = toy(230, 216, {x: 115, y: 104, r: 130, top: 80, fur: 0.14, ao: 1.8, d: (x, y, z) => Math.min(base(x, y, z), pad(x, y, z), bean(x, y, z)), c: (x, y, z, m) => { const a = base(x, y, z), b = Math.min(pad(x, y, z), bean(x, y, z)); if (a < b) { paint(m, '#fffaf2'); m.fuzz = 0.6; m.spec = 0.02; } else { paint(m, '#f38ba3'); m.spec = 0.42; m.sharp = 26; } }});
    g.drawImage(c, 0, 0);
  }, 0.86);

  /* ---- 指针：左边一条鱼骨，右边一颗星星棒。尖头朝上 ---- */
  piece('cat-fish', 64, 160, g => {
    const snout = (x, y, z) => { const d = Math.max(lens(x, y - 44, 22, 41, 12) + 9, 0); return (sq(d * d + z * z * 1.3) - 9) * 0.8; }, mouth = (x, y, z) => rod(x, y, z, -14, 31, 10, -4, 29, 10, 1.6), eye = (x, y, z) => ball(x - 5, y - 32, z - 8, 4.6);
    const parts = (x, y, z) => { const a = Math.abs(x), skull = Math.max(snout(x, y, z), y - 47), bone = rod(x, y, z, 0, 44, 0, 0, 134, 0, 4.4, 3.8); let rib = 1e9; [[63, 23], [81, 19], [98, 15], [114, 10]].forEach(([b, r]) => { rib = Math.min(rib, rod(a, y, z, 0, b + 5, 0, r, b - 4, 0, 4, 3.4)); }); const fin = Math.min(rod(a, y, z, 0, 132, 0, 15, 149, 0, 5, 6.4), rod(x, y, z, 0, 132, 0, 0, 143, 0, 5, 5)); return cut(cut(Math.min(join(skull, bone, 5), rib, fin), eye(x, y, z), 1), mouth(x, y, z), 1); };
    const c = toy(64, 160, {x: 32, y: 0, r: 170, top: 50, ao: 1.1, light: [-0.4, -0.6, 0.8], d: parts, c: (x, y, z, m) => { paint(m, '#f0607c'); if (eye(x, y, z) < 1 || mouth(x, y, z) < 0.8) paint(m, '#7a2a40'); m.spec = 0.5; m.sharp = 30; }});
    g.drawImage(thin(layer(64, 160, G => drop(G, c, 0, 0, {blur: 7, dy: 4, dx: 3, color: 'rgba(120,50,70,.5)'}))), 0, 0);
  }, 0.9);
  const fiveStar = (x, y, r, deep) => { const a = Math.atan2(x, -y), s = TAU / 5, q = Math.abs(((a % s) + s * 1.5) % s - s / 2), R = sq(x * x + y * y), px = R * Math.sin(q), py = R * Math.cos(q), ax = 0, ay = r, bx = r * deep * Math.sin(s / 2), by = r * deep * Math.cos(s / 2), dx = bx - ax, dy = by - ay, l = sq(dx * dx + dy * dy); return ((px - ax) * -dy + (py - ay) * dx) / l; };
  piece('cat-wand', 74, 160, g => {
    const st = (x, y, z) => { const d = Math.max(fiveStar(x, y - 38, 31, 0.56) + 9, 0); return (sq(d * d + z * z * 1.4) - 10) * 0.8; }, stick = (x, y, z) => rod(x, y, z, 0, 56, -1, 0, 148, -1, 4.6, 5.6);
    const c = toy(74, 160, {x: 37, y: 0, r: 170, top: 50, ao: 1.1, light: [-0.4, -0.6, 0.8], d: (x, y, z) => Math.min(st(x, y, z), stick(x, y, z)), c: (x, y, z, m) => { if (stick(x, y, z) < st(x, y, z)) { paint(m, Math.sin(y * 0.42 + x * 0.3) > 0 ? '#f0708a' : '#fff4ec'); m.spec = 0.4; } else { paint(m, '#ffc94d'); m.spec = 0.5; m.sharp = 26; m.glow = 0.12; } }});
    g.drawImage(thin(layer(74, 160, G => drop(G, c, 0, 0, {blur: 7, dy: 4, dx: 3, color: 'rgba(120,70,50,.5)'}))), 0, 0);
  }, 0.9);
  /* ---- 热气球：猫头，会飘 ---- */
  piece('cat-balloon', 150, 210, g => {
    const bag = (x, y, z) => join(egg(x, y, z, 58, 58, 58), rod(x, y, z, 0, 40, 0, 0, 70, 0, 34, 15), 14), ears = (x, y, z) => { const a = Math.abs(x); return rod(a, y, z, 34, -44, 0, 47, -72, 0, 15, 4); }, basket = (x, y, z) => box(x, y - 112, z, 15, 12, 14, 5), rope = (x, y, z) => { const a = Math.abs(x); return Math.min(rod(a, y, z, 12, 76, 8, 13, 102, 10, 1.3, 1.3)); };
    g.drawImage(toy(150, 210, {x: 75, y: 82, r: 130, tilt: -6, d: (x, y, z) => Math.min(join(bag(x, y, z), ears(x, y, z), 9), basket(x, y, z), rope(x, y, z)), c: (x, y, z, m) => {
      const b = Math.min(basket(x, y, z), rope(x, y, z));
      if (b < join(bag(x, y, z), ears(x, y, z), 9)) { paint(m, y > 99 && y < 104 ? '#e8c39a' : '#c99772'); m.spec = 0.05; return; }
      const s = Math.sin(Math.atan2(x, z) * 6 + 0.5 * Math.PI); paint(m, s > 0 ? '#f9b4c3' : '#fff4e6'); m.fuzz = 0.2; m.spec = 0.22; m.sharp = 18;
      if (z > 0) { if (Math.hypot(Math.abs(x) - 22, y + 2) < 4.4) paint(m, PLUM); if (Math.hypot(x / 1.3, y - 8) < 3.6) paint(m, '#e36a84'); if (Math.abs(Math.hypot(Math.abs(x) - 6.5, y - 13) - 6.5) < 1.5 && y > 13) paint(m, PLUM); if (Math.hypot((Math.abs(x) - 35) / 1.4, y - 11) < 6) blend(m, '#f58ea4', 0.6); }
    }}), 0, 0);
  }, 0.84);
  /* ---- 风车叶片 ---- */
  piece('cat-sail', 150, 150, G0 => { G0.drawImage(thin(layer(150, 150, g => {
    g.translate(75, 75);
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * TAU / 4 + 0.3); g.shadowColor = 'rgba(110,70,90,.35)'; g.shadowBlur = 4; g.shadowOffsetY = 2; g.fillStyle = '#c99a83'; rr(g, -2.2, -70, 4.4, 70, 2); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = linear(g, 0, 0, 19, 0, [[0, '#ffffff'], [1, i % 2 ? '#fbd0d6' : '#ffe9d2']]); rr(g, 2, -69, 18, 50, 5); g.fill(); g.strokeStyle = 'rgba(200,120,130,.55)'; g.lineWidth = 1.6; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(2, -60 + k * 11.5); g.lineTo(20, -60 + k * 11.5); g.stroke(); } g.restore(); }
    g.fillStyle = radial(g, -2, -2, 1, 9, [[0, '#ffd9df'], [1, '#e8748c']]); disc(g, 0, 0, 8);
  })), 0, 0); }, 0.84);
  /* ---- 小东西：星星、爱心、尾气 ---- */
  piece('cat-star', 44, 44, g => g.drawImage(toy(44, 44, {x: 22, y: 23, r: 40, ao: 0.8, light: [-0.4, -0.6, 0.8], d: (x, y, z) => { const d = Math.max(fiveStar(x, y, 19, 0.56) + 6, 0); return (sq(d * d + z * z * 1.4) - 6.6) * 0.8; }, c: (x, y, z, m) => { paint(m, '#ffd257'); m.spec = 0.5; m.glow = 0.25; }}), 0, 0), 0.88);
  piece('cat-heart', 44, 44, g => g.drawImage(toy(44, 44, {x: 22, y: 22, r: 40, ao: 0.8, light: [-0.4, -0.6, 0.8], d: (x, y, z) => join(rod(Math.abs(x), y, z, 0, 9, 0, 7.6, -5, 0, 5, 8.6), 1e3, 1), c: (x, y, z, m) => { paint(m, '#f77f98'); m.spec = 0.5; m.glow = 0.12; }}), 0, 0), 0.88);
  piece('cat-puff', 90, 80, g => g.drawImage(toy(90, 80, {x: 45, y: 44, r: 60, fur: 0.2, sky: [0.62, 0.62, 0.7], low: [0.8, 0.62, 0.68], d: puff([[0, -6, 0, 22], [-20, 2, 2, 15], [20, 3, 0, 16], [4, 10, 8, 16]], 8), c: (x, y, z, m) => { paint(m, '#ffffff'); m.fuzz = 0.7; m.spec = 0; }}), 0, 0), 0.8);

  /* ---- 下面的花边毯子：一格 120 宽，横着接起来 ---- */
  piece('cat-band', 240, 160, g => {
    const wrapx = x => ((x % 120) + 180) % 120 - 60, edge = (x, y) => Math.min(sq(x * x + (y - 62) * (y - 62)) - 58, 62 - y), pad = (x, y, z) => { const u = wrapx(x), d = Math.max(edge(u, y) + 15, 0); return sq(d * d + z * z) - 15; }, cord = (x, y, z) => sq((y - 72) ** 2 + (z - 15) ** 2) - 5 + 0.7 * Math.sin((x + y) * TAU / 12);
    g.drawImage(toy(240, 160, {x: 0, y: 0, r: 200, top: 60, ao: 2, low: [0.6, 0.46, 0.46], d: (x, y, z) => Math.min(pad(x, y, z), cord(x, y, z)) * 0.9, c: (x, y, z, m) => {
      if (cord(x, y, z) < pad(x, y, z)) { paint(m, '#f7a5b6'); m.spec = 0.1; m.fuzz = 0.3; return; }
      paint(m, '#fff1e6'); m.fuzz = 0.5; m.spec = 0.02; m.glow = 0.16;
      const u = wrapx(x), q = Math.floor(x / 120 + 0.5) & 1; if (y < 66) { const e = edge(u, y); if (e > -8) blend(m, '#f9b4c3', 0.9);
        const hit = q ? join(rod(Math.abs(u), y, 0, 0, 47, 0, 9, 32, 0, 4, 9), 99, 1) : Math.min(egg(u, y - 43, 0, 11, 8.5, 9), egg(Math.abs(u) - 6, y - 28, 0, 4.2, 5.6, 5), egg(Math.abs(u) - 14, y - 35, 0, 3.8, 5, 5)); if (hit < 0) blend(m, q ? '#a9dfcb' : '#f9b4c3', 0.95); }
    }}), 0, 0);
    /* 缝线 */
    g.lineCap = 'round'; for (let i = 0; i < 2; i++) for (let k = 0; k < 9; k++) { const a = Math.PI + (k + 0.5) / 9 * Math.PI; if (k === 0 || k === 8) continue; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2.6; g.beginPath(); g.arc(i * 120, 62, 49, a - 0.09, a + 0.09); g.stroke(); if (!i) { g.beginPath(); g.arc(240, 62, 49, a - 0.09, a + 0.09); g.stroke(); } }
  }, 0.84);
  /* ---- 上面挂着的名牌：软垫，两只小耳朵，两根带子 ---- */
  piece('cat-name', 520, 156, g => {
    const plate = (x, y, z) => { const u = Math.max(Math.abs(x) - 206, 0), v = Math.max(Math.abs(y) - 20, 0), q = Math.max(sq(u * u + v * v) - 15, 0); return sq(q * q + z * z) - 13; }, trim = (x, y, z) => { const u = Math.max(Math.abs(x) - 206, 0), v = Math.max(Math.abs(y) - 20, 0), e = sq(u * u + v * v) - 27; return sq(e * e + (z - 3) * (z - 3)) - 5.5; }, strap = (x, y, z) => box(Math.abs(x) - 120, y + 72, z + 6, 7, 40, 2, 1.5);
    const c = toy(520, 156, {x: 260, y: 96, r: 300, top: 60, fur: 0.12, ao: 1.8, d: (x, y, z) => Math.min(plate(x, y, z), trim(x, y, z), strap(x, y, z)) * 0.9, c: (x, y, z, m) => { const v = [plate(x, y, z), trim(x, y, z), strap(x, y, z)], k = v.indexOf(Math.min(...v)); paint(m, ['#fff5e8', '#f9b4c3', '#a9dfcb'][k]); m.fuzz = 0.5; m.spec = 0.03; if (k === 0) m.glow = 0.16; }});
    const e = ear(76, 84, 0.68, '#f9b4c3', '#ffd9d6', {x: 36, y: 42});
    [-1, 1].forEach(s => { g.save(); g.translate(260 + s * 178, 56); g.rotate(s * 0.34); g.drawImage(e, -38, -56); g.restore(); });
    g.drawImage(c, 0, 0);
    g.save(); g.translate(260, 96); g.setLineDash([9, 8]); g.lineCap = 'round'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(238,143,166,.75)'; rr(g, -222, -36, 444, 72, 34); g.stroke(); g.restore();
  }, 0.84);
  /* 右边表中间放车速的圆片 */
  piece('cat-hub', 270, 270, g => {
    const plate = (x, y, z) => coin(x, y, z, 116, 9, 8), rim = (x, y, z) => hoop(x, y, z - 5, 116, 7.5);
    const c = toy(270, 270, {x: 135, y: 132, r: 150, top: 40, ao: 1.8, d: (x, y, z) => Math.min(plate(x, y, z), rim(x, y, z)), c: (x, y, z, m) => { if (rim(x, y, z) < plate(x, y, z)) { paint(m, '#bfe9da'); m.spec = 0.4; m.sharp = 30; } else { paint(m, '#fffaf3'); m.spec = 0; m.glow = 0.2; } }});
    g.drawImage(c, 0, 0);
  }, 0.84);

  /* ---- 天和草地 ---- */
  piece('cat-bg', 2800, 1000, (g, w, h) => {
    const n = noise(3), HY = 430;
    g.fillStyle = linear(g, 0, 0, 0, HY, [[0, '#a5d6f3'], [0.45, '#d6eefa'], [0.72, '#fff4ee'], [1, '#ffe2dc']]); g.fillRect(0, 0, w, HY + 2);
    /* 暖光从中间的山后头透出来 */
    g.fillStyle = radial(g, X, HY - 30, 20, 640, [[0, 'rgba(255,248,220,.95)'], [0.35, 'rgba(255,240,222,.5)'], [1, 'rgba(255,232,226,0)']]); g.fillRect(0, 0, w, HY);
    /* 淡淡的彩虹 */
    const bow = layer(w, HY, G => { ['#f8a9b6', '#fbc9a0', '#fbe9a4', '#b4e4bd', '#a9d4f3', '#cdb9ee'].forEach((c, i) => { G.strokeStyle = c; G.lineWidth = 17; G.beginPath(); G.arc(X, HY + 60, 352 - i * 16.5, Math.PI, TAU); G.stroke(); }); });
    g.save(); g.globalAlpha = 0.5; g.filter = 'blur(2.5px)'; g.drawImage(bow, 0, 0); g.restore();
    /* 天边的云堆 */
    const r = rng(9), bank = layer(w, HY + 40, G => { for (let i = 0; i < 150; i++) { const x = r() * w, k = 0.5 + 0.5 * n(x / 260, 4), y = HY - 40 - r() * 120 * k, q = 26 + r() * 46 * k; G.fillStyle = radial(G, x - q * 0.3, y - q * 0.4, 0, q, [[0, 'rgba(255,255,255,.75)'], [0.7, 'rgba(255,240,243,.5)'], [1, 'rgba(255,236,240,0)']]); disc(G, x, y, q); } });
    g.save(); g.globalAlpha = 0.7; g.filter = 'blur(5px)'; g.drawImage(bank, 0, 0); g.restore();
    /* 左边远处的太阳 */
    g.fillStyle = radial(g, X - 985, 104, 10, 330, [[0, 'rgba(255,240,190,1)'], [0.2, 'rgba(255,236,180,.75)'], [1, 'rgba(255,240,210,0)']]); g.fillRect(0, 0, 900, HY);
    g.drawImage(toy(170, 170, {r: 90, key: [1.15, 1.05, 0.9], d: (x, y, z) => ball(x, y, z, 62), c: (x, y, z, m) => { paint(m, '#ffdf86'); m.fuzz = 0.6; m.spec = 0.05; m.glow = 0.35; if (z > 0) { if (Math.abs(Math.hypot(Math.abs(x) - 21, y - 2) - 8) < 1.7 && y > 2) paint(m, '#b8783f'); if (Math.abs(Math.hypot(x, y - 14) - 7) < 1.7 && y > 14) paint(m, '#b8783f'); if (Math.hypot((Math.abs(x) - 35) / 1.4, y - 16) < 6) blend(m, '#f79a8c', 0.7); } }}), X - 985 - 85, 104 - 85);
    /* 草地：近处深一点 */
    g.fillStyle = linear(g, 0, HY, 0, h, [[0, '#c5eab4'], [0.3, '#b2e1a8'], [1, '#8fd09c']]); g.fillRect(0, HY, w, h - HY);
    g.fillStyle = radial(g, X, HY + 60, 40, 1100, [[0, 'rgba(255,250,214,.5)'], [1, 'rgba(255,250,214,0)']]); g.fillRect(0, HY, w, h - HY);
    /* 一层水彩一样的深浅 */
    const wash = px(700, 250, (x, y, o) => { const v = 128 + 46 * n(x / 60, y / 34, 3); o[0] = o[1] = o[2] = v; o[3] = 255; });
    g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.5; g.imageSmoothingQuality = 'high'; g.drawImage(wash, 0, 0, w, h); g.restore();
  }, 0.8);

  /* ---- 宽屏两翼：毯子上趴着一只睡觉的，坐着一只看毛线球的 ---- */
  const stripe = (v, a, b) => ease(a, b, Math.sin(v));
  /** 猫耳朵：根在 (x, y)，歪 t 度，大小 k；pink 里面那块粉的（小于 0 就是） */
  const pin = (x, y, z, t, k) => { const c = Math.cos(t), s = Math.sin(t), u = x * c + y * s, v = y * c - x * s, a = lens(u / k, (v + 20 * k) / k - 34 + 20, 44, 91, 16) * k, d = Math.max(a + 22 * k, 0); return (sq(d * d + z * z * 1.6) - 22 * k) * 0.72; };
  const pink = (x, y, t, k) => { const c = Math.cos(t), s = Math.sin(t); return lens((x * c + y * s) / k, (y * c - x * s) / k - 14, 44, 91, 16) + 13; };
  piece('cat-nap', 330, 200, g => {
    const curl = Array.from({length: 13}, (_, i) => { const a = (-18 + i * 15.5) * RAD; return [Math.cos(a) * 116 + 4, -26 + Math.sin(a) * 6, Math.sin(a) * 74 + 6]; });
    const back = (x, y, z) => join(egg(x - 16, y + 58, z, 116, 62, 76), egg(x - 66, y + 46, z - 8, 62, 50, 62), 24), tail = (x, y, z) => { let d = 1e9; for (let i = 0; i < 12; i++) { const a = curl[i], b = curl[i + 1]; d = Math.min(d, rod(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], 19 - i * 0.5, 18.5 - i * 0.5)); } return d; };
    const face = (x, y, z) => { const u = x + 74, v = y + 62, w = z - 46, a = Math.abs(u); return join(join(egg(u, v, w, 60, 47, 44), egg(a - 24, v - 14, w - 12, 32, 25, 27), 20), pin(a - 36, v + 30, w, 0.42, 0.52), 7); };
    g.drawImage(toy(330, 200, {x: 158, y: 182, r: 240, top: 170, tilt: 14, fur: 0.15, ao: 2.2, reach: 60, d: (x, y, z) => Math.min(back(x, y, z), tail(x, y, z), face(x, y, z)), c: (x, y, z, m) => {
      const a = back(x, y, z), b = tail(x, y, z), f = face(x, y, z); m.fuzz = 0.6; m.spec = 0.02;
      if (f < a && f < b) {
        const u = x + 74, v = y + 62, q = Math.abs(u); paint(m, '#cdbfe0'); blend(m, '#fff7ee', ease(1.05, 0.8, Math.hypot(u / 40, (v - 16) / 30)));
        if (v < -14 && z > 60) blend(m, '#a593c4', 0.8 * stripe(u * 0.34 + 1.57, 0.5, 0.75) * ease(24, 12, q)); if (v < -26 && z > 44 && pink(q - 36, v + 30, 0.42, 0.52) < 0) paint(m, '#f9b7c4');
        if (z > 60) { const e = Math.hypot(q - 24, v - 1); if (Math.abs(e - 9) < 2 && v > 2) paint(m, PLUM); if (Math.hypot(u / 1.3, v - 12) < 4) paint(m, '#e97a92'); if (Math.abs(Math.hypot(q - 5.5, v - 17) - 5.5) < 1.5 && v > 17) paint(m, PLUM); blend(m, BLUSH, 0.55 * ease(1, 0.3, Math.hypot((q - 40) / 13, (v - 14) / 8))); }
      } else { paint(m, '#cdbfe0'); const s = b < a ? Math.atan2(z - 6, x - 4) * 9 : x * 0.13 + y * 0.03; blend(m, '#a593c4', 0.85 * stripe(s, 0.45, 0.7) * (b < a ? 1 : ease(-34, -70, y))); if (b < a && x < -92) paint(m, '#fff7ee'); }
    }}), 0, 0);
  }, 0.82);
  piece('cat-kit', 220, 290, g => {
    const body = (x, y, z) => join(egg(x, y + 62, z, 64, 70, 54), egg(Math.abs(x) - 40, y + 26, z - 6, 40, 34, 46), 18), legs = (x, y, z) => { const a = Math.abs(x); return join(rod(a, y, z, 19, -80, 40, 21, -14, 54, 17, 15), egg(a - 22, y + 11, z - 62, 19, 13, 20), 8); };
    const skull = (x, y, z) => { const u = x + 4, v = y + 164, w = z - 12, a = Math.abs(u); return join(join(egg(u, v, w, 74, 58, 56), egg(a - 32, v - 17, w - 14, 38, 30, 34), 26), pin(a - 44, v + 36, w, 0.4, 0.7), 9); }, collar = (x, y, z) => { const p = sq(x * x + (z - 8) * (z - 8)) - 45; return sq(p * p + (y + 111) * (y + 111)) - 6; }, bell = (x, y, z) => ball(x + 2, y + 98, z - 58, 11);
    g.drawImage(toy(220, 290, {x: 112, y: 272, r: 300, top: 130, tilt: 6, fur: 0.15, ao: 2.2, reach: 60, d: (x, y, z) => Math.min(join(body(x, y, z), legs(x, y, z), 10), skull(x, y, z), collar(x, y, z), bell(x, y, z)), c: (x, y, z, m) => {
      const a = join(body(x, y, z), legs(x, y, z), 10), f = skull(x, y, z), c = collar(x, y, z), b = bell(x, y, z), k = Math.min(a, f, c, b); m.fuzz = 0.6; m.spec = 0.02;
      if (k === c) { paint(m, '#f58fa9'); m.fuzz = 0.1; m.spec = 0.2; } else if (k === b) { paint(m, Math.abs(y + 95) < 1.6 ? '#a9742c' : '#ffd05c'); m.fuzz = 0; m.spec = 0.8; }
      else if (k === f) {
        const u = x + 4, v = y + 164, q = Math.abs(u); paint(m, '#b9cbe8'); blend(m, '#fff7ec', ease(1.05, 0.8, Math.hypot(u / 46, (v - 22) / 34)));
        if (v < -14 && z > 30) blend(m, '#86a0cc', 0.85 * stripe(u * 0.27 + 1.57, 0.5, 0.75) * ease(32, 18, q)); if (v < -34 && z > 10 && pink(q - 44, v + 36, 0.4, 0.7) < 0) paint(m, '#f9b7c4');
        if (z > 30) { const e = Math.hypot((q - 30) / 1, (v - 3) / 1.15), g2 = Math.hypot(u - (u > 0 ? 24 : -35), v + 4); if (e < 12.5) { paint(m, '#4a2a38'); m.fuzz = 0; m.spec = 0.6; if (g2 < 4.4) { paint(m, '#ffffff'); m.glow = 0.4; } } if (Math.hypot(u / 1.3, v - 16) < 4.6) paint(m, '#e97a92'); if (Math.abs(Math.hypot(q - 7, v - 21) - 7) < 1.7 && v > 21) paint(m, PLUM); blend(m, BLUSH, 0.6 * ease(1, 0.3, Math.hypot((q - 52) / 14, (v - 19) / 9))); }
      } else { paint(m, '#b9cbe8'); blend(m, '#fff7ec', Math.max(ease(1.05, 0.8, Math.hypot(x / 30, (y + 74) / 44)) * (z > 0 ? 1 : 0), ease(-34, -22, y) * (z > 30 && Math.abs(x) < 44 ? 1 : 0))); if (Math.abs(x) > 34) blend(m, '#86a0cc', 0.8 * stripe(y * 0.16 + Math.abs(x) * 0.05, 0.5, 0.75)); }
    }}), 0, 0);
  }, 0.82);
  piece('cat-tail', 130, 170, g => {
    const P = Array.from({length: 12}, (_, i) => { const t = i / 11; return [14 + 66 * Math.sin(t * 2.5), -132 * t, 0]; });
    g.drawImage(toy(130, 170, {x: 14, y: 152, r: 170, top: 60, fur: 0.15, d: (x, y, z) => { let d = 1e9; for (let i = 0; i < 11; i++) d = Math.min(d, rod(x, y, z, ...P[i], ...P[i + 1], 13 + i * 0.25, 13.25 + i * 0.25)); return d; }, c: (x, y, z, m) => { paint(m, '#b9cbe8'); blend(m, '#86a0cc', 0.85 * stripe(y * 0.17, 0.4, 0.7)); if (y < -112) paint(m, '#fff7ec'); m.fuzz = 0.6; m.spec = 0.02; }}), 0, 0);
  }, 0.82);
  piece('cat-yarn', 120, 120, g => {
    const turns = [[0.3, 0.9, 0.3], [0.95, 0.1, 0.3], [-0.55, 0.62, 0.56], [0.55, 0.6, 0.58]].map(v => norm(...v)), pick = (x, y, z) => { const q = 0.09, s = Math.sin(x * q + 1.1) + Math.sin(y * q * 1.2 + 2.3); return s > 0.75 ? 0 : s > 0 ? 1 : s > -0.8 ? 2 : 3; }, ridge = (x, y, z) => { const t = turns[pick(x, y, z)]; return Math.abs(Math.sin((x * t[0] + y * t[1] + z * t[2]) * 0.42)); };
    g.drawImage(toy(120, 120, {r: 70, d: (x, y, z) => (ball(x, y, z, 50) - 2.4 * ridge(x, y, z)) * 0.7, c: (x, y, z, m) => { paint(m, '#f79db3'); blend(m, '#e2708f', 1 - ease(0, 0.5, ridge(x, y, z))); m.fuzz = 0.5; m.spec = 0.03; }}), 0, 0);
  }, 0.82);
})();
