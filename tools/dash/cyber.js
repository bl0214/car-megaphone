/* 夜之城：赛博黄斜切装甲框、青红电控微电路与全景频谱仓（非双圆表！） */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const YEL = '#fcee0a', CYAN = '#00f0ff', HOT = '#ff2a55';
  const cut = (x0, y0, x1, y1, tl, tr, br, bl) => [[x0 + tl, y0], [x1 - tr, y0], [x1, y0 + tr], [x1, y1 - br], [x1 - br, y1], [x0 + bl, y1], [x0, y1 - bl], [x0, y0 + tl]];
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('cyber-bg', W, H, g => {
    /* 深夜暗钢底色 + 青/红冷暖氛围微晕 */
    g.fillStyle = linear(g, 0, 0, W, H, [[0, '#07080e'], [0.5, '#0c0e17'], [1, '#08070d']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X - 480, 440, 40, 820, [[0, 'rgba(252,238,10,0.09)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X + 540, 560, 40, 760, [[0, 'rgba(0,240,255,0.09)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);

    /* 背景细密科技网格与斜线纹 */
    g.strokeStyle = 'rgba(0,240,255,0.05)'; g.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

    /* 宽屏两翼：赛博黄斜切护甲翼与电路走线 */
    [-1, 1].forEach(s => {
      P(g, [[s * 770, 52], [s * 1340, 120], [s * 1340, 880], [s * 770, 948], [s * 805, 860], [s * 805, 140]]);
      g.fillStyle = 'rgba(18,21,32,0.85)'; g.fill();
      g.strokeStyle = s < 0 ? rgba(YEL, 0.45) : rgba(CYAN, 0.4); g.lineWidth = 2.5; g.stroke();
      /* 电路折线 */
      g.strokeStyle = s < 0 ? rgba(YEL, 0.28) : rgba(CYAN, 0.28); g.lineWidth = 3;
      for (let k = 0; k < 5; k++) {
        const yy = 210 + k * 140;
        g.beginPath();
        g.moveTo(X + s * 830, yy); g.lineTo(X + s * 980, yy); g.lineTo(X + s * 1030, yy + 32); g.lineTo(X + s * 1240, yy + 32);
        g.stroke();
        g.fillStyle = s < 0 ? YEL : CYAN;
        disc(g, X + s * 1245, yy + 32, 5);
      }
    });

    /* 主护目镜外框（左上/右下大斜切） */
    const outer = cut(-746, 28, 746, 972, 42, 16, 42, 16);
    P(g, outer);
    g.fillStyle = 'rgba(9,11,18,0.92)'; g.fill();
    g.strokeStyle = rgba(YEL, 0.72); g.lineWidth = 3.5; g.stroke();

    /* 标志性赛博黄粗直角护角 */
    g.strokeStyle = YEL; g.lineWidth = 9;
    [
      [[-746, 118], [-746, 70], [-704, 28], [-580, 28]],
      [[610, 28], [730, 28], [746, 44], [746, 140]],
      [[746, 860], [746, 930], [704, 972], [580, 972]],
      [[-610, 972], [-730, 972], [-746, 956], [-746, 860]]
    ].forEach(pts => { poly(g, pts.map(([x, y]) => [X + x, y]), false); g.stroke(); });

    /* 顶部：全宽平行四边形 RPM 能量条舱 */
    const revBay = cut(-714, 58, 714, 290, 24, 8, 24, 8);
    P(g, revBay); g.fillStyle = '#090b12'; g.fill();
    g.strokeStyle = rgba(CYAN, 0.4); g.lineWidth = 2; g.stroke();

    /* 左中：巨型车速 + 挡位主屏 */
    const mainBay = cut(-714, 316, 142, 774, 8, 34, 8, 26);
    P(g, mainBay); g.fillStyle = linear(g, X - 714, 316, X + 142, 774, [[0, '#0d101b'], [1, '#08090f']]); g.fill();
    g.strokeStyle = rgba(YEL, 0.52); g.lineWidth = 2.5; g.stroke();
    /* 挡位专属黄底黑字斜切角标 */
    const gTag = cut(-700, 330, -496, 560, 6, 28, 6, 18);
    P(g, gTag); g.fillStyle = YEL; g.fill();

    /* 右中：实时动态频谱与涡轮遥测舱 */
    const eqBay = cut(172, 316, 714, 774, 26, 8, 26, 8);
    P(g, eqBay); g.fillStyle = '#080b12'; g.fill();
    g.strokeStyle = rgba(CYAN, 0.48); g.lineWidth = 2.5; g.stroke();

    /* 底部横贯遥测栏（油门/刹车/零百/峰值/里程） */
    const botBay = cut(-714, 800, 714, 946, 8, 8, 26, 8);
    P(g, botBay); g.fillStyle = '#0a0c14'; g.fill();
    g.strokeStyle = rgba(HOT, 0.5); g.lineWidth = 2; g.stroke();

    /* 玻璃微扫线 */
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 32; y < 968; y += 5) g.fillRect(X - 740, y, 1480, 1.2);
    vignette(g, W, H, 0.4, 0.56);
    grain(g, W, H, 0.024, 77);
  }, 0.85);

  /* 顶部赛博黄→红斜切亮条（供裁剪窗口平推） */
  piece('cyber-bar', 1380, 150, g => {
    const N = 46, gap = 6, w = (1340 - gap * (N - 1)) / N;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), x = 20 + i * (w + gap), h = 44 + 78 * Math.pow(t, 1.25), y = 136 - h;
      const col = t > 0.84 ? HOT : t > 0.65 ? '#ffaa00' : YEL;
      poly(g, [[x + 12, y], [x + w + 12, y], [x + w, 136], [x, 136]]);
      g.fillStyle = col; g.fill();
      poly(g, [[x + 12, y], [x + w + 12, y], [x + w + 10, y + 7], [x + 10, y + 7]]);
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
    }
  }, 0.88);
})();
