/* 轨道机舱：全景宇宙穹顶、双侧对称弧形全息括号与机动战士装甲立柱 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const CYAN = '#34dcff', TEAL = '#146e99', WARN = '#ff5428';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('gundam-bg', W, H, g => {
    /* 深空蓝黑轨道全景底 */
    g.fillStyle = radial(g, X, 490, 90, 1450, [[0, '#0a1c36'], [0.44, '#061124'], [0.8, '#030812'], [1, '#02040a']]);
    g.fillRect(0, 0, W, H);

    /* 细腻星点（固定随机种子） */
    const r = rng(2079);
    for (let i = 0; i < 220; i++) {
      const sx = r() * W, sy = r() * H, sr = 0.7 + r() * 1.9, a = 0.16 + r() * 0.55;
      g.fillStyle = `rgba(210,242,255,${a.toFixed(2)})`;
      disc(g, sx, sy, sr);
    }

    /* 全景舱微透六边光学网格 */
    g.strokeStyle = 'rgba(52,220,255,0.065)'; g.lineWidth = 1.2;
    const hr = 58, dx = hr * 1.5, dy = hr * Math.sqrt(3);
    g.beginPath();
    for (let c = 0; c * dx <= W + hr; c++) {
      const cx = c * dx, off = (c & 1) ? dy / 2 : 0;
      for (let rw = 0; rw * dy <= H + dy; rw++) {
        const cy = rw * dy + off;
        for (let i = 0; i < 6; i++) {
          const ang = i * TAU / 6, px0 = cx + hr * Math.cos(ang), py0 = cy + hr * Math.sin(ang);
          if (i === 0) g.moveTo(px0, py0); else g.lineTo(px0, py0);
        }
        g.closePath();
      }
    }
    g.stroke();

    /* 上下钛金全息舱沿框架 */
    P(g, [[-1400, 0], [1400, 0], [1400, 74], [640, 74], [580, 42], [-580, 42], [-640, 74], [-1400, 74]]);
    g.fillStyle = linear(g, 0, 0, 0, 74, [[0, '#1e2836'], [0.6, '#121923'], [1, '#090d14']]); g.fill();
    g.strokeStyle = rgba(CYAN, 0.36); g.lineWidth = 2; g.stroke();

    P(g, [[-1400, 1000], [1400, 1000], [1400, 926], [640, 926], [580, 958], [-580, 958], [-640, 926], [-1400, 926]]);
    g.fillStyle = linear(g, 0, 926, 0, 1000, [[0, '#090d14'], [0.5, '#121923'], [1, '#1d2734']]); g.fill();
    g.strokeStyle = rgba(CYAN, 0.36); g.lineWidth = 2; g.stroke();

    /* 宽屏两侧倾斜驾驶舱装甲立柱 */
    [-1, 1].forEach(s => {
      P(g, [[s * 960, 0], [s * 1400, 0], [s * 1400, 1000], [s * 960, 1000], [s * 830, 500]]);
      g.fillStyle = linear(g, X + s * 830, 0, X + s * 1400, 0, [[0, '#0f1622'], [0.35, '#1a2434'], [1, '#0b1018']]);
      g.fill();
      g.strokeStyle = rgba(CYAN, 0.42); g.lineWidth = 3; g.stroke();
      /* 发光状态条 */
      neon(g, G => { G.beginPath(); G.moveTo(X + s * 960, 86); G.lineTo(X + s * 852, 500); G.lineTo(X + s * 960, 914); }, CYAN, 2.5, {a: 0.65});
    });

    /* 双侧全息括号导轨微光（紧凑角域避免与上下栏重叠） */
    g.save();
    g.strokeStyle = rgba(CYAN, 0.2); g.lineWidth = 26; g.lineCap = 'butt';
    g.beginPath(); g.arc(X, 500, 620, (152) * RAD, (208) * RAD); g.stroke();
    g.beginPath(); g.arc(X, 500, 620, (-28) * RAD, (28) * RAD); g.stroke();
    g.strokeStyle = rgba(CYAN, 0.14); g.lineWidth = 14;
    g.beginPath(); g.arc(X, 500, 495, (155) * RAD, (205) * RAD); g.stroke();
    g.beginPath(); g.arc(X, 500, 495, (-25) * RAD, (25) * RAD); g.stroke();
    /* 中央陀螺准星基环 */
    g.strokeStyle = rgba(CYAN, 0.28); g.lineWidth = 2;
    g.beginPath(); g.arc(X, 500, 290, 0, TAU); g.stroke();
    g.strokeStyle = rgba(CYAN, 0.16); g.setLineDash([12, 10]);
    g.beginPath(); g.arc(X, 500, 345, 0, TAU); g.stroke();
    g.setLineDash([]);
    g.restore();

    /* 底部四格小全息信息卡槽 */
    [-510, -170, 170, 510].forEach(cx => {
      g.fillStyle = 'rgba(10,26,48,0.62)';
      g.beginPath(); g.roundRect(X + cx - 142, 822, 284, 86, 10); g.fill();
      g.strokeStyle = rgba(CYAN, 0.35); g.lineWidth = 2; g.stroke();
    });

    vignette(g, W, H, 0.42, 0.56);
    grain(g, W, H, 0.02, 88);
  }, 0.85);

  /* 中央旋转精密瞄准外环（GPU rotate） */
  piece('gundam-ring', 640, 640, g => {
    const c = 320;
    g.strokeStyle = rgba(CYAN, 0.65); g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a0 = (i * 90 + 18) * RAD, a1 = (i * 90 + 72) * RAD;
      g.beginPath(); g.arc(c, c, 302, a0, a1); g.stroke();
    }
    for (let i = 0; i < 36; i++) {
      const a = i * 10 * RAD, r0 = i % 3 ? 286 : 276, r1 = 296;
      g.strokeStyle = i % 9 === 0 ? WARN : rgba(CYAN, i % 3 ? 0.35 : 0.7);
      g.lineWidth = i % 3 ? 2 : 3.5;
      g.beginPath();
      g.moveTo(c + r0 * Math.cos(a), c + r0 * Math.sin(a));
      g.lineTo(c + r1 * Math.cos(a), c + r1 * Math.sin(a));
      g.stroke();
    }
  }, 0.88);
})();
