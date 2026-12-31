/* 战机平显：夜航战斗机座舱框、准直平显玻璃反光与暗夜地平雾 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const HUD = '#28ff7a';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('fighter-bg', W, H, g => {
    /* 高空夜航深墨绿星空底 */
    g.fillStyle = linear(g, 0, 0, 0, H, [[0, '#020705'], [0.46, '#05140e'], [0.54, '#082016'], [1, '#020604']]);
    g.fillRect(0, 0, W, H);

    /* 远处微弱地平线夜雾带 */
    g.fillStyle = linear(g, 0, 420, 0, 580, [[0, 'rgba(40,255,122,0)'], [0.5, 'rgba(40,255,122,0.065)'], [1, 'rgba(40,255,122,0)']]);
    g.fillRect(0, 420, W, 160);

    /* 微弱高空星点 */
    const r = rng(1986);
    for (let i = 0; i < 120; i++) {
      const sx = r() * W, sy = r() * 440, a = 0.08 + r() * 0.25;
      g.fillStyle = `rgba(180,255,210,${a.toFixed(2)})`;
      disc(g, sx, sy, 0.8 + r() * 1.1);
    }

    /* 平显光学组合玻璃（Combiner Glass）轮廓 */
    const glassPts = [[-660, 46], [660, 46], [732, 134], [732, 916], [656, 964], [-656, 964], [-732, 916], [-732, 134]];
    g.save();
    P(g, glassPts); g.clip();
    g.fillStyle = radial(g, X, 500, 120, 780, [[0, 'rgba(30,255,115,0.07)'], [0.7, 'rgba(18,120,64,0.04)'], [1, 'rgba(40,255,122,0.12)']]);
    g.fillRect(X - 750, 30, 1500, 950);
    /* 斜向镀膜反光 */
    g.fillStyle = linear(g, X - 680, 40, X + 200, 520, [[0, 'rgba(160,255,205,0.09)'], [0.45, 'rgba(160,255,205,0.02)'], [1, 'rgba(0,0,0,0)']]);
    poly(g, [[X - 740, 40], [X + 180, 40], [X - 240, 620], [X - 740, 620]]); g.fill();
    g.restore();

    /* 组合玻璃绿色光学厚边 */
    P(g, glassPts); g.strokeStyle = 'rgba(72,255,148,0.42)'; g.lineWidth = 5; g.stroke();
    P(g, glassPts); g.strokeStyle = 'rgba(200,255,222,0.28)'; g.lineWidth = 1.5; g.stroke();

    /* 左右重型战斗机金属座舱支架（窄屏靠边、宽屏完整展开） */
    [-1, 1].forEach(s => {
      P(g, [[s * 762, 0], [s * 1400, 0], [s * 1400, 1000], [s * 762, 1000], [s * 794, 920], [s * 794, 80]]);
      g.fillStyle = linear(g, X + s * 762, 0, X + s * 1140, 0, [[0, '#18211d'], [0.22, '#24302b'], [0.55, '#111715'], [1, '#080b0a']]);
      g.fill();
      g.strokeStyle = 'rgba(130,175,155,0.22)'; g.lineWidth = 3; g.stroke();
      /* 机舱侧翼机械铆钉 */
      for (let i = 0; i < 6; i++) bolt(g, X + s * 846, 130 + i * 148, 8.5, DARK);
      /* 侧翼战术警示格 */
      g.strokeStyle = rgba(HUD, 0.25); g.lineWidth = 2;
      g.strokeRect(X + (s > 0 ? 915 : -1245), 240, 330, 520);
      g.fillStyle = 'rgba(40,255,122,0.04)';
      g.fillRect(X + (s > 0 ? 915 : -1245), 240, 330, 520);
    });

    /* 下沿准直镜头底座阴影 */
    g.fillStyle = linear(g, 0, 938, 0, 1000, [[0, 'rgba(6,10,8,0)'], [0.35, '#0b100e'], [1, '#040605']]);
    g.fillRect(0, 938, W, 62);

    vignette(g, W, H, 0.45, 0.56);
    grain(g, W, H, 0.025, 99);
  }, 0.85);
})();
