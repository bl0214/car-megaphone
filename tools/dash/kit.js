'use strict';
/*
 * 画仪表素材用的工具，在电脑的浏览器里跑（tools/make-dash.js 打开）。
 * 画法：先画一个白色的形状，算出每个点离边多远，当成高低，再按材质打光，出来就是有厚度的金属、玉石、塑料。
 * 所有图案都是这里的代码画出来的，没有用别人的图。
 */
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = s => { s = s.replace('#', ''); if (s.length === 3) s = [...s].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(s.substr(i, 2), 16)); };
const rgba = (c, a) => { const v = Array.isArray(c) ? c : hex(c); return `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a === undefined ? 1 : a})`; };

function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }
/** 一张新的画布，画完返回它 */
function layer(w, h, fn) { const c = cv(w, h), g = c.getContext('2d'); g.lineJoin = 'round'; fn(g, c.width, c.height); return c; }

/** 固定种子的随机数：每次画出来都一样 */
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** 梯度噪声。返回 (x, y, 层数) => 大约 -1~1 */
function noise(seed) {
  const r = rng(seed), p = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; const a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const one = (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), i = X & 255, j = Y & 255;
    const d = (h, s, t) => gx[h] * s + gy[h] * t, h0 = p[i] + j, h1 = p[i + 1] + j;
    return 1.5 * mix(mix(d(p[h0], a, b), d(p[h1], a - 1, b), u), mix(d(p[h0 + 1], a, b - 1), d(p[h1 + 1], a - 1, b - 1), u), v);
  };
  return (x, y, n = 1) => { let s = 0, k = 1, t = 0; for (let i = 0; i < n; i++) { s += one(x, y) * k; t += k; k *= 0.5; x = x * 2 + 17.3; y = y * 2 - 9.1; } return s / t; };
}

/** 逐点画。fn(x, y, 出) 往出里写 0~255 的 r g b a */
function px(w, h, fn) {
  const c = cv(w, h), g = c.getContext('2d'), d = g.createImageData(c.width, c.height), a = d.data, o = [0, 0, 0, 255];
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { o[3] = 255; fn(x, y, o); a[i] = o[0]; a[i + 1] = o[1]; a[i + 2] = o[2]; a[i + 3] = o[3]; }
  g.putImageData(d, 0, 0);
  return c;
}
const alphaOf = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, a = new Float32Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a; };

/** 模糊一张画布 */
function soft(c, r) { return layer(c.width, c.height, g => { g.filter = `blur(${r}px)`; g.drawImage(c, 0, 0); }); }
/** 把形状填成一种颜色 */
function tint(c, color) { return layer(c.width, c.height, g => { g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); }); }
/** 只留下形状里面的 */
function within(c, shape) { return layer(c.width, c.height, g => { g.drawImage(c, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(shape, 0, 0); }); }

/** 每个点离形状外面有多远（精确的欧氏距离），边上按透明度补零头 */
function depth(a, w, h) {
  const INF = 1e12, f = new Float64Array(w * h), n = Math.max(w, h), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), q = new Float64Array(n);
  for (let i = 0; i < f.length; i++) f[i] = a[i] < 0.5 ? 0 : INF;
  const pass = (at, step, len) => {
    for (let i = 0; i < len; i++) q[i] = f[at + i * step];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let i = 1; i < len; i++) {
      let s = (q[i] + i * i - q[v[k]] - v[k] * v[k]) / (2 * i - 2 * v[k]);
      while (s <= z[k]) { k--; s = (q[i] + i * i - q[v[k]] - v[k] * v[k]) / (2 * i - 2 * v[k]); }
      v[++k] = i; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let i = 0; i < len; i++) { while (z[k + 1] < i) k++; const t = i - v[k]; f[at + i * step] = t * t + q[v[k]]; }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  const o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.sqrt(Math.min(f[i], 1e9)) - 1 + a[i]);
  return o;
}
/** 三遍方框模糊，差不多就是高斯 */
function smear(a, w, h, r) {
  r = Math.round(r); if (r < 1) return a;
  let s = a, t = new Float32Array(a.length);
  const run = (S, T, at, step, len) => { let sum = 0; const g = i => S[at + (i < 0 ? 0 : i >= len ? len - 1 : i) * step]; for (let i = -r; i <= r; i++) sum += g(i); for (let i = 0; i < len; i++) { T[at + i * step] = sum / (2 * r + 1); sum += g(i + r + 1) - g(i - r); } };
  for (let k = 0; k < 3; k++) { for (let y = 0; y < h; y++) run(s, t, y * w, 1, w); const u = s === a ? new Float32Array(a.length) : s; for (let x = 0; x < w; x++) run(t, u, x, w, h); s = u; }
  return s;
}

/* ---- 材质：给出朝向，说是什么颜色。画布里 y 往下，光从左上来 ---- */

const ramp = stops => { const s = stops.map(([t, c]) => [t, hex(c)]); return (t, o) => { let i = 1; t = clamp(t); while (i < s.length - 1 && s[i][0] < t) i++; const [a, p] = s[i - 1], [b, q] = s[i], k = clamp((t - a) / (b - a || 1)); o[0] = mix(p[0], q[0], k); o[1] = mix(p[1], q[1], k); o[2] = mix(p[2], q[2], k); }; };
const norm = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const L1 = norm(-0.45, -0.75, 0.55), L2 = norm(0.7, 0.55, 0.35), L3 = norm(-0.1, -0.35, 0.93);
/** 影棚：上面一大块柔光，右下一条反光，地是黑的 */
function studio(nx, ny, nz) {
  const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, up = -ry;
  const a = Math.max(0, rx * L1[0] + ry * L1[1] + rz * L1[2]), b = Math.max(0, rx * L2[0] + ry * L2[1] + rz * L2[2]);
  return 0.10 + 0.42 * ease(-0.55, 0.75, up) + 0.75 * Math.pow(a, 14) + 0.30 * Math.pow(a, 3) + 0.34 * Math.pow(b, 10) - 0.13 * ease(0.32, 0, Math.abs(up + 0.18)) + 0.05 * rz;
}
const MAT = {
  /** 金属：tones 从暗到亮；grain 拉丝的深浅 */
  metal: (tones, o = {}) => { const r = ramp(tones), gain = o.gain || 1, tex = o.tex; return (n, x, y, out) => { let e = studio(n[0], n[1], n[2]) * gain; if (tex) e *= tex(x, y); r(e, out); }; },
  /** 漫反射加一点高光：塑料、漆、石头 */
  matte: (base, o = {}) => { const spec = o.spec === undefined ? 0.35 : o.spec, sharp = o.sharp || 26, amb = o.amb || 0.42, B = typeof base === 'function' ? base : (c => (x, y, q) => { q[0] = c[0]; q[1] = c[1]; q[2] = c[2]; })(hex(base)); return (n, x, y, out) => {
    B(x, y, out);
    const d = n[0] * L1[0] + n[1] * L1[1] + n[2] * L1[2], w = amb + (1.32 - amb) * clamp((d + 0.25) / 1.25), rx = 2 * n[2] * n[0], ry = 2 * n[2] * n[1], rz = 2 * n[2] * n[2] - 1, s = spec * Math.pow(Math.max(0, rx * L1[0] + ry * L1[1] + rz * L1[2]), sharp), b = 0.16 * spec * Math.pow(Math.max(0, rx * L2[0] + ry * L2[1] + rz * L2[2]), 6);
    for (let i = 0; i < 3; i++) out[i] = Math.min(255, out[i] * w + 255 * (s + b)); }; }
};
const GOLD = [[0, '#1c0f03'], [0.16, '#4a2c0a'], [0.34, '#8a5a1c'], [0.52, '#c8923a'], [0.7, '#ecc569'], [0.86, '#fbe9ae'], [1, '#fffbe6']];
const STEEL = [[0, '#07080a'], [0.2, '#24282d'], [0.42, '#59616a'], [0.6, '#98a1aa'], [0.8, '#d3d9de'], [1, '#ffffff']];
const IRON = [[0, '#030304'], [0.25, '#121315'], [0.5, '#2c2e31'], [0.7, '#56595d'], [0.88, '#9a9da1'], [1, '#e8e9ea']];
const DARK = [[0, '#050607'], [0.3, '#15181b'], [0.55, '#2a2e33'], [0.78, '#5b626a'], [1, '#b9c0c7']];

/**
 * 立体的形状。draw 画白色的形状；bevel 边缘多宽开始往下弯；
 * kind: round 圆边 / flat 斜边 / dome 整个鼓起来；bump(x,y) 表面的起伏；k 弯得多厉害；smooth 磨多圆
 */
function relief(w, h, draw, mat, o = {}) {
  w = Math.round(w); h = Math.round(h);
  const m = draw instanceof HTMLCanvasElement ? draw : layer(w, h, g => { g.fillStyle = g.strokeStyle = '#fff'; draw(g, w, h); }), a = alphaOf(m), d = depth(a, w, h), b = o.bevel || 10, k = o.k || 1, H = new Float32Array(w * h);
  for (let i = 0; i < H.length; i++) {
    if (!a[i]) continue;
    const t = o.kind === 'dome' ? d[i] / b : Math.min(1, d[i] / b);
    H[i] = o.kind === 'flat' ? t * b : o.kind === 'dome' ? b * Math.sqrt(t) : b * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
  }
  const S = smear(H, w, h, o.smooth === undefined ? 1 : o.smooth), bump = o.bump, c = cv(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), q = img.data, n = [0, 0, 1], out = [0, 0, 0];
  if (bump) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (a[i]) S[i] += bump(x, y);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!a[i]) continue;
    const l = x ? S[i - 1] : S[i], r = x < w - 1 ? S[i + 1] : S[i], u = y ? S[i - w] : S[i], v = y < h - 1 ? S[i + w] : S[i];
    const nx = (l - r) * 0.5 * k, ny = (u - v) * 0.5 * k, len = Math.sqrt(nx * nx + ny * ny + 1);
    n[0] = nx / len; n[1] = ny / len; n[2] = 1 / len;
    mat(n, x, y, out);
    q[i * 4] = out[0]; q[i * 4 + 1] = out[1]; q[i * 4 + 2] = out[2]; q[i * 4 + 3] = a[i] * 255;
  }
  g.putImageData(img, 0, 0);
  if (!o.shadow) return c;
  const s = o.shadow;
  return layer(w, h, G => { G.save(); G.shadowColor = s.color || 'rgba(0,0,0,.8)'; G.shadowBlur = s.blur || 20; G.shadowOffsetX = s.x || 0; G.shadowOffsetY = s.y === undefined ? 8 : s.y; G.drawImage(c, 0, 0); G.restore(); });
}

/* ---- 常用形状 ---- */

function ring(g, x, y, r1, r2) { g.beginPath(); g.arc(x, y, r1, 0, TAU); g.arc(x, y, r2, 0, TAU, true); g.fill(); }
function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function poly(g, pts, close = true) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (close) g.closePath(); }
function radial(g, x, y, r0, r1, stops) { const G = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([t, c]) => G.addColorStop(t, c)); return G; }
function linear(g, x0, y0, x1, y1, stops) { const G = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => G.addColorStop(t, c)); return G; }

/** 发光的线：外面一圈圈晕开，中间发白 */
function neon(g, path, color, w = 3, o = {}) {
  g.save(); g.lineCap = o.cap || 'round'; g.globalCompositeOperation = 'lighter';
  [[7, 0.05], [4.2, 0.09], [2.3, 0.22]].forEach(([k, a]) => { path(g); g.lineWidth = w * k * (o.spread || 1); g.strokeStyle = rgba(color, a * (o.a || 1)); g.stroke(); });
  path(g); g.lineWidth = w; g.strokeStyle = color; g.stroke();
  if (o.core !== 0) { path(g); g.lineWidth = w * 0.4; g.strokeStyle = `rgba(255,255,255,${o.core || 0.55})`; g.stroke(); }
  g.restore();
}
/** 四周压暗 */
function vignette(g, w, h, a = 0.6, r = 0.42) { g.fillStyle = radial(g, w / 2, h / 2, h * r, Math.hypot(w, h) * 0.56, [[0, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${a})`]]); g.fillRect(0, 0, w, h); }
/** 一层细颗粒，免得大面积渐变出现一圈圈色阶 */
function grain(g, w, h, amt, seed = 7) {
  const r = rng(seed), t = px(256, 256, (x, y, o) => { const v = r() * 255; o[0] = o[1] = o[2] = v; o[3] = 255; });
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = amt; g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
}
/** 碳纤维布 */
function carbon(w, h, s = 10, lo = 15, hi = 38) {
  const t = px(s * 4, s * 4, (x, y, o) => { const i = x / s | 0, j = y / s | 0, up = (i + j * 3) % 4 < 2, u = up ? (x % s) / s : (y % s) / s, v = up ? hi : lo, k = 0.72 + 0.28 * Math.sin(u * Math.PI); o[0] = v * k; o[1] = v * k * 1.03; o[2] = v * k * 1.1; });
  return layer(w, h, g => { g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, w, h); });
}
/** 拉丝：横着的细纹，给金属当 tex */
function brushed(seed, amt = 0.12, len = 90) { const n = noise(seed); return (x, y) => 1 + amt * (n(x / len, y * 0.9) + 0.6 * n(x / (len * 0.3), y * 2.1)); }
/** 车出来的同心纹 */
function spun(cx, cy, seed, amt = 0.1) { const n = noise(seed); return (x, y) => { const r = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx); return 1 + amt * n(r * 0.55, 3) + 0.34 * Math.pow(Math.abs(Math.cos(a - 2.2)), 7) - 0.12 * Math.pow(Math.abs(Math.sin(a - 2.2)), 3); }; }
/** 螺丝 */
function bolt(g, x, y, r, tones = STEEL) {
  const s = Math.ceil(r * 3), c = relief(s, s, G => disc(G, s / 2, s / 2, r), MAT.metal(tones), {bevel: r * 0.45, shadow: {blur: r * 0.6, y: r * 0.2}});
  g.drawImage(c, x - s / 2, y - s / 2);
  g.save(); g.translate(x, y); g.rotate(0.4); g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(Math.cos(i * TAU / 6) * r * 0.52, Math.sin(i * TAU / 6) * r * 0.52); g.closePath(); g.fillStyle = 'rgba(0,0,0,.75)'; g.fill(); g.lineWidth = r * 0.08; g.strokeStyle = 'rgba(255,255,255,.18)'; g.stroke(); g.restore();
}
/** 玻璃上的反光 */
function glass(g, x, y, r, a = 0.12) {
  g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.beginPath(); g.ellipse(x - r * 0.1, y - r * 0.62, r * 1.05, r * 0.66, -0.18, 0, TAU);
  g.fillStyle = linear(g, x, y - r, x, y + r * 0.1, [[0, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)']]); g.fill(); g.restore();
}

/* ---- 素材登记：piece(名字, 宽, 高, 画法, 压缩质量) ---- */

const PIECES = {};
function piece(name, w, h, draw, q = 0.86) { PIECES[name] = {w, h, draw, q}; }
/** 画一张，交给外面存 */
async function bake(name) {
  const p = PIECES[name], c = layer(p.w, p.h, p.draw), b = await new Promise(ok => c.toBlob(ok, 'image/webp', p.q));
  return await new Promise(ok => { const r = new FileReader; r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); });
}
