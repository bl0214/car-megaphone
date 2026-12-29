/* 工业：暖灰色的塑料面板，按 12 列的格子开窗；喇叭孔、旋钮、按键、推子都做成实物的样子 */
(() => {
  const X = 1400, W = 2800, H = 1000, SHELL = [221, 213, 199], GAP = '#14110e', RED = '#dc2418';
  const STEEL2 = [[0, '#17181a'], [0.2, '#4b4d50'], [0.4, '#8d8f91'], [0.6, '#bfc0c0'], [0.82, '#ecebe8'], [1, '#ffffff']];

  /* 面板一块一块的，中间留缝：左 上 右 下。坐标是舞台的，x=0 在正中间 */
  const PLATES = [[-753.5, 3, -2.5, 411.5], [2.5, 3, 753.5, 411.5], [-753.5, 416.5, 753.5, 637.5], [-753.5, 642.5, -254.5, 997], [-249.5, 642.5, -2.5, 997], [2.5, 642.5, 753.5, 997],
    [-1149.5, 3, -758.5, 997], [-1430, 3, -1154.5, 997], [758.5, 3, 1149.5, 411.5], [758.5, 416.5, 1149.5, 637.5], [758.5, 642.5, 1149.5, 997], [1154.5, 3, 1430, 997]];
  /* 窗：车速、转速、点阵、条表、液晶、指针表 */
  const GLASS = [[18, 24, 738, 396], [-738, 432, 738, 622], [-738, 658, -270, 976], [18, 658, 360, 976]], LCD = [396, 658, 738, 976], VU = [792, 432, 1116, 622], WINS = [...GLASS, LCD, VU];
  const HORN = [-504, 246], KNOB = [-126, 212], KEYS = [[-180, 714], [-72, 714], [-180, 874], [-72, 874]], DISC = [954, 210];

  const box = (g, b, d, r) => { g.beginPath(); g.roundRect(X + b[0] - d, b[1] - d, b[2] - b[0] + d * 2, b[3] - b[1] + d * 2, r); };
  const n1 = noise(5), n2 = noise(9);
  /** 塑料壳的颜色：左上亮，右下暗，大面积上有一点点不匀 */
  const shell = (x, y, q, k = 1) => { k *= 1.05 - 0.13 * Math.hypot((x - X + 520) / 1700, (y + 80) / 1100) + 0.010 * n1(x / 240, y / 190, 2); q[0] = SHELL[0] * k; q[1] = SHELL[1] * k; q[2] = SHELL[2] * k; };
  const skin = (x, y) => 0.075 * n2(x / 1.5, y / 1.5);
  /** 只在一小块地方做立体，省时间。画的时候坐标还是整张图的 */
  const bit = (g, x, y, w, h, draw, mat, o = {}) => g.drawImage(relief(w, h, G => { G.translate(-x - X, -y); draw(G); }, (n, a, b, q) => mat(n, a + x + X, b + y, q), {...o, bump: o.bump && ((a, b) => o.bump(a + x + X, b + y))}), x + X, y);

  /* 喇叭孔：一圈一圈的 */
  const RINGS = []; for (let k = 0; k < 9; k++) for (let i = 0; i < (k ? k * 6 : 1); i++) { const a = i / (k * 6 || 1) * TAU; RINGS.push([HORN[0] + k * 16.6 * Math.sin(a), HORN[1] - k * 16.6 * Math.cos(a)]); }

  function hole(g, x, y, r) { g.moveTo(X + x + r, y); g.arc(X + x, y, r, 0, TAU); }

  piece('grid-bg', W, H, g => {
    g.fillStyle = GAP; g.fillRect(0, 0, W, H);
    /* 窗里的黑玻璃 */
    GLASS.forEach(b => { box(g, b, 0, 12); g.fillStyle = linear(g, X + b[0], b[1], X + b[0] + 160, b[3], [[0, '#070707'], [1, '#131314']]); g.fill(); });
    dots(g); cells(g); lcd(g); dial(g);
    WINS.forEach(b => frame(g, b));
    bit(g, -470, 430, 70, 200, G => G.fillRect(X - 442, 400, 12, 260), MAT.matte('#3b3936', {spec: 0.5, amb: 0.12}), {bevel: 6, kind: 'flat', shadow: {blur: 10, x: 3, y: 4, color: 'rgba(0,0,0,.9)'}});      // 转速数字和尺子之间的隔板

    /* 面板 */
    const cut = G => {
      WINS.forEach(b => { box(G, b, 0, 14); G.fill(); });
      G.beginPath(); hole(G, ...HORN, 154); KEYS.forEach(k => hole(G, ...k, 43)); hole(G, ...DISC, 164); G.fill();
      [-1039, -869].forEach(x => { G.beginPath(); G.roundRect(X + x - 8, 104, 16, 742, 8); G.fill(); });
      for (let i = 0; i < 11; i++) { G.beginPath(); G.roundRect(X + 798, 670 + i * 28, 312, 14, 7); G.fill(); }
    };
    const plate = relief(W, H, G => { PLATES.forEach(p => { box(G, p, 0, 9); G.fill(); }); G.globalCompositeOperation = 'destination-out'; cut(G); }, MAT.matte(shell, {spec: 0.3, amb: 0.36}), {bevel: 5, smooth: 1, bump: skin});
    g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 12; g.shadowOffsetX = 3; g.shadowOffsetY = 6; g.drawImage(plate, 0, 0); g.restore();

    horn(g); platter(g); keys(g); knob(g);
    PLATES.forEach(p => [[p[0] + 11.5, p[1] + 10.5], [p[2] - 11.5, p[1] + 10.5], [p[0] + 11.5, p[3] - 10.5], [p[2] - 11.5, p[3] - 10.5]].forEach(([x, y], i) => { if (Math.abs(x) < 1400) screw(g, x, y, 5.2, x * 1.7 + y + i); }));
  }, 0.84);

  /** 窗口里一圈黑色的斜边，往里斜下去 */
  function frame(g, b) {
    const x = b[0] - 24, y = b[1] - 24, w = b[2] - b[0] + 48, h = b[3] - b[1] + 48;
    const c = relief(w, h, G => { G.fillRect(0, 0, w, h); G.globalCompositeOperation = 'destination-out'; G.beginPath(); G.roundRect(33, 33, w - 66, h - 66, 6); G.fill(); }, MAT.matte('#3b3936', {spec: 0.5, amb: 0.12}), {bevel: 10, kind: 'flat', smooth: 1});
    g.save(); box(g, b, 1, 13); g.clip(); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 16; g.shadowOffsetX = 5; g.shadowOffsetY = 9; g.drawImage(c, X + x, y); g.restore();
  }

  /** 点阵屏：33 x 22 颗没亮的灯 */
  function dots(g) {
    const s = layer(28, 28, G => { G.fillStyle = '#050505'; disc(G, 14, 14, 10.6); G.fillStyle = radial(G, 11, 10, 1, 12, [[0, '#343231'], [0.5, '#201f1f'], [1, '#141314']]); disc(G, 14, 14, 9.4); });
    for (let r = 0; r < 22; r++) for (let c = 0; c < 33; c++) g.drawImage(s, X - 504 + (c - 16) * 13.4 - 7, 817 + (r - 10.5) * 13.4 - 7, 14, 14);
  }
  /** 条表：四列，每列 14 格没亮的灯条 */
  function cells(g) {
    bit(g, 30, 670, 320, 270, G => { for (let c = 0; c < 4; c++) for (let k = 0; k < 14; k++) { G.beginPath(); G.roundRect(X + 45 + c * 78, 915.6 - k * 17.8, 54, 12.4, 2.5); G.fill(); } },
      MAT.matte((x, y, q) => { const k = (915.6 + 12.4 - y) / 17.8 | 0; q[0] = k > 10 ? 58 : 38; q[1] = k > 10 ? 18 : 37; q[2] = k > 10 ? 15 : 36; }, {spec: 0.35, amb: 0.5}), {bevel: 3});
  }
  /** 液晶屏：灰绿的底 */
  function lcd(g) {
    const n = noise(33), [a, b, c, d] = LCD;
    g.drawImage(px(c - a, d - b, (x, y, o) => { const k = 1.02 - 0.10 * y / 318 - 0.05 * x / 342 + 0.012 * n(x / 1.6, y / 1.6); o[0] = 182 * k; o[1] = 187 * k; o[2] = 168 * k; }), X + a, b);
  }
  /** 小指针表的表面：米白色，底下有灯 */
  function dial(g) {
    const [a, b, c, d] = VU; g.save(); box(g, VU, 0, 12); g.clip();
    g.fillStyle = radial(g, X + 954, 640, 20, 260, [[0, '#fff3d6'], [0.55, '#efe1bf'], [1, '#c9b991']]); g.fillRect(X + a, b, c - a, d - b);
    g.translate(X + 954, 690);
    const arc = (r, p, q, w, color) => { g.beginPath(); g.arc(0, 0, r, (p - 90) * RAD, (q - 90) * RAD); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
    arc(178, -40, 20, 3, '#26231e'); arc(178, 20, 40, 8, RED);
    for (let i = 0; i <= 20; i++) { const t = (-40 + 4 * i) * RAD, l = i % 5 ? 11 : 22; g.beginPath(); g.moveTo(178 * Math.sin(t), -178 * Math.cos(t)); g.lineTo((178 + l) * Math.sin(t), -(178 + l) * Math.cos(t)); g.lineWidth = i % 5 ? 2 : 3.5; g.strokeStyle = i > 15 ? RED : '#26231e'; g.stroke(); }
    g.restore();
  }

  /** 圆喇叭：一块微微凹进去的圆板，上面打孔 */
  function horn(g) {
    const [cx, cy] = HORN, R = 151;
    g.fillStyle = '#0c0a09'; disc(g, X + cx, cy, R - 1);
    bit(g, cx - 160, cy - 160, 320, 320, G => { disc(G, X + cx, cy, R); G.globalCompositeOperation = 'destination-out'; G.beginPath(); RINGS.forEach(p => hole(G, p[0], p[1], 5.4)); G.fill(); },
      MAT.matte((x, y, q) => shell(x, y, q, 0.985 + 0.10 * ((x - X - cx) * 0.5 + (y - cy) * 0.8) / R), {spec: 0.3, amb: 0.34}), {bevel: 2.6, smooth: 1, bump: skin});
  }
  /** 转盘：铝的外圈，黑胶皮的盘面，一圈圈细纹 */
  function platter(g) {
    const [cx, cy] = DISC, n = noise(14), s = 330, c = s / 2;
    g.fillStyle = '#0a0908'; disc(g, X + cx, cy, 163);
    g.drawImage(relief(s, s, G => disc(G, c, c, 157), MAT.metal(STEEL2, {gain: 1.25, tex: spun(c, c, 6, 0.10)}), {bevel: 6}), X + cx - c, cy - c);
    g.drawImage(px(s, s, (x, y, o) => {
      const r = Math.hypot(x - c + 0.5, y - c + 0.5), a = Math.atan2(y - c, x - c); o[3] = 255 * clamp(128 - r); if (r > 129) return;
      const wave = 0.5 + 0.5 * Math.sin(r * 1.9), band = 1 - 0.55 * ease(1.2, 0.2, Math.abs(((r - 56) % 24 + 24) % 24 - 12) - 9.8), sheen = Math.pow(Math.abs(Math.cos(a - 0.95)), 9) + 0.5 * Math.pow(Math.abs(Math.cos(a + 0.35)), 16);
      const v = (18 + 9 * wave) * band + sheen * (46 + 30 * wave) * band * (0.75 + 0.25 * n(r * 0.7, 2)); o[0] = v * 1.02; o[1] = v; o[2] = v * 0.97;
    }), X + cx - c, cy - c);
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; g.beginPath(); g.arc(X + cx, cy, 129, 0, TAU); g.stroke();
  }

  /** 圆按键，没亮的时候是深灰的 */
  function keys(g) {
    KEYS.forEach(([x, y]) => {
      g.fillStyle = '#090807'; disc(g, X + x, y, 41);
      bit(g, x - 56, y - 56, 112, 112, G => disc(G, X + x, y, 38), MAT.matte('#46433f', {spec: 0.5, amb: 0.3, sharp: 16}), {bevel: 24, smooth: 3, k: 0.8, shadow: {blur: 8, y: 5, x: 2, color: 'rgba(0,0,0,.9)'}});
    });
  }
  /** 旋钮：外圈滚花，顶上是车出来的铝 */
  function knob(g) {
    const [x, y] = KNOB, s = 240, c = s / 2;
    [[34, 22, 34, 0.42], [12, 8, 12, 0.5], [2, 2, 5, 0.6]].forEach(([dy, dx, blur, a]) => { g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = `rgba(30,22,14,${a})`; disc(g, X + x + dx, y + dy, 75); g.restore(); });
    g.drawImage(relief(s, s, G => disc(G, c, c, 77), MAT.matte('#33312f', {spec: 0.65, amb: 0.22, sharp: 14}), {bevel: 18, smooth: 1, bump: (a, b) => { const q = Math.hypot(a - c, b - c); return q > 58 ? 2.6 * Math.abs(Math.sin(Math.atan2(b - c, a - c) * 30)) * ease(58, 64, q) : 0; }}), X + x - c, y - c);
    g.fillStyle = 'rgba(0,0,0,.6)'; disc(g, X + x, y + 1, 60);
    g.drawImage(relief(s, s, G => disc(G, c, c, 57), MAT.metal(STEEL2, {gain: 1.2, tex: spun(c, c, 12, 0.09)}), {bevel: 5}), X + x - c, y - c);
  }
  /** 小螺丝：一字槽，沉在坑里 */
  function screw(g, x, y, r, a) {
    const s = 24, c = 12; g.save(); g.translate(X + x, y);
    g.fillStyle = 'rgba(30,24,18,.75)'; disc(g, 0, 0, r + 1.6); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(0, 0, r + 1.9, 0.1, 1.9); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.6)'; g.stroke();
    g.drawImage(relief(s * 2, s * 2, G => disc(G, s, s, r * 2), MAT.metal(STEEL2, {gain: 1.1}), {bevel: 5}), -c, -c, s, s);
    g.rotate(a); g.fillStyle = 'rgba(20,16,12,.9)'; g.fillRect(-r * 0.8, -0.9, r * 1.6, 1.8); g.restore();
  }

  /* 亮着的按键：白、红 */
  [['#fff4dc', '#ffe9bd'], ['#ff5140', '#ff1d10']].forEach(([mid, edge], i) => piece('grid-key' + i, 150, 150, (g, w, h) => {
    const c = 75, a = hex(mid), b = hex(edge);
    g.fillStyle = radial(g, c, c, 34, 74, [[0, rgba(edge, i ? 0.6 : 0.5)], [0.4, rgba(edge, 0.2)], [1, rgba(edge, 0)]]); g.fillRect(0, 0, w, h);
    g.drawImage(relief(w, h, G => disc(G, c, c, 38), MAT.matte((x, y, q) => { const t = Math.hypot(x - c + 4, y - c + 5) / 40; for (let k = 0; k < 3; k++) q[k] = mix(mix(a[k], 255, 0.4), b[k] * 0.92, ease(0.1, 1, t)); }, {spec: 0.4, amb: 0.82, sharp: 16}), {bevel: 24, smooth: 3, k: 0.8}), 0, 0);
  }, 0.84));
  /* 推子的帽：中间一道白线、一道红线 */
  ['#f3efe6', RED].forEach((ink, i) => piece('grid-cap' + i, 150, 130, (g, w, h) => {
    [[16, 10, 14, 0.5], [5, 3, 5, 0.6]].forEach(([dy, dx, blur, a]) => { g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = `rgba(25,18,12,${a})`; rr(g, 34 + dx, 32 + dy, 82, 58, 8); g.fill(); g.restore(); });
    g.drawImage(relief(w, h, G => { rr(G, 33, 31, 84, 60, 7); G.fill(); }, MAT.matte('#383634', {spec: 0.55, amb: 0.2, sharp: 14}), {bevel: 9, smooth: 1.4, bump: (x, y) => { const d = Math.abs(y - 61); return x > 40 && x < 110 && d > 8 && d < 25 ? 1.5 * Math.abs(Math.sin(d * 0.62)) : 0; }}), 0, 0);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(37, 57, 76, 8); g.fillStyle = ink; g.fillRect(37, 58.5, 76, 5);
  }, 0.84));
  /* 转速窗里的红指针 */
  piece('grid-needle', 60, 170, (g, w, h) => {
    g.save(); g.filter = 'blur(5px)'; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(34, 0, 9, h); g.restore();
    g.fillStyle = linear(g, 6, 0, 54, 0, [[0, 'rgba(255,50,30,0)'], [0.5, 'rgba(255,50,30,.42)'], [1, 'rgba(255,50,30,0)']]); g.fillRect(0, 0, w, h);
    g.drawImage(relief(w, h, G => G.fillRect(26, -10, 8, h + 20), MAT.matte('#f02a1a', {spec: 0.8, amb: 0.75, sharp: 8}), {bevel: 4}), 0, 0);
    g.fillStyle = 'rgba(255,190,170,.7)'; g.fillRect(28.5, 0, 1.6, h);
  }, 0.86);
  /* 一个孔、一个亮着的孔，做成小贴图铺开：两边的喇叭 */
  piece('grid-hole', 36, 36, g => {
    g.save(); g.filter = 'blur(1px)'; g.fillStyle = 'rgba(255,255,255,.85)'; disc(g, 19.4, 20.2, 11.6); g.fillStyle = 'rgba(70,58,44,.6)'; disc(g, 16.8, 16, 11.4); g.restore();
    g.fillStyle = linear(g, 10, 7, 24, 29, [[0, '#040303'], [1, '#1d1916']]); disc(g, 18, 18, 10.8);
  }, 0.9);
  piece('grid-spot', 36, 36, g => {
    g.fillStyle = radial(g, 18, 18, 8, 18, [[0, 'rgba(255,44,26,.55)'], [1, 'rgba(255,44,26,0)']]); g.fillRect(0, 0, 36, 36);
    g.fillStyle = radial(g, 18, 18, 0, 10.8, [[0, '#ffc4b2'], [0.45, '#ff4a34'], [1, '#d81a0e']]); disc(g, 18, 18, 10.8);
  }, 0.9);
})();
