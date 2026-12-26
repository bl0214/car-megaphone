'use strict';
/*
 * 界面逻辑。原生那头是 TalkHost.java：
 *   CarTalkHost.call(json)  发请求，立刻有结果的直接返回，慢的稍后回调 __carTalkResolve
 *   CarTalkHost.live(序号)  取实时音波，顺带一个状态签名；签名一变就来拉完整状态
 */
var H = window.CarTalkHost, S = null, tab = 'talk';

// ------------------------------------------------------------------ 小工具

function $(s, el) { return (el || document).querySelector(s); }
function put(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }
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
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { $('#toast').className = ''; }, 2200 + text.length * 90);
}

var ICON = {
  mic: 'M12 1.500a3.600 3.600 0 0 0-3.600 3.600v5.800a3.600 3.600 0 0 0 7.200 0V5.100A3.600 3.600 0 0 0 12 1.500zM4.900 10.400h2.200a4.900 4.900 0 0 0 9.800 0h2.200a7.100 7.100 0 0 1-6 7v2.500h3v2.200H7.900v-2.200h3v-2.500a7.100 7.100 0 0 1-6-7z',
  sound: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13.500 13l7.500 4-7.500 4z',
  song: 'M9 4.200L20.500 2v13.700a3.400 3.400 0 1 1-2.500-3.300V6.700l-6.500 1.250v9.700A3.400 3.400 0 1 1 9 14.400z',
  scene: 'M1 12.200l2.100-.700 2-4.100A2.600 2.600 0 0 1 7.400 6h5.700c.800 0 1.500.300 2 .900l3.700 4.200 2.700.800c.900.200 1.500 1 1.500 1.900v3.200h-2.300a2.900 2.900 0 0 0-5.700 0H8.900a2.900 2.900 0 0 0-5.700 0H1zM6.900 8.100l-1.500 3H10v-3.400H7.600c-.300 0-.600.100-.700.400zM11.800 7.700v3.400h4.300l-2.700-3.100a1 1 0 0 0-.800-.300zM6.050 15.700a1.900 1.900 0 1 1 0 3.800 1.900 1.900 0 0 1 0-3.800zM17.850 15.700a1.900 1.900 0 1 1 0 3.800 1.900 1.900 0 0 1 0-3.800z',
  setup: 'M3 5h9v2.400H3zM18 5h3v2.400h-3zM13.500 3h3v6.400h-3zM3 11h3v2.400H3zM12 11h9v2.400h-9zM7.500 9h3v6.400h-3zM3 17h9v2.400H3zM18 17h3v2.400h-3zM13.500 15h3v6.400h-3z',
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
  door: 'M5 2h14v20H5zM7.500 4.500v7h9v-7zM14 13.700h2.500V16H14z',
  turn: 'M10.500 4v5H21v6H10.500v5L2.500 12z',
  ball: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12z',
  sun: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.500v15a7.500 7.500 0 0 1 0-15z',
  horn: 'M3 8.500h4.500L16 3v18l-8.500-5.500H3zM18 8.200a5 5 0 0 1 0 7.600zM18 3.500a9.500 9.500 0 0 1 0 17v-2.400a7.300 7.300 0 0 0 0-12.200z',
  wheel: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 2.400a8.100 8.100 0 0 1 7.700 5.600l-5.200.5a3.300 3.300 0 0 0-5 0l-5.200-.5A8.100 8.100 0 0 1 12 3.900zM3.900 12l5 .900a3.300 3.300 0 0 0 1.900 2.300v4.800A8.100 8.100 0 0 1 3.900 12zm9.300 8v-4.800a3.300 3.300 0 0 0 1.900-2.300l5-.900a8.100 8.100 0 0 1-6.900 8z',
  info: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM10.700 6h2.600v2.600h-2.600zM10.700 10.500h2.600V18h-2.600z'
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
function line(t, d, ctl) {
  return '<div class="line"><div><div class="t">' + t + '</div>' + (d ? '<div class="d">' + d + '</div>' : '') + '</div>' + (ctl || '') + '</div>';
}

// ------------------------------------------------------------------ 弹层

var sheetPaint = null, sheetTimer = 0;
/** paint 返回内容；弹层开着时每次刷新都会重画。every = 每隔多少毫秒自己刷一次 */
function sheet(title, paint, every) {
  closeSheet();
  $('#sheet').innerHTML = '<header><h2>' + esc(title) + '</h2><button class="x" data-do="close">' + svg('x') + '</button></header><div class="body"></div>';
  $('#mask').className = 'show';
  sheetPaint = function () { put($('#sheet .body'), paint()); };
  sheetPaint();
  if ($('#sheet input')) $('#mask').className = 'show type';      // 要打字的靠上放，按钮不会被键盘挡住
  if (every) sheetTimer = setInterval(function () { sheetTick(); }, every);
}
var sheetTick = function () { };
function closeSheet() {
  if (!sheetPaint) return false;
  sheetPaint = null;
  clearInterval(sheetTimer);
  sheetTick = function () { };
  $('#mask').className = '';
  if (document.activeElement) document.activeElement.blur();
  if (onClose) { var f = onClose; onClose = null; f(); }
  return true;
}
var onClose = null;
window.goBack = function () { return closeSheet(); };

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

function stageState() {
  if (S.talk.on) return S.sandbox ? 'dry' : S.talk.started ? 'air' : 'wait';
  if (S.shout_mode !== 'rec') return 'idle';
  if (S.rec.state === 'rec') return 'rec';
  if (S.now && S.now.kind === 'take') return S.sandbox ? 'dry' : 'take';
  return S.rec.state === 'ready' ? 'ready' : 'recidle';
}

V.talk = {
  open: function () {
    $('#view').innerHTML = '<div id="stage"><i class="ink"></i>' + WV + '<div class="key">' + svg('mic') + '</div><div class="txt"></div><div class="clock n"></div><div class="more"></div></div>'
      + '<aside class="side"><div class="mode"></div><div class="vol"></div><div class="lab">声音效果</div><div class="fx fill"></div></aside>';
  },
  paint: function () {
    var st = $('#stage'), s = stageState(), stopHint = S.talk.kind === 'hold' ? '松手结束' : '点一下结束';
    var T = {
      idle: ['按住说话', '松手就停。点一下可以一直开着，再点一下关'],
      wait: ['请讲', '已经在录了，车外马上响，先说的也不会丢'],
      air: ['车外正在响', stopHint + (S.talk.kind === 'latch' ? '，25 秒没人说话会自己关' : '')],
      dry: ['演练中', '只在车里响。' + (S.talk.on ? stopHint : '点「停止」结束')],
      recidle: ['按住录音', '车外听不到。录完先在车里听，满意了再播出去'],
      rec: ['正在录音', '车外听不到。' + (latched ? '点一下结束' : '松手结束')],
      ready: ['录好了', '右边可以换声音效果再听'],
      take: ['车外正在响', '播完自动停']
    }[s];
    if (st.dataset.s !== s) { st.dataset.s = s; V.talk.ink = getComputedStyle(st).color; }
    put($('.txt', st), '<h1>' + T[0] + '</h1><p>' + T[1] + '</p>');
    put($('.more', st), s === 'ready' ? '<div class="acts">' + btn('recListen', S.rec.preview ? '停' : '听一遍', '', S.rec.preview ? 'stop' : 'play')
      + btn('recSend', '播给车外', 'go', 'horn') + btn('recRedo', '重录', '', 'mic') + btn('recSave', '存成音效', '', 'sound') + '</div>'
      : s === 'take' ? '<div class="acts">' + btn('stop', '停止', 'hi', 'stop') + '</div>'
      : !S.mic ? '<div class="perm">' + btn('perm', '麦克风没有授权，点这里去允许', 'hi') + '</div>' : '');
    put($('.mode'), seg('mode', S.shout_mode, [['live', '实时喊话'], ['rec', '录音试听']]));
    if (!drag) put($('.vol'), lvl('talk', '喊话音量', S.vol.talk));
    put($('.fx'), '<div class="opts">' + FX.map(function (x, i) {
      return '<button class="' + (i ? '' : 'wide ') + (x[0] === S.fx ? 'cur' : '') + '" data-do="fx:' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>');
  },
  draw: function () {
    var c = $('#stage .wv'), s = $('#stage').dataset.s, k = $('#stage .clock');
    if (!c || !s) return;
    if (s === 'idle' || s === 'recidle') { drawFlat(c, css('--s3'), 1.7); put(k, ''); }
    else if (s === 'ready') {
      var at = S.rec.preview ? (S.rec.preview_ms + since()) / S.rec.dur : -1;
      drawTake(c, S.rec.outline, at, V.talk.ink, css('--s3'));
      put(k, span(S.rec.dur));
    } else if (s === 'take' || (s === 'dry' && !S.talk.on)) {
      var ms = S.now && S.now.sounding ? S.now.ms + since() : 0;
      if (S.rec.outline) drawTake(c, S.rec.outline, S.now ? ms / S.now.dur : 1, V.talk.ink, s === 'take' ? css('--airS') : css('--s3'));
      put(k, S.now ? span(Math.max(0, S.now.dur - ms)) : '');
    } else {
      drawLive(c, s === 'wait' ? css('--air') : V.talk.ink);
      put(k, clock((S.talk.on ? S.talk.ms : S.rec.ms) + since()));
    }
  }
};

/* ---------- 音效 ---------- */

var manage = false;

V.sound = {
  open: function () {
    manage = false;
    $('#view').innerHTML = '<div class="scroll grid"></div><aside class="side"></aside>';
  },
  paint: function () {
    put($('.grid'), S.sounds.length ? '<div class="tiles">' + S.sounds.map(function (x) {
      var on = !manage && S.now && S.now.id === x.id;
      return '<button class="tile ' + (on ? 'play' : '') + '" data-do="tile:' + x.id + '">' + (on ? '<i></i>' : '')
        + '<div class="b">' + esc(x.name) + '</div><div class="n">' + (on && S.now.loop ? '循环' : span(x.dur)) + '</div>'
        + (manage ? '<svg class="ico" viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + ICON.edit + '"/></svg>' : tinyWave(x.wave)) + '</button>';
    }).join('') + '</div>' : '<div class="empty"><div class="b">还没有音效</div>从右边添加，或者先用自带的几个' + btn('builtins', '放入自带音效') + '</div>');
    put($('.side'), '<div class="adds">' + [['goRec', '录一段', 'mic'], ['tts', '打字播报', 'type'], ['phone', '手机传入', 'phone'], ['files', 'U 盘导入', 'usb']].map(function (x) {
      return '<button data-do="' + x[0] + '">' + svg(x[2]) + x[1] + '</button>';
    }).join('') + '</div><div class="grow"></div>'
      + '<div class="line" style="border:0"><div><div class="t">循环播放</div><div class="d">一直响，再点一下停</div></div>' + sw('loop', loop) + '</div>'
      + lvl('sfx', '音效音量', S.vol.sfx)
      + btn('manage', manage ? '完成' : '改名、删除', manage ? 'hi' : ''));
  },
  draw: function () {
    var i = $('.tile.play i');
    if (i && S.now) i.style.width = (S.now.sounding ? Math.min(100, ((S.now.ms + since()) % (S.now.dur + (S.now.loop ? 800 : 0))) / S.now.dur * 100) : 0) + '%';
  }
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
    put($('.songs header'), btn('phone', '手机传歌', '', 'phone') + btn('scan', M.scanning ? '正在找' : '重新找歌'));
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

var C = null, chimes = [], pick = 'lock';
var GLYPH = {lock: svg('lock'), unlock: svg('unlock'), reverse: 'R', drive: 'D', park: 'P', charge: svg('charge'), door: svg('door'), turn: svg('turn')};

function gotScene(d) {
  if (!d.scene) return;
  C = d.scene;
  chimes = d.chimes;
  if (tab === 'scene') V.scene.paint();
  if (sheetPaint) sheetPaint();
}

V.scene = {
  open: function () {
    $('#view').innerHTML = '<div class="list"></div><section class="detail"><div class="top"></div><div class="scroll"></div><div class="foot"></div></section>';
    V.scene.shown = '';
    api('scene').then(gotScene);
  },
  timer: function () { api('scene').then(gotScene); },
  paint: function () {
    if (!C || !$('.detail')) return;
    var x = C.list.filter(function (s) { return s.key === pick; })[0] || C.list[0];
    put($('.list'), C.list.map(function (s) {
      return '<div class="item ' + (s === x ? 'cur' : '') + '" data-do="scene:' + s.key + '"><div class="ic">' + GLYPH[s.key] + '</div><div style="flex:1"><div class="t">' + s.name
        + '</div><div class="d cut">' + (s.on ? esc(s.sound_name) : '关着') + '</div></div>' + sw('sceneOn.' + s.key, s.on) + '</div>';
    }).join(''));
    var last = C.last_key === x.key && C.last_note ? '上次：' + C.last_note + '（' + ago(C.last_at) + '）' : '';
    put($('.detail .top'), '<div><h1>' + x.name + '</h1><p>' + x.when + '。' + esc(x.sig_text) + '</p><p>' + esc(last) + '</p></div>'
      + (x.key === 'lock' || x.key === 'unlock' ? btn('learn', C.learned ? '重新识别锁车信号' : '识别锁车信号', x.sig === 'ok' ? '' : 'hi') : ''));
    function grid(title, list) {
      return '<div class="sub">' + title + '</div><div class="pick">' + list.map(function (o) {
        return '<button class="cut ' + (o[0] === x.sound ? 'cur' : '') + '" data-do="sceneSound:' + esc(o[0]) + '">' + esc(o[1]) + '</button>';
      }).join('') + '</div>';
    }
    put($('.detail .scroll'), grid('我的音效，点一下选中并在车里放一遍', S.sounds.map(function (s) { return ['lib:' + s.id, s.name]; }))
      + grid('自带提示音', [['default', '默认提示音']].concat(chimes.map(function (c) { return ['chime:' + c.file, c.name]; }))));
    if (!drag) put($('.detail .foot'), btn('sceneTest:' + x.key, '车外试一下', 'go', 'horn')
      + (x.loop === null ? '' : btn('sceneLoop:' + (x.loop ? 0 : 1), x.loop ? '一直响' : '只响一次')) + lvl('scene', '场景音量', C.level));
    if (V.scene.shown !== x.key) {   /* 换了场景：把正在用的那个声音滚到看得见的地方 */
      V.scene.shown = x.key;
      var cur = $('.pick .cur');
      if (cur) cur.scrollIntoView({block: 'center'}); else $('.detail .scroll').scrollTop = 0;
    }
  }
};
function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? '刚刚' : m < 60 ? m + ' 分钟前' : m < 1440 ? Math.round(m / 60) + ' 小时前' : Math.round(m / 1440) + ' 天前'; }

/** 让人锁一次车，把锁车信号找出来 */
function learnSheet() {
  sheet('识别锁车信号', function () {
    var L = C.learn;
    if (L.state === 'run') {
      return '<ol class="steps"><li>下车，关好所有车门</li><li>锁车，等十秒</li><li>解锁上车，点「完成」</li></ol>'
        + '<p class="para">正在记录，已经 ' + clock(L.ms) + '，看到 ' + L.count + ' 次变化。中控熄屏也会继续记。</p>'
        + '<div class="foot">' + btn('learnOp:cancel', '取消') + btn('learnOp:finish', '完成', 'hi') + '</div>';
    }
    if (L.state === 'done') {
      return (L.items.length ? '<p class="para">下面这些在锁车和解锁时都变了，排在前面的可能性最大。选一个，再锁一次车试试；不对就回来换下一个。</p>'
        + L.items.map(function (i, n) { return line(esc(i.label), esc(i.detail), btn('learnUse:' + n, '用这个', n ? '' : 'hi')); }).join('')
        : '<p class="para">这次没看到会随锁车变化的信号，场景音会继续按“停车断电后中控熄屏”来判断。</p>')
        + (L.file ? '<p class="para">完整记录存在 ' + esc(L.file) + '，都不对的话可以把它拷出来再分析。</p>' : '')
        + '<div class="foot">' + btn('learnOp:start', '再录一次') + '</div>';
    }
    return '<p class="para">车机不一定把车门锁的状态告诉第三方软件。这里会把锁车前后所有读得到的变化记下来，从里面找出真正的锁车信号，以后就按它触发。只读取，不改车上任何设置。</p>'
      + '<ol class="steps"><li>点「开始」，下车关好车门</li><li>锁车，等十秒</li><li>解锁上车，回到这里点「完成」</li></ol>'
      + '<div class="foot">' + (C.learned ? btn('learnOp:clear', '不用已识别的信号') : '') + btn('learnOp:start', '开始', 'hi') + '</div>';
  }, 1000);
  sheetTick = function () { api('scene').then(gotScene); };
}

/* ---------- 设置 ---------- */

var U = null, page = 'ball';
var PAGES = [['ball', '悬浮球', 'ball'], ['look', '通用', 'sun'], ['horn', '车外喇叭', 'horn'], ['key', '方向盘按键', 'wheel'], ['about', '关于', 'info']];

function pullSetup() {
  return api('setup').then(function (d) {
    U = d;
    if (tab === 'setup') V.setup.paint();
    if (sheetPaint) sheetPaint();
    if (U.factory && U.factory.busy) setTimeout(pullSetup, 1500);
  });
}

V.setup = {
  open: function () {
    $('#view').innerHTML = '<div class="list"></div><section class="detail"><div class="top"></div><div class="scroll"></div></section>';
    pullSetup();
  },
  timer: function () { pullSetup(); },
  paint: function () {
    if (!U || !$('.detail')) return;
    put($('.list'), PAGES.map(function (p) {
      return '<button class="item ' + (p[0] === page ? 'cur' : '') + '" data-do="page:' + p[0] + '"><div class="ic">' + svg(p[2]) + '</div><div class="t">' + p[1] + '</div></button>';
    }).join(''));
    put($('.detail .top'), '<div><h1>' + PAGES.filter(function (p) { return p[0] === page; })[0][1] + '</h1></div>');
    put($('.detail .scroll'), P[page]());
  }
};

var P = {
  ball: function () {
    var b = U.ball, dbl = S.sounds.filter(function (x) { return x.id === b.dbl; })[0], d = {s: 1.6, m: 2, l: 2.5}[b.size] || 2;
    return line('显示悬浮球', '退到桌面或别的软件时出现，按住就能喊话', sw('set.ball', b.on))
      + (b.on && !b.allowed ? line('还缺一个权限', '系统默认不让软件悬浮在别的画面上，要去允许一下', btn('overlay', '去允许', 'hi')) : '')
      + '<div class="line" style="height:2.8rem"><div><div class="t">大小</div><div class="d">右边就是实际大小</div></div>'
      + '<div style="flex:none;width:2.6rem;margin-right:.5rem;display:flex;justify-content:center"><div style="width:' + d + 'rem;height:' + d + 'rem;border-radius:50%;background:#16191D;color:#F2F3F5;border:.03rem solid #4A515B;display:flex;align-items:center;justify-content:center"><div style="width:52%">' + svg('mic').replace('<svg', '<svg style="width:100%;height:100%"') + '</div></div></div>'
      + seg('set.ball_sz', b.size, [['s', '小'], ['m', '中'], ['l', '大']]) + '</div>'
      + line('点一下', '按住始终是喊话', seg('set.ball_tap', b.tap, [['open', '打开界面'], ['talk', '直接开麦']]))
      + line('双击', '不打开界面，直接放一个音效', btn('dbl', dbl ? dbl.name : '不用'))
      + line('开机自动显示', '有的车机还要在「应用启动管理」里允许本软件自启动', sw('set.autostart', U.autostart));
  },
  look: function () {
    return line('外观', '自动会跟着车机的白天和夜间模式切换', seg('set.theme', S.theme, [['auto', '自动'], ['dark', '深色'], ['light', '浅色']]))
      + line('喊话时降噪', '风噪、路噪大的时候打开；安静时关着声音更自然', sw('set.nr', U.nr))
      + line('声音加厚', '让车外听起来不那么单薄', sw('set.vb', U.vb))
      + line('手机传音频', '手机扫码，把音效和歌曲传进来', btn('phone', '打开'));
  },
  horn: function () {
    var ok = S.link === 'ok';
    return line(ok ? '已接通' : S.link ? '接不通' : '还没连过', ok ? '车外喇叭可以用' : S.link ? esc(S.link) : '点右边试一声', btn('horn', '车外响一声', 'hi', 'horn'))
      + line('演练模式', '所有声音只在车里响，适合在小区里试功能', sw('mode', S.sandbox))
      + line('原车锁车提示音', '觉得和这里的锁车音重叠，可以在车机「系统设置 → 声音 → 车外音效」里关掉原车的')
      + line('连接参数', '坦克 400 不用改。换了车型才需要', btn('link', '查看'))
      + (U.factory ? line('换回原厂锁车音文件', U.factory.msg || '旧版本换过车里的锁车音文件，这里换回原来的，下次启动车辆后生效', U.factory.busy ? '' : btn('restore', '换回')) : '');
  },
  key: function () {
    var how = U.vrkey_link === 'direct' ? '已接上，松手就停' : U.vrkey_link === 'online' ? '已接上（通过 USB 调试），松手就停'
      : U.vrkey_link === 'auth' ? '车机屏幕上有一个「允许 USB 调试」要点一下' : '收不到松手信号时，说完停 1.6 秒会自动结束';
    return line('长按语音键喊话', '按住方向盘上的语音键说话，松手结束。短按还是原来的语音助手', sw('set.vrkey', U.vrkey))
      + (U.vrkey ? line('状态', how) : '')
      + (U.vrkey && U.iccoa && U.vrkey_link !== 'direct' ? line('Carlink 也占着这个键', '长按时两个会一起出来。在系统的应用信息页里停用 Carlink 就好', btn('iccoa', '去停用')) : '')
      + line('方向盘键一直是实时喊话', '即使「喊话」页选了录音试听，按方向盘键也是直接播到车外');
  },
  about: function () {
    return line('车外喊话 ' + esc(U.version), '坦克 400 Hi4-T 适配版，基于开源项目 CarTalk 修改')
      + line('读到的车辆状态', '挡位 ' + (U.car.gear || '读不到') + '，车速 ' + U.car.kmh + ' km/h')
      + line('字体', '思源黑体、Barlow Condensed，均为 SIL Open Font License 1.1')
      + line('使用提醒', '车外喇叭声音不小。居民区、学校、医院附近和夜间请少用，行驶中请让乘客操作');
  }
};

function dblSheet() {
  sheet('双击悬浮球放哪个音效', function () {
    return '<div class="pick">' + [['', '不用']].concat(S.sounds.map(function (x) { return [x.id, x.name]; })).map(function (o) {
      return '<button class="cut ' + (o[0] === U.ball.dbl ? 'cur' : '') + '" data-do="setDbl:' + o[0] + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  });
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
  sheet('打字播报', function () {
    return '<input class="field" id="ttsText" maxlength="80" placeholder="想让车外说什么，最多 80 个字">'
      + '<div class="foot">' + btn('ttsGo:car', '车里听', '', 'play') + btn('ttsGo:save', '存成音效', '', 'sound') + btn('ttsGo:play', '播给车外', 'go', 'horn') + '</div>';
  });
  $('#ttsText').focus();
}

var up = null;
function phoneSheet() {
  up = null;
  function pull(first) { api('upload', first ? {on: true} : {on: true}).then(function (d) { if (up && d.got > up.got) refresh(); up = d; if (sheetPaint) sheetPaint(); }); }
  sheet('手机传音频', function () {
    if (!up) return '<p class="para">正在打开</p>';
    return '<div class="qr">' + (up.qr ? '<img src="' + up.qr + '">' : '<div class="hole"></div>') + '<div>'
      + (up.url ? '<p>手机连上车机的热点（或同一个 Wi-Fi），<br>扫码，或在浏览器里打开：</p><div class="n">' + esc(up.url.replace('http://', '')) + '</div>'
        : '<p>车机现在没有热点，也没连 Wi-Fi。<br>先打开车机热点，再让手机连上。</p>')
      + '<p class="sub" style="margin-top:.2rem">' + (up.got ? '收到 ' + up.got + ' 个，最近一个是「' + esc(up.last) + '」' : '音效和整首歌都可以传') + '</p></div></div>'
      + line('一直开着', '关掉这一页也能继续传。连上热点的人都能打开，用完最好关掉', sw('keepUp', up.keep));
  }, 1500);
  sheetTick = function () { pull(false); };
  onClose = function () { if (up && !up.keep) api('upload', {on: false}); refresh(); if (tab === 'song') pullSong(true); };
  pull(true);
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
    if (v === 'live' || v === 'rec') return api('shout_mode', {mode: v}).then(refresh);
    return api('settings', {mode: v === '1' ? 'sandbox' : 'qnx'}).then(refresh);
  },
  fx: function (v) { api('fx', {mode: +v}).then(refresh); },
  recListen: function () { api('rec/preview').then(refresh); },
  recSend: function () { api('rec/send').then(refresh); },
  recRedo: function () { api('rec/discard').then(refresh); },
  recSave: function () { api('rec/save').then(function (d) { if (d.ok) toast('已存到音效：' + d.name); refresh(); }); },

  tile: function (id) {
    if (manage) return itemSheet(id);
    if (S.now && S.now.id === id) return Do.stopSound();
    api('play', {id: id, loop: loop}).then(refresh);
  },
  stopSound: function () { api('stop').then(refresh); },
  loop: function (v) { loop = v === '1'; V.sound.paint(); },
  manage: function () { manage = !manage; V.sound.paint(); },
  goRec: function () { api('shout_mode', {mode: 'rec'}).then(function () { go('talk'); refresh(); }); },
  builtins: function () { api('sound/builtins').then(refresh); },
  tts: ttsSheet, phone: phoneSheet, files: filesSheet,
  ttsGo: function (act) {
    var t = $('#ttsText').value.trim();
    if (!t) return toast('先打几个字');
    $('#ttsText').blur();
    api('tts', {text: t, act: act}).then(function (d) { if (d.ok && act === 'save') toast('已存到音效：' + d.name); refresh(); });
  },
  listen: function (ref) { api('listen', {ref: ref}); },
  keep: function () { itemSheet.sure(false); },
  del: function (id) { if (itemSheet.sure(true)) api('sound/delete', {id: id}).then(function () { closeSheet(); refresh(); }); },
  rename: function (id) { api('sound/rename', {id: id, name: $('#newName').value}).then(function () { closeSheet(); refresh(); }); },
  'import': function (path) { api('import', {path: path}).then(function (d) { if (d.ok) toast('已导入：' + d.name); refresh(); }); },
  keepUp: function (v) { api('upload', {on: true, keep: v === '1'}).then(function (d) { up = d; sheetPaint(); }); },

  song: function (d) { api('music/step', {d: +d}).then(function () { pullSong(false); }); },
  songToggle: function () { api('music/toggle').then(function () { setTimeout(function () { pullSong(false); }, 150); }); },
  pickSong: function (id) { api(M.track && M.track.id === id ? 'music/toggle' : 'music/play', {id: id}).then(function () { setTimeout(function () { pullSong(false); }, 150); }); },
  scan: function () { api('music/scan').then(function () { pullSong(false); }); },
  sing: function () { api(S.talk.on ? 'talk/stop' : 'talk/start', {sing: true}).then(refresh); },
  align: alignSheet,
  alignBy: function (d) { api('music/align', {ms: M.align + +d}).then(function () { return pullSong(false); }).then(function () { sheetPaint && sheetPaint(); }); },

  scene: function (k) { pick = k; V.scene.paint(); },
  sceneSound: function (ref) {
    var k = $('.list .cur').dataset['do'].slice(6);
    api('scene/set', {key: k, sound: ref}).then(gotScene);
    api('listen', {ref: ref === 'default' ? 'default:' + k : ref});
  },
  sceneTest: function (k) { api('scene/test', {key: k}); },
  sceneLoop: function (v) { api('scene/set', {key: pick, loop: v === '1'}).then(gotScene); },
  learn: learnSheet,
  learnOp: function (op) { api('scene/learn', {op: op}).then(gotScene); },
  learnUse: function (i) { api('scene/learn', {op: 'use', index: +i}).then(function (d) { closeSheet(); gotScene(d); toast('好了，再锁一次车试试'); }); },

  page: function (p) { page = p; V.setup.paint(); $('.detail .scroll').scrollTop = 0; },
  overlay: function () { api('overlay/grant'); },
  dbl: dblSheet,
  setDbl: function (id) { api('settings', {ball_dbl: id}).then(function () { closeSheet(); pullSetup(); }); },
  horn: function () { api('channel/test').then(refresh); },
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
  restore: function () { api('factory/restore').then(pullSetup); }
};

function act(name, arg) {
  var dot = name.indexOf('.');
  if (dot < 0) return Do[name](arg);
  var kind = name.slice(0, dot), key = name.slice(dot + 1), b = {};
  if (kind === 'sceneOn') { pick = key; return api('scene/set', {key: key, on: arg === '1'}).then(gotScene); }
  /* 设置项：开关传 0/1，分段传文字 */
  b[key] = arg === '0' ? false : arg === '1' ? true : arg;
  api('settings', b).then(function () { refresh(); pullSetup(); });
}

document.addEventListener('click', function (e) {
  if (e.target.id === 'mask') { closeSheet(); return; }
  var el = e.target.closest('[data-tab]');
  if (el) { go(el.dataset.tab); return; }
  if (e.target.closest('#stop.live')) { Do.stop(); return; }
  el = e.target.closest('[data-do]');
  if (!el) return;
  var s = el.dataset['do'], i = s.indexOf(':');
  if (i < 0) act(s); else act(s.slice(0, i), s.slice(i + 1));
});

/* 键盘上的「完成」只收起键盘，要不要播、存哪里由按钮决定 */
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });

// ------------------------------------------------------------------ 按住、拖动

var drag = null, press = 0, latched = false;

function slide(e) {
  var r = drag.el.getBoundingClientRect(), v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  if (drag.bar) { drag.v = v; return; }
  v = Math.round(v * 10);
  if (v === drag.v) return;
  drag.v = v;
  $('i', drag.el).style.width = v * 10 + '%';
  $('b', drag.el).textContent = v;
  var k = drag.key, b = {};
  if (k === 'level') { M.level = v; api('music/level', {v: v}); }
  else if (k === 'scene') { C.level = v; api('scene/set', {level: v}); }
  else { S.vol[k] = v; b[k] = v; api('volume', b); }
}

document.addEventListener('pointerdown', function (e) {
  var el = e.target.closest('.lvl') || e.target.closest('.bar');
  if (el) {
    drag = {el: el, key: el.dataset.lvl, bar: !el.dataset.lvl, v: -1, id: e.pointerId};
    slide(e);
    return;
  }
  if (e.target.id !== 'stage' || press) return;
  var s = stageState();
  if (s === 'ready' || s === 'take') return;
  if (S.talk.on) { api('talk/stop').then(refresh); return; }
  if (s === 'rec') { latched = false; api('rec/stop').then(refresh); return; }
  press = Date.now();
  latched = false;
  e.target.setPointerCapture(e.pointerId);
  wave.length = 0;
  api(S.shout_mode === 'rec' ? 'rec/start' : 'talk/start').then(function (d) { if (!d.ok) press = 0; refresh(); });
});
document.addEventListener('pointermove', function (e) { if (drag && drag.id === e.pointerId) slide(e); });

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
  var quick = Date.now() - press < 300 && e.type === 'pointerup', rec = S.shout_mode === 'rec';
  press = 0;
  if (quick) { latched = true; if (!rec) api('talk/start', {latch: true}).then(refresh); else refresh(); }
  else api(rec ? 'rec/stop' : 'talk/stop').then(refresh);
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);

// ------------------------------------------------------------------ 主循环

var noticeSeq = -1, recErr = '';

function refresh() {
  return api('state').then(function (s) {
    s.at = Date.now();
    S = s;
    document.body.className = s.dark ? 'dark' : 'light';
    if (noticeSeq >= 0 && s.notice.seq !== noticeSeq) toast(s.notice.text);
    noticeSeq = s.notice.seq;
    if (s.rec.error && s.rec.error !== recErr) toast(s.rec.error);
    recErr = s.rec.error;
    paint();
    if (sheetPaint) sheetPaint();
  });
}
window.refresh = refresh;

function paint() {
  var names = {talk: ['喊话', 'mic'], sound: ['音效', 'sound'], song: ['唱歌', 'song'], scene: ['场景', 'scene'], setup: ['设置', 'setup']};
  Object.keys(names).forEach(function (k) {
    var b = $('[data-tab=' + k + ']');
    b.className = k === tab ? 'cur' : '';
    put(b, svg(names[k][1]) + names[k][0]);
  });
  /* 只要车外有声音，左下角这一块就是橙色的「停止」，在哪一页都一样 */
  var what = S.talk.on ? S.talk.kind === 'sing' ? '正在唱歌' : '正在喊话' : S.now ? S.now.label : S.song ? '正在放歌' : '', st = $('#stop');
  st.className = what && !S.sandbox ? 'live' : what ? 'live dry' : '';
  put(st, what ? svg('stop') + '<div class="b">停止</div><div class="cut">' + esc(what) + '</div>'
    : S.sandbox ? '演练模式<br>车外不会响' : S.link === 'ok' ? '车外喇叭<br>已接通' : S.link ? '车外喇叭<br>接不通' : '');
  V[tab].paint();
}

function go(t) {
  tab = t;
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
document.body.className = /dark=0/.test(location.search) ? 'light' : 'dark';
V.talk.open();
refresh().then(frame);
