/* 赛道 */
LOOK.track = {
  pics: ['track-bg', 'track-rev', 'track-rer', 'track-head', 'track-l0', 'track-l1', 'track-l2', 'track-l3', 'track-dot'], fonts: ['Saira', 'Oxanium'], tone: '#050607',
  make: function (D) {
    var E = D.E, R = D.rev, i, X0 = -700, LEN = 1400, N = 70, blow = E.turbo || E.blower;
    var GREEN = '#25e070', AMBER = '#ffb21c', RED = '#ff3a2c', BLUE = '#3a92ff', DIM = '#8f9aa5', WHITE = '#f3f7fa';
    var TN = 'style="font-feature-settings:\'tnum\'"';
    D.pic('track-bg', 0, 500);
    /* 窄屏上下会露出来：两条开了斜槽的碳纤维板 */
    [[-188, '180deg'], [1010, '0deg']].forEach(function (b) { D.div(-1400, b[0], 2800, 178, 'background:linear-gradient(' + b[1] + ',rgba(4,5,6,.85),rgba(4,5,6,.1) 55%,rgba(4,5,6,.5)),repeating-linear-gradient(45deg,#1d2125 0px,#0c0e10 5px,#1d2125 10px);border-radius:14px;box-shadow:inset 0 3px 1px #56616b,inset 0 -3px 1px #2a3138'); });
    D.svg(-750, -190, 1500, 1380).add([0, 1].map(function (k) { return '<path d="' + dRun(14, function (i) { return [-144, 1054].map(function (y) { return 'M' + (-700 + i * 104 + (k ? 0 : 1.5)) + ' ' + (y + (k ? 0 : 3)) + 'h52l-26 90h-52z'; }).join(''); }) + '" fill="' + (k ? '#020303' : '#66727d') + '"/>'; }).join(''));
    /* 光：红线时两边的地面泛红，回火时底下闪一下黄 */
    function glow(x, y, w, h, c) { return D.div(x - w / 2, y - h / 2, w, h, 'background:radial-gradient(closest-side,rgba(' + c + ',.5),rgba(' + c + ',.17) 45%,rgba(' + c + ',0));will-change:opacity').fade(0); }
    var side = [-1, 1].map(function (k) { return glow(k * 960, 330, 620, 760, '255,48,30'); }), fire = [glow(0, 930, 520, 150, '255,150,30'), glow(-930, 760, 460, 420, '255,150,30'), glow(930, 760, 460, 420, '255,150,30')];

    /* 顶上 17 颗灯：5 绿 5 黄 4 红 3 蓝，从左往右亮 */
    var lamps = [];
    for (i = 0; i < 17; i++) lamps.push(D.part('track-l' + (i < 5 ? 0 : i < 10 ? 1 : i < 14 ? 2 : 3), (i - 8) * 82, 75, 100, 100).fade(0));

    /* 转速条：画好的整条放在小窗里，窗往右挪、图往回挪，走到哪露到哪。at 图的左边，x~x+w 只准在这一段里露 */
    var cut = Math.round(R.red / R.most * N), xr = X0 + cut * LEN / N;
    function strip(name, at, x, w, a) {
      var out = D.div(x, 140, w, 150, 'overflow:hidden'), box = document.createElement('div'), img = D_IMG[name].cloneNode();
      box.style.cssText = 'position:absolute;left:0;top:0;width:' + w + 'px;height:150px;overflow:hidden;will-change:transform';
      img.style.cssText = 'position:absolute;top:0;left:' + (at - x) + 'px;width:' + D_IMG[name].naturalWidth + 'px;height:150px;max-width:none;will-change:transform;opacity:' + (a || 1);
      out.el.appendChild(box); box.appendChild(img);
      var win = new Node1(box), pic = new Node1(img);
      return function (k) { win.go(0, k - w, 0); pic.go(0, w - k, 0); };
    }
    strip('track-rer', 300, xr, 740 - xr, 0.26)(740 - xr);
    var white = strip('track-rev', -740, -740, xr + 740), red = strip('track-rer', 300, xr, 740 - xr), head = D.part('track-head', 0, 0, 40, 50), top = D.div(-1.5, 146, 3, 98, 'background:' + AMBER + ';will-change:transform');
    function tall(t) { t = dLim((t - 0.2) / 0.54, 0, 1); return 24 + 66 * t * t * (3 - 2 * t); }

    /* 不动的字和线 */
    var s = D.svg(-750, 130, 1500, 840), sub = R.n * (R.n > 11 ? 2 : R.each === 500 ? 5 : 10), px = function (r) { return X0 + LEN * dLim(r / R.most, 0, 1); }, d = '', big = '';
    for (i = 0; i <= sub; i++) d += 'M' + dNum(X0 + LEN * i / sub) + ' 252v8';
    for (i = 0; i <= R.n; i++) big += 'M' + dNum(X0 + LEN * i / R.n) + ' 250v14';
    function word(x, y, t, z, f, a) { return '<text x="' + x + '" y="' + y + '" font-family="H" font-weight="700" font-size="' + (z || 26) + '" fill="' + (f || DIM) + '"' + (a ? ' text-anchor="' + a + '"' : '') + '>' + t + '</text>'; }
    s.add('<path d="' + d + '" stroke="#66717c" stroke-width="2"/><path d="' + big + '" stroke="#dfe6ec" stroke-width="3.5"/><path d="M' + dNum(px(R.red)) + ' 250H700" stroke="' + RED + '" stroke-width="4"/>'
      + dRun(R.n + 1, function (k) { return '<text x="' + dNum(dLim(X0 + LEN * k / R.n, -690, 684)) + '" y="291" text-anchor="middle" font-family="Oxanium" font-size="30" fill="' + (k * R.each >= R.red ? '#ff6a5c' : '#c3ccd4') + '">' + R.say(k) + '</text>'; }));
    /* 左上：数据 */
    s.add(word(-714, 376, E.name, 36, WHITE) + word(-714, 412, E.brief, 26) + '<path d="M-714 432H-308M-714 528H-308M-520 446v68" stroke="#fff" stroke-opacity=".13" stroke-width="2"/>'
      + word(-714, 464, '零百加速') + word(-500, 464, '峰值转速') + word(-714, 558, '极速') + word(-564, 558, '里程') + word(-420, 558, '用时'));
    /* 左下：曲线 */
    s.add('<path d="M-714 734h406M-714 784h406M-714 834h406M-714 884h406M-714 934h406" stroke="#fff" stroke-opacity=".08" stroke-width="2"/><path d="M-712 690h22" stroke="' + GREEN + '" stroke-width="6"/><path d="M-580 690h22" stroke="' + RED + '" stroke-width="6"/><path d="M-448 690h22" stroke="' + WHITE + '" stroke-width="6"/>'
      + word(-682, 700, '油门') + word(-550, 700, '刹车') + word(-418, 700, '转速'));
    /* 中间 */
    s.add('<text x="0" y="856" text-anchor="middle" font-family="Oxanium" font-size="32" fill="' + DIM + '">km/h</text>' + word(-208, 640, '刹车', 26, DIM, 'middle') + word(208, 640, '油门', 26, DIM, 'middle'));
    /* 右上：圆表的格子、增压 */
    s.add([128, 85, 43].map(function (r) { return '<circle cx="450" cy="482" r="' + r + '" fill="none" stroke="#cfe6f5" stroke-opacity=".22" stroke-width="2"/>'; }).join('') + '<path d="M322 482h256M450 354v256" stroke="#cfe6f5" stroke-opacity=".22" stroke-width="2"/><path d="' + dTicks(450, 482, 120, 132, 0, 360, 36) + '" stroke="#cfe6f5" stroke-opacity=".4" stroke-width="2"/>'
      + word(684, 617, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 26, DIM, 'middle'));

    /* 右下：一条假想的赛道 */
    var way = lap([[330, 916], [470, 922], [600, 918], [676, 896], [700, 850], [676, 806], [628, 800], [596, 828], [556, 846], [520, 820], [530, 776], [580, 750], [600, 716], [566, 694], [510, 706], [452, 722], [404, 706], [356, 712], [330, 748], [352, 786], [402, 800], [420, 832], [384, 860], [330, 868], [306, 890]]);
    s.add('<path d="' + way + '" fill="none" stroke="#0b0f13" stroke-width="22"/><path d="' + way + '" fill="none" stroke="#aab6c1" stroke-width="15"/><path d="' + way + '" fill="none" stroke="#20272e" stroke-width="10"/><path d="M452 911v21M458 911v21" stroke="#fff" stroke-width="3" stroke-dasharray="4 4"/>' + word(714, 706, '虚拟赛道', 26, DIM, 'end'));
    /** 一圈点连成光滑的闭合曲线 */
    function lap(p) {
      var n = p.length, o = 'M' + p[0][0] + ' ' + p[0][1];
      for (var j = 0; j < n; j++) { var a = p[(j + n - 1) % n], b = p[j], c = p[(j + 1) % n], e = p[(j + 2) % n]; o += 'C' + dPt([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6]) + ' ' + dPt([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6]) + ' ' + dPt(c); }
      return o + 'z';
    }

    /* 会动的 */
    var claw = 'M-146 456V418L-98 370H-44M146 456V418L98 370H44M-146 516V554L-98 602H-44M146 516V554L98 602H44';
    var c = D.svg(-240, 340, 480, 610, 1), halo = c.add('<defs><radialGradient id="trh"><stop offset="0" stop-opacity=".62"/><stop offset=".5" stop-opacity=".2"/><stop offset="1" stop-opacity="0"/></radialGradient></defs><circle cy="486" r="172" fill="url(#trh)"/>'), frame = c.add('<g fill="none"><path d="' + claw + '" stroke-width="44" stroke-opacity=".07"/><path d="' + claw + '" stroke-width="28" stroke-opacity=".12"/><path d="' + claw + '" stroke-width="16" stroke-opacity=".25"/><path d="' + claw + '" stroke-width="7"/><path d="' + claw + '" stroke="#fff" stroke-opacity=".5" stroke-width="2"/></g>');
    var stops = [].map.call(halo.el.querySelectorAll('stop'), function (e) { return new Node1(e); });
    var gear = c.el('text', {x: 0, y: 570, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 236, fill: WHITE});
    var kmh = c.el('text', {x: -4, y: 818, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 232, fill: '#fff', style: 'font-feature-settings:"tnum"'});
    var brake = c.el('path', {fill: RED, stroke: RED, 'stroke-width': 8, 'stroke-opacity': 0.22}), gas = c.el('path', {fill: GREEN, stroke: GREEN, 'stroke-width': 8, 'stroke-opacity': 0.22});
    var words = [['弹射', GREEN], ['断油', RED], ['回火', AMBER]].map(function (w, k) { return c.el('text', {x: (k - 1) * 122, y: 933, 'text-anchor': 'middle', 'font-family': 'H', 'font-weight': 700, 'font-size': 26, fill: '#39424b'}); });
    ['弹射', '断油', '回火'].forEach(function (w, k) { words[k].say(w); });
    var t = D.svg(-730, 146, 440, 480, 1), rpm = t.add('<text x="-704" y="204" font-family="Saira" font-size="64" fill="#fff" ' + TN + '><tspan>0</tspan><tspan dx="10" font-family="Oxanium" font-size="28" fill="' + DIM + '">r/min</tspan></text>');
    rpm = new Node1(rpm.el.querySelector('tspan'));
    function val(x, y, z, f, u) { var e = t.add('<text x="' + x + '" y="' + y + '" font-family="Oxanium" font-size="' + z + '" fill="' + f + '" ' + TN + '><tspan></tspan>' + (u ? '<tspan dx="6" font-size="26" fill="' + DIM + '">' + u + '</tspan>' : '') + '</text>'); return new Node1(e.el.querySelector('tspan')); }
    var best = val(-714, 514, 50, '#d38bff', 's'), peak = val(-500, 514, 50, WHITE), fast = val(-714, 604, 40, WHITE), dist = val(-564, 604, 40, WHITE, 'km'), run = val(-420, 604, 40, WHITE);
    /* 曲线 */
    var g = D.svg(-714, 730, 406, 210, 1), T = [dTrace(120), dTrace(120), dTrace(120)], wait = 0;
    g.box.css('overflow', 'hidden');
    g.add('<defs><linearGradient id="trg" x1="0" y1="734" x2="0" y2="934" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#25e070" stop-opacity=".5"/><stop offset="1" stop-color="#25e070" stop-opacity=".04"/></linearGradient></defs>');
    var fill = g.el('path', {fill: 'url(#trg)'}), line = [GREEN, RED, WHITE].map(function (f, k) { return g.el('path', {fill: 'none', stroke: f, 'stroke-width': k === 2 ? 3 : 4, 'stroke-linejoin': 'round'}); });
    /* 圆表 */
    var m = D.svg(315, 345, 425, 290, 1), tail = [0.18, 0.4, 0.85].map(function (o, k) { return m.el('path', {fill: 'none', stroke: '#4fdcff', 'stroke-width': 2 + k * 1.6, 'stroke-opacity': o, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'}); });
    var pull = m.el('text', {x: 450, y: 592, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 32, fill: WHITE}), push = m.el('path', {fill: '#46c8ff', stroke: '#46c8ff', 'stroke-width': 8, 'stroke-opacity': 0.2}), num = m.el('text', {x: 684, y: 374, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 30, fill: WHITE});
    var dot = D.part('track-dot', 0, 0, 36, 36, 0.9), path = [];
    /* 地图 */
    var map = D.svg(290, 680, 440, 270, 1), trace = map.el('path', {d: way, fill: 'none', stroke: '#4fdcff', 'stroke-width': 6, 'stroke-linecap': 'round'}), long = trace.el.getTotalLength(), P = [], car = D.part('track-dot', 0, 0, 36, 36, 0.8);
    for (i = 0; i < 300; i++) { var q = trace.el.getPointAtLength(long * i / 300); P.push([q.x, q.y]); }
    /* 起点线在图上第几份 */
    var zero = P.reduce(function (b, p, k) { return Math.abs(p[0] - 455) + Math.abs(p[1] - 921) < Math.abs(P[b][0] - 455) + Math.abs(P[b][1] - 921) ? k : b; }, 0) / 300;
    trace.a('stroke-dasharray', dNum(long * 0.09) + ' ' + dNum(long * 0.91));

    /* 小格子上沿的一道反光，压在亮着的上面 */
    D.svg(-240, 380, 980, 230).add('<defs><linearGradient id="trt"><stop offset="0" stop-opacity=".5"/><stop offset=".3" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".26"/><stop offset=".6" stop-opacity="0"/><stop offset="1" stop-opacity=".5"/></linearGradient></defs><path d="M-223 392h30v207h-30z" fill="url(#trt)"/><path d="M193 392h30v207h-30z" fill="url(#trt)"/><path d="M656 392h56v193h-56z" fill="url(#trt)"/><path d="' + dRun(15, function (k) { var y = 392.5 + k * 14; return 'M-222 ' + y + 'h28M194 ' + y + 'h28' + (k < 14 ? 'M657 ' + y + 'h54' : ''); }) + '" stroke="#fff" stroke-opacity=".38" stroke-width="2"/>');
    /** 竖着的小格子：亮 n 格，从下往上 */
    function cells(x, w, y, n) { var o = ''; for (var k = 0; k < n; k++) o += 'M' + x + ' ' + (y - k * 14) + 'h' + w + 'v-10.5h-' + w + 'z'; return o; }

    return function (v) {
      var u = v.rpm / R.red, k = dLim(v.rpm / R.most, 0, 1), n = Math.round(k * N), beat = 0.62 + 0.38 * Math.sin(v.t * 38), j;
      for (j = 0; j < 17; j++) lamps[j].fade(v.cut ? beat : v.launch ? (j < 5 || j > 13 ? 0.9 : 0) : dLim((u - 0.42 - j * 0.0335) * 60, 0, 1));
      white(40 + Math.min(n, cut) * 20);
      red(Math.max(0, n - cut) * 20 + (n >= N ? 40 : 0));
      var h = tall(n / N);
      head.go(0, X0 + n * 20 - 4, 242 - h / 2, 1.5, h / 100 + 0.55).fade(n ? 0.45 + 0.55 * v.load / 100 : 0);
      top.go(0, X0 + LEN * dLim(v.peak / R.most, 0, 1), 0).fade(v.peak ? 1 : 0);
      rpm.say(Math.round(v.rpm / 10) * 10);
      var tone = !v.on ? '#39424b' : v.cut ? BLUE : u > 0.965 ? RED : u > 0.8 ? AMBER : GREEN;
      frame.a('stroke', tone).a('opacity', v.cut ? dNum(beat) : 1);
      for (j = 0; j < 3; j++) stops[j].a('stop-color', tone);
      halo.a('opacity', dNum(0.15 + 0.75 * v.load / 100 * dLim(u, 0.2, 1)));
      side[0].fade(v.cut ? beat : dLim((u - 0.78) * 3.4, 0, 0.75)); side[1].fade(v.cut ? beat : dLim((u - 0.78) * 3.4, 0, 0.75));
      for (j = 0; j < 3; j++) fire[j].fade(v.flash);
      gear.say(dGear(v)).a('fill-opacity', v.shift ? 0.35 : 1);
      kmh.say(Math.round(v.kmh));
      gas.a('d', cells(193, 30, 598.5, Math.round(v.gas * 15)));
      brake.a('d', cells(-223, 30, 598.5, Math.round(v.brake * 15)));
      words[0].a('fill', v.launch ? GREEN : '#39424b');
      words[1].a('fill', v.cut ? RED : '#39424b');
      words[2].a('fill', v.flash > 0.08 ? AMBER : '#39424b');
      best.say(v.best ? v.best.toFixed(1) : '-.-');
      peak.say(Math.round(v.peak));
      fast.say(Math.round(v.top));
      dist.say((v.dist / 1000).toFixed(v.dist < 1e4 ? 2 : 1));
      run.say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2));
      /* 曲线一秒记 25 次 */
      wait += v.dt;
      if (wait > 0.04) {
        wait = Math.min(wait - 0.04, 0.04);
        T[0].push(v.gas); T[1].push(v.brake); T[2].push(k);
        line.forEach(function (l, z) { l.a('d', T[z].path(-714, 736, 406, 196)); });
        var p = line[0].was.d;
        if (p) fill.a('d', p + 'L-308 932L' + p.slice(1, p.indexOf(' ')) + ' 932z');
      }
      /* 受力的点拖一条尾巴 */
      var x = 450 + dLim(v.lat, -1.5, 1.5) * 85, y = 482 + dLim(v.g, -1.5, 1.5) * 85;
      path.push(dNum(x) + ' ' + dNum(y));
      if (path.length > 42) path.shift();
      for (j = 0; j < 3; j++) { var z = path.slice(Math.floor(path.length * j / 3), Math.floor(path.length * (j + 1) / 3) + 1); tail[j].a('d', z.length > 1 ? 'M' + z.join('L') : ''); }
      dot.go(0, x, y);
      pull.say(Math.hypot(v.g, v.lat).toFixed(1) + ' G');
      var w = blow ? v.boost : v.load;
      push.a('d', cells(656, 56, 584.5, Math.round(dLim(w, 0, 100) / 100 * 14)));
      num.say(Math.round(w));
      var on = (v.dist / 3200 + zero) % 1, a = P[Math.floor(on * 300) % 300];
      trace.a('stroke-dashoffset', dNum(long * (0.09 - on)));
      car.go(0, a[0], a[1]);
    };
  }
};
