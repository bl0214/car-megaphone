/* 秋名山：经典 JDM 暗夜山道质感仪表台、白底机械双表壳 + 纸杯支架 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const CHROME = [[0, '#0a0b0d'], [0.22, '#3a3f46'], [0.46, '#848c96'], [0.7, '#d0d7df'], [0.88, '#f5f8fc'], [1, '#ffffff']];
  const LX = -370, LY = 475, LR = 330, RX = 270, RY = 455, RR = 250;

  function vinyl(w, h) {
    const n1 = noise(41), n2 = noise(73);
    return px(w, h, (x, y, o) => {
      const pebble = 0.5 + 0.5 * n1(x / 5.5, y / 5.5, 2) + 0.25 * n2(x / 2.2, y / 2.2);
      const v = 18 + 15 * pebble;
      o[0] = v * 0.96; o[1] = v; o[2] = v * 1.1;
    });
  }

  function whiteDial(g, cx, cy, r) {
    /* 金属表圈 */
    const s = Math.ceil(r * 2.34), c = s / 2;
    const bez = relief(s, s, G => ring(G, c, c, r + 26, r - 4), MAT.metal(CHROME, {gain: 0.95, tex: spun(c, c, 11, 0.08)}), {bevel: 12, shadow: {blur: 28, y: 12, color: 'rgba(0,0,0,.92)'}});
    g.drawImage(bez, X + cx - c, cy - c);
    /* 内阴影深槽 */
    g.fillStyle = '#090a0d'; disc(g, X + cx, cy, r);
    /* 经典米白赛用表盘面（略带暖背光晕） */
    g.fillStyle = radial(g, X + cx, cy - r * 0.12, 16, r, [[0, '#faf7ec'], [0.68, '#ece6d4'], [0.92, '#cfc6ae'], [1, '#8c836c']]);
    disc(g, X + cx, cy, r - 3);
    /* 细同心暗纹 */
    g.strokeStyle = 'rgba(20,24,30,0.12)'; g.lineWidth = 2;
    g.beginPath(); g.arc(X + cx, cy, r - 22, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(20,24,30,0.08)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(X + cx, cy, r * 0.56, 0, TAU); g.stroke();
    /* 玻璃微反光 */
    glass(g, X + cx, cy, r - 4, 0.16);
  }

  piece('initial-bg', W, H, g => {
    /* 深夜秋名山微雾天空与护栏虚化（宽屏两翼可见） */
    g.fillStyle = linear(g, 0, 0, 0, H, [[0, '#070912'], [0.48, '#101524'], [1, '#08090e']]);
    g.fillRect(0, 0, W, H);
    /* 两侧护栏反光光带 */
    [-1, 1].forEach(s => {
      g.fillStyle = radial(g, X + s * 1120, 420, 40, 460, [[0, 'rgba(255,175,65,0.22)'], [0.55, 'rgba(95,120,175,0.09)'], [1, 'rgba(0,0,0,0)']]);
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) {
        const yy = 280 + i * 95;
        g.fillStyle = 'rgba(255,190,85,0.18)';
        g.fillRect(s > 0 ? X + 830 : X - 1340, yy, 510, 4);
      }
    });

    /* 80-90 年代经典皮革纹理遮光罩 */
    const hood = layer(W, H, G => {
      G.fillStyle = '#fff';
      G.beginPath();
      G.roundRect(X - 790, 26, 1580, 948, 68);
      G.fill();
    });
    g.save();
    g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 50; g.shadowOffsetY = 18;
    g.drawImage(tint(hood, '#000'), 0, 0);
    g.restore();

    const pat = g.createPattern(vinyl(256, 256), 'repeat');
    g.save();
    g.beginPath(); g.roundRect(X - 790, 26, 1580, 948, 68); g.clip();
    g.fillStyle = pat; g.fillRect(X - 790, 26, 1580, 948);
    /* 遮光罩顶部柔光弧 */
    g.fillStyle = linear(g, 0, 26, 0, 240, [[0, 'rgba(255,255,255,.14)'], [0.4, 'rgba(255,255,255,.03)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(X - 790, 26, 1580, 240);
    /* 内嵌黑哑光仪表板底板 */
    g.fillStyle = linear(g, 0, 74, 0, 926, [[0, '#090a0d'], [0.5, '#12141a'], [1, '#08090c']]);
    g.beginPath(); g.roundRect(X - 748, 68, 1496, 864, 46); g.fill();
    g.strokeStyle = 'rgba(255,192,108,0.22)'; g.lineWidth = 3; g.stroke();
    g.restore();

    /* 左大白盘（转速）+ 右中白盘（时速） */
    whiteDial(g, LX, LY, LR);
    whiteDial(g, RX, RY, RR);

    /* 右下角经典数字里程/增压液晶窗 */
    g.fillStyle = '#0a0c0a';
    g.beginPath(); g.roundRect(X + 34, 738, 474, 158, 16); g.fill();
    g.strokeStyle = '#3c424a'; g.lineWidth = 3; g.stroke();
    g.fillStyle = linear(g, 0, 744, 0, 890, [[0, '#121d14'], [1, '#0c140e']]);
    g.beginPath(); g.roundRect(X + 42, 746, 458, 142, 10); g.fill();

    /* 最右侧杯架凹槽（给纸杯水表用） */
    g.fillStyle = '#0a0c10';
    g.beginPath(); g.roundRect(X + 544, 210, 178, 686, 22); g.fill();
    g.strokeStyle = 'rgba(255,188,82,0.34)'; g.lineWidth = 2.5; g.stroke();
    /* 顶部碳纹饰条与四颗经典暗银螺丝 */
    [[-718, 98], [718, 98], [-718, 902], [718, 902]].forEach(([bx, by]) => bolt(g, X + bx, by, 9, STEEL));
    vignette(g, W, H, 0.45, 0.56);
    grain(g, W, H, 0.025, 42);
  }, 0.85);

  /* 经典 JDM 红橙立体指针（轴心在 40, 290） */
  piece('initial-needle', 80, 360, g => {
    const body = relief(80, 360, G => {
      poly(G, [[37, 14], [43, 14], [48, 326], [32, 326]]);
      G.fill();
    }, MAT.matte('#eb2616', {spec: 0.55, amb: 0.42}), {bevel: 4, shadow: {blur: 10, y: 5, color: 'rgba(0,0,0,.6)'}});
    g.drawImage(body, 0, 0);
    /* 中心黑帽 + 金属铆钉 */
    g.drawImage(relief(80, 80, G => disc(G, 40, 40, 26), MAT.matte('#181a1e', {spec: 0.55, amb: 0.25}), {bevel: 10, shadow: {blur: 10, y: 4}}), 0, 250);
    g.drawImage(relief(40, 40, G => disc(G, 20, 20, 9), MAT.metal(CHROME, {gain: 1.1}), {bevel: 4}), 20, 270);
  }, 0.9);

  /* 纸杯外壳高亮遮罩（中间半透明以透出动态晃动的水面） */
  piece('initial-cup', 150, 210, g => {
    g.save();
    poly(g, [[20, 24], [130, 24], [114, 192], [36, 192]]);
    g.fillStyle = linear(g, 20, 0, 130, 0, [[0, 'rgba(255,255,255,0.42)'], [0.22, 'rgba(255,255,255,0.16)'], [0.72, 'rgba(220,232,244,0.08)'], [1, 'rgba(255,255,255,0.34)']]);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.78)'; g.lineWidth = 3.5; g.stroke();
    /* 卷边杯口 */
    g.beginPath(); g.ellipse(75, 24, 57, 11, 0, 0, TAU);
    g.fillStyle = 'rgba(248,246,238,0.88)'; g.fill();
    g.strokeStyle = 'rgba(180,175,160,0.9)'; g.lineWidth = 2.5; g.stroke();
    g.restore();
  }, 0.88);
})();
