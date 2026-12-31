/* 方程式：现代 F1 碳纤维方向盘一体座舱（立体翻毛皮握把 + 彩色阳极旋钮 + 顶部 15 颗换挡 LED 座 + 赛用 LCD） */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  function knob(g, cx, cy, r, col1, col2, lbl) {
    const s = Math.ceil(r * 2.8), c = s / 2;
    const tones = [[0, '#090909'], [0.3, col2], [0.65, col1], [0.92, '#ffffff'], [1, '#ffffff']];
    const k = relief(s, s, G => {
      G.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = i * TAU / 16, rr0 = (i & 1) ? r * 0.88 : r;
        const x = c + Math.cos(a) * rr0, y = c + Math.sin(a) * rr0;
        if (i === 0) G.moveTo(x, y); else G.lineTo(x, y);
      }
      G.closePath(); G.fill();
    }, MAT.metal(tones, {gain: 0.95}), {bevel: 6, shadow: {blur: 12, y: 6, color: 'rgba(0,0,0,.9)'}});
    g.drawImage(k, X + cx - c, cy - c);
    g.fillStyle = '#121418'; disc(g, X + cx, cy, r * 0.56);
    g.strokeStyle = col1; g.lineWidth = 3;
    g.beginPath(); g.moveTo(X + cx, cy); g.lineTo(X + cx, cy - r * 0.48); g.stroke();
    if (lbl) {
      g.fillStyle = '#c6d0dc'; g.font = '700 20px Oxanium, sans-serif'; g.textAlign = 'center';
      g.fillText(lbl, X + cx, cy + r + 24);
    }
  }

  function pushBtn(g, cx, cy, r, color, lbl) {
    g.fillStyle = '#060708'; disc(g, X + cx, cy, r + 5);
    g.fillStyle = radial(g, X + cx - r * 0.25, cy - r * 0.25, 2, r, [[0, '#ffffff'], [0.25, color], [1, '#181818']]);
    disc(g, X + cx, cy, r);
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.arc(X + cx, cy, r - 2, 0, TAU); g.stroke();
    if (lbl) {
      g.fillStyle = '#0c0d10'; g.font = '700 18px Oxanium, sans-serif'; g.textAlign = 'center';
      g.fillText(lbl, X + cx, cy + 7);
    }
  }

  piece('f1wheel-bg', W, H, g => {
    /* 赛道深暗背景（宽屏可见两侧空气动力学翼板） */
    g.fillStyle = radial(g, X, 500, 140, 1500, [[0, '#141920'], [0.55, '#090b0f'], [1, '#030406']]);
    g.fillRect(0, 0, W, H);
    /* 宽屏两侧换挡拨片碳纤维延伸 */
    [-1, 1].forEach(s => {
      P(g, [[s * 780, 260], [s * 1060, 210], [s * 1120, 440], [s * 800, 480]]);
      g.fillStyle = linear(g, X + s * 780, 210, X + s * 1120, 480, [[0, '#1c2026'], [0.5, '#2b3038'], [1, '#121519']]); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2; g.stroke();
    });

    /* F1 方向盘主体碳纤维轮廓 */
    const body = [
      [-740, 110], [-560, 24], [560, 24], [740, 110],
      [840, 240], [875, 480], [840, 770], [720, 940],
      [560, 960], [490, 860], [-490, 860], [-560, 960],
      [-720, 940], [-840, 770], [-875, 480], [-840, 240]
    ];
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.95)'; g.shadowBlur = 50; g.shadowOffsetY = 20;
    P(g, body); g.fillStyle = '#080a0c'; g.fill();
    g.restore();

    /* 方向盘碳布纹理裁剪填充 */
    g.save();
    P(g, body); g.clip();
    g.drawImage(carbon(1820, 980, 8, 16, 36), X - 910, 10);
    g.fillStyle = linear(g, X - 840, 24, X + 840, 960, [[0, 'rgba(255,255,255,0.12)'], [0.4, 'rgba(0,0,0,0)'], [0.75, 'rgba(255,255,255,0.06)'], [1, 'rgba(0,0,0,0.35)']]);
    g.fillRect(X - 910, 10, 1820, 980);
    /* 左右翻毛皮人体工学握把（带红缝线！） */
    [-1, 1].forEach(s => {
      P(g, [[s * 695, 220], [s * 870, 240], [s * 890, 500], [s * 860, 810], [s * 710, 955], [s * 635, 860], [s * 690, 520]]);
      g.fillStyle = linear(g, X + s * 640, 0, X + s * 880, 0, [[0, '#121316'], [0.45, '#25272c'], [1, '#0e0f12']]); g.fill();
      g.strokeStyle = '#ff2838'; g.lineWidth = 3; g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(X + s * 710, 240); g.quadraticCurveTo(X + s * 740, 520, X + s * 690, 890); g.stroke();
      g.setLineDash([]);
    });
    g.restore();
    P(g, body); g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 4; g.stroke();

    /* 顶部 15 颗换挡 LED 暗槽外壳 */
    g.fillStyle = '#07080a';
    g.beginPath(); g.roundRect(X - 490, 58, 980, 74, 37); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2.5; g.stroke();
    for (let i = 0; i < 15; i++) {
      const lx = X - 420 + i * 60;
      g.fillStyle = '#181b20'; disc(g, lx, 95, 18);
      g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1.5; g.stroke();
    }

    /* 中央嵌入式 F1 赛用防眩光 LCD 屏幕框 */
    g.fillStyle = '#040507';
    g.beginPath(); g.roundRect(X - 486, 162, 972, 540, 22); g.fill();
    g.strokeStyle = '#4c5460'; g.lineWidth = 5; g.stroke();
    g.fillStyle = linear(g, 0, 170, 0, 694, [[0, '#070a0f'], [1, '#0d121a']]);
    g.beginPath(); g.roundRect(X - 474, 174, 948, 516, 14); g.fill();

    /* 屏幕下方三个标志性阳极氧化彩色策略旋钮 + 两侧彩钮 */
    knob(g, -290, 782, 46, '#ff3a30', '#5a0e0a', 'DIFF');
    knob(g, 0, 782, 50, '#ffd028', '#5c4408', 'STRAT');
    knob(g, 290, 782, 46, '#28b8ff', '#083a5c', 'BBAL');

    /* 左右侧功能快按键（DRS / PIT / OVT / RAD） */
    pushBtn(g, -590, 260, 32, '#22e068', 'DRS');
    pushBtn(g, -600, 385, 32, '#ff3030', 'OVT');
    pushBtn(g, -590, 510, 32, '#ffd028', 'PIT');
    pushBtn(g, 590, 260, 32, '#28b8ff', 'RAD');
    pushBtn(g, 600, 385, 32, '#ff7a18', 'MIX');
    pushBtn(g, 590, 510, 32, '#c864ff', 'ERS');

    vignette(g, W, H, 0.36, 0.56);
    grain(g, W, H, 0.022, 1001);
  }, 0.85);
})();
