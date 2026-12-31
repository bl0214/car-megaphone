/* 机械超跑：瑞士高定镂空陀飞轮三连机械表 + 玫瑰金车削表圈 + 烧蓝钢指针 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const RGOLD = [[0, '#1c0c06'], [0.2, '#5a2d1a'], [0.44, '#a66242'], [0.68, '#de9e78'], [0.88, '#f8cfb4'], [1, '#fff5ec']];
  const TI = [[0, '#090a0c'], [0.24, '#2d3138'], [0.5, '#68707a'], [0.76, '#b0b8c2'], [0.92, '#e4eaf0'], [1, '#ffffff']];

  function watchBezel(g, cx, cy, r, ringW, darkFace) {
    const s = Math.ceil((r + ringW + 24) * 2), c = s / 2;
    /* 玫瑰金精车立体外圈 */
    const bez = relief(s, s, G => ring(G, c, c, r + ringW, r - 2), MAT.metal(RGOLD, {gain: 1.0, tex: spun(c, c, 19, 0.08)}), {bevel: ringW * 0.45, shadow: {blur: 28, y: 12, color: 'rgba(0,0,0,.92)'}});
    g.drawImage(bez, X + cx - c, cy - c);
    /* 内钛金细环 */
    g.strokeStyle = 'rgba(255,226,204,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.arc(X + cx, cy, r + 1, 0, TAU); g.stroke();
    /* 蓝宝石表盘深底（带巴黎钉纹/太阳放射暗纹） */
    g.fillStyle = radial(g, X + cx, cy - r * 0.15, 16, r, darkFace
      ? [[0, '#1b1d24'], [0.58, '#101218'], [0.92, '#08090d'], [1, '#040406']]
      : [[0, '#222630'], [0.62, '#14171f'], [0.92, '#0a0c11'], [1, '#050608']]);
    disc(g, X + cx, cy, r - 1);
    /* 放射状精细腕表太阳纹 */
    g.save();
    g.beginPath(); g.arc(X + cx, cy, r - 3, 0, TAU); g.clip();
    g.strokeStyle = 'rgba(248,207,180,0.06)'; g.lineWidth = 1.5;
    for (let i = 0; i < 72; i++) {
      const a = i * 5 * RAD;
      g.beginPath(); g.moveTo(X + cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3); g.lineTo(X + cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke();
    }
    g.restore();
    glass(g, X + cx, cy, r - 2, 0.15);
  }

  piece('tourbillon-bg', W, H, g => {
    /* 整板编织锻造碳纤奢华座舱 */
    g.drawImage(carbon(W, H, 10, 12, 26), 0, 0);
    g.fillStyle = radial(g, X, 480, 120, 1520, [[0, 'rgba(216,158,120,0.08)'], [0.55, 'rgba(0,0,0,0.22)'], [1, 'rgba(0,0,0,0.82)']]);
    g.fillRect(0, 0, W, H);

    /* 机械切削钛金横梁（托住三联表盘，宽屏左右舒展） */
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 40; g.shadowOffsetY = 16;
    g.fillStyle = linear(g, 0, 310, 0, 690, [[0, '#2a2e36'], [0.22, '#171a20'], [0.5, '#242830'], [0.8, '#13151a'], [1, '#262a32']]);
    g.beginPath(); g.roundRect(X - 1180, 300, 2360, 400, 200); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(222,158,120,0.42)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(X - 1180, 300, 2360, 400, 200); g.stroke();
    /* 宽屏横梁两侧对称机械螺丝 */
    [-1080, -960, 960, 1080].forEach(bx => {
      bolt(g, X + bx, 380, 11, RGOLD);
      bolt(g, X + bx, 620, 11, RGOLD);
    });

    /* 三联瑞士机械表盘：左时速表(-575,500,r=194)、右动力/增压表(575,500,r=194)、中陀飞轮主转速表(0,500,r=322)，三圈留白分明 */
    watchBezel(g, -575, 500, 194, 18, false);
    watchBezel(g, 575, 500, 194, 18, false);
    watchBezel(g, 0, 500, 322, 26, true);

    /* 中央镂空陀飞轮桥板（横跨中央表盘下半部，展示机械美学） */
    const bridge = relief(380, 120, G => {
      poly(G, [[24, 60], [108, 36], [272, 36], [356, 60], [272, 84], [108, 84]]);
      G.fill();
      G.globalCompositeOperation = 'destination-out';
      disc(G, 190, 60, 32);
    }, MAT.metal(TI, {gain: 0.95}), {bevel: 7, shadow: {blur: 14, y: 6}});
    g.drawImage(bridge, X - 190, 588);
    /* 陀飞轮桥板红宝石轴承 */
    g.fillStyle = radial(g, X, 648, 2, 11, [[0, '#ff98b4'], [0.55, '#d41448'], [1, '#58041a']]);
    disc(g, X, 648, 11);

    /* 上下居中细玫瑰金饰线 */
    [48, 952].forEach(yy => {
      g.fillStyle = linear(g, X - 680, yy, X + 680, yy, [[0, 'rgba(222,158,120,0)'], [0.3, '#de9e78'], [0.7, '#de9e78'], [1, 'rgba(222,158,120,0)']]);
      g.fillRect(X - 680, yy, 1360, 2);
    });

    vignette(g, W, H, 0.44, 0.56);
    grain(g, W, H, 0.022, 911);
  }, 0.85);

  /* 镂空黄金陀飞轮擒纵齿轮（260x260，在中央表盘背后实时平稳旋转！） */
  piece('tourbillon-gear', 260, 260, g => {
    const c = 130;
    /* 36 细齿外轮 */
    g.fillStyle = '#d49d56';
    g.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = i * TAU / 72, r = (i & 1) ? 112 : 122;
      const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
    /* 掏空内圈与五辐机械轮辐 */
    g.globalCompositeOperation = 'destination-out';
    disc(g, c, c, 94);
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#e8bd7a'; g.lineWidth = 8;
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5;
      g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * 100, c + Math.sin(a) * 100); g.stroke();
    }
    g.strokeStyle = '#f8dfaa'; g.lineWidth = 4;
    g.beginPath(); g.arc(c, c, 54, 0, TAU); g.stroke();
    g.fillStyle = '#b47c38'; disc(g, c, c, 22);
    g.fillStyle = '#e81854'; disc(g, c, c, 9);
  }, 0.88);

  /* 高定烧蓝钢镂空指针（轴心 40, 286） */
  piece('tourbillon-hand', 80, 350, g => {
    const blade = relief(80, 350, G => {
      poly(G, [[40, 12], [46, 260], [50, 324], [30, 324], [34, 260]]);
      G.fill();
    }, MAT.metal([[0, '#07142c'], [0.3, '#1a428a'], [0.65, '#4288f0'], [0.9, '#b6dcff'], [1, '#ffffff']], {gain: 1.05}), {bevel: 4, shadow: {blur: 10, y: 5, color: 'rgba(0,0,0,.7)'}});
    g.drawImage(blade, 0, 0);
    g.drawImage(relief(68, 68, G => disc(G, 34, 34, 22), MAT.metal(RGOLD, {gain: 1.05}), {bevel: 8, shadow: {blur: 8, y: 4}}), 6, 252);
    g.fillStyle = '#0e1422'; disc(g, 40, 286, 8);
  }, 0.9);
})();
