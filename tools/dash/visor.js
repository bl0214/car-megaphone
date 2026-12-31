/* 纳米战甲：AR 战甲头盔全息目镜 HUD（曲面光学镜框 + 全息青金同心光环 + 锁定准星） */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const CYAN = '#36eeff', GOLD = '#ffd25a', DEEP = '#04121f';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('visor-bg', W, H, g => {
    /* 头盔 AR 光学透视深蓝青夜空底 */
    g.fillStyle = radial(g, X, 495, 140, 1520, [[0, '#0a263a'], [0.46, '#051524'], [0.82, '#030a14'], [1, '#010408']]);
    g.fillRect(0, 0, W, H);

    /* 微透曲面全息光学经纬线（模拟弧形面甲内壁投影！） */
    g.strokeStyle = 'rgba(54,238,255,0.08)'; g.lineWidth = 1.4;
    for (let r = 340; r <= 1280; r += 160) {
      g.beginPath(); g.arc(X, 500, r, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      g.beginPath(); g.moveTo(X + Math.cos(a) * 320, 500 + Math.sin(a) * 320); g.lineTo(X + Math.cos(a) * 1400, 500 + Math.sin(a) * 1400); g.stroke();
    }

    /* 头盔眉骨与下颚弧形阴影剪影（极具 AR 头盔第一视角代入感！） */
    g.fillStyle = linear(g, 0, 0, 0, 130, [[0, '#02050a'], [0.65, '#070f1a'], [1, 'rgba(7,15,26,0)']]);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 125); g.quadraticCurveTo(X, 34, 0, 125); g.closePath(); g.fill();
    g.strokeStyle = rgba(CYAN, 0.36); g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(0, 120); g.quadraticCurveTo(X, 34, W, 120); g.stroke();

    g.fillStyle = linear(g, 0, 875, 0, 1000, [[0, 'rgba(7,15,26,0)'], [0.35, '#070f1a'], [1, '#02050a']]);
    g.beginPath(); g.moveTo(0, 1000); g.lineTo(W, 1000); g.lineTo(W, 875); g.quadraticCurveTo(X, 966, 0, 875); g.closePath(); g.fill();
    g.strokeStyle = rgba(CYAN, 0.36); g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(0, 880); g.quadraticCurveTo(X, 966, W, 880); g.stroke();

    /* 宽屏两侧头盔钛金护颊剪影与金蓝光条 */
    [-1, 1].forEach(s => {
      P(g, [[s * 960, 0], [s * 1400, 0], [s * 1400, 1000], [s * 960, 1000], [s * 830, 740], [s * 830, 260]]);
      g.fillStyle = linear(g, X + s * 830, 0, X + s * 1400, 0, [[0, '#0a1320'], [0.4, '#142030'], [1, '#060a10']]); g.fill();
      neon(g, G => { G.beginPath(); G.moveTo(X + s * 955, 40); G.lineTo(X + s * 838, 260); G.lineTo(X + s * 838, 740); G.lineTo(X + s * 955, 960); }, CYAN, 2.5, {a: 0.7});
      /* 战甲金饰棱线 */
      g.strokeStyle = rgba(GOLD, 0.45); g.lineWidth = 4;
      g.beginPath(); g.moveTo(X + s * 1040, 140); g.lineTo(X + s * 940, 320); g.lineTo(X + s * 940, 680); g.lineTo(X + s * 1040, 860); g.stroke();
    });

    /* 左右悬浮全息侧翼透视框（略微朝中心倾斜的梯形 AR 视窗） */
    const leftCard = [[-726, 178], [-392, 224], [-392, 776], [-726, 822]];
    const rightCard = [[726, 178], [392, 224], [392, 776], [726, 822]];
    [leftCard, rightCard].forEach(pts => {
      P(g, pts);
      g.fillStyle = 'rgba(6,28,46,0.56)'; g.fill();
      g.strokeStyle = rgba(CYAN, 0.52); g.lineWidth = 2.5; g.stroke();
    });

    /* 中央主光学靶环底座 */
    g.fillStyle = radial(g, X, 500, 120, 355, [[0, 'rgba(10,48,74,0.34)'], [0.75, 'rgba(6,24,42,0.55)'], [1, 'rgba(0,0,0,0)']]);
    disc(g, X, 500, 355);
    g.strokeStyle = rgba(CYAN, 0.45); g.lineWidth = 2;
    g.beginPath(); g.arc(X, 500, 344, 0, TAU); g.stroke();
    g.strokeStyle = rgba(GOLD, 0.32); g.lineWidth = 2;
    g.beginPath(); g.arc(X, 500, 266, 0, TAU); g.stroke();

    vignette(g, W, H, 0.45, 0.58);
    grain(g, W, H, 0.02, 2026);
  }, 0.85);

  /* 中央全息精密光学虹膜校准环（720x720，GPU 旋转） */
  piece('visor-iris', 720, 720, g => {
    const c = 360;
    for (let i = 0; i < 6; i++) {
      const a0 = (i * 60 + 8) * RAD, a1 = (i * 60 + 52) * RAD;
      g.strokeStyle = i % 2 ? rgba(GOLD, 0.65) : rgba(CYAN, 0.72);
      g.lineWidth = 4;
      g.beginPath(); g.arc(c, c, 348, a0, a1); g.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const a = i * 7.5 * RAD, big = i % 4 === 0, r0 = big ? 322 : 332, r1 = 342;
      g.strokeStyle = big ? CYAN : rgba(CYAN, 0.38); g.lineWidth = big ? 3 : 1.5;
      g.beginPath(); g.moveTo(c + r0 * Math.cos(a), c + r0 * Math.sin(a)); g.lineTo(c + r1 * Math.cos(a), c + r1 * Math.sin(a)); g.stroke();
    }
    /* 内弧四组光学游标 */
    for (let i = 0; i < 4; i++) {
      const a0 = (i * 90 + 25) * RAD, a1 = (i * 90 + 65) * RAD;
      g.strokeStyle = rgba(CYAN, 0.5); g.lineWidth = 3;
      g.beginPath(); g.arc(c, c, 274, a0, a1); g.stroke();
    }
  }, 0.88);

  /* 追踪 G 值的 AR 菱形目标锁定准星（120x120，GPU 平移） */
  piece('visor-lock', 120, 120, g => {
    const c = 60;
    poly(g, [[c, 16], [104, c], [c, 104], [16, c]]);
    g.strokeStyle = GOLD; g.lineWidth = 3.5; g.stroke();
    g.strokeStyle = CYAN; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(c, 4); g.lineTo(c, 26); g.moveTo(c, 94); g.lineTo(c, 116);
    g.moveTo(4, c); g.lineTo(26, c); g.moveTo(94, c); g.lineTo(116, c);
    g.stroke();
    g.fillStyle = '#ffffff'; disc(g, c, c, 4.5);
  }, 0.88);
})();
