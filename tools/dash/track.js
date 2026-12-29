/* 赛道：碳纤维壳子上开几块玻璃窗，顶上一排换挡灯；两边露出赛道、路肩和轮胎墙 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const GUN = [[0, '#030405'], [0.2, '#101317'], [0.42, '#262b31'], [0.62, '#4b545d'], [0.82, '#98a3ae'], [1, '#f1f6fa']];
  const ANO = [[0, '#140203'], [0.3, '#570b0a'], [0.55, '#ad1b14'], [0.8, '#f0634a'], [1, '#ffe0d4']];

  /* 四个角切掉的框：左上、右上、右下、左下各切多少。坐标是舞台的，x=0 在正中间 */
  const cut = (x0, y0, x1, y1, a, b, c, d) => [[x0 + a, y0], [x1 - b, y0], [x1, y0 + b], [x1, y1 - c], [x1 - c, y1], [x0 + d, y1], [x0, y1 - d], [x0, y0 + a]];
  const flip = p => p.map(([x, y]) => [-x, y]);
  const P = (g, pts, close) => poly(g, pts.map(([x, y]) => [x + X, y]), close);
  const BODY = cut(-802, 4, 802, 996, 64, 64, 64, 64), RAIL = cut(-793, 13, 793, 987, 60, 60, 60, 60), BAR = cut(-776, 28, 776, 122, 48, 48, 12, 12);
  const REV = cut(-738, 138, 738, 302, 18, 18, 40, 40), MID = cut(-252, 330, 252, 962, 46, 46, 46, 46);
  const DATA = cut(-738, 330, -284, 634, 18, 46, 46, 10), PLOT = cut(-738, 662, -284, 962, 10, 46, 46, 40), MAP = flip(PLOT), PUSH = cut(630, 330, 738, 634, 10, 18, 10, 10);
  const PANES = [REV, MID, DATA, PLOT, MAP, PUSH], GX = 450, GY = 482;
  /* 挡位外面的四个角托：一条折线，另外三个翻过去 */
  const CLAW = [[-146, 456], [-146, 418], [-98, 370], [-44, 370]], CY = 486, claws = f => [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, b]) => f(CLAW.map(([x, y]) => [x * a, CY + (y - CY) * b])));
  /* 转速条：左边矮右边高，70 小格。0~1 走到哪，条有多高 */
  const RX = -700, RW = 1400, RB = 242, RN = 70, tall = t => 24 + 66 * ease(0.2, 0.74, t);
  const PEDAL = [[-208], [208]], PT = 392, PB = 602;

  /** 只在一小块地方做立体，省时间。x y w h 是舞台的坐标 */
  const bit = (g, x, y, w, h, draw, mat, o) => g.drawImage(relief(w, h, G => { G.translate(-x - X, -y); draw(G); }, mat, o), x + X, y);

  /* 路肩离正中多远 */
  const kerb = (s, y) => s > 0 ? 940 + 34 * Math.sin((y - 160) / 290) : 932 + 38 * Math.sin((y + 260) / 320);

  /** 两边的地：柏油、白线、路外的漆面、轮胎印 */
  function ground() {
    const a = noise(3), b = noise(8), c = noise(15);
    return px(W, H, (x, y, o) => {
      const s = x < X ? -1 : 1, u = Math.abs(x - X);
      if (u < 775) { o[0] = o[1] = o[2] = 3; return; }
      const d = u - kerb(s, y), st = a(x / 2.4, y / 2.4, 2), big = b(x / 170, y / 170, 3);
      let v = 74 + 15 * st + 15 * big + Math.max(0, st - 0.38) * 120, r = v * 0.96, g = v, l = v * 1.06;
      if (d > 70) { const q = ease(-0.3, 0.3, c(x / 34, y / 50, 3)); r = v * mix(0.62, 0.42, q); g = v * mix(0.9, 1.12, q); l = v * mix(0.8, 0.88, q); }      // 路外刷了绿漆
      const line = ease(-34, -31, d) * ease(-14, -17, d), worn = ease(-0.6, 0.05, c(x / 22, y / 36, 3));
      if (line > 0) { const k = line * (0.35 + 0.62 * worn); r = mix(r, 205, k); g = mix(g, 208, k); l = mix(l, 208, k); }
      /* 轮胎印：两条顺着走，两条斜着冲出去 */
      let m = 0;
      [[kerb(s, y) - 96 + 22 * Math.sin(y / 190 + s), 30, 0.55], [kerb(s, y) - 150 + 0.34 * (y + 40), 34, 0.78], [kerb(s, y) - 300 + 0.34 * (y + 40), 34, 0.78], [kerb(s, y) + 190 - 0.22 * y, 26, 0.5]].forEach(([p, w, k], i) => {
        const t = Math.abs(u - p) / w; if (t < 1) m = Math.max(m, k * Math.pow(1 - t * t, 0.6) * (0.66 + 0.34 * a((u - p) * 0.42, y / 130 + i * 9)));
      });
      o[0] = r * (1 - m); o[1] = g * (1 - m); o[2] = l * (1 - m);
    });
  }
  /** 路肩：一块红一块白，表面一道道棱 */
  function kerbs(g) {
    const step = 82, wide = 66;
    [0, 1].forEach(odd => {
      const shape = (G, s) => { for (let y = -step + odd * step; y < H + step; y += step * 2) { P(G, [[kerb(s, y) * s, y + 1.5], [(kerb(s, y) + wide) * s, y + 9.5], [(kerb(s, y + step) + wide) * s, y + step + 6.5], [kerb(s, y + step) * s, y + step - 1.5]]); G.fill(); } };
      const n = noise(odd + 40), base = odd ? [232, 234, 232] : [212, 24, 18];
      const paint = MAT.matte((x, y, q) => { const w = ease(0.25, 0.7, n(x / 13, y / 18, 3)), up = 0.8 + 0.2 * n(x / 40, y / 40, 2); for (let i = 0; i < 3; i++) q[i] = mix(base[i], 58, w * 0.7) * up; }, {spec: 0.2, amb: 0.42});
      [-1, 1].forEach(s => bit(g, s > 0 ? 880 : -1070, 0, 190, H, G => shape(G, s), paint, {bevel: 6, k: 1, bump: (x, y) => 2.2 * Math.abs(Math.sin((y + 0.12 * s * x) * Math.PI / 16.4)) + 0.4 * n(x / 3, y / 3), shadow: {blur: 8, y: 4}}));
    });
    /* 压过去留下的黑胶 */
    const n = noise(77);
    g.drawImage(px(W, H, (x, y, o) => { const s = x < X ? -1 : 1, u = Math.abs(x - X), d = u - kerb(s, y); o[0] = o[1] = o[2] = 6; o[3] = 0; if (d < -4 || d > 80) return; let m = 0; [[-150, 0.34], [-300, 0.34]].forEach(([p, k]) => { const t = Math.abs(d - p - k * (y + 40)) / 34; if (t < 1) m = Math.max(m, 0.72 * Math.pow(1 - t * t, 0.6)); }); m = Math.max(m, 0.34 * ease(0.1, 0.7, n(x / 60, y / 90, 3)) * ease(66, 10, d)); o[3] = 255 * m; }), 0, 0);
  }
  /** 轮胎墙：从上面看，一摞一摞的旧轮胎，有几摞刷了红白漆 */
  function tyres(g) {
    const n = noise(52), Q = 124, c = Q / 2, one = ['#2b2d30', '#dcdedc', '#c41d14'].map((color, k) => [0, 1, 2].map(v => {
      const b = hex(color), mat = MAT.matte((x, y, q) => { const r = Math.hypot(x - c, y - c), w = k ? ease(0, 0.5, n(x / 9 + v * 20, y / 9, 2)) : 0; for (let i = 0; i < 3; i++) q[i] = mix(b[i], 40, Math.max(w * 0.85, k && r > 40 ? 0.8 : 0)); }, {spec: 0.32, amb: 0.3, sharp: 12});
      return relief(Q, Q, G => ring(G, c, c, 46, 19), mat, {bevel: 13, smooth: 1.6, bump: (x, y) => { const r = Math.hypot(x - c, y - c), t = Math.atan2(y - c, x - c); return 0.45 * n(x / 2.5 + v * 40, y / 2.5) - 3 * Math.exp(-Math.pow((r - 34) / 1.5, 2)) - 1.8 * Math.exp(-Math.pow((r - 25) / 1.2, 2)) + (r > 40 ? 1.3 * Math.sin(t * 26 + v) : 0); }, shadow: {blur: 16, y: 9, color: 'rgba(0,0,0,.95)'}});
    }));
    [-1, 1].forEach(s => [3, 2, 1, 0].forEach(k => { for (let i = -1; i < 12; i++) { const t = ((i * 7 + k * 5 + (s > 0 ? 3 : 0)) % 11 + 11) % 11; g.drawImage(one[t === 1 ? 2 : t === 0 || t === 2 ? 1 : 0][(i + 3 + k) % 3], X + s * (1106 + k * 84 + 16 * Math.sin((i * 95 + k * 47) / 250 + s)) - c, i * 95 + (k % 2) * 47 - c); } }));
  }

  /** 碳布：两股丝交叉，横竖两种丝反光不一样 */
  function cloth(w, h, s) {
    const n = noise(31);
    return px(w, h, (x, y, o) => {
      const i = x / s | 0, j = y / s | 0, up = ((i + j) & 3) < 2, u = (up ? x % s : y % s) / s, q = ((up ? j + i : i + j) & 1) + (up ? y % s : x % s) / s;
      const hair = 1 + 0.12 * n(up ? x * 0.9 : x / 14, up ? y / 14 : y * 0.9), v = (up ? 46 : 20) * (0.55 + 0.45 * Math.sin(u * Math.PI)) * (0.72 + 0.28 * Math.sin(q * Math.PI / 2)) * hair;
      o[0] = v * 0.95; o[1] = v; o[2] = v * 1.08;
    });
  }
  const box = pts => { const xs = pts.map(p => p[0] + X), ys = pts.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  /** 一块玻璃：上沿压着影子，底下泛一点光 */
  function pane(g, pts, tone, net = 1) {
    const [x0, y0, x1, y1] = box(pts);
    g.save(); P(g, pts); g.clip();
    g.fillStyle = linear(g, 0, y0, 0, y1, [[0, '#040608'], [0.45, '#090d11'], [1, tone || '#111920']]); g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (net) { g.fillStyle = 'rgba(150,190,215,.045)'; for (let y = y0 + 20; y < y1; y += 20) g.fillRect(x0, y, x1 - x0, 1); for (let x = x0 + 20; x < x1; x += 20) g.fillRect(x, y0, 1, y1 - y0); }
    const w = Math.min(x1 - x0, 460), h = y1 - y0; poly(g, [[x0, y0], [x0 + w * 0.86, y0], [x0 + w * 0.86 - h * 0.5, y1], [x0, y1]]); g.fillStyle = linear(g, x0, y0, x0 + w * 0.7, y1, [[0, 'rgba(190,215,235,.085)'], [0.6, 'rgba(190,215,235,.03)'], [1, 'rgba(190,215,235,.008)']]); g.fill();
    g.restore();
  }
  /** 刻进去的细线：一道暗、一道亮 */
  function engrave(g, draw, w = 2) { [[0, 'rgba(0,0,0,.85)'], [w * 0.8, 'rgba(255,255,255,.16)']].forEach(([d, c]) => { g.save(); g.translate(X, d); g.lineWidth = w; g.strokeStyle = c; g.beginPath(); draw(g); g.stroke(); g.restore(); }); }
  /** 带红垫圈的螺丝 */
  function screw(g, x, y, r = 11) {
    const s = Math.ceil(r * 5); g.drawImage(relief(s, s, G => disc(G, s / 2, s / 2, r * 1.5), MAT.metal(ANO, {tex: spun(s / 2, s / 2, 5, 0.1)}), {bevel: r * 0.35, shadow: {blur: r * 0.8, y: r * 0.35}}), X + x - s / 2, y - s / 2);
    bolt(g, X + x, y, r);
  }
  /** 没亮的灯：金属圈里一颗鼓起来的透镜 */
  function lens(g, x, y) {
    const s = 88, c = s / 2;
    g.save(); g.translate(x - c, y - c);
    g.fillStyle = 'rgba(0,0,0,.9)'; disc(g, c, c, 35);
    g.drawImage(relief(s, s, G => ring(G, c, c, 34, 27), MAT.metal(STEEL, {gain: 0.82}), {bevel: 4}), 0, 0);
    g.fillStyle = radial(g, c, c - 4, 2, 27, [[0, '#3a4046'], [0.45, '#1c2024'], [1, '#07090a']]); disc(g, c, c, 27);
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.10)'; for (let r = 9; r < 26; r += 5) { g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); }
    g.fillStyle = '#050607'; g.fillRect(c - 5, c - 5, 10, 10); g.fillStyle = '#4b535b'; g.fillRect(c - 3, c - 3, 6, 6);
    g.fillStyle = linear(g, 0, c - 24, 0, c, [[0, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]); g.beginPath(); g.ellipse(c, c - 13, 15, 9, 0, 0, TAU); g.fill();
    g.restore();
  }
  /** 转速条的小格子，画成白的形状。ox oy 是画布左上角在舞台的哪里 */
  function cells(G, ox, oy) { for (let i = 0; i < RN; i++) { const t = (i + 0.5) / RN, h = tall(t); G.beginPath(); G.roundRect(RX + i * RW / RN + 2.5 - ox, RB - h - oy, RW / RN - 5, h, 2.5); G.fill(); } }

  piece('track-bg', W, H, g => {
    g.drawImage(ground(), 0, 0);
    kerbs(g); tyres(g);
    g.fillStyle = radial(g, X, 430, 760, 1500, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,.12)'], [1, 'rgba(0,0,0,.72)']]); g.fillRect(0, 0, W, H);
    g.fillStyle = linear(g, 0, 0, 0, H, [[0, 'rgba(5,6,7,1)'], [0.12, 'rgba(5,6,7,.3)'], [0.3, 'rgba(5,6,7,0)'], [0.74, 'rgba(5,6,7,.08)'], [0.92, 'rgba(5,6,7,.6)'], [1, 'rgba(5,6,7,1)']]); g.fillRect(0, 0, W, H);

    /* 壳子 */
    const m = layer(W, H, G => { G.fillStyle = '#fff'; P(G, BODY); G.fill(); });
    g.save(); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 60; g.shadowOffsetY = 22; g.drawImage(tint(m, '#000'), 0, 0); g.restore();
    g.drawImage(within(layer(W, H, G => {
      G.drawImage(cloth(1640, H, 8), X - 820, 0);
      G.globalCompositeOperation = 'overlay'; G.fillStyle = linear(G, X - 800, 0, X + 500, H, [[0, 'rgba(255,255,255,.6)'], [0.3, 'rgba(255,255,255,.08)'], [0.5, 'rgba(0,0,0,.4)'], [0.72, 'rgba(255,255,255,.3)'], [1, 'rgba(0,0,0,.45)']]); G.fillRect(0, 0, W, H);
    }), m), 0, 0);
    /* 外圈一道金属边 */
    bit(g, -820, 0, 1640, H, G => { G.lineWidth = 18; G.lineJoin = 'miter'; P(G, RAIL); G.stroke(); }, MAT.metal(GUN, {tex: brushed(5, 0.12, 120)}), {bevel: 6, kind: 'flat', shadow: {blur: 10, y: 4}});

    /* 换挡灯的铝座：一整条，两头用螺丝压住 */
    bit(g, -810, 0, 1620, 170, G => { P(G, BAR); G.fill(); }, MAT.metal(GUN, {tex: brushed(9, 0.14, 160), gain: 0.86}), {bevel: 9, kind: 'flat', shadow: {blur: 20, y: 8}});
    engrave(g, G => { G.moveTo(-690, 39); G.lineTo(690, 39); G.moveTo(-690, 111); G.lineTo(690, 111); });
    for (let i = 0; i < 17; i++) lens(g, X + (i - 8) * 82, 75);
    [-1, 1].forEach(s => screw(g, s * 727, 75, 12));

    /* 玻璃 */
    PANES.forEach((p, i) => pane(g, p, i === 1 ? '#0a0f13' : 0, i !== 1));
    g.fillStyle = radial(g, X + GX, GY - 30, 10, 142, [[0, '#121a21'], [0.7, '#090d11'], [1, '#030405']]); disc(g, X + GX, GY, 142);
    road(g);
    /* 没亮的转速条 */
    g.drawImage(relief(1480, 150, G => cells(G, -740, 140), MAT.matte('#20262c', {spec: 0.5, amb: 0.5}), {bevel: 3, kind: 'flat'}), X - 740, 140);
    /* 踏板条的槽和没亮的格子 */
    PEDAL.forEach(([x]) => {
      g.drawImage(relief(80, 260, G => { G.lineWidth = 6; rr(G, 18, 20, 44, PB - PT + 20, 7); G.stroke(); }, MAT.metal(GUN, {gain: 1.05}), {bevel: 3, shadow: {blur: 6, y: 3}}), X + x - 40, PT - 30);
      g.drawImage(relief(80, 260, G => { for (let i = 0; i < 15; i++) { G.beginPath(); G.roundRect(25, 30 + i * 14, 30, 10.5, 2); G.fill(); } }, MAT.matte('#1f252b', {spec: 0.5, amb: 0.5}), {bevel: 3, kind: 'flat'}), X + x - 40, PT - 30);
    });
    /* 增压条没亮的格子 */
    g.drawImage(relief(80, 260, G => { for (let i = 0; i < 14; i++) { G.beginPath(); G.roundRect(12, 20 + i * 14, 56, 10.5, 2); G.fill(); } }, MAT.matte('#1f252b', {spec: 0.5, amb: 0.5}), {bevel: 3, kind: 'flat'}), X + 684 - 40, 372);
    /* 挡位的四个角托，中间一道槽留给灯条 */
    bit(g, -200, 330, 400, 320, G => { G.lineWidth = 30; G.lineJoin = 'miter'; claws(p => { P(G, p, false); G.stroke(); }); }, MAT.metal(GUN, {tex: brushed(12, 0.1, 80), gain: 1.12}), {bevel: 8, kind: 'flat', smooth: 1.4, shadow: {blur: 16, y: 9, color: 'rgba(0,0,0,.95)'}});
    g.save(); g.lineJoin = 'miter'; [[11, 'rgba(255,255,255,.16)', 1.5], [11, '#020304', 0], [6, '#1a2026', 0]].forEach(([w, c, d]) => { g.save(); g.translate(0, d); g.lineWidth = w; g.strokeStyle = c; claws(p => { P(g, p, false); g.stroke(); }); g.restore(); }); g.restore();
    /* 三块小字牌的槽 */
    [-122, 0, 122].forEach(x => { g.fillStyle = '#04070a'; rr(g, X + x - 52, 902, 104, 42, 7); g.fill(); g.drawImage(relief(140, 80, G => { G.lineWidth = 4; rr(G, 18, 19, 104, 42, 7); G.stroke(); }, MAT.metal(GUN, {gain: 0.95}), {bevel: 2}), X + x - 70, 883); });

    /* 玻璃的边框 */
    bit(g, -770, 110, 1540, 890, G => { G.lineWidth = 15; G.lineJoin = 'miter'; PANES.forEach(p => { P(G, p); G.stroke(); }); }, MAT.metal(GUN, {gain: 1.05}), {bevel: 7, smooth: 1, shadow: {blur: 12, y: 7, color: 'rgba(0,0,0,.95)'}});
    /* 圆表的边：外面滚花，里面抛光 */
    const s = 360, c = s / 2;
    g.drawImage(relief(s, s, G => ring(G, c, c, 168, 142), MAT.metal(GUN, {gain: 0.95}), {bevel: 8, bump: (x, y) => { const r = Math.hypot(x - c, y - c); return r > 154 ? 1.5 * Math.abs(Math.sin(Math.atan2(y - c, x - c) * 60)) : 0; }, shadow: {blur: 14, y: 8}}), X + GX - c, GY - c);
    g.drawImage(relief(s, s, G => ring(G, c, c, 152, 140), MAT.metal(STEEL, {gain: 0.9, tex: spun(c, c, 3, 0.06)}), {bevel: 6}), X + GX - c, GY - c);
    glass(g, X + GX, GY, 140, 0.09);
    [[268, 648], [268, 316], [770, 316], [770, 648]].forEach(([x, y]) => { screw(g, x, y, 9.5); screw(g, -x, y, 9.5); });
    [-1, 1].forEach(s => screw(g, s * 733, 957, 8));
    grain(g, W, H, 0.03);
  }, 0.77);

  /** 中间那块玻璃：底下一片被照亮的柏油 */
  function road(g) {
    g.save(); P(g, MID); g.clip();
    g.fillStyle = radial(g, X, 700, 10, 330, [[0, 'rgba(110,142,168,.26)'], [0.4, 'rgba(66,92,112,.14)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(X - 260, 330, 520, 640);
    const n = noise(61);
    g.drawImage(px(520, 330, (x, y, o) => { const z = 330 / (y + 6), k = n((x - 260) * z / 7, z * 14, 2); o[0] = o[1] = o[2] = 190; o[3] = clamp(0.5 + k) * 20 * ease(0, 60, y) * ease(330, 200, y); }), X - 260, 632);
    g.restore();
  }

  /* 亮着的转速条：平时冷白，红线以后是红的。整条画好，走到哪露到哪。红的只画右边三成 */
  [['track-rev', -740, 1480, '#5fb8ff', [[0, '#8fc4e8'], [0.45, '#e2f3ff'], [1, '#ffffff']]], ['track-rer', 300, 440, '#ff2414', [[0, '#c81208'], [0.45, '#ff3a26'], [1, '#ff8a70']]]].forEach(([name, ox, wide, glow, tones]) => piece(name, wide, 150, (g, w, h) => {
    const m = layer(w, h, G => { G.fillStyle = '#fff'; cells(G, ox, 140); }), t = tint(m, glow);
    g.globalAlpha = 0.55; g.drawImage(soft(t, 13), 0, 0); g.globalAlpha = 0.8; g.drawImage(soft(t, 4), 0, 0); g.globalAlpha = 1;
    g.drawImage(within(layer(w, h, G => { G.fillStyle = linear(G, 0, 12, 0, 102, tones); G.fillRect(0, 0, w, h); }), m), 0, 0);
    g.drawImage(within(layer(w, h, G => { for (let i = 0; i < RN; i++) { const x = RX - ox + i * 20; G.fillStyle = linear(G, x, 0, x + 20, 0, [[0.1, 'rgba(0,0,0,.28)'], [0.4, 'rgba(255,255,255,.35)'], [0.62, 'rgba(255,255,255,0)'], [0.9, 'rgba(0,0,0,.34)']]); G.fillRect(x, 0, 20, h); } }), m), 0, 0);
  }, 0.82));
  /* 转速条最前面那一下亮光 */
  piece('track-head', 80, 100, (g, w, h) => { g.translate(w / 2, h / 2); g.scale(1, h / w); g.fillStyle = radial(g, 0, 0, 0, w / 2, [[0, 'rgba(240,250,255,.95)'], [0.14, 'rgba(200,232,255,.55)'], [0.42, 'rgba(110,190,255,.16)'], [1, 'rgba(80,170,255,0)']]); g.fillRect(-w, -w, w * 2, w * 2); }, 0.8);
  /* 亮着的换挡灯：绿 黄 红 蓝 */
  ['#1fe06a', '#ffb21c', '#ff2a1e', '#2f86ff'].forEach((color, i) => piece('track-l' + i, 200, 200, (g, w) => {
    const c = w / 2, v = hex(color), up = v.map(t => mix(t, 255, 0.55));
    g.fillStyle = radial(g, c, c, 18, 98, [[0, rgba(v, 0.62)], [0.16, rgba(v, 0.4)], [0.42, rgba(v, 0.13)], [1, rgba(v, 0)]]); disc(g, c, c, 99);
    g.fillStyle = radial(g, c, c - 2, 1, 28, [[0, '#fff'], [0.3, rgba(up)], [0.72, rgba(v)], [1, rgba(v.map(t => t * 0.62))]]); disc(g, c, c, 27.5);
    g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,255,255,.26)'; for (let r = 9; r < 27; r += 5) { g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); }
    g.fillStyle = linear(g, 0, c - 25, 0, c - 6, [[0, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); g.beginPath(); g.ellipse(c, c - 15, 14, 8, 0, 0, TAU); g.fill();
  }, 0.8));
  /* 圆表里的点、地图上的点 */
  piece('track-dot', 72, 72, (g, w) => { const c = w / 2; g.fillStyle = radial(g, c, c, 6, c, [[0, 'rgba(70,225,255,.75)'], [0.35, 'rgba(50,200,255,.26)'], [1, 'rgba(40,190,255,0)']]); disc(g, c, c, c); g.fillStyle = radial(g, c - 3, c - 4, 1, 12, [[0, '#fff'], [0.5, '#c9f7ff'], [1, '#35cdf5']]); disc(g, c, c, 11); }, 0.9);
})();
