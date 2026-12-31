/* 初号机：紫橙六边形战术 HUD + 同步率能量塔 + MAGI 核心舱 */
LOOK.eva = {
  pics: ['eva-bg', 'eva-bar'], fonts: ['Chakra', 'Oxanium'], tone: '#07040e',
  make: function (D) {
    var E = D.E, R = D.rev, K = D.kmh, blow = E.turbo || E.blower, i;
    var ORG = '#ff8822', GRN = '#38f28a', RED = '#ff2a3c', PURP = '#a774ff', DIM = '#8e7ba8', WHT = '#f6f2ff';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 24) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function mono(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="Oxanium" font-size="' + (z || 26) + '" fill="' + (f || ORG) + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    D.pic('eva-bg', 0, 500);
    /* 窄屏上下补齐深紫底边 */
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#07040e'); });

    /* 静态标签与刻度 */
    var s = D.svg(-750, 0, 1500, 1000), h = '';
    h += word(-698, 134, '同步转速', 26, ORG) + mono(-382, 134, R.unit, 24, DIM, 'end');
    /* 左侧垂直能量塔刻度与背景槽 */
    for (i = 0; i < 40; i++) h += '<rect x="-672" y="' + (852 - i * 17.5) + '" width="128" height="12" rx="2" fill="#211234"/>';
    for (i = 0; i <= R.n; i++) {
      var yy = 862 - 696 * (i / R.n), hot = i * R.each >= R.red;
      h += '<path d="M-536 ' + dNum(yy) + 'h14" stroke="' + (hot ? RED : ORG) + '" stroke-width="2.5"/>'
        + mono(-512, dNum(yy + 8), R.say(i), 26, hot ? RED : '#d5c6ee', 'start');
    }
    /* 中央核心舱标签 */
    h += word(0, 146, E.name, 34, WHT, 'middle') + word(0, 180, E.brief, 24, PURP, 'middle');
    h += mono(0, 514, 'km/h', 30, GRN) + word(-204, 540, '挡位', 22, ORG, 'middle') + word(188, 578, '峰值转速', 24, ORG, 'middle');
    h += '<path d="M-282 544H282" stroke="' + ORG + '" stroke-opacity=".32" stroke-width="2"/>';
    /* 中下系统栏 */
    h += word(-296, 720, '零百加速', 24, DIM) + word(-96, 720, '极速', 24, DIM) + word(90, 720, '里程', 24, DIM);
    /* 右上三核负荷监视 */
    h += word(384, 136, '核心波形', 26, ORG) + mono(696, 136, 'SYNC', 24, GRN, 'end');
    h += '<path d="M380 264H700M380 318H700M380 372H700" stroke="#7838c8" stroke-opacity=".28" stroke-width="1.5"/>';
    /* 右下三栏条表 */
    var ROWS = [['油门', 606], ['刹车', 694], [blow ? (E.turbo ? '涡轮' : '增压') : '进气', 782]];
    ROWS.forEach(function (r) {
      h += word(384, r[1], r[0], 24, WHT) + '<rect x="384" y="' + (r[1] + 14) + '" width="314" height="22" rx="4" fill="#1d1130" stroke="#5e329c" stroke-width="1.5"/>';
    });
    h += word(384, 876, '横向载荷', 24, DIM);
    s.add(h);

    /* 左区：垂直裁剪窗口推进 eva-bar（纯 GPU transform，零闪烁！） */
    var barBox = D.div(-684, 160, 152, 706, 'overflow:hidden'), barWin = document.createElement('div'), barImg = D_IMG['eva-bar'].cloneNode();
    barWin.style.cssText = 'position:absolute;left:0;top:0;width:152px;height:706px;overflow:hidden;will-change:transform';
    barImg.style.cssText = 'position:absolute;left:0;top:0;width:152px;height:706px;max-width:none;will-change:transform';
    barWin.appendChild(barImg); barBox.el.appendChild(barWin);
    var bWin = new Node1(barWin), bPic = new Node1(barImg);
    var peakPin = D.div(-676, 862, 138, 4, 'background:#ffdf66;will-change:transform');

    /* 动态 SVG：拆成紧凑分区 */
    var mid = D.svg(-320, 190, 640, 460, 1);
    var spd = mid.el('text', {x: 0, y: 454, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 252, fill: WHT, style: 'font-feature-settings:"tnum"'});
    var rpmTxt = mid.el('text', {x: 0, y: 244, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 48, fill: ORG, style: 'font-feature-settings:"tnum"'});
    var gearBox = mid.el('rect', {x: -254, y: 554, width: 100, height: 84, rx: 10, fill: '#1a0c2e', stroke: GRN, 'stroke-width': 3});
    var gear = mid.el('text', {x: -204, y: 618, 'text-anchor': 'middle', 'font-family': 'Chakra', 'font-size': 62, fill: GRN});
    var peakVal = mid.el('text', {x: 188, y: 632, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 44, fill: WHT});
    /* 精巧小型警戒徽章（面积 <1.2%，符合 calm） */
    var warnTag = mid.el('rect', {x: -66, y: 564, width: 132, height: 42, rx: 6, fill: '#2a0e18', stroke: RED, 'stroke-width': 2});
    var warnTxt = mid.el('text', {x: 0, y: 594, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: RED}).say('通常运转');

    /* 底部数据与指示灯 */
    var bot = D.svg(-320, 700, 640, 200, 1);
    var best = bot.el('text', {x: -296, y: 780, 'font-family': 'Oxanium', 'font-size': 48, fill: GRN});
    var topS = bot.el('text', {x: -96, y: 780, 'font-family': 'Oxanium', 'font-size': 48, fill: WHT});
    var dist = bot.el('text', {x: 90, y: 780, 'font-family': 'Oxanium', 'font-size': 48, fill: ORG});
    var lamps = [['弹射', -210, GRN], ['换挡', -70, ORG], ['回火', 70, '#ffd43b'], ['断油', 210, RED]].map(function (w) {
      var bg = bot.el('rect', {x: w[1] - 58, y: 822, width: 116, height: 48, rx: 6, fill: '#170d26', stroke: '#3c255e', 'stroke-width': 2});
      var tx = bot.el('text', {x: w[1], y: 856, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 24, fill: '#5d4a7a'}).say(w[0]);
      return [bg, tx, w[2]];
    });

    /* 右上：实时三核同步曲线 + 百分比 */
    var waveBox = D.svg(370, 150, 344, 360, 1);
    var syncNum = waveBox.el('text', {x: 696, y: 204, 'text-anchor': 'end', 'font-family': 'Chakra', 'font-size': 54, fill: GRN});
    var wave1 = waveBox.el('path', {fill: 'none', stroke: ORG, 'stroke-width': 3.5, 'stroke-linejoin': 'round'});
    var wave2 = waveBox.el('path', {fill: 'none', stroke: GRN, 'stroke-width': 2.5, 'stroke-opacity': 0.85, 'stroke-linejoin': 'round'});
    var magi = [[398, 434, 'M-1'], [504, 434, 'M-2'], [610, 434, 'M-3']].map(function (m) {
      var r = waveBox.el('rect', {x: m[0], y: m[1], width: 88, height: 56, rx: 6, fill: '#1d1030', stroke: ORG, 'stroke-width': 2});
      waveBox.el('text', {x: m[0] + 44, y: m[1] + 37, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 24, fill: WHT}).say(m[2]);
      return r;
    });

    /* 右下：三条油门/刹车/增压条（纯 transform scaleX） + G 值文字 */
    var bars = [
      D.div(386, 622, 310, 18, 'background:linear-gradient(90deg,#1eb864,#38f28a);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(386, 710, 310, 18, 'background:linear-gradient(90deg,#b81c2c,#ff3848);border-radius:3px;transform-origin:0 50%;will-change:transform'),
      D.div(386, 798, 310, 18, 'background:linear-gradient(90deg,#cc5800,#ff9a2e);border-radius:3px;transform-origin:0 50%;will-change:transform')
    ];
    var rVal = D.svg(370, 560, 344, 340, 1);
    var pTxts = [606, 694, 782].map(function (y) { return rVal.el('text', {x: 696, y: y, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 28, fill: ORG}); });
    var gTxt = rVal.el('text', {x: 696, y: 878, 'text-anchor': 'end', 'font-family': 'Oxanium', 'font-size': 34, fill: GRN});

    /* 宽屏两翼细微同步条 */
    var sideGlow = D.wide && [-1, 1].map(function (k) {
      return D.div(k < 0 ? -1120 : 880, 220, 240, 560, 'background:radial-gradient(closest-side,rgba(56,242,138,.25),rgba(56,242,138,0));will-change:opacity').fade(0);
    });

    var setSpd = memo(function (n) { spd.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gear.say(g); });
    var hold = [0, 0, 0, 0], wTick = 0;

    return function (v) {
      var k = dLim(v.rpm / R.most, 0, 1), u = v.rpm / R.red, j;
      var px = Math.round(k * 706);
      bWin.go(0, 0, 706 - px);
      bPic.go(0, 0, px - 706);
      peakPin.go(0, 0, -Math.round(dLim(v.peak / R.most, 0, 1) * 702)).fade(v.peak > 0 ? 1 : 0);

      setSpd(v.spd);
      setRpm(v.num);
      setGear(dGear(v));
      var hot = u > 0.92 || v.lim > 0.2;
      gearBox.a('stroke', hot ? RED : GRN);
      gear.a('fill', hot ? RED : GRN);
      warnTag.a('fill', v.lim > 0.2 ? '#4d0e1a' : hot ? '#3d1c0c' : '#170e26');
      warnTag.a('stroke', v.lim > 0.2 ? RED : hot ? ORG : '#4f357a');
      warnTxt.say(v.lim > 0.2 ? '限界突破' : hot ? '高转警戒' : v.on ? '同步运转' : '待机中').a('fill', v.lim > 0.2 ? '#ff6470' : hot ? ORG : GRN);

      peakVal.say(Math.round(v.peak));
      best.say(v.best ? v.best.toFixed(1) + 's' : '--');
      topS.say(Math.round(v.top));
      dist.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1));

      var sync = v.on ? Math.min(400, Math.round(42 + k * 58 + v.load * 0.45 + (v.lim > 0.2 ? 180 : 0))) : 0;
      syncNum.say(sync + '%').a('fill', sync > 100 ? RED : GRN);

      /* 柔和双正弦同步波（每秒约 20 帧更新，低消耗零闪烁） */
      wTick += v.dt;
      if (wTick > 0.048 || !wave1.was.d) {
        wTick = 0;
        var p1 = '', p2 = '', amp = 14 + 54 * dLim(k * 0.7 + v.load / 260, 0, 1), ph = v.t * (3.5 + 8 * k);
        for (j = 0; j <= 32; j++) {
          var xx = 382 + j * 9.8, t = j / 32 * Math.PI * 3.6;
          var y1 = 318 - Math.sin(t + ph) * amp * Math.sin(j / 32 * Math.PI);
          var y2 = 318 - Math.sin(t * 1.15 - ph * 0.8 + 0.6) * amp * 0.68 * Math.sin(j / 32 * Math.PI);
          p1 += (j ? 'L' : 'M') + dNum(xx) + ' ' + dNum(y1);
          p2 += (j ? 'L' : 'M') + dNum(xx) + ' ' + dNum(y2);
        }
        wave1.a('d', p1); wave2.a('d', p2);
      }

      var bVal = blow ? v.boost : v.load;
      bars[0].go(0, 0, 0, Math.max(0.005, dLim(v.gas, 0, 1)), 1);
      bars[1].go(0, 0, 0, Math.max(0.005, dLim(v.brake, 0, 1)), 1);
      bars[2].go(0, 0, 0, Math.max(0.005, dLim(bVal / 100, 0, 1)), 1);
      pTxts[0].say(Math.round(v.gas * 100) + '%');
      pTxts[1].say(Math.round(v.brake * 100) + '%');
      pTxts[2].say(Math.round(bVal) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + ' G');

      magi[0].a('fill', v.on ? '#253c2e' : '#181024');
      magi[1].a('fill', v.load > 45 ? '#422512' : '#181024');
      magi[2].a('fill', hot ? '#4d141c' : '#181024');

      [v.launch, v.shift, v.flash > 0.08, v.lim > 0.25].forEach(function (on, q) {
        hold[q] = on ? 0.35 : Math.max(0, hold[q] - v.dt);
        var lit = hold[q] > 0;
        lamps[q][0].a('fill', lit ? lamps[q][2] : '#170d26').a('stroke', lit ? '#fff' : '#3c255e');
        lamps[q][1].a('fill', lit ? '#0c0614' : '#5d4a7a');
      });
      if (sideGlow) {
        var ga = dLim(k * 0.75, 0, 0.85);
        sideGlow[0].fade(ga); sideGlow[1].fade(ga);
      }
    };
  }
};
