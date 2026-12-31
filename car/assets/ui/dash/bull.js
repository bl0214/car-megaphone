/* 烈焰超跑：右侧雨夜隧道低趴碳纤橙黑超跑主视觉 + 左侧兰博刀锋斜切 HUD */
LOOK.bull = {
  pics: ['bull-bg'], fonts: ['Saira', 'Oxanium'], tone: '#060506',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 32;
    var ORG = '#ff6a00', LIME = '#d6ff1e', RED = '#ff1c34', WHT = '#f7f9fc', DIM = '#b2bac8';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽雨夜隧道碳纤橙黑 V12 超跑原画（超跑完整驰骋于右中，左侧暗墙与金流光留作 HUD 区） */
    D.pic('bull-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#060506'); });

    /* 顶部横向刀锋转速条（左上斜切横贯）+ 左侧半透碳纤超跑主卡 */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];
    h += '<path d="M-722 60H110L74 214H-722z" fill="rgba(10,10,12,0.72)" stroke="' + ORG + '" stroke-opacity=".68" stroke-width="2.5"/>';
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), bx = -696 + i * 24.4, bh = 38 + 46 * t;
      cells.push('M' + dNum(bx + 8) + ' ' + dNum(176 - bh) + 'h17l-9 ' + dNum(bh) + 'h-17z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="rgba(255,255,255,0.12)"/><path d="' + cells.slice(cr).join('') + '" fill="rgba(255,28,52,0.3)"/>';
    for (i = 0; i <= R.n; i++) {
      var tx = -690 + 766 * i / R.n;
      h += txt(tx, 202, R.say(i), 22, i * R.each >= R.red ? RED : '#dce2ec', 'middle', 'Oxanium');
    }
    h += word(-696, 102, E.name, 28, WHT) + word(76, 102, E.brief, 20, ORG, 'end');

    /* 左侧悬浮超跑数据主卡（右边 -80..+750 完全留给驰骋的橙黑超跑！） */
    h += '<path d="M-722 246H-122L-166 936H-722z" fill="rgba(10,10,13,0.76)" stroke="' + ORG + '" stroke-opacity=".62" stroke-width="2.5"/>';
    h += txt(-494, 536, 'KM/H', 28, ORG, 'middle', 'Oxanium');
    h += word(-692, 610, '油门', 22, LIME) + word(-692, 684, '制动', 22, RED) + word(-692, 758, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 22, ORG);
    [624, 698, 772].forEach(function (yy) { h += '<path d="M-692 ' + yy + 'h476l-10 20h-476z" fill="rgba(255,255,255,0.10)"/>'; });
    h += word(-692, 844, '峰值', 20, DIM) + word(-528, 844, '零百', 20, DIM) + word(-370, 844, '过载', 20, DIM);
    s.add(h);

    /* 动态图层 */
    var dyn = D.svg(-740, 70, 880, 880, 1);
    var pLime = dyn.el('path', {fill: LIME});
    var pOrg = dyn.el('path', {fill: ORG});
    var pRed = dyn.el('path', {fill: RED});
    var setRev = memo(function (n) {
      var m = Math.round(cr * 0.62);
      pLime.a('d', cells.slice(0, Math.min(n, m)).join(''));
      pOrg.a('d', n > m ? cells.slice(m, Math.min(n, cr)).join('') : '');
      pRed.a('d', n > cr ? cells.slice(cr, n).join('') : '');
    });

    var modeBg = dyn.el('path', {d: 'M-692 272h226l-14 54h-226z', fill: '#1b2610', stroke: LIME, 'stroke-width': 2.5});
    var modeTxt = dyn.el('text', {x: -586, y: 310, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 28, fill: LIME}).say('街道模式');
    var rpmTxt = dyn.el('text', {x: -186, y: 312, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 36, fill: LIME});
    var spdTxt = dyn.el('text', {x: -494, y: 492, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 196, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var gearHex = dyn.el('path', {d: 'M-278 440L-252 396H-200L-174 440L-200 484H-252z', fill: 'rgba(30,14,6,0.9)', stroke: ORG, 'stroke-width': 4});
    var gearTxt = dyn.el('text', {x: -226, y: 468, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 74, fill: ORG});

    var barPaths = [LIME, RED, ORG].map(function (c) { return dyn.el('path', {fill: c}); });
    var pcts = [610, 684, 758].map(function (y) { return dyn.el('text', {x: -214, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 26, fill: WHT}); });
    var peakVal = dyn.el('text', {x: -692, y: 898, 'font-family': 'Oxanium', 'font-size': 38, fill: WHT});
    var bestVal = dyn.el('text', {x: -528, y: 898, 'font-family': 'Oxanium', 'font-size': 38, fill: LIME});
    var gVal = dyn.el('text', {x: -370, y: 898, 'font-family': 'Oxanium', 'font-size': 38, fill: ORG});

    function slant(yy, k) {
      var w = Math.max(4, 476 * dLim(k, 0, 1));
      return 'M-692 ' + yy + 'h' + dNum(w) + 'l-10 20h' + dNum(-w) + 'z';
    }
    var setSpd = memo(function (n) { spdTxt.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, hot = u > 0.92 || v.lim > 0.2;
      setRev(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));
      gearHex.a('stroke', hot ? RED : ORG);
      gearTxt.a('fill', hot ? RED : ORG);

      var corsa = u > 0.72 || v.launch || v.lim > 0.2, sport = !corsa && (u > 0.42 || v.gas > 0.5);
      modeBg.a('fill', corsa ? '#3d0e14' : sport ? '#381e0a' : '#1b2610').a('stroke', corsa ? RED : sport ? ORG : LIME);
      modeTxt.say(corsa ? '赛道模式' : sport ? '运动模式' : '街道模式').a('fill', corsa ? '#ff5868' : sport ? ORG : LIME);

      var air = dLim((blow ? v.boost : v.load) / 100, 0, 1);
      barPaths[0].a('d', slant(624, v.gas));
      barPaths[1].a('d', slant(698, v.brake));
      barPaths[2].a('d', slant(772, air));
      pcts[0].say(Math.round(v.gas * 100) + '%');
      pcts[1].say(Math.round(v.brake * 100) + '%');
      pcts[2].say(Math.round(air * 100) + '%');

      peakVal.say(Math.round(v.peak));
      bestVal.say(v.best ? v.best.toFixed(1) + 's' : '--');
      gVal.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
    };
  }
};
