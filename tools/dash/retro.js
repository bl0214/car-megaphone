/* 八零：一整块拉丝铝，开几扇黑玻璃窗；上面一道大拱是转速和车速，下面是条表、线框路、滚轮里程和指示灯 */
(() => {
  const X = 1400, W = 2800, H = 1000, CY = 610;
  const ALU = [[0, '#0d0f10'], [0.16, '#2b3033'], [0.36, '#5c6468'], [0.55, '#8b9498'], [0.78, '#c9d0d2'], [1, '#ffffff']];
  const CHROME = [[0, '#060708'], [0.22, '#2c3235'], [0.45, '#7d868a'], [0.65, '#c6cdd0'], [0.85, '#f4f7f8'], [1, '#ffffff']];

  /* 窗户的形状。d 往外放大多少 */
  const arch = (g, d = 0) => { g.beginPath(); g.moveTo(X - 742 - d, CY); g.ellipse(X, CY, 742 + d, 576 + d, 0, Math.PI, 0); g.lineTo(X + 742 + d, 624); g.arcTo(X + 742 + d, 650 + d, X, 650 + d, 24 + d); g.arcTo(X - 742 - d, 650 + d, X - 742 - d, CY, 24 + d); g.closePath(); };
  const win = (x, y, w, h, r) => (g, d = 0) => rr(g, X + x - d, y - d, w + d * 2, h + d * 2, r + d);
  const METER = win(-742, 690, 470, 274, 22), TUBE = win(-238, 690, 476, 274, 44), LAMP = win(552, 690, 190, 274, 22), DRUM = win(286, 700, 236, 72, 10), MEMO = win(286, 838, 236, 126, 16);
  const HOLES = [arch, METER, TUBE, LAMP, DRUM, MEMO];
  /* 拱顶两角的长槽，和两翼的风口 */
  const slots = (g, ink) => [-1, 1].forEach(s => { for (let i = 0; i < 6; i++) { const y = 132 + i * 28, x = 742 * Math.sqrt(1 - Math.pow((CY - y - 14) / 576, 2)) + 34; rr(g, s > 0 ? X + x : X - 750, y, 750 - x, 12, 6); g[ink](); } });
  const VENT = s => win(s > 0 ? 846 : -1146, 92, 300, 520, 34);

  const bit = (g, x, y, w, h, draw, mat, o) => g.drawImage(relief(w, h, G => { G.translate(-x - X, -y); draw(G); }, mat, o), x + X, y);
  /** 放大一倍做再缩回来：弧线的边不起波纹 */
  const fine = (g, x, y, w, h, draw, mat, o) => { const s = o.shadow; g.save(); g.imageSmoothingQuality = 'high'; g.drawImage(relief(w * 2, h * 2, G => { G.scale(2, 2); G.translate(-x - X, -y); draw(G); }, (n, a, b, q) => mat(n, a / 2, b / 2, q), {...o, bevel: o.bevel * 2, smooth: (o.smooth || 1) * 2, shadow: s && {blur: s.blur * 2, y: s.y * 2, color: s.color}}), x + X, y, w, h); g.restore(); };
  /** 刻进去的细线：一道暗、一道亮 */
  function engrave(g, draw, w = 2.4) { [[0, 'rgba(0,0,0,.7)'], [w * 0.9, 'rgba(255,255,255,.34)']].forEach(([d, c]) => { g.save(); g.translate(X, d); g.lineWidth = w; g.strokeStyle = c; g.beginPath(); draw(g); g.stroke(); g.restore(); }); }
  /** 十字螺丝 */
  function screw(g, x, y, r, a) {
    const s = Math.ceil(r * 4), c = s / 2; g.save(); g.translate(X + x, y);
    g.fillStyle = 'rgba(0,0,0,.55)'; disc(g, 0, 1, r * 1.22);
    g.drawImage(relief(s, s, G => disc(G, c, c, r), MAT.metal(CHROME, {gain: 0.9, tex: spun(c, c, 4, 0.12)}), {bevel: r * 0.5}), -c, -c);
    g.rotate(a); g.fillStyle = 'rgba(8,10,11,.88)'; g.fillRect(-r * 0.6, -r * 0.13, r * 1.2, r * 0.26); g.fillRect(-r * 0.13, -r * 0.6, r * 0.26, r * 1.2); g.restore();
  }

  /* 四块指示灯，没亮时的底色 */
  const PLATES = [[704, '#12291f'], [768, '#12291f'], [832, '#33240c'], [896, '#33110c']];
  /** 滚花旋钮 */
  function knob(g, x, y, r) {
    const s = r * 3, c = s / 2;
    g.fillStyle = 'rgba(0,0,0,.5)'; disc(g, X + x, y + 2, r * 1.2);
    g.drawImage(relief(s, s, G => disc(G, c, c, r), MAT.metal(ALU, {gain: 1.3, tex: spun(c, c, 8, 0.05)}), {bevel: r * 0.3, bump: (a, b) => { const q = Math.hypot(a - c, b - c); return q > r * 0.72 ? 1.7 * Math.abs(Math.sin(Math.atan2(b - c, a - c) * 32)) : 0; }, shadow: {blur: 22, y: 14}}), X + x - c, y - c);
    g.drawImage(relief(s, s, G => disc(G, c, c, r * 0.66), MAT.metal(CHROME, {gain: 0.85, tex: spun(c, c, 12, 0.10)}), {bevel: 7}), X + x - c, y - c);
    g.save(); g.translate(X + x, y); g.rotate(-0.7); g.fillStyle = '#0c0f0f'; g.fillRect(-3, -r * 0.6, 6, r * 0.34); g.restore();
  }

  piece('retro-bg', W, H, g => {
    /* 先铺窗里的黑玻璃：上暗下亮一点，带着一点绿 */
    g.fillStyle = '#050706'; g.fillRect(0, 0, W, H);
    g.save(); arch(g); g.clip(); g.fillStyle = radial(g, X, 660, 60, 800, [[0, '#0d1d18'], [0.5, '#081210'], [1, '#030605']]); g.fillRect(0, 0, W, 700);
    g.fillStyle = 'rgba(150,255,215,.035)'; for (let y = 200; y < 640; y += 92) g.fillRect(0, y, W, 1.6);                      // 荧光管里横着的灯丝
    g.restore();
    [METER, LAMP, MEMO].forEach(f => { f(g); g.fillStyle = linear(g, 0, 690, 0, 964, [[0, '#040706'], [1, '#0b1714']]); g.fill(); });
    TUBE(g); g.fillStyle = radial(g, X, 820, 10, 300, [[0, '#0d2219'], [0.6, '#07130e'], [1, '#020403']]); g.fill();
    DRUM(g); g.fillStyle = '#060707'; g.fill();

    /* 铝板：开着洞，洞口往里弯 */
    const n = noise(21), hair = brushed(17, 0.085, 210), tex = (x, y) => hair(x, y) * (1 + 0.16 * Math.sin((x - X) / 330 + 0.9) + 0.10 * Math.sin((x - X) / 121 + y / 900) + 0.05 * n(x / 90, y / 60)) * (1.10 - 0.26 * y / H);
    const plate = relief(W, H, G => { G.fillRect(-60, -60, W + 120, H + 120); G.globalCompositeOperation = 'destination-out'; HOLES.forEach(f => { f(G, 9); G.fill(); }); [-1, 1].forEach(s => { VENT(s)(G, 6); G.fill(); }); }, MAT.metal(ALU, {tex, gain: 1.56}), {bevel: 11, smooth: 3.4, k: 1.05});
    g.save(); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 26; g.shadowOffsetY = 12; g.drawImage(plate, 0, 0); g.restore();
    /* 窗口镶一圈亮边 */
    fine(g, -780, 10, 1560, 990, G => { G.lineWidth = 9; HOLES.forEach(f => { f(G, 4); G.stroke(); }); }, MAT.metal(CHROME, {gain: 1.02}), {bevel: 4.5, smooth: 0.8, shadow: {blur: 9, y: 5, color: 'rgba(0,0,0,.9)'}});
    /* 拱脚快竖直的那一小段有波纹，顺着边上下抹平 */
    const was = layer(W, 130, G => G.drawImage(g.canvas, 0, -520));
    g.save(); g.beginPath(); g.rect(0, 540, W, 76); g.clip(); arch(g, 10); g.clip(); arch(g, -2); g.rect(0, 0, W, H); g.clip('evenodd');
    for (let i = 0; i < 17; i++) { g.globalAlpha = 1 / (i + 1); g.drawImage(was, 0, 520 + i - 8); } g.restore();
    g.fillStyle = '#040505'; slots(g, 'fill');
    bit(g, -780, 110, 1560, 220, G => { G.lineWidth = 4; slots(G, 'stroke'); }, MAT.metal(ALU, {gain: 1.2}), {bevel: 2});
    /* 接缝 */
    engrave(g, G => { G.moveTo(-1400, 671); G.lineTo(-262, 671); G.moveTo(262, 671); G.lineTo(1400, 671); [-1, 1].forEach(s => { G.moveTo(s * 806, 0); G.lineTo(s * 806, H); }); });
    /* 两翼三道细漆线 */
    ['#b23a26', '#c98a24', '#2c8f72'].forEach((c, i) => { g.fillStyle = c; g.globalAlpha = 0.8; [-1, 1].forEach(s => g.fillRect(s > 0 ? X + 809 : 0, 677 + i * 6, 591, 4)); g.globalAlpha = 1; });
    vents(g);
    PLATES.forEach(([y, c]) => { bit(g, 552, y - 8, 190, 76, G => { rr(G, X + 566, y, 162, 54, 7); G.fill(); }, MAT.matte(c, {spec: 0.5, amb: 0.5}), {bevel: 6, shadow: {blur: 6, y: 3}}); });
    [-1, 1].forEach(s => knob(g, s * 1290, 826, 74));
    [[766, 40], [766, 690], [766, 962], [830, 50], [1177, 50], [830, 644], [1177, 644], [830, 962], [1177, 962]].forEach(([x, y], i) => { screw(g, x, y, 11, 0.5 + i); screw(g, -x, y, 11, 1.1 + i * 0.7); });
    g.fillStyle = linear(g, 0, 0, 0, H, [[0, 'rgba(0,0,0,.34)'], [0.05, 'rgba(0,0,0,0)'], [0.9, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.5)']]); g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X, 480, 760, 1520, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.62)']]); g.fillRect(0, 0, W, H);
  }, 0.86);

  /** 两翼：风口里一片片叶子，底下一排竖条 */
  function vents(g) {
    [-1, 1].forEach(s => {
      const x = s > 0 ? 846 : -1146, f = VENT(s);
      g.save(); f(g); g.clip(); g.fillStyle = linear(g, 0, 92, 0, 612, [[0, '#010202'], [1, '#0a0c0c']]); g.fillRect(0, 0, W, H);
      bit(g, x - 20, 80, 340, 550, G => { for (let i = 0; i < 12; i++) { G.beginPath(); G.roundRect(X + x - 8, 104 + i * 43, 316, 25, 9); G.fill(); } }, MAT.matte('#33393b', {spec: 0.5, amb: 0.34}), {bevel: 12, shadow: {blur: 12, y: 13, color: 'rgba(0,0,0,.95)'}});
      g.restore();
      bit(g, x + 118, 300, 64, 110, G => { rr(G, X + x + 134, 316, 32, 70, 9); G.fill(); }, MAT.metal(ALU, {gain: 1.3}), {bevel: 9, bump: (a, b) => 1.6 * Math.abs(Math.sin(b * 0.42)), shadow: {blur: 12, y: 8}});
      bit(g, x - 14, 78, 328, 550, G => { G.lineWidth = 9; f(G, 2); G.stroke(); }, MAT.metal(CHROME, {gain: 0.95}), {bevel: 4.5, shadow: {blur: 9, y: 5}});
      /* 底下的竖条和外侧的竖条 */
      const rib = G => { for (let i = 0; i < 12; i++) { rr(G, X + x + 6 + i * 25.4, 712, 11, 230, 5.5); G.fill(); } for (let i = 0; i < 8; i++) { rr(G, X + (s > 0 ? 1202 + i * 25 : -1213 - i * 25), 96, 11, 510, 5.5); G.fill(); } };
      g.fillStyle = '#060707'; rib(g);
      bit(g, s > 0 ? 830 : -1400, 60, 570, 900, G => { G.lineWidth = 4; for (let i = 0; i < 12; i++) { rr(G, X + x + 6 + i * 25.4, 712, 11, 230, 5.5); G.stroke(); } for (let i = 0; i < 8; i++) { rr(G, X + (s > 0 ? 1202 + i * 25 : -1213 - i * 25), 96, 11, 510, 5.5); G.stroke(); } }, MAT.metal(ALU, {gain: 1.15}), {bevel: 2});
    });
  }

  /* 亮着的指示灯：绿 黄 红 */
  ['#35f0a0', '#ffae2a', '#ff3b26'].forEach((color, i) => piece('retro-lamp' + i, 222, 114, (g, w, h) => {
    const v = hex(color), up = v.map(t => mix(t, 255, 0.6)), m = layer(w, h, G => { G.fillStyle = '#fff'; rr(G, 30, 30, 162, 54, 7); G.fill(); });
    g.globalAlpha = 0.6; g.drawImage(soft(tint(m, color), 14), 0, 0); g.globalAlpha = 1;
    g.drawImage(relief(w, h, m, MAT.matte((x, y, q) => { const t = Math.hypot((x - w / 2) / 95, (y - h / 2) / 36); for (let k = 0; k < 3; k++) q[k] = mix(up[k], v[k], clamp(t)) * 0.95; }, {spec: 0.35, amb: 0.8}), {bevel: 6}), 0, 0);
  }, 0.84));
  /* 里程的滚轮：黑底白字，小数两位是白底黑字 */
  [['retro-drum', '#141615', '#f1efe6'], ['retro-drum2', '#dcd8ca', '#141414']].forEach(([name, back, ink]) => piece(name, 36, 660, (g, w, h) => {
    const n = noise(4); g.drawImage(px(w, h, (x, y, o) => { const b = hex(back), k = 0.94 + 0.06 * n(x / 5, y / 5) - 0.35 * Math.pow(Math.abs(x / w - 0.5) * 2, 8); for (let i = 0; i < 3; i++) o[i] = b[i] * k; }), 0, 0);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '56px BarlowCondensed';
    for (let i = 0; i < 11; i++) { g.fillText(String(i % 10), w / 2, i * 60 + 32); g.globalAlpha = 0.14; g.fillRect(0, i * 60, w, 1.5); g.globalAlpha = 1; }
  }, 0.86));
})();
