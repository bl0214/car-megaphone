/* 霓虹城：夜空、楼群、湿地面，两块玻璃表盘，六角挡位牌 */
(() => {
  const X = 1400, H = 420, W = 2800, CY = '#2ee9ff', VI = '#8f5bff', PK = '#ff2f9e', BL = '#4a7dff';
  const LAMP = ['#8df0ff', '#ffd6a0', '#ff96dc', '#b9a2ff', '#e6f3ff'];
  const STEELV = [[0, '#04030c'], [0.2, '#120f2a'], [0.42, '#2b2556'], [0.62, '#5c539f'], [0.82, '#aba4ea'], [1, '#ffffff']];
  const mixc = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => mix(v, q[i], t) | 0).join()})`; };
  /** 青 → 紫 → 粉 */
  const HUE = ramp([[0, CY], [0.34, BL], [0.62, VI], [1, PK]]), hue = t => { const o = [0, 0, 0]; HUE(clamp(t), o); return `rgb(${o.map(v => v | 0).join()})`; };

  /* ---- 楼。都用屏幕上的点来量：x 离正中多远，h 比地平线高多少；侧面朝着路，按一点透视往正中缩 ---- */
  let made = null;
  function city() {
    if (made) return made;
    const r = rng(20), C = cv(W, 1000), L = cv(W, 1000), g = C.getContext('2d'), l = L.getContext('2d'), wave = noise(77);
    const pick = a => a[r() * a.length | 0], both = f => { f(g); f(l); };
    const quad = (c, p) => { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.lineTo(p[6], p[7]); c.closePath(); };
    /* 雾：中间粉紫，两边偏蓝；越远越浓 */
    const mist = (x, top) => { const t = clamp(Math.abs(x) / 1250); return top ? mixc('#40207c', '#1f2a78', t) : mixc('#b0389c', '#3a4bb4', t); };
    /** 填一块墙，顺便把灯层里被挡住的擦掉 */
    function wall(path, x, h, fog, lift) {
      l.save(); l.globalCompositeOperation = 'destination-out'; l.fillStyle = '#000'; path(l); l.fill(); l.restore();
      const G = g.createLinearGradient(0, H - h, 0, H + 12);
      G.addColorStop(0, mixc(lift ? '#1a1548' : '#090719', mist(x, 1), fog)); G.addColorStop(0.55, mixc(lift ? '#1f1652' : '#0b0922', mist(x, 1), Math.min(1, fog * 1.15))); G.addColorStop(1, mixc(lift ? '#44216f' : '#1b103f', mist(x, 0), Math.min(0.9, fog + 0.16)));
      path(g); g.fillStyle = G; g.fill();
    }
    /** 侧面上的一点：u 往里 0~1，v 离地平线多高 */
    const side = (x, s) => (u, v) => { const k = 1 / (1 + u * (1 / s - 1)); return [X + x * k, H - v * k]; };
    /** 一面墙上的窗：at(u, v) 给位置，n 列 m 层。led = 整面灯幕，颜色从下往上变 */
    function panes(at, n, m, h0, h1, o) {
      const c1 = pick(o.lamp), c2 = pick(o.lamp), q = r() * 40;
      for (let j = 0; j < m; j++) {
        const row = r(), dens = o.d * (row < 0.12 ? 2.6 : row > 0.72 ? 0.12 : 1), v0 = h0 + (h1 - h0) * (j + (o.led ? 0.12 : 0.26)) / m, v1 = h0 + (h1 - h0) * (j + (o.led ? 0.88 : 0.76)) / m;
        if (o.band && r() < 0.62) { const a = r() * 0.4, b = 0.6 + r() * 0.4, p = [...at(a, v0), ...at(b, v0), ...at(b, v1), ...at(a, v1)], al = (0.2 + 0.5 * r()) * o.a; both(c => { c.globalAlpha = al; c.fillStyle = c1; quad(c, p); c.fill(); }); continue; }
        for (let i = 0; i < n; i++) {
          let al, k, x0 = 0.18, x1 = 0.82;
          if (o.led) { const t = (h0 + (h1 - h0) * j / m) / o.led, f = 0.5 + 0.5 * wave(i / n * 2.2 + q, t * 5 - i / n * 1.4 + q, 2); al = Math.pow(clamp(f * 1.25 - 0.16), 1.7) * 0.95 * o.a; k = hue(o.up ? t : 1 - t); x0 = 0.32; x1 = 0.68; if (al < 0.05) continue; }
          else { if (r() >= dens) continue; al = (0.3 + 0.7 * r() * r()) * o.a; k = r() < 0.8 ? c1 : c2; }
          const p = [...at((i + x0) / n, v0), ...at((i + x1) / n, v0), ...at((i + x1) / n, v1), ...at((i + x0) / n, v1)];
          both(c => { c.globalAlpha = al; c.fillStyle = k; quad(c, p); c.fill(); });
        }
      }
      both(c => { c.globalAlpha = 1; });
    }
    /** 一根灯管 */
    function tube(pts, color, w, a = 1) { both(c => { c.save(); c.globalAlpha = a; c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = color; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.globalAlpha = a * 0.7; c.lineWidth = w * 0.4; c.strokeStyle = '#fff'; c.stroke(); c.restore(); }); }
    function mast(x, h, up, a = 1) { g.strokeStyle = `rgba(150,140,220,${0.75 * a})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X + x, H - h); g.lineTo(X + x, H - h - up); g.stroke(); for (let i = 1; i < 4; i++) { const y = H - h - up * i * 0.2, w = 5 - i; g.beginPath(); g.moveTo(X + x - w, y); g.lineTo(X + x + w, y); g.stroke(); } both(c => { c.fillStyle = `rgba(255,70,110,${a * 0.8})`; disc(c, X + x, H - h - up, 2); }); }
    /** 一个方盒子楼段。b = {x0, x1, h0, h1 底和顶, s 往里缩多少, fog, cell, o 窗} */
    function box(b) {
      const inner = b.x0 >= 0 ? b.x0 : b.x1 <= 0 ? b.x1 : null, a = 1 - b.fog * 0.55, cell = b.cell, h = b.h1 - b.h0, o = Object.assign({d: 0.3, a, lamp: LAMP}, b.o), tall = o.led ? cell * 1.7 : cell;
      if (inner !== null && b.s < 1) {
        const p = side(inner, b.s), q = [...p(0, b.h0), ...p(1, b.h0), ...p(1, b.h1), ...p(0, b.h1)], wide = Math.abs(p(1, 0)[0] - p(0, 0)[0]);
        wall(c => quad(c, q), inner, b.h1, b.fog, 1);
        /* 街上的光把朝路的一面照亮一点 */
        g.save(); quad(g, q); g.clip(); g.fillStyle = linear(g, 0, H - b.h1, 0, H, [[0, 'rgba(255,80,190,0)'], [1, `rgba(255,80,190,${0.30 * a})`]]); g.fillRect(0, 0, W, H + 20); g.restore();
        if (wide > cell * 1.5) panes(p, Math.max(2, Math.round(wide / cell * 1.1)), Math.max(1, Math.round(h / tall)), b.h0, b.h1, Object.assign({}, o, {a: o.a * 0.8}));
      }
      wall(c => { c.beginPath(); c.rect(X + b.x0, H - b.h1, b.x1 - b.x0, h + (b.h0 ? 0 : 14)); }, (b.x0 + b.x1) / 2, b.h1, b.fog, 0);
      if (o.d) panes((u, v) => [X + b.x0 + (b.x1 - b.x0) * u, H - v], Math.max(2, Math.round((b.x1 - b.x0) / cell)), Math.max(1, Math.round(h / tall)), b.h0, b.h1, o);
      /* 底层的店面 */
      if (!b.h0 && b.fog < 0.5) for (let x = b.x0 + 3; x < b.x1 - 6;) { const w = 5 + r() * 12, c0 = pick(['#ffd9a8', '#ff8fd0', '#8fefff', '#fff2dc']), al = 0.35 + 0.6 * r(); both(c => { c.globalAlpha = al * a; c.fillStyle = c0; c.fillRect(X + x, H - 8, Math.min(w, b.x1 - x - 2), 6); c.globalAlpha = 1; }); x += w + 3; }
      /* 转角上的亮边 */
      if (inner !== null) { g.strokeStyle = `rgba(190,170,255,${0.42 * a})`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(X + inner, H - b.h0); g.lineTo(X + inner, H - b.h1); g.stroke(); }
      g.strokeStyle = `rgba(170,150,255,${0.35 * a})`; g.beginPath(); g.moveTo(X + b.x0, H - b.h1); g.lineTo(X + b.x1, H - b.h1); g.stroke();
      if (b.crown) { const p = inner === null ? null : side(inner, b.s)(1, b.h1 - 3); tube([...(p ? [p] : []), [X + (inner === b.x1 ? b.x1 : b.x0), H - b.h1 + 3], [X + (inner === b.x1 ? b.x0 : b.x1), H - b.h1 + 3]], b.crown, b.cw || 2, a); }
      if (b.edge) tube([[X + (inner === null ? b.x0 : inner), H - b.h0], [X + (inner === null ? b.x0 : inner), H - b.h1]], b.edge, b.cw || 2, a);
    }
    /** 几段往上收的塔 */
    function steps(x, w, h, n, b, up = 0.2) { let h0 = 0; for (let i = 0; i < n; i++) { const k = 1 - i * 0.72 / n, h1 = h * (1 - Math.pow(1 - (i + 1) / n, 1.5)); box(Object.assign({}, b, {x0: x - w * k / 2, x1: x + w * k / 2, h0, h1, crown: b.crown && i % 2 === n % 2 ? b.crown : b.crown2})); h0 = h1; } mast(x, h, h * up, 1 - b.fog * 0.5); }
    /** 圆塔：横着的灯带，中间亮两边暗 */
    function drum(x, w, h, b) {
      const a = 1 - b.fog * 0.55, R = w / 2, cap = w * 0.16;
      wall(c => { c.beginPath(); c.moveTo(X + x - R, H + 14); c.lineTo(X + x - R, H - h); c.ellipse(X + x, H - h, R, cap, 0, Math.PI, TAU); c.lineTo(X + x + R, H + 14); c.closePath(); }, x, h, b.fog, 0);
      g.fillStyle = linear(g, X + x - R, 0, X + x + R, 0, [[0, 'rgba(0,0,0,.5)'], [x > 0 ? 0.28 : 0.72, `rgba(160,120,255,${0.36 * a})`], [1, 'rgba(0,0,0,.5)']]); g.fillRect(X + x - R, H - h - cap, w, h + cap + 14);
      const lamp = pick(LAMP);
      for (let y = 12; y < h; y += b.cell) { if (r() < 0.25) continue; const al = (0.2 + 0.7 * r()) * a, p = r() * 0.5, q = p + 0.5 + r() * 0.5; both(c => { c.save(); c.globalAlpha = al; c.lineWidth = b.cell * 0.42; c.strokeStyle = lamp; c.beginPath(); c.ellipse(X + x, H - y, R - 2, cap * (y / h) * 0.8, 0, Math.PI * (1 - p) - 0.12, Math.PI * (1 - Math.min(1, q)) + 0.12, true); c.stroke(); c.restore(); }); }
      [0.34, 0.68, 1].forEach((k, i) => both(c => { c.save(); c.globalAlpha = a; c.lineWidth = 2.6; c.strokeStyle = i === 1 ? PK : CY; c.beginPath(); c.ellipse(X + x, H - h * k, R + 2, cap * k, 0, 0, Math.PI); c.stroke(); c.restore(); }));
      mast(x, h + cap, h * 0.16, a);
    }
    /** 斜顶的刀片楼，外面一圈灯管 */
    function blade(x, w, h, way, color, b) {
      const p = [[x - w / 2, 0], [x - w / 2, way < 0 ? h : h * 0.72], [x + w / 2, way < 0 ? h * 0.72 : h], [x + w / 2, 0]], a = 1 - b.fog * 0.55, path = c => { c.beginPath(); c.moveTo(X + p[0][0], H + 14); p.slice(1, 3).forEach(q => c.lineTo(X + q[0], H - q[1])); c.lineTo(X + p[3][0], H + 14); c.closePath(); };
      const inner = x > 0 ? 1 : 2, s = side(p[inner][0], b.s), q = [...s(0, 0), ...s(1, 0), ...s(1, p[inner][1]), ...s(0, p[inner][1])];
      wall(c => quad(c, q), x, h, b.fog, 1); panes(s, Math.max(3, Math.round(w / b.cell / 2)), Math.round(p[inner][1] / b.cell), 0, p[inner][1], {d: 0.3, a, lamp: LAMP});
      wall(path, x, h, b.fog, 0);
      both(c => { c.save(); path(c); c.clip(); for (let i = 1; i < w / b.cell; i++) { const u = x - w / 2 + i * b.cell; c.globalAlpha = (0.12 + 0.5 * Math.pow(Math.sin(i * 1.7), 2)) * a; c.fillStyle = linear(c, 0, H - h, 0, H, [[0, color], [1, rgba(hex(color), 0.15)]]); c.fillRect(X + u, H - h, Math.max(1.6, b.cell * 0.28), h); } c.restore(); });
      tube([[X + p[0][0], H], ...p.slice(1, 3).map(q => [X + q[0], H - q[1]]), [X + p[3][0], H]], color, 2.4, a);
    }
    /** 外面一层斜拉架子 */
    function lattice(x0, x1, h, n, color, a) { for (let i = 0; i < n; i++) { const y0 = H - h * i / n, y1 = H - h * (i + 1) / n, m = X + (x0 + x1) / 2; tube([[X + x0, y0], [m, y1], [X + x1, y0]], color, 1.8, a); tube([[X + x0, y1], [m, y0], [X + x1, y1]], color, 1.2, a * 0.55); } }
    /** 招牌：圈、尖、横杠这些图形，不是字 */
    function sign(x, y, w, h, color, upright) {
      l.save(); l.globalCompositeOperation = 'destination-out'; l.fillRect(X + x - 3, y - 3, w + 6, h + 6); l.restore();
      g.fillStyle = '#0b0720'; g.fillRect(X + x - 3, y - 3, w + 6, h + 6);
      both(c => { c.save(); c.fillStyle = rgba(color, 0.22); c.fillRect(X + x, y, w, h); c.strokeStyle = color; c.lineWidth = 2; c.strokeRect(X + x, y, w, h); c.restore(); });
      const n = upright ? Math.floor(h / w) : Math.floor(w / h), z = upright ? w : h, q = z * 0.22, first = r() * 4 | 0;
      for (let i = 0; i < n; i++) {
        const bx = X + x + (upright ? 0 : i * z) + q, by = y + (upright ? i * z : 0) + q, m = z - q * 2, k = (i + first) % 4;
        both(c => { c.save(); c.strokeStyle = c.fillStyle = k === 1 ? '#fff' : color; c.lineWidth = Math.max(1.5, z * 0.09); c.beginPath();
          if (k === 0) { c.arc(bx + m / 2, by + m / 2, m * 0.44, 0, TAU); c.stroke(); disc(c, bx + m / 2, by + m / 2, m * 0.16); }
          else if (k === 1) { [0, 0.42].forEach(d => { c.moveTo(bx, by + m * (0.5 + d)); c.lineTo(bx + m / 2, by + m * (0.08 + d)); c.lineTo(bx + m, by + m * (0.5 + d)); }); c.stroke(); }
          else if (k === 2) [0, 1, 2].forEach(j => c.fillRect(bx, by + m * (0.06 + j * 0.34), m * [1, 0.55, 0.8][j], m * 0.18));
          else { c.moveTo(bx + m / 2, by); c.lineTo(bx + m, by + m / 2); c.lineTo(bx + m / 2, by + m); c.lineTo(bx, by + m / 2); c.closePath(); c.stroke(); }
          c.restore(); });
      }
    }
    /** 大屏：一片渐变加几条波 */
    function screen(x, y, w, h, c1, c2) {
      l.save(); l.globalCompositeOperation = 'destination-out'; l.fillRect(X + x - 4, y - 4, w + 8, h + 8); l.restore();
      g.fillStyle = '#070512'; g.fillRect(X + x - 4, y - 4, w + 8, h + 8);
      both(c => {
        c.save(); c.beginPath(); c.rect(X + x, y, w, h); c.clip(); c.globalAlpha = c === l ? 0.4 : 0.8; c.fillStyle = linear(c, X + x, y, X + x + w * 0.4, y + h, [[0, c1], [0.55, '#2a1a6a'], [1, c2]]); c.fillRect(X + x, y, w, h);
        for (let i = 0; i < 9; i++) { c.globalAlpha = 0.16 + i * 0.05; c.strokeStyle = i % 3 ? '#fff' : c1; c.lineWidth = 1.6; c.beginPath(); for (let u = 0; u <= w; u += 4) { const v = y + h * (0.3 + i * 0.055) + Math.sin(u / w * 5 + i * 0.34) * h * 0.13 * (1 - i * 0.05); u ? c.lineTo(X + x + u, v) : c.moveTo(X + x + u, v); } c.stroke(); }
        for (let i = 0; i < 12; i++) { const v = h * (0.05 + 0.2 * Math.abs(Math.sin(i * 1.9))); c.globalAlpha = 0.7; c.fillStyle = i % 4 ? CY : '#fff'; c.fillRect(X + x + w * (0.08 + i * 0.072), y + h * 0.93 - v, w * 0.045, v); }
        c.restore(); c.strokeStyle = 'rgba(200,190,255,.7)'; c.lineWidth = 1.4; c.strokeRect(X + x, y, w, h);
      });
    }
    /** 架空路：两条车灯的光带，底下一排柱子 */
    function viaduct(f, a) {
      const p = []; for (let x = -1400; x <= 1400; x += 14) p.push([X + x, H - f(x), clamp(Math.abs(x) / 900)]);
      g.fillStyle = `rgba(20,12,50,${0.85 * a})`; for (let i = 5; i < p.length; i += 9) g.fillRect(p[i][0] - 2 - p[i][2] * 2, p[i][1], 4 + p[i][2] * 4, H - p[i][1]);
      const line = (c, d, w, s) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1] + d * (0.5 + q[2])) : c.moveTo(q[0], q[1] + d * (0.5 + q[2]))); c.lineWidth = w; c.strokeStyle = s; c.stroke(); };
      l.save(); l.globalCompositeOperation = 'destination-out'; line(l, 0, 8, '#000'); l.restore(); line(g, 0, 9, `rgba(26,16,62,${a})`);
      both(c => { c.save(); c.globalAlpha = a; line(c, -2.4, 1.7, '#ffd9a6'); line(c, 1.6, 1.7, '#ff4f8a'); c.restore(); });
    }
    const haze = (a, top) => { const q = g.createLinearGradient(0, H - top, 0, H + 12); q.addColorStop(0, 'rgba(120,50,170,0)'); q.addColorStop(1, `rgba(170,60,190,${a})`); g.fillStyle = q; g.fillRect(0, H - top, W, top + 12); };
    /** 一排楼：env(x) 最高到哪 */
    function row(z) {
      for (let x = -1440; x < 1440;) {
        const w = mix(z.w[0], z.w[1], r()), at = x + w / 2, t = env(at) * z.k, h = t * (0.36 + 0.64 * Math.pow(r(), 1.2)), far = Math.abs(at), go = far > z.gap + w / 2 && h > 16;
        if (go) {
          const led = r() < z.led, b = {s: z.s, fog: z.fog, cell: z.cell, o: {d: 0.12 + 0.34 * r(), band: r() < 0.25, led: led ? h : 0, up: r() < 0.5}}, kind = r(), color = pick([CY, PK, VI, BL, CY]);
          if (kind < 0.2 && h > 60) steps(at, w, h, 3, Object.assign(b, {crown: r() < 0.6 ? color : 0}));
          else if (kind < 0.27 && h > 80 && z.fog < 0.7) drum(at, w * 0.8, h * 0.9, b);
          else if (kind < 0.37 && h > 80) blade(at, w * 0.86, h, r() < 0.5 ? -1 : 1, color, b);
          else {
            box(Object.assign(b, {x0: x, x1: x + w, h0: 0, h1: h, crown: r() < 0.36 ? color : 0, edge: r() < 0.14 ? color : 0}));
            if (r() < 0.5) box({x0: x + w * 0.2, x1: x + w * 0.62, h0: h, h1: h + 6 + r() * 8, s: z.s, fog: z.fog, cell: 99, o: {d: 0}});
            if (r() < 0.28) mast(x + w * (0.3 + 0.4 * r()), h, 14 + r() * 34, 1 - z.fog * 0.6);
            if (z.fog < 0.45 && r() < 0.4 && h > 70 && !led) { const sw = Math.max(12, w * 0.2), n = 3 + (r() * 3 | 0); sign(at > 0 ? x - 2 : x + w - sw + 2, H - h * 0.86, sw, sw * n, pick([PK, CY, VI, '#ffb347']), true); }
          }
        }
        x += w + z.air * r();
      }
    }
    const lobe = (x, c, w) => Math.exp(-Math.pow((x - c) / w, 2));
    const env = x => { const a = Math.abs(x); return 52 + 165 * lobe(a, 205, 90) + 150 * lobe(a, 430, 150) + 250 * lobe(a, 720, 130) + 310 * lobe(a, 985, 170) + 320 * lobe(a, 1300, 180); };

    row({w: [12, 30], k: 0.64, gap: 6, air: 3, s: 0.97, fog: 0.82, cell: 3.4, led: 0});
    haze(0.30, 170);
    row({w: [20, 44], k: 0.86, gap: 34, air: 8, s: 0.95, fog: 0.62, cell: 4, led: 0.1});
    haze(0.26, 150);
    viaduct(x => 46 + 34 * Math.sin(x / 520 + 0.6) + Math.abs(x) * 0.03, 0.75);
    /* 中间几栋主楼 */
    const mid = {s: 0.90, fog: 0.38, cell: 5};
    steps(-176, 62, 212, 4, Object.assign({}, mid, {crown: CY, crown2: 0, o: {d: 0.4}}));
    blade(-116, 40, 150, -1, VI, mid); drum(128, 40, 168, mid);
    blade(186, 56, 214, 1, PK, mid); box(Object.assign({}, mid, {x0: 228, x1: 268, h0: 0, h1: 150, crown: CY, o: {d: 0.45, led: 150}}));
    row({w: [32, 62], k: 0.92, gap: 214, air: 12, s: 0.92, fog: 0.40, cell: 5, led: 0.24});
    haze(0.20, 130);
    row({w: [46, 92], k: 0.80, gap: 300, air: 34, s: 0.88, fog: 0.17, cell: 6.4, led: 0.3});
    /* 两边近处的大楼 */
    const near = {s: 0.90, fog: 0.05, cell: 7};
    box(Object.assign({}, near, {x0: -1392, x1: -1262, h0: 0, h1: 300, crown: CY, o: {d: 0.3, band: 1}})); drum(-1208, 74, 236, near);
    box(Object.assign({}, near, {x0: -1140, x1: -1012, h0: 0, h1: 338, crown: PK, cw: 3, o: {d: 0.24}})); box({x0: -1112, x1: -1050, h0: 338, h1: 360, s: 0.9, fog: 0.05, cell: 99, o: {d: 0}}); mast(-1080, 360, 30); screen(-1128, H - 316, 104, 150, PK, CY);
    box(Object.assign({}, near, {x0: -968, x1: -906, h0: 0, h1: 236, crown: 0, o: {d: 0.5, led: 236, up: 1}}));
    steps(-836, 92, 344, 5, Object.assign({}, near, {crown: CY, crown2: VI, cw: 2.6, o: {d: 0.34}}), 0.1);
    box(Object.assign({}, near, {x0: 826, x1: 926, h0: 0, h1: 326, crown: CY, cw: 3, o: {d: 0.14}})); lattice(826, 926, 326, 6, CY, 0.75); mast(876, 326, 48);
    box(Object.assign({}, near, {x0: 948, x1: 1010, h0: 0, h1: 214, crown: PK, o: {d: 0.4}})); sign(944, H - 196, 24, 122, '#ffb347', true);
    blade(1078, 96, 368, 1, PK, near); drum(1166, 66, 244, near); steps(1262, 124, 338, 4, Object.assign({}, near, {crown: VI, crown2: PK, cw: 3, o: {d: 0.4, led: 338}}), 0.1);
    haze(0.22, 80);
    /* 楼缝里飞过的灯 */
    for (let i = 0; i < 46; i++) { const x = r() * W, y = H - 40 - r() * 250, w = 4 + r() * 14, c = r() < 0.5 ? '#ffe2b8' : '#ff5f8c', al = 0.2 + r() * 0.4; both(q => { q.globalAlpha = al; q.fillStyle = c; q.fillRect(x, y, w, 1.5); q.globalAlpha = 1; }); }
    /* 街面上一排小灯 */
    for (let x = 4; x < W; x += 7 + r() * 15) { const c = pick(['#ffd6a0', '#ff8fd0', '#9fefff', '#fff']), al = (0.25 + 0.6 * r()) * ease(20, 160, Math.abs(x - X)); both(q => { q.globalAlpha = al; q.fillStyle = c; disc(q, x, H - 1 + r() * 4, 1.3); q.globalAlpha = 1; }); }
    return made = {C, L};
  }

  /** 夜空：越靠近地平线越亮，中间粉、两边蓝 */
  function sky(w, h) {
    const n = noise(21), top = ramp([[0, '#060414'], [0.32, '#0c0929'], [0.6, '#1e114a'], [0.82, '#432069'], [1, '#7c2c88']]), cool = ramp([[0, '#060414'], [0.35, '#0a0c2e'], [0.65, '#141a56'], [0.85, '#263282'], [1, '#4551ab']]), a = [0, 0, 0], b = [0, 0, 0];
    return px(w, h, (x, y, o) => {
      const t = y / H, d = Math.abs(x - X) / 1400, cl = 0.5 + 0.5 * n(x / 460, y / 70, 4), wisp = Math.pow(clamp(cl * 1.6 - 0.42), 1.5) * ease(0.02, 0.6, t);
      top(clamp(t), a); cool(clamp(t), b);
      const k = ease(0.2, 0.95, d + 0.16 * (cl - 0.5)), glow = Math.exp(-Math.pow((x - X) / 430, 2)) * Math.pow(clamp(t), 4);
      o[0] = mix(a[0], b[0], k) + wisp * mix(92, 30, k) + glow * 118; o[1] = mix(a[1], b[1], k) + wisp * mix(26, 42, k) + glow * 40; o[2] = mix(a[2], b[2], k) + wisp * mix(104, 104, k) + glow * 78;
    });
  }

  piece('neon-bg', W, 1000, (g, w, h) => {
    const r = rng(5), {C, L} = city();
    g.fillStyle = '#060414'; g.fillRect(0, 0, w, h);
    g.drawImage(sky(w, H + 14), 0, 0);
    for (let i = 0; i < 380; i++) { const y = Math.pow(r(), 1.5) * 340, a = (1 - y / 370) * (0.25 + 0.75 * r()), s = 0.5 + r() * r() * 1.4; g.fillStyle = `rgba(${r() < 0.3 ? '255,200,240' : '205,220,255'},${a})`; disc(g, r() * w, y, s); }
    /* 楼群背后的光 */
    g.save(); g.globalCompositeOperation = 'lighter';
    [[X, 330, 'rgba(255,70,180,.42)'], [X - 620, 380, 'rgba(120,60,255,.24)'], [X + 640, 380, 'rgba(40,140,255,.22)'], [X - 1080, 330, 'rgba(255,60,170,.20)'], [X + 1110, 330, 'rgba(60,170,255,.20)']].forEach(([x, R, c]) => { g.save(); g.translate(x, H); g.scale(1, 0.62); g.fillStyle = radial(g, 0, 0, 0, R, [[0, c], [1, 'rgba(0,0,0,0)']]); disc(g, 0, 0, R); g.restore(); });
    g.restore();
    /* 楼，再叠上灯晕 */
    const T = layer(w, h, G => { G.drawImage(g.canvas, 0, 0); G.drawImage(C, 0, 0); G.globalCompositeOperation = 'lighter'; [[2, 0.6], [8, 0.62], [26, 0.7]].forEach(([b, a]) => { G.globalAlpha = a; G.drawImage(soft(L, b), 0, 0); }); });
    g.save(); g.beginPath(); g.rect(0, 0, w, H + 8); g.clip(); g.drawImage(T, 0, 0); g.restore();
    /* 湿地面：把上面倒过来，竖着抹开，积水的地方清楚一点 */
    const s = T.getContext('2d').getImageData(0, 0, w, H + 8).data, n = noise(31), gy = H + 6, N = 26;
    const wet = px(w, h - gy, (x, y, o) => {
      const d = y + 1, dx = x - X, gx = dx / (d + 10), gz = 300 / (d + 10), pool = ease(-0.12, 0.38, n(gx * 1.6 + 7, gz * 1.3, 3)), rip = n(gx * 9, gz * 14, 2) * (1.5 + d * 0.05), sm = 3 + d * mix(0.55, 0.22, pool);
      let R = 0, G = 0, B = 0;
      if (d < 560) for (let i = 0; i < N; i++) { const Y = clamp(gy - 6 - d * 0.92 + ((i + 0.5) / N - 0.5) * 2 * sm, 2, H + 5) | 0, Q = clamp(x + rip + ((i * 0.618) % 1 - 0.5) * (2 + d * 0.03), 0, w - 1) | 0, k = (Y * w + Q) * 4; R += s[k]; G += s[k + 1]; B += s[k + 2]; }
      const f = mix(0.34, 0.86, pool) * Math.pow(clamp(1 - d / 560), 1.15) / N, dark = 1 - 0.5 * ease(0, 560, d);
      o[0] = 9 * dark + R * f; o[1] = 7 * dark + G * f; o[2] = 24 * dark + B * f * 1.04;
    });
    g.drawImage(wet, 0, gy);
    g.fillStyle = linear(g, 0, H - 6, 0, H + 34, [[0, 'rgba(255,120,220,0)'], [0.3, 'rgba(255,130,225,.34)'], [1, 'rgba(120,60,220,0)']]); g.fillRect(0, H - 6, w, 40);
    /* 上下收到同一个底色，窄屏接得上 */
    g.fillStyle = linear(g, 0, 640, 0, 980, [[0, 'rgba(6,4,20,0)'], [1, 'rgba(6,4,20,1)']]); g.fillRect(0, 640, w, 360);
    g.fillStyle = linear(g, 0, 18, 0, 100, [[0, 'rgba(6,4,20,1)'], [1, 'rgba(6,4,20,0)']]); g.fillRect(0, 0, w, 100);
    grain(g, w, h, 0.025);
  }, 0.815);

  /* 灯晕单独一张，油门踩下去才亮。只要模糊的，画小了再放大八倍 */
  piece('neon-lit', 350, 90, (g, w, h) => {
    const {L} = city(), t = layer(w, h, G => {
      G.fillStyle = '#000'; G.fillRect(0, 0, w, h); G.globalCompositeOperation = 'lighter';
      const s = soft(L, 24), m = soft(L, 13), put = (c, a) => { G.globalAlpha = a; G.drawImage(c, 0, 0, W, 720, 0, 0, w, h); };
      put(s, 1); put(s, 1); put(s, 0.6); put(m, 1); put(m, 0.5);
      G.save(); G.translate(0, H / 4); G.scale(1, -1); G.globalAlpha = 0.6; G.drawImage(s, 0, 0, W, H, 0, 0, w, H / 8); G.restore();
      G.globalAlpha = 1; G.save(); G.translate(X / 8, H / 8); G.scale(1, 0.42); G.fillStyle = radial(G, 0, 0, 0, 85, [[0, 'rgba(255,90,200,.75)'], [0.4, 'rgba(170,60,230,.32)'], [1, 'rgba(0,0,0,0)']]); disc(G, 0, 0, 85); G.restore();
    }), d = t.getContext('2d').getImageData(0, 0, w, h), q = d.data;
    /* 黑底的光换成带透明的 */
    for (let i = 0; i < q.length; i += 4) { const y = (i / 4 / w | 0), e = ease(0, 6, y) * ease(h, h - 24, y), a = Math.max(q[i], q[i + 1], q[i + 2], 1); q[i] = q[i] / a * 255; q[i + 1] = q[i + 1] / a * 255; q[i + 2] = q[i + 2] / a * 255; q[i + 3] = Math.round(a * 0.95 * e / 3) * 3; }
    g.putImageData(d, 0, 0);
  }, 0.8);

  /* 近处路面上的柔光：中间青、两边紫。远处路会弯，这里只管近处。画小了再放大四倍 */
  piece('neon-road', 410, 185, (g, w, h) => {
    const n = noise(12), c1 = hex(CY), c2 = hex('#c24dff');
    g.drawImage(px(w, h, (x, y, o) => {
      const X0 = (x + 0.5 - w / 2) * 4, Y0 = 440 + y * 4, m = X0 / (Y0 - 417) * 4.6, wet = 0.72 + 0.5 * n(m * 2.2, Y0 / 90, 2), side = Math.abs(Math.abs(m) - 3.45);
      const a = (0.62 * Math.exp(-m * m / 0.9) + 0.20 * Math.exp(-m * m / 6)) * wet, b = (0.52 * Math.exp(-side * side / 0.22) + 0.24 * Math.exp(-side * side / 1.7)) * wet, t = a + b, up = ease(452, 600, Y0) * ease(1176, 960, Y0);
      for (let i = 0; i < 3; i++) o[i] = (c1[i] * a + c2[i] * b) / (t || 1);
      o[3] = Math.round(255 * clamp(t * up) / 2) * 2;
    }), 0, 0);
  }, 0.8);

  /* 表盘：一块深色玻璃，外面一圈金属，里面一道槽放灯格，底下一块弯牌子 */
  piece('neon-dial', 560, 560, (g, w) => {
    const c = w / 2, all = layer(w, w, G => disc(G, c, c, 276)), sector = (G, r1, r2, a, b) => { G.beginPath(); G.arc(c, c, r2, (a - 90) * RAD, (b - 90) * RAD); G.arc(c, c, r1, (b - 90) * RAD, (a - 90) * RAD, true); G.closePath(); G.fill(); };
    const t = layer(w, w, g => {
      g.fillStyle = radial(g, c, c - 30, 20, 264, [[0, '#15124a'], [0.5, '#0a0824'], [0.78, '#0b0a2c'], [1, '#1a1350']]); disc(g, c, c, 264);
      /* 六角底纹，往中间淡掉 */
      g.save(); g.beginPath(); g.arc(c, c, 204, 0, TAU); g.clip(); g.lineWidth = 1.2;
      for (let j = -10; j <= 10; j++) for (let i = -7; i <= 7; i++) { const x = c + i * 36 + (j & 1 ? 18 : 0), y = c + j * 31, d = Math.hypot(x - c, y - c), a = 0.17 * ease(96, 200, d); if (a < 0.01) continue; g.strokeStyle = `rgba(130,120,255,${a})`; g.beginPath(); for (let k = 0; k < 7; k++) g.lineTo(x + 18 * Math.cos((k + 0.5) * TAU / 6), y + 18 * Math.sin((k + 0.5) * TAU / 6)); g.stroke(); }
      g.restore();
      /* 放灯格的槽 */
      g.fillStyle = '#05040f'; ring(g, c, c, 250, 202);
      g.save(); g.beginPath(); g.arc(c, c, 202, 0, TAU); g.clip(); g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.6)'; g.filter = 'blur(5px)'; g.beginPath(); g.arc(c, c + 3, 203, 0, TAU); g.stroke(); g.restore();
      g.lineWidth = 1.5; g.strokeStyle = linear(g, 0, c - 202, 0, c + 202, [[0, 'rgba(150,140,255,.6)'], [1, 'rgba(150,140,255,.15)']]); g.beginPath(); g.arc(c, c, 201, 0, TAU); g.stroke();
      /* 底下的弯牌子 */
      g.drawImage(relief(w, w, G => sector(G, 199, 253, 143, 217), MAT.metal(STEELV, {tex: brushed(8, 0.08, 70), gain: 0.62}), {bevel: 6, smooth: 1, shadow: {blur: 9, y: 2}}), 0, 0);
      g.fillStyle = '#0b0926'; sector(g, 206, 246, 145.5, 214.5);
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = rgba(VI, 0.5); g.lineWidth = 1.4; g.beginPath(); g.arc(c, c, 246, (145.5 - 90) * RAD, (214.5 - 90) * RAD); g.stroke(); g.restore();
      /* 金属圈，左下映青、右上映粉 */
      const hoop = G => { ring(G, c, c, 274, 251); G.save(); G.globalCompositeOperation = 'destination-out'; G.lineWidth = 3; for (let i = 0; i < 4; i++) { const a = (45 + i * 90 - 90) * RAD; [-7, 7].forEach(d => { G.beginPath(); G.moveTo(c + Math.cos(a + d * RAD) * 262, c + Math.sin(a + d * RAD) * 262); G.lineTo(c + Math.cos(a + d * RAD) * 280, c + Math.sin(a + d * RAD) * 280); G.stroke(); }); } G.restore(); };
      const rim = relief(w, w, hoop, MAT.metal(STEELV, {tex: spun(c, c, 4, 0.02), gain: 0.95}), {bevel: 8, smooth: 1.2, shadow: {blur: 12, y: 5}});
      g.drawImage(rim, 0, 0);
      g.save(); g.globalCompositeOperation = 'color'; g.globalAlpha = 0.85; g.drawImage(within(layer(w, w, G => { G.fillStyle = linear(G, 60, w - 60, w - 60, 60, [[0, '#19c8ff'], [0.42, '#5a52d8'], [0.62, '#7a48d8'], [1, '#ff2f9e']]); G.fillRect(0, 0, w, w); }), layer(w, w, G => ring(G, c, c, 274, 251))), 0, 0); g.restore();
      /* 圈里嵌一根灯管 */
      const col = linear(g, 60, w - 60, w - 60, 60, [[0, CY], [0.45, VI], [0.6, VI], [1, PK]]);
      g.save(); g.globalCompositeOperation = 'lighter'; [[13, 0.10], [7, 0.20], [2.2, 1]].forEach(([k, a]) => { g.beginPath(); g.arc(c, c, 259, 0, TAU); g.lineWidth = k; g.globalAlpha = a; g.strokeStyle = col; g.stroke(); }); g.globalAlpha = 0.5; g.lineWidth = 0.8; g.strokeStyle = '#fff'; g.beginPath(); g.arc(c, c, 259, 0, TAU); g.stroke(); g.restore();
      glass(g, c, c, 250, 0.08);
    });
    grain(t.getContext('2d'), w, w, 0.03, 3); g.globalAlpha = 0.94; g.drawImage(within(t, all), 0, 0);
  }, 0.9);

  /* 六角挡位牌。外面的光晕在网页里画，跟着油门亮 */
  const six = (G, c, d, R) => { G.beginPath(); for (let i = 0; i < 6; i++) G.lineTo(c + R * Math.cos(i * TAU / 6), d + R * Math.sin(i * TAU / 6)); G.closePath(); };
  piece('neon-hex', 240, 212, (g, w, h) => {
    const c = w / 2, d = h / 2;
    g.drawImage(relief(w, h, G => { six(G, c, d, 114); G.fill(); }, MAT.metal(STEELV, {tex: brushed(8, 0.10, 60), gain: 0.95}), {bevel: 13, kind: 'flat', smooth: 1}), 0, 0);
    six(g, c, d, 97); g.fillStyle = '#04030c'; g.fill();
    six(g, c, d, 90); g.fillStyle = linear(g, 0, d - 80, 0, d + 80, [[0, '#2a1450'], [0.5, '#120a2c'], [1, '#0a0618']]); g.fill();
    g.save(); six(g, c, d, 90); g.clip(); g.fillStyle = radial(g, c, d + 84, 6, 130, [[0, 'rgba(255,47,158,.42)'], [1, 'rgba(255,47,158,0)']]); g.fillRect(0, 0, w, h);
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,120,200,.13)'; for (let i = 1; i < 5; i++) { six(g, c, d, 90 - i * 11); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.06)'; poly(g, [[c - 90, d - 80], [c + 40, d - 80], [c - 26, d + 80], [c - 90, d + 80]]); g.fill(); g.restore();
    neon(g, G => six(G, c, d, 96), PK, 3.2);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; bolt(g, c + 105 * Math.cos(a), d + 105 * Math.sin(a), 4, STEELV); }
  }, 0.82);

  /* 小屏：削了角的玻璃片，左边一条灯 */
  piece('neon-panel', 360, 120, (g, w, h) => {
    const s = (G, k) => poly(G, [[14 + k, 14 + k], [w - 34 - k * 0.4, 14 + k], [w - 14 - k, 34 + k * 0.4], [w - 14 - k, h - 14 - k], [34 + k * 0.4, h - 14 - k], [14 + k, h - 34 - k * 0.4]]);
    g.save(); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 14; g.shadowOffsetY = 5; s(g, 0); g.fillStyle = '#0a0822'; g.fill(); g.restore();
    g.save(); g.globalCompositeOperation = 'destination-out'; s(g, 0); g.fillStyle = 'rgba(0,0,0,.12)'; g.fill(); g.restore();
    g.fillStyle = linear(g, 0, 14, 0, h - 14, [[0, 'rgba(78,64,176,.55)'], [0.16, 'rgba(34,28,92,.42)'], [1, 'rgba(12,10,40,.25)']]); s(g, 0); g.fill();
    s(g, 3.4); g.lineWidth = 1; g.strokeStyle = 'rgba(150,140,255,.22)'; g.stroke();
    s(g, 0.7); g.lineWidth = 1.6; g.strokeStyle = linear(g, 0, 0, w, h, [[0, 'rgba(70,235,255,.95)'], [0.35, 'rgba(120,110,255,.55)'], [0.7, 'rgba(120,110,255,.4)'], [1, 'rgba(255,60,170,.9)']]); g.stroke();
    neon(g, G => { G.beginPath(); G.moveTo(15, 24); G.lineTo(15, h - 40); }, CY, 3.4);
    neon(g, G => { G.beginPath(); G.moveTo(w - 78, h - 14); G.lineTo(w - 22, h - 14); }, PK, 2);
  }, 0.86);

  /* 指示针：只有外面一截，转轴在 (24, 262) */
  piece('neon-tip', 48, 130, (g, w) => {
    const c = w / 2;
    g.save(); g.filter = 'blur(6px)'; g.fillStyle = 'rgba(255,90,190,.95)'; poly(g, [[c - 5, 16], [c + 5, 16], [c + 4, 84], [c - 4, 84]]); g.fill(); g.restore();
    g.fillStyle = linear(g, 0, 56, 0, 126, [[0, 'rgba(255,150,215,.9)'], [1, 'rgba(255,120,205,0)']]); poly(g, [[c - 2.6, 56], [c + 2.6, 56], [c + 1, 126], [c - 1, 126]]); g.fill();
    g.fillStyle = '#fff'; poly(g, [[c - 4.4, 14], [c + 4.4, 14], [c + 2.8, 70], [c - 2.8, 70]]); g.fill();
    g.fillStyle = '#ffd1ee'; poly(g, [[c - 9, 6], [c + 9, 6], [c, 22]]); g.fill();
  }, 0.9);
})();
