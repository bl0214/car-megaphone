/*
 * 像素：一格 = 画面上 5 个单位。图里一格只存一个点，放大在网页里做，所以图很小，边也不糊。
 * 小车、树、石头先搭成小模型，照成像素：每格取 16 个点，哪种颜色多就填哪种。
 */
(() => {
  const S3 = window.CLAY.S3, num = s => 0x1000000 | parseInt(s.slice(1), 16), rgb = c => [c >> 16 & 255, c >> 8 & 255, c & 255], pack = (r, g, b) => 0x1000000 | clamp(r, 0, 255) << 16 | clamp(g, 0, 255) << 8 | clamp(b, 0, 255);
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16), dith = (x, y) => B4[(y & 3) * 4 + (x & 3)];
  const INK = '#1d1535';

  /* 一种材料五个颜色，从暗到亮 */
  const RED = ['#5c1740', '#9b2346', '#dc3b4e', '#f56a62', '#ffab93'], CREAM = ['#7d6278', '#c3a29a', '#f2dfbd', '#fff7e0', '#ffffff'], DARK = ['#17132b', '#241e3e', '#373058', '#565079', '#8a86a8'], STEEL = ['#3a4068', '#667099', '#9ba8ca', '#d2dcf1', '#ffffff'];
  const GLASS = ['#1f3767', '#2f5f9c', '#58a3d6', '#9cdcf0', '#e8ffff'], LEAF = ['#134349', '#1d6a50', '#379b4d', '#74cb50', '#c4ec66'], PINE = ['#112f41', '#17504c', '#21735a', '#3d9c62', '#86cd72'], WOOD = ['#472239', '#773d3e', '#a7603f', '#d08e55', '#f2c57f'], ROCK = ['#3a3a60', '#5b5f8a', '#878fb4', '#b9c1d6', '#eef1f5'];
  const TAN = ['#6a3632', '#a55f3f', '#dc9453', '#f6c382', '#ffe9bd'], GOLD5 = ['#7a4125', '#c07a2a', '#f3b63c', '#ffe06a', '#fffbd0'], TEAL = ['#123f58', '#1c6b7c', '#2fa39a', '#6bd3b0', '#c9f5cd'], PLUM = ['#3a1c55', '#653083', '#9a4fb5', '#cf86dc', '#f7c8f4'];

  /** 一张小画：0 是空的，其余是颜色。wrap = 左右接得上 */
  function art(w, h, wrap) {
    const d = new Int32Array(w * h), a = {w, h, d}, X = x => wrap ? ((x % w) + w) % w : x;
    a.at = (x, y) => { x = X(x); return x < 0 || x >= w || y < 0 || y >= h ? 0 : d[y * w + x]; };
    a.dot = (x, y, c) => { x = X(Math.round(x)); y = Math.round(y); if (x >= 0 && x < w && y >= 0 && y < h) d[y * w + x] = typeof c === 'string' ? num(c) : c; return a; };
    a.box = (x, y, W, H, c) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) a.dot(x + i, y + j, c); return a; };
    a.put = (b, x, y, flip) => { for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) { const c = b.d[j * b.w + (flip ? b.w - 1 - i : i)]; if (c) a.dot(x + i, y + j, c); } return a; };
    /** 外面描一圈 */
    a.rim = c => { const o = d.slice(), v = typeof c === 'string' ? num(c) : c, on = (x, y) => x >= 0 && x < w && y >= 0 && y < h && o[y * w + x]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!o[y * w + x] && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) d[y * w + x] = v; return a; };
    a.map = f => { const b = art(w, h, wrap); for (let i = 0; i < d.length; i++) if (d[i]) b.d[i] = f(d[i], i % w, i / w | 0); return b; };
    a.show = (g, x = 0, y = 0) => { const m = layer(w, h, G => { const t = G.createImageData(w, h); for (let i = 0; i < d.length; i++) if (d[i]) { const v = rgb(d[i]); t.data[i * 4] = v[0]; t.data[i * 4 + 1] = v[1]; t.data[i * 4 + 2] = v[2]; t.data[i * 4 + 3] = 255; } G.putImageData(t, 0, 0); }); g.drawImage(m, x, y); return a; };
    return a;
  }
  /** 一行行字符画。k 是字符对颜色 */
  function rows(s, k) { const L = s.split('/'), a = art(Math.max(...L.map(l => l.length)), L.length); L.forEach((l, y) => [...l].forEach((c, x) => { if (k[c]) a.dot(x, y, k[c]); })); return a; }
  /** 每格取 16 个点投票。fn(x, y) 返回颜色，没有就 0 */
  function vote(w, h, fn) {
    const a = art(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = new Map();
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const c = fn(x + (i + 0.5) / 4, y + (j + 0.5) / 4) || 0; n.set(c, (n.get(c) || 0) + 1); }
      let best = 0, top = 0, none = n.get(0) || 0;
      if (none <= 8) n.forEach((v, c) => { if (c && v > top) { top = v; best = c; } });
      if (best) a.dot(x, y, best);
    }
    return a;
  }
  /** 小模型照成像素。o: d 距离，m(x,y,z,n) 返回 [五色, 亮几档] 或一个颜色，x y 原点在第几格，tilt 从上往下看多少度 */
  function shot(w, h, o) {
    const t = (o.tilt === undefined ? 10 : o.tilt) * RAD, ct = Math.cos(t), st = Math.sin(t), R = o.r || 60, L = norm(...(o.light || [-0.38, -0.8, 0.5])), e = 0.12, rough = o.rough;
    return vote(w, h, (sx, sy) => {
      const px = sx - o.x, py = sy - o.y;
      let s = -R, x, y, z, d;
      for (let i = 0; i < 90; i++) { x = px; y = py * ct + s * st; z = py * st - s * ct; d = o.d(x, y, z); if (d < 0.03) break; s += d * (o.pace || 0.9); if (s > R) return 0; }
      if (d > 0.2) return 0;
      const n = norm(o.d(x + e, y, z) - o.d(x - e, y, z), o.d(x, y + e, z) - o.d(x, y - e, z), o.d(x, y, z + e) - o.d(x, y, z - e)), m = o.m(x, y, z, n);
      if (typeof m === 'string') return num(m);
      let k = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
      if (rough) k += rough(x, y, z);
      return num(m[0][clamp((k < -0.12 ? 0 : k < 0.24 ? 1 : k < 0.64 ? 2 : k < 0.89 ? 3 : 4) + (m[1] || 0), 0, 4)]);
    });
  }
  /** 一排同样大的画拼成一条，网页里一格格切换 */
  function strip(list) { const w = list[0].w, a = art(w * list.length, list[0].h); list.forEach((b, i) => a.put(b, i * w, 0)); return a; }
  const save = (name, w, h, make) => piece('pixel-' + name, w, h, g => { const a = make(); a.show(g); }, 1);

  /* ---- 小车：红白两色的方头越野，朝右开。身子和轮子分开，车身能单独颠 ---- */
  const {box, ball, egg, rod, hoop, coin, join} = S3;
  function body(lamp) {
    const cab = (x, y, z) => Math.max(box(x + 8.5, y + 24, z, 18, 6.6, 10, 2), (x + (-y - 18) * 0.42 - 9.6) / 1.085), hull = (x, y, z) => Math.min(box(x + 0.5, y + 13.4, z, 27.5, 5, 11.2, 1.8), box(x - 17.5, y + 17.6, z, 9.6, 1.6, 9.4, 1.2));
    const arch = (x, y) => Math.min(Math.hypot(x - 17.5, y + 7.4), Math.hypot(x + 17.5, y + 7.4)), flare = (x, y, z) => Math.max(Math.hypot(arch(x, y) - 10, Math.max(Math.abs(z - 11.4) - 1, 0)) - 0.9, y + 6);
    const trim = (x, y, z) => Math.min(box(x - 28.6, y + 9.6, z, 2.1, 1.9, 10.6, 0.7), box(x + 29.2, y + 9.6, z, 1.9, 1.7, 10.6, 0.7), box(x, y + 7.2, z, 7.4, 0.8, 12.4, 0.4), box(x + 8.8, y + 31.9, z, 15.6, 0.55, 9.4, 0.3), rod(x, y, z - 11.4, 9.4, -19, 0, 7.8, -31.4, 0, 0.75, 0.75), box(x + 32, y + 18.5, z, 1.6, 5.8, 5.8, 1.2));
    const bags = (x, y, z) => [box(x + 17, y + 35.2, z, 5.4, 2.5, 6, 0.9), Math.hypot(x + 7.4, y + 35) - 2.6 + Math.max(Math.abs(z) - 8, 0), box(x - 0.6, y + 34.8, z, 3.4, 2, 5, 0.6)], lit = (x, y, z) => Math.min(box(x - 27.4, y + 14.4, z - 6.6, 1.6, 1.9, 2, 0.8), box(x - 7.6, y + 33.4, z - 5, 1, 1.4, 1.6, 0.6)), pipe = (x, y, z) => rod(x, y, z - 7, -26, -5.6, 0, -32, -5.2, 0, 1, 1);
    const all = (x, y, z) => [cab(x, y, z), hull(x, y, z), flare(x, y, z), trim(x, y, z), ...bags(x, y, z), lit(x, y, z), pipe(x, y, z)];
    return shot(70, 44, {x: 37, y: 42, tilt: 9, r: 50, d: (x, y, z) => Math.min(...all(x, y, z)), m: (x, y, z, n) => {
      const v = all(x, y, z), k = v.indexOf(Math.min(...v)), side = z > 8 && n[2] > 0.5;
      if (k === 0) {
        const front = 2.2 - (-y - 19.5) * 0.42;
        if (side && y > -29 && y < -19.3) { if (x > -24.5 && x < -11 || x > -8.4 && x < front + 1.8) return [GLASS, ((x + y * 0.8 + 80) % 11 < 2.2 ? 1 : 0) + (y < -27.4 ? -1 : 0)]; if (x > -25.4 && x < front + 2.8) return [DARK, 0]; }
        if (n[0] > 0.55 && y > -28.8) return [GLASS, 1];
        return [CREAM, 0];
      }
      if (k === 1) {
        if (arch(x, y) < 9.4) return DARK[0];
        if (side) { if (Math.abs(x + 9.6) < 0.5 && y > -17.4 || Math.abs(x - 6.4) < 0.5 && y > -17.4) return RED[1]; if (Math.abs(x + 6.4) < 1.6 && Math.abs(y + 15.4) < 0.5) return STEEL[3]; if (Math.abs(y + 12.6) < 1 && x < 25) return [CREAM, 0]; if (x > 21.8 && Math.abs(y + 14.4) < 0.7 && x < 24.4) return GOLD5[2]; if (x < -25.4 && y < -13.6 && y > -17) return lamp ? '#ff5a6e' : RED[1]; }
        return [RED, 0];
      }
      if (k === 2) return [DARK, 1];
      if (k === 3) return x < -30 && y < -13 ? (Math.abs(y + 18.5) < 1.6 ? STEEL[2] : [DARK, 0]) : [DARK, 1];
      if (k === 4) return Math.abs(Math.abs(x + 17) - 2.8) < 0.55 ? WOOD[0] : [WOOD, 0];
      if (k === 5) return Math.abs(Math.hypot(x + 7.4, y + 35) - 1.5) < 0.4 ? TEAL[0] : [TEAL, 0];
      if (k === 6) return [PLUM, 0];
      if (k === 7) return [GOLD5, 1];
      return [STEEL, 0];
    }}).rim(INK);
  }
  save('car', 70, 44, () => body(false));
  /** 轮子转到 a 度；a 没有 = 转得太快看不清 */
  function wheel(a) {
    const one = (x, y) => {
      const r = Math.hypot(x, y), t = Math.atan2(y, x) - (a || 0) * RAD, up = -x * 0.35 - y * 0.8;
      if (r > 7.9 + (a === undefined ? 0 : 0.55 * Math.sign(Math.sin(t * 10)))) return 0;
      if (r > 5) return num(DARK[r > 6.9 ? (up > 4 ? 3 : 1) : up > 3 ? 2 : 0]);
      if (r > 4) return num(STEEL[up > 0.5 ? 3 : 1]);
      if (r < 1.5) return num(STEEL[r < 0.8 ? 1 : 4]);
      if (a === undefined) return num(r > 2.6 ? STEEL[1] : STEEL[2]);
      return num(Math.cos(t * 5) > 0.1 ? STEEL[up > 0 ? 3 : 2] : DARK[0]);
    };
    return vote(56, 20, (x, y) => one(x - 10.5, y - 9.5) || one(x - 45.5, y - 9.5)).rim(INK);
  }
  save('wheel', 280, 20, () => strip([wheel(0), wheel(18), wheel(36), wheel(54), wheel()]));

  /* ---- 开车的小狗：戴风镜，红围巾在后面飘 ---- */
  function dog(k) {
    const head = (x, y, z) => join(join(ball(x, y, z, 4.7), egg(x - 4.4, y - 1.4, z, 3.3, 2.2, 2.6), 1.2), egg(x + 1.6, y - 5.4, z, 3.4, 3.4, 3.4), 1), ear = (x, y, z) => { const a = [0.5, 0.15, -0.25][k], u = x + 2.2, v = y + 3.4, c = Math.cos(a), s = Math.sin(a), p = u * c + v * s, q = v * c - u * s; return egg(p + 3, q, z - 1.4, 3.7, 1.6, 1.2); }, nose = (x, y, z) => ball(x - 7.6, y - 0.4, z, 1.05), lens = (x, y, z) => coin(x - 1.7, y + 1, z - 4.4, 2.3, 0.8, 0.4);
    return shot(17, 16, {x: 8, y: 7.5, tilt: 0, r: 16, d: (x, y, z) => Math.min(head(x, y, z), ear(x, y, z), nose(x, y, z), lens(x, y, z)), m: (x, y, z) => {
      if (nose(x, y, z) < 0.1) return INK;
      if (lens(x, y, z) < 0.1) { const r = Math.hypot(x - 1.7, y + 1); return r > 1.75 ? DARK[1] : x < 1.7 && y < -1 ? '#ffffff' : GLASS[3]; }
      if (ear(x, y, z) < head(x, y, z)) return [TAN, -1];
      if (Math.abs(y + 1 + x * 0.12) < 0.6 && x < 0) return DARK[1];
      if (x > 4.6 && Math.abs(y - 2.1) < 0.4) return TAN[0];
      return x > 2.2 && y > -0.4 || y > 2.6 ? [CREAM, 0] : [TAN, 0];
    }}).rim(INK);
  }
  save('dog', 51, 16, () => strip([dog(0), dog(1), dog(2)]));
  save('scarf', 72, 11, () => strip([0, 1, 2, 3].map(k => vote(18, 11, (x, y) => { const u = 17 - x, m = 5.2 + Math.sin(u * 0.52 - k * Math.PI / 2) * (0.4 + u * 0.13), w = 1.9 + u * 0.03; return u > 15.6 && Math.sin(y * 3) > 0 || Math.abs(y - m) > w || u < 0 ? 0 : num(y - m < -0.5 ? '#ffd45c' : u % 6 < 1.4 ? '#fff2b8' : '#eda53a'); }).rim(INK))));

  /* ---- 天：白天和傍晚各一张，颜色分成一条条，接缝处用点子过渡 ---- */
  function sky(w, h, cols, line, bend) {
    const a = art(w, h), C = cols.map(num);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = Math.pow(clamp(y / line), bend) * (C.length - 1), i = Math.min(Math.floor(t), C.length - 2), f = clamp((t - i - 0.5) / 0.44 + 0.5); a.d[y * w + x] = C[i + (f > dith(x, y) ? 1 : 0)]; }
    return a;
  }
  save('sky', 560, 160, () => sky(560, 160, ['#2a62cb', '#377ade', '#4c97ec', '#69b2f5', '#8ecbf9', '#b3e1fb', '#d5f0f9', '#f1fae9'], 146, 0.95));
  save('dusk', 560, 160, () => {
    const a = sky(560, 160, ['#17103c', '#261857', '#3f2073', '#642988', '#91348f', '#c04a92', '#e66b93', '#fb9797', '#ffc5a2', '#ffe6b4'], 150, 1.05), r = rng(5), top = a.d.slice();
    for (let i = 0; i < 170; i++) { const x = r() * 560 | 0, y = Math.pow(r(), 1.5) * 92 | 0, k = r(); a.dot(x, y, k < 0.5 ? '#8f7fd0' : k < 0.85 ? '#d9c9ff' : '#ffffff'); if (k > 0.94) { for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) a.dot(x + u, y + v, '#a693e0'); } }
    return a;
  });
  /** 太阳：白天小、发白；傍晚大、发粉 */
  function sun(size, R, face, rays) {
    const c = size / 2;
    return art(size, size).map(() => 0) && (() => { const a = art(size, size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x + 0.5 - c, v = y + 0.5 - c, q = Math.hypot(u, v); if (q <= R) a.dot(x, y, face[clamp(Math.floor(((v + u * 0.25) / R * 0.5 + 0.5 + (dith(x, y) - 0.5) * 0.16) * face.length), 0, face.length - 1)]); else { const k = 1 - (q - R) / (c - R); if (k > 0 && k * 0.72 > dith(x, y)) a.dot(x, y, rays); } } return a; })();
  }
  save('sun', 50, 50, () => sun(50, 11, ['#ffffff', '#fffbe0', '#fff2b4'], '#e2f5ff'));
  save('low', 84, 84, () => sun(84, 23, ['#fffbd2', '#fff0a8', '#ffdc92', '#ffbf8f', '#ff9d92'], '#ffa98f'));

  /* ---- 云：一堆圆叠起来，最靠前的那个圆决定明暗 ---- */
  const CLOUD = ['#8fb4e4', '#b9d6f5', '#e3f1fd', '#ffffff'], CLOUD2 = ['#5c3391', '#9a4a9c', '#e283ac', '#ffc6bd'];
  function cloud(a, x0, y0, w, h, seed) {
    const r = rng(seed), D = [];
    for (let i = 0, n = Math.round(w / 5); i <= n; i++) { const u = i / n, q = h * (0.2 + 0.36 * Math.sin(Math.PI * u) * (0.6 + r() * 0.7)); D.push([x0 + q * 0.7 + u * (w - q * 1.4), y0 - q * (0.5 + r() * 0.4) - Math.sin(Math.PI * u) * h * 0.3 * r(), q]); D.push([x0 + q + u * (w - 2 * q), y0 - q * 0.4, q * 0.8]); }
    for (let y = y0 - h * 1.3 | 0; y <= y0; y++) for (let x = x0 - 4 | 0; x < x0 + w + 4; x++) {
      let z = 0, n = null; for (const [cx, cy, q] of D) { const u = x + 0.5 - cx, v = y + 0.5 - cy, k = q * q - u * u - v * v; if (k > 0 && Math.sqrt(k) - cy * 0.12 > z) { z = Math.sqrt(k) - cy * 0.12; n = [u / q, v / q, Math.sqrt(k) / q]; } }
      if (!n) continue;
      const k = -n[0] * 0.42 - n[1] * 0.78 + n[2] * 0.4 - Math.max(0, (y - (y0 - h * 0.3)) / (h * 0.3)) * 0.55;
      a.dot(x, y, CLOUD[k < -0.12 ? 0 : k < 0.26 ? 1 : k < 0.56 ? 2 : 3]);
    }
  }
  const clouds = () => { const a = art(640, 100, true); [[20, 66, 74, 26, 3], [128, 32, 46, 15, 8], [176, 88, 40, 12, 12], [236, 58, 58, 20, 5], [330, 90, 86, 25, 21], [352, 34, 62, 20, 9], [446, 58, 44, 15, 14], [520, 84, 70, 24, 30], [566, 34, 40, 12, 17]].forEach(c => cloud(a, ...c)); return a; };
  const swap = (a, from, to) => { const m = new Map(from.map((c, i) => [num(c), num(to[i])])); return a.map(c => m.get(c) || c); };
  save('cloud', 640, 100, clouds);
  save('cloud2', 640, 100, () => swap(clouds(), CLOUD, CLOUD2));

  /* ---- 傍晚：亮的往粉走，暗的往紫走；k 越大越像剪影。窗户亮灯 ---- */
  const PANE = '#35568a', FIRE = ['#ffd451', '#fffbd8', '#f4664f'].map(num), FALL = ['#170d38', '#41206c', '#81337f', '#d35c8c', '#ffb9a0'].map(hex);
  function evening(a, k) {
    const seen = new Map();
    return a.map(c => { let o = seen.get(c); if (o) return o; if (c === num(PANE)) o = num('#ffe47c'); else if (FIRE.includes(c)) o = c; else { const v = rgb(c), l = clamp((v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) / 255) * 3.999, i = Math.floor(l), g = [0, 1, 2].map(j => mix(FALL[i][j], FALL[i + 1][j], l - i)), t = k < 0.5 ? [0.56, 0.6, 0.86] : [0.7, 0.46, 0.86]; o = pack(...[0, 1, 2].map(j => Math.round(mix(v[j] * t[j] + (j === 2 ? 14 : 0), g[j], k)))); } seen.set(c, o); return o; });
  }
  const both = (name, w, h, make, k) => { save(name, w, h, make); save(name + '2', w, h, () => evening(make(), k)); };
  const wave = (W, seed, list) => { const r = rng(seed), P = list.map(() => r() * TAU); return x => list.reduce((s, [k, q], i) => s + q * Math.sin(TAU * k * x / W + P[i]), 0); };
  const loop = (seed, W) => { const n = noise(seed); return (x, y, sx, sy) => { x = ((x % W) + W) % W; const t = x / W; return (n(x / sx, y / sy) * (1 - t) + n((x - W) / sx + 40, y / sy) * t) / Math.hypot(1 - t, t); }; };

  /* ---- 远山：左边受光右边背光，山脊往两边分叉，山顶有雪 ---- */
  both('far', 560, 74, () => {
    const W = 560, H = 74, a = art(W, H, true), n = loop(4, W), jag = (v, p) => Math.abs(((v / p) % 1 + 1) % 1 - 0.5) * 2;
    function peak(cx, top, slope, C, snow, seed) {
      for (let y = top; y < H; y++) { const d = y - top, spine = cx + (jag(y + seed * 7, 9) - 0.5) * 4 + (jag(y + seed * 3, 23) - 0.5) * 7 * Math.min(1, d / 12), L = cx - d * slope * (0.95 + 0.12 * jag(y + seed * 5, 13)) - 1, R = cx + d * slope * (0.95 + 0.12 * jag(y + seed * 11, 11)) + 1;
        for (let x = Math.round(L); x <= R; x++) {
          const lit = x < spine, u = lit ? x + d * 0.62 : x - d * 0.62, v = n(u + seed * 50, y, 6.5, 26), cap = d < snow + jag(x + seed * 9, 7) * 6 + (lit ? 4 : 0) + n(x, 3, 5, 9) * 4;
          a.dot(x, y, cap ? (lit ? (v < -0.32 ? C[5] : '#ffffff') : v > 0.28 ? C[4] : C[5]) : lit ? (v > 0.2 ? C[1] : v < -0.38 ? C[2] : C[0]) : v > 0.2 ? C[3] : C[2]);
        } }
    }
    const back = ['#b4d6f3', '#a3c9ec', '#93bbe3', '#86aedb', '#cfe3f6', '#e4f1fb'], mid = ['#93bce8', '#7fabdd', '#6a97cf', '#5b86c1', '#a8c6ea', '#d3e5f8'], near = ['#7aa8dc', '#6694cd', '#527fbd', '#456eab', '#9dbbe6', '#cfe0f6'];
    [[60, 24, 1.15, 5], [214, 18, 1.2, 7], [330, 26, 1.2, 4], [462, 20, 1.15, 6]].forEach((p, i) => peak(p[0], p[1], p[2], back, p[3], i + 1));
    [[130, 10, 1.05, 11], [282, 14, 1.0, 10], [398, 6, 1.0, 13], [530, 16, 1.05, 9]].forEach((p, i) => peak(p[0], p[1], p[2], mid, p[3], i + 6));
    [[24, 32, 1.1, 5], [186, 34, 1.15, 4], [342, 36, 1.2, 3], [470, 33, 1.1, 5]].forEach((p, i) => peak(p[0], p[1], p[2], near, p[3], i + 12));
    /* 山脚的雾 */
    for (let y = 48; y < H; y++) for (let x = 0; x < W; x++) if (Math.pow((y - 48) / 24, 1.2) > dith(x, y)) a.dot(x, y, '#c6e4f1');
    return a;
  }, 0.86);

  /* ---- 树、石头、房子这些小东西 ---- */
  const leafy = (seed, k) => { const n = noise(seed); return (x, y, z) => n(x / 2.1, (y + z) / 2.1) * k; };
  function tree(seed, C, big) {
    const r = rng(seed), B = [[0, -27, 0, 9.5]], q = big ? 1 : 0.82;
    for (let i = 0; i < 11; i++) { const t = i / 11 * TAU; B.push([Math.cos(t) * (8.5 + r() * 2.4), -26 + Math.sin(t) * (5.8 + r() * 2), (r() - 0.3) * 7, 4.6 + r() * 2.6]); }
    const crown = (x, y, z) => { let d = 99; for (const b of B) d = Math.min(d, ball(x - b[0], y - b[1], z - b[2], b[3])); return d; }, trunk = (x, y, z) => Math.min(rod(x, y, z, 0, 0, 0, 0.5, -20, 0, 2.7, 1.7), rod(x, y, z, 0, -13, 0, -6, -21, 2, 1.1, 0.8), rod(x, y, z, 0.4, -11, 0, 6, -20, 2, 1.1, 0.8), rod(x, y, z, 0, -1, 0, 4.6, 0.6, 2, 1.4, 0.6), rod(x, y, z, 0, -1, 0, -4.6, 0.6, 2, 1.4, 0.6)), nn = leafy(seed + 3, 0.42);
    return shot(38, 42, {x: 19, y: 41, tilt: 6, r: 40, d: (x, y, z) => { x /= q; y /= q; z /= q; return Math.min(crown(x, y, z), trunk(x, y, z)) * q; }, rough: (x, y, z) => crown(x / q, y / q, z / q) < 0.2 ? nn(x, y, z) : 0, m: (x, y, z) => { x /= q; y /= q; z /= q; if (crown(x, y, z) < trunk(x, y, z)) return [C, 0]; return [WOOD, y < -17 ? -2 : 0]; }}).rim('#123243');
  }
  function pine(h, w, tiers, seed) {
    const r = rng(seed), W = Math.ceil(w) + 3 | 1, a = art(W, h + 5), c = (W - 1) / 2;
    a.box(c - 1, h - 1, 3, 5, WOOD[1]); a.box(c - 1, h - 1, 1, 5, WOOD[2]);
    for (let i = tiers - 1; i >= 0; i--) { const y0 = Math.round(h * i / (tiers + 0.55)), y1 = Math.round(h * (i + 1.55) / (tiers + 0.55)); for (let y = y0; y < y1; y++) { const t = (y - y0) / (y1 - y0), hw = (0.6 + (w / 2 - 0.6) * (0.24 + 0.76 * (i + 1) / tiers) * Math.pow(t, 0.9)) + (y === y1 - 1 ? -0.6 : (y % 2) * 0.8); for (let x = Math.ceil(-hw); x <= hw; x++) { if (y > y1 - 3 && (x + y + i) % 3 === 0 && y === y1 - 1) continue; const u = x / (hw + 0.01), k = (u < -0.42 ? 3 : u < 0.2 ? 2 : 1) - (t < 0.22 && i > 0 ? 1 : 0) + (r() < 0.12 ? 1 : 0) + (u < -0.7 && t > 0.6 ? 1 : 0); a.dot(c + x, y, PINE[clamp(k, 0, 4)]); } } }
    return a.rim('#0d2636');
  }
  function bush(w, h, seed, C) {
    const r = rng(seed), B = []; for (let i = 0; i < 7; i++) { const u = i / 6 * 2 - 1; B.push([u * (w / 2 - 4), -h * 0.32 - (1 - u * u) * h * 0.3 - r() * 1.5, r() * 3, h * 0.3 + (1 - u * u) * h * 0.1 + r()]); }
    return shot(w + 4, h + 3, {x: w / 2 + 2, y: h + 1.5, tilt: 6, r: 30, d: (x, y, z) => { let d = 99; for (const b of B) d = Math.min(d, ball(x - b[0], y - b[1], z - b[2], b[3])); return Math.max(d, y); }, rough: leafy(seed, 0.4), m: () => [C, 0]}).rim('#123243');
  }
  /** 石头：几个平面切出来 */
  function rock(w, h, seed, C) {
    const r = rng(seed), P = Array.from({length: 13}, (_, i) => { const t = i / 13 * TAU, v = norm(Math.cos(t) * (0.6 + r() * 0.6), -0.2 - r() * 0.9, Math.sin(t) * 0.8 + 0.2); return [...v, 0.78 + r() * 0.22]; });
    return shot(w + 3, h + 3, {x: w / 2 + 1.5, y: h + 1.5, tilt: 8, r: 30, d: (x, y, z) => { const X = x / (w / 2), Y = y / h, Z = z / (w / 2); let d = y; for (const p of P) d = Math.max(d, (X * p[0] + Y * p[1] + Z * p[2] - p[3]) * h * 0.55); return d; }, m: () => [C || ROCK, 0]}).rim('#26264a');
  }
  function cactus(k) {
    const body = (x, y, z) => { let d = rod(x, y, z, 0, 0, 0, 0, -22 * k, 0, 3.4 * k, 3 * k); d = Math.min(d, rod(x, y, z, 0, -9 * k, 0, 7.4 * k, -10 * k, 0, 1.9 * k, 2 * k), rod(x, y, z, 7.4 * k, -10 * k, 0, 7.6 * k, -17 * k, 0, 2 * k, 1.8 * k), rod(x, y, z, 0, -12 * k, 0, -6.6 * k, -13 * k, 0, 1.8 * k, 1.8 * k), rod(x, y, z, -6.6 * k, -13 * k, 0, -6.8 * k, -18 * k, 0, 1.8 * k, 1.6 * k)); return d; }, w = Math.ceil(20 * k) + 5, h = Math.ceil(26 * k) + 3;
    const a = shot(w, h, {x: w / 2, y: h - 1.5, tilt: 4, r: 30, d: body, rough: (x, y) => Math.sin(x * 2.4) * 0.2, m: () => [['#123f45', '#1f6f58', '#35a368', '#7dd179', '#d3f08d'], 0]}).rim('#0f2f3a');
    a.dot(w / 2 - 1, 2, '#ff7fa5').dot(w / 2, 1, '#ffb3c6').dot(w / 2 + 1, 2, '#e24c80'); return a;
  }
  function house(roof, seed) {
    const c = Math.cos(0.55), s = Math.sin(0.55), T = (x, z) => [x * c - z * s, x * s + z * c], wall = (x, y, z) => box(x, y + 4.4, z, 6.4, 4.6, 4.8, 0.2), top = (x, y, z) => Math.max((Math.abs(z) * 0.92 - (y + 15)) / 1.36, Math.abs(x) - 7.8, y + 8, -((Math.abs(z) * 0.92 - (y + 13)) / 1.36)), chim = (x, y, z) => box(x - 3.6, y + 13.6, z - 1.8, 1, 2.8, 1, 0.1);
    return shot(23, 22, {x: 11.5, y: 20, tilt: 18, r: 30, pace: 0.7, d: (x, y, z) => { const [X, Z] = T(x, z); return Math.min(wall(X, y, Z), top(X, y, Z), chim(X, y, Z)); }, m: (x, y, z, n) => { const [X, Z] = T(x, z), [nx, nz] = T(n[0], n[2]); if (chim(X, y, Z) < 0.1) return [ROCK, 0]; if (top(X, y, Z) < wall(X, y, Z)) return [roof, nz > 0.3 ? 0 : -1]; if (nz > 0.6) { if (Math.abs(Math.abs(X) - 3.7) < 1.1 && Math.abs(y + 5.4) < 1.2) return PANE; if (Math.abs(X) < 1.2 && y > -5.2) return WOOD[1]; } else if (nx > 0.5 || nx < -0.5) { if (Math.abs(Z) < 1.2 && Math.abs(y + 5.6) < 1.2) return PANE; return CREAM[1]; } return CREAM[2]; }}).rim('#2b2a55');
  }
  const flower = (C, h) => { const a = art(5, h + 3); for (let y = 3; y < h + 3; y++) a.dot(2, y, LEAF[2]); a.dot(1, h, LEAF[3]).dot(3, h - 1, LEAF[3]); a.dot(2, 0, C[3]).dot(1, 1, C[3]).dot(2, 1, '#fff3a6').dot(3, 1, C[2]).dot(2, 2, C[1]); return a; };
  const shroom = C => shot(11, 10, {x: 5.5, y: 9, tilt: 8, r: 14, d: (x, y, z) => Math.min(Math.max(egg(x, y + 4, z, 4.4, 4, 4.4), y + 3.6), rod(x, y, z, 0, 0, 0, 0, -4, 0, 1.6, 1.2)), m: (x, y, z) => y < -3.3 ? [C, 0] : [CREAM, y > -3 ? 0 : -1]}).rim('#33204a');
  const fence = n => { const a = art(n * 13 + 3, 13); for (let i = 0; i < n; i++) { a.box(i * 13 + 3, 4, 13, 2, WOOD[3]).box(i * 13 + 3, 5, 13, 1, WOOD[2]).box(i * 13 + 3, 8, 13, 2, WOOD[3]).box(i * 13 + 3, 9, 13, 1, WOOD[2]); } for (let i = 0; i <= n; i++) a.box(i * 13, 1, 3, 12, WOOD[2]).box(i * 13, 1, 1, 12, WOOD[3]).box(i * 13, 0, 3, 1, WOOD[4]); return a.rim(WOOD[0]); };
  const post = () => rows('..................../.oooooooooooooo...../.owwwwwwwwwwwwwo..../.owkwwkwwkwwwwwwo.../.owwkwwkwwkwwwwwwo../.owwwkwwkwwkwwwwww o./.owwkwwkwwkwwwwwwo../.owkwwkwwkwwwwwwo.../.ommmmmmmmmmmmmo..../.oooooooooooooo...../......obmo.........../......obmo.........../......obmo.........../......obmo.........../......obmo.........../......obmo.........../......obmo.........../......obmo...........'.replace(/ /g, 'w'), {o: WOOD[0], w: WOOD[3], m: WOOD[2], k: '#fff6da', b: WOOD[3]});
  const tent = () => shot(40, 26, {x: 20, y: 24, tilt: 9, r: 40, d: (x, y, z) => { const c = Math.cos(0.42), s = Math.sin(0.42), X = x * c - z * s, Z = x * s + z * c; return Math.min(Math.max((Math.abs(X) * 1.15 - (y + 20)) / 1.52, Math.abs(Z) - 12, y), rod(X, y, Z, 0, -22, 11, 0, -18, 11, 0.7, 0.7)); }, m: (x, y, z, n) => { const c = Math.cos(0.42), s = Math.sin(0.42), X = x * c - z * s, Z = x * s + z * c; if (Z > 11.7) return Math.abs(X) < (y + 15) * 0.36 ? DARK[0] : Math.abs(X) < (y + 17) * 0.44 ? '#ffe9a6' : TEAL[2]; return [(Math.floor((Z + 40) / 5.2) & 1) ? TEAL : CREAM, 0]; }}).rim('#142c48');
  const fire = () => rows('......y....../.....yy....../....yyr.y..../...yywyyr..../...rywwyr..../..ryywwwyr.../..rywwwwyr.../...rywwyr..../.oorrrrroo.../obbooooobbo../.oobbbbboo...', {y: '#ffd451', w: '#fffbd8', r: '#f4664f', o: WOOD[0], b: WOOD[2]});

  /* ---- 中间的小山：后面一排松林，前面草坡、田、房子、羊、风车 ---- */
  const mini = (seed, C) => { const r = rng(seed), q = 3.4 + r() * 1.4; return vote(12, 14, (x, y) => { const u = x - 6, v = y - 5.4, k = Math.hypot(u, v * 1.06); if (k < q) return num(C[u * 0.5 + v < -1.9 ? 3 : u * 0.5 + v < 1.1 ? 2 : 1]); return Math.abs(u) < 0.8 && v > 0 && v < 7.6 ? num(WOOD[1]) : 0; }); };
  const spruce = (h, C) => { const w = Math.round(h * 0.62) | 1, a = art(w, h), c = w >> 1; for (let y = 0; y < h; y++) { const t = ((y * 2.4) % h) / h * 0.35 + y / h * 0.75, k = Math.min(c, Math.round(t * c * 1.05)); for (let x = -k; x <= k; x++) a.dot(c + x, y, C[x < -k * 0.2 ? 2 : x < k * 0.5 ? 1 : 0]); } return a; };
  const sheep = f => rows(f ? '..wwww..../.wwwwwwkk./.wwwwwwkk./.sswwwss../..k...k...' : '..wwww..../kkwwwwww../kkwwwwww../..sswwss../..k...k...', {w: '#ffffff', s: '#c9d3ea', k: '#3a3358'});
  function mill() {
    return vote(30, 38, (x, y) => {
      const u = x - 15, v = y - 13;
      for (let i = 0; i < 4; i++) { const t = (i * 90 + 24) * RAD, p = u * Math.cos(t) + v * Math.sin(t), q = v * Math.cos(t) - u * Math.sin(t); if (p > 0 && p < 13 && Math.abs(q) < 0.55) return num(WOOD[1]); if (p > 3 && p < 12.6 && q > 0.4 && q < 3.4) return num((Math.floor(p) % 3 === 0) ? CREAM[1] : '#ffffff'); }
      if (Math.hypot(u, v) < 1.6) return num(WOOD[0]);
      const k = 3.6 + (y - 12) * 0.13; if (y > 12 && Math.abs(u) < k) { if (Math.abs(u) < 1.4 && y > 32.4) return num(WOOD[1]); if (Math.abs(u + 0.4) < 1.1 && Math.abs(y - 23) < 1.3) return num(PANE); return num(u < -k * 0.3 ? CREAM[3] : u < k * 0.4 ? CREAM[2] : CREAM[1]); }
      return y > 7.5 && y <= 12 && Math.abs(u) < 1.2 + (y - 7.5) * 0.85 ? num(u < 0 ? RED[3] : RED[2]) : 0;
    });
  }
  both('mid', 480, 66, () => {
    const W = 480, H = 66, a = art(W, H, true), h1 = wave(W, 7, [[1, 4], [2, 3.4], [5, 1.6]]), h2 = wave(W, 19, [[1, 3.4], [2, 4.4], [4, 1.8]]), n = loop(9, W), r = rng(31), FAR = ['#3f8a94', '#4f9f9e', '#6cb9ab'], NEAR = ['#2f7a78', '#3f9080', '#5cac88'];
    for (let x = 0; x < W; x++) for (let y = Math.round(22 + h1(x)); y < H; y++) a.dot(x, y, FAR[0]);
    for (let row = 0; row < 4; row++) for (let x = r() * 4; x < W; x += 3.4 + r() * 3.2) { const q = 7 + r() * 5; a.put(spruce(Math.round(q), row < 2 ? FAR : NEAR), Math.round(x - q * 0.3), Math.round(22 + h1(x) + row * 5 - q + 3 + r() * 2)); }
    const top = x => Math.round(42 + h2(x));
    for (let x = 0; x < W; x++) for (let t = top(x), y = t; y < H; y++) { const d = y - t, k = d / 20 + n(x, y, 24, 9) * 0.5; a.dot(x, y, d === 0 ? '#c8ee78' : d < 3 ? '#a3dc66' : k > 0.95 + (dith(x, y) - 0.5) * 0.5 ? '#4aa257' : k > 0.42 + (dith(x, y) - 0.5) * 0.3 ? '#62b859' : '#82cc5e'); }
    /* 田：顺着坡的一道道 */
    const field = (x0, w, A, B) => { for (let x = x0; x < x0 + w; x++) for (let y = top(x) + 2; y < top(x) + 15; y++) { const u = (x - x0) / w, d = y - top(x) - 2; if (d < 13 * Math.min(1, Math.sin(Math.PI * u) * 1.9)) a.dot(x, y, (Math.floor((x - x0 - w / 2) / (1 + d * 0.13) / 2.3 + 60) & 1) ? A : B); } };
    field(8, 46, '#ffe682', '#eec655'); field(196, 44, '#c6a0ea', '#9d78d2'); field(392, 52, '#ffe682', '#eec655');
    const on = (b, x, dy) => a.put(b, x - (b.w >> 1), top(x) - b.h + (dy || 0));
    on(house(RED), 74, 6); on(house(TEAL), 100, 9); on(mini(1, LEAF), 88, 4); on(mini(2, LEAF), 118, 6); on(mini(3, PINE), 60, 3);
    on(sheep(0), 140, 5); on(sheep(1), 158, 8); on(sheep(0), 171, 4);
    on(mill(), 262, 5); on(house(PLUM), 292, 8); on(mini(4, LEAF), 246, 4); on(mini(6, LEAF), 312, 6); on(spruce(13, PINE.slice(1)), 324, 3); on(spruce(16, PINE.slice(1)), 332, 4);
    on(sheep(1), 352, 7); on(sheep(0), 368, 5); on(house(RED), 462, 7); on(mini(8, LEAF), 478, 5); on(mini(5, LEAF), 446, 4); on(spruce(15, PINE.slice(1)), 182, 3); on(spruce(12, PINE.slice(1)), 189, 4);
    return a;
  }, 0.6);

  /* ---- 脚下的地：草皮、土、石头、一座桥。第 60 行是路面；小土包在 HUMP，车到这里会跳 ---- */
  const TOP = 60, HUMP = 300, hump = x => { const u = (x - HUMP) / 23; return Math.abs(u) < 1 ? 8 * Math.pow(Math.cos(u * Math.PI / 2), 1.6) : 0; };
  both('land', 560, 104, () => {
    const W = 560, H = 104, a = art(W, H, true), n = loop(12, W), n2 = loop(17, W), r = rng(44), blade = Array.from({length: W}, (_, x) => 6 + Math.round(clamp(2 + n(x, 1, 3.1, 9) * 5 + r() * 1.6, 0, 6)));
    const top = x => TOP - Math.round(hump(x)), dry = x => ease(150, 157, x) * (1 - ease(236, 243, x)), pond = x => x > 432 && x < 502 ? 27 * Math.pow(Math.sin((x - 432) / 70 * Math.PI), 0.55) : 0;
    const GRASS = ['#d6f47c', '#9fdf5b', '#6cc552', '#3f9f50', '#1f6d52'], SAND = ['#fff0b8', '#f6d68e', '#e4b66b', '#c08a4f', '#8a5540'];
    for (let x = 0; x < W; x++) {
      const t = top(x), b = blade[x], w = pond(x), D1 = 21 + n(x, 4, 40, 9) * 5, D2 = 34 + n(x, 9, 30, 9) * 4;
      for (let y = t; y < H; y++) {
        const d = y - t, S = dry(x + (d * 7 % 5) * 1.6 - 3) > 0.5 ? SAND : GRASS; let c;
        if (d === 0) c = S[0]; else if (d < 3) c = S[1]; else if (d < 5) c = S[2]; else if (d < b) c = S[3]; else if (d === b) c = S[4];
        else { const v = n2(x, y, 11, 6.5), deep = d > D2 ? 2 : d > D1 ? 1 : 0, C = [['#8c4d3c', '#a9643f', '#c17e4f'], ['#6b3636', '#82473b', '#965741'], ['#4c2535', '#5f3038', '#713c3d']][deep]; c = d < b + 3 ? C[0] : v > 0.34 ? C[2] : v < -0.3 ? C[0] : C[1]; }
        if (w && d < w) { c = d < 8 ? 0 : d === 8 ? '#e2fbff' : d === 9 ? '#8fdcf7' : d < 15 ? '#4fb0ec' : d < 21 ? '#3590da' : '#2872c2'; if (c && d > 9 && n(x * 0.5, y * 3, 5, 4) > 0.42) c = d < 15 ? '#7ccdf5' : '#4fa8e6'; }
        else if (w && d < w + 2.5) c = d < 5 ? c : ROCK[1];
        if (c) a.dot(x, y, c);
      }
    }
    /* 土里的石头、骨头、水晶 */
    const stone = (x, y, w, h, C) => a.put(vote(w + 2, h + 2, (i, j) => { const u = (i - w / 2 - 1) / (w / 2), v = (j - h / 2 - 1) / (h / 2), k = u * u + v * v; return k > 1.25 ? 0 : k > 0.92 ? num(C[0]) : num(C[u * 0.6 + v < -0.5 ? 3 : u * 0.6 + v < 0.35 ? 2 : 1]); }), x, y);
    for (let i = 0; i < 34; i++) { const x = r() * W | 0, y = TOP + 17 + r() * 24 | 0, w = 4 + r() * 7 | 0; if (pond(x) || pond(x + w)) continue; stone(x, y, w, Math.max(3, w * 0.62 | 0), r() < 0.7 ? ['#45304a', '#6f5a72', '#94809a', '#c3b3c2'] : ['#43242f', '#8a5a4a', '#b07c5c', '#d8a67a']); }
    const gem = (x, y, C) => a.put(rows('...o..../..oao.../.oabo.../.oabco.o/.oabcoao/.oabcoabo/..obooco/...o.oo.', {o: C[0], a: C[4], b: C[3], c: C[2]}), x, y);
    gem(34, 88, TEAL); gem(212, 92, PLUM); gem(352, 86, TEAL); gem(404, 94, PLUM); gem(540, 90, GOLD5);
    a.put(rows('.ww......ww./wwww....wwww/.wwwwwwwwww./.wwwwwwwwss./wwss....wwss/.ss......ss.', {w: '#f5ead2', s: '#c9b3a6'}), 118, 86);
    a.put(rows('...wwwwww.../..wwwwwwww../.wwwkwwwkww./.wwwkwwwkww./.wwwwwkwwws./..wwwwwwws../...wswsws...', {w: '#f5ead2', s: '#c9b3a6', k: '#4c2535'}), 256, 90);
    /* 桥和池塘 */
    for (let x = 430; x < 505; x++) { a.dot(x, TOP, WOOD[4]).dot(x, TOP + 1, WOOD[3]).dot(x, TOP + 2, (x % 7) ? WOOD[2] : WOOD[0]).dot(x, TOP + 3, WOOD[0]); if (x % 7 === 0) a.dot(x, TOP, WOOD[2]).dot(x, TOP + 1, WOOD[1]); a.dot(x, TOP - 9, WOOD[3]).dot(x, TOP - 8, WOOD[1]); }
    for (let i = 0; i < 6; i++) { const x = 431 + i * 14; a.box(x, TOP - 11, 2, 11, WOOD[2]).box(x, TOP - 11, 1, 11, WOOD[4]).box(x, TOP - 12, 2, 1, WOOD[1]); }
    [444, 486].forEach(x => a.box(x, TOP + 4, 3, 17, WOOD[1]).box(x, TOP + 4, 1, 17, WOOD[2]));
    const fish = C => rows('..aaaa..a/.abbbbba./akbbbbaa./.abbbbba./..aaaa..a', {a: C[1], b: C[3], k: INK});
    a.put(fish(RED), 456, TOP + 15); a.put(fish(GOLD5), 470, TOP + 20, true);
    a.put(rows('.gggg./gggggg/.hhhh.', {g: '#7fd45e', h: '#2f8f55'}), 452, TOP + 7).put(rows('..p.../.ppp../gggggg/.hhhh.', {g: '#7fd45e', h: '#2f8f55', p: '#ff9cc0'}), 474, TOP + 6);
    /* 地上站着的 */
    const on = (b, x, dy) => a.put(b, Math.round(x - b.w / 2), top(Math.round(x)) - b.h + 1 + (dy || 0));
    on(tree(3, LEAF, 1), 22); on(bush(24, 13, 5, LEAF), 52); on(flower(RED, 6), 68); on(flower(PLUM, 5), 74); on(flower(GOLD5, 7), 80); on(fence(3), 104); on(pine(50, 25, 6, 2), 134, 1); on(pine(33, 18, 5, 4), 148, 1);
    on(rock(15, 9, 3), 163); on(cactus(1.15), 180); on(cactus(0.62), 197); on(rock(22, 13, 8, ['#5a3a4c', '#8f6157', '#c08d6a', '#e8bd8c', '#fff0c4']), 218);
    on(post(), 262); on(flower(GOLD5, 4), 292); on(flower(RED, 4), 300); on(flower(PLUM, 4), 309);
    on(bush(18, 10, 9, LEAF), 334); on(tent(), 362); on(fire(), 390); on(pine(42, 22, 5, 7), 412, 1); on(shroom(PLUM), 426);
    on(bush(20, 11, 15, LEAF), 512); on(tree(11, ['#6b2456', '#a83c74', '#e0668f', '#ff9fb4', '#ffdcd6'], 1), 535); on(rock(12, 8, 21), 556); on(shroom(TEAL), 4);
    /* 草尖 */
    for (let x = 0; x < W; x++) if (!pond(x) && dry(x) < 0.5 && r() < 0.2 && Math.abs(x - HUMP) > 20) { a.dot(x, top(x) - 1, r() < 0.5 ? '#9fdf5b' : '#6cc552'); if (r() < 0.3) a.dot(x, top(x) - 2, '#9fdf5b'); }
    return a;
  }, 0.42);
  /* 最底下补的土，窄屏才看得到 */
  both('soil', 64, 32, () => { const n = loop(8, 64), a = art(64, 32, true); for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) { const t = y / 32, v = n(x, y, 9, 6) * (1 - t) + n(x, y - 32, 9, 6) * t; a.dot(x, y, v > 0.32 ? '#713c3d' : v < -0.3 ? '#4c2535' : '#5f3038'); } return a; }, 0.42);

  /* ---- 会动的小东西，一条里几格轮着放 ---- */
  /** 金螺母：五个排成一道弧，转四格（上下摞着） */
  save('nut', 100, 128, () => {
    const one = k => { const q = [1, 0.72, 0.26, 0.72][k], side = [0, 1, 1.6, -1][k]; return vote(14, 14, (x, y) => { const u = x - 7, v = y - 7, hexa = X => Math.max(Math.abs(v) * 0.866 + Math.abs(X) * 0.5, Math.abs(X)) - 5.2, X = u / q; if (hexa(X) < 0) { const r = Math.hypot(X, v); if (r < 2.3) return q < 0.4 ? num(GOLD5[1]) : 0; return num(GOLD5[r < 3.1 ? 1 : X * 0.6 + v < -2.6 ? 4 : X * 0.6 + v < 1.6 ? 3 : 2]); } return hexa((u - side) / q) < 0 ? num(GOLD5[1]) : 0; }).rim('#5a2c1f'); };
    const a = art(100, 128); for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) a.put(one(k), 2 + i * 20, k * 32 + 17 - Math.round(16 * Math.sin(Math.PI * (i + 0.5) / 5))); return a;
  });
  save('bird', 45, 11, () => strip(['.............../........ww...../.......wwws..../...bb..wws...../..bkbbbwsbb..../.obbbbbbbbbbb../...bbbbbbbs..../.....bbss....../.............../.............../...............', '.............../.............../.............../...bb........../..bkbbbbbbb..../.obbwwwwwbbbb../...bwsssswb..../.....bbss....../.............../.............../...............', '.............../.............../.............../...bb........../..bkbbbbbbb..../.obbbbwwwbbbb../...bbbwwwsb..../.....wwws....../.....wss......./.....s........./...............'].map(s => rows(s, {w: '#ffffff', s: '#a9b9e0', k: INK, b: '#ffd9e2', o: '#ffb84a'}).rim('#3b3a72'))));
  const puffs = C => strip([0, 1, 2, 3, 4].map(k => { const r = rng(7), q = [2.4, 4, 5.4, 6.2, 6.6][k], D = Array.from({length: 6}, (_, i) => { const t = i / 6 * TAU; return [Math.cos(t) * q * 0.5, Math.sin(t) * q * 0.42, q * (0.42 + r() * 0.16)]; }); return vote(16, 16, (x, y) => { const u = x - 8, v = y - 8; let z = 0, n = 0; for (const [a, b, c] of D) { const m = c * c - (u - a) * (u - a) - (v - b) * (v - b); if (m > z) { z = m; n = (-(u - a) * 0.45 - (v - b) * 0.8) / c; } } if (!z || k > 2 && dith(x | 0, y | 0) < (k - 2) * 0.3) return 0; return num(C[n > 0.3 ? 3 : n > -0.25 ? 2 : 1]); }); }));
  save('puff', 80, 16, () => puffs(['#77809f', '#a4aec9', '#d5dcec', '#ffffff']));
  save('dust', 80, 16, () => puffs(['#8a5540', '#c4935f', '#e9c891', '#fff0c8']));
  /** 放炮的火苗，朝左喷 */
  save('flame', 136, 16, () => strip([[15, 3.4, 0], [25, 5.2, 1.3], [32, 6.4, 2.4], [21, 5, 3.9]].map(([l, q, p]) => vote(34, 16, (x, y) => { const u = (34 - x) / l, v = y - 8 - Math.sin(u * 5 + p) * u * 1.6; if (u > 1 || u < 0) return 0; const w = q * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.82 + 0.17)), 0.8) * (1 - u * 0.34) + Math.sin(u * 17 + p * 3) * 0.7, k = Math.abs(v) / Math.max(w, 0.01); return k > 1 ? 0 : num(k < 0.34 && u < 0.62 ? '#ffffff' : k < 0.6 && u < 0.8 ? '#fff0a0' : k < 0.82 ? '#ffc247' : '#f4587a'); }))));
  save('spark', 76, 19, () => strip([0, 1, 2, 3].map(k => { const a = art(19, 19), C = ['#ffffff', '#fff6b8', '#ffdf5e']; for (let i = 0; i < 8; i++) { const t = i / 8 * TAU, l = i % 2 ? 0.7 : 1, from = [0, 2, 4.5, 7][k], to = [2.4, 5, 7.6, 8.6][k]; for (let q = from; q <= to; q += 0.5) a.dot(9 + Math.cos(t) * q * l, 9 + Math.sin(t) * q * l, C[k === 0 ? 0 : q > to - 1.2 ? 2 : 1]); } return a; })));
  /** 顶到红线，小狗头上冒的叹号 */
  save('oh', 19, 21, () => rows('..ooooooooooooooo../.owwwwwwwwwwwwwwwo./owwwwwwwwwwwwwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwwwwwwwwwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwrrwwwrrwwwwwo/owwwwwwwwwwwwwwwwwo/.osswwwsssssssssso./..ooowwwoooooooo.../....owwwo........../....owwo.........../...owwo............/...owo............./..ooo............../...................', {o: INK, w: '#fffdf2', s: '#d9d3e6', r: '#ee3f62'}));
  save('stop', 13, 13, () => { const a = art(13, 13); for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) { const q = Math.hypot(x - 7, y - 6); if (Math.abs(x - 7) < 2 && Math.abs(y - 6) < 2.4) a.dot(x, y, x === 6 ? '#fff0ea' : '#ff4a66'); else if (q < 6.4 && (1 - q / 6.4) * 1.1 > dith(x, y)) a.dot(x, y, '#ff6f86'); } return a; });
  /** 车底下的影子，隔一点画一点 */
  save('shade', 72, 6, () => { const a = art(72, 6); for (let y = 0; y < 6; y++) for (let x = 0; x < 72; x++) { const k = Math.hypot((x - 35.5) / 36, (y - 2.5) / 3); if (k < 1 && (k < 0.72 || (x + y) % 2 === 0)) a.dot(x, y, '#1c2c46'); } return a; });
  /** 傍晚的车灯光，越远越稀 */
  save('beam', 74, 30, () => { const a = art(74, 30); for (let y = 0; y < 30; y++) for (let x = 0; x < 74; x++) { const v = Math.abs(y - 9 - x * 0.13) / (2.4 + x * 0.17), k = (1 - x / 74) * (1 - v) * 1.15; if (v < 1 && k > dith(x, y)) a.dot(x, y, k > 0.7 ? '#fff9d2' : '#ffe68c'); } return a; });
  save('rush', 60, 1, () => { const a = art(60, 1); for (let x = 0; x < 60; x++) if (x > 26 || x > 12 && x % 2 || x % 4 === 0) a.dot(x, 0, '#ffffff'); return a; });
})();
