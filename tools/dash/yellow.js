/* 黄盘跑车：碳纤维底板上一块拉丝铝，中间是金圈黄底的大转速表 */
(() => {
  const X = 1400, Y = 505, HI = brushed(5, 0.10, 140);
  /* 铝板：中间让开大表，两边各一翼 */
  function plate(g) {
    [-1, 1].forEach(s => {
      g.save(); g.translate(X, 0); g.scale(s, 1);
      g.beginPath(); g.moveTo(180, 118); g.lineTo(560, 118); g.quadraticCurveTo(600, 118, 628, 146); g.lineTo(742, 262); g.quadraticCurveTo(762, 284, 762, 316); g.lineTo(762, 700); g.quadraticCurveTo(762, 732, 742, 754); g.lineTo(640, 858); g.quadraticCurveTo(612, 886, 572, 886); g.lineTo(180, 886); g.closePath(); g.fill();
      g.restore();
    });
    disc(g, X, Y, 470);
  }
  const holes = [[-585, 330, 148], [-585, 676, 148], [585, 330, 148], [585, 676, 148]];
  piece('yellow-bg', 2800, 1000, (g, w, h) => {
    g.drawImage(carbon(w, h, 9, 9, 27), 0, 0);
    g.fillStyle = radial(g, X, 430, 100, 1500, [[0, 'rgba(120,96,40,.22)'], [0.5, 'rgba(20,20,24,.1)'], [1, 'rgba(0,0,0,.82)']]); g.fillRect(0, 0, w, h);
    /* 两头：各一块凹进去的黑玻璃，上下压着金条 */
    [-1, 1].forEach(s => {
      const box = G => { G.translate(X, 0); G.scale(s, 1); poly(G, [[812, 262], [1420, 262], [1420, 738], [812, 738], [846, 700], [846, 300]]); G.fill(); };
      g.save(); g.translate(X, 0); g.scale(s, 1); poly(g, [[812, 262], [1420, 262], [1420, 738], [812, 738], [846, 700], [846, 300]]); g.fillStyle = linear(g, 0, 262, 0, 738, [[0, '#050607'], [0.5, '#101317'], [1, '#07080a']]); g.fill(); g.restore();
      g.drawImage(relief(w, h, G => { box(G); G.globalCompositeOperation = 'destination-out'; G.lineWidth = 0; poly(G, [[826, 270], [1420, 270], [1420, 730], [826, 730], [856, 696], [856, 304]]); G.fill(); }, MAT.metal(DARK), {bevel: 5}), 0, 0);
      const c = relief(w, h, G => { G.translate(X, 0); G.scale(s, 1); poly(G, [[806, 240], [1420, 240], [1420, 256], [812, 256]]); G.fill(); poly(G, [[806, 760], [1420, 760], [1420, 744], [812, 744]]); G.fill(); }, MAT.metal(GOLD, {gain: 0.8}), {bevel: 5, shadow: {blur: 14, y: 6}});
      g.drawImage(c, 0, 0);
    });
    const body = relief(w, h, G => { plate(G); G.globalCompositeOperation = 'destination-out'; holes.forEach(([x, y, r]) => disc(G, X + x, y, r - 6)); }, MAT.metal(DARK, {tex: HI, gain: 0.92}), {bevel: 16, smooth: 2, shadow: {blur: 46, y: 18, color: 'rgba(0,0,0,.95)'}});
    g.drawImage(body, 0, 0);
    /* 板上刻的细线 */
    g.save(); g.lineWidth = 2;
    [[0, 'rgba(0,0,0,.75)'], [1.6, 'rgba(255,255,255,.10)']].forEach(([d, c]) => { g.strokeStyle = c; [-1, 1].forEach(s => { g.save(); g.translate(X, d); g.scale(s, 1); g.beginPath(); g.moveTo(420, 150); g.lineTo(548, 150); g.lineTo(722, 326); g.lineTo(722, 690); g.lineTo(560, 854); g.lineTo(420, 854); g.stroke(); g.restore(); }); });
    g.restore();
    [[-1, 500, 148], [1, 500, 148], [-1, 500, 858], [1, 500, 858], [-1, 738, 505], [1, 738, 505]].forEach(([s, x, y]) => bolt(g, X + s * x, y, 11));
    /* 小表的坑 */
    holes.forEach(([x, y, r]) => { g.fillStyle = radial(g, X + x, y - 26, 10, r, [[0, '#23262a'], [0.7, '#0d0f11'], [1, '#030404']]); disc(g, X + x, y, r); });
    /* 大表底下的暗处 */
    g.fillStyle = radial(g, X, Y + 12, 380, 500, [[0, 'rgba(0,0,0,.9)'], [0.75, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]); disc(g, X, Y + 12, 500);
    vignette(g, w, h, 0.55, 0.7); grain(g, w, h, 0.05);
  }, 0.8);
  piece('yellow-dial', 900, 900, (g, w) => {
    const c = w / 2, face = noise(11);
    /* 黄底：中间亮，边上深 */
    g.fillStyle = radial(g, c - 60, c - 120, 20, 440, [[0, '#ffe25a'], [0.45, '#fbc91e'], [0.8, '#eca908'], [1, '#b97a02']]); disc(g, c, c, 402);
    g.save(); g.globalCompositeOperation = 'soft-light'; g.drawImage(within(px(w, w, (x, y, o) => { const v = 128 + 70 * face(x / 3, y / 3, 2) + 30 * face(x / 200, y / 200, 3); o[0] = o[1] = o[2] = v; }), layer(w, w, G => disc(G, c, c, 402))), 0, 0); g.restore();
    g.lineWidth = 2; g.strokeStyle = 'rgba(90,50,0,.35)'; g.beginPath(); g.arc(c, c, 384, 0, TAU); g.stroke();
    /* 金圈两层 */
    g.drawImage(relief(w, w, G => ring(G, c, c, 444, 396), MAT.metal(GOLD, {tex: spun(c, c, 3, 0.05)}), {bevel: 24, smooth: 1.5, shadow: {blur: 26, y: 12}}), 0, 0);
    g.drawImage(relief(w, w, G => ring(G, c, c, 402, 390), MAT.metal(GOLD, {gain: 0.75}), {bevel: 6, shadow: {blur: 10, y: 5, color: 'rgba(80,40,0,.8)'}}), 0, 0);
    glass(g, c, c, 392, 0.16);
  }, 0.86);
  /* 中间的黑盘，压在指针上面 */
  piece('yellow-hub', 500, 500, (g, w) => {
    const c = w / 2;
    g.save(); g.shadowColor = 'rgba(50,25,0,.8)'; g.shadowBlur = 26; g.shadowOffsetY = 8; g.fillStyle = '#111'; disc(g, c, c, 214); g.restore();
    g.drawImage(relief(w, w, G => ring(G, c, c, 220, 202), MAT.metal(STEEL, {gain: 0.8, tex: spun(c, c, 21, 0.05)}), {bevel: 9}), 0, 0);
    g.fillStyle = radial(g, c, c - 60, 10, 218, [[0, '#2c3035'], [0.6, '#15181b'], [1, '#060708']]); disc(g, c, c, 203);
    g.save(); g.globalAlpha = 0.5; g.globalCompositeOperation = 'overlay'; g.beginPath(); g.arc(c, c, 203, 0, TAU); g.clip(); g.drawImage(carbon(w, w, 6, 60, 120), 0, 0); g.restore();
    glass(g, c, c, 203, 0.10);
  }, 0.86);
  /* 挡位牌 */
  piece('yellow-gear', 210, 170, (g, w, h) => {
    const shape = G => { poly(G, [[36, 20], [w - 20, 20], [w - 36, h - 34], [20, h - 34]]); G.fill(); };
    g.drawImage(relief(w, h, shape, MAT.metal(GOLD, {gain: 0.95}), {bevel: 8, shadow: {blur: 14, y: 7}}), 0, 0);
    g.fillStyle = linear(g, 0, 20, 0, h - 30, [[0, '#2b2e32'], [1, '#0c0d0f']]); poly(g, [[45, 28], [w - 31, 28], [w - 43, h - 42], [31, h - 42]]); g.fill();
  }, 0.88);
  piece('yellow-small', 330, 330, (g, w) => {
    const c = w / 2;
    g.fillStyle = radial(g, c, c - 40, 10, 150, [[0, '#262a2f'], [0.65, '#101316'], [1, '#050607']]); disc(g, c, c, 140);
    g.drawImage(relief(w, w, G => ring(G, c, c, 156, 134), MAT.metal(STEEL, {tex: spun(c, c, 9, 0.06)}), {bevel: 12, smooth: 1, shadow: {blur: 14, y: 6}}), 0, 0);
    glass(g, c, c, 134, 0.10);
  }, 0.86);
  /* 指针：转轴在离右端 70 的地方，向上画 */
  piece('yellow-needle', 60, 470, (g, w, h) => {
    const c = w / 2, body = relief(w, h, G => { poly(G, [[c - 3, 14], [c + 3, 14], [c + 13, 400], [c + 9, 456], [c - 9, 456], [c - 13, 400]]); G.fill(); }, MAT.matte('#f01818', {spec: 0.7, amb: 0.6}), {bevel: 9, shadow: {blur: 12, x: 5, y: 7, color: 'rgba(40,10,0,.65)'}});
    g.save(); g.filter = 'blur(7px)'; g.globalAlpha = 0.55; g.drawImage(tint(body, '#ff3020'), 0, 0); g.restore();
    g.drawImage(body, 0, 0);
  }, 0.9);
  piece('yellow-pin', 24, 150, (g, w, h) => { const c = w / 2; g.shadowColor = 'rgba(255,40,30,.8)'; g.shadowBlur = 8; g.fillStyle = '#ff3b2f'; poly(g, [[c - 1.5, 10], [c + 1.5, 10], [c + 4, 140], [c - 4, 140]]); g.fill(); }, 0.9);
})();
