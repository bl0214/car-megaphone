/* 地平线：现代 AAA 竞速极简暗夜玻璃悬浮 UI 底板与光弧晕 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const PINK = '#ff2e74', CYAN = '#38b6ff';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function glassCard(g, x, y, w, h, r, accent) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = 32; g.shadowOffsetY = 14;
    g.fillStyle = linear(g, x, y, x, y + h, [[0, 'rgba(26,32,48,0.72)'], [1, 'rgba(12,16,26,0.82)']]);
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
    g.restore();
    /* 顶部玻璃高光边 */
    g.save();
    g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
    g.fillStyle = linear(g, x, y, x, y + 70, [[0, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(x, y, w, 70);
    if (accent) {
      g.fillStyle = linear(g, x, y, x + w * 0.65, y, [[0, accent], [1, 'rgba(0,0,0,0)']]);
      g.fillRect(x, y, w * 0.65, 4);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 1.8;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke();
  }

  piece('forza-bg', W, H, g => {
    /* 高级珠光午夜蓝黑影棚底 */
    g.fillStyle = radial(g, X, 460, 100, 1520, [[0, '#13192b'], [0.45, '#0a0e19'], [1, '#05070d']]);
    g.fillRect(0, 0, W, H);

    /* 柔和双色竞速氛围流光（左冰蓝、右品红） */
    g.fillStyle = radial(g, X - 560, 320, 20, 680, [[0, 'rgba(56,182,255,0.16)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, X + 580, 640, 20, 680, [[0, 'rgba(255,46,116,0.16)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, W, H);

    /* 宽屏两侧动感竞速斜切速度带 */
    [-1, 1].forEach(s => {
      for (let i = 0; i < 4; i++) {
        const y0 = 180 + i * 175, a = 0.08 + i * 0.025;
        P(g, [[s * 790, y0], [s * 1360, y0 - 70], [s * 1360, y0 - 46], [s * 790, y0 + 24]]);
        g.fillStyle = s < 0 ? rgba(CYAN, a) : rgba(PINK, a);
        g.fill();
      }
      /* 极简金属饰翼 */
      P(g, [[s * 830, 88], [s * 1290, 128], [s * 1230, 872], [s * 830, 912]]);
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2; g.stroke();
    });

    /* 中央大弧背后的深邃悬浮圆盘基座 */
    g.fillStyle = radial(g, X, 515, 220, 415, [[0, 'rgba(18,24,38,0.88)'], [0.76, 'rgba(10,14,24,0.86)'], [0.92, 'rgba(56,182,255,0.12)'], [1, 'rgba(0,0,0,0)']]);
    disc(g, X, 515, 415);
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
    g.beginPath(); g.arc(X, 515, 392, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(X, 515, 286, 0, TAU); g.stroke();

    /* 左翼玻璃信息卡（功率/扭矩曲线 + 车名） */
    glassCard(g, X - 734, 88, 344, 412, 24, CYAN);
    glassCard(g, X - 734, 526, 344, 386, 24, '#8c9cb8');
    /* 右翼玻璃信息卡（G 值钻石 + 踏板/涡轮） */
    glassCard(g, X + 390, 88, 344, 412, 24, PINK);
    glassCard(g, X + 390, 526, 344, 386, 24, CYAN);

    /* 顶部极简细状态线 */
    g.fillStyle = linear(g, X - 360, 48, X + 360, 48, [[0, 'rgba(56,182,255,0)'], [0.3, rgba(CYAN, 0.7)], [0.7, rgba(PINK, 0.7)], [1, 'rgba(255,46,116,0)']]);
    g.fillRect(X - 360, 48, 720, 3);

    vignette(g, W, H, 0.42, 0.56);
    grain(g, W, H, 0.022, 61);
  }, 0.85);

  /* 中央渐变光环底晕（GPU opacity 控制强弱） */
  piece('forza-halo', 840, 840, g => {
    const c = 420;
    g.strokeStyle = linear(g, 80, 740, 760, 120, [[0, CYAN], [0.55, '#925cff'], [1, PINK]]);
    g.lineWidth = 48; g.lineCap = 'round';
    g.save(); g.filter = 'blur(26px)';
    g.beginPath(); g.arc(c, c, 345, (145) * RAD, (395) * RAD); g.stroke();
    g.restore();
  }, 0.86);
})();
