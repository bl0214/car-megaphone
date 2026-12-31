/* 星际跃迁：深空星云曲率引擎跃迁隧道底图 + 旋转离子曲率光环 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const CYAN = '#3ceeff', VIO = '#9458ff', GOLD = '#ffd478';

  piece('warp-bg', W, H, g => {
    /* 宇宙深蓝紫星云跃迁隧道 */
    g.fillStyle = radial(g, X, 490, 40, 1520, [[0, '#102652'], [0.24, '#0b1436'], [0.58, '#06081c'], [1, '#020208']]);
    g.fillRect(0, 0, W, H);

    /* 柔和双色星云跃迁光环 */
    g.fillStyle = radial(g, X - 260, 420, 40, 740, [[0, 'rgba(60,238,255,0.16)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X + 280, 560, 40, 740, [[0, 'rgba(148,88,255,0.20)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);

    /* 静态深空背景繁星 */
    const r = rng(4242);
    for (let i = 0; i < 240; i++) {
      const sx = r() * W, sy = r() * H, d = Math.hypot(sx - X, sy - 490);
      if (d < 160) continue;
      const a = 0.16 + r() * 0.6;
      g.fillStyle = i % 4 === 0 ? `rgba(190,150,255,${a.toFixed(2)})` : `rgba(180,244,255,${a.toFixed(2)})`;
      disc(g, sx, sy, 0.7 + r() * 1.7);
    }

    /* 曲率引擎主加速通道外框微光 */
    g.strokeStyle = rgba(CYAN, 0.24); g.lineWidth = 3;
    g.beginPath(); g.arc(X, 490, 428, 0, TAU); g.stroke();
    g.strokeStyle = rgba(VIO, 0.22); g.lineWidth = 2;
    g.beginPath(); g.arc(X, 490, 466, 0, TAU); g.stroke();

    /* 左右悬浮弧形太空舰桥信息翼 */
    [-1, 1].forEach(s => {
      const x0 = s < 0 ? X - 734 : X + 464;
      g.fillStyle = 'rgba(8,14,36,0.68)';
      g.beginPath(); g.roundRect(x0, 148, 270, 704, 24); g.fill();
      g.strokeStyle = s < 0 ? rgba(CYAN, 0.44) : rgba(VIO, 0.48); g.lineWidth = 2.2; g.stroke();
    });

    vignette(g, W, H, 0.45, 0.56);
    grain(g, W, H, 0.02, 42);
  }, 0.85);

  /* 旋转等离子曲率加速环（820x820，纯 GPU rotate） */
  piece('warp-ring', 820, 820, g => {
    const c = 410;
    for (let i = 0; i < 3; i++) {
      const a0 = (i * 120 + 14) * RAD, a1 = (i * 120 + 92) * RAD;
      neon(g, G => { G.beginPath(); G.arc(c, c, 378, a0, a1); }, i === 0 ? CYAN : i === 1 ? VIO : '#56a8ff', 4, {a: 0.72});
    }
    for (let i = 0; i < 36; i++) {
      const a = i * 10 * RAD, big = i % 3 === 0;
      g.strokeStyle = big ? rgba(CYAN, 0.65) : rgba(VIO, 0.35);
      g.lineWidth = big ? 3 : 1.5;
      g.beginPath(); g.moveTo(c + Math.cos(a) * 350, c + Math.sin(a) * 350); g.lineTo(c + Math.cos(a) * 366, c + Math.sin(a) * 366); g.stroke();
    }
  }, 0.88);
})();
