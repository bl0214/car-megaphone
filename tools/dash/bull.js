/* 蛮牛超跑：兰博基尼风格锻造碳纤 + 标志性 Y 字日行光刃 + 三联六边形超跑座舱 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const ORG = '#ff6a00', LIME = '#d6ff1e', RED = '#ff1c34';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function hex(g, cx, cy, r, rot = 0) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + i * TAU / 6, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  piece('bull-bg', W, H, g => {
    /* 暗锻造碳纤维底板（大块不规则碳晶质感） */
    g.fillStyle = '#07080a'; g.fillRect(0, 0, W, H);
    const r = rng(6500);
    for (let i = 0; i < 420; i++) {
      const cx = r() * W, cy = r() * H, sz = 18 + r() * 48, v = 12 + (r() * 24 | 0);
      g.save(); g.translate(cx, cy); g.rotate(r() * TAU);
      g.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      g.fillRect(-sz / 2, -sz * 0.25, sz, sz * 0.5);
      g.restore();
    }
    g.fillStyle = radial(g, X, 500, 140, 1520, [[0, 'rgba(255,106,0,0.12)'], [0.55, 'rgba(0,0,0,0.22)'], [1, 'rgba(0,0,0,0.82)']]);
    g.fillRect(0, 0, W, H);

    /* 宽屏两翼：标志性锋利 Y 字橙色光刃（Aventador / Revuelto 灵魂！） */
    [-1, 1].forEach(s => {
      const yPts = [[s * 1360, 180], [s * 1050, 500], [s * 1360, 820]];
      neon(g, G => {
        G.beginPath(); G.moveTo(X + s * 1340, 190); G.lineTo(X + s * 1040, 500); G.lineTo(X + s * 1340, 810);
        G.moveTo(X + s * 1040, 500); G.lineTo(X + s * 785, 500);
      }, ORG, 6, {a: 0.92, spread: 1.4});
      /* 碳纤棱角进气风刀 */
      P(g, [[s * 820, 80], [s * 1240, 80], [s * 960, 420], [s * 820, 420]]);
      g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 2; g.stroke();
      P(g, [[s * 820, 920], [s * 1240, 920], [s * 960, 580], [s * 820, 580]]);
      g.stroke();
    });

    /* 主操控舱锋利八边棱壳 */
    const frame = [[-748, 92], [-640, 26], [640, 26], [748, 92], [748, 908], [640, 974], [-640, 974], [-748, 908]];
    P(g, frame);
    g.fillStyle = 'rgba(9,10,13,0.92)'; g.fill();
    g.strokeStyle = rgba(ORG, 0.78); g.lineWidth = 4; g.stroke();

    /* 左六边翼舱 + 右六边翼舱 */
    const lPod = [[-716, 152], [-420, 152], [-348, 310], [-348, 690], [-420, 848], [-716, 848]];
    const rPod = [[716, 152], [420, 152], [348, 310], [348, 690], [420, 848], [716, 848]];
    [lPod, rPod].forEach(pts => {
      P(g, pts); g.fillStyle = linear(g, 0, 152, 0, 848, [[0, '#13151b'], [1, '#090a0e']]); g.fill();
      g.strokeStyle = 'rgba(255,140,40,0.42)'; g.lineWidth = 2.5; g.stroke();
    });

    /* 中央巨型正六边形超跑主转速盘 */
    hex(g, X, 500, 396, 0);
    g.fillStyle = radial(g, X, 500, 50, 400, [[0, '#1c1410'], [0.68, '#0c0d11'], [1, '#060709']]); g.fill();
    g.strokeStyle = ORG; g.lineWidth = 4.5; g.stroke();
    hex(g, X, 500, 366, 0);
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1.8; g.stroke();

    /* 上下尖锐装饰光刃 */
    neon(g, G => { G.beginPath(); G.moveTo(X - 420, 52); G.lineTo(X + 420, 52); }, ORG, 3, {a: 0.8});
    neon(g, G => { G.beginPath(); G.moveTo(X - 360, 948); G.lineTo(X + 360, 948); }, LIME, 2.5, {a: 0.65});

    vignette(g, W, H, 0.42, 0.56);
    grain(g, W, H, 0.024, 650);
  }, 0.85);
})();
