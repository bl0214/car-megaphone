/* 热血漫画：右侧红黑白波普风街头漫画车手与宽体跑车原画 + 左侧斜切漫画分镜与红黑动作印章 HUD */
LOOK.manga = {
  pics: ['manga-bg'], fonts: ['Saira', 'Oxanium'], tone: '#0d0406',
  make: function (D) {
    var E = D.E, R = D.rev, blow = E.turbo || E.blower, i, N = 26;
    var INK = '#110d10', RED = '#ea1f24', PAPER = '#f8f4ea', YEL = '#ffdc42', DIM = '#c8c0b8';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 22) + '" fill="' + (f || PAPER) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    function txt(x, y, t, z, f, a, fm) { return '<text x="' + dNum(x) + '" y="' + dNum(y) + '" font-family="' + (fm || 'Saira') + '" font-size="' + z + '" fill="' + f + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>'; }
    function memo(fn) { var was; return function (x) { if (x !== was) { was = x; fn(x); } }; }

    /* 全幅超宽红黑白漫画风车手原画（右侧完整露出酷炫头盔车手与宽体跑车，左侧为深红黑网点分镜底） */
    D.pic('manga-bg', 0, 500, {s: 1.25});
    [-190, 1000].forEach(function (y) { D.div(-1400, y, 2800, 190, 'background:#0d0406'); });

    /* 左侧三层斜切波普漫画分镜框（右侧 +14..+750 100% 留给漫画角色与跑车！） */
    var s = D.svg(-750, 0, 1500, 1000), h = '', cells = [];

    /* 顶格：斜切白边黑底转速分镜 */
    h += '<path d="M-718 58H64L38 242H-718z" fill="rgba(16,12,15,0.86)" stroke="' + PAPER + '" stroke-width="5"/>';
    h += '<path d="M-718 58H-374L-388 112H-718z" fill="' + RED + '"/>';
    h += word(-702, 96, E.name, 26, PAPER) + word(38, 96, E.brief, 20, PAPER, 'end');
    for (i = 0; i < N; i++) {
      var t = i / (N - 1), bx = -696 + i * 27.6, bh = 36 + 52 * t;
      cells.push('M' + dNum(bx + 9) + ' ' + dNum(202 - bh) + 'h19l-9 ' + dNum(bh) + 'h-19z');
    }
    var cr = Math.round(R.red / R.most * N);
    h += '<path d="' + cells.slice(0, cr).join('') + '" fill="rgba(248,244,234,0.16)" stroke="' + INK + '" stroke-width="1.5"/>';
    h += '<path d="' + cells.slice(cr).join('') + '" fill="rgba(234,31,36,0.34)" stroke="' + RED + '" stroke-width="1.5"/>';
    for (i = 0; i <= R.n; i++) {
      var tx = -688 + 706 * i / R.n;
      h += txt(tx, 230, R.say(i), 22, i * R.each >= R.red ? RED : PAPER, 'middle', 'Oxanium');
    }

    /* 中格：红边粗墨主分镜（巨型波普速度 + 菱形斜切红底挡位章） */
    h += '<path d="M-718 268H26L-18 688H-718z" fill="rgba(14,10,13,0.82)" stroke="' + RED + '" stroke-width="5"/>';
    h += '<path d="M-546 574H-356L-368 622H-558z" fill="' + PAPER + '"/>' + txt(-460, 608, 'KM/H', 28, INK, 'middle', 'Oxanium');
    /* 右内小格：红白漫画挡位印章 */
    h += '<path d="M-212 316H-16L-44 558H-240z" fill="' + RED + '" stroke="' + PAPER + '" stroke-width="5"/>';
    h += word(-120, 356, '挡位', 22, PAPER, 'middle');

    /* 底格：黑白漫画斜切遥测分镜 */
    h += '<path d="M-718 714H-22L-48 944H-718z" fill="rgba(16,12,15,0.86)" stroke="' + PAPER + '" stroke-width="4.5"/>';
    h += word(-694, 764, '油门', 22, PAPER) + word(-694, 822, '刹车', 22, RED);
    h += '<rect x="-636" y="744" width="236" height="22" fill="rgba(255,255,255,0.12)" stroke="' + PAPER + '" stroke-width="2"/>';
    h += '<rect x="-636" y="802" width="236" height="22" fill="rgba(255,255,255,0.12)" stroke="' + PAPER + '" stroke-width="2"/>';
    h += word(-366, 764, '峰值转速', 20, DIM) + word(-182, 764, '零百加速', 20, DIM);
    h += word(-366, 868, blow ? (E.turbo ? '涡轮增压' : '机械增压') : '进气负荷', 20, DIM) + word(-182, 868, '离心载荷', 20, DIM);
    h += word(-694, 898, '累计里程', 20, DIM);
    s.add(h);

    /* 动态漫画层 */
    var dyn = D.svg(-740, 80, 820, 880, 1);
    var rWht = dyn.el('path', {fill: PAPER});
    var rRed = dyn.el('path', {fill: RED});
    var setRev = memo(function (n) {
      rWht.a('d', cells.slice(0, Math.min(n, cr)).join(''));
      rRed.a('d', n > cr ? cells.slice(cr, n).join('') : '');
    });

    var rpmTxt = dyn.el('text', {x: -692, y: 332, 'font-family': 'Oxanium', 'font-size': 34, fill: YEL});
    var spdBack = dyn.el('text', {x: -446, y: 544, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 218, fill: RED, style: 'font-feature-settings:"tnum"'});
    var spdTxt = dyn.el('text', {x: -458, y: 532, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 218, fill: PAPER, stroke: INK, 'stroke-width': 10, 'paint-order': 'stroke', style: 'font-feature-settings:"tnum"'});
    var gearTxt = dyn.el('text', {x: -130, y: 510, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 142, fill: PAPER, stroke: INK, 'stroke-width': 8, 'paint-order': 'stroke'});

    /* 热血动作感叹贴纸 */
    var actBg = dyn.el('path', {d: 'M-254 584H-40L-54 646H-268z', fill: YEL, stroke: INK, 'stroke-width': 4});
    var actTxt = dyn.el('text', {x: -154, y: 626, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 26, fill: INK}).say('全速疾驰');

    var peakTxt = dyn.el('text', {x: -366, y: 814, 'font-family': 'Saira', 'font-size': 42, fill: PAPER});
    var bestTxt = dyn.el('text', {x: -182, y: 814, 'font-family': 'Saira', 'font-size': 42, fill: YEL});
    var airTxt = dyn.el('text', {x: -366, y: 918, 'font-family': 'Saira', 'font-size': 40, fill: PAPER});
    var gTxt = dyn.el('text', {x: -182, y: 918, 'font-family': 'Saira', 'font-size': 40, fill: RED});
    var distTxt = dyn.el('text', {x: -578, y: 902, 'font-family': 'Saira', 'font-size': 36, fill: YEL});

    var gasBar = D.div(-634, 746, 232, 18, 'background:#f8f4ea;transform-origin:0 50%;will-change:transform');
    var brkBar = D.div(-634, 804, 232, 18, 'background:#ea1f24;transform-origin:0 50%;will-change:transform');

    var setSpd = memo(function (n) { spdTxt.say(n); spdBack.say(n); });
    var setRpm = memo(function (n) { rpmTxt.say(n + ' RPM'); });
    var setGear = memo(function (g) { gearTxt.say(g); });

    return function (v) {
      var rk = dLim(v.rpm / R.most, 0, 1), hot = v.rpm >= R.red * 0.93 || v.lim > 0.2;
      setRev(Math.round(rk * N));
      setSpd(v.spd); setRpm(v.num); setGear(dGear(v));

      actBg.a('fill', hot ? RED : v.launch ? YEL : PAPER);
      actTxt.a('fill', hot ? PAPER : INK)
        .say(v.lim > 0.2 ? '红线爆鸣!' : v.launch ? '极限弹射!' : v.flash > 0.08 ? '排气回火!' : hot ? '全力升挡!' : v.on ? '弯道疾驰' : '引擎休止');

      gasBar.go(0, 0, 0, Math.max(0.01, dLim(v.gas, 0, 1)), 1);
      brkBar.go(0, 0, 0, Math.max(0.01, dLim(v.brake, 0, 1)), 1);

      peakTxt.say(Math.round(v.peak));
      bestTxt.say(v.best ? v.best.toFixed(1) + 's' : '--');
      airTxt.say(Math.round(blow ? v.boost : v.load) + '%');
      gTxt.say(Math.hypot(v.g, v.lat).toFixed(2) + 'G');
      distTxt.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1) + 'km');
    };
  }
};
