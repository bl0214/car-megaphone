/* 赤红独眼：吉翁/萨扎比绯红重甲座舱 + 顶部单眼光学滑槽 + 独眼红光镜头 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const CRIM = [[0, '#180306'], [0.22, '#4d0810'], [0.46, '#96121e'], [0.7, '#d62432'], [0.88, '#ff6870'], [1, '#ffe4e6']];
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('zeon-bg', W, H, g => {
    /* 深猩红装甲座舱底 */
    g.fillStyle = radial(g, X, 510, 120, 1520, [[0, '#2a070d'], [0.48, '#140407'], [1, '#070204']]);
    g.fillRect(0, 0, W, H);

    /* 宽屏两侧绯红斜面护甲板与动力管线 */
    [-1, 1].forEach(s => {
      P(g, [[s * 760, 0], [s * 1400, 0], [s * 1400, 1000], [s * 760, 1000], [s * 822, 760], [s * 822, 240]]);
      g.fillStyle = linear(g, X + s * 760, 0, X + s * 1360, H, [[0, '#78101c'], [0.45, '#460810'], [1, '#1c0307']]);
      g.fill();
      g.strokeStyle = 'rgba(255,140,145,0.34)'; g.lineWidth = 3; g.stroke();
      /* 标志性机甲节状动力管（左侧和右侧斜贯） */
      for (let k = 0; k < 11; k++) {
        const yy = 160 + k * 68, xx = X + s * (875 + Math.sin(k * 0.35) * 40);
        g.fillStyle = linear(g, xx - 34, yy, xx + 34, yy, [[0, '#2a050a'], [0.45, '#a81c28'], [0.75, '#f0545e'], [1, '#2a050a']]);
        g.beginPath(); g.roundRect(xx - 34, yy - 24, 68, 48, 12); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 2.5; g.stroke();
      }
      /* 金色指挥官条纹 */
      P(g, [[s * 1020, 110], [s * 1055, 110], [s * 1160, 890], [s * 1125, 890]]);
      g.fillStyle = 'rgba(240,188,68,0.75)'; g.fill();
    });

    /* 主操控舱重甲外框 */
    const frame = [[-748, 28], [748, 28], [748, 972], [-748, 972]];
    P(g, frame);
    g.fillStyle = '#0e0407'; g.fill();
    g.strokeStyle = '#b41a28'; g.lineWidth = 5; g.stroke();

    /* 顶部标志性黑色弯曲单眼护目滑槽（Mono-Eye Track） */
    const visor = [[-690, 62], [690, 62], [648, 186], [-648, 186]];
    P(g, visor);
    g.fillStyle = linear(g, 0, 62, 0, 186, [[0, '#040204'], [0.5, '#0b0509'], [1, '#040204']]); g.fill();
    g.strokeStyle = '#c42230'; g.lineWidth = 4; g.stroke();
    /* 滑槽中央横向轨道细线 */
    g.strokeStyle = 'rgba(255,60,128,0.28)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X - 620, 124); g.lineTo(X + 620, 124); g.stroke();
    for (let tx = -560; tx <= 560; tx += 70) {
      g.beginPath(); g.moveTo(X + tx, 108); g.lineTo(X + tx, 140); g.stroke();
    }

    /* 主屏三分区：左推进监控、中主屏六角圆弧、右战术雷达与性能 */
    [[-714, 214, 340, 724], [374, 214, 340, 724]].forEach(([x, y, w, h]) => {
      g.fillStyle = 'rgba(24,7,11,0.9)';
      g.beginPath(); g.roundRect(X + x, y, w, h, 16); g.fill();
      g.strokeStyle = 'rgba(220,48,66,0.45)'; g.lineWidth = 2.5; g.stroke();
    });
    /* 中央主战显示屏 */
    const mid = [[-344, 214], [344, 214], [344, 938], [-344, 938]];
    P(g, mid);
    g.fillStyle = radial(g, X, 540, 60, 420, [[0, '#22080e'], [0.7, '#110408'], [1, '#0a0205']]); g.fill();
    g.strokeStyle = '#e5a836'; g.lineWidth = 2.5; g.stroke();

    /* 四角猩红装甲螺栓 */
    [[-718, 56], [718, 56], [-718, 944], [718, 944]].forEach(([bx, by]) => bolt(g, X + bx, by, 10, CRIM));

    vignette(g, W, H, 0.45, 0.56);
    grain(g, W, H, 0.024, 300);
  }, 0.85);

  /* 招牌发光品红单眼传感器（Mono-Eye，含水平光耀，GPU translateX 滑动！） */
  piece('zeon-eye', 340, 120, g => {
    const cx = 170, cy = 60;
    /* 水平粉红炫光光带 */
    g.fillStyle = linear(g, 0, cy, 340, cy, [[0, 'rgba(255,40,120,0)'], [0.35, 'rgba(255,40,120,0.42)'], [0.5, 'rgba(255,190,220,0.92)'], [0.65, 'rgba(255,40,120,0.42)'], [1, 'rgba(255,40,120,0)']]);
    g.fillRect(0, cy - 6, 340, 12);
    /* 外红光晕 */
    g.fillStyle = radial(g, cx, cy, 10, 60, [[0, 'rgba(255,80,150,0.95)'], [0.45, 'rgba(255,20,90,0.52)'], [1, 'rgba(255,20,90,0)']]);
    disc(g, cx, cy, 60);
    /* 金属镜头外环 */
    g.strokeStyle = '#ff689c'; g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, 30, 0, TAU); g.stroke();
    /* 炽白核心瞳孔 */
    g.fillStyle = radial(g, cx, cy, 2, 24, [[0, '#ffffff'], [0.42, '#ffb8d8'], [0.85, '#ff1868'], [1, 'rgba(255,24,104,0)']]);
    disc(g, cx, cy, 24);
  }, 0.88);
})();
