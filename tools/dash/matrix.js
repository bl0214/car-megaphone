/* 黑客矩阵：深绿 CRT 终端底板 + 可无缝纵向滚动的数字代码雨贴图 */
(() => {
  const X = 1400, W = 2800, H = 1000;
  const GRN = '#00ff66', DIM = '#0d5e2e';

  piece('matrix-bg', W, H, g => {
    /* 透明背景以透出底层无缝飘落的绿色数字代码雨，仅绘制终端半透黑窗口与 CRT 扫线 */
    g.fillStyle = 'rgba(0,255,102,0.035)';
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.2);

    /* 中央三大终端窗口边框（深黑半透玻璃压住代码雨，确保数据 100% 清晰，四周窗缝与两翼透出飘落代码雨！） */
    const wins = [
      [-732, 34, 1464, 246],
      [-732, 308, 860, 444],
      [156, 308, 576, 444],
      [-732, 780, 1464, 186]
    ];
    wins.forEach(([x, y, w, h]) => {
      g.fillStyle = 'rgba(2,12,6,0.92)';
      g.fillRect(X + x, y, w, h);
      g.strokeStyle = rgba(GRN, 0.68); g.lineWidth = 2.5;
      g.strokeRect(X + x, y, w, h);
      /* 顶部终端标题条 */
      g.fillStyle = 'rgba(0,255,102,0.14)';
      g.fillRect(X + x, y, w, 34);
      g.strokeStyle = rgba(GRN, 0.42); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X + x, y + 34); g.lineTo(X + x + w, y + 34); g.stroke();
    });
  }, 0.85);

  /* 可纵向无缝循环平铺的代码雨贴图（560x500，纯 GPU translateY 飘落，零闪烁低消耗） */
  piece('matrix-rain', 560, 500, g => {
    const r = rng(1999), chars = '0123456789ABCDEF><+-=:;*#';
    g.font = '700 22px Mono, monospace';
    g.textAlign = 'center';
    for (let col = 0; col < 20; col++) {
      const x = 14 + col * 28, head = r() * 500;
      for (let row = 0; row < 20; row++) {
        const y = row * 25 + 20;
        const d = ((head - y) % 500 + 500) % 500;
        const a = d < 320 ? (1 - d / 320) * 0.42 : 0.03;
        g.fillStyle = d < 28 ? `rgba(190,255,215,${(a * 1.4).toFixed(2)})` : `rgba(0,255,102,${a.toFixed(2)})`;
        g.fillText(chars[(r() * chars.length) | 0], x, y);
      }
    }
  }, 0.86);
})();
