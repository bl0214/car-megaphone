/* 怪盗团：红黑白高对比锐角斜切漫画风 UI 底板与波普锐星 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function halftone(g, x0, y0, w, h, step, maxR, color, dir = 1) {
    g.save();
    g.fillStyle = color;
    for (let y = y0; y < y0 + h; y += step) {
      const k = dir > 0 ? (y - y0) / h : 1 - (y - y0) / h;
      const r = maxR * clamp(k);
      if (r < 0.8) continue;
      for (let x = x0; x < x0 + w; x += step) {
        g.beginPath();
        g.arc(x + ((y / step | 0) & 1) * step * 0.5, y, r, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  }

  function starPath(g, cx, cy, r1, r2, n, rot = 0) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + i * Math.PI / n, r = (i & 1) ? r2 : r1;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  piece('persona-bg', W, H, g => {
    /* 标志性绯红海报底色 */
    g.fillStyle = linear(g, 0, 0, W, H, [[0, '#c80f1f'], [0.45, '#e21426'], [1, '#980a16']]);
    g.fillRect(0, 0, W, H);

    /* 背景动态漫画放射速度斜条 */
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let i = -8; i <= 8; i++) {
      if (i % 2 === 0) continue;
      poly(g, [[X - 180, 520], [X + i * 280 - 110, 0], [X + i * 280 + 40, 0]]); g.fill();
      poly(g, [[X - 180, 520], [X + i * 280 - 70, H], [X + i * 280 + 90, H]]); g.fill();
    }

    /* 黑色大斜切剪纸色块 */
    P(g, [[-1400, 0], [-620, 0], [-820, 1000], [-1400, 1000]]); g.fillStyle = '#0c0a0d'; g.fill();
    P(g, [[790, 0], [1400, 0], [1400, 1000], [640, 1000]]); g.fillStyle = '#0c0a0d'; g.fill();
    /* 白色撕边斜条（两翼装饰） */
    P(g, [[-760, 0], [-718, 0], [-918, 1000], [-960, 1000]]); g.fillStyle = '#fbf9f4'; g.fill();
    P(g, [[812, 0], [856, 0], [702, 1000], [658, 1000]]); g.fillStyle = '#fbf9f4'; g.fill();

    /* 上下网点渐变 */
    halftone(g, 0, 0, W, 240, 16, 4.8, 'rgba(0,0,0,0.22)', -1);
    halftone(g, 0, 740, W, 260, 16, 5.2, 'rgba(0,0,0,0.28)', 1);

    /* 顶部长条锐角转速黑卡（带白外框与偏移影） */
    const revBox = [[-735, 58], [735, 22], [714, 242], [-748, 274]];
    g.save(); g.translate(10, 12); P(g, revBox); g.fillStyle = '#000'; g.fill(); g.restore();
    P(g, revBox); g.fillStyle = '#fbf9f4'; g.fill();
    P(g, [[-722, 70], [722, 36], [703, 229], [-735, 260]]); g.fillStyle = '#0c0a0d'; g.fill();

    /* 左中巨型车速锐角漫画主卡 */
    const spdOuter = [[-728, 326], [145, 286], [96, 822], [-744, 868]];
    g.save(); g.translate(14, 16); P(g, spdOuter); g.fillStyle = 'rgba(0,0,0,0.72)'; g.fill(); g.restore();
    P(g, spdOuter); g.fillStyle = '#fbf9f4'; g.fill();
    P(g, [[-710, 344], [124, 306], [80, 804], [-726, 846]]); g.fillStyle = '#0d0b0e'; g.fill();
    /* 内部红角标 */
    P(g, [[-710, 344], [-420, 331], [-454, 424], [-714, 436]]); g.fillStyle = '#e21426'; g.fill();

    /* 右侧数据与踏板条锐角卡（白底黑字反转层次！） */
    const rightOuter = [[188, 294], [734, 272], [718, 938], [134, 962]];
    g.save(); g.translate(12, 14); P(g, rightOuter); g.fillStyle = 'rgba(0,0,0,0.68)'; g.fill(); g.restore();
    P(g, rightOuter); g.fillStyle = '#0c0a0d'; g.fill();
    P(g, [[204, 312], [716, 290], [700, 918], [154, 942]]); g.fillStyle = '#fbf9f4'; g.fill();
    /* 右卡里的黑横幅分割线 */
    P(g, [[178, 636], [709, 616], [706, 650], [175, 670]]); g.fillStyle = '#0c0a0d'; g.fill();

    /* 底部状态锐角黑条 */
    const bot = [[-738, 892], [96, 852], [86, 956], [-744, 982]];
    P(g, bot); g.fillStyle = '#fbf9f4'; g.fill();
    P(g, [[-728, 902], [85, 864], [77, 946], [-734, 970]]); g.fillStyle = '#0c0a0d'; g.fill();

    /* 宽屏两翼怪盗风波普锐星 */
    [[-1060, 260, 96, 44, '#fbf9f4'], [-1140, 740, 72, 30, '#e21426'], [1080, 320, 92, 40, '#e21426'], [1020, 780, 68, 28, '#fbf9f4']].forEach(([sx, sy, r1, r2, c]) => {
      starPath(g, X + sx, sy, r1, r2, 5, -0.3); g.fillStyle = c; g.fill();
      starPath(g, X + sx, sy, r1 * 0.56, r2 * 0.56, 5, -0.3); g.fillStyle = '#0c0a0d'; g.fill();
    });

    grain(g, W, H, 0.03, 55);
  }, 0.84);

  /* 中心旋转波普金星贴图 */
  piece('persona-star', 220, 220, g => {
    starPath(g, 110, 110, 102, 44, 5, -Math.PI / 2);
    g.fillStyle = '#0c0a0d'; g.fill();
    starPath(g, 110, 110, 90, 38, 5, -Math.PI / 2);
    g.fillStyle = '#ffd428'; g.fill();
    starPath(g, 110, 110, 56, 24, 5, -Math.PI / 2);
    g.fillStyle = '#e21426'; g.fill();
  }, 0.88);
})();
