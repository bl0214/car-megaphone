/* 热血漫画：高对比黑白印刷纸质感、网点渐变、径向速度线与四格漫画分镜框 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const PAPER = '#f2ede2', INK = '#100f12', RED = '#e6221c';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function speedLines(g, cx, cy, rIn, rOut, count, color, seed) {
    const r = rng(seed);
    g.save();
    g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + (r() - 0.5) * 0.03;
      const ri = rIn * (0.86 + r() * 0.34);
      const w = 0.004 + r() * 0.011;
      poly(g, [
        [cx + Math.cos(a) * ri, cy + Math.sin(a) * ri],
        [cx + Math.cos(a - w) * rOut, cy + Math.sin(a - w) * rOut],
        [cx + Math.cos(a + w) * rOut, cy + Math.sin(a + w) * rOut]
      ]);
      g.fill();
    }
    g.restore();
  }

  function dots(g, x0, y0, w, h, step, rMax, color, mode) {
    g.save(); g.fillStyle = color;
    for (let y = y0; y < y0 + h; y += step) {
      const ky = (y - y0) / h;
      for (let x = x0; x < x0 + w; x += step) {
        const kx = (x - x0) / w;
        const k = mode === 'down' ? ky : mode === 'up' ? 1 - ky : mode === 'left' ? 1 - kx : kx;
        const r = rMax * clamp(k);
        if (r < 0.7) continue;
        g.beginPath(); g.arc(x + ((y / step | 0) & 1) * step * 0.5, y, r, 0, TAU); g.fill();
      }
    }
    g.restore();
  }

  function panel(g, pts, fill, drawInside) {
    g.save();
    P(g, pts); g.clip();
    g.fillStyle = fill; g.fillRect(0, 0, W, H);
    if (drawInside) drawInside(g);
    g.restore();
    P(g, pts); g.strokeStyle = INK; g.lineWidth = 10; g.lineJoin = 'miter'; g.stroke();
  }

  piece('manga-bg', W, H, g => {
    /* 漫画原稿暖白纸底 */
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);

    /* 宽屏两翼：经典漫画黑底反白速度线页边 */
    [-1, 1].forEach(s => {
      const wing = [[s * 776, 30], [s * 1368, 30], [s * 1368, 970], [s * 776, 970]];
      panel(g, wing, '#161419', G => {
        speedLines(G, X + s * 1120, 500, 120, 760, 72, 'rgba(242,237,226,0.22)', s > 0 ? 11 : 17);
        dots(G, s > 0 ? X + 776 : X - 1368, 30, 592, 940, 14, 3.8, 'rgba(230,34,28,0.24)', s > 0 ? 'left' : 'right');
      });
    });

    /* 第一格（顶部横跨）：引擎嘶吼转速爆发分镜（白底 + 底部网点 + 左红角标） */
    const pTop = [[-740, 30], [740, 30], [740, 276], [-740, 296]];
    panel(g, pTop, '#f8f4ea', G => {
      dots(G, X - 740, 165, 1480, 130, 11, 3.2, 'rgba(16,15,18,0.16)', 'down');
      P(G, [[-740, 30], [-420, 30], [-465, 112], [-740, 112]]); G.fillStyle = INK; G.fill();
    });

    /* 第二格（左中主格）：巨幅速度爆发格（强径向速度线聚焦中心！） */
    const pMain = [[-740, 322], [244, 302], [194, 756], [-740, 774]];
    panel(g, pMain, '#faf7f0', G => {
      speedLines(G, X - 260, 540, 220, 680, 118, 'rgba(16,15,18,0.88)', 31);
      speedLines(G, X - 260, 540, 250, 680, 34, 'rgba(230,34,28,0.34)', 37);
      /* 中心留白光圈保证数字极度清晰 */
      G.fillStyle = radial(G, X - 260, 540, 130, 280, [[0, '#faf7f0'], [0.76, '#faf7f0'], [1, 'rgba(250,247,240,0)']]);
      disc(G, X - 260, 540, 280);
    });

    /* 第三格（右中格）：黑底反白挡位印章 + 踏板条 */
    const pRight = [[270, 302], [740, 302], [740, 756], [220, 756]];
    panel(g, pRight, '#151318', G => {
      dots(G, X + 220, 302, 520, 454, 12, 3.6, 'rgba(242,237,226,0.16)', 'up');
      /* 红印章背块 */
      P(G, [[318, 336], [696, 336], [682, 536], [304, 536]]); G.fillStyle = RED; G.fill();
      G.strokeStyle = '#f8f4ea'; G.lineWidth = 6; G.stroke();
    });

    /* 第四格（底部遥测漫画格）：三段分格 */
    const pBot1 = [[-740, 798], [-220, 788], [-238, 970], [-740, 970]];
    const pBot2 = [[-194, 788], [268, 780], [250, 970], [-212, 970]];
    const pBot3 = [[294, 780], [740, 780], [740, 970], [276, 970]];
    panel(g, pBot1, '#f8f4ea', G => dots(G, X - 740, 798, 520, 172, 10, 2.8, 'rgba(16,15,18,0.12)', 'right'));
    panel(g, pBot2, '#f8f4ea', G => dots(G, X - 212, 780, 480, 190, 10, 2.8, 'rgba(230,34,28,0.12)', 'down'));
    panel(g, pBot3, '#151318', G => dots(G, X + 276, 780, 464, 190, 10, 2.8, 'rgba(242,237,226,0.14)', 'left'));

    /* 细腻纸张纤维颗粒 */
    grain(g, W, H, 0.04, 108);
  }, 0.84);
})();
