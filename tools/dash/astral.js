/* 星轨法阵：奇幻星夜蓝紫星云、鎏金炼金边框与双层旋转星盘环 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const GOLD1 = '#f4d992', GOLD2 = '#b88a3a', STAR = '#6ae0ff';

  function filigreeFrame(g, x, y, w, h) {
    g.save();
    g.fillStyle = linear(g, x, y, x, y + h, [[0, 'rgba(13,20,46,0.78)'], [1, 'rgba(7,11,28,0.88)']]);
    g.beginPath(); g.roundRect(x, y, w, h, 22); g.fill();
    g.strokeStyle = rgba(GOLD1, 0.62); g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = rgba(GOLD2, 0.35); g.lineWidth = 1.2;
    g.beginPath(); g.roundRect(x + 9, y + 9, w - 18, h - 18, 15); g.stroke();
    /* 四角菱形星芒装饰 */
    [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]].forEach(([cx, cy]) => {
      poly(g, [[cx, cy - 8], [cx + 6, cy], [cx, cy + 8], [cx - 6, cy]]);
      g.fillStyle = GOLD1; g.fill();
    });
    g.restore();
  }

  piece('astral-bg', W, H, g => {
    /* 午夜星海蓝紫深空 */
    g.fillStyle = radial(g, X, 490, 80, 1520, [[0, '#13204a'], [0.42, '#0a112c'], [0.78, '#060918'], [1, '#03050d']]);
    g.fillRect(0, 0, W, H);

    /* 蓝金星云柔和光雾 */
    g.fillStyle = radial(g, X - 420, 320, 20, 620, [[0, 'rgba(106,224,255,0.14)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X + 460, 620, 20, 640, [[0, 'rgba(150,102,255,0.16)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X, 490, 20, 420, [[0, 'rgba(244,217,146,0.12)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);

    /* 满天星辰与两翼星座连线 */
    const r = rng(777);
    const pts = [];
    for (let i = 0; i < 260; i++) {
      const sx = r() * W, sy = r() * H, sr = 0.6 + r() * 2.1, a = 0.18 + r() * 0.72;
      g.fillStyle = i % 5 === 0 ? `rgba(255,236,178,${a.toFixed(2)})` : `rgba(195,238,255,${a.toFixed(2)})`;
      disc(g, sx, sy, sr);
      if (sr > 2.2 && Math.abs(sx - X) > 760) pts.push([sx, sy]);
    }
    g.strokeStyle = 'rgba(244,217,146,0.22)'; g.lineWidth = 1.2;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 210) {
          g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[j][0], pts[j][1]); g.stroke();
        }
      }
    }

    /* 宽屏两翼装饰性星轨大弧 */
    [-1, 1].forEach(s => {
      g.strokeStyle = rgba(GOLD1, 0.22); g.lineWidth = 2;
      g.beginPath(); g.arc(X + s * 1120, 500, 420, 0, TAU); g.stroke();
      g.strokeStyle = rgba(STAR, 0.16); g.setLineDash([8, 12]);
      g.beginPath(); g.arc(X + s * 1120, 500, 355, 0, TAU); g.stroke();
      g.setLineDash([]);
    });

    /* 中央星盘法阵深邃底座 */
    g.fillStyle = radial(g, X, 495, 120, 420, [[0, 'rgba(18,30,68,0.88)'], [0.72, 'rgba(8,14,34,0.86)'], [1, 'rgba(0,0,0,0)']]);
    disc(g, X, 495, 420);
    g.strokeStyle = rgba(GOLD1, 0.45); g.lineWidth = 3;
    g.beginPath(); g.arc(X, 495, 405, 0, TAU); g.stroke();
    g.strokeStyle = rgba(STAR, 0.24); g.lineWidth = 1.5;
    g.beginPath(); g.arc(X, 495, 255, 0, TAU); g.stroke();

    /* 左右鎏金雕花铭文卡片 */
    filigreeFrame(g, X - 734, 96, 310, 808);
    filigreeFrame(g, X + 424, 96, 310, 808);

    /* 上下居中细金饰线 */
    [36, 964].forEach(yy => {
      g.fillStyle = linear(g, X - 720, yy, X + 720, yy, [[0, 'rgba(244,217,146,0)'], [0.25, GOLD2], [0.5, GOLD1], [0.75, GOLD2], [1, 'rgba(244,217,146,0)']]);
      g.fillRect(X - 720, yy, 1440, 2.5);
    });

    vignette(g, W, H, 0.44, 0.56);
    grain(g, W, H, 0.02, 777);
  }, 0.85);

  /* 外层鎏金旋转星盘刻度环（790x790） */
  piece('astral-ring1', 790, 790, g => {
    const c = 395;
    g.strokeStyle = rgba(GOLD1, 0.72); g.lineWidth = 3;
    g.beginPath(); g.arc(c, c, 382, 0, TAU); g.stroke();
    g.strokeStyle = rgba(GOLD2, 0.52); g.lineWidth = 1.8;
    g.beginPath(); g.arc(c, c, 356, 0, TAU); g.stroke();
    for (let i = 0; i < 72; i++) {
      const a = i * 5 * RAD, big = i % 6 === 0, r0 = big ? 356 : 368, r1 = 382;
      g.strokeStyle = big ? GOLD1 : rgba(GOLD1, 0.45);
      g.lineWidth = big ? 3 : 1.5;
      g.beginPath(); g.moveTo(c + r0 * Math.cos(a), c + r0 * Math.sin(a)); g.lineTo(c + r1 * Math.cos(a), c + r1 * Math.sin(a)); g.stroke();
      if (big) {
        const px0 = c + 344 * Math.cos(a), py0 = c + 344 * Math.sin(a);
        poly(g, [[px0, py0 - 7], [px0 + 5, py0], [px0, py0 + 7], [px0 - 5, py0]]);
        g.fillStyle = i % 12 === 0 ? STAR : GOLD1; g.fill();
      }
    }
  }, 0.88);

  /* 内层星蓝炼金六芒几何环（560x560，反向缓转） */
  piece('astral-ring2', 560, 560, g => {
    const c = 280, R = 258;
    g.strokeStyle = rgba(STAR, 0.52); g.lineWidth = 2.2;
    g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke();
    g.strokeStyle = rgba(GOLD1, 0.45); g.lineWidth = 1.8;
    /* 双交错等边三角形形成炼金六芒阵 */
    [0, Math.PI / 3].forEach(off => {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = off + i * TAU / 3 - Math.PI / 2;
        const x = c + R * Math.cos(a), y = c + R * Math.sin(a);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.stroke();
    });
    /* 12 星点节点 */
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12, x = c + R * Math.cos(a), y = c + R * Math.sin(a);
      g.fillStyle = i % 2 ? GOLD1 : STAR;
      disc(g, x, y, i % 2 ? 4 : 5.5);
    }
  }, 0.88);
})();
