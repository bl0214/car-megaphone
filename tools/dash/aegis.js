/* 神盾战甲：暗金黑曜外骨骼装甲 + 对称展翼 V 型能量转速双翅 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const GOLD = '#ebb846', AMB = '#ff7b18', BLUE = '#42c2ff';
  const GOLD_TONES = [[0, '#1e1204'], [0.25, '#684514'], [0.55, '#c48f32'], [0.8, '#f0cb6e'], [1, '#fff6d4']];
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('aegis-bg', W, H, g => {
    /* 哑光黑曜石战甲影棚底 */
    g.fillStyle = radial(g, X, 460, 100, 1520, [[0, '#191612'], [0.48, '#0c0b0a'], [1, '#040404']]);
    g.fillRect(0, 0, W, H);

    /* 细腻拉丝碳甲暗斜纹 */
    g.strokeStyle = 'rgba(235,184,70,0.045)'; g.lineWidth = 2;
    for (let x = -H; x < W + H; x += 28) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H * 0.45, H); g.stroke();
    }

    /* 宽屏两侧重装暗金护肩装甲翼 */
    [-1, 1].forEach(s => {
      P(g, [[s * 775, 42], [s * 1350, 130], [s * 1290, 870], [s * 775, 958], [s * 830, 740], [s * 830, 260]]);
      g.fillStyle = linear(g, X + s * 780, 0, X + s * 1340, H, [[0, '#241e16'], [0.5, '#13110e'], [1, '#090807']]); g.fill();
      g.strokeStyle = rgba(GOLD, 0.45); g.lineWidth = 3; g.stroke();
      /* 镀金折角装甲饰片 */
      P(g, [[s * 870, 220], [s * 1160, 280], [s * 1130, 322], [s * 870, 265]]);
      g.fillStyle = linear(g, 0, 220, 0, 322, [[0, '#f5d276'], [0.5, '#b68328'], [1, '#5c3f0e']]); g.fill();
      P(g, [[s * 870, 735], [s * 1130, 678], [s * 1160, 720], [s * 870, 780]]);
      g.fill();
    });

    /* 主战甲六角盾牌外壳 */
    const shield = [[-748, 72], [-440, 24], [440, 24], [748, 72], [748, 868], [440, 976], [-440, 976], [-748, 868]];
    P(g, shield);
    g.fillStyle = linear(g, 0, 24, 0, 976, [[0, '#141210'], [0.5, '#0c0b0a'], [1, '#12100d']]); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 4; g.stroke();

    /* 上半区对称 V 型展翼转速光槽底框 */
    P(g, [[-716, 128], [-152, 232], [152, 232], [716, 128], [690, 274], [152, 356], [-152, 356], [-690, 274]]);
    g.fillStyle = '#070606'; g.fill();
    g.strokeStyle = rgba(GOLD, 0.45); g.lineWidth = 2.5; g.stroke();

    /* 中央战甲盾形速度主核 */
    const core = [[-250, 376], [250, 376], [278, 690], [0, 822], [-278, 690]];
    P(g, core);
    g.fillStyle = radial(g, X, 570, 40, 300, [[0, '#221b12'], [0.68, '#100e0c'], [1, '#080706']]); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 3.5; g.stroke();

    /* 左右对称护甲遥测舱 */
    const lBox = [[-714, 384], [-314, 384], [-334, 838], [-690, 838]];
    const rBox = [[714, 384], [314, 384], [334, 838], [690, 838]];
    [lBox, rBox].forEach(pts => {
      P(g, pts); g.fillStyle = 'rgba(18,16,13,0.9)'; g.fill();
      g.strokeStyle = rgba(GOLD, 0.36); g.lineWidth = 2.5; g.stroke();
    });

    /* 四角沉头金螺栓 */
    [[-708, 102], [708, 102], [-708, 844], [708, 844]].forEach(([bx, by]) => bolt(g, X + bx, by, 9.5, GOLD_TONES));

    vignette(g, W, H, 0.42, 0.56);
    grain(g, W, H, 0.024, 512);
  }, 0.85);
})();
