/* 初号机：紫黑装甲舱、六边形蜂巢光栅与橙绿警戒 HUD 底板 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const PURP = [[0, '#090412'], [0.22, '#22103c'], [0.46, '#48227a'], [0.68, '#733cb8'], [0.88, '#a674e8'], [1, '#e8d8ff']];
  const cut = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function hexGrid(g, x0, y0, x1, y1, r, color, lw) {
    const dx = r * 1.5, dy = r * Math.sqrt(3);
    g.save();
    g.strokeStyle = color; g.lineWidth = lw;
    g.beginPath();
    for (let col = Math.floor(x0 / dx) - 1; col * dx <= x1 + r; col++) {
      const cx = col * dx, off = (col & 1) ? dy / 2 : 0;
      for (let row = Math.floor(y0 / dy) - 1; row * dy <= y1 + dy; row++) {
        const cy = row * dy + off;
        for (let i = 0; i < 6; i++) {
          const a = i * TAU / 6, px0 = cx + r * Math.cos(a), py0 = cy + r * Math.sin(a);
          if (i === 0) g.moveTo(px0, py0); else g.lineTo(px0, py0);
        }
        g.closePath();
      }
    }
    g.stroke();
    g.restore();
  }

  function hazard(g, x, y, w, h, c1, c2, step = 36) {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = c1; g.fillRect(x, y, w, h);
    g.fillStyle = c2;
    for (let sx = x - h; sx < x + w + h; sx += step * 2) {
      poly(g, [[sx, y + h], [sx + step, y + h], [sx + step + h * 0.72, y], [sx + h * 0.72, y]]);
      g.fill();
    }
    g.restore();
  }

  function screen(g, pts, glow) {
    const xs = pts.map(p => X + p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
    g.save();
    P(g, pts); g.clip();
    g.fillStyle = linear(g, x0, y0, x0, y1, [[0, '#07050c'], [0.55, '#0d0917'], [1, '#160d1f']]);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = radial(g, (x0 + x1) / 2, (y0 + y1) / 2, 20, Math.max(x1 - x0, y1 - y0) * 0.65, [[0, rgba(glow, 0.14)], [1, rgba(glow, 0)]]);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = 'rgba(255,130,30,.04)';
    for (let y = y0; y < y1; y += 6) g.fillRect(x0, y, x1 - x0, 1.5);
    g.restore();
    P(g, pts); g.strokeStyle = rgba(glow, 0.55); g.lineWidth = 3; g.stroke();
    P(g, pts); g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 8;
    g.save(); P(g, pts); g.clip(); g.stroke(); g.restore();
  }

  piece('eva-bg', W, H, g => {
    /* 暗紫作战室底色 + 径向能量光 */
    g.fillStyle = radial(g, X, 490, 120, 1480, [[0, '#190d2b'], [0.46, '#0e071a'], [1, '#05030a']]);
    g.fillRect(0, 0, W, H);
    /* 全局六边形蜂巢光栅 */
    hexGrid(g, 0, 0, W, H, 42, 'rgba(130,72,215,0.16)', 1.6);
    hexGrid(g, X - 740, 60, X + 740, 940, 42, 'rgba(255,126,28,0.11)', 1.4);

    /* 两侧宽屏紫甲护翼 */
    [-1, 1].forEach(s => {
      const wing = [[s * 775, 42], [s * 1170, 88], [s * 1360, 220], [s * 1360, 780], [s * 1170, 912], [s * 775, 958], [s * 830, 830], [s * 830, 170]];
      g.save();
      P(g, wing); g.clip();
      g.fillStyle = linear(g, X + s * 780, 0, X + s * 1360, H, [[0, '#2a124a'], [0.45, '#190a2f'], [1, '#0b0516']]);
      g.fillRect(0, 0, W, H);
      hexGrid(g, s > 0 ? X + 760 : 0, 0, s > 0 ? W : X - 760, H, 28, 'rgba(62,245,148,0.13)', 1.5);
      /* 标志性的翠绿装甲条 */
      poly(g, [[X + s * 860, 170], [X + s * 912, 170], [X + s * 972, 830], [X + s * 920, 830]]);
      g.fillStyle = linear(g, 0, 170, 0, 830, [[0, '#186a42'], [0.5, '#3ef298'], [1, '#145838']]);
      g.fill();
      poly(g, [[X + s * 1015, 230], [X + s * 1042, 230], [X + s * 1090, 770], [X + s * 1063, 770]]);
      g.fillStyle = 'rgba(255,126,28,0.75)';
      g.fill();
      g.restore();
      P(g, wing); g.strokeStyle = 'rgba(168,112,255,0.45)'; g.lineWidth = 3; g.stroke();
    });

    /* 上下警戒斜纹带 */
    hazard(g, X - 745, 20, 1490, 32, '#13090a', '#ff7a18', 24);
    hazard(g, X - 745, 948, 1490, 32, '#13090a', '#ff7a18', 24);
    g.strokeStyle = '#ff9c38'; g.lineWidth = 2;
    g.strokeRect(X - 745, 20, 1490, 32);
    g.strokeRect(X - 745, 948, 1490, 32);

    /* 主作战壳体边框 */
    const frame = cut(-752, 66, 752, 934, 34);
    P(g, frame);
    g.fillStyle = linear(g, X, 66, X, 934, [[0, 'rgba(34,15,62,0.82)'], [0.5, 'rgba(16,8,30,0.86)'], [1, 'rgba(24,10,44,0.88)']]);
    g.fill();
    g.strokeStyle = '#7e44cf'; g.lineWidth = 4; g.stroke();

    /* 左区：垂直同步率/转速能量塔 */
    screen(g, cut(-726, 94, -354, 906, 22), '#ff7a18');
    /* 中区：八角形 MAGI 车速/挡位核心舱 */
    screen(g, cut(-326, 94, 326, 650, 56), '#38f28a');
    /* 中下：系统状态与里程条 */
    screen(g, cut(-326, 676, 326, 906, 22), '#ff7a18');
    /* 右上：三核波段与负荷监视区 */
    screen(g, cut(354, 94, 726, 520, 22), '#ff7a18');
    /* 右下：三组数据盒 */
    screen(g, cut(354, 546, 726, 906, 22), '#8d52f5');

    /* 中央核心八角内嵌微光环 */
    const core = cut(-254, 152, 254, 594, 48);
    P(g, core); g.strokeStyle = 'rgba(255,126,28,0.34)'; g.lineWidth = 2; g.stroke();
    neon(g, G => { G.beginPath(); G.moveTo(X - 310, 663); G.lineTo(X + 310, 663); }, '#38f28a', 2.4, {a: 0.7});

    /* 四角小六角螺栓 */
    [[-718, 92], [718, 92], [-718, 908], [718, 908]].forEach(([bx, by]) => bolt(g, X + bx, by, 10, PURP));
    vignette(g, W, H, 0.48, 0.52);
    grain(g, W, H, 0.03, 19);
  }, 0.84);

  /* 垂直转速柱发光能量贴图（橙→绿→红） */
  piece('eva-bar', 160, 740, g => {
    for (let i = 0; i < 40; i++) {
      const t = i / 39, y = 720 - i * 18, h = 13;
      const col = t > 0.84 ? '#ff2a3c' : t > 0.62 ? '#ff8b1f' : '#3bf292';
      g.fillStyle = linear(g, 10, y, 150, y, [[0, rgba(col, 0.55)], [0.5, col], [1, rgba(col, 0.55)]]);
      g.beginPath(); g.roundRect(14, y, 132, h, 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.48)';
      g.fillRect(22, y + 2, 116, 2.5);
    }
  }, 0.88);
})();
