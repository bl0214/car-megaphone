/* 星夜：大月亮、云海、浮在天上的小岛、一片会倒影的湖。小东西还是用 cat.js 里那套小三维（window.CLAY） */
(() => {
  const X = 1400, SEA = 742, MOON = 262, {S3, toy, paint, blend, thin} = window.CLAY, {ball, egg, box, rod, hoop, can, coin, join, cut} = S3, sq = Math.sqrt;
  /* 夜里的光：左上方月光发蓝，底下云海反上来一点粉 */
  const NIGHT = {light: [-0.5, -0.78, 0.5], key: [0.92, 0.88, 1.12], sky: [0.36, 0.33, 0.66], low: [0.66, 0.3, 0.52], wrap: [0.42, 0.4, 0.5], ao: 1.8};
  const night = (w, h, o) => toy(w, h, Object.assign({}, NIGHT, o));

  /* ---- 云：一堆圆连成高低，再按朝向上色 ---- */
  /** B 是一个个圆 [x, y, r]；tones 从背光到受光；o.sun 光从哪来，o.base 从哪一行起慢慢化进 o.mist 的颜色 */
  function clouds(w, h, B, tones, o = {}) {
    const z = new Float32Array(w * h).fill(-1), n = noise(o.seed || 5), col = ramp(tones), L = norm(...(o.sun || [-0.3, -0.85, 0.42])), out = [0, 0, 0], q = o.soft || 16;
    for (const [cx, cy, r] of B) for (let y = Math.max(0, cy - r - 6 | 0); y < Math.min(h, cy + r + 6); y++) for (let x = Math.max(0, cx - r - 6 | 0); x < Math.min(w, cx + r + 6); x++) {
      const u = x - cx + n(x / 44, y / 44, 2) * r * 0.12, v = y - cy + n(x / 44 + 40, y / 44, 2) * r * 0.12, k = r * r - u * u - v * v; if (k <= 0) continue;
      const i = y * w + x, a = sq(k) + r * 0.2, b = z[i]; if (b < 0) { z[i] = a; continue; } const t = Math.max(q - Math.abs(a - b), 0) / q; z[i] = Math.max(a, b) + t * t * q * 0.25;
    }
    const s = smear(z, w, h, 2), wide = smear(z, w, h, 14);
    return px(w, h, (x, y, c) => {
      const i = y * w + x; if (z[i] < 0) { c[3] = 0; return; }
      const l = s[i - (x ? 1 : 0)], r = s[i + (x < w - 1 ? 1 : 0)], u = y ? s[i - w] : s[i], d = y < h - 1 ? s[i + w] : s[i]; let nx = (l - r) * 0.5, ny = (u - d) * 0.5; const k = 1 / sq(nx * nx + ny * ny + 1); nx *= k; ny *= k;
      const edge = Math.min(1, z[i] / 9), lit = nx * L[0] + ny * L[1] + k * L[2], crease = clamp((wide[i] - z[i]) / 40, 0, 0.3);
      col(clamp(0.4 + lit * 0.56 - crease + (1 - k) * 0.1), out);
      const m = o.mist ? ease(o.base, h, y) : 0; c[0] = mix(out[0], m ? o.mist[0] : 0, m); c[1] = mix(out[1], m ? o.mist[1] : 0, m); c[2] = mix(out[2], m ? o.mist[2] : 0, m); c[3] = 255 * edge * (o.fade ? 1 - ease(o.fade, h, y) : 1);
    });
  }
  /** 一朵云的圆：大圆周围再长小圆 */
  function heap(r, x, y, w, h) {
    const B = [], n = Math.max(3, Math.round(w / (h * 0.42)));
    for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, q = h * (0.24 + 0.3 * (1 - u * u) * (0.65 + r() * 0.6)), cx = x + u * (w / 2 - q * 0.8), cy = y - q * 0.45 - (1 - u * u) * h * 0.26 * r(); B.push([cx, cy, q]); for (let j = 0; j < 4; j++) { const a = -Math.PI * (0.08 + 0.84 * (j + r() * 0.8) / 4), p = q * (0.34 + r() * 0.3); B.push([cx + Math.cos(a) * q * 0.78, cy + Math.sin(a) * q * 0.78, p]); } }
    return B;
  }

  /* ---- 天上：月亮、星星、远处的云海 ---- */
  function heaven(g, w, h, moon) {
    const n = noise(21), r = rng(8);
    g.fillStyle = linear(g, 0, 0, 0, SEA, [[0, '#0b0c36'], [0.26, '#1c1a62'], [0.5, '#42288f'], [0.7, '#7c3fae'], [0.86, '#c961b6'], [1, '#ff9dbd']]); g.fillRect(0, 0, w, h);
    /* 一条淡淡的银河和几团星云：小图画好再放大，本来就是糊的 */
    const fog = px(350, 100, (x, y, c) => { const X8 = x * 8, Y8 = y * 8, d = (Y8 - 330 + (X8 - 1400) * 0.17) / 170, k = Math.exp(-d * d) * (0.5 + 0.7 * n(X8 / 330, Y8 / 190, 3)), t = clamp(0.5 + n(X8 / 420 + 9, Y8 / 300, 2)); c[0] = mix(110, 255, t); c[1] = mix(140, 120, t); c[2] = 255; c[3] = 255 * clamp(k * 0.42) * ease(100, 62, y); });
    g.save(); g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'screen'; g.drawImage(fog, 0, 0, w, 800); g.restore();
    for (let i = 0; i < 420; i++) { const x = r() * w, y = Math.pow(r(), 1.35) * 560, k = r(), s = 0.6 + k * k * 1.7; g.fillStyle = rgba(['#ffffff', '#cfe4ff', '#ffd6ee'][r() * 3 | 0], (0.35 + 0.6 * r()) * (1 - y / 700)); disc(g, x, y, s); }
    /* 月亮 */
    const R = 138, cx = X, cy = MOON;
    if (moon) {
    g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = radial(g, cx, cy, R * 0.9, 620, [[0, 'rgba(255,214,240,.62)'], [0.16, 'rgba(226,170,240,.36)'], [0.45, 'rgba(150,120,235,.17)'], [1, 'rgba(90,70,200,0)']]); g.fillRect(0, 0, w, SEA); g.restore();
    const m = noise(4), pits = [[-52, -48, 27], [38, -70, 17], [-14, -8, 13], [58, 6, 22], [-70, 28, 14], [6, 52, 30], [-34, 78, 13], [74, 58, 11], [20, -26, 8], [-88, -18, 8], [92, -30, 9]];
    const face = px(R * 2 + 4, R * 2 + 4, (x, y, c) => {
      const u = (x - R - 2) / R, v = (y - R - 2) / R, q = u * u + v * v; if (q > 1.02) { c[3] = 0; return; }
      const z = sq(Math.max(0, 1 - q)); let k = 0.9 + 0.1 * (-u * 0.5 - v * 0.62 + z * 0.6) + m(u * 2.2, v * 2.2, 3) * 0.075;
      for (const [a, b, s] of pits) { const d = Math.hypot(u * R - a, v * R - b) / s; if (d < 1.4) { k -= 0.1 * ease(1.06, 0.5, d + m(u * 6, v * 6) * 0.1); k += 0.05 * ease(0.74, 1, d) * ease(1.4, 1, d) * clamp(0.4 + (v * R - b) / s); } }
      const t = clamp((k - 0.66) / 0.36); c[0] = mix(214, 255, t); c[1] = mix(172, 250, t * t); c[2] = mix(232, 236, t); c[3] = 255 * ease(1.012, 0.985, q);
    });
    g.drawImage(face, cx - R - 2, cy - R - 2);
    }
    /* 云海：远的亮、近的深 */
    const bank = (y0, hh, count, tones, seed, gap, o) => { const q = rng(seed), B = []; for (let i = 0; i < count; i++) { const x = (i + 0.5 + (q() - 0.5) * 0.7) / count * w, far = Math.abs(x - X) / 1400, k = gap ? ease(gap, gap + 0.28, far) : 1; const s = hh * (0.42 + 0.58 * q()) * (0.3 + 0.7 * k); B.push(...heap(q, x, y0, s * (2.1 + q()), s)); } return clouds(w, SEA + 30, B, tones, Object.assign({seed, base: SEA - 70}, o)); };
    g.drawImage(bank(SEA - 26, 130, 17, [[0, '#8a49b0'], [0.35, '#c266bd'], [0.62, '#f290c0'], [0.85, '#ffc3cf'], [1, '#fff0e6']], 3, 0, {mist: [255, 168, 196], sun: [0, -0.9, 0.35]}), 0, 0);
    g.fillStyle = linear(g, 0, SEA - 150, 0, SEA, [[0, 'rgba(255,170,205,0)'], [1, 'rgba(255,186,206,.55)']]); g.fillRect(0, SEA - 150, w, 150);
    g.drawImage(bank(SEA + 4, 235, 13, [[0, '#3c2684'], [0.32, '#6a3aa8'], [0.58, '#a955bd'], [0.8, '#e884c4'], [1, '#ffd3dc']], 14, 0.26, {mist: [226, 122, 190], sun: [0, -0.86, 0.45]}), 0, 0);
  }
  /** 湖：把天上的倒过来压扁，一行行错开，再压暗 */
  function lake(g, w, h, top) {
    const H = h - SEA, n = noise(33), r = rng(6), up = layer(w, H, G => { G.translate(0, H); G.scale(1, -1); G.drawImage(top, 0, SEA - H / 0.6, w, H / 0.6, 0, 0, w, H); });
    for (let y = 0; y < H; y++) { const k = y / H, dx = Math.sin(y * 0.9 / (0.4 + k * 2.4)) * (1 + k * 9) + n(3, y / (3 + k * 9)) * (3 + 16 * k); g.drawImage(up, 0, y, w, 1, dx, SEA + y, w, 1); if (dx > 0) g.drawImage(up, 0, y, 24, 1, 0, SEA + y, dx + 1, 1); else g.drawImage(up, w - 24, y, 24, 1, w + dx - 1, SEA + y, -dx + 2, 1); }
    g.fillStyle = linear(g, 0, SEA, 0, h, [[0, 'rgba(110,60,170,.12)'], [0.3, 'rgba(54,34,130,.45)'], [1, 'rgba(12,12,58,.86)']]); g.fillRect(0, SEA, w, H);
    g.fillStyle = linear(g, 0, SEA - 3, 0, SEA + 9, [[0, 'rgba(255,232,240,0)'], [0.4, 'rgba(255,232,240,.75)'], [1, 'rgba(255,220,240,0)']]); g.fillRect(0, SEA - 3, w, 12);
    /* 水纹和月光 */
    g.save(); g.globalCompositeOperation = 'screen';
    for (let i = 0; i < 260; i++) { const y = Math.pow(r(), 1.3) * H, k = y / H, x = r() * w, l = (18 + r() * 90) * (0.35 + k); g.fillStyle = `rgba(190,160,255,${0.05 + r() * 0.1})`; g.beginPath(); g.ellipse(x, SEA + y, l, 0.8 + k * 1.7, 0, 0, TAU); g.fill(); }
    for (let i = 0; i < 230; i++) { const y = 4 + r() * (H - 6), k = y / H, s = 26 + 105 * k, x = X + (r() + r() - 1) * s, l = (5 + r() * 34) * (0.4 + k); g.fillStyle = `rgba(255,${222 + r() * 30 | 0},${226 + r() * 20 | 0},${(0.16 + r() * 0.4) * (1 - 0.45 * k)})`; g.beginPath(); g.ellipse(x, SEA + y, l, 0.9 + k * 1.8, 0, 0, TAU); g.fill(); }
    g.restore();
  }
  /* ---- 会亮的窗户：离窗越近墙越暖 ---- */
  const lamp = (m, d, reach, k) => { const t = clamp(1 - d / reach); if (t > 0) { blend(m, '#ffb46a', t * 0.55 * k); m.glow += t * t * 0.9 * k; } };

  /* ---- 浮岛：上面平、下面是倒挂的石头 ---- */
  const crag = noise(61);
  /** r 半径，h 往下多深；返回 {d, c}，y=0 是草地面 */
  function islet(r, h, seed, flat = 0.62) {
    const n = noise(seed), wob = (x, z) => r * (1 + 0.1 * n(Math.atan2(z, x) * 1.3 + 9, seed));
    const top = (x, y, z) => { const R = wob(x, z), q = sq(x * x + z * z / flat / flat) / R, side = (q - 1) * R * 0.62, up = Math.abs(y - 10) - 13 + 8.5 * Math.min(q * q, 2), low2 = y > 10 && side < 14 && up < 14 ? 5.5 * n(x / 8 + 3, z / 8) + 3 * n(x / 3.4, z / 3.4 + 7) + 2 : 0; return -join(-side, -(up - low2) * 0.8, 9); };
    const root = (x, y, z) => { if (y < -8) return -y; const t = clamp(y / h), R = wob(x, z) * 0.93 * Math.pow(1 - t, 0.56) * (1 + 0.17 * n(x / 46 + 5, z / 46 + y / 60) * ease(0, 0.3, t)), q = sq(x * x + z * z / flat / flat), e = (q - R) * 0.55; return Math.max(e > 12 ? e - 5 : e + crag(x / 19, y / 13 + z / 23) * 4.2 * ease(0, 0.16, t), 9 - y, y - h); };
    return {top, root, d: (x, y, z) => { if (y < -16) return -y - 6; const a = top(x, y, z); return y > 40 ? Math.min(a, root(x, y, z)) : a < 0.05 ? a : Math.min(a, root(x, y, z)); }, c: (x, y, z, m) => {
      if (top(x, y, z) < root(x, y, z)) {
        paint(m, '#43bfa8'); blend(m, '#9df0b8', 0.5 + 0.5 * n(x / 30, z / 20)); if (y > 4) blend(m, '#1c6f8a', ease(4, 20, y)); m.fuzz = 0.5; m.spec = 0.03;
        if (y < 4) { const i = Math.round(x / 9), j = Math.round(z / 11), k = crag(i * 7.31, j * 5.77), u = x - i * 9 - k * 3, v = z - j * 11; if (k > 0.24 && u * u + v * v * 0.5 < 3.4) { paint(m, k > 0.5 ? '#fff6d0' : '#ff9ad2'); m.glow = 0.55; } }
      } else { paint(m, '#8f78d8'); blend(m, '#5a43ac', ease(0.1, 0.9, y / h)); blend(m, '#c9a8f0', clamp(crag(x / 19, y / 13 + z / 23)) * 0.6); blend(m, '#3a7f9a', ease(26, 6, y) * 0.5); m.spec = 0.08; m.fuzz = 0.2; }
    }};
  }
  /** 小房子：b 是朝人的墙多宽。roof 屋顶颜色 */
  function cottage(cx, cy, cz, b, roof, turn) {
    const c = Math.cos(turn), s = Math.sin(turn), to = (x, z) => [(x - cx) * c - (z - cz) * s, (x - cx) * s + (z - cz) * c], H = b * 0.86, D = b * 0.8, wall = (x, y, z) => box(x, y - cy + H, z, b, H, D, 2.5), hat = (x, y, z) => Math.max((Math.abs(x) * 0.92 + (y - cy + H * 2 + b * 1.02)  * -1) / 1.36, Math.abs(z) - D - 5, y - cy + H * 1.86 - 2), pot = (x, y, z) => box(x - b * 0.5, y - cy + H * 2 + b * 0.5, z + D * 0.3, 4.2, b * 0.42, 4.2, 1.5);
    const win = (x, y) => { const u = Math.abs(x) - b * 0.48, v = y - cy + H * 1.12; return Math.max(Math.abs(u) - b * 0.2, Math.abs(v) - b * 0.24); }, door = (x, y) => { const v = y - cy + H * 0.5; return Math.max(Math.abs(x) - b * 0.18, v < 0 ? Math.hypot(x, v) - b * 0.18 : -1); }, gable = (x, y) => Math.hypot(x, y - cy + H * 2 + b * 0.24) - b * 0.17;
    return {b: [cx, cy - b * 1.35, cz, b * 1.9], d: (x, y, z) => { const [X, Z] = to(x, z); return Math.min(wall(X, y, Z), hat(X, y, Z), pot(X, y, Z)); }, c: (x, y, z, m, n) => {
      const [X, Z] = to(x, z), a = wall(X, y, Z), h = hat(X, y, Z), nz = n[0] * s + n[2] * c;
      if (pot(X, y, Z) < 0.3) { paint(m, '#c79adf'); return; }
      if (h < a && !(nz > 0.8 && Z > D && Z < D + 5.4 && Math.abs(X) * 0.92 < (y - cy + H * 2 + b * 0.8))) { paint(m, roof); blend(m, '#ffffff', 0.12 * (Math.sin((y - cy) * 1.1) > 0.2 ? 1 : 0)); m.spec = 0.12; m.fuzz = 0.2; return; }
      paint(m, '#ffe9e2'); m.spec = 0.04;
      if (nz > 0.7) { const w = win(X, y), g = gable(X, y), o = door(X, y); if (w < 0 && y < cy - H * 0.7) { paint(m, Math.abs(Math.abs(X) - b * 0.48) < 0.9 || Math.abs(y - cy + H * 1.12) < 0.9 ? '#c9765a' : '#ffd978'); m.glow = 1.5; return; } if (g < 0) { paint(m, '#ffe08a'); m.glow = 1.6; return; } if (o < 0) { paint(m, '#a9567f'); m.glow = 0.12; return; } lamp(m, Math.min(Math.max(w, 0), Math.max(g, 0)), b * 0.5, 0.8); }
      else { const v = Math.max(Math.abs(Z) - D * 0.34, Math.abs(y - cy + H * 1.12) - b * 0.24); if (Math.abs(n[1]) < 0.4 && v < 0) { paint(m, '#ffd978'); m.glow = 1.5; } else lamp(m, Math.max(v, 0), b * 0.5, 0.7); }
    }};
  }
  /** 圆圆的树 */
  function round(cx, cy, cz, r, A, Bc, seed) {
    const q = rng(seed), B = [[0, 0, 0, r * 0.78]]; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; B.push([Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.5 + (q() - 0.5) * r * 0.3, (q() - 0.2) * r * 0.6, r * (0.34 + q() * 0.16)]); }
    const cap = (x, y, z) => { x -= cx; y -= cy - r * 1.9; z -= cz; const far = ball(x, y, z, r * 1.25); if (far > 20) return far; let d = 1e9; for (const b of B) d = join(d, ball(x - b[0], y - b[1], z - b[2], b[3]), r * 0.16); return d; }, leg = (x, y, z) => rod(x, y, z, cx, cy + 3, cz, cx + 1, cy - r * 1.5, cz, r * 0.17, r * 0.1);
    return {b: [cx, cy - r * 1.5, cz, r * 1.75], d: (x, y, z) => Math.min(cap(x, y, z), leg(x, y, z)), c: (x, y, z, m) => { if (cap(x, y, z) < leg(x, y, z)) { paint(m, A); blend(m, Bc, ease(cy - r * 1.2, cy - r * 2.7, y)); m.fuzz = 0.7; m.spec = 0.03; if (crag(x / 3.4, y / 3.4 + z / 5) > 0.62) { paint(m, '#fff4c8'); m.glow = 0.8; } } else { paint(m, '#8a5a9c'); m.spec = 0.05; } }};
  }
  /** 几样东西合在一起，谁近用谁的颜色 */
  const crowd = L => ({d: (x, y, z) => { let d = 1e9; for (const t of L) { const b = t.b, q = b ? sq((x - b[0]) * (x - b[0]) + (y - b[1]) * (y - b[1]) + (z - b[2]) * (z - b[2])) - b[3] : -1; if (q > d) continue; const v = q > 8 ? q : t.d(x, y, z); if (v < d) d = v; } return d; }, c: (x, y, z, m, n) => { let k = L[0], d = 1e9; for (const t of L) { const v = t.d(x, y, z); if (v < d) { d = v; k = t; } } k.c(x, y, z, m, n); }});
  piece('dream-isle', 400, 330, g => {
    const land = islet(160, 168, 7), all = crowd([land, cottage(-62, 1, 12, 27, '#ff86ab', 0.42), cottage(8, 1, -22, 31, '#8f7bf0', -0.3), cottage(68, 1, 14, 22, '#ff9f8a', 0.35), round(-116, 2, -8, 21, '#c45fc0', '#ffa9d6', 3), round(116, 2, -18, 26, '#3fa7b8', '#a6f0dc', 9), round(-22, 0, -52, 24, '#7d5fd0', '#c8a4ff', 5)]);
    g.drawImage(night(400, 330, Object.assign({x: 200, y: 142, r: 210, top: 150, tilt: 13, reach: 60}, all)), 0, 0);
  }, 0.82);

  /* ---- 鲸鱼：圆头圆脑，背上带星星，头朝右。尾巴和鳍另外画，好摆动 ---- */
  const SPOTS = [[-58, -40, 3.2], [-30, -56, 2.6], [2, -50, 3.2], [30, -64, 2.6], [62, -54, 3.2], [-80, -24, 2.4], [-20, -30, 2.2], [22, -34, 2.6], [92, -40, 2.4], [-48, -18, 2], [56, -26, 1.9]];
  const SKIN = (m, x, y) => { paint(m, '#3f74e6'); blend(m, '#79b4ff', ease(-6, -72, y)); blend(m, '#3a4fc4', ease(10, 60, y)); m.spec = 0.34; m.sharp = 20; m.fuzz = 0.3; };
  piece('dream-whale', 300, 200, g => {
    const mouth = x => 19 - (x < 94 ? 0.026 * (94 - x) * (94 - x) : 0.0034 * (x - 94) * (x - 94)), belly = x => x > 86 ? mouth(x) : 17.4 + (86 - x) * 0.1 + 0.0011 * (86 - x) * (86 - x);
    const body = (x, y, z) => { let d = egg(x - 40, y, z, 96, 69, 66); d = join(d, egg(x + 18, y + 2, z, 78, 46, 48), 40); d = join(d, rod(x, y, z, -62, -4, 0, -112, -22, 0, 34, 19), 30); return d; };
    g.drawImage(night(300, 200, {x: 150, y: 104, r: 170, top: 80, tilt: 3, turn: 8, reach: 70, fur: 0.04, light: [-0.35, -0.82, 0.55], d: body, c: (x, y, z, m) => {
      SKIN(m, x, y);
      const line = belly(x), k = ease(line - 1.5, line + 2.5, y);
      if (k > 0) { blend(m, '#fff0f8', k); m.spec = mix(0.34, 0.1, k); blend(m, '#c79fe0', 0.75 * k * ease(84, 40, x) * ease(0.72, 0.98, Math.abs(Math.sin((y - line) * 0.31)))); }
      for (const [a, b, r] of SPOTS) { const u = Math.abs(x - a), v = Math.abs(y - b), q = Math.pow(u, 0.62) + Math.pow(v, 0.62) - Math.pow(r * 2.7, 0.62); if (q < 0 && z > 0) { paint(m, '#fff3c4'); m.glow = 0.9 * ease(0, -1, q); } }
      if (z > 0) { const q = Math.hypot((x - 60) / 12, (y - 8) / 7.5); if (q < 1) blend(m, '#ff86c0', 0.72 * ease(1, 0.35, q)); if (x > 75) { const e = Math.hypot(Math.max(76.5 - x, 0), y - mouth(x)) / (1 + 0.5 * ease(90, 76, x)); blend(m, '#262a7a', ease(2, 0.9, e)); } }
    }}), 0, 0);
  }, 0.84);
  /** 尾巴：原点在接身子的地方 (112, 98) */
  piece('dream-tail', 140, 126, g => {
    const lobe = (x, y, z, a, l) => { const c = Math.cos(a), s = Math.sin(a), u = x * c + y * s, v = y * c - x * s; return egg(u - l * 0.52, v - 0.006 * u * u + 3, z, l * 0.62, 10.5, 8); };
    const f = (x, y, z) => { const p = x + 62, q = y + 50; return join(join(rod(x, y, z, 0, 0, 0, -42, -24, 0, 19, 11), rod(x, y, z, -42, -24, 0, -62, -48, 0, 11, 7), 12), join(lobe(p, q, z, -2.75, 46), lobe(p, q, z, -0.62, 44), 14), 12); };
    g.drawImage(night(140, 126, {x: 112, y: 98, r: 130, top: 40, light: [-0.35, -0.82, 0.55], d: f, c: (x, y, z, m) => { SKIN(m, x, y - 22); blend(m, '#9ccbff', ease(-44, -70, y) * 0.6); }}), 0, 0);
  }, 0.84);
  /** 胸鳍：原点 (62, 18) */
  piece('dream-fin', 96, 92, g => {
    const f = (x, y, z) => { const a = 1.95, c = Math.cos(a), s = Math.sin(a), u = x * c + y * s, v = y * c - x * s; return egg(u - 25, v - 0.009 * u * u + 3, z, 36, 14.5, 7); };
    g.drawImage(night(96, 92, {x: 62, y: 18, r: 90, top: 30, light: [-0.35, -0.82, 0.55], d: f, c: (x, y, z, m) => { SKIN(m, x, y - 30); blend(m, '#9fd0ff', ease(14, 58, y) * 0.62); }}), 0, 0);
  }, 0.84);

  /* ---- 会飞的水母灯笼 ---- */
  function jelly(g, A, B, C) {
    const w = 120, cx = 60;
    [[-26, 82, 0], [-13, 104, 1.6], [0, 92, 3.1], [13, 108, 4.4], [26, 80, 5.6]].forEach(([x, l, p], i) => {
      const w0 = i % 2 ? 3.4 : 2.1, at = t => cx + x * (1 - t * 0.25) + Math.sin(t * 5.4 + p) * (2 + t * 9); g.fillStyle = linear(g, 0, 58, 0, 58 + l, [[0, rgba(i % 2 ? B : C, 0.95)], [0.55, rgba(i % 2 ? B : C, 0.6)], [1, rgba(i % 2 ? B : C, 0)]]); g.beginPath();
      for (let k = 0; k <= 30; k++) { const t = k / 30; g.lineTo(at(t) - w0 * (1 - t * 0.75), 58 + t * l); } for (let k = 30; k >= 0; k--) { const t = k / 30; g.lineTo(at(t) + w0 * (1 - t * 0.75), 58 + t * l); } g.fill();
    });
    const f = (x, y, z) => { const a = Math.atan2(z, x), q = 1 + 0.035 * Math.cos(a * 9) * ease(-16, 8, y); return cut(egg(x / q, y, z / q, 47, 45, 47), 15 + 2.6 * Math.cos(a * 9) - y, 9) * 0.86; };
    g.drawImage(night(w, 80, {x: cx, y: 54, r: 70, top: 60, tilt: -8, reach: 40, d: f, c: (x, y, z, m, n) => { paint(m, A); blend(m, B, ease(-34, 6, y)); m.glow = 0.34 + 0.5 * ease(-26, 14, y) + 0.3 * Math.pow(1 - Math.abs(n[2]), 2); m.spec = 0.5; m.sharp = 24; const a = Math.atan2(z, x); if (y < -2 && Math.hypot(((a * 5.2 + 40) % 2) - 1, (y + 18 + 7 * Math.sin(a * 3)) / 9) < 0.42) { blend(m, '#ffffff', 0.55); m.glow = 0.9; } }}), 0, 0);
  }
  piece('dream-jelly1', 120, 176, g => jelly(g, '#ff7fc8', '#ffd0f0', '#ff9fe0'), 0.8);
  piece('dream-jelly2', 120, 176, g => jelly(g, '#4fc8e8', '#c8fff4', '#86e6ff'), 0.8);

  /* ---- 莲花（托着挡位）和莲叶（托着数字） ---- */
  piece('dream-lotus', 300, 150, g => {
    const P = []; [[9, 0.28, 66, 20, 0], [8, 0.72, 58, 19, 0.35], [6, 1.12, 46, 16, 0.1]].forEach(([n, up, l, wd, off]) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + off; P.push([Math.cos(a), Math.sin(a), Math.cos(up), Math.sin(up), l, wd, up]); } });
    const leaf = (x, y, z, p) => { const u0 = x * p[0] + z * p[1], w = z * p[0] - x * p[1], u = u0 * p[2] - y * p[3], v = y * p[2] + u0 * p[3], l = p[4]; return egg(u - l * 0.98, v + 0.0052 * (u - l) * (u - l) - 4, w, l * 0.95, 4.2, p[5] * (1.05 - 0.004 * Math.max(0, u - l))) * 0.8; };
    let hit = P[0];
    g.drawImage(night(300, 150, {x: 150, y: 108, r: 170, top: 150, tilt: 24, reach: 46, d: (x, y, z) => { let d = 1e9; for (const p of P) { const v = leaf(x, y, z, p); if (v < d) { d = v; hit = p; } } return d; }, c: (x, y, z, m) => { let d = 1e9; for (const p of P) { const v = leaf(x, y, z, p); if (v < d) { d = v; hit = p; } } const r = Math.hypot(x, y * 0.7, z), t = ease(20, 118, r); paint(m, '#ffd9a8'); blend(m, '#ff9ccb', ease(18, 62, r)); blend(m, '#c879e8', ease(70, 128, r) * 0.7); blend(m, '#ffffff', 0.12); m.glow = 0.5 * (1 - t); m.fuzz = 0.5; m.spec = 0.14; }}), 0, 0);
  }, 0.82);
  piece('dream-pad', 290, 104, g => {
    const f = (x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x), lift = 7 * Math.pow(clamp(r / 132), 6), q = Math.abs(y + lift) - 2.2, e = r - 132 - 2 * Math.sin(a * 7), cutA = Math.abs(((a + 2.35 + Math.PI * 3) % TAU) - Math.PI) * r - 9 - r * 0.05; return Math.max(q, e, -cutA) * 0.8; };
    g.drawImage(night(290, 104, {x: 145, y: 52, r: 170, top: 160, tilt: 18.5, reach: 30, d: f, c: (x, y, z, m) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); paint(m, '#1f7f92'); blend(m, '#2c4fa0', ease(20, 132, r) * 0.65); blend(m, '#8ff0d8', 0.42 * ease(0.93, 1, Math.abs(Math.cos(a * 7 + 0.3))) * ease(132, 40, r)); blend(m, '#9ff5df', ease(122, 131, r) * 0.7); m.spec = 0.2; m.sharp = 14; m.fuzz = 0.3; }}), 0, 0);
  }, 0.8);

  /* ---- 岸边的花 ---- */
  /** 铃兰：一根弯茎挂几个会亮的小铃铛 */
  function bells(h, C, D, seed) {
    const pad = Math.round(h * 0.16), w = Math.round(h * 0.72), root = w * 0.24 + pad, stem = t => [root + w * 0.5 * t * t, h - 4 - (h - 20) * Math.sin(t * 1.75) / Math.sin(1.57)];
    return layer(w + 20 + pad, h, g => {
      [[-0.5, 0.62], [0.32, 0.5]].forEach(([k, l]) => { g.fillStyle = linear(g, 0, h * (1 - l), 0, h, [[0, '#5fd8c0'], [1, '#1d4f86']]); g.beginPath(); g.moveTo(root, h); g.quadraticCurveTo(root + k * w * 0.2, h * (1 - l * 0.6), root + k * w * 0.8, h * (1 - l)); g.quadraticCurveTo(root + k * w * 0.62, h * (1 - l * 0.3), root + 5, h); g.fill(); });
      g.strokeStyle = '#59c9b4'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(...stem(i / 24)); g.stroke();
      [0.42, 0.56, 0.7, 0.84, 0.98].forEach((t, i) => { const [x, y] = stem(t), s = h * (0.17 - i * 0.016), dx = (i % 2 ? 1 : -1) * s * 0.42; g.strokeStyle = '#59c9b4'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx, y, x + dx, y + s * 0.42); g.stroke();
        const f = (X, Y, Z) => { const a = Math.atan2(Z, X), k = 1 + 0.1 * Math.cos(a * 5) * ease(0, s * 0.5, Y); return Math.max(egg(X / k, Y, Z / k, s * 0.42 * (1 + 0.25 * ease(0, s * 0.5, Y)), s * 0.62, s * 0.42), Y - s * 0.42) * 0.85; }, q = Math.ceil(s * 1.5);
        g.drawImage(night(q, q, {x: q / 2, y: q * 0.48, r: s, top: s, tilt: 4, d: f, c: (X, Y, Z, m) => { paint(m, C); blend(m, D, ease(-s * 0.4, s * 0.4, Y)); m.glow = 0.25 + 0.7 * ease(-s * 0.3, s * 0.42, Y); m.fuzz = 0.6; m.spec = 0.1; }}), x + dx - q / 2, y + s * 0.42 + s * 0.12 - q * 0.02); });
    });
  }
  /** 会亮的蘑菇 */
  const shroom = (s, C, D) => night(Math.ceil(s * 2.5), Math.ceil(s * 2.3), {x: s * 1.25, y: s * 2.1, r: s * 2.4, top: s * 1.4, tilt: 7, reach: 30, d: (x, y, z) => Math.min(Math.max(egg(x, y + s * 1.05, z, s, s * 0.86, s), y + s * 0.98) * 0.9, rod(x, y, z, 0, 0, 0, s * 0.06, -s * 1.1, 0, s * 0.3, s * 0.2)), c: (x, y, z, m) => { if (y < -s * 0.94) { paint(m, C); blend(m, D, ease(-s * 1.9, -s, y) * 0.6); m.spec = 0.3; m.fuzz = 0.3; m.glow = 0.12; const a = Math.atan2(z, x), q = Math.hypot((((a * 2.2 + 30) % 1.4) - 0.7) * s * 0.6, y + s * 1.42 + Math.sin(a * 4) * s * 0.2); if (q < s * 0.17) { paint(m, '#fff6d8'); m.glow = 0.9; } } else { paint(m, '#f4dcff'); m.glow = 0.55 * ease(-s * 0.4, -s, y); m.fuzz = 0.3; } }});
  /** 圆叶子的草丛 */
  function tuft(w, h, seed, A, B) { const r = rng(seed); return layer(w, h, g => { for (let i = 0; i < 26; i++) { const x = w * (0.12 + 0.76 * r()), l = h * (0.4 + 0.58 * r()) * (1 - Math.abs(x / w - 0.5) * 0.9), dx = (r() - 0.5) * l * 0.9, t = 5 + r() * 6; g.fillStyle = linear(g, 0, h - l, 0, h, [[0, i % 3 ? A : B], [1, '#141a55']]); g.beginPath(); g.moveTo(x - t / 2, h); g.quadraticCurveTo(x + dx * 0.2, h - l * 0.6, x + dx, h - l); g.quadraticCurveTo(x + dx * 0.4, h - l * 0.45, x + t / 2, h); g.fill(); } }); }

  /* ---- 两边的岛：左边灯塔，右边天文台 ---- */
  const beacon = (cx, cz) => { const tower = (x, y, z) => { const t = clamp(-y / 118), r = mix(23, 14, t), q = Math.hypot(x - cx, z - cz); return Math.max(q - r, y, -y - 118); }, deck = (x, y, z) => can(x - cx, y + 121, z - cz, 20, 3.5, 2), glassy = (x, y, z) => can(x - cx, y + 134, z - cz, 11, 11, 2), cap = (x, y, z) => { const q = Math.hypot(x - cx, z - cz); return Math.max((q * 0.95 - (y + 170)) / 1.38, y + 144); }, tip = (x, y, z) => ball(x - cx, y + 170, z - cz, 4);
    return {b: [cx, -86, cz, 94], d: (x, y, z) => Math.min(tower(x, y, z), deck(x, y, z), glassy(x, y, z), cap(x, y, z), tip(x, y, z)), c: (x, y, z, m) => { const v = [tower(x, y, z), deck(x, y, z), glassy(x, y, z), cap(x, y, z), tip(x, y, z)], k = v.indexOf(Math.min(...v)); m.spec = 0.15; if (k === 0) { paint(m, Math.floor(-y / 24 + 0.2) % 2 ? '#ff7fa8' : '#fff0ea'); const a = Math.atan2(z - cz, x - cx) - 1.3; for (const q of [30, 78]) if (Math.hypot(a * 16, y + q) < 5.5) { paint(m, '#ffdc80'); m.glow = 1.5; } if (Math.abs(a) * 21 < 6.5 && y > -15) paint(m, '#9a4f86'); } else if (k === 2) { paint(m, '#fff1b0'); m.glow = 2.2; } else paint(m, k === 4 ? '#ffe39a' : '#8f6ef0'); }}; };
  const dome = (cx, cz) => { const base = (x, y, z) => can(x - cx, y + 26, z - cz, 42, 27, 2), top = (x, y, z) => Math.max(ball(x - cx, y + 52, z - cz, 43), y + 52), ribs = (x, y, z) => Math.max(Math.abs(Math.hypot(x - cx, y + 52, z - cz) - 43.5) - 1.6, y + 50, -y - 55), tube = (x, y, z) => rod(x, y, z, cx + 4, -72, cz + 14, cx + 40, -122, cz + 30, 9, 11), ring = (x, y, z) => rod(x, y, z, cx + 36, -116, cz + 28, cx + 41, -123, cz + 30.5, 13, 13), slit = (x, y, z) => { const u = (x - cx) * 0.93 + (z - cz) * -0.37; return Math.abs(u - 14) - 13; };
    return {b: [cx + 10, -62, cz + 6, 92], d: (x, y, z) => Math.min(base(x, y, z), cut(top(x, y, z), Math.max(slit(x, y, z), 30 - Math.hypot(x - cx, y + 52, z - cz)), 2), ribs(x, y, z), tube(x, y, z), ring(x, y, z)), c: (x, y, z, m) => { const v = [base(x, y, z), top(x, y, z), ribs(x, y, z), tube(x, y, z), ring(x, y, z)], k = v.indexOf(Math.min(...v)); m.spec = 0.2; if (k === 0) { paint(m, '#fff0ea'); if (y < -47) paint(m, '#ffb3c8'); const a = Math.atan2(z - cz, x - cx); for (const q of [0.75, 1.35, 2.35]) if (Math.max(Math.abs(a - q) * 42 - 5, Math.abs(y + 27) - 9) < 0) { paint(m, '#ffdc80'); m.glow = 1.5; } if (Math.abs(a - 1.87) * 42 < 7 && y > -24) paint(m, '#9a4f86'); } else if (k === 1) { if (slit(x, y, z) < 1.5) { paint(m, '#ffd98a'); m.glow = 0.9; } else { paint(m, '#7fa4ff'); blend(m, '#b9a2ff', ease(-60, -92, y)); } } else if (k === 2) paint(m, '#ffd98a'); else if (k === 3) { paint(m, '#f4e9ff'); m.spec = 0.5; } else { paint(m, '#ffc978'); m.spec = 0.6; } }}; };
  const isleA = () => { const all = crowd([islet(150, 150, 11), beacon(-34, -10), cottage(48, 1, 12, 24, '#ffa08c', 0.3), round(104, 2, -16, 23, '#c45fc0', '#ffa9d6', 13), round(-98, 2, 6, 17, '#3fa7b8', '#a6f0dc', 19)]); return night(380, 370, Object.assign({x: 190, y: 194, r: 220, top: 150, tilt: 12, reach: 60}, all)); };
  const isleB = () => { const all = crowd([islet(150, 150, 23), dome(-12, -8), round(100, 2, -10, 25, '#7d5fd0', '#c8a4ff', 23), round(-106, 2, 4, 20, '#ff86b8', '#ffd0dc', 29), round(74, 2, 34, 12, '#3fa7b8', '#a6f0dc', 31)]); return night(380, 340, Object.assign({x: 190, y: 164, r: 220, top: 150, tilt: 12, reach: 60}, all)); };
  const isleC = (seed, A, B) => { const all = crowd([islet(62, 66, seed), round(-12, 1, 0, 19, A, B, seed + 2), round(24, 1, 6, 11, '#3fa7b8', '#a6f0dc', seed + 5)]); return night(150, 150, Object.assign({x: 75, y: 72, r: 90, top: 70, tilt: 12, reach: 40}, all)); };

  /* ---- 底图：天、岛、湖、岸边的花 ---- */
  piece('dream-bg', 2800, 1000, (g, w, h) => {
    const put = (G, c, x, y, k, f) => { G.save(); G.translate(x, y); G.scale(f ? -k : k, k); G.imageSmoothingQuality = 'high'; G.drawImage(c, -c.width / 2, -c.height / 2); G.restore(); };
    const glow = (G, x, y, r, c, a) => { G.save(); G.globalCompositeOperation = 'screen'; G.fillStyle = radial(G, x, y, 0, r, [[0, rgba(c, a)], [0.4, rgba(c, a * 0.36)], [1, rgba(c, 0)]]); G.fillRect(x - r, y - r, r * 2, r * 2); G.restore(); };
    const I1 = isleA(), I2 = isleB();
    const paint1 = moon => layer(w, h, G => {
      heaven(G, w, h, moon);
      glow(G, X - 990, 400, 230, '#ffb0d8', 0.4); glow(G, X + 975, 420, 230, '#a8b8ff', 0.4);
      put(G, I1, X - 975, 500, 0.92); put(G, I2, X + 975, 520, 0.92);
      glow(G, X - 1006, 366, 120, '#ffe9a0', 0.75);
      put(G, isleC(41, '#ff86b8', '#ffd0dc'), X - 690, 176, 0.8); put(G, isleC(43, '#8f7bf0', '#d0b8ff'), X + 700, 150, 0.8, 1);
    });
    g.drawImage(paint1(1), 0, 0);
    lake(g, w, h, paint1(0));
    /* 岸：两边贴着底边长一排花草 */
    const A = [bells(200, '#ff8fd0', '#fff0c8', 3), bells(160, '#7fc8ff', '#eafff6', 5)], S = [shroom(40, '#8f6ef0', '#ff9fe0'), shroom(28, '#ff7fb8', '#ffd0a8')], T = [tuft(190, 130, 5, '#4fd0c0', '#8f7bf0'), tuft(150, 96, 9, '#3fa7d8', '#c07bf0')];
    for (const f of [-1, 1]) {
      const at = (c, x, y, k, m) => put(g, c, X + f * x, y - c.height * k / 2, k, (f < 0) !== !!m);
      [[728, 1], [806, 0], [890, 1], [985, 1], [1070, 0], [1150, 1], [1240, 0], [1340, 1]].forEach(([x, i], k) => at(T[i], x, 1010, k > 1 && k < 4 ? 0.5 : 0.84, x % 3));
      glow(g, X + f * 730, 900, 110, '#ff9fe0', 0.34); glow(g, X + f * 1130, 890, 140, '#8fb8ff', 0.36);
      at(S[1], 672, 1004, 0.72); at(A[0], 716, 1006, 0.8); at(S[0], 838, 1004, 0.72); at(S[1], 884, 1003, 0.66); at(S[1], 1042, 1004, 0.9); at(A[1], 1096, 1006, 1.06, 1); at(S[0], 1150, 1006, 0.8); at(A[0], 1216, 1006, 1); at(S[1], 1290, 1004, 1); at(A[1], 1350, 1006, 1);
    }
  }, 0.9);

  /* ---- 玻璃泡：只画光，暗的底子用矢量画。一半大小，放大两倍用 ---- */
  piece('dream-glass', 290, 290, G0 => {
    const n = noise(12), F = ramp([[0, '#7ffbea'], [0.25, '#7fb4ff'], [0.5, '#c98bff'], [0.75, '#ff93d2'], [1, '#ffe2a8']]), out = [0, 0, 0];
    G0.drawImage(thin(px(290, 290, (x, y, c) => {
      const u = (x - 144.5) / 131, v = (y - 144.5) / 131, q = Math.hypot(u, v); if (q > 1) { c[3] = 0; return; }
      const a = Math.atan2(v, u), w = n(u * 1.7 + 4, v * 1.7, 3), arc = (c0, half, r0, r1, p) => { let d = Math.abs(((a - c0) / RAD + 540) % 360 - 180) / half; return d > 1 ? 0 : Math.pow(1 - d * d, p || 0.6) * ease(r0, (r0 + r1) / 2, q) * ease(r1, (r0 + r1) / 2 + 0.01, q); };
      F(clamp(0.5 + 0.42 * Math.sin(a * 1.0 + q * 4 + w * 2.4 + 0.6)), out);
      const rim = Math.pow(ease(0.76, 1.0, q), 2.4) * 0.74, film = ease(0.55, 0.95, q) * clamp(0.08 + w * 0.42) * 0.6, hi = arc(-2.3, 36, 0.87, 0.975) * 0.9 + arc(-1.45, 6, 0.88, 0.965) * 0.6, hi2 = arc(0.85, 30, 0.89, 0.975) * 0.5;
      const k = clamp(hi + hi2), al = clamp(rim + film + k);
      c[0] = mix(out[0], 255, k); c[1] = mix(out[1], 250, k); c[2] = mix(out[2], 255, k); c[3] = 255 * al * ease(1, 0.985, q);
    }), 9), 0, 0);
  }, 0.8);

  /* ---- 指针：一颗拖着光的星星。转动的中心在 (24, 238) ---- */
  const spark = (g, x, y, R, k, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU - Math.PI / 2, r = i % 2 ? R * k : R * (i % 4 ? 0.78 : 1); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); };
  piece('dream-hand', 48, 128, G0 => G0.drawImage(thin(layer(48, 128, g => {
    for (const [w0, a] of [[15, 0.22], [9, 0.4], [4.4, 0.95]]) { g.fillStyle = linear(g, 0, 24, 0, 126, [[0, rgba('#fff6dc', a)], [0.35, rgba('#ffd2f0', a * 0.7)], [1, rgba('#c8a0ff', 0)]]); g.beginPath(); g.moveTo(24 - w0 / 2, 24); g.lineTo(24 + w0 / 2, 24); g.lineTo(24.8, 126); g.lineTo(23.2, 126); g.fill(); }
    g.fillStyle = radial(g, 24, 24, 0, 24, [[0, 'rgba(255,250,225,1)'], [0.3, 'rgba(255,226,190,.62)'], [1, 'rgba(255,190,230,0)']]); g.fillRect(0, 0, 48, 48);
    spark(g, 24, 24, 22, 0.32, '#ffffff');
  }), 9), 0, 0), 0.84);
  piece('dream-star', 56, 56, G0 => G0.drawImage(thin(layer(56, 56, g => { g.fillStyle = radial(g, 28, 28, 0, 27, [[0, 'rgba(255,248,220,.95)'], [0.2, 'rgba(255,226,240,.42)'], [1, 'rgba(210,190,255,0)']]); g.fillRect(0, 0, 56, 56); spark(g, 28, 28, 26, 0.17, 'rgba(255,255,255,.98)'); }), 12), 0, 0), 0.84);
  /** 光点：拉长了就是飞过去的星尘 */
  piece('dream-dot', 32, 32, G0 => G0.drawImage(thin(layer(32, 32, g => { g.fillStyle = radial(g, 16, 16, 0, 16, [[0, '#ffffff'], [0.24, 'rgba(235,246,255,.9)'], [0.5, 'rgba(180,215,255,.34)'], [1, 'rgba(170,190,255,0)']]); g.fillRect(0, 0, 32, 32); }), 12), 0, 0), 0.84);
  /** 流星：头在 (290, 40) */
  piece('dream-comet', 330, 80, G0 => G0.drawImage(thin(px(330, 80, (x, y, c) => {
    const u = (290 - x) / 290, v = y - 40, w = 2.2 + 11 * Math.pow(clamp(1 - u), 2.2), t = u > 0 ? Math.pow(1 - u, 1.7) * Math.exp(-v * v / (w * w) * 2.6) * ease(0, 0.09, u) : 0, d = Math.hypot(x - 290, v), head = Math.exp(-d * d / 190) + 0.5 * Math.exp(-d / 15) * ease(40, 24, d), a = clamp(t * 0.95 + head), k = clamp(head + t * 0.4);
    c[0] = mix(190, 255, k); c[1] = mix(170, 252, k); c[2] = mix(255, 236, k); c[3] = 255 * a;
  }), 12), 0, 0), 0.82);
  /** 极光：小图放大 6 倍 */
  piece('dream-aura', 420, 90, G0 => {
    const n = noise(17);
    G0.drawImage(thin(px(420, 90, (x, y, c) => {
      const X6 = x / 420, band = (o, k) => { const base = 54 - 17 * Math.sin(X6 * 5.2 + o) - 7 * Math.sin(X6 * 13 + o * 2), up = base - y, ray = 0.62 + 0.38 * Math.sin(x * 0.42 + 5 * n(x / 30 + o, 1)) * clamp(0.6 + n(x / 9, o)); return up < -5 ? 0 : up < 0 ? k * ray * (1 + up / 5) : k * ray * Math.exp(-up / (20 + 9 * Math.sin(X6 * 9 + o))); };
      const a = band(0.4, 0.85), b = band(2.6, 0.6), s = a + b, t = clamp(y / 70 + 0.15); c[0] = mix(190, 90, t) + b / (s + 0.01) * 60; c[1] = mix(120, 255, t) - b / (s + 0.01) * 70; c[2] = mix(255, 214, t); c[3] = 255 * clamp(s) * 0.8 * ease(0, 0.1, X6) * ease(1, 0.9, X6) * ease(0, 14, y) * ease(89, 74, y);
    }), 9), 0, 0);
  }, 0.8);
  /** 飘着的云 */
  const PUFFY = [[0, '#5a3aa6'], [0.34, '#9a58bf'], [0.6, '#dd8acb'], [0.82, '#ffc4dc'], [1, '#fff2ee']];
  piece('dream-cloud1', 360, 140, g => g.drawImage(clouds(360, 140, heap(rng(5), 180, 118, 330, 104), PUFFY, {seed: 5, base: 84, fade: 96, mist: [196, 120, 205], sun: [-0.35, -0.85, 0.4]}), 0, 0), 0.78);
  piece('dream-cloud2', 270, 110, g => g.drawImage(clouds(270, 110, heap(rng(12), 135, 92, 240, 84), PUFFY, {seed: 8, base: 64, fade: 74, mist: [196, 120, 205], sun: [-0.35, -0.85, 0.4]}), 0, 0), 0.78);
  /** 光瀑：上下能接起来，往下滚 */
  piece('dream-fall', 56, 160, G0 => G0.drawImage(thin(px(56, 160, (x, y, c) => {
    const u = x / 56 * 2 - 1, p = y / 160 * TAU, body = Math.exp(-u * u * 3.4); let a = 0; for (let i = 0; i < 9; i++) { const cx = -0.8 + i * 0.2, f = 1 + i % 3, k = 0.5 + 0.5 * Math.sin(p * f + i * 2.3), d = (u - cx) / (0.07 + 0.05 * (i % 2)); a += Math.exp(-d * d) * k * k; }
    const w = clamp(a) * body, al = clamp(body * 0.55 + w * 0.6) * ease(1, 0.72, Math.abs(u)); c[0] = mix(120, 255, w); c[1] = mix(206, 255, w); c[2] = 255; c[3] = 255 * al;
  }), 14), 0, 0), 0.8);
  /** 挡位的玻璃球 */
  piece('dream-orb', 132, 132, g => {
    const n = noise(3), r = rng(4);
    g.drawImage(px(132, 132, (x, y, c) => {
      const u = (x - 65.5) / 62, v = (y - 65.5) / 62, q = Math.hypot(u, v); if (q > 1.01) { c[3] = 0; return; }
      const w = n(u * 1.5 + 2, v * 1.5 + 8, 3), low2 = ease(-0.2, 1, v), rim = Math.pow(clamp(q), 6), t = clamp(0.32 + w * 0.5), hi = Math.exp(-(Math.pow((u + 0.34) / 0.34, 2) + Math.pow((v + 0.62) / 0.17, 2)) * 1.6);
      c[0] = mix(mix(34, 78, t), 255, low2 * 0.24) + rim * 120 + hi * 210; c[1] = mix(mix(24, 44, t), 130, low2 * 0.3) + rim * (110 + 60 * u) + hi * 210; c[2] = mix(mix(92, 156, t), 214, low2 * 0.4) + rim * 110 + hi * 190; c[3] = 255 * ease(1.005, 0.975, q);
    }), 0, 0);
    for (let i = 0; i < 16; i++) { const a = r() * TAU, q = 34 + r() * 20; g.fillStyle = rgba('#ffffff', 0.4 + r() * 0.5); disc(g, 66 + Math.cos(a) * q, 66 + Math.sin(a) * q, 0.6 + r() * 0.9); }
  }, 0.86);
})();
