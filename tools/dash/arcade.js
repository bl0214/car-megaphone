/* 落日街机：OutRun 黄金紫霞落日、切片巨阳、剪影椰树与街机顶栏底板 */
(() => {
  const X = 1400, W = 2800, H = 1000, HY = 472;
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function palm(g, bx, by, dir, scale) {
    g.save();
    g.translate(bx, by); g.scale(dir * scale, scale);
    g.fillStyle = '#0e0518';
    /* 弯曲树干 */
    g.beginPath();
    g.moveTo(-18, 0); g.quadraticCurveTo(18, -180, 62, -350);
    g.lineTo(44, -354); g.quadraticCurveTo(-2, -180, -34, 0); g.closePath();
    g.fill();
    /* 树冠羽叶 */
    const fronds = [[-130, -310, -55, -390], [-105, -245, -25, -345], [50, -350, 185, -330], [56, -352, 165, -255], [48, -355, 118, -425], [46, -355, -25, -430]];
    fronds.forEach(([x1, y1, x2, y2]) => {
      g.beginPath();
      g.moveTo(52, -352);
      g.quadraticCurveTo((52 + x2) / 2, Math.min(-352, y2) - 48, x2, y2);
      g.quadraticCurveTo((52 + x2) / 2, Math.min(-352, y2) - 18, 52, -338);
      g.closePath(); g.fill();
    });
    g.restore();
  }

  piece('arcade-bg', W, H, g => {
    /* 晚霞紫→洋红→金橙天空渐变 */
    g.fillStyle = linear(g, 0, 0, 0, HY, [[0, '#120524'], [0.32, '#2d0c4c'], [0.62, '#9a1d5e'], [0.84, '#f04e58'], [1, '#ffb33c']]);
    g.fillRect(0, 0, W, HY);

    /* 夜空繁星（上半部） */
    const r = rng(1986);
    for (let i = 0; i < 110; i++) {
      const sx = r() * W, sy = r() * 220, a = 0.25 + r() * 0.65;
      g.fillStyle = `rgba(255,245,220,${a.toFixed(2)})`;
      disc(g, sx, sy, 0.9 + r() * 1.6);
    }

    /* 标志性黄金落日切片巨阳 */
    const sr = 205, sy = HY - 42;
    g.save();
    g.beginPath(); g.arc(X, sy, sr, 0, TAU); g.clip();
    g.fillStyle = linear(g, 0, sy - sr, 0, sy + sr, [[0, '#fff794'], [0.38, '#ffc338'], [0.72, '#ff4d6d'], [1, '#a81260']]);
    g.fillRect(X - sr, sy - sr, sr * 2, sr * 2);
    /* 复古横向切割槽 */
    g.globalCompositeOperation = 'destination-out';
    [[HY - 102, 5], [HY - 78, 8], [HY - 52, 11], [HY - 26, 14]].forEach(([yy, hh]) => g.fillRect(X - sr - 4, yy, sr * 2 + 8, hh));
    g.restore();

    /* 巨阳光晕 */
    g.fillStyle = radial(g, X, sy, 120, 440, [[0, 'rgba(255,180,60,0.22)'], [0.55, 'rgba(255,64,120,0.12)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(X - 480, 0, 960, HY);

    /* 远山剪影 */
    g.beginPath(); g.moveTo(0, HY);
    for (let x = 0; x <= W; x += 28) {
      const d = Math.abs(x - X) / 1400;
      const h = (26 + 58 * d) * (0.55 + 0.45 * Math.sin(x * 0.0085) * Math.cos(x * 0.0037 + 1.2) + 0.25 * Math.sin(x * 0.021));
      g.lineTo(x, HY - Math.max(8, h));
    }
    g.lineTo(W, HY); g.closePath();
    g.fillStyle = '#1b072f'; g.fill();
    g.strokeStyle = 'rgba(255,120,175,0.45)'; g.lineWidth = 2; g.stroke();

    /* 地面深紫黄昏透视平原 */
    g.fillStyle = linear(g, 0, HY, 0, H, [[0, '#2a0b42'], [0.22, '#1a072b'], [0.68, '#10051d'], [1, '#090312']]);
    g.fillRect(0, HY, W, H - HY);
    /* 地平线霓虹红金光缝 */
    neon(g, G => { G.beginPath(); G.moveTo(0, HY); G.lineTo(W, HY); }, '#ff6688', 3, {a: 0.78});

    /* 宽屏两翼热带椰树剪影 */
    palm(g, X - 1190, 740, 1, 1.18);
    palm(g, X - 960, 620, 1, 0.74);
    palm(g, X + 1190, 740, -1, 1.18);
    palm(g, X + 960, 620, -1, 0.74);

    /* 顶部街机计分板半透明黑条 */
    g.fillStyle = linear(g, 0, 0, 0, 140, [[0, 'rgba(10,3,22,0.88)'], [0.82, 'rgba(14,5,30,0.72)'], [1, 'rgba(14,5,30,0)']]);
    g.fillRect(0, 0, W, 140);
    g.fillStyle = linear(g, X - 740, 118, X + 740, 118, [[0, 'rgba(46,242,255,0)'], [0.15, '#2ef2ff'], [0.5, '#ffd84d'], [0.85, '#ff4d88'], [1, 'rgba(255,77,136,0)']]);
    g.fillRect(X - 740, 118, 1480, 3);

    /* 底部街机控制台半透深紫面板 */
    const dock = [[-748, 704], [748, 704], [748, 976], [-748, 976]];
    P(g, dock);
    g.fillStyle = linear(g, 0, 704, 0, 976, [[0, 'rgba(16,6,34,0.82)'], [1, 'rgba(8,3,18,0.94)']]);
    g.fill();
    g.strokeStyle = 'rgba(255,216,77,0.58)'; g.lineWidth = 3; g.stroke();
    /* 底部控制台亮青顶缘 */
    neon(g, G => { G.beginPath(); G.moveTo(X - 742, 704); G.lineTo(X + 742, 704); }, '#2ef2ff', 2.4, {a: 0.75});

    vignette(g, W, H, 0.36, 0.56);
    grain(g, W, H, 0.024, 1988);
  }, 0.84);

  /* 街机火焰渐变 RPM 能量条（青→金→红） */
  piece('arcade-bar', 1020, 72, g => {
    const N = 40, gap = 5, w = (1000 - gap * (N - 1)) / N;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), x = 10 + i * (w + gap);
      const col = t > 0.82 ? '#ff2a55' : t > 0.54 ? '#ffae22' : '#2ef2ff';
      g.fillStyle = linear(g, 0, 8, 0, 64, [[0, '#ffffff'], [0.22, col], [1, rgba(col, 0.6)]]);
      poly(g, [[x + 8, 8], [x + w + 8, 8], [x + w, 64], [x, 64]]);
      g.fill();
    }
  }, 0.88);
})();
