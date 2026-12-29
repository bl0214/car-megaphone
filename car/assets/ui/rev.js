'use strict';
/*
 * 声浪：一台假想的发动机。声音和转速在 Howl.java 里算，这里管油门、刹车、挑发动机、挑仪表，每一帧问一次转速拿去画。
 * 仪表怎么画在 dash.js。屏幕上的油门停着车才能踩，开着车只能「跟随车速」。
 */

/* R 设置和现状，RL 全部发动机，RV 这一页自己记的 */
var R = null, RL = null;
var RV = {gas: 0, brake: 0, hold: {}, wide: false, dash: null, key: '', busy: 0, v: null, state: 0, flags: 0};
var REV_MODE = [[0, '空挡'], [1, '自动'], [2, '手动']];
var REV_SET = [['pipe', '排气', ['原厂', '运动', '直通']], ['pops', '回火', ['关', '少', '多']], ['turbo', '涡轮声', ['关', '泄气', '喘振']], ['echo', '回声', ['无', '车库', '隧道']], ['eager', '自动挡换挡', ['早', '中', '拉到红线']]];

function revApi(b) { return api('rev', b).then(function (d) { if (d.rev) R = d.rev; if (d.cars) RL = d.cars; if (tab === 'rev') { V.rev.paint(); if (sheetPaint) sheetPaint(); } return d; }); }
function revSet(k, v) { var b = {op: 'set'}; b[k] = v; return revApi(b).then(function (d) { refresh(); return d; }); }
function revCar() { return RL.filter(function (x) { return x.id === R.car; })[0] || RL[0]; }
function revLook() { return LOOKS.filter(function (x) { return x[0] === R.look; })[0] || LOOKS[0]; }

/* 装进 ui.js 的 V 里 */
var RevPage = {
  open: function () {
    $('#view').innerHTML = '<section class="rv"><aside class="rl"><div class="key"></div><div class="paddle"></div><div class="pads"><div class="pad brake" data-pad="brake"><i></i><b>刹车</b></div><div class="pad gas" data-pad="gas"><i></i><b>油门</b></div></div><div class="pace"></div></aside>'
      + '<div class="rm"><div class="tip"></div></div><aside class="rr"></aside></section>';
    RV.key = '';
    RV.dash = RV.v = null;
    revApi({list: true});
  },
  timer: function () { revApi({}); },
  paint: function () {
    if (!R || !RL || !$('.rv')) return;
    var E = revCar(), on = RV.state > 0, follow = R.mode === 3, lock = R.locked && !follow, look = revLook();
    put($('.rl .key'), on ? btn('revStop', '熄火', R.out ? 'go' : '', 'off') : btn('revStart', '启动', 'hi', 'start'));
    put($('.paddle'), R.mode === 2 && !lock ? btn('revGear:-1', '', '', 'less') + btn('revGear:1', '', '', 'plus') : '');
    $('.pads').style.display = follow || lock ? 'none' : '';
    put($('.pace'), follow ? '<div class="b">跟随车速</div><p>转速跟着实际车速变，只在车内响。停车 3 分钟自动熄火。</p>'
      : lock ? '<div class="b">行驶中不能踩</div><p>停车后可以用屏幕上的油门。</p>' + (R.speed ? btn('revFollow:1', '跟随车速', 'hi') : '') : '');
    if (!drag) put($('.rr'), '<button class="big" data-do="revCars"><div><div class="b cut">' + esc(E.name) + '</div><div class="d cut">' + esc(E.brief) + '</div></div>' + svg('swap') + '</button>'
      + '<button class="big" data-do="revLooks"><div><div class="b cut">' + look[1] + '</div><div class="d cut">仪表</div></div>' + svg('pic') + '</button>'
      + seg('revMode', R.mode, REV_MODE)
      + line('跟随车速', R.speed ? '开车时用' : '这款车读不到车速', R.speed ? sw('revFollow', follow) : '')
      + seg('revOut', R.out ? 1 : 0, [[0, '车内'], [1, '车外']])
      + (R.out ? lvl('rev_out', '车外音量', R.volOut) : lvl('rev_in', '车内音量', R.vol))
      + '<div class="two">' + btn('revSound', '音效') + btn('revWide', '全屏', '', 'full') + '</div>');
    put($('.rm .tip'), (RV.wide ? '<button class="x" data-do="revWide">' + svg('x') + '</button>' : '') + revSay());
    if (RV.key !== R.look + R.car) {
      RV.key = R.look + R.car;
      var old = RV.dash;
      RV.dash = dashOpen($('.rm'), look[0], E, function () { if (old) old.drop(); RV.busy = Date.now(); });
    }
  },
  draw: function () { if (R && RL && RV.dash) revFrame(); }
};
/** 仪表下角的一句话：正在接通，为什么没声音 */
function revSay() {
  var t = RV.state > 0 && RV.flags & 16 ? '麦克风开着或在通话，先不出声' : R.out && RV.state > 0 && !R.ready ? R.testing ? '第一次要先试车外喇叭，约 10 秒' : '正在接通车外' : '';
  return t ? '<p>' + t + '</p>' : '';
}

/* ---- 每一帧 ---- */

function revFrame() {
  var now = Date.now(), a = H.rev(Math.round(RV.gas * 1000), Math.round(RV.brake * 1000)).split('|').map(Number), E = revCar(), v = RV.v, dt;
  if (!v) v = RV.v = {t: 0, dist: 0, g: 0, lat: 0, peak: 0, top: 0, best: 0, run: 0, flash: 0, shots: a[7], kmh: a[2] / 10, from: 0, at: now, sweep: -1, gas: 0, brake: 0};
  dt = Math.min(0.1, (now - v.at) / 1000);
  v.at = now;
  if (a[0] !== RV.state || a[6] !== RV.flags) {
    if (a[0] > 0 && !RV.state) { v.sweep = 0; v.peak = v.top = v.run = v.dist = 0; }          // 点火：指针先走一个来回
    RV.state = a[0];
    RV.flags = a[6];
    paint();
  }
  /* 停下来以后再画一会儿，等指针落到底 */
  if (a[0] || a[1] || RV.gas || RV.brake) RV.busy = now;
  if (now - RV.busy > 1500) return;
  v.name = E.name;
  v.dt = dt;
  v.t += dt;
  v.on = a[0];
  v.rpm = a[1];
  v.gear = a[3];
  v.load = a[4];
  v.boost = a[5];
  v.cut = a[6] & 1;
  v.shift = a[6] & 2;
  v.launch = a[6] & 4;
  v.mute = a[6] & 16;
  v.flash = a[7] !== v.shots ? 1 : v.flash * Math.exp(-dt / 0.12);
  v.shots = a[7];
  v.gas += ((R.mode === 3 ? a[4] / 100 : RV.gas) - v.gas) * Math.min(1, dt / 0.03);
  v.brake += (RV.brake - v.brake) * Math.min(1, dt / 0.03);
  var was = v.kmh, m;
  v.kmh = a[2] / 10;
  m = v.kmh / 3.6;
  if (dt > 0) {
    v.g += (dLim((m - was / 3.6) / dt / 9.8, -1.6, 1.6) - v.g) * Math.min(1, dt / 0.12);
    v.lat += (dLim(dBend(v.dist) * m * m / 9.8, -1.3, 1.3) - v.lat) * Math.min(1, dt / 0.2);
  }
  v.dist += m * dt;
  if (a[0] === 2) {
    v.run += dt;
    v.peak = Math.max(v.peak, v.rpm);
    v.top = Math.max(v.top, v.kmh);
    /* 零百：从停住算起 */
    if (v.kmh < 1) v.from = v.run;
    else if (v.from >= 0 && v.kmh >= 100) { m = v.run - v.from; if (!v.best || m < v.best) v.best = m; v.from = -1; }
  }
  if (v.sweep >= 0) {
    v.sweep += dt;
    m = Math.sin(Math.min(1, v.sweep / 1.1) * Math.PI);
    v.rpm = Math.max(v.rpm, m * m * E.red);
    if (v.sweep > 1.1) v.sweep = -1;
  }
  RV.dash.draw(v);
}
function revBusy() { return tab === 'rev' && Date.now() - RV.busy < 1500; }

/* ---- 踏板：按在哪里就是踩多深，按住可以上下推。两只脚能一起踩 ---- */

function revPress(h, y) {
  var el = h.el, v = Math.max(0.1, Math.min(1, (h.bottom - y) / h.high / 0.88));
  RV[el.dataset.pad] = v;
  RV.busy = Date.now();
  el.classList.add('down');
  $('i', el).style.transform = 'scaleY(' + v.toFixed(3) + ')';
}
function revLift(id) {
  var el = RV.hold[id] && RV.hold[id].el;
  if (!el) return;
  delete RV.hold[id];
  RV[el.dataset.pad] = 0;
  el.classList.remove('down');
  $('i', el).style.transform = '';
}
document.addEventListener('pointerdown', function (e) {
  var el = e.target.closest('[data-pad]');
  if (!el || !R) return;
  var r = el.getBoundingClientRect();          // 踩下去会歪一点，位置按没踩时的算
  RV.hold[e.pointerId] = {el: el, bottom: r.bottom, high: r.height};
  if (el.setPointerCapture) try { el.setPointerCapture(e.pointerId); } catch (x) { }
  revPress(RV.hold[e.pointerId], e.clientY);
  if (!RV.state && el.dataset.pad === 'gas') toast('先点「启动」');
});
document.addEventListener('pointermove', function (e) { if (RV.hold[e.pointerId]) revPress(RV.hold[e.pointerId], e.clientY); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { document.addEventListener(n, function (e) { revLift(e.pointerId); }); });

/* ---- 弹窗 ---- */

function revCarSheet() {
  sheet('选发动机', function () {
    var groups = [];
    RL.forEach(function (x) { if (groups.indexOf(x.group) < 0) groups.push(x.group); });
    return groups.map(function (g) {
      return '<div class="sub">' + g + '</div><div class="says">' + RL.filter(function (x) { return x.group === g; }).map(function (x) {
        return '<button class="say' + (x.id === R.car ? ' cur' : '') + '" data-do="revCar:' + x.id + '"><div class="b">' + esc(x.name) + '</div><div class="d">' + esc(x.brief) + '</div></button>';
      }).join('') + '</div>';
    }).join('') + '<p class="para">声音由程序合成，不是实车录音。车名只说明是哪一类发动机。</p>';
  }, 0, 'wide');
  var cur = $('#sheet .cur');
  if (cur) cur.scrollIntoView({block: 'center'});
}
function revLookSheet() {
  sheet('选仪表', function () {
    return '<div class="looks">' + LOOKS.map(function (x) { return '<button class="' + (x[0] === revLook()[0] ? 'cur' : '') + '" data-do="revLook:' + x[0] + '"><img src="dash/see-' + x[0] + '.webp"><div class="b">' + x[1] + '</div></button>'; }).join('') + '</div>';
  }, 0, 'wide');
}
function revSoundSheet() {
  sheet('音效', function () {
    var E = revCar();
    return '<div class="fit">' + REV_SET.map(function (x) {
      var none = x[0] === 'turbo' && !E.turbo;
      return line(x[1], none ? '这台没有涡轮' : '', none ? '' : seg('revTune:' + x[0], R[x[0]], x[2].map(function (n, i) { return [i, n]; })));
    }).join('') + '</div>';
  });
}
function revOutSheet() {
  sheet('从车外喇叭播放？', function () {
    return '<p class="para">声浪又响又持续，长时间播放可能损坏车外喇叭。连续响 60 秒自动停，停车时才能用。居民区、学校、医院附近和夜间请不要用。</p>'
      + '<p class="para">车外的声音会晚半秒左右。</p><div class="foot">' + btn('close', '取消') + btn('revSure', '换到车外', 'go', 'horn') + '</div>';
  });
}

var RevDo = {
  revStart: function () { toastOff(); RV.busy = Date.now(); revApi({op: 'start'}).then(refresh); },
  revStop: function () { revApi({op: 'stop'}).then(refresh); },
  revGear: function (d) { revApi({op: 'gear', d: +d}); },
  revMode: function (m) { revSet('mode', +m); },
  revFollow: function (on) { revSet('mode', on === '1' ? 3 : 1); },
  revOut: function (v) { if (v === '1') { if (!R.out) revOutSheet(); } else revSet('out', false); },
  revSure: function () { closeSheet(); revApi({op: 'set', out: true, sure: true}).then(refresh); },
  revCars: revCarSheet, revLooks: revLookSheet, revSound: revSoundSheet,
  revCar: function (id) { closeSheet(); revSet('car', id); },
  revLook: function (id) { closeSheet(); revSet('look', id); },
  revTune: function (v) { var i = v.indexOf(':'); revSet(v.slice(0, i), +v.slice(i + 1)); },
  revWide: function () { revWide(!RV.wide); }
};
function revWide(on) {
  if (on === RV.wide) return false;
  RV.wide = on;
  document.body.classList.toggle('wide', on);
  RV.key = '';          // 宽窄不一样，两头摆的东西也不一样，重摆一遍
  if (tab === 'rev') V.rev.paint();
  return true;
}
function revFit() { if (tab === 'rev' && RV.dash) { RV.dash.fit(); RV.busy = Date.now(); } }
/** 离开这一页：没有人踩油门了，关掉。跟着车速的接着响 */
function revLeave() {
  Object.keys(RV.hold).forEach(revLift);
  revWide(false);
  if (RV.dash) RV.dash.drop();
  RV.dash = null;
  if (RV.state && R.mode !== 3) api('rev', {op: 'stop'});
  RV.state = RV.flags = 0;
}
