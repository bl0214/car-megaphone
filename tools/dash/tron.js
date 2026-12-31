/* 光轮赛道：电子世界争霸战黑曜石镜面 + 青橙光轮建筑框架 + 旋转身份光盘 */
(() => {
  const X = 1400, W = 2800, H = 1000, HY = 460;
  const CYAN = '#00eaff', ORG = '#ff7a14';
  const P = (g, pts) => poly(g, pts.map(([x, y]) => [X + x, y]));

  piece('tron-bg', W, H, g => {
    /* 极暗黑曜石数字世界底 */
    g.fillStyle = linear(g, 0, 0, 0, H, [[0, '#010308'], [0.44, '#030d18'], [0.46, '#051a2a'], [0.6, '#020710'], [1, '#010306']]);
    g.fillRect(0, 0, W, H);

    /* 远处数字建筑群极简发光剪影 */
    const bld = [[-1360, 140], [-1180, 220], [-980, 160], [-820, 280], [-610, 120], [-420, 190], [-210, 110], [160, 130], [380, 210], [580, 140], [790, 260], [1010, 175], [1220, 230]];
    bld.forEach(([bx, bh], i) => {
      g.fillStyle = '#030912';
      g.fillRect(X + bx, HY - bh, 150, bh);
      g.strokeStyle = i % 3 === 0 ? rgba(ORG, 0.35) : rgba(CYAN, 0.35);
      g.lineWidth = 2;
      g.strokeRect(X + bx, HY - bh, 150, bh);
    });

    /* 地平线锐利光轮霓虹割线 */
    neon(g, G => { G.beginPath(); G.moveTo(0, HY); G.lineTo(W, HY); }, CYAN, 3, {a: 0.9});

    /* 底部静态黑曜石反射网格基础斜线（宽屏两翼无限延展） */
    g.strokeStyle = rgba(CYAN, 0.14); g.lineWidth = 1.6;
    for (let i = -14; i <= 14; i++) {
      g.beginPath(); g.moveTo(X + i * 90, HY); g.lineTo(X + i * 420, H); g.stroke();
    }

    /* 左侧光盘悬浮底座晕光 */
    g.fillStyle = radial(g, X - 340, 495, 60, 380, [[0, 'rgba(0,234,255,0.16)'], [0.65, 'rgba(0,110,160,0.06)'], [1, 'rgba(0,0,0,0)']]);
    disc(g, X - 340, 495, 380);

    /* 右侧玻璃全息棱镜面板 */
    const prism = [[66, 128], [680, 128], [734, 182], [734, 874], [120, 874], [66, 820]];
    P(g, prism);
    g.fillStyle = 'rgba(2,12,22,0.82)'; g.fill();
    g.strokeStyle = rgba(CYAN, 0.72); g.lineWidth = 3; g.stroke();
    /* 右下橙色敌方光轮点缀细刃 */
    neon(g, G => { G.beginPath(); G.moveTo(X + 128, 874); G.lineTo(X + 734, 874); G.lineTo(X + 734, 640); }, ORG, 3.5, {a: 0.85});

    /* 顶部极简玻璃栏 */
    g.fillStyle = 'rgba(2,10,18,0.75)';
    g.fillRect(X - 740, 26, 1480, 68);
    g.strokeStyle = rgba(CYAN, 0.45); g.lineWidth = 2;
    g.strokeRect(X - 740, 26, 1480, 68);

    vignette(g, W, H, 0.42, 0.56);
    grain(g, W, H, 0.018, 1982);
  }, 0.85);

  /* 标志性 Tron 身份光盘双环（680x680，GPU 旋转） */
  piece('tron-disc', 680, 680, g => {
    const c = 340;
    neon(g, G => { G.beginPath(); G.arc(c, c, 316, 0, TAU); }, CYAN, 5, {a: 0.85});
    g.strokeStyle = 'rgba(255,255,255,0.72)'; g.lineWidth = 2;
    g.beginPath(); g.arc(c, c, 286, 0, TAU); g.stroke();
    /* 4 段光轮能量扇区切口 */
    for (let i = 0; i < 4; i++) {
      const a0 = (i * 90 + 12) * RAD, a1 = (i * 90 + 78) * RAD;
      g.strokeStyle = i === 1 ? rgba(ORG, 0.78) : rgba(CYAN, 0.6);
      g.lineWidth = 10;
      g.beginPath(); g.arc(c, c, 300, a0, a1); g.stroke();
    }
    g.strokeStyle = rgba(CYAN, 0.35); g.lineWidth = 2;
    g.beginPath(); g.arc(c, c, 214, 0, TAU); g.stroke();
  }, 0.88);
})();
