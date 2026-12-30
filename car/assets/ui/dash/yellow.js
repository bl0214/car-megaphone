/* 黄盘跑车 */
LOOK.yellow = {
  pics: ['yellow-bg', 'yellow-dial', 'yellow-hub', 'yellow-small', 'yellow-needle', 'yellow-pin', 'yellow-gear'], fonts: ['Saira', 'Oxanium'], tone: '#08090a',
  make: function (D) {
    var E = D.E, R = D.rev, A = -150, B = 118, Y = 505, at = function (v) { return A + (B - A) * dLim(v / R.most, 0, 1.02); };
    D.pic('yellow-bg', 0, 500);
    D.pic('yellow-dial', 0, Y);
    /* 大表的刻度、数字、红区 */
    var s = D.svg(-450, 55, 900, 900), sub = R.n * (R.n > 12 ? 5 : 10);
    s.add('<path d="' + dRing(0, Y, 350, 384, at(R.red), B) + '" fill="#d3230f"/><path d="' + dRing(0, Y, 340, 346, at(R.red), B) + '" fill="#d3230f"/>'
      + '<path d="' + dTicks(0, Y, 352, 380, A, B, sub, sub / R.n) + '" stroke="#1a1206" stroke-width="3.4"/>'
      + '<path d="' + dTicks(0, Y, 336, 384, A, B, R.n) + '" stroke="#120c03" stroke-width="9"/>'
      + dRun(R.n + 1, function (i) { var p = dAt(0, Y, 288, at(i * R.each)); return '<text x="' + p[0] + '" y="' + (p[1] + 27) + '" font-size="' + (R.n > 10 ? 62 : 78) + '" text-anchor="middle" font-family="Saira" fill="' + (i * R.each >= R.red ? '#a81405' : '#140d02') + '">' + R.say(i) + '</text>'; })
      + '<g text-anchor="middle" font-family="Saira" font-size="30" fill="#4a3000"><text x="0" y="846">r/min</text><text x="150" y="812">' + R.unit + '</text></g>');
    var rpm = D.svg(-120, 745, 240, 72, 1).el('text', {x: -3, y: 808, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': R.most > 9999 ? 62 : 76, fill: '#140d02'});
    var pin = D.part('yellow-needle', 0, Y, 30, 436);
    D.pic('yellow-hub', 0, Y);
    D.pic('yellow-gear', 112, 690);
    var c = D.svg(-210, 300, 440, 440, 1);
    c.add('<text x="0" y="606" text-anchor="middle" font-family="Oxanium" font-size="34" fill="#9aa1a9">km/h</text>');
    var kmh = c.el('text', {x: -4, y: 560, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 158, fill: '#fff'}), gear = c.el('text', {x: 110, y: 718, 'text-anchor': 'middle', 'font-family': 'Saira', 'font-size': 104, fill: '#ffc928'});

    /* 四块小表 */
    var L = -585, Q = 585, T = 330, U = 676, K = Math.ceil(D.kmh.most / 80), blow = E.turbo || E.blower, g = D.svg(-750, 170, 1500, 670);
    [[L, T], [L, U], [Q, T], [Q, U]].forEach(function (p) { D.pic('yellow-small', p[0], p[1]); });
    mid();
    function mid() {
      var ring = function (x, y, n, big) { return '<path d="' + dTicks(x, y, 112, 124, -130, 130, n) + '" stroke="#7d868f" stroke-width="2"/><path d="' + dTicks(x, y, 104, 124, -130, 130, big) + '" stroke="#e8ecf0" stroke-width="4"/>'; };
      var word = function (x, y, t, z, f, font) { return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="' + (font || 'H') + '" font-weight="700" font-size="' + z + '" fill="' + f + '">' + t + '</text>'; };
      var html = ring(L, T, 20, 4) + ring(Q, T, 20, 4) + ring(Q, U, K * 4, K) + '<path d="' + dRing(L, T, 112, 124, 82, 130) + dRing(Q, U, 112, 124, 104, 130) + '" fill="#e5281a"/>'
        + dRun(5, function (i) { var p = dAt(L, T, 80, -130 + 65 * i), q = dAt(Q, T, 80, -130 + 65 * i); return word(p[0], p[1] + 9, blow ? (i * 0.5).toFixed(1) : String(i * 25), 25, '#d7dce1', 'Oxanium') + word(q[0], q[1] + 9, String(i * 25), 25, '#d7dce1', 'Oxanium'); })
        + dRun(K + 1, function (i) { var p = dAt(Q, U, 80, -130 + 260 / K * i); return word(p[0], p[1] + 9, String(i * 80), 25, '#d7dce1', 'Oxanium'); })
        + word(L, T + 92, blow ? (E.turbo ? '涡轮' : '增压') : '进气', 28, '#aab1b9') + word(Q, T + 92, '油门', 28, '#aab1b9') + word(Q, U + 92, '车速', 28, '#aab1b9')
        + [120, 80, 40].map(function (r) { return '<circle cx="' + L + '" cy="' + U + '" r="' + r + '" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>'; }).join('') + '<path d="M' + (L - 120) + ' ' + U + 'h240M' + L + ' ' + (U - 120) + 'v240" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>';
      var top = D.svg(-750, 170, 1500, 670);
      top.add(html);
    }
    var a = D.part('yellow-pin', L, T, 12, 122, 0.86), b = D.part('yellow-pin', Q, T, 12, 122, 0.86), d = D.part('yellow-pin', Q, U, 12, 122, 0.86);
    var live = D.svg(-750, 170, 1500, 690, 1), tail = live.el('path', {fill: 'none', stroke: '#ff5a3c', 'stroke-width': 4, 'stroke-opacity': 0.45, 'stroke-linejoin': 'round'}), dot = live.el('circle', {r: 12, fill: '#ff3b2f'}), num = live.el('text', {x: L, y: U + 108, 'text-anchor': 'middle', 'font-family': 'Oxanium', 'font-size': 34, fill: '#fff'});
    [[L, T], [Q, T], [Q, U]].forEach(function (p) { live.add('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="15" fill="#1b1e22" stroke="#59616a" stroke-width="3"/>'); });
    var line = [];
    /* 上下两条字 */
    var f = D.svg(-1390, 0, 2780, 1000);
    f.add('<g font-family="H" font-weight="700" font-size="30" fill="#c9ced4"><text x="-730" y="74">' + E.name + '</text><text x="-730" y="956" fill="#8d949c">峰值</text><text x="380" y="956" fill="#8d949c">零百加速</text><text x="700" y="74" text-anchor="end" fill="#8d949c">' + E.brief + '</text></g>');
    var t1 = live2('-656', 956, 'start'), t2 = live2('520', 956, 'start');
    function live2(x, y, w) { return f.el('text', {x: x, y: y, 'text-anchor': w, 'font-family': 'Oxanium', 'font-size': 34, fill: '#ffc928'}); }
    var lamp = D.svg(-120, 0, 240, 60, 1), glow = lamp.el('path', {d: 'M-110 22H110L92 46H-92z', fill: '#2a2c2f'});
    /* 两头的黑玻璃：左边三个数，右边转速和车速的曲线 */
    var wing = D.wide && D.svg(-1400, 262, 2800, 476, 1), log = [dTrace(90), dTrace(90)], due = 0, side = [], curve = [];
    if (wing) {
      wing.add('<g font-family="H" font-weight="700" font-size="28" fill="#8d949c"><text x="-1110" y="350">极速</text><text x="-1110" y="486">里程</text><text x="-1110" y="622">用时</text><text x="872" y="336">转速</text><text x="872" y="536">车速</text></g>'
        + '<path d="M872 500H1400M872 700H1400M872 425H1400M872 625H1400" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>');
      side = [394, 530, 666].map(function (y) { return wing.el('text', {x: -1110, y: y, 'font-family': 'Oxanium', 'font-size': 50, fill: '#fff'}); });
      curve = ['#ffc928', '#e8ecf0'].map(function (c) { return wing.el('path', {fill: 'none', stroke: c, 'stroke-width': 5, 'stroke-linejoin': 'round'}); });
    }
    return function (v) {
      if (wing && v.t >= due) {
        due = v.t + 0.08;
        log[0].push(v.rpm / R.most);
        log[1].push(v.kmh / D.kmh.most);
        curve[0].a('d', log[0].path(872, 352, 270, 146));
        curve[1].a('d', log[1].path(872, 552, 270, 146));
        side[0].say(Math.round(v.top) + ' km/h');
        side[1].say((v.dist / 1000).toFixed(1) + ' km');
        side[2].say(Math.floor(v.run / 60) + ':' + ('0' + Math.floor(v.run % 60)).slice(-2));
      }
      pin.go(at(v.rpm));
      kmh.say(v.spd);
      rpm.say(v.num);
      gear.say(dGear(v));
      a.go(-130 + 260 * dLim((blow ? v.boost * 0.7 : v.load) / 100, 0, 1));
      b.go(-130 + 260 * v.gas);
      d.go(-130 + 260 * dLim(v.kmh / (K * 80), 0, 1));
      var x = L + dLim(v.lat, -1.5, 1.5) * 78, y = U + dLim(v.g, -1.5, 1.5) * 78;
      line.push(dNum(x) + ' ' + dNum(y));
      if (line.length > 26) line.shift();
      tail.a('d', 'M' + line.join('L'));
      dot.a('cx', dNum(x)).a('cy', dNum(y));
      num.say(Math.hypot(v.g, v.lat).toFixed(1) + ' G');
      t1.say(Math.round(v.peak) + ' r/min');
      t2.say(v.best ? v.best.toFixed(1) + ' s' : '-.-');
      glow.a('fill', v.cut ? '#ff3020' : v.rpm > R.red * 0.94 ? '#ff7a1a' : v.launch ? '#37d67a' : '#2a2c2f');
    };
  }
};
