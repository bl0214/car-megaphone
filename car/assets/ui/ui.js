'use strict';
/*
 * 界面逻辑。原生那头是 TalkHost.java：
 *   CarTalkHost.call(json)  发请求，立刻有结果的直接返回，慢的稍后回调 __carTalkResolve
 *   CarTalkHost.live(序号)  取实时音波，顺带一个状态签名；签名一变就来拉完整状态
 */
var H = window.CarTalkHost, S = null, tab = 'talk';

// ------------------------------------------------------------------ 小工具

function $(s, el) { return (el || document).querySelector(s); }
/** 内容变了才重画。正拖着的那一组先不动，放下手再画（jig.js） */
function put(el, html) { if (el && el._h !== html && !(JIG.drag && el.contains(JIG.drag.el))) { el._h = html; el.innerHTML = html; } }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
function clock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
function secs(ms) { return (ms / 1000).toFixed(1); }
function span(ms) { return ms < 60000 ? secs(ms) : clock(ms); }
function unit() { return parseFloat(document.documentElement.style.fontSize); }
function css(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }

var waiting = {}, callId = 0;
window.__carTalkResolve = function (id, s) { var f = waiting[id]; delete waiting[id]; if (f) f(JSON.parse(s)); };

/** 出错时自动提示；返回的结果里 ok=false */
function api(path, body) {
  return new Promise(function (done) {
    var id = ++callId, r = JSON.parse(H.call(JSON.stringify({id: id, path: '/api/' + path, body: body || {}})));
    if (r.sync) done(r.data); else waiting[id] = done;
  }).then(function (d) { if (!d.ok && d.error) toast(d.error); return d; });
}

var toastTimer;
/** warn = 要当心的事：黄的，带感叹号，多停一会儿 */
function toast(text, warn) {
  $('#toast').innerHTML = (warn ? svg('warn') : '') + '<span>' + esc(text) + '</span>';
  $('#toast').className = warn ? 'show warn' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { $('#toast').className = ''; }, warn ? 7000 : 2200 + text.length * 90);
}

var ICON = {
  warn: 'M12 2L23 21.500H1zM10.800 9v6.500h2.400V9zM10.800 17v2.300h2.400V17z',
  mic: 'M12 1.500a3.600 3.600 0 0 0-3.600 3.600v5.800a3.600 3.600 0 0 0 7.200 0V5.100A3.600 3.600 0 0 0 12 1.500zM4.900 10.400h2.200a4.900 4.900 0 0 0 9.800 0h2.200a7.100 7.100 0 0 1-6 7v2.500h3v2.200H7.900v-2.200h3v-2.500a7.100 7.100 0 0 1-6-7z',
  sound: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13.500 13l7.500 4-7.500 4z',
  song: 'M9 4.200L20.500 2v13.700a3.400 3.400 0 1 1-2.500-3.300V6.700l-6.500 1.250v9.700A3.400 3.400 0 1 1 9 14.400z',
  scene: 'M1 12.200l2.100-.700 2-4.100A2.600 2.600 0 0 1 7.400 6h5.700c.800 0 1.500.300 2 .900l3.700 4.200 2.700.800c.900.200 1.500 1 1.500 1.900v3.200h-2.300a2.900 2.900 0 0 0-5.700 0H8.900a2.900 2.900 0 0 0-5.700 0H1zM6.900 8.100l-1.500 3H10v-3.400H7.600c-.300 0-.600.100-.700.400zM11.800 7.700v3.400h4.300l-2.700-3.100a1 1 0 0 0-.800-.300zM6.050 15.700a1.900 1.900 0 1 1 0 3.800 1.900 1.900 0 0 1 0-3.800zM17.850 15.700a1.900 1.900 0 1 1 0 3.800 1.900 1.900 0 0 1 0-3.800z',
  setup: 'M3 5h9v2.400H3zM18 5h3v2.400h-3zM13.500 3h3v6.400h-3zM3 11h3v2.400H3zM12 11h9v2.400h-9zM7.500 9h3v6.400h-3zM3 17h9v2.400H3zM18 17h3v2.400h-3zM13.500 15h3v6.400h-3z',
  swap: 'M7.500 3l4.500 4.500H8.700V17H6.300V7.500H3zM16.500 21L12 16.500h3.300V7h2.400v9.500H21z',
  stop: 'M5 5h14v14H5z', play: 'M6.500 3.500l14 8.500-14 8.500z', pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
  prev: 'M4 4h3v16H4zM20.500 4v16L8.500 12z', next: 'M17 4h3v16h-3zM3.500 4v16l12-8z',
  x: 'M5.500 3.700L12 10.200l6.500-6.500 1.800 1.800-6.500 6.500 6.500 6.500-1.800 1.800-6.500-6.500-6.500 6.500-1.800-1.800 6.500-6.500-6.500-6.500z',
  type: 'M3 4h18v3.600h-2.300V6.400h-5.500v11.200h2.300V20H8.500v-2.400h2.300V6.400H5.300v1.200H3z',
  phone: 'M7.500 1.500h9A1.500 1.500 0 0 1 18 3v18a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 6 21V3a1.500 1.500 0 0 1 1.500-1.500zM8.300 4.500v13h7.400v-13zM10.700 19h2.600v1.500h-2.600z',
  usb: 'M7.500 9.500V2h9v7.500H19V22H5V9.500zM9.800 4.300v5.200h4.400V4.300zM10.600 5.600h1v1.800h-1zM12.500 5.600h1v1.800h-1z',
  edit: 'M16.200 2.500l5.300 5.300L8 21.300 2 22l.700-6zM14.700 7.300L5.200 16.800l-.3 2.300 2.300-.3 9.500-9.500z',
  lock: 'M6.500 10V7.500a5.500 5.500 0 0 1 11 0V10H20v12H4V10zM9 10h6V7.500a3 3 0 0 0-6 0z',
  unlock: 'M6.500 10V6.500a5.500 5.500 0 0 1 10.800-1.400l-2.400.600A3 3 0 0 0 9 6.500V10h11v12H4V10z',
  charge: 'M13.500 1.500L4.500 14h6l-1 8.500 10-13h-6.500z',
  belt: 'M12 1.500a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600zM5 22.500V15a5.500 5.500 0 0 1 5.500-5.500h3A5.500 5.500 0 0 1 19 15v7.500zM14.700 10.400L6.800 20.500v2h2L17.100 12z',
  low: 'M1.500 6.500h18v11h-18zM3.700 8.700v6.600h13.600V8.700zM21 9.800h1.800v4.400H21zM5 10h2.800v4H5z',
  down: 'M10.700 2h2.600v9.200l3.500-3.500 1.800 1.800L12 16.100 5.400 9.500l1.800-1.800 3.500 3.500zM3 18.500h18V21H3z',
  door: 'M5 2h14v20H5zM7.500 4.500v7h9v-7zM14 13.700h2.500V16H14z',
  left: 'M10.500 4v5H21v6H10.500v5L2.500 12z',
  right: 'M13.500 4v5H3v6h10.500v5L21.500 12z',
  hazard: 'M12 2.500L22.500 21h-21zM12 7.300L5.500 18.700h13zM12 10.600l3.600 6.200H8.400z',
  start: 'M10.700 2h2.600v9.500h-2.600zM7.300 4.300l1.300 2.300a6.900 6.900 0 1 0 6.800 0l1.300-2.300a9.500 9.500 0 1 1-9.400 0z',
  off: 'M10.700 2h2.600v7h-2.600zM7.300 4.300l1.300 2.300a6.900 6.900 0 1 0 6.800 0l1.300-2.300a9.500 9.500 0 1 1-9.400 0zM8.500 12.500h7v2.600h-7z',
  star: 'M12 2l3 6.500 7 .900-5.200 4.800 1.400 7L12 17.700 5.800 21.200l1.400-7L2 9.400l7-.900z',
  heart: 'M12 21L3.200 12.300a5.500 5.500 0 0 1 7.800-7.800l1 1 1-1a5.500 5.500 0 0 1 7.800 7.800z',
  ball: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12z',
  sun: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.500v15a7.500 7.500 0 0 1 0-15z',
  horn: 'M3 8.500h4.500L16 3v18l-8.500-5.500H3zM18 8.200a5 5 0 0 1 0 7.600zM18 3.500a9.500 9.500 0 0 1 0 17v-2.400a7.300 7.300 0 0 0 0-12.200z',
  wheel: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 2.400a8.100 8.100 0 0 1 7.700 5.600l-5.200.5a3.300 3.300 0 0 0-5 0l-5.200-.5A8.100 8.100 0 0 1 12 3.900zM3.900 12l5 .900a3.300 3.300 0 0 0 1.900 2.300v4.800A8.100 8.100 0 0 1 3.900 12zm9.300 8v-4.800a3.300 3.300 0 0 0 1.900-2.300l5-.900a8.100 8.100 0 0 1-6.900 8z',
  info: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM10.700 6h2.600v2.600h-2.600zM10.700 10.500h2.600V18h-2.600z',
  past: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 2.500a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM10.800 6.500h2.400v4.900l3.700 2.300-1.300 2.100-4.800-3z',
  chat: 'M2.500 3h19v14H12l-5.500 5v-5h-4zM6 6.800v2.200h12V6.800zM6 11v2.200h8V11z',
  pulse: 'M1 10.800h4.700L9 3l5.200 13.700 2.200-5.900H23v2.400h-4.900L14.200 23 9 9.300l-1.600 3.900H1z',
  pic: 'M2 4h20v16H2zM4.400 6.400v8.900L9 10.500l4.600 4.700 2.200-2.200 3.800 3.700V6.400zM15.700 8a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z'
};
function svg(name) { return '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + ICON[name] + '"/></svg>'; }

/** 按钮。act = 动作名，可带一个参数：「play:abc」 */
function btn(act, text, cls, icon) {
  return '<button class="btn ' + (cls || '') + '" data-do="' + esc(act) + '">' + (icon ? svg(icon) : '') + esc(text) + '</button>';
}
function seg(act, cur, items) {
  return '<div class="seg">' + items.map(function (x) {
    return '<button class="' + (x[0] === cur ? 'cur' : '') + '" data-do="' + act + ':' + x[0] + '">' + x[1] + '</button>';
  }).join('') + '</div>';
}
function sw(act, on) { return '<button class="sw ' + (on ? 'on' : '') + '" data-do="' + act + ':' + (on ? 0 : 1) + '"></button>'; }
function lvl(key, label, v) {
  return '<div class="lvl" data-lvl="' + key + '"><i style="width:' + v * 10 + '%"></i><span>' + label + '</span><b>' + v + '</b></div>';
}
function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }
function two(n) { return ('0' + n).slice(-2); }
/** 几点几分；不是今天的带上日期 */
function when(t) { var d = new Date(t), n = new Date(); return (d.toDateString() === n.toDateString() ? '' : d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日 ') + d.getHours() + ':' + two(d.getMinutes()); }
function line(t, d, ctl) {
  return '<div class="line"><div><div class="t">' + t + '</div>' + (d ? '<div class="d">' + d + '</div>' : '') + '</div>' + (ctl || '') + '</div>';
}

// ------------------------------------------------------------------ 弹层

var sheetPaint = null, sheetTimer = 0, sheetKind = '';
/** paint 返回内容；弹层开着时每次刷新都会重画。every = 每隔多少毫秒自己刷一次；cls = wide 宽的 */
function sheet(title, paint, every, cls) {
  closeSheet();
  $('#sheet').innerHTML = '<header><h2>' + esc(title) + '</h2><button class="x" data-do="close">' + svg('x') + '</button></header><div class="body"></div>';
  $('#mask').className = 'show ' + (cls || '');
  sheetPaint = function () { put($('#sheet .body'), paint()); $('#mask').classList.toggle('type', !!$('#sheet input')); };      // 要打字的靠上放，按钮不会被键盘挡住
  sheetPaint();
  if (every) sheetTimer = setInterval(function () { sheetTick(); }, every);
}
var sheetTick = function () { };
function closeSheet() {
  if (!sheetPaint) return false;
  sheetPaint = null;
  sheetKind = '';
  clearInterval(sheetTimer);
  sheetTick = function () { };
  $('#mask').className = '';
  if (document.activeElement) document.activeElement.blur();
  if (onClose) { var f = onClose; onClose = null; f(); }
  return true;
}
var onClose = null;
window.goBack = function () { return closeSheet() || jigEnd(); };

// ------------------------------------------------------------------ 音波

/*
 * 用 SVG 画，不用 canvas：有的安卓 WebView 里 canvas 画了也显示不出来。
 * 每 40 毫秒来一条新的才重画一次，两次之间只平移，由显卡完成，不占 JS。
 */
var wave = [], seq = 0, pos = 0;
var WV = '<svg class="wv"><path/><path/></svg>';

function bar(x, w, h, mid) { return 'M' + x.toFixed(1) + ' ' + (mid - h / 2).toFixed(1) + 'h' + w.toFixed(1) + 'v' + h.toFixed(1) + 'h-' + w.toFixed(1) + 'z'; }
/** 两层：第一层实色，第二层是还没放到的部分，画淡一点 */
function ink(el, d, color, d2, faint) {
  [[d, color], [d2 || '', faint || '']].forEach(function (v, i) {
    var p = el.children[i];
    if (p._d !== v[0]) { p._d = v[0]; p.setAttribute('d', v[0]); }
    if (p._c !== v[1]) { p._c = v[1]; p.style.fill = v[1]; }
  });
}
function shift(el, x) { x = x.toFixed(1); if (el._x !== x) { el._x = x; el.style.transform = 'translateX(' + x + 'px)'; } }

/** 正在进行的音波，新的从右边进来 */
function drawLive(el, color) {
  var u = unit(), step = 0.2 * u, top = seq / 2 - 1, k, n, d = '';
  pos = Math.abs(top - pos) > 12 ? top : pos + (top - pos) * 0.3;
  k = Math.floor(pos);
  if (el._k !== k + color) {
    el._k = k + color;
    var w = el.clientWidth, h = el.clientHeight, b = 0.12 * u;
    for (n = 0; n < w / step + 2; n++) {
      var i = wave.length - (seq - (k - n) * 2), v = i >= 0 ? Math.max(wave[i] || 0, wave[i + 1] || 0) : 0;
      d += bar(w - n * step - step / 2, b, Math.max(b, v / 100 * h * 0.96), h / 2);
    }
    ink(el, d, color);
  }
  shift(el, (k - pos) * step);
}

/** 没声音时的一排点；hole = 正中间给大键让开多宽 */
function drawFlat(el, color, hole) {
  var u = unit(), step = 0.2 * u, b = 0.12 * u, w = el.clientWidth, mid = w / 2, d = '';
  for (var x = mid % step - b / 2; x < w; x += step) if (Math.abs(x + b / 2 - mid) >= hole * u) d += bar(x, b, b, el.clientHeight / 2);
  el._k = '';
  ink(el, d, color);
  shift(el, 0);
}

/** 录好的一段；done = 已经放到哪（0~1），小于 0 = 没在放 */
function drawTake(el, outline, done, color, faint) {
  var pad = 0.7 * unit(), step = (el.clientWidth - pad * 2) / outline.length, h = el.clientHeight, a = '', b = '';
  for (var i = 0; i < outline.length; i++) {
    var s = bar(pad + i * step, step * 0.6, Math.max(step * 0.6, outline[i] / 100 * h * 0.96), h / 2);
    if (done < 0 || i / outline.length <= done) a += s; else b += s;
  }
  el._k = '';
  ink(el, a, color, b, faint);
  shift(el, 0);
}

function tinyWave(a) {
  var top = Math.max.apply(null, a.concat(1)), d = '';
  for (var i = 0; i < a.length; i++) { var h = Math.max(0.5, a[i] / top * 9.5); d += 'M' + i + ' ' + (10 - h) + 'h.55v' + h * 2 + 'h-.55z'; }
  return '<svg viewBox="0 0 ' + a.length + ' 20" preserveAspectRatio="none"><path d="' + d + '"/></svg>';
}

// ------------------------------------------------------------------ 各页

var V = {};
/** 距离上次拉状态过了多久：计时、进度都靠它往前推 */
function since() { return Date.now() - S.at; }

/* ---------- 喊话 ---------- */

var FX = [[0, '原声'], [1, '大喇叭'], [2, '对讲机'], [3, '低沉'], [4, '混响']];
var MODES = [['send', '松手播出'], ['live', '实时喊话'], ['rec', '录音试听']];

function stageState() {
  var t = S.talk;
  if (t.on) return t.deferred ? 'send' : S.sandbox ? 'dry' : t.started ? 'air' : 'wait';
  if (S.rec.state === 'rec') return 'rec';
  if (S.now && S.now.kind === 'take') return S.sandbox ? 'dry' : 'take';
  if (S.shout_mode !== 'rec') return 'idle';
  return S.rec.state === 'ready' ? 'ready' : 'recidle';
}

V.talk = {
  open: function () {
    $('#view').innerHTML = '<div id="stage"><i class="ink"></i>' + WV + '<div class="key">' + svg('mic') + '</div><div class="txt"></div><div class="clock n"></div><div class="more"></div></div>'
      + '<section class="home"><div class="row"><div class="mode"></div><div class="ph"></div></div><div class="quick" data-jig="home"></div><div class="row"><div class="vol"></div><div class="last">' + btn('takes', '最近说过的', '', 'past') + '</div><div class="fx"></div></div></section>';
  },
  paint: function () {
    var st = $('#stage'), s = stageState(), t = S.talk, far = t.on && t.src === 'phone', send = S.shout_mode === 'send';
    var end = t.kind === 'hold' ? '松手结束' : '点一下结束';
    var T = {
      idle: ['按住说话', send ? '松手就播出去，这样最响。点一下可以不用一直按着' : '边说边播，松手就停。点一下可以一直开着'],
      send: ['正在录', (t.kind === 'hold' ? '松手' : '点一下') + (S.sandbox ? '就在车里放' : '就播到车外') + (t.kind === 'hold' ? '，滑到右边松手就不播' : '')],
      wait: ['请讲', '已经在录了，车外马上响，先说的也不会丢'],
      air: ['车外正在响', t.leaky ? '车外的声音传回来了，已经自动收小。关上车窗，或者换成「松手播出」会响很多' : end + (t.kind === 'latch' ? '，25 秒没人说话会自己关' : '')],
      dry: ['演练中', '只在车里响。' + (t.on ? end : '')],
      recidle: ['按住录音', '车外听不到。先在车里听，满意了再播出去'],
      rec: ['正在录音', '车外听不到。' + (latched ? '点一下结束' : '松手结束')],
      ready: ['录好了', '右下角可以换声音效果再听'],
      take: ['车外正在响', send ? '按住可以接着说下一句' : '播完自动停']
    }[s];
    if (away) T = ['松手就不播', '滑回来还能接着说'];
    if (far) T = [s === 'air' ? '手机在说话' : s === 'send' ? '手机在录' : '手机接通了', '按住这里就换成你说'];
    if (st.dataset.s !== s) { st.dataset.s = s; V.talk.ink = getComputedStyle(st).color; }
    put($('.txt', st), '<h1>' + T[0] + '</h1><p>' + T[1] + '</p>');
    put($('.more', st), s === 'ready' ? '<div class="acts">' + btn('recListen', S.rec.preview ? '停' : '听一遍', '', S.rec.preview ? 'stop' : 'play')
      + btn('recSend', '播给车外', 'go', 'horn') + btn('recRedo', '重录', '', 'mic') + btn('recSave', '存起来', '', 'star') + '</div>'
      : s === 'send' && t.kind === 'latch' && !far ? '<div class="acts one">' + btn('drop', '不播了', 'ghost', 'x') + '</div>'
      : s === 'take' || (s === 'dry' && !t.on) ? '<div class="acts one">' + btn('stop', '停止', 'hi', 'stop') + '</div>'
      : !S.mic ? '<div class="perm">' + btn('perm', '麦克风没有授权，点这里去允许', 'hi') + '</div>' : '');
    put($('.mode'), JIG.on ? '<p class="tip">按住拖动换位置，左上角换一个，右上角拿掉</p>' : seg('mode', S.shout_mode, MODES));
    var p = S.phone;
    put($('.ph'), JIG.on ? btn('jigEnd', '完成', 'hi') : '<button class="btn ' + (far && !S.sandbox && s === 'air' ? 'go' : p.peer ? 'hi' : '') + '" data-do="phone">' + svg('phone') + '<span class="cut">' + esc(p.peer || '手机当话筒') + '</span></button>');
    put($('.quick'), S.quick.map(function (x) { return jigCell(x.ref, sayTile(x.ref, x.name, x.text, '')); }).join('')
      + (S.quick.length < JIG_MOST ? '<button class="say add" data-do="goPick">' + (S.quick.length ? '再挑几句' : '挑几句常用的放在这里') + '</button>' : ''));
    if (!drag) put($('.vol'), lvl('talk', '喊话音量', S.vol.talk));
    put($('.fx'), btn('fxs', '效果：' + FX[S.fx][1], S.fx ? 'hi' : ''));
  },
  draw: function () {
    var c = $('#stage .wv'), s = $('#stage').dataset.s, k = $('#stage .clock');
    if (!c || !s) return;
    if (s === 'idle' || s === 'recidle') { drawFlat(c, css('--s3'), 2.15); put(k, ''); }
    else if (s === 'ready') {
      var at = S.rec.preview ? (S.rec.preview_ms + since()) / S.rec.dur : -1;
      drawTake(c, S.rec.outline, at, V.talk.ink, css('--s3'));
      put(k, span(S.rec.dur));
    } else if (s === 'take' || (s === 'dry' && !S.talk.on)) {
      var ms = S.now && S.now.sounding ? S.now.ms + since() : 0;
      if (S.now && S.now.outline) drawTake(c, S.now.outline, ms / S.now.dur, V.talk.ink, s === 'take' ? css('--airS') : css('--s3'));
      put(k, S.now ? span(Math.max(0, S.now.dur - ms)) : '');
    } else {
      drawLive(c, s === 'wait' ? css('--air') : V.talk.ink);
      put(k, clock((S.talk.on ? S.talk.ms : S.rec.ms) + since()));
    }
    progress();
  }
};

/** 一句话的方块。badge = 右上角的数字（挑首页常用句时用） */
function sayTile(ref, name, text, badge, cls) {
  var on = S.now && S.now.id === ref;
  return '<button class="say ' + (on ? 'play ' : '') + (cls || '') + '" data-do="say:' + esc(ref) + '">' + (on ? '<i></i>' : '') + (badge ? '<em class="n">' + badge + '</em>' : '')
    + '<div class="b">' + esc(name) + '</div>' + (text ? '<div class="d">' + esc(text) + '</div>' : '') + '</button>';
}
/** 正在放的那一块，橙色从左往右走 */
function progress() {
  var i = $('.play i');
  if (i && S.now) i.style.width = (S.now.sounding ? Math.min(100, ((S.now.ms + since()) % (S.now.dur + (S.now.loop ? 800 : 0))) / S.now.dur * 100) : 0) + '%';
}

/** 最近说过的 10 句：挑一句再听、再播、存成预设 */
var TK = null, tk = '';
function pullTakes() { return api('takes').then(function (d) { TK = d.list || []; if (sheetKind === 'takes') sheetPaint(); }); }
function theTake() { return TK.filter(function (x) { return x.id === tk; })[0] || TK[0]; }
/** 这一句存成的那段声音。改过名、删掉了就找不到 */
function kept(x) { return x.name && S.sounds.filter(function (s) { return s.voice && s.name === x.name; })[0]; }
function takesSheet() {
  TK = null;
  tk = '';
  sheet('最近说过的', function () {
    if (!TK) return '<p class="para">正在读</p>';
    if (!TK.length) return '<p class="para">还没有。在车里喊的、用手机喊的，每一句都会自动留在这里，留最近 10 句，再说新的，最早的那句就没了。</p>';
    var x = theTake(), k = kept(x), ref = 'take:' + x.id;
    return '<div class="takes"><div class="ten">' + TK.map(function (t) {
      return '<button class="' + (t === x ? 'cur' : '') + '" data-do="take:' + t.id + '"><div class="at"><div class="n">' + when(t.at) + '</div><div class="d cut">' + esc(t.from || '车里') + (t.name ? '，已存' : '') + '</div></div>'
        + tinyWave(t.wave) + '<div class="n' + (t.dur < 60000 ? ' s' : '') + '">' + span(t.dur) + '</div></button>';
    }).join('') + '</div><div class="acts">' + btn('listen:' + ref, '车里听', '', 'play')
      + (S.now && S.now.id === ref ? btn('stopSound', '停止', 'go', 'stop') : btn('takeOut', '播给车外', 'go', 'horn'))
      + (k ? btn('takeHome:lib:' + k.id, '放到首页', 'hi', 'star') : btn('takeSave', '存为预设', 'hi', 'star')) + btn('takeDrop', '删掉这句')
      + '<p class="para">' + (k ? '已经存在「声音 → 行车语 → 我的」：' + esc(k.name) : '存下来的在「声音 → 行车语 → 我的」，可以改名') + '</p></div></div>';
  }, 1500, 'wide');
  sheetKind = 'takes';
  sheetTick = pullTakes;
  pullTakes();
}

function fxSheet() {
  sheet('声音效果', function () {
    return '<div class="pick big">' + FX.map(function (x) {
      return '<button class="' + (x[0] === S.fx ? 'cur' : '') + '" data-do="fx:' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div><p class="para">对喊话和录音起作用，说到一半也能换。</p>';
  });
}

/* ---------- 声音：行车语和音效 ---------- */

var SAY = {list: [], who: 'f'}, kind = 'say', edit = '';      // edit: 空 = 点了就播，home = 挑首页常用的，manage = 改名删除

function pullSay() { return api('say').then(function (d) { SAY = d; if (tab === 'sound') V.sound.paint(); else if (tab === 'scene') V.scene.paint(); }); }
function mine(voice) { return S.sounds.filter(function (x) { return x.voice === voice; }); }
function quickRefs() { return S.quick.map(function (x) { return x.ref; }); }
function badge(ref) { return edit === 'home' ? quickRefs().indexOf(ref) + 1 || '' : ''; }

V.sound = {
  open: function () {
    edit = '';
    $('#view').innerHTML = '<section class="lib"><header></header><div class="scroll grid"></div></section><aside class="side"></aside>';
    if (!SAY.list.length) pullSay();
  },
  paint: function () {
    var own = mine(true), sfx = mine(false);
    put($('.lib header'), seg('kind', kind, [['say', '行车语'], ['sfx', '音效']])
      + (edit === 'home' ? '<p>点一下加到首页，再点一下拿掉。数字是顺序，在首页长按还能拖着排</p>' : edit === 'manage' ? '<p>点一个来改名或删除</p>' : ''));
    var cls = edit ? 'pickme' : '';
    if (kind === 'say') {
      var groups = {}, order = [];
      if (edit !== 'manage') SAY.list.forEach(function (x) {
        if (!x.group) return;
        if (!groups[x.group]) { groups[x.group] = []; order.push(x.group); }
        groups[x.group].push(x);
      });
      put($('.grid'), (own.length ? '<div class="sub">我的</div><div class="says">' + own.map(function (x) { return sayTile('lib:' + x.id, x.name, span(x.dur) + ' 秒', badge('lib:' + x.id), cls); }).join('') + '</div>' : '')
        + order.map(function (g) {
          return '<div class="sub">' + g + '</div><div class="says">' + groups[g].map(function (x) { return sayTile('say:' + x.id, x.name, x.text, badge('say:' + x.id), cls); }).join('') + '</div>';
        }).join(''));
    } else {
      put($('.grid'), sfx.length ? '<div class="tiles">' + sfx.map(function (x) {
        var ref = 'lib:' + x.id, on = !edit && S.now && S.now.id === ref, n = badge(ref);
        return '<button class="tile ' + (on ? 'play' : '') + '" data-do="say:' + ref + '">' + (on ? '<i></i>' : '') + (n ? '<em class="n">' + n + '</em>' : '')
          + '<div class="b">' + esc(x.name) + '</div><div class="n">' + (on && S.now.loop ? '循环' : span(x.dur)) + '</div>'
          + (edit === 'manage' ? '<svg class="ico" viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + ICON.edit + '"/></svg>' : tinyWave(x.wave)) + '</button>';
      }).join('') + '</div>' : '<div class="empty"><div class="b">还没有音效</div>从右边添加，或者先用自带的几个' + btn('builtins', '放入自带音效') + '</div>');
    }
    if (!drag) put($('.side'), '<div class="adds">' + [['goRec', '录一段', 'mic'], ['tts', '打字转语音', 'type'], ['phone:in', '手机传入', 'phone'], ['files', 'U 盘导入', 'usb']].map(function (x) {
      return '<button data-do="' + x[0] + '">' + svg(x[2]) + x[1] + '</button>';
    }).join('') + '</div><div class="grow"></div>'
      + (kind === 'say' ? '<div class="lab">自带的句子用谁的声音</div>' + seg('set.say_who', SAY.who, [['f', '女声'], ['m', '男声']])
        : '<div class="line" style="border:0"><div><div class="t">循环播放</div><div class="d">最多响一分钟，再点一下提前停</div></div>' + sw('loop', loop) + '</div>')
      + (kind === 'say' ? lvl('talk', '喊话音量', S.vol.talk) : lvl('sfx', '音效音量', S.vol.sfx))
      + (edit ? btn('edit:', '完成', 'hi') : '<div class="two">' + btn('edit:home', '挑到首页') + ((kind === 'say' ? own : sfx).length ? btn('edit:manage', '改名、删除') : '') + '</div>'));
  },
  draw: progress
};
var loop = false;

/* ---------- 唱歌 ---------- */

var M = null, mAt = 0, songs = null;

function pullSong(list) {
  return api('music', {list: list}).then(function (d) {
    M = d.play; mAt = Date.now();
    if (d.list) songs = d.list;
    if (tab === 'song') V.song.paint();
  });
}

V.song = {
  open: function () {
    $('#view').innerHTML = '<section class="player"><h1 class="cut"></h1><div class="by cut"></div>'
      + '<div class="bar"><i></i></div><div class="times n"><span></span><span class="st"></span><span></span></div><div class="keys"></div>'
      + '<div class="desk"><button id="mic" data-do="sing">' + WV + '<div class="key">' + svg('mic') + '</div><div class="b"></div><div class="sub"></div><div class="n"></div></button><div class="lvls"></div></div></section>'
      + '<aside class="songs"><header></header><div class="scroll"></div></aside>';
    pullSong(true);
  },
  timer: function () { pullSong(!songs || (M && M.scanning)); },
  paint: function () {
    if (!M || !$('.player')) return;
    var t = M.track, busy = M.playing || M.loading;
    put($('.player h1'), t ? esc(t.title) : '选一首歌');
    put($('.player .by'), t ? esc(t.artist || t.from) : '右边挑一首，车里放原音，车外同步放');
    put($('.keys'), '<button data-do="song:-1">' + svg('prev') + '</button><button class="main" data-do="songToggle">' + svg(busy ? 'pause' : 'play')
      + '</button><button data-do="song:1">' + svg('next') + '</button>' + btn('align', '人声对齐'));
    put($('.times .st'), M.error ? esc(M.error) : M.out === 'error' ? esc(M.out_error) : M.out === 'on' ? '车外同步在放，比车里晚 ' + secs(M.lag) + ' 秒'
      : M.out === 'opening' ? '车外正在接通' : M.out === 'sandbox' && M.playing ? '演练中，只在车里放' : '');
    var on = S.talk.on, mic = $('#mic'), st = on ? (S.sandbox ? 'dry' : 'air') : 'off';
    if (mic.dataset.s !== st) { mic.dataset.s = st; V.song.ink = getComputedStyle(mic).color; }
    put($('.b', mic), on ? '麦克风开着' : '开麦唱');
    put($('.sub', mic), on ? '点一下关麦' : busy ? '跟着车里的歌唱，车外听到的是合在一起的' : '先放歌，再开麦');
    if (!drag) put($('.lvls'), lvl('level', '伴奏', M.level) + lvl('talk', '人声', S.vol.talk));
    put($('.songs header'), btn('phone:in', '手机传歌', '', 'phone') + btn('scan', M.scanning ? '正在找' : '重新找歌'));
    put($('.songs .scroll'), (S.store ? '' : '<div class="perm"><p>还没允许读取存储，U 盘和车机里的歌看不到</p>' + btn('perm', '去允许', 'hi') + '</div>') + (songs || []).map(function (x) {
      return '<button class="item ' + (t && t.id === x.id ? 'cur' : '') + '" data-do="pickSong:' + x.id + '"><div><div class="t cut">' + esc(x.title)
        + '</div><div class="d cut">' + esc(x.artist || x.from) + '</div></div><div class="n">' + (x.dur ? clock(x.dur) : '') + '</div></button>';
    }).join('') + '<div class="note">这里放的是车机和 U 盘里的歌曲文件。用 QQ 音乐这类软件放歌时，到「喊话」里点一下开麦，麦克风会把车里的歌声一起带出去。</div>');
  },
  draw: function () {
    if (!M) return;
    var dur = Math.max(1, M.dur), at = drag && drag.bar ? drag.v * dur : Math.min(dur, M.pos + (M.playing ? Date.now() - mAt : 0));
    var s = $('.times').children;
    $('.bar i').style.width = at / dur * 100 + '%';
    put(s[0], M.track ? clock(at) : '');
    put(s[2], M.track ? clock(dur) : '');
    var c = $('#mic .wv');
    if (S.talk.on) drawLive(c, V.song.ink);
    put($('#mic .n'), S.talk.on ? clock(S.talk.ms + since()) : '');
  }
};

/* ---------- 场景 ---------- */

/* pick = 看着哪一个；空 = 最上面的「车辆信号」 */
var C = null, chimes = [], pick = 'lock';
var GLYPH = {lock: svg('lock'), unlock: svg('unlock'), belt: svg('belt'), low: svg('low'), reverse: 'R', drive: 'D', park: 'P', charge: svg('charge'), door: svg('door'), left: svg('left'), right: svg('right'), hazard: svg('hazard'), start: svg('start'), off: svg('off'), neutral: 'N'};
/** 每个场景最配的行车语，排在最前面 */
var SUIT = {reverse: 'reverse', left: 'left', right: 'right', drive: 'go', lock: 'locked', unlock: 'welcome', door: 'step', belt: 'belt', start: 'belt', park: 'rest'};

function gotScene(d) {
  if (!d.scene) return;
  C = jigFresh(d.scene, 'deck');
  chimes = d.chimes;
  if (tab === 'scene') V.scene.paint();
  if (sheetPaint) sheetPaint();
}

V.scene = {
  open: function () {
    $('#view').innerHTML = '<div class="list"></div><section class="detail"><div class="top"></div><div class="scroll"></div><div class="foot"></div></section>';
    V.scene.shown = '';
    if (!SAY.list.length) pullSay();
    api('scene').then(gotScene);
  },
  timer: function () { api('scene').then(gotScene); },
  paint: function () {
    if (!C || !$('.detail')) return;
    var x = pick ? C.list.filter(function (s) { return s.key === pick; })[0] || C.list[0] : null, p = C.past[0];
    if (x) pick = x.key;
    put($('.list'), '<button class="item ' + (x ? '' : 'cur') + '" data-do="scene:"><div class="ic">' + svg('pulse') + '</div><div><div class="t">车辆信号</div><div class="d cut">'
      + (C.trial.on ? '正在试车，还有 ' + clock(C.trial.left) : p ? '最近认出：' + p.name + '，' + ago(p.at) : '看看车门锁、挡位读到没有') + '</div></div></button>' + C.list.map(function (s) {
      return '<div class="item ' + (s === x ? 'cur' : '') + '" data-do="scene:' + s.key + '"><div class="ic">' + GLYPH[s.key] + '</div><div style="flex:1"><div class="t">' + s.name
        + '</div><div class="d cut">' + (s.on ? esc(s.sound_name) : '关着') + '</div></div>' + sw('sceneOn.' + s.key, s.on) + '</div>';
    }).join(''));
    if (!x) return carPage();
    var last = C.last_key === x.key && C.last_note ? '上次：' + C.last_note + '（' + ago(C.last_at) + '）' : '', here = x.out === false, topic = x.learn;
    put($('.detail .top'), '<div><h1>' + x.name + '</h1><p>' + x.when + '。' + esc(x.sig_text) + (x.loop && x.out !== false ? '。一直响的话，' + (x.key === 'reverse' ? '20 秒后放慢，最多 90 秒' : '最多 20 秒') : '') + '</p><p>' + esc(last) + '</p></div>'
      + (x.sig === 'ask' ? btn('perm', '去允许', 'hi') : '') + btn('learn:' + topic, (C.learned[topic] ? '重新识别' : '识别') + LEARN[topic].name + '信号', x.sig === 'learn' || x.sig === 'guess' ? 'hi' : ''));
    function one(o) { return '<button class="cut ' + (o[0] === x.sound ? 'cur' : '') + '" data-do="sceneSound:' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }
    function grid(title, set) {
      return '<div class="sub">' + title + '</div><div class="pick" data-jig="scene" data-set="' + set + '">' + (set === 'chime' ? one(['default', '默认提示音']) : '') + deck[set].map(function (o) { return jigCell(o[0], one(o)); }).join('') + '</div>';
    }
    var says = SAY.list.filter(function (s) { return s.group; }).sort(function (a, b) { return (b.id === SUIT[x.key]) - (a.id === SUIT[x.key]); });
    var deck = jigDeck({chime: chimes.map(function (c) { return ['chime:' + c.file, c.name]; }), say: says.map(function (s) { return ['say:' + s.id, s.name]; }), own: S.sounds.map(function (s) { return ['lib:' + s.id, s.name]; })}, x.sound);
    put($('.detail .scroll'), (x.at === null ? '' : '<div class="sub">剩多少时提醒</div><div class="pick">' + [10, 15, 20, 30].map(function (n) {
      return '<button class="n ' + (n === x.at ? 'cur' : '') + '" data-do="sceneAt:' + n + '">' + n + '%</button>';
    }).join('') + '</div>') + grid('提示音，点一下选中并在车里放一遍。长按可以换、拿掉、排顺序', 'chime') + (deck.say.length ? grid('行车语', 'say') : '') + (deck.own.length ? grid('我的声音，长的只放前 20 秒', 'own') : ''));
    if (JIG.on) put($('.detail > .foot'), '<p class="tip">按住拖动换位置，左上角换一个，右上角拿掉。每个场景都照这样排</p>' + (Object.keys(C.deck).length ? btn('jigBack', '全部还原') : '') + btn('jigEnd', '完成', 'hi'));
    else if (!drag) put($('.detail > .foot'), btn('sceneTest:' + x.key, here ? '车里试一下' : '车外试一下', here ? 'hi' : 'go', here ? 'play' : 'horn')
      + (x.out === null ? '' : btn('sceneOut:' + (here ? 1 : 0), here ? '在车里响' : '在车外响'))
      + (x.loop === null ? '' : btn('sceneLoop:' + (x.loop ? 0 : 1), x.loop ? '一直响' : '只响一次')) + lvl('scene', '场景音量', C.level));
    if (V.scene.shown !== x.key) {   /* 换了场景：把正在用的那个声音滚到看得见的地方 */
      V.scene.shown = x.key;
      var cur = $('.pick .cur');
      if (cur) cur.scrollIntoView({block: 'center'}); else $('.detail .scroll').scrollTop = 0;
    }
  }
};
/** 车辆信号：现在读到什么、试车、最近认出了哪些动作、信号记忆库 */
function carPage() {
  var t = C.trial, n = BK ? bookCount(BK) : 0;
  if (!BK) pullBook();
  put($('.detail .top'), '<div><h1>车辆信号</h1><p>靠听车外系统的运行日志来判断。锁了车、屏幕黑了也一直在听，认出的动作记在下面，回来再看就行。</p></div>'
    + (t.on ? btn('trial:0', '结束试车 ' + clock(t.left), 'hi', 'stop') : btn('trial:1', '开始试车', 'hi', 'play')));
  put($('.detail .scroll'), (t.on ? '<p class="para big">' + svg('horn') + '去试吧：锁车、解锁，踩住刹车挂一下倒挡。认出一个就念一声「听到，锁车」，车里车外都听得到。</p>'
      + '<p class="para">做了没念的，回来点一下，好在日志里对时间：</p><div class="pick three">' + MARKS.map(function (m) { return '<button data-do="mark:' + m + '">' + m + '</button>'; }).join('') + '</div>'
    : '<p class="para">试车的一刻钟里，认出一个动作就念一声，不用看屏幕。同时把车外系统的日志存下来，没认出来的，把日志发给我们就能查。</p>')
    + '<div class="sub">现在</div><div class="now">' + C.now.map(function (x) { return '<div><div class="d">' + esc(x[0]) + '</div><div class="t cut">' + esc(x[1]) + '</div></div>'; }).join('') + '</div>'
    + '<div class="sub">最近认出的</div>' + (C.past.length ? C.past.map(function (p) { return '<div class="did"><span class="n">' + when(p.at) + ':' + two(new Date(p.at).getSeconds()) + '</span><b>' + esc(p.name) + '</b><span class="cut">' + esc(p.did) + '</span></div>'; }).join('')
      + '<div class="foot">' + btn('pastClear', '清掉这些记录') + '</div>' : '<p class="para">还没有认出过。锁一次车再回来看，这里应该会多出「锁车」和「解锁」。</p>')
    + line('信号记忆库', n ? '记着 ' + n + ' 条认准过的信号，以后认得出就自己用上' : '认准过的信号会记在这里，以后认得出就自己用上', btn('book', '看看'))
    + (S.ai ? line('不知道哪里不对', '让 AI 照着现在的情况和最近的记录看一遍', btn('mindHelp', '问问 AI')) : ''));
  put($('.detail > .foot'), '');
  if (V.scene.shown !== '') { V.scene.shown = ''; $('.detail .scroll').scrollTop = 0; }
}
function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? '刚刚' : m < 60 ? m + ' 分钟前' : m < 1440 ? Math.round(m / 60) + ' 小时前' : Math.round(m / 1440) + ' 天前'; }

/** 跟着声音做两遍动作，把真正的信号找出来。锁了车屏幕会黑，所以全程不用看屏幕。画什么、说什么在 learn.js 里 */
function learnSheet(topic) {
  learnSheet.topic = topic;
  learnSheet.fresh = false;
  sheet('识别' + LEARN[topic].name + '信号', function () {
    return learnView(C.learn, topic, {known: C.learned[topic], item: line, ai: S.ai, fresh: learnSheet.fresh, file: '刚才的记录都存下来了。总认不对的话，在「设置 → 车外喇叭 → 诊断」里把日志发到手机，拿给人分析。'});
  }, 500);
  sheetKind = 'learn';
  sheetTick = function () { api('scene').then(gotScene); };
}

/** 信号记忆库：认出来过的都在这里，哪些好使、哪些试过不对 */
var BK = null;
function pullBook(b) { return api('book', b).then(function (d) { if (d.ok) BK = d; if (tab === 'scene' && !pick) V.scene.paint(); if (sheetKind === 'book') sheetPaint(); return d; }); }
function bookSheet() {
  sheet('信号记忆库', function () {
    return '<p class="para">哪个信号就是锁车、挂挡，认准过的都记在这里，以后认得出就自己用上。用过「让 AI 挑」的、自己选的也在。手机里也存着一份，车机恢复出厂、换了车机，连上手机就能带回去。</p>'
      + (BK ? bookView(BK, line, '') : '<p class="para">正在读</p>');
  }, 1500, 'wide');
  sheetKind = 'book';
  sheetTick = function () { pullBook(); };
  pullBook();
}

/* ---------- 设置 ---------- */

/* U 设置页的全部；UP 软件更新，弹窗也要用 */
var U = null, UP = null, page = 'ball', NEW = '<em class="new">新</em>';
var PAGES = [['ball', '悬浮球', 'ball'], ['voice', '响度和音质', 'mic'], ['phone', '手机', 'phone'], ['horn', '车外喇叭', 'horn'], ['key', '方向盘按键', 'wheel'], ['look', '外观和背景', 'pic'], ['mind', 'AI 助手', 'chat'], ['gen', '通用', 'sun'], ['about', '致谢', 'heart']];

function pullSetup() {
  return api('setup').then(function (d) {
    U = d;
    UP = d.up;
    if (tab === 'setup') V.setup.paint();
    if (sheetPaint) sheetPaint();
    if (U.factory && U.factory.busy) setTimeout(pullSetup, 1500);
  });
}

V.setup = {
  open: function () {
    $('#view').innerHTML = '<div class="list tight"></div><section class="detail"><div class="top"></div><div class="scroll"></div><div class="foot"></div></section>';
    pullSetup();
  },
  timer: function () { pullSetup(); if (page === 'mind') mindPull(); },
  paint: function () {
    if (!U || !$('.detail')) return;
    put($('.list'), PAGES.map(function (p) {
      return '<button class="item ' + (p[0] === page ? 'cur' : '') + '" data-do="page:' + p[0] + '"><div class="ic">' + svg(p[2]) + '</div><div class="t">' + p[1] + '</div>' + (p[0] === 'gen' && S.news ? NEW : '') + '</button>';
    }).join(''));
    var mind = page === 'mind' && MD, on = mind && MD.on, run = on && MD.busy === 'ask';
    put($('.detail .top'), '<div><h1>' + PAGES.filter(function (p) { return p[0] === page; })[0][1] + '</h1>' + (on ? '<p class="cut">' + esc(mindName()) + '</p>' : '') + '</div>'
      + (on ? (MD.turns.length ? btn('mindClear', '清掉聊天') : '') + btn('mindSet', '设置') : ''));
    if (!drag) (page === 'mind' ? mindStick : put)($('.detail .scroll'), P[page]());
    put($('.detail > .foot'), on ? run ? btn('mindStop', '别说了', 'hi', 'stop') : btn('mindType', '问一句', 'hi', 'type') : mind ? btn('mindSet', '在车机上填', 'hi', 'edit') : '');
  }
};

/** 悬浮球长什么样，按实际的六成大小画 */
function ballView(b) {
  var d = ({s: 1.6, m: 2, l: 2.5}[b.size] || 2) * 0.62, q = S.quick, pic = b.pic ? 'background:url(' + b.pic + ') center/cover' : '';
  function disc(k, inner, st) { return '<div class="orb" style="width:' + d * k + 'rem;height:' + d * k + 'rem;' + (st || '') + '">' + inner + '</div>'; }
  var mic = disc(1, b.pic ? '' : svg('mic'), pic);
  function word(i, k) { return disc(k, '<span style="font-size:' + d * k * 0.23 + 'rem">' + esc(short(q[i] ? q[i].name : '空')) + '</span>'); }
  var h = b.form === 'duo' ? word(0, 0.72) + mic + word(1, 0.72)
    : b.form === 'card' ? mic + '<div class="four">' + [0, 1, 2, 3].map(function (i) { return '<span style="width:' + d * 0.92 + 'rem;height:' + d * 0.46 + 'rem;font-size:' + d * 0.17 + 'rem">' + esc(q[i] ? q[i].name : '空') + '</span>'; }).join('') + '</div>' : mic;
  return '<div class="orbs ' + b.form + '" style="opacity:' + b.op / 10 + '">' + h + '</div>';
}
/** 圆球里放不下太多字，四个字以上分两行 */
function short(n) { return n.length > 3 ? n.slice(0, Math.ceil(n.length / 2)) + '\n' + n.slice(Math.ceil(n.length / 2)) : n; }

var P = {
  ball: function () {
    var b = U.ball;
    return line('显示悬浮球', '退到桌面或别的软件时出现，按住就能喊话', sw('set.ball', b.on))
      + (b.on && !b.allowed ? line('还缺一个权限', '系统默认不让软件悬浮在别的画面上，要去允许一下', btn('overlay', '去允许', 'hi')) : '')
      + '<div class="tune"><div class="try">' + ballView(b) + '</div><div>' + seg('set.ball_form', b.form, [['one', '单个球'], ['duo', '带两句'], ['card', '卡片']])
      + seg('set.ball_sz', b.size, [['s', '小'], ['m', '中'], ['l', '大']]) + lvl('ball_op', '不用时的深浅', b.op) + '</div></div>'
      + (b.form === 'one' ? '' : line('旁边放哪几句', '就是首页的前' + (b.form === 'duo' ? '两' : '四') + '句，点一下就播', btn('goPick', '去挑')))
      + line('球面图片', b.pic ? '用的是自己的图片' : '默认是话筒图标', btn('ballPic', b.pic ? '换一张' : '选图片'))
      + line('点一下', '按住始终是喊话', seg('set.ball_tap', b.tap, [['open', '打开界面'], ['talk', '直接开麦']]))
      + line('双击', '不打开界面，直接放一段声音', btn('dbl', b.dbl_name || '不用'))
      + line('开机自动显示', '有的车机还要在「应用启动管理」里允许本软件自启动', sw('set.autostart', U.autostart));
  },
  voice: function () {
    return line('响度', '喇叭已经开到头了，这里是把声音压得更满。最响时听着更有力，自然时更像原声', seg('set.loud', String(U.loud), [['0', '自然'], ['1', '响亮'], ['2', '最响']]))
      + line('高清音质', U.hd.way ? '已打开，录音、行车语和音效都用高清播' : '录音、行车语和音效可以更清楚。要先在车上试一句', btn('hd', U.hd.way ? '已打开' : '试一试', U.hd.way ? '' : 'hi'))
      + line('喊话时降噪', '风噪、路噪大的时候打开；安静时关着声音更自然', sw('set.nr', U.nr))
      + line('声音加厚', '只对实时喊话起作用，让车外听起来不那么单薄', sw('set.vb', U.vb))
      + line('怎么喊最响', '「松手播出」最响：播的时候麦克风关着，不怕回声。「实时喊话」边听边放，关着车窗也能很响，开着窗就会自动收小，免得啸叫');
  },
  phone: function () {
    var p = U.phone;
    return line('让手机连进来', '手机连着车机热点或同一个 Wi-Fi 时，可以当话筒、改设置、传文件', sw('set.phone', p.on))
      + (p.on ? line('现在', p.peer ? esc(p.peer) + ' 连着' + (p.open ? '，麦克风常开' : '') : '没有手机连着', p.peer ? btn('phoneOp:kick', '断开') : '') : '')
      + line('装手机端', '扫码下载，和车机是同一版', btn('phone', '显示二维码', 'hi')) + line('用网页传声音', '不装手机端也能往车机传音效和歌', btn('phone:in', '显示二维码'))
      + p.list.map(function (x) { return line(esc(x.name), '允许过，会自动连上', btn('phoneOp:forget:' + x.id, '不再允许')); }).join('');
  },
  horn: function () {
    var ok = S.link === 'ok';
    return line(ok ? '已接通' : S.link ? '接不通' : '还没连过', ok ? '车外喇叭可以用' : S.link ? esc(S.link) : '点右边试一声', btn('horn', '车外响一声', 'hi', 'horn'))
      + line('提前叫醒喇叭', U.wake.ms ? '车外喇叭歇着时要先醒一下，醒之前放的就丢了，听着像开头被截掉。所以提前 ' + sec(U.wake.ms) + ' 秒叫醒它' : '没有提前叫醒。要是车外总听不到开头那一下，点右边量一量', btn('wake', U.wake.ms ? '提前 ' + sec(U.wake.ms) + ' 秒' : '没开'))
      + line('演练模式', '所有声音只在车里响，适合在小区里试功能', sw('mode', S.sandbox))
      + line('放歌和唱歌', S.music ? '已打开，在左边的「唱歌」里。放一会儿歇一会儿，音量别开到最大' : '车外同步放歌，还能跟着唱。长时间放可能损坏车外喇叭，所以平时关着', sw('music', S.music))
      + line('原车锁车提示音', '由车外系统自己放，这里关不掉，本软件会等它响完再响。只想听一种，就到「场景」里关掉锁车、解锁')
      + line('诊断', '有哪里不对时检查一遍，再把日志发到手机上给人看。只读取，不改车上任何东西', btn('diag', '开始检查'))
      + line('连接参数', '坦克 400 不用改。换了车型才需要', btn('link', '查看'))
      + (U.factory ? line('换回原厂锁车音文件', U.factory.msg || '旧版本换过车里的锁车音文件，这里换回原来的，下次启动车辆后生效', U.factory.busy ? '' : btn('restore', '换回')) : '');
  },
  key: function () {
    var how = U.vrkey_link === 'direct' ? '已接上，松手就停' : U.vrkey_link === 'online' ? '已接上（通过 USB 调试），松手就停'
      : U.vrkey_link === 'auth' ? '车机屏幕上有一个「允许 USB 调试」要点一下' : '收不到松手信号时，说完停 1.6 秒会自动结束';
    return line('长按语音键喊话', '按住方向盘上的语音键说话，松手结束。短按还是原来的语音助手', sw('set.vrkey', U.vrkey))
      + (U.vrkey ? line('状态', how) : '')
      + (U.vrkey && U.iccoa && U.vrkey_link !== 'direct' ? line('Carlink 也占着这个键', '长按时两个会一起出来。在系统的应用信息页里停用 Carlink 就好', btn('iccoa', '去停用')) : '')
      + line('怎么播', '和首页选的方式一样。首页选了录音试听时，方向盘键松手就直接播出去');
  },
  look: function () {
    var b = BG && BG.on ? BG : null, mine = b && !b.own;
    return line('深浅色', '自动会跟着车机的白天和夜间模式切换', seg('set.theme', S.theme, [['auto', '自动'], ['dark', '深色'], ['light', '浅色']]))
      + '<div class="paper">' + (b ? '<div class="crop" style="' + backSize(b, 6.6, 3.4) + '">' + backHtml(b, S.dark, GHOST.car) + '</div>' : '<div class="crop none">' + svg('pic') + '</div>')
      + '<div><div class="t">背景</div><div class="d">' + (mine ? esc(b.name) + (b.kind === 'vid' ? '，视频不放声音，循环播' : '') : (b ? '自带的，白天夜里各一张。也能' : '') + '换成自己的图片或短视频。先取景再用上，尺寸不合适也没关系') + '</div>'
      + '<div class="acts">' + btn('bgPick', mine ? '换一个' : '选图片或视频', 'hi', 'pic') + (mine ? btn('bgAgain', '调整') : '') + (b && b.own ? '' : btn('bgOff:own', '用自带的')) + (b ? btn('bgOff', '不用背景') : '') + '</div></div></div>'
      + line('手机里的也行', '手机端「设置 → 背景」里挑好、取好景，直接传到车机上');
  },
  mind: function () {
    if (!MD) { mindPull(); return '<p class="para">正在读</p>'; }
    if (!MD.on) return mindIntro() + '<p class="para">密钥很长，在手机上填更方便：手机端「设置 → AI 助手」里填好，点「送过去」，这边就能用。</p>' + mindShare();
    return MD.turns.length || MD.busy === 'ask' ? mindTalk() : mindQuick() + mindShare() + mindNote();
  },
  gen: function () {
    var u = UP;
    return line('版本 ' + esc(U.version), u.ver ? '有新版 ' + esc(u.ver) + (u.fell ? '，换上以后没起来，已经退回来了' : u.skip ? '，不再提醒' : '') : u.at ? '已经是最新，' + ago(u.at) + '查过' : '新版发布在 GitHub，车机连着网就能查',
      btn('update', u.ver ? '更新' : '检查更新', S.news ? 'hi' : ''))
      + line('允许别的软件触发', '自动化软件发广播 com.car.talk.PLAY，带上 name（声音的名字）就播到车外，带上 scene（belt 安全带、low 低电量）就响那个场景音', sw('set.ext_play', U.ext_play))
      + line('恢复默认设置', '录音、音效、配对过的手机都会留着', btn('reset', '恢复'))
      + (U.tell ? line('上报问题', '哪里不对，选一下，连同运行记录一起发给作者', btn('bug', '上报')) : '')
      + line('完全退出', '声音马上停，悬浮球、场景音、手机连接都不再工作，软件不留在后台', btn('quit', '退出'))
      + line('紧急恢复原厂', '乱响、卡住、怎么都停不下来时用。车回到没装本软件的样子，录音都留着', btn('quit:factory', '恢复'));
  },
  about: function () {
    return '<div class="gifts"><div><img src="thanks.png"><div><h2>谢谢支持</h2><p>觉得好用，想请作者喝杯咖啡，就用微信扫一扫。完全自愿，给不给都一样用，功能没有区别。</p></div></div>'
      + '<div><img class="px" src="issues.png"><div><h2>提意见、报问题</h2><p>手机扫一扫就打开，点「New issue」写下来。哪里不好用、想加什么，都欢迎。</p></div></div></div>'
      + line('车外喊话 ' + esc(U.version), '坦克 400 Hi4-T 自用版，代码公开在 github.com/shimmerjordan/car-megaphone')
      + '<div class="sub" style="margin-top:.3rem">这个版本站在这些项目上</div>'
      + line('car-outward-speaker（CarTalk 原版）', '作者 yonah0704，MIT 许可。车外喇叭怎么接通、怎么放出声音，车机上怎么在线更新，都是从它学来的，本项目就是在它的代码上改的<br>github.com/yonah0704/car-outward-speaker')
      + line('车外喊话 Pro', '行车语、悬浮卡片、手势和高清播放的思路参考了它的功能。代码、图片和声音都是另外做的，没有用它的')
      + line('Kokoro-82M v1.1 中文版、sherpa-onnx', '行车语的男声女声用它们合成，均为 Apache 2.0 许可，中文音色数据来自 LongMaoData')
      + line('QNX Neutrino 官方文档', '车外那套系统的播放、取文件命令怎么用，以它为准')
      + line('思源黑体、Barlow Condensed', '界面字体，均为 SIL Open Font License 1.1')
      + line('自带的趣味提示音', '来自网上流传的片段，版权归原作者。只适合自己车上用，别拿去商用')
      + line('使用提醒', '车外喇叭声音不小。居民区、学校、医院附近和夜间请少用，行驶中请让乘客操作');
  }
};

/** 选一段声音：行车语和自己的都能选 */
function dblSheet() {
  sheet('双击悬浮球放哪一段', function () {
    function grid(title, list) {
      return '<div class="sub">' + title + '</div><div class="pick">' + list.map(function (o) {
        return '<button class="cut ' + (o[0] === U.ball.dbl ? 'cur' : '') + '" data-do="setDbl:' + o[0] + '">' + esc(o[1]) + '</button>';
      }).join('') + '</div>';
    }
    return '<div class="pick"><button class="' + (U.ball.dbl ? '' : 'cur') + '" data-do="setDbl:">不用</button></div>'
      + grid('行车语', SAY.list.filter(function (s) { return s.group; }).map(function (s) { return ['say:' + s.id, s.name]; }))
      + (S.sounds.length ? grid('我的声音', S.sounds.map(function (x) { return ['lib:' + x.id, x.name]; })) : '');
  });
  if (!SAY.list.length) pullSay().then(function () { if (sheetPaint) sheetPaint(); });
}

function sec(ms) { return String(Math.round(ms / 10) / 100); }
/** 车外喇叭歇着时要先醒，醒之前放的听不见：提前多久叫醒它，可以自己选，也可以量 */
function wakeSheet() {
  sheet('提前叫醒喇叭', function () {
    var w = U.wake, a = [0, 600, 1000, 1500];
    if (w.step) return '<h1 class="ver">' + esc(w.step) + '</h1><p class="para">车外会响两三声沙沙声，先别说话，大约半分钟。</p><div class="foot">' + btn('wakeOp:stop', '不量了') + '</div>';
    if (a.indexOf(w.ms) < 0) a.push(w.ms);
    a.sort(function (x, y) { return x - y; });
    return '<p class="para">车外喇叭安静一会儿就歇着了，再放声音要先醒过来，醒之前放的都听不见。提前放一小段几乎听不到的低音把它叫醒，开头就不会丢，只是会晚这么久才响。</p>'
      + '<div class="pick" style="grid-template-columns:repeat(' + a.length + ',1fr)">' + a.map(function (n) { return '<button class="' + (n === w.ms ? 'cur' : '') + '" data-do="wakeMs:' + n + '">' + (n ? '提前 ' + sec(n) + ' 秒' : '不提前') + '</button>'; }).join('') + '</div>'
      + '<div class="foot" style="align-items:center"><p class="para" style="flex:2.4;margin:0">' + (w.said ? '量过了：' + esc(w.said) + '。' : '不知道选多少，就让软件自己量：找个安静的地方，车窗开一条缝，点右边。') + '</p>' + btn('wakeOp:start', w.said ? '再量一次' : '量一量', 'hi', 'mic') + '</div>';
  }, 700);
  sheetTick = pullSetup;
}

/* ---- 背景 ---- */

/* 现在用着的背景，没读到是 null；ED 正在取景的 */
var BG = null, bgSeq = -1, ED = null;
function pullBack() { return api('bg').then(function (d) { BG = d.bg; if (tab === 'setup' && page === 'look') V.setup.paint(); }); }

/** 挑一个：U 盘和车机里的图片、短视频 */
function bgSheet() {
  var got = null, busy = '', asked = false;
  sheet('选图片或视频', function () {
    if (!S.store) return '<p class="para">还没允许本软件读取存储，看不到图片和视频。</p><div class="foot">' + btn('perm', '去允许', 'hi') + '</div>';
    if (!asked) { asked = true; api('bg/list').then(function (d) { got = d.list || []; if (sheetKind === 'bg') sheetPaint(); }); }
    if (busy) return '<h1 class="ver">正在收拾</h1><p class="para">' + esc(busy) + '。图片一两秒，视频要久一点。</p>';
    return !got ? '<p class="para">正在找</p>' : !got.length ? '<p class="para">U 盘和车机的 Download、Pictures 里没有图片和视频。也可以用手机端直接传：手机的「设置 → 背景」。</p>'
      : '<div class="shots">' + got.map(function (f) { return '<button data-do="bgTake:' + esc(f.path) + '"><img src="' + f.thumb + '"><span class="cut">' + (f.vid ? '视频 ' : '') + esc(f.name) + '</span></button>'; }).join('') + '</div>';
  }, 0, 'wide');
  sheetKind = 'bg';
  bgSheet.take = function (path) {
    if (busy) return;
    busy = path.replace(/.*\//, '');
    sheetPaint();
    api('bg/pick', {path: path}).then(function (d) { busy = ''; if (sheetKind !== 'bg') return; if (d.ok) bgEdit(d.bg, true); else sheetPaint(); });
  };
}

/** 取景。fresh = 刚挑的，点「用这个」才换上；不然是调现在这个 */
function bgEdit(b, fresh) {
  var html = '<div class="edit"><div class="crop" style="' + backSize(b, 15.8, 7) + '">' + backHtml(b, S.dark, GHOST.car) + '</div><div class="ctl"><div class="how"></div>' + lvl('bg_z', '大小', 0) + '<div class="rest"></div>'
    + lvl('bg_show', '背景亮度', b.show) + '<div class="foot">' + (fresh ? btn('bgPick', '换一个') : btn('close', '不改了')) + btn('bgUse', fresh ? '用这个' : '保存', 'hi') + '</div></div></div>';
  sheet(fresh ? '取景' : '调整背景', function () { return html; }, 0, 'wide');
  sheetKind = 'bgedit';
  ED = backEdit($('#sheet .crop'), b, S.dark, function () {
    var el = $('[data-lvl=bg_z]'), gap = backGap(b);
    $('i', el).style.width = ED.at() * 100 + '%';
    $('b', el).textContent = Math.round(b.z * 100) + '%';
    put($('.how'), seg('bgFit', Math.abs(b.z - 1) < 0.004 ? '1' : Math.abs(b.z - ED.least) < 0.004 ? '0' : '', [['1', '铺满'], ['0', '完整显示']]));
    put($('.rest'), gap ? seg('bgFill', b.fill, [['soft', '模糊填边'], ['color', '纯色填边'], ['stretch', '拉伸']]) + (b.fill === 'color' ? '<div class="inks">' + [''].concat(INKS).map(function (c) {
      return '<button class="' + (c === b.color ? 'cur' : '') + '" data-do="bgInk:' + c + '" style="background:' + (c || b.auto) + '">' + (c ? '' : '自动') + '</button>'; }).join('') + '</div>' : '')
      : '<p class="para">拖动画面换位置，两根手指张开、捏合改大小。</p>');
  });
  ED.fresh = fresh;
  ED.draw();
}

/** 高清音质：先放一句，听到了才打开 */
var hdStep = 0;
function hdSheet() {
  hdStep = 0;
  sheet('高清音质', function () {
    if (U.hd.way) return '<p class="para">现在录音、行车语和音效都用高清播。实时喊话为了跟得上嘴，仍然是普通音质。</p><div class="foot">' + btn('hdOp:off', '换回普通音质') + btn('hdOp:again', '放一句听听', 'hi', 'horn') + '</div>';
    if (!U.hd.can) return '<p class="para">车外喇叭还没接通，或者车外系统不支持自己取文件，暂时用不了高清。先到「车外喇叭」里点「车外响一声」，响了再回来试。</p>';
    if (hdStep === 3) return '<p class="para">两种方式都没有声音，说明这台车放不了高清。继续用普通音质就好，响度设置照样有效。</p><div class="foot">' + btn('close', '知道了', 'hi') + '</div>';
    if (hdStep) return '<p class="para">第 ' + hdStep + ' 种方式。车外说话了吗？要到车外或者开着车窗听。</p>'
      + '<div class="foot">' + btn('hdOp:no', '没有声音') + btn('hdOp:play', '再放一次') + btn('hdOp:yes', '听清了，打开高清', 'hi') + '</div>';
    return '<p class="para">平时送给车外的是电话音质。高清带的细节多得多，字音更清楚，听着也更响。</p><p class="para">这台车能不能放高清，要听了才知道：先放一句普通的，再放一句高清的，听到了再打开。</p>'
      + '<div class="foot">' + btn('hdOp:plain', '放一句普通的', '', 'horn') + btn('hdOp:play', '放一句高清的', 'hi', 'horn') + '</div>';
  });
}

/** 放歌、唱歌会伤喇叭：说清楚，再点一次才打开 */
function musicSheet() {
  sheet('打开放歌和唱歌？', function () {
    return '<p class="para big">' + svg('warn') + '车外喇叭是放提示音用的，不是音响。长时间放歌、唱歌会让它一直发热，有损坏的风险。</p>'
      + '<p class="para">一定要用的话，放一会儿歇一会儿，音量别开到最大。</p>'
      + '<div class="foot">' + btn('close', '先不打开', 'hi') + btn('musicOn', '我知道风险，打开') + '</div>';
  });
}

function diagSheet() {
  var d = null;
  sheet('诊断', function () {
    var p = S.phone.peer;
    return d ? '<div class="foot" style="margin:0 0 .3rem;align-items:center"><p class="para" style="flex:3">' + (p ? '把这份结果和最近几天的运行记录一起发到「' + esc(p) + '」。里面没有录音和密钥。' : '连上手机端以后，在这里点一下，或者在手机的「设置」里，就能把日志取到手机上。')
      + (d.file ? '这份结果也存在 ' + esc(d.file) : '') + '</p>' + (p ? btn('logs', '发到手机', 'hi', 'phone') : '') + (S.ai ? btn('mindHelp', '问问 AI', p ? '' : 'hi') : '') + '</div><pre class="diag">' + esc(d.text) + '</pre>'
      : '<p class="para">正在检查，大约要十秒。只读取，不改车上任何东西。</p>';
  });
  api('diag').then(function (r) { d = r; if (sheetPaint) sheetPaint(); });
}

/** 上报问题：选一个最像的就发，车机上不用打字。想多说几句，在手机端报 */
var WHAT = ['停不下来', '不该响的响了', '该响的没响', '车外没声音', '连不上', '装不上、更新不了', '卡住、闪退', '别的'], bug = null;
function bugSheet() {
  bug = {};
  sheet('上报问题', function () {
    if (bug.no) return '<h1 class="ver">编号 ' + esc(bug.no) + '</h1><p class="para">发给作者了。想追问进展，把编号告诉作者就行。</p><div class="foot">' + btn('close', '知道了', 'hi') + '</div>';
    if (bug.bad) return '<p class="para">没发出去：' + esc(bug.bad) + '。</p><p class="para">车机上不了网的话，用手机端报：手机的「设置 → 上报问题」。</p><div class="foot">' + btn('close', '不发了') + btn('bugGo:' + bug.i, '再试一次', 'hi') + '</div>';
    if (bug.i) return '<p class="para">正在检查、打包，再发给作者，大约要二十秒。只读取，不改车上任何东西。</p>';
    return '<p class="para">点最像的那个，就连同最近几天的运行记录一起发给作者。里面有设备名称、局域网地址、传过的文件名和最近点过什么，没有录音，没有配对钥匙。想多说几句，在手机端报。</p><div class="pick">'
      + WHAT.map(function (t, i) { return '<button data-do="bugGo:' + i + '">' + t + '</button>'; }).join('') + '</div>';
  });
}

/**
 * 软件更新。ask = 打开软件时自己弹出来的：只占右边，左边的喊话键照样能按。
 * 关掉就是「忽略」，下次打开再问。
 */
function updateSheet(ask) {
  function got(d) { UP = d.up; if (sheetPaint) sheetPaint(); if (tab === 'setup') V.setup.paint(); }
  sheet('软件更新', function () {
    var u = UP, st = u.state, name = '<h1 class="ver">', end = '</h1>', notes = u.notes ? '<div class="notes">' + esc(u.notes) + '</div>' : '';
    function foot(h) { return '<div class="foot">' + h + '</div>'; }
    if (st === 'check') return '<p class="para">正在问 GitHub 有没有新版</p>';
    if (st === 'get') return name + '正在下载 ' + esc(u.ver) + end + '<div class="prog"><i style="width:' + (u.done / u.size * 100).toFixed(1) + '%"></i></div><p class="para">' + mb(u.done) + ' / ' + mb(u.size) + '。断了会接着下，关掉这一页也会接着下。</p>'
      + foot(btn('up:cancel', '不下了'));
    if (st === 'swap') return name + esc(u.ver) + ' 准备好了' + end + (S.talk.on || S.now || S.song || S.inside || S.rec.state !== 'idle'
      ? '<p class="para">等手上这件事做完，软件会自己重新打开，打开就是新版。</p>' + foot(btn('up:now', '不等了，马上换', 'hi')) : '<p class="para">马上重新打开。</p>');
    if (st === 'bad') return '<p class="para">' + esc(u.why) + '。</p><p class="para">车机上不了 GitHub 的话，可以用手机端下好传过来：手机的「设置 → 软件更新」。</p>' + foot(btn(u.ver ? 'up:go' : 'up:check', '再试一次', 'hi'));
    if (st === 'ready' && u.sys) return name + esc(u.ver) + ' 下好了，要安装一次' + end + notes + '<p class="para">这一版软件自己换不了，要走车机的安装画面，设置和声音都会留着。车机不让装的话，就存到 Download，再用沙发管家装。</p>'
      + foot(btn('up:install', '安装', 'hi') + btn('up:keep', '存到 Download'));
    if (u.fell) return name + esc(u.ver) + ' 换上以后没起来' + end + '<p class="para">已经退回 ' + esc(u.now) + '，声音和设置都在。可以再试一次，也可以等下一版。</p>' + foot(btn('up:go', '再试一次'));
    if (u.ver) return name + '有新版 ' + esc(u.ver) + end + '<p class="para">现在是 ' + esc(u.now) + '。更新后软件会自己重新打开，设置和声音都留着。' + (u.skip ? '这一版点过「忽略此版本」，不会再弹出来问。' : '') + '</p>' + notes
      + foot(btn('up:go', '更新', 'hi', 'down') + (ask ? btn('close', '忽略') : '') + (u.skip ? '' : btn('up:skip', '忽略此版本')));
    return name + esc(u.now) + ' 已经是最新' + end + '<p class="para">' + (u.at ? ago(u.at) + '查过。' : '') + '每次打开软件都会查一次。只向 GitHub 问版本号，不上传任何东西。</p>' + foot(btn('up:check', '再查一次'));
  }, 600);
  sheetTick = function () { api('update').then(got); };
  sheetKind = 'update';
  if (ask) {
    if (tab === 'talk') $('#mask').className = 'show half';
    sheetAt = Date.now();
    onClose = function () { api('update', {op: 'later'}); };
  } else if (!UP.ver && UP.state === '') Do.up('check');
}
/** 下好了、但要人点安装：手上没事就翻到那一页 */
window.showUpdate = function () { wantUp = true; popUp(); };

/** 有新版要问，等手上没事了再弹 */
var wantUp = false, sheetAt = 0, touchAt = 0;
function popUp() {
  if (!S || !wantUp && !S.ask || sheetPaint || press || drag || S.talk.on || S.now || S.rec.state === 'rec' || Date.now() - touchAt < 1200) return;
  var ask = !wantUp;
  wantUp = false;
  api('update').then(function (d) { UP = d.up; if (!sheetPaint) updateSheet(ask); });
}

function resetSheet() {
  sheet('恢复默认设置', function () {
    return '<p class="para">音量、响度、悬浮球、场景音的开关和选的声音、首页的句子都回到刚装好的样子。录音、音效、传进来的歌、信号记忆库、AI 助手的设置和配对过的手机都留着。</p>'
      + '<div class="foot">' + btn('close', '不恢复') + btn('resetGo', '恢复默认', 'hi') + '</div>';
  });
}

/** 完全退出；factory = 紧急恢复原厂。点了以后车机那边自己收拾，收拾完整个软件就没了，这一页也跟着关掉 */
var leaving = false;
function quitSheet(factory) {
  leaving = false;
  sheet(factory ? '紧急恢复原厂' : '完全退出', function () {
    if (leaving) return '<h1 class="ver">' + (factory ? '正在恢复' : '正在退出') + '</h1><p class="para">声音已经停了。收拾好放在车外系统里的文件，软件就自己关掉，最多' + (factory ? '一分钟' : '十几秒') + '。</p>';
    return factory ? '<p class="para">声音马上停，自动响的全部关掉，放在车外系统里的文件清掉，旧版本换过的原厂锁车音换回去，然后软件退出，开机也不再自己运行。车机自己的设置不动。</p>'
        + '<p class="para">录音、音效、配对过的手机都留着，别的设置回到刚装好的样子。以后打开软件就能接着用，场景音和悬浮球要自己一个个打开。</p><div class="foot">' + btn('close', '先不恢复') + btn('quitGo:factory', '紧急恢复', 'hi') + '</div>'
      : '<p class="para">声音马上停，悬浮球、场景音、手机连接、方向盘按键都不再工作，放在车外系统里的文件也清掉。录音和设置都留着，打开软件就能接着用。</p>'
        + '<p class="para">车机下次开机还会照常自己运行。不想让它运行，就点右边那个，以后要亲手打开才会再出来。</p><div class="foot">' + btn('close', '不退出') + btn('quitGo:', '退出', 'hi') + btn('quitGo:never', '退出，开机也不运行') + '</div>';
  });
}

function picSheet() {
  var got = null;
  sheet('球面图片', function () {
    if (!S.store) return '<p class="para">还没允许本软件读取存储，看不到图片。</p><div class="foot">' + btn('perm', '去允许', 'hi') + '</div>';
    return '<p class="para">会裁成圆形。手机端的「文件」里也能直接发一张过来。</p>' + (U.ball.pic ? line('用着自己的图片', '', btn('usePic:', '换回话筒图标')) : '')
      + (!got ? '<p class="para">正在找</p>' : got.length ? got.map(function (f) { return line(esc(f.name), esc(f.dir), btn('usePic:' + f.path, '用这张')); }).join('')
        : '<p class="para">U 盘和车机的 Download、Pictures 里没有图片。</p>');
  });
  api('files', {pic: true}).then(function (d) { got = d.pics || []; if (sheetPaint) sheetPaint(); });
}

/** 有手机第一次连进来：两边数字一样才允许 */
function askSheet() {
  sheet('有手机想连进来', function () {
    var a = S.phone.ask;
    if (!a) return '';
    return '<div class="ask"><div class="n">' + esc(a.code) + '</div><div><p>「' + esc(a.name) + '」想连接这台车。</p><p class="sub">看一眼手机，上面的数字和这里一样再允许。允许以后它能喊话、改设置、传文件，下次自动连上。</p></div></div>'
      + '<div class="foot">' + btn('phoneOp:deny', '不允许') + btn('phoneOp:allow', '数字一样，允许', 'hi') + '</div>';
  });
  sheetKind = 'ask';
}

var probe = null;
function linkSheet() {
  probe = null;
  sheet('连接参数', function () {
    var c = U.channel, STATE = {root: '可以用', need_password: '要密码', login_refused: '拒绝登录', tcp_only: '不是车外系统', error: '出错'};
    return '<p class="para">车外喇叭由仪表那套系统控制，软件通过车内网络连过去。默认参数适合坦克 400。</p><div class="form">'
      + [['host', '地址', c.host], ['port', '端口', c.port], ['user', '用户名', c.user], ['pass', '密码', '', c.has_pass ? '已保存，不改就留空' : '没有'], ['device', '声卡', c.device], ['share_dir', '共享目录', c.share_dir]].map(function (f) {
        return '<label>' + f[1] + '<input class="field" id="f_' + f[0] + '" value="' + esc(f[2]) + '" placeholder="' + (f[3] || '') + '"></label>';
      }).join('') + '</div>'
      + (probe === 'run' ? '<p class="para" style="margin-top:.2rem">正在车内网络里找，大约半分钟</p>'
        : probe ? (probe.length ? probe.map(function (r) { return line(esc(r.host), STATE[r.state] || esc(r.state), r.state === 'root' ? btn('useHost:' + r.host, '用它', 'hi') : ''); }).join('') : '<p class="para" style="margin-top:.2rem">没有找到能连的地址</p>') : '')
      + '<div class="foot">' + btn('linkReset', '恢复默认') + btn('linkProbe', '自动找') + btn('linkSave', '保存', 'hi') + '</div>';
  });
}

/* ---------- 添加音频的几个弹层 ---------- */

function ttsSheet() {
  sheet('打字转语音', function () {
    return '<input class="field" id="ttsText" maxlength="80" placeholder="想让车外说什么，最多 80 个字">'
      + '<div class="foot">' + btn('ttsGo:car', '车里听', '', 'play') + btn('ttsGo:save', '存到行车语', '', 'star') + btn('ttsGo:play', '播给车外', 'go', 'horn') + '</div>';
  });
  $('#ttsText').focus();
}

var up = null;
/** 扫码。how = in 是往车机传声音；不然是装手机端、拿手机当话筒 */
function phoneSheet(how) {
  up = null;
  how = how === 'in';
  function pull(b) { api('upload', b && b.next ? {on: true, next: true} : {on: true}).then(function (d) { if (up && d.got > up.got) refresh(); up = d; if (sheetPaint) sheetPaint(); }); }
  phoneSheet.next = function () { pull({next: true}); };
  var none = '<p>车机现在没有热点，也没连 Wi-Fi。先打开车机热点，再让手机连上。</p>';
  function code(img) { return img ? '<img src="' + img + '">' : '<div class="hole"></div>'; }
  function where() { return '<div class="n">' + esc(up.url.replace('http://', '')) + '</div>' + (up.ways > 1 ? btn('phoneNext', '打不开，换个地址') : ''); }
  sheet(how ? '手机传入' : '手机当话筒', function () {
    if (!up) return '<p class="para">正在打开</p>';
    var p = S.phone;
    return (how ? '<div class="qr">' + code(up.qr) + '<div>' + (up.url ? '<p>手机连上车机的热点（或同一个 Wi-Fi），扫码打开网页，就能把音效和歌传进来。</p>' + where() : none) + '</div></div>'
      : '<p class="para">安卓手机扫码装手机端 <b>' + esc(up.ver) + '</b>，和车机是同一版。微信扫完下载不了的话，点右上角的 ··· 选「在浏览器打开」。</p><div class="qrs"><div class="qr">' + code(up.get)
        + '<div><div class="t">手机连着车机的热点</div>' + (up.url ? '<p>或者连着同一个 Wi-Fi。不用流量。</p>' + where() : none) + '</div></div><div class="qr">' + code(up.web)
        + '<div><div class="t">没连热点</div><p>用手机自己的网，从 GitHub 下载，会慢一些。</p></div></div></div>')
      + (how ? line('网页传文件一直开着', up.got ? '收到 ' + up.got + ' 个，最近一个是「' + esc(up.last) + '」' : '关掉这一页也能继续传。连上热点的人都能打开，用完最好关掉', sw('keepUp', up.keep))
        : line(p.peer ? esc(p.peer) + ' 已连上' : p.on ? '装好后打开它，会自己找到这台车' : '还没允许手机连进来',
          p.peer ? (p.open ? '麦克风常开着，手机那边随时能说话' : '手机那边按住就能说话') : p.on ? '手机和车机要在同一个热点或 Wi-Fi 里。第一次连，要在这里点一下允许' : '', p.peer ? btn('phoneOp:kick', '断开') : p.on ? '' : btn('set.phone:1', '允许', 'hi')));
  }, 1500, how ? '' : 'big');
  sheetTick = pull;
  onClose = function () { if (up && !up.keep) api('upload', {on: false}); refresh(); if (tab === 'song') pullSong(true); };
  pull();
}

function filesSheet() {
  var got = null, asked = false;
  sheet('U 盘和本地文件', function () {
    if (!S.store) return '<p class="para">还没允许本软件读取存储，看不到 U 盘和车机里的文件。</p><div class="foot">' + btn('perm', '去允许', 'hi') + '</div>';
    if (!asked) {
      asked = true;
      api('files').then(function (d) { got = {usb: d.usb || [], local: d.local || []}; if (sheetPaint) sheetPaint(); });
    }
    if (!got) return '<p class="para">正在找</p>';
    function part(title, list) {
      return list.length ? '<div class="sub" style="margin-top:.2rem">' + title + '</div>' + list.map(function (f) {
        return line(esc(f.name), esc(f.dir) + '，' + (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.ceil(f.size / 1024) + ' KB'), btn('import:' + f.path, '导入'));
      }).join('') : '';
    }
    return part('U 盘', got.usb) + part('车机本地', got.local) || '<p class="para">没有找到音频文件。插上 U 盘，或者把文件放进车机的 Download、Music 目录。</p>';
  });
}

function itemSheet(id) {
  var x = S.sounds.filter(function (s) { return s.id === id; })[0], sure = false;
  if (!x) return;
  sheet('改名、删除', function () {
    return '<input class="field" id="newName" maxlength="30" value="' + esc(x.name) + '">'
      + '<div class="foot">' + (sure ? btn('keep', '不删了') + btn('del:' + id, '确定删除', 'hi')
        : btn('listen:lib:' + id, '车里听', '', 'play') + btn('del:' + id, '删除') + btn('rename:' + id, '保存名字', 'hi')) + '</div>';
  });
  itemSheet.sure = function (v) { var was = sure, name = $('#newName').value; sure = v; sheetPaint(); $('#newName').value = name; return was; };
}

function alignSheet() {
  sheet('人声对齐', function () {
    return '<p class="para">' + (M.aligned ? '已经自动量过车里喇叭和麦克风的延迟，一般不用再调。' : '放着歌开麦唱几句，会自动量出延迟并对齐。')
      + '如果车外听到的人声还是比歌慢，就往「早一点」调。</p>'
      + '<div class="foot" style="align-items:center">' + btn('alignBy:-20', '早一点') + '<div class="n" style="flex:1;text-align:center;font-size:.9rem">' + (M.align > 0 ? '+' : '') + M.align + '<span style="font-size:.4rem"> 毫秒</span></div>' + btn('alignBy:20', '晚一点') + '</div>';
  });
}

// ------------------------------------------------------------------ 点击

var Do = {
  close: closeSheet,
  stop: function () { api('stop').then(refresh); if (tab === 'song') pullSong(false); },
  perm: function () { api('permission'); },
  mode: function (v) {
    if (v.length > 1) return api('shout_mode', {mode: v}).then(refresh);
    return api('settings', {mode: v === '1' ? 'sandbox' : 'qnx'}).then(refresh);
  },
  fx: function (v) { api('fx', {mode: +v}).then(refresh); },
  fxs: fxSheet,
  recListen: function () { api('rec/preview').then(refresh); },
  recSend: function () { api('rec/send').then(refresh); },
  recRedo: function () { api('rec/discard').then(refresh); },
  recSave: function () { api('rec/save').then(function (d) { if (d.ok) toast('已存到「声音 → 行车语 → 我的」：' + d.name); refresh(); }); },
  drop: function () { api('talk/stop', {drop: true}).then(refresh); },

  takes: takesSheet,
  take: function (id) { tk = id; sheetPaint(); },
  takeOut: function () { api('play', {ref: 'take:' + theTake().id}).then(refresh); },
  takeSave: function () { api('takes/save', {id: theTake().id}).then(function (d) { if (d.ok) toast('存好了，在「声音 → 行车语 → 我的」：' + d.name); refresh().then(pullTakes); }); },
  takeHome: function (ref) { if (quickRefs().indexOf(ref) >= 0) toast('已经在首页了'); else if (pickHome(ref) !== false) toast('放到首页了'); },
  takeDrop: function () { api('takes/drop', {id: theTake().id}).then(function () { tk = ''; pullTakes(); refresh(); }); },

  say: function (ref) {
    if (edit === 'home') return pickHome(ref);
    if (edit === 'manage') return itemSheet(ref.slice(4));
    if (S.now && S.now.id === ref) return Do.stopSound();
    api('play', {ref: ref, loop: tab === 'sound' && kind === 'sfx' && loop}).then(refresh);
  },
  stopSound: function () { api('stop', {sound: true}).then(refresh); },
  loop: function (v) { loop = v === '1'; V.sound.paint(); },
  kind: function (v) { kind = v; if (edit === 'manage') edit = ''; V.sound.paint(); $('.grid').scrollTop = 0; },
  edit: function (v) { edit = v; V.sound.paint(); },
  goPick: function () { if (JIG.on) return jigAdd(); go('sound'); kind = 'say'; edit = 'home'; V.sound.paint(); },
  goRec: function () { api('shout_mode', {mode: 'rec'}).then(function () { go('talk'); refresh(); toast('录完点「存起来」，就会出现在行车语里'); }); },
  builtins: function () { api('sound/builtins').then(refresh); },
  tts: ttsSheet, phone: phoneSheet, phoneNext: function () { phoneSheet.next(); }, files: filesSheet,
  ttsGo: function (act) {
    var t = $('#ttsText').value.trim();
    if (!t) return toast('先打几个字');
    $('#ttsText').blur();
    api('tts', {text: t, act: act}).then(function (d) { if (d.ok && act === 'save') toast('已存到「行车语 → 我的」：' + d.name); refresh(); });
  },
  listen: function (ref) { api('listen', {ref: ref}); },
  keep: function () { itemSheet.sure(false); },
  del: function (id) { if (itemSheet.sure(true)) api('sound/delete', {id: id}).then(function () { closeSheet(); refresh(); }); },
  rename: function (id) { api('sound/rename', {id: id, name: $('#newName').value}).then(function () { closeSheet(); refresh(); }); },
  'import': function (path) { api('import', {path: path}).then(function (d) { if (d.ok) toast('已导入：' + d.name); refresh(); }); },
  keepUp: function (v) { api('upload', {on: true, keep: v === '1'}).then(function (d) { up = d; sheetPaint(); }); },
  phoneOp: function (v) {
    var i = v.indexOf(':'), op = i < 0 ? v : v.slice(0, i);
    api('phone', {op: op, id: i < 0 ? '' : v.slice(i + 1)}).then(function () { if (sheetKind === 'ask') closeSheet(); refresh(); if (tab === 'setup') pullSetup(); });
  },

  music: function (v) { if (v === '1') musicSheet(); else api('settings', {music_on: false}).then(refresh); },
  musicOn: function () { api('settings', {music_on: true, sure: true}).then(function (d) { closeSheet(); if (d.ok) toast('打开了，在左边的「唱歌」里'); refresh(); }); },
  song: function (d) { api('music/step', {d: +d}).then(function () { pullSong(false); }); },
  songToggle: function () { api('music/toggle').then(function () { setTimeout(function () { pullSong(false); }, 150); }); },
  pickSong: function (id) { api(M.track && M.track.id === id ? 'music/toggle' : 'music/play', {id: id}).then(function () { setTimeout(function () { pullSong(false); }, 150); }); },
  scan: function () { api('music/scan').then(function () { pullSong(false); }); },
  sing: function () { api(S.talk.on ? 'talk/stop' : 'talk/start', {sing: true}).then(refresh); },
  align: alignSheet,
  alignBy: function (d) { api('music/align', {ms: M.align + +d}).then(function () { return pullSong(false); }).then(function () { sheetPaint && sheetPaint(); }); },

  scene: function (k) { pick = k; if (!k) jigEnd(); V.scene.paint(); },
  jigSwap: jigSwap, jigDrop: jigDrop, jigTake: jigTake, jigBack: jigBack, jigEnd: jigEnd,
  trial: function (v) { api('scene/trial', {on: v === '1'}).then(gotScene); },
  mark: function (m) { api('scene/trial', {mark: m}).then(gotScene); toast('记下了：' + m); },
  pastClear: function () { api('scene/trial', {clear: true}).then(gotScene); },
  sceneSound: function (ref) {
    api('scene/set', {key: pick, sound: ref}).then(gotScene);
    api('listen', {ref: ref === 'default' ? 'default:' + pick : ref});
  },
  sceneTest: function (k) { api('scene/test', {key: k}); },
  sceneOut: function (v) { api('scene/set', {key: pick, out: v === '1'}).then(gotScene); },
  sceneAt: function (v) { api('scene/set', {key: 'low', at: +v}).then(gotScene); },
  sceneLoop: function (v) { api('scene/set', {key: pick, loop: v === '1'}).then(gotScene); },
  learn: learnSheet,
  learnOp: function (op) {
    var t = learnSheet.topic, b = {op: op, topic: t};
    if (op === 'again') { if (LEARN[t].number) { learnSheet.fresh = true; return sheetPaint(); } b.op = 'start'; }
    else if (op === 'start' && LEARN[t].number) { b.n = +$('#lowNow').value; if (!(b.n >= 1 && b.n <= 100)) return toast('填仪表上写的电量，1 到 100'); $('#lowNow').blur(); }
    api('scene/learn', b).then(function (d) { learnSheet.fresh = false; gotScene(d); });
  },
  learnUse: function (i) { var again = LEARN[learnSheet.topic].again; api('scene/learn', {op: 'use', index: +i}).then(function (d) { closeSheet(); gotScene(d); toast('好了，' + again); }); },
  book: bookSheet,
  bookOp: function (v) { pullBook(bookAsk(BK, v)).then(function () { api('scene').then(gotScene); }); },

  page: function (p) { page = p; V.setup.paint(); $('.detail .scroll').scrollTop = p === 'mind' && MD && MD.turns.length ? 1e6 : 0; },
  wake: wakeSheet,
  wakeMs: function (ms) { api('wake', {op: 'set', ms: +ms}).then(pullSetup); },
  wakeOp: function (op) { api('wake', {op: op}).then(pullSetup); },
  bgPick: bgSheet,
  bgTake: function (path) { bgSheet.take(path); },
  bgAgain: function () { api('bg').then(function (d) { if (d.bg.on) bgEdit(d.bg, false); }); },
  bgOff: function (own) { api('bg/clear', {own: own === 'own'}).then(refresh); },
  bgFit: function (v) { ED.zoom(v === '1' ? 1 : ED.least); },
  bgFill: function (v) { ED.b.fill = v; ED.draw(); },
  bgInk: function (c) { ED.b.color = c; ED.draw(); },
  bgUse: function () { api('bg/set', backGeo(ED.b, ED.fresh)).then(function (d) { if (!d.ok) return; closeSheet(); toast('背景换好了'); refresh(); }); },
  overlay: function () { api('overlay/grant'); },
  dbl: dblSheet,
  setDbl: function (id) { api('settings', {ball_dbl: id}).then(function () { closeSheet(); pullSetup(); }); },
  horn: function () { api('channel/test').then(refresh); },
  hd: hdSheet, diag: diagSheet, bug: bugSheet,
  bugGo: function (i) {
    var mine = bug = {i: i};
    sheetPaint();
    api('report', {what: WHAT[i]}).then(function (d) { mine.no = d.no; mine.bad = d.ok ? '' : d.error || '车机没有回应'; if (bug === mine && sheetPaint) sheetPaint(); });
  },
  reset: resetSheet, quit: function (how) { quitSheet(how === 'factory'); }, ballPic: picSheet, update: function () { updateSheet(); },
  up: function (op) {
    if (op === 'skip') { toast(UP.ver + ' 不再提醒，想更新时到「设置 → 通用」'); closeSheet(); }
    api('update', {op: op}).then(function (d) {
      if (op === 'keep' && d.ok) toast('已存到 ' + d.file);
      if (op === 'skip') refresh();
      if (d.up) UP = d.up;
      if (sheetPaint) sheetPaint();
    });
  },
  logs: function () { api('logs').then(function () { closeSheet(); toast('手机正在取，大约要二十秒'); }); },
  hdOp: function (op) {
    if (op === 'plain') return api('hd', {way: 0});
    if (op === 'again') return api('hd', {way: U.hd.way});
    if (op === 'play') { hdStep = hdStep || 1; sheetPaint(); return api('hd', {way: hdStep}); }
    if (op === 'no') { hdStep++; sheetPaint(); if (hdStep < 3) api('hd', {way: hdStep}); return; }
    api('hd', {way: op === 'yes' ? hdStep : 0, set: true}).then(function () { closeSheet(); toast(op === 'yes' ? '高清音质已打开' : '已换回普通音质'); pullSetup(); });
  },
  resetGo: function () { api('reset').then(function () { closeSheet(); toast('已恢复默认设置'); refresh(); pullSetup(); pullSay(); }); },
  quitGo: function (how) { leaving = true; sheetPaint(); api('quit', {factory: how === 'factory', never: how === 'never'}); },
  usePic: function (path) { api('ball_pic', {path: path}).then(function (d) { if (d.ok) { closeSheet(); pullSetup(); } }); },
  link: linkSheet,
  linkSave: function () {
    var b = {};
    ['host', 'user', 'device', 'share_dir', 'pass'].forEach(function (k) { var v = $('#f_' + k).value.trim(); if (v || k !== 'pass') b[k] = v; });
    b.port = +$('#f_port').value || 23;
    api('channel/set', b).then(function (d) { if (d.ok) { closeSheet(); toast('已保存'); pullSetup(); } });
  },
  linkReset: function () { api('channel/reset').then(function () { closeSheet(); toast('已恢复默认'); pullSetup(); }); },
  linkProbe: function () { probe = 'run'; sheetPaint(); api('channel/probe').then(function (d) { probe = d.results || []; if (sheetPaint) sheetPaint(); }); },
  useHost: function (h) { $('#f_host').value = h; },
  iccoa: function () { api('iccoa/open'); },
  restore: function () { api('factory/restore').then(pullSetup); },

  mindType: function () {
    sheet('问 AI', function () { return '<input class="field" id="askText" maxlength="300" enterkeyhint="send" placeholder="比如：锁车怎么不响"><div class="foot">' + btn('mindSend', '问', 'hi') + '</div>'; });
    $('#askText').focus();
  },
  mindSend: function () { var t = $('#askText').value.trim(); if (!t) return toast('先打几个字'); closeSheet(); mindAsk(t); },
  mindHelp: function () { closeSheet(); mindAsk(QUICK[7][1]); }
};
Object.assign(Do, MindDo);

/* ---- AI 助手，车机这一头。共用的在 mind.js ---- */

var MIND_THERE = ['phone', '手机'], MIND_SMALL = '', mindItem = line;
function mindApi(b) { return api('mind', b); }
function mindShow() { if (tab === 'setup' && page === 'mind') V.setup.paint(); }
function mindSee() { page = 'mind'; if (tab !== 'setup') go('setup'); else V.setup.paint(); }
function mindPages() { var o = {}; PAGES.forEach(function (p) { if (p[0] !== 'mind') o[p[0]] = p[1]; }); return o; }
/* 车机上没有浏览器，只能告诉他地址 */
function mindKey(s) { return '<p class="para">密钥到 ' + s.key.replace('https://', '') + ' 申请。字很长，在手机上填好再送过来更方便。</p>'; }
/** AI 能建议的操作，点了才做。返回 true = 改了一项设置，要说一声 */
var HELP = {
  page: function (p) { go('setup'); Do.page(p); },
  scene: function (k) { pick = k; go('scene'); },
  on: function (k) { pick = k; api('scene/set', {key: k, on: true}).then(gotScene); return true; },
  learn: function (t) { api('scene').then(function (d) { gotScene(d); learnSheet(t); }); },
  sig: function () { pick = ''; go('scene'); },
  trial: function () { pick = ''; go('scene'); Do.trial('1'); },
  way: function (v) { Do.mode(v); return true; },
  loud: function (v) { act('set.loud', v); return true; },
  talk: function (v) { api('volume', {talk: +v}).then(refresh); return true; },
  sfx: function (v) { api('volume', {sfx: +v}).then(refresh); return true; },
  sceneVol: function (v) { api('scene/set', {level: +v}).then(gotScene); return true; },
  sandbox: function (v) { Do.mode(v); return true; },
  nr: function (v) { act('set.nr', v); return true; },
  test: function () { Do.horn(); },
  wake: function () { page = 'horn'; go('setup'); pullSetup().then(wakeSheet); },
  logs: diagSheet,
  report: function () { bugSheet(); },
  update: function () { updateSheet(); }
};

function act(name, arg) {
  var dot = name.indexOf('.');
  if (dot < 0) return Do[name](arg);
  var kind = name.slice(0, dot), key = name.slice(dot + 1), b = {};
  if (kind === 'sceneOn') { pick = key; return api('scene/set', {key: key, on: arg === '1'}).then(gotScene); }
  /* 设置项：开关传 0/1，分段传文字 */
  b[key] = key === 'loud' ? +arg : arg === '0' ? false : arg === '1' ? true : arg;
  api('settings', b).then(function () { refresh(); if (key === 'say_who') pullSay(); if (tab === 'setup') pullSetup(); });
}

/** 首页放哪几句：点一下排到最后，再点一下拿掉 */
function pickHome(ref) {
  var a = quickRefs(), i = a.indexOf(ref);
  if (i >= 0) a.splice(i, 1);
  else if (a.length >= JIG_MOST) { toast('首页最多放 ' + JIG_MOST + ' 个，先拿掉一个'); return false; }
  else a.push(ref);
  api('settings', {quick: a.join(',')}).then(refresh);
}

document.addEventListener('click', function (e) {
  /* 刚弹出来的那一下，多半是本来要点别的 */
  if (Date.now() - sheetAt < 600 && e.target.closest('#mask')) return;
  if (e.target.id === 'mask') { closeSheet(); return; }
  var el = e.target.closest('[data-tab]');
  if (el) { go(el.dataset.tab); return; }
  if (e.target.closest('#stop.live')) { Do.stop(); return; }
  if (jigEats(e.target)) return;
  el = e.target.closest('[data-do]');
  if (!el) return;
  var s = el.dataset['do'], i = s.indexOf(':');
  if (i < 0) act(s); else act(s.slice(0, i), s.slice(i + 1));
});

/* 键盘上的「完成」只收起键盘，要不要播、存哪里由按钮决定 */
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
/* 打不开的图，只留一块底色，不露出浏览器的碎图标记 */
document.addEventListener('error', function (e) { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

// ------------------------------------------------------------------ 按住、拖动

var drag = null, press = 0, latched = false, away = false;

function slide(e) {
  var r = drag.el.getBoundingClientRect(), v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  if (drag.bar) { drag.v = v; return; }
  if (drag.key === 'bg_z') return ED.slide(v);
  v = Math.round(v * 10);
  if (v === drag.v) return;
  drag.v = v;
  $('i', drag.el).style.width = v * 10 + '%';
  $('b', drag.el).textContent = v;
  var k = drag.key, b = {};
  if (k === 'level') { M.level = v; api('music/level', {v: v}); }
  else if (k === 'scene') { C.level = v; api('scene/set', {level: v}); }
  else if (k === 'bg_show') { ED.b.show = Math.max(1, v); ED.draw(); }
  else if (k === 'ball_op') { U.ball.op = Math.max(3, v); api('settings', {ball_op: U.ball.op}); $('.orbs').style.opacity = U.ball.op / 10; }
  else { S.vol[k] = v; b[k] = v; api('volume', b); }
}

/** 什么时候碰的，按触摸自己记的时间算。页面一忙，轮到它处理时已经晚了，点一下会被当成按住 */
function stamp(e) { return e.timeStamp || performance.now(); }
document.addEventListener('pointerdown', function (e) {
  touchAt = Date.now();
  var el = e.target.closest('.lvl') || e.target.closest('.bar');
  if (el) {
    drag = {el: el, key: el.dataset.lvl, bar: !el.dataset.lvl, v: -1, id: e.pointerId};
    slide(e);
    return;
  }
  if (e.target.id !== 'stage' || press) return;
  var s = stageState(), rec = S.shout_mode === 'rec';
  if (s === 'ready' || (rec && s === 'take')) return;
  if (S.talk.on && S.talk.src !== 'phone') { api('talk/stop').then(refresh); return; }
  if (s === 'rec') { latched = false; api('rec/stop').then(refresh); return; }
  press = stamp(e);
  latched = away = false;
  e.target.setPointerCapture(e.pointerId);
  wave.length = 0;
  api(rec ? 'rec/start' : 'talk/start').then(function (d) { if (!d.ok) press = 0; refresh(); });
});
/** 松手播出时，手指滑出这一块再松手 = 不播了 */
document.addEventListener('pointermove', function (e) {
  if (drag && drag.id === e.pointerId) { slide(e); return; }
  if (!press || !S.talk.deferred) return;
  var out = e.clientX > $('#stage').getBoundingClientRect().right;
  if (out !== away) { away = out; paint(); }
});

function release(e) {
  if (drag && drag.id === e.pointerId) {
    var d = drag;
    drag = null;
    if (d.bar && M) { M.pos = d.v * M.dur; mAt = Date.now(); api('music/seek', {ms: Math.round(M.pos)}); }
    paint();
    return;
  }
  if (!press) return;
  /* 按得很短 = 点一下：麦克风留着，再点一下才关 */
  var quick = stamp(e) - press < 300 && e.type === 'pointerup', rec = S.shout_mode === 'rec';
  press = 0;
  if (away) { away = false; Do.drop(); return; }
  if (quick) { latched = true; if (!rec) api('talk/start', {latch: true}).then(refresh); else refresh(); }
  else api(rec ? 'rec/stop' : 'talk/stop').then(refresh);
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);

/* 长按排一排（jig.js）要用的 */
JIG.api = function (path, b) { return api(path, b).then(path === 'settings' ? refresh : gotScene); };
JIG.load = function () { return Promise.all([pullSay(), api('scene').then(gotScene)]); };
JIG.now = function () { return C.list.filter(function (s) { return s.key === pick; })[0]; };

// ------------------------------------------------------------------ 主循环

var noticeSeq = -1, recErr = '', asked = '';

function refresh() {
  return api('state').then(function (s) {
    s.at = Date.now();
    S = jigFresh(s, 'quick');
    document.body.className = (s.dark ? 'dark' : 'light') + (s.bg.on ? ' pic' : '');
    if (s.bg.seq !== bgSeq) { bgSeq = s.bg.seq; pullBack(); }
    if (noticeSeq >= 0 && s.notice.seq !== noticeSeq) toast(s.notice.text, s.notice.warn);
    noticeSeq = s.notice.seq;
    if (s.rec.error && s.rec.error !== recErr) toast(s.rec.error);
    recErr = s.rec.error;
    paint();
    if (sheetPaint) sheetPaint();
    var a = s.phone.ask;
    if (a && a.id !== asked) { asked = a.id; askSheet(); }
    if (!a && sheetKind === 'ask') closeSheet();
    popUp();
  });
}
window.refresh = refresh;

function paint() {
  if (tab === 'song' && !S.music) return go('talk');      // 在手机上关掉了
  var names = {talk: ['喊话', 'mic'], sound: ['声音', 'sound'], song: ['唱歌', 'song'], scene: ['场景', 'scene'], setup: ['设置', 'setup']};
  Object.keys(names).forEach(function (k) {
    var b = $('[data-tab=' + k + ']');
    b.className = k === tab ? 'cur' : '';
    b.hidden = k === 'song' && !S.music;
    put(b, svg(names[k][1]) + names[k][0] + (k === 'setup' && S.news ? NEW : ''));
  });
  /* 只要车外有声音，左下角这一块就是橙色的「停止」，在哪一页都一样 */
  var t = S.talk, what = t.on ? t.deferred ? '正在录' : t.kind === 'sing' ? '正在唱歌' : t.src === 'phone' ? '手机在说话' : '正在喊话' : S.now ? S.now.label : S.song ? '正在放歌' : S.inside, st = $('#stop');
  st.className = !what ? '' : S.sandbox || t.deferred || !(t.on || S.now || S.song) ? 'live dry' : 'live';
  put(st, what ? svg('stop') + '<div class="b">' + (t.deferred ? '不播了' : '停止') + '</div><div class="cut">' + esc(what) + '</div>'
    : S.sandbox ? '演练模式<br>车外不会响' : S.link === 'ok' ? '车外喇叭<br>已接通' : S.link ? '车外喇叭<br>接不通' : '');
  V[tab].paint();
}

function go(t) {
  if (sheetKind === 'update') closeSheet();
  jigEnd();
  tab = t;
  edit = '';
  V[t].open();
  paint();
}

setInterval(function () { if (!document.hidden && V[tab].timer) V[tab].timer(); }, 1000);
setInterval(function () { if (!document.hidden) refresh(); }, 4000);

var sig = '';
function frame() {
  var moving = false;
  try {
    var r = H.live(seq).split('|'), n = +r[0];
    if (r[1]) wave.push.apply(wave, r[1].split(',').map(Number));
    if (wave.length > 600) wave.splice(0, wave.length - 500);
    seq = n;
    if (r[2] !== sig) { sig = r[2]; refresh(); }
    if (S && V[tab].draw) V[tab].draw();
    moving = drag || (parseInt(sig, 10) & (1 | 4 | 16 | 32 | 256)) || (tab === 'song' && S && S.song);
  } catch (e) { console.log('frame: ' + e.stack); }
  if (moving && !document.hidden) requestAnimationFrame(frame);
  else setTimeout(frame, document.hidden ? 1000 : 90);
}

addEventListener('resize', function () { fit(); if (S) paint(); });
document.body.className = (/dark=0/.test(location.search) ? 'light' : 'dark') + (/bg=1/.test(location.search) ? ' pic' : '');
V.talk.open();
/* 画出来了就说一声：刚换上的新版要靠这一声知道自己没问题 */
refresh().then(function () { frame(); return api('update', {op: 'shown'}); }).then(refresh);
