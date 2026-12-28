'use strict';
/*
 * 手机端界面。原生那头是 Host.java：
 *   PhoneHost.call(json)  me/… 是手机自己的，car/… 原样转给车机（和车机界面用同一套接口）
 *   PhoneHost.live(序号)  取实时音波和话筒状态
 * 有变化时原生会调 __me()，这里就来拉一次状态。
 */
var H = window.PhoneHost, Q = null, S = null, tab = 'talk';

// ------------------------------------------------------------------ 小工具

function $(s, el) { return (el || document).querySelector(s); }
/** 内容变了才重画。正拖着的那一组先不动，放下手再画（jig.js） */
function put(el, html) { if (el && el._h !== html && !(JIG.drag && el.contains(JIG.drag.el))) { el._h = html; el.innerHTML = html; } }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
function clock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
function span(ms) { return ms < 60000 ? (ms / 1000).toFixed(1) : clock(ms); }
function mb(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function unit() { return parseFloat(document.documentElement.style.fontSize); }
function css(name, el) { return getComputedStyle(el || document.body).getPropertyValue(name).trim(); }
function two(n) { return ('0' + n).slice(-2); }
/** 几点几分；不是今天的带上日期 */
function when(t) { var d = new Date(t), n = new Date(); return (d.toDateString() === n.toDateString() ? '' : d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日 ') + d.getHours() + ':' + two(d.getMinutes()); }

var waiting = {}, callId = 0;
window.__res = function (id, d) { var f = waiting[id]; delete waiting[id]; if (f) f(d); };

/** 出错时自动提示；quiet = 不提示（定时拉状态用） */
function api(path, body, quiet) {
  return new Promise(function (done) {
    var id = ++callId;
    waiting[id] = done;
    var r = JSON.parse(H.call(JSON.stringify({id: id, path: path, body: body || {}})));
    if (r.sync) { delete waiting[id]; done(r.data); }
  }).then(function (d) { if (!d.ok && d.error && !quiet) toast(d.error); return d; });
}

var toastTimer;
/** warn = 要当心的事：黄的，带感叹号，放在上面，不会被按着的手挡住 */
function toast(text, warn) {
  if (!text) return;
  $('#toast').innerHTML = (warn ? svg('warn') : '') + '<span>' + esc(text) + '</span>';
  $('#toast').className = warn ? 'show warn' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { $('#toast').className = warn ? 'warn' : ''; }, warn ? 7000 : 2000 + text.length * 90);
}
window.toast = toast;

var ICON = {
  warn: 'M12 2L23 21.500H1zM10.800 9v6.500h2.400V9zM10.800 17v2.300h2.400V17z',
  mic: 'M12 1.500a3.600 3.600 0 0 0-3.600 3.600v5.800a3.600 3.600 0 0 0 7.200 0V5.100A3.600 3.600 0 0 0 12 1.500zM4.900 10.400h2.200a4.900 4.900 0 0 0 9.800 0h2.200a7.100 7.100 0 0 1-6 7v2.500h3v2.200H7.900v-2.200h3v-2.500a7.100 7.100 0 0 1-6-7z',
  sound: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13.500 13l7.500 4-7.500 4z',
  file: 'M2.500 4h7l2.500 3h9.500v13h-19zM5 9.500v8h14v-8z',
  setup: 'M3 5h9v2.400H3zM18 5h3v2.400h-3zM13.500 3h3v6.400h-3zM3 11h3v2.400H3zM12 11h9v2.400h-9zM7.500 9h3v6.400h-3zM3 17h9v2.400H3zM18 17h3v2.400h-3zM13.500 15h3v6.400h-3z',
  stop: 'M5 5h14v14H5z', play: 'M6.500 3.500l14 8.500-14 8.500z', pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
  prev: 'M4 4h3v16H4zM20.500 4v16L8.500 12z', next: 'M17 4h3v16h-3zM3.500 4v16l12-8z',
  x: 'M5.500 3.700L12 10.200l6.500-6.500 1.800 1.800-6.500 6.500 6.500 6.500-1.800 1.800-6.500-6.500-6.500 6.500-1.800-1.800 6.500-6.500-6.500-6.500z',
  plus: 'M10.700 3h2.600v7.700H21v2.600h-7.700V21h-2.600v-7.700H3v-2.600h7.700z',
  type: 'M3 4h18v3.600h-2.300V6.400h-5.500v11.200h2.300V20H8.500v-2.400h2.300V6.400H5.300v1.200H3z',
  up: 'M12 2.500l6.500 6.700-1.800 1.800-3.400-3.500V17h-2.600V7.500L7.300 11 5.500 9.200zM3 19h18v2.500H3z',
  swap: 'M7.500 3l4.500 4.500H8.700V17H6.300V7.500H3zM16.500 21L12 16.500h3.300V7h2.400v9.500H21z',
  more: 'M8.500 4l8 8-8 8-1.800-1.800L12.900 12 6.700 5.800z',
  back: 'M15.500 4l-8 8 8 8 1.800-1.800L11.100 12l6.200-6.200z',
  past: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 2.500a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM10.800 6.500h2.400v4.900l3.700 2.300-1.300 2.100-4.800-3z',
  pic: 'M2 4h20v16H2zM4.400 6.400v8.900L9 10.500l4.600 4.700 2.200-2.200 3.800 3.700V6.400zM15.700 8a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z',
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
  off: 'M10.700 2h2.600v7h-2.600zM7.300 4.300l1.300 2.300a6.900 6.900 0 1 0 6.800 0l1.300-2.300a9.500 9.500 0 1 1-9.400 0zM8.500 12.500h7v2.600h-7z'
};
function svg(name) { return '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + ICON[name] + '"/></svg>'; }

/** 按钮。act = 动作名，可带一个参数：「play:abc」 */
function btn(act, text, cls, icon) {
  return '<button class="btn ' + (cls || '') + '" data-do="' + esc(act) + '">' + (icon ? svg(icon) : '') + '<span class="cut">' + esc(text) + '</span></button>';
}
function seg(act, cur, items) {
  return '<div class="seg">' + items.map(function (x) {
    return '<button class="' + (String(x[0]) === String(cur) ? 'cur' : '') + '" data-do="' + act + ':' + x[0] + '">' + x[1] + '</button>';
  }).join('') + '</div>';
}
function sw(act, on) { return '<button class="sw ' + (on ? 'on' : '') + '" data-do="' + act + ':' + (on ? 0 : 1) + '"></button>'; }
function lvl(key, label, v) { return '<div class="lvl" data-lvl="' + key + '"><i style="width:' + v * 10 + '%"></i><span>' + label + '</span><b>' + v + '</b></div>'; }
/** 一行：标题、说明、右边的控件；act 不为空时整行能点，右边是现在的值 */
function row(t, d, ctl, act, icon) {
  var tag = act ? 'button' : 'div';
  return '<' + tag + ' class="row"' + (act ? ' data-do="' + esc(act) + '"' : '') + '>' + (icon ? '<div class="ic">' + icon + '</div>' : '') + '<div><div class="t cut">' + t + '</div>' + (d ? '<div class="d">' + d + '</div>' : '') + '</div>'
    + (act ? '<span class="v cut">' + (ctl || '') + '</span>' + svg('more') : ctl || '') + '</' + tag + '>';
}
/** 名字很长的一行：标题能折行，按钮竖着排在右边 */
function item(t, d, ctl) { return '<div class="row long"><div><div class="t">' + t + '</div>' + (d ? '<div class="d">' + d + '</div>' : '') + '</div>' + (ctl ? '<div class="ops">' + ctl + '</div>' : '') + '</div>'; }
/** 标题在上、控件占满一行 */
function set(t, d, ctl) { return '<div class="set"><div class="t">' + t + '</div>' + (d ? '<div class="d">' + d + '</div>' : '') + ctl + '</div>'; }
function on() { return Q && Q.phase === 'on' && S; }
function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? '刚刚' : m < 60 ? m + ' 分钟前' : m < 1440 ? Math.round(m / 60) + ' 小时前' : Math.round(m / 1440) + ' 天前'; }
/** 要更新的是哪几个：手机 phone、车机 car。忽略过的、换过没起来的不算 */
function olds() { return ['phone', 'car'].filter(function (w) { var u = Q.up[w]; return u.ver && !u.skip && !u.fell; }); }
/** 有新版，是哪一版 */
function news() { var a = olds(); return a.length ? Q.up[a[0]].ver : ''; }

// ------------------------------------------------------------------ 弹层

var sheetPaint = null, onClose = null, sheetTick = null, sheetKind = '';
function sheet(title, paint) {
  closeSheet();
  $('#sheet').innerHTML = '<header><h2 class="cut">' + esc(title) + '</h2><button class="x" data-do="close">' + svg('x') + '</button></header><div class="body"></div>';
  $('#mask').className = 'show';
  sheetPaint = function () { put($('#sheet .body'), paint()); };
  sheetPaint();
  skin();
}
function closeSheet() {
  if (!sheetPaint) return false;
  sheetPaint = sheetTick = null;
  sheetKind = '';
  $('#mask').className = '';
  skin();
  if (document.activeElement) document.activeElement.blur();
  if (onClose) { var f = onClose; onClose = null; f(); }
  return true;
}
window.goBack = function () {
  if (closeSheet() || jigEnd()) return true;
  if (tab === 'setup' && page) { Do.page(above()); return true; }
  if (tab !== 'talk') { go('talk'); return true; }
  return false;
};

// ------------------------------------------------------------------ 音波（和车机端同一种画法）

var wave = [], seq = 0, pos = 0, bits = 0;
var WV = '<svg class="wv"><path/><path/></svg>', STEP = 0.1, FAT = 0.06;

function bar(x, w, h, mid) { return 'M' + x.toFixed(1) + ' ' + (mid - h / 2).toFixed(1) + 'h' + w.toFixed(1) + 'v' + h.toFixed(1) + 'h-' + w.toFixed(1) + 'z'; }
function ink(el, d, color, d2, faint) {
  [[d, color], [d2 || '', faint || '']].forEach(function (v, i) {
    var p = el.children[i];
    if (p._d !== v[0]) { p._d = v[0]; p.setAttribute('d', v[0]); }
    if (p._c !== v[1]) { p._c = v[1]; p.style.fill = v[1]; }
  });
}
function shift(el, x) { x = x.toFixed(1); if (el._x !== x) { el._x = x; el.style.transform = 'translateX(' + x + 'px)'; } }
/** 正在进行的，新的从右边进来 */
function drawLive(el, color) {
  var u = unit(), step = STEP * u, top = seq / 2 - 1, k, n, d = '';
  pos = Math.abs(top - pos) > 12 ? top : pos + (top - pos) * 0.3;
  k = Math.floor(pos);
  if (el._k !== k + color) {
    el._k = k + color;
    var w = el.clientWidth, h = el.clientHeight, b = FAT * u;
    for (n = 0; n < w / step + 2; n++) {
      var i = wave.length - (seq - (k - n) * 2), v = i >= 0 ? Math.max(wave[i] || 0, wave[i + 1] || 0) : 0;
      d += bar(w - n * step - step / 2, b, Math.max(b, v / 100 * h), h / 2);
    }
    ink(el, d, color);
  }
  shift(el, (k - pos) * step);
}
/** 没声音时的一排点 */
function drawFlat(el, color) {
  var u = unit(), step = STEP * u, b = FAT * u, w = el.clientWidth, d = '';
  for (var x = (w / 2) % step - b / 2; x < w; x += step) d += bar(x, b, b, el.clientHeight / 2);
  el._k = '';
  ink(el, d, color);
  shift(el, 0);
}
/** 录好的一段；done = 已经放到哪（0~1） */
function drawTake(el, a, done, color, faint) {
  var pad = 0.2 * unit(), step = (el.clientWidth - pad * 2) / a.length, h = el.clientHeight, p = '', q = '';
  for (var i = 0; i < a.length; i++) {
    var s = bar(pad + i * step, step * 0.6, Math.max(step * 0.6, a[i] / 100 * h), h / 2);
    if (i / a.length <= done) p += s; else q += s;
  }
  el._k = '';
  ink(el, p, color, q, faint);
  shift(el, 0);
}
function tinyWave(a) {
  var top = Math.max.apply(null, a.concat(1)), d = '';
  for (var i = 0; i < a.length; i++) { var h = Math.max(0.6, a[i] / top * 9.5); d += 'M' + i + ' ' + (10 - h) + 'h.55v' + h * 2 + 'h-.55z'; }
  return '<svg viewBox="0 0 ' + a.length + ' 20" preserveAspectRatio="none"><path d="' + d + '"/></svg>';
}

// ------------------------------------------------------------------ 各页

var V = {};
function since() { return S ? Date.now() - S.at : 0; }
function held() { return press && press.live && !press.cut; }

/* ---------- 喊话 ---------- */

/** off 没连上 / code 等车机点允许 / idle / wait 接通中 / ear 在听 / rec 在录 / air 车外在响 */
function stageState() {
  if (Q.phase === 'pair') return 'code';
  if (!on()) return 'off';
  var talking = bits & 2;
  if (held()) return Q.defer && !Q.song ? 'rec' : Q.air || Q.song ? 'air' : 'wait';
  if (Q.always) {
    if (Q.own) return 'wait';
    if (Q.air || Q.busy || Q.song) return 'air';
    return talking && Q.defer ? 'rec' : 'ear';
  }
  if (S.now && S.now.kind === 'take') return 'air';
  return 'idle';
}

V.talk = {
  open: function () {
    $('#view').innerHTML = '<div id="stage"><i class="ink"></i>' + WV + '<div class="key"></div><div class="txt"></div><div class="clock n"></div><div class="top"></div><div class="more"></div></div><section class="home"><div class="quick" data-jig="home"></div><div class="ctl"></div></section>';
  },
  paint: function () {
    var st = $('#stage'), s = stageState(), open = Q.mode === 'open', p = Q.phase, sing = Q.song, T, more = '';
    if (!st) return;
    if (s === 'off') {
      var known = Q.cars.length > 0;
      T = p === 'none' ? [Q.why ? '没连上车机' : '没找到车机', esc(Q.why) || (Q.lan ? '车机要开着「车外喊话」，手机和它连同一个热点或 Wi-Fi。' : '手机还没连 Wi-Fi，先连上车机的热点。')]
        : p === 'pick' ? ['找到车机了', esc(Q.why) || '点一下连接，车机屏幕上会出现一个四位数字，和手机上一样就点允许。']
        : p === 'join' ? ['正在连接', esc(Q.car)] : ['正在找车机', esc(Q.why) || (known ? '连上车机的热点或同一个 Wi-Fi 就会自动接上。' : '先让手机连上车机的热点，或者和车机连同一个 Wi-Fi。')];
      if (p === 'pick') more = Q.found.map(function (c) { return btn('join:' + c.host + ':' + c.port, '连接' + (c.name ? '「' + c.name + '」' : ' ' + c.host), 'hi'); }).join('');
      if (p !== 'join') more += (p === 'none' ? btn('find', '再找一次', 'hi') : '') + (Q.lan ? '' : btn('wifi', '去连 Wi-Fi')) + btn('host', '自己填地址');
      if (p === 'off') more = btn('find', '连接车机', 'hi');
      if (p === 'find' || p === 'join') T[0] = '<i class="spin"></i>' + T[0];
    } else if (s === 'code') {
      T = ['看车机屏幕', '<div class="code n">' + esc(Q.code) + '</div>「' + esc(Q.car) + '」上的数字和这里一样，就在车机上点「允许」。只用做这一次。'];
      more = btn('cancel', '取消');
    } else if (held()) {
      T = s === 'rec' ? (press.away ? ['松手就不播', '滑回来还能接着说'] : ['正在录', '松手就播到车外，滑到上面松手就不播'])
        : s === 'air' ? [sing ? '跟着歌唱' : '车外正在响', '松手就停'] : ['请讲', '车外马上响，先说的也不会丢'];
    } else if (Q.always) {
      T = Q.own ? ['车里的人在说', '说完接着听'] : sing ? ['麦克风开着', '人声会合到歌里。点一下关掉'] : s === 'air' ? ['车外正在响', Q.busy ? '响完接着听。点一下关掉' : '停下来就不响了。点一下关掉']
        : s === 'rec' ? ['在录', '说完停一下，就播到车外'] : bits & 2 ? ['听到了', '车外马上响'] : ['在听', '开口就播到车外，不用碰手机。点一下关掉'];
    } else if (press && press.cut) {
      T = ['已经停了', '松手，再按住就能接着说'];
    } else if (s === 'air') {
      T = ['车外正在响', '按住可以接着说下一句'];
    } else if (JIG.on) {
      T = ['排一排', '按住拖动换位置<br>左上角换一个，右上角拿掉'];
    } else T = sing ? (open ? ['点一下开麦', '跟着车里的歌唱，车外听到的是合在一起的'] : ['按住唱', '跟着车里的歌唱，车外听到的是合在一起的'])
      : open ? ['点一下打开', '打开后一直听着，开口就播到车外，锁屏也行'] : ['按住说话', Q.defer ? '松手就播出去，这样最响' : '边说边播，松手就停'];
    if (on() && !Q.mic) { T = ['还不能用麦克风', '允许以后手机才能当话筒']; more = btn('mic', '允许麦克风', 'hi'); }
    if (s === 'air' && !Q.always && !held()) more = '';
    var no = s === 'off' || on() && !Q.mic;
    if (no) s = 'off';
    if (st.dataset.s !== s) { st.dataset.s = s; V.talk.ink = getComputedStyle(st).color; }
    put($('.key', st), svg(Q.always || s === 'air' && !held() ? 'stop' : 'mic'));
    put($('.txt', st), '<h1>' + T[0] + '</h1><p>' + T[1] + '</p>');
    put($('.top', st), '<span class="cut">' + (on() ? esc(Q.car) : s === 'code' ? '' : '车外喊话') + '</span>' + (on() && !sing && Q.mic ? '<button data-do="defer:' + (Q.defer ? 0 : 1) + '">' + (Q.defer ? '说完再播' : '边说边播') + svg('swap') + '</button>' : ''));
    put($('.more', st), more ? '<div class="acts">' + more + '</div>' : '');
    var home = $('.home');
    home.style.display = on() ? '' : 'none';
    if (on() && !drag) {
      put($('.quick', home), (S.takes == null ? '' : '<button class="had" data-do="takes">' + svg('past') + '<span>说过的</span></button>') + S.quick.map(function (x) {
        var playing = S.now && S.now.id === x.ref;
        return jigCell(x.ref, '<button class="chip ' + (playing ? 'play' : '') + '" data-do="say:' + esc(x.ref) + '">' + (playing ? '<i></i>' : '') + '<span class="cut">' + esc(x.name) + '</span></button>');
      }).join('') + (S.quick.length < JIG_MOST ? '<button class="add' + (S.quick.length ? '' : ' bare') + '" data-do="jigAdd">' + svg('plus') + '<span>加一句</span></button>' : ''));
      put($('.ctl', home), JIG.on ? btn('jigEnd', '完成', 'hi') : seg('mode', Q.mode, [['hold', '按住说'], ['open', '一直开着']]) + lvl('talk', '车外音量', S.vol.talk));
    }
    /* 状态栏跟着上半屏变色 */
    var top = s === 'air' ? css('--air') : s === 'ear' || s === 'rec' || s === 'code' ? css('--on') : css('--stage');
    skin(top, s === 'air' ? false : s === 'ear' || s === 'rec' || s === 'code' ? !Q.dark : Q.dark);
  },
  draw: function () {
    var c = $('#stage .wv'), st = $('#stage'), k = $('#stage .clock');
    if (!c) return;
    var s = st.dataset.s;
    if (s === 'code' || s === 'off') { ink(c, '', ''); put(k, ''); return; }
    if (s === 'air' && !held() && S.now && S.now.outline) {
      var ms = S.now.sounding ? S.now.ms + since() : 0;
      drawTake(c, S.now.outline, ms / S.now.dur, V.talk.ink, css('--airS'));
      put(k, span(Math.max(0, S.now.dur - ms)));
      return;
    }
    if (held() || Q.always) { drawLive(c, s === 'wait' ? css('--t3') : V.talk.ink); put(k, clock(Date.now() - (held() ? press.at : Q.from))); }
    else { drawFlat(c, css('--s3')); put(k, ''); }
    progress();
  }
};
/** 正在放的那一块，颜色从左往右走 */
function progress() {
  var i = $('.play i');
  if (i && S && S.now) i.style.width = (S.now.sounding ? Math.min(100, ((S.now.ms + since()) % (S.now.dur + (S.now.loop ? 800 : 0))) / S.now.dur * 100) : 0) + '%';
}
var skinned = '', face = null;
/** 样式里的颜色 → 安卓认的 #RRGGBB、#AARRGGBB。under = 上面还盖着一层六成的黑 */
function paintOf(c, under) {
  var v = c[0] === '#' ? [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }).concat(1) : (c.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number), a = v[3];
  if (under) { v[3] = 1 - (1 - a) * 0.4; for (var i = 0; i < 3; i++) v[i] *= a * 0.4 / v[3]; }
  return '#' + (v[3] === 1 ? [] : [v[3] * 255]).concat(v.slice(0, 3)).map(function (x) { return two(Math.round(x).toString(16)); }).join('');
}
/** 状态栏、导航栏跟着页面的颜色。弹层打开时，上面跟着一起变暗，下面接着弹层的颜色 */
function skin(top, dark) {
  if (top) face = [top, dark];
  if (!face) return;
  var bottom = paintOf(sheetPaint ? css('--s1', $('#sheet')) : css('--bg'));
  top = paintOf(face[0], !!sheetPaint);
  dark = face[1] || !!sheetPaint;
  var k = top + bottom + dark + Q.always;
  if (k === skinned) return;
  skinned = k;
  api('me/bar', {top: top, bottom: bottom, dark: dark}, true);
}

/* ---------- 声音 ---------- */

var SAY = {list: [], who: 'f'}, kind = 'say', M = null, mAt = 0, songs = null;

function pullSay() { return api('car/say', null, true).then(function (d) { if (d.ok) { SAY = d; again(); } }); }
function pullSong(list) {
  return api('car/music', {list: list}, true).then(function (d) {
    if (!d.ok) return;
    M = d.play; mAt = Date.now();
    if (d.list) songs = d.list;
    if (tab === 'sound' && kind === 'song') V.sound.paint();
  });
}
function again() { if (tab === 'sound') V.sound.paint(); if (sheetPaint) sheetPaint(); }

function tile(ref, name, extra) {
  var playing = S.now && S.now.id === ref;
  return '<button class="say ' + (playing ? 'play' : '') + '" data-do="say:' + esc(ref) + '"' + (ref.indexOf('lib:') ? '' : ' data-hold="item:' + esc(ref.slice(4)) + '"') + '>' + (playing ? '<i></i>' : '')
    + '<div class="b cut">' + esc(name) + '</div><div class="d">' + extra + '</div></button>';
}

V.sound = {
  open: function () {
    $('#view').innerHTML = '<div class="head"></div><div class="deckbox"></div><div class="scroll"></div>';
    if (on() && !SAY.list.length) pullSay();
    if (on() && kind === 'song') pullSong(true);
  },
  timer: function () { if (on() && kind === 'song') pullSong(!songs || M && M.scanning); },
  paint: function () {
    if (!$('.head')) return;
    skin(css('--bg'), Q.dark);
    if (kind === 'song' && !songsOn()) kind = 'say';
    put($('.head'), [['say', '行车语'], ['sfx', '音效'], ['song', '歌曲']].slice(0, on() && songsOn() ? 3 : 2).map(function (x) { return '<button class="t ' + (x[0] === kind ? 'cur' : '') + '" data-do="kind:' + x[0] + '">' + x[1] + '</button>'; }).join('')
      + '<div class="sp"></div>' + (on() ? '<button class="ib" data-do="add">' + svg('plus') + '</button>' : ''));
    if (!on()) { put($('.deckbox'), ''); put($('.scroll'), offline('连上车机才能放声音')); return; }
    if (kind !== 'song') put($('.deckbox'), '');
    if (kind === 'say') {
      var own = S.sounds.filter(function (x) { return x.voice; }), groups = {}, order = [];
      SAY.list.forEach(function (x) { if (!x.group) return; if (!groups[x.group]) { groups[x.group] = []; order.push(x.group); } groups[x.group].push(x); });
      put($('.scroll'), (own.length ? '<div class="sub"><span>我的，长按可以改名、删除、存到手机</span></div><div class="says">' + own.map(function (x) { return tile('lib:' + x.id, x.name, span(x.dur) + ' 秒'); }).join('') + '</div>' : '')
        + order.map(function (g, i) {
          return '<div class="sub"><span>' + g + '</span>' + (i ? '' : '<button data-do="who:' + (SAY.who === 'f' ? 'm' : 'f') + '">' + (SAY.who === 'f' ? '女声' : '男声') + '，换一个</button>') + '</div><div class="says">'
            + groups[g].map(function (x) { return tile('say:' + x.id, x.name, esc(x.text)); }).join('') + '</div>';
        }).join(''));
    } else if (kind === 'sfx') {
      var sfx = S.sounds.filter(function (x) { return !x.voice; });
      put($('.scroll'), sfx.length ? (drag ? $('.scroll')._h : lvl('sfx', '音效音量', S.vol.sfx) + '<div class="sub"><span>长按可以改名、删除、存到手机</span></div><div class="says">' + sfx.map(function (x) { return tile('lib:' + x.id, x.name, tinyWave(x.wave)); }).join('') + '</div>')
        : '<div class="note">还没有音效。点右上角的加号传几个，或者先用自带的。</div>' + btn('builtins', '放入自带音效', 'big'));
    } else {
      var t = M && M.track, busy = M && (M.playing || M.loading);
      if (M && !drag) put($('.deckbox'), '<div class="deck ' + (busy ? 'air' : '') + '"><div class="hd"><div><div class="b cut">' + (t ? esc(t.title) : '选一首歌') + '</div><div class="d cut">'
        + (M.error ? esc(M.error) : M.out === 'error' ? esc(M.out_error) : M.out === 'on' ? '车里车外同步在放' : t ? esc(t.artist || t.from) : '车里放原音，车外同步放') + '</div></div><div class="times n"></div></div><div class="bar"><i></i></div>'
        + '<div class="keys"><button data-do="step:-1">' + svg('prev') + '</button><button class="main" data-do="toggle">' + svg(busy ? 'pause' : 'play') + '</button><button data-do="step:1">' + svg('next') + '</button>'
        + btn('sing', '开麦唱', '', 'mic') + '</div></div>');
      put($('.scroll'), (M && !drag ? lvl('level', '伴奏音量', M.level) : '') + (songs || []).map(function (x) {
        return '<button class="row ' + (t && t.id === x.id ? 'cur' : '') + '" data-do="song:' + esc(x.id) + '"><div><div class="t cut">' + esc(x.title) + '</div><div class="d cut">' + esc(x.artist || x.from) + '</div></div><span class="v n">' + (x.dur ? clock(x.dur) : '') + '</span></button>';
      }).join('') + '<div class="note">放的是车机和 U 盘里的歌曲文件。手机里的歌，点右上角的加号传过去。</div>');
    }
  },
  draw: function () {
    progress();
    if (kind !== 'song' || !M || !$('.bar i')) return;
    var dur = Math.max(1, M.dur), at = drag && drag.bar ? drag.v * dur : Math.min(dur, M.pos + (M.playing ? Date.now() - mAt : 0));
    $('.bar i').style.width = at / dur * 100 + '%';
    put($('.times'), M.track ? clock(at) + ' / ' + clock(dur) : '');
  }
};
/** 放歌和唱歌默认关着，在设置里打开。车机端 1.6 以前没有这个开关，一直是开的 */
function songsOn() { return !!S && S.music !== false; }
function offline(text) { return '<div class="note">' + text + '。</div>' + btn('goTalk', '去连接', 'hi big'); }

function itemSheet(id) {
  var x = S.sounds.filter(function (s) { return s.id === id; })[0], sure = false;
  if (!x) return;
  sheet(x.name, function () {
    return '<input class="field" id="newName" maxlength="30" value="' + esc(x.name) + '"><div class="foot">' + btn('rename:' + id, '保存名字', 'hi') + '</div>'
      + '<div class="foot">' + btn('take:' + id, '存到手机') + btn('del:' + id, sure ? '确定删除' : '删除', sure ? 'go' : '') + '</div>';
  });
  itemSheet.sure = function () { var was = sure, n = $('#newName').value; sure = true; sheetPaint(); $('#newName').value = n; return was; };
}

function addSheet() {
  sheet('加一段声音', function () {
    return '<div class="stack">' + btn('rec', '用手机录一句', '', 'mic') + btn('tts', '打字，让它念出来', '', 'type') + btn('pick:audio/*', songsOn() ? '传手机里的音频、歌曲' : '传手机里的音频', '', 'up') + '</div>';
  });
}

/** 录一句：按住录，松手停。满意了播出去或者存起来 */
var take = null;
function recSheet() {
  take = null;
  sheet('录一句', function () {
    var live = press && press.rec;
    return '<div class="recbox ' + (live ? 'on' : '') + '">' + WV + '<p>' + (live ? '松手就停' : take ? '按住重录' : '按住这里说话') + '</p></div>'
      + (take ? '<input class="field" id="recName" maxlength="30" placeholder="起个名字，不填也行" style="margin-top:.12rem"><div class="foot">' + btn('recDo:play', '听一遍', '', 'play') + btn('recDo:save', '存进行车语') + btn('recDo:out', '播到车外', 'go') + '</div>' : '');
  });
  sheetTick = function () {
    var c = $('.recbox .wv');
    if (press && press.rec && !press.told && Date.now() - press.at > 10000) { press.told = true; toast('说了 10 秒了。一次放太久可能伤到车外喇叭，最好短一点', true); }
    if (press && press.rec) drawLive(c, css('--onT')); else if (take) drawTake(c, take.wave, 1, css('--t1')); else drawFlat(c, css('--s3'));
  };
  onClose = function () { api('me/rec', {op: 'drop'}, true); };
}

function ttsSheet() {
  sheet('打字，让它念出来', function () {
    return '<textarea class="field" id="ttsText" maxlength="120" placeholder="想让车外说什么"></textarea><div class="foot">' + btn('ttsDo:save', '存进行车语') + btn('ttsDo:play', '播到车外', 'go') + '</div>';
  });
  $('#ttsText').focus();
}

/* ---------- 文件 ---------- */

var D = null;
function pullFiles() { return api('me/ls', {kind: 'file'}, true).then(function (d) { D = d; if (tab === 'file') V.file.paint(); }); }

V.file = {
  open: function () { $('#view').innerHTML = '<div class="head"></div><div class="scroll"></div>'; D = null; if (on()) pullFiles(); },
  paint: function () {
    if (!$('.head')) return;
    skin(css('--bg'), Q.dark);
    put($('.head'), '<h1>文件</h1>');
    if (!on()) { put($('.scroll'), jobs() + offline('连上车机才能传文件')); return; }
    put($('.scroll'), btn('pick:*/*', '传文件到车机', 'hi big', 'up') + jobs()
      + '<div class="sub"><span>车机的 Download' + (D && D.free ? '，还剩 ' + mb(D.free) : '') + '</span></div>'
      + (!D ? '<div class="note">正在看车机里有什么</div>' : !D.ok ? '<div class="note">' + esc(D.error) + '</div>' : D.list.length ? D.list.map(function (f, i) {
        var t = new Date(f.at);
        return row(esc(f.name), mb(f.size) + '，' + (t.getMonth() + 1) + ' 月 ' + t.getDate() + ' 日', '', 'carFile:' + i);
      }).join('') : '<div class="note">车机的 Download 里还没有文件。</div>')
      + '<div class="note">在相册、文件管理里点「分享」，选「传到车机」，也会到这里。</div>');
  }
};
var WHERE = {sound: '车机的音效', song: '车机的歌单', file: '车机的 Download', pic: '悬浮球'};
/** 正在传的、传好的。only = 只看这一种 */
function jobs(only) {
  var list = Q.jobs.filter(function (j) { return !only || j.kind === only; });
  if (!list.length) return '';
  return '<div style="height:.06rem"></div>' + list.map(function (j) {
    var run = j.state === 'run', p = run && j.size > 0 ? j.done / j.size * 100 : 0, log = j.kind === 'log';
    return '<div class="job ' + (j.state === 'bad' ? 'bad' : '') + '"><i style="width:' + p.toFixed(1) + '%"></i><div><div class="cut">' + esc(j.name) + '</div><div class="d cut">'
      + (run ? (log ? (j.packed ? '正在发给作者' : '正在取日志') : j.done >= j.size && j.size > 0 ? '车机正在处理' : (j.up ? '正在传 ' : '正在取 ') + Math.floor(p) + '%') : j.state === 'wait' ? '排队中' : j.state === 'bad' ? esc(j.why) : j.kind === 'update' ? '已传到车机，' + (j.tap ? '去车机屏幕上点「安装」' : '车机闲下来就自己换上') : j.kind === 'bg' ? '车机的背景换好了' : j.up ? '已放进' + (WHERE[j.kind] || '车机') : j.no ? '已经发给作者，编号 ' + esc(j.no) : j.fail ? '没发出去，' + esc(j.fail) : log && !j.kept ? '打包好了，没存进「下载」' : '已存到手机的「下载」') + '</div></div>'
      + (j.open ? '<button data-do="open:' + j.id + '">打开</button>' : log && j.state === 'ok' && !j.no ? '<button data-do="share">发给别人</button>' : '') + '<button data-do="drop:' + j.id + '">' + (run || j.state === 'wait' ? '取消' : '收起') + '</button></div>';
  }).join('');
}

/** 挑好了文件：音频要问放哪，图片、视频可以当背景，别的直接放进 Download。forBack = 这回是给谁挑背景，me 手机 / car 车机 */
var forBall = false, forBack = '';
window.__picked = function (list, shared) {
  if (shared) { forBall = false; forBack = ''; }           // 刚才点了选图片又取消的话，和这次分享来的没关系
  function all(re, ext) { return list.every(function (f) { return re.test(f.type) || ext.test(f.name); }); }
  var many = list.length > 1 ? '这 ' + list.length + ' 个文件' : '「' + list[0].name + '」', to = forBack, ball = forBall;
  var pic = list.length === 1 && all(/^image\//, /\.(jpe?g|png|webp|gif|bmp|hei[cf])$/i), film = list.length === 1 && all(/^video\//, /\.(mp4|m4v|mov|3gp|webm|mkv)$/i);
  forBall = false;
  forBack = '';
  if (to) { if (pic || film) backTake(to, list[0].name); else toast('背景要选图片或者视频'); return; }
  if (!on() && !pic && !film) { toast('先连上车机，再传一次'); return; }
  if (ball && on()) return send('pic');
  if (all(/^audio\//, /\.(mp3|m4a|aac|flac|wav|ogg|opus)$/i)) {
    sheet('传到车机', function () {
      return '<p class="para">' + esc(many) + '放到哪里？</p><div class="stack">' + btn('send:sound', '音效：点一下播到车外，也能当锁车音', '', 'sound') + (songsOn() ? btn('send:song', '歌曲：整首放，能跟着唱', '', 'play') : '') + btn('send:file', '只放进车机的 Download', '', 'file') + '</div>';
    });
  } else if (pic || film) {
    sheet(on() ? '传到车机' : '没连着车机', function () {
      return '<p class="para">' + esc(many) + '放到哪里？</p><div class="stack">' + (on() ? btn('send:file', '放进车机的 Download', '', 'file') + (pic ? btn('send:pic', '当车机悬浮球的图片', '', 'mic') : '') + (S.bg ? btn('back:car:' + list[0].name, '当车机的背景', '', 'pic') : '') : '')
        + btn('back:me:' + list[0].name, '当手机端的背景', '', 'pic') + '</div>';
    });
  } else send('file');
};
function send(where) { closeSheet(); api('me/send', {kind: where}).then(function () { if (where !== 'pic') go('file'); pull(); }); }

/* ---------- 设置 ---------- */

var U = null, C = null, chimes = [], page = '', hdStep = 0, scenePick = '';
function pullSetup() { return api('car/setup', null, true).then(function (d) { if (d.ok) { U = d; comeBack(); if (tab === 'setup') V.setup.paint(); if (sheetPaint) sheetPaint(); } }); }
/** 切到别的软件、信号断一下，再连上时回到刚才那一页 */
var away = '';
function comeBack() {
  var p = away;
  away = '';
  if (!p || page || tab !== 'setup') return;
  if (!SCENES.test(p)) { page = p; if (p === 'book') pullBook(); }
  else api('car/scene', null, true).then(function (d) { if (d && d.scene && !page && tab === 'setup') { page = p; gotScene(d); } });
}
function gotScene(d) { if (!d || !d.scene) return; C = jigFresh(d.scene, 'deck'); chimes = d.chimes; if (tab === 'setup') V.setup.paint(); if (sheetKind === 'learn') sheetPaint(); }

var LOUD = ['自然', '响亮', '最响'], FX = ['原声', '大喇叭', '对讲机', '低沉', '混响'], WAY = {send: '松手播出', live: '实时喊话', rec: '录音试听'};
var NAMES = {link: '连接', loud: '响度和音质', fx: '声音效果', way: '车机上怎么喊', scene: '场景音效', one: '', sig: '车辆信号', book: '信号记忆库', ball: '悬浮球', look: '车机通用', bg: '背景', mind: 'AI 助手', up: '软件更新', about: '致谢'};
/** 没连着车机也能看的页；要读场景的页 */
var ALONE = /^(link|up|about|bg|mind)$/, SCENES = /^(scene|one|sig)$/;
/** 上一层是哪一页 */
function above() { return page === 'book' ? 'sig' : page === 'one' || page === 'sig' ? 'scene' : ''; }
var GLYPH = {lock: svg('lock'), unlock: svg('unlock'), belt: svg('belt'), low: svg('low'), reverse: 'R', drive: 'D', park: 'P', charge: svg('charge'), door: svg('door'), left: svg('left'), right: svg('right'), hazard: svg('hazard'), start: svg('start'), off: svg('off'), neutral: 'N'};
var SUIT = {reverse: 'reverse', left: 'left', right: 'right', drive: 'go', lock: 'locked', unlock: 'welcome', door: 'step', belt: 'belt', start: 'belt', park: 'rest'};
function scene() { return C.list.filter(function (x) { return x.key === scenePick; })[0]; }

V.setup = {
  open: function () { $('#view').innerHTML = '<div class="head"></div><div class="scroll"></div><div class="askbar"></div>'; if (on()) pullSetup(); },
  timer: function () {
    if (page === 'up') { if (Q.up.phone.state || Q.up.car.state || Q.jobs.length) pull(); return; }
    if (page === 'mind') mindPull();
    if (on() && (sheetKind === 'learn' || !sheetPaint && SCENES.test(page))) api('car/scene', null, true).then(gotScene);
    else if (on() && !sheetPaint && page === 'book') pullBook();
    else if (on() && !sheetPaint && page && !ALONE.test(page)) pullSetup();
  },
  paint: function () {
    if (!$('.head')) return;
    skin(css('--bg'), Q.dark);
    if (page && !ALONE.test(page) && !on()) { away = page; page = ''; }
    var mind = page === 'mind' && MD && MD.on;
    put($('.head'), (page ? '<button class="back" data-do="page:' + above() + '">' + svg('back') + '</button>' : '') + '<h1 class="cut">' + (page === 'one' ? scene().name : page ? NAMES[page] : '设置') + '</h1>'
      + (mind ? (MD.turns.length ? '<button class="tb" data-do="mindClear">清掉聊天</button>' : '') + '<button class="tb" data-do="mindSet">设置</button>' : ''));
    if (!drag) (page === 'mind' ? mindStick : put)($('.scroll'), P[page || 'root']());
    /* 输入框只画一次，打到一半的字不会丢；旁边的按钮单独画 */
    put($('.askbar'), mind ? '<input class="field" id="askText" maxlength="300" enterkeyhint="send" autocomplete="off" placeholder="比如：锁车怎么不响"><div id="askGo"></div>'
      : JIG.on ? '<p class="tip">按住拖动换位置，左上角换，右上角拿掉</p>' + (Object.keys(C.deck).length ? btn('jigBack', '还原') : '') + btn('jigEnd', '完成', 'hi') : '');
    put($('#askGo'), mind && MD.busy === 'ask' ? btn('mindStop', '停', '', 'stop') : btn('mindSend', '问', 'hi'));
  }
};
var P = {
  root: function () {
    var c = on();
    return row('连接', '', c ? esc(Q.car) + ' 已连上' : '没连上', 'page:link')
      + '<div class="sub"><span>手机当话筒</span></div>'
      + set('怎么播', Q.defer ? '车机整段处理过再放，最响，也不会有回声' : '车外比嘴晚一两秒。车窗开着、音量大时可能有一点回声', seg('me.defer', Q.defer ? 1 : 0, [[0, '边说边播'], [1, '说完再播']]))
      + set('一直开着时听多远', ['只认贴着手机说的，适合车里人多、开着窗', '正常说话都听得到', '小声也播，安静时用'][Q.sense], seg('me.sense', Q.sense, [[0, '近'], [1, '适中'], [2, '远']]))
      + row('手机降噪', '用手机自带的降噪，去掉风声和路噪', sw('me.nr', Q.nr))
      + row('一直开着时屏幕常亮', '关掉也能用，锁屏后照样在听', sw('me.awake', Q.awake))
      + '<div class="sub"><span>车机</span></div>'
      + (!c || !U ? '<div class="note">' + (c ? '正在读车机的设置' : '连上车机以后，在这里改车机的设置。') + '</div>'
        : row('响度和音质', '', LOUD[U.loud] + (U.hd.way ? '，高清' : ''), 'page:loud') + row('声音效果', '', FX[S.fx], 'page:fx') + row('车机上怎么喊', '', WAY[S.shout_mode], 'page:way')
          + row('场景音效', '锁车、倒车、安全带、低电量时自动响', '', 'page:scene') + row('悬浮球', '', U.ball.on ? '显示' : '不显示', 'page:ball') + row('车机通用', '外观、演练模式、放歌和唱歌', '', 'page:look'))
      + '<div class="sub"><span>软件</span></div>' + row('AI 助手', '哪里不对先问它，还能帮着认信号', Q.ai ? '已填好' : '没填', 'page:mind') + row('背景', '手机和车机都能换成自己的图片或短视频', '', 'page:bg') + row('软件更新', '', news() ? '有新版 ' + esc(news()) : esc(Q.app), 'page:up')
      + row('上报问题', Q.tell ? '哪里不对，选一下，连同运行记录一起发给作者' : '哪里不对，选一下，连同运行记录打成一包发给别人', '', 'bug')
      + row('导出日志', '只把车机和手机的运行记录打成一包', '', 'logs') + row('退出', '手机端、车机端都能完全退出。车机乱响、卡住时，也在这里让它紧急恢复原厂', '', 'quit') + row('致谢，提意见', '', '', 'page:about');
  },
  link: function () {
    return row(on() ? esc(Q.car) : '没连上车机', on() ? esc(Q.host) + (Q.version ? '，车机端 ' + esc(Q.version) : '') : esc(Q.why), btn(on() ? 'leave' : 'find', on() ? '断开' : '连接', 'small ' + (on() ? '' : 'hi')))
      + row('自己填地址', '找不到车机时用。地址在车机的「设置 → 手机」二维码旁边', '', 'host')
      + (Q.cars.length ? '<div class="sub"><span>配对过的车</span></div>' + Q.cars.map(function (c) { return row(esc(c.name), esc(c.host), btn('forget:' + c.id, '忘掉', 'small')); }).join('') : '')
      + '<div class="note">手机和车机之间的声音、文件都是加密的，只在局域网里走，不经过任何服务器。会连外网的只有两样：查新版、下载新版时连 GitHub，用 AI 助手时连你自己填的那个服务。</div>';
  },
  loud: function () {
    return set('响度', '喇叭已经开到头了，这里是把声音压得更满', seg('car.loud', U.loud, [[0, '自然'], [1, '响亮'], [2, '最响']]))
      + set('音量', '', lvl('talk', '喊话、行车语', S.vol.talk) + lvl('sfx', '音效', S.vol.sfx))
      + row('高清音质', U.hd.way ? '已打开，录音、行车语和音效更清楚' : '要先在车上试一句，听到了再打开', '', 'hd')
      + row('车机话筒降噪', '只对用车机自己的话筒喊话起作用', sw('car.nr', U.nr)) + row('车机话筒加厚', '让实时喊话听起来不那么单薄', sw('car.vb', U.vb));
  },
  fx: function () { return '<div class="note">对喊话和录音起作用，说到一半也能换。</div><div class="pick">' + FX.map(function (n, i) { return '<button class="' + (i === S.fx ? 'cur' : '') + '" data-do="fx:' + i + '">' + n + '</button>'; }).join('') + '</div>'; },
  way: function () {
    return set('车机首页的喊话键', {send: '按住录，松手播出去，最响也最清楚', live: '边说边播，松手就停', rec: '录完先在车里听，满意再播'}[S.shout_mode], seg('way', S.shout_mode, [['send', '松手播出'], ['live', '实时'], ['rec', '录音试听']]))
      + row('方向盘语音键喊话', '长按说话，松手结束', sw('car.vrkey', U.vrkey));
  },
  scene: function () {
    if (!C) { api('car/scene').then(gotScene); return '<div class="note">正在读</div>'; }
    var p = C.past && C.past[0];
    return lvl('scene', '场景音量', C.level) + (C.now ? row('车辆信号', C.trial.on ? '正在试车，还有 ' + clock(C.trial.left) : p ? '最近认出：' + esc(p.name) + '，' + ago(p.at) : '看看车门锁、挡位读到没有', '', 'page:sig') : '') + C.list.map(function (s) {
      return '<div class="row"><div class="ic">' + GLYPH[s.key] + '</div><div data-do="scene:' + s.key + '"><div class="t">' + s.name + '</div><div class="d cut">' + (s.on ? esc(s.sound_name) : s.when) + '</div></div>' + sw('sceneOn.' + s.key, s.on) + '</div>';
    }).join('') + '<div class="note">点名字换声音。</div>';
  },
  one: function () {
    var x = scene();
    function one(o) { return '<button class="cut ' + (o[0] === x.sound ? 'cur' : '') + '" data-do="sceneSound:' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }
    /* 1.9 以前的车机不记怎么排，那就只能挑 */
    function grid(title, set) {
      return '<div class="sub"><span>' + title + '</span></div><div class="pick"' + (C.deck ? ' data-jig="scene" data-set="' + set + '"' : '') + '>' + (set === 'chime' ? one(['default', '默认提示音']) : '') + deck[set].map(function (o) { return C.deck ? jigCell(o[0], one(o)) : one(o); }).join('') + '</div>';
    }
    if (!SAY.list.length) pullSay().then(function () { if (tab === 'setup') V.setup.paint(); });
    var says = SAY.list.filter(function (s) { return s.group; }).sort(function (a, b) { return (b.id === SUIT[x.key]) - (a.id === SUIT[x.key]); });
    var deck = jigDeck({chime: chimes.map(function (c) { return ['chime:' + c.file, c.name]; }), say: says.map(function (s) { return ['say:' + s.id, s.name]; }), own: S.sounds.map(function (s) { return ['lib:' + s.id, s.name]; })}, x.sound);
    var here = x.out === false, t = x.learn || x.teach, more = x.sig === 'ask' ? '。去车机的「场景 → ' + x.name + '」里点「去允许」' : x.sig === 'guess' && t == null ? '。在车机的「场景 → ' + x.name + '」里可以识别真正的信号' : '';
    return row('自动响', esc(x.when + '。' + x.sig_text + more), sw('sceneOn.' + x.key, x.on))
      + (t ? btn('learn:' + t, (C.learned[t] ? '重新识别' : '识别') + LEARN[t].name + '信号', x.sig === 'learn' || x.sig === 'guess' ? 'hi big' : 'big') : '')
      + (x.at == null ? '' : set('剩多少时提醒', '', seg('sceneAt', x.at, [10, 15, 20, 30].map(function (n) { return [n, n + '%']; }))))
      + (x.out == null ? '' : set('在哪响', '', seg('sceneOut', here ? 0 : 1, [[0, '车里'], [1, '车外']])))
      + (x.loop === null ? '' : row('一直响', (x.out === false ? '' : x.key === 'reverse' ? '20 秒后放慢，最多响 90 秒。' : '最多响 20 秒。') + '关掉就只响一次', sw('sceneLoop', x.loop)))
      + btn('sceneTest', here ? '车里试一下' : '车外试一下', here ? 'hi big' : 'go big') + grid(C.deck ? '提示音，长按可以换、可以排' : '提示音', 'chime') + (deck.say.length ? grid('行车语', 'say') : '') + (deck.own.length ? grid('我的声音，长的只放前 20 秒', 'own') : '');
  },
  ball: function () {
    var b = U.ball;
    return row('显示悬浮球', b.on && !b.allowed ? '车机上还要允许「显示在其他应用上层」' : '车机退到桌面或别的软件时出现，按住就能喊话', sw('car.ball', b.on))
      + set('形状', '', seg('car.ball_form', b.form, [['one', '单个球'], ['duo', '带两句'], ['card', '卡片']]) + seg('car.ball_sz', b.size, [['s', '小'], ['m', '中'], ['l', '大']]) + lvl('ball_op', '不用时的深浅', b.op))
      + set('点一下', '按住始终是喊话', seg('car.ball_tap', b.tap, [['open', '打开界面'], ['talk', '直接开麦']])) + row('球面图片', b.pic ? '用着自己的图片' : '默认是话筒图标', b.pic ? '换一张' : '选一张', 'ballPic');
  },
  look: function () {
    return set('车机外观', '', seg('car.theme', S.theme, [['auto', '自动'], ['dark', '深色'], ['light', '浅色']])) + row('演练模式', '所有声音只在车里响，车外听不到', sw('sandbox', S.sandbox))
      + (S.music == null ? '' : row('放歌和唱歌', S.music ? '已打开，在「声音 → 歌曲」里。放一会儿歇一会儿，音量别开到最大' : '长时间放可能损坏车外喇叭，所以平时关着', sw('music', S.music)))
      + row('开机自动运行', '悬浮球和场景音效要用到', sw('car.autostart', U.autostart)) + row('允许别的软件触发', '自动化软件发广播就能放声音', sw('car.ext_play', U.ext_play));
  },
  up: function () {
    var u = Q.up.phone, n = u.ver || Q.up.car.ver;
    return part('phone') + part('car') + (n ? '<div class="sub"><span>' + esc(n) + ' 改了什么</span></div><div class="notes">' + esc(u.notes || Q.up.car.notes || '没有写') + '</div>' : '')
      + (u.state === 'check' || u.state === 'bad' && !u.ver ? '' : '<div class="foot">' + btn('up:check', '检查更新', n ? 'big' : 'hi big') + '</div>')
      + '<div class="note">' + (u.at ? ago(u.at) + '查过。' : '') + '每次打开软件都会查一次。只向 GitHub 问版本号，不上传任何东西。' + (carWay() ? '车机端打开时也会自己查。' : '') + '</div>';
  },
  /* 车辆信号：现在读到什么、试车、最近认出了哪些动作 */
  sig: function () {
    if (!C || !C.now) { api('car/scene').then(gotScene); return '<div class="note">正在读</div>'; }
    var t = C.trial;
    return set('试车', t.on ? '还有 ' + clock(t.left) + '。去锁车、解锁，踩住刹车挂一下倒挡，认出一个就念一声「听到，锁车」。做了没念的，点下面对应的，好在日志里对时间' : '打开后的一刻钟里，认出一个动作就念一声，在车外也听得到。同时存下车外系统的日志，没认出来的，导出日志来查',
        t.on ? '<div class="pick three">' + MARKS.map(function (m) { return '<button data-do="mark:' + m + '">' + m + '</button>'; }).join('') + '</div>' + btn('trial:0', '结束试车', 'hi') : btn('trial:1', '开始试车', 'hi'))
      + '<div class="sub"><span>现在</span></div><div class="now">' + C.now.map(function (x) { return '<div><div class="d">' + esc(x[0]) + '</div><div class="t cut">' + esc(x[1]) + '</div></div>'; }).join('') + '</div>'
      + '<div class="sub"><span>最近认出的</span>' + (C.past.length ? '<button data-do="pastClear">清掉</button>' : '') + '</div>'
      + (C.past.length ? C.past.map(function (p) { return row(esc(p.name), esc(p.did), '<span class="v n">' + when(p.at) + ':' + two(new Date(p.at).getSeconds()) + '</span>'); }).join('') : '<div class="note">还没有认出过。锁一次车再回来看，这里应该会多出「锁车」和「解锁」。</div>')
      + (S.ai == null ? '' : row('信号记忆库', '认准过的信号都记在这里，以后认得出就自己用上', '', 'page:book') + (Q.ai ? row('不知道哪里不对', '让 AI 照着现在的情况看一遍', '', 'mindHelp') : ''));
  },
  /* 信号记忆库：认出来过的都在这里，哪些好使、哪些试过不对。手机里另存着一份，连上就合到一起 */
  book: function () {
    if (!BK) { pullBook(); return '<div class="note">正在读</div>'; }
    return '<div class="note">哪个信号就是锁车、挂挡，认准过的都记在这里，以后认得出就自己用上。手机里也存着一份，车机恢复出厂、换了车机，连上手机就能带回去。</div>' + bookView(BK, item, 'small');
  },
  mind: function () {
    if (!MD) { mindPull(); return '<div class="note">正在读</div>'; }
    if (!MD.on) return mindIntro() + btn('mindSet', '填设置', 'hi big') + mindShare();
    return '<div class="sub"><span class="cut">' + esc(mindName()) + '</span></div>' + (MD.turns.length || MD.busy === 'ask' ? mindTalk() : mindQuick() + mindShare() + mindNote());
  },
  bg: function () {
    var b = BG && BG.on ? BG : null, c = on() && S.bg, cb = c && c.on && CB && CB.on ? CB : null;
    if (bgSeq !== Q.bg.seq + '/' + (c ? c.seq : '')) pullBack();
    /* x = 现在铺着的，没有是空。自带的那张不用取景 */
    function paper(t, d, crop, who, x, stock) {
      var mine = x && !x.own;
      return '<div class="paper">' + crop + '<div><div class="t">' + t + '</div><div class="d">' + d + '</div>' + btn('bgPick:' + who, mine ? '换一个' : '选图片或视频', 'hi') + (mine && who === 'me' ? btn('bgAgain', '调整') : '')
        + (stock && !(x && x.own) ? btn('bgOwn:' + who, '用自带的') : '') + (x ? btn('bgOff:' + who, '不用背景') : '') + '</div></div>';
    }
    function none(f) { return '<div class="crop none" style="' + backSize({frame: f}, 1.5, 2.7) + '">' + svg('pic') + '</div>'; }
    return paper('手机', b && b.own ? '自带的，白天夜里各一张' : b ? esc(b.name) + (b.kind === 'vid' ? '，视频不放声音' : '') : '尺寸不合适也没关系，挑好以后再取景', b ? '<div class="crop" style="' + backSize(b, 1.5, 2.7) + '">' + backHtml(b, Q.dark, GHOST.phone) + '</div>' : none(Q.bg.frame), 'me', b, true)
      + (c ? paper('车机', cb && cb.own ? '自带的，白天夜里各一张' : cb ? esc(cb.name) : c.on ? '用着自己的图片' : '按车机屏幕的样子取景，传过去就换上', none(c.frame), 'car', cb || (c.on ? c : null), CB && CB.stock) + jobs('bg') : '<div class="note">' + (on() ? '车机端更新到 1.7 以后，也能在这里换车机的背景。' : '连上车机以后，也能在这里换车机的背景。') + '</div>')
      + '<div class="note">图片、视频只留在手机和车机里。视频最长用前 60 秒，循环播，不放声音。</div>';
  },
  about: function () {
    return '<div class="gift"><img src="thanks.png"><h2>谢谢支持</h2><p>觉得好用，想请作者喝杯咖啡，就用微信扫一扫。完全自愿，给不给都一样用，功能没有区别。</p>' + btn('thanks', '存到相册，再用微信扫', '', 'down') + '</div>'
      + row('提意见、报问题', '哪里不好用、想加什么，都欢迎。到 GitHub 上写一条 issue 就行', '', 'issues')
      + row('车外喊话手机端 ' + esc(Q.app), '坦克 400 Hi4-T 自用版，和车机端是同一个项目，代码公开')
      + '<div class="sub"><span>站在这些项目上</span></div>'
      + row('car-outward-speaker', '作者 yonah0704，MIT 许可。车外喇叭怎么接通、车机上怎么在线更新，都是从它学来的') + row('车外喊话 Pro', '行车语、悬浮卡片的思路参考了它的功能，代码和声音是另外做的')
      + row('Kokoro-82M、sherpa-onnx', '行车语的男声女声，Apache 2.0 许可') + row('思源黑体、Barlow Condensed', '界面字体，SIL OFL 1.1 许可')
      + '<div class="note">车外喇叭声音不小。居民区、学校、医院附近和夜间请少用，行驶中请让乘客操作。</div>';
  }
};

/** 新版传给车机以后怎么办：0 车机端不到 1.5，只能放进 Download；1 要在车机上点安装；2 从 1.6 起自己换上 */
function carWay() { var v = Q.up.car.now; return /^1\.[0-4]\./.test(v) ? 0 : /^1\.5\./.test(v) ? 1 : 2; }

/** 一个安装包：现在是哪一版，下一步能做什么 */
function part(who) {
  var u = Q.up[who], car = who === 'car', st = u.state, text, bar = '', act = '';
  var job = car && Q.jobs.filter(function (j) { return j.up && /-car-[\d.]+\.apk$/.test(j.name); }).pop(), busy = job && (job.state === 'run' || job.state === 'wait');
  if (!u.now) text = '连过一次车机才知道它是哪一版';
  else if (st === 'check') text = '正在问 GitHub 有没有新版';
  else if (st === 'get') {
    text = '正在下载 ' + esc(u.ver) + '，' + mb(u.done) + ' / ' + mb(u.size) + '。断了会接着下';
    bar = u.done / u.size;
    act = btn('up:cancel:' + who, '不下了');
  } else if (st === 'swap') {
    var wait = Q.jobs.some(function (j) { return j.state === 'run' || j.state === 'wait'; }) || Q.up.car.state === 'get' ? '等手上的文件传完' : Q.always ? '等话筒关了' : '';
    text = esc(u.ver) + ' 准备好了，' + (wait ? wait + '，软件会自己重新打开' : '马上重新打开');
    act = wait ? btn('up:now', '不等了，马上换') : '';
  } else if (st === 'bad') { text = esc(u.why); act = btn(u.ver ? 'up:go:' + who : 'up:check', '再试一次', 'hi'); }
  else if (!u.ver) text = u.at ? '已经是最新' : '还没查过';
  else if (u.fell) { text = esc(u.ver) + ' 换上以后没起来，已经退回来了。可以再试一次，也可以等下一版'; act = btn('up:go:' + who, '再试一次'); }
  else if (st !== 'ready' || !car && !u.sys) { text = '有新版 ' + esc(u.ver) + (u.skip ? '，不再提醒' : ''); act = btn('up:go:' + who, '更新，' + mb(u.size), 'hi', 'down'); }
  else if (!car) { text = esc(u.ver) + ' 下好了，这一版要在手机的安装画面上点一下。设置和配对都留着'; act = btn('up:install', '安装', 'hi'); }
  else if (busy) { text = '正在把 ' + esc(u.ver) + ' 传给车机'; bar = job.size > 0 ? job.done / job.size : 0; act = btn('drop:' + job.id, '不传了'); }
  else if (job && job.state === 'ok') { text = job.kind !== 'update' ? '这一版车机端还不会自己装。安装包放进车机的 Download 了，用沙发管家装' : esc(u.ver) + ' 传到车机了，' + (job.tap ? '去车机屏幕上点「安装」' : '车机闲下来就自己换上'); act = btn('up:push', '再传一次'); }
  else { text = (job && job.why ? esc(job.why) + '。' : '') + esc(u.ver) + ' 下好了，' + (!on() ? '连上车机就能传过去' : ['传过去以后，在车机上用沙发管家装', '传过去以后，在车机屏幕上点「安装」', '传过去以后，车机会自己换上'][carWay()]); act = on() ? btn('up:push', '传给车机', 'hi') : btn('goTalk', '去连接', 'hi'); }
  return set((car ? '车机端 ' : '手机端 ') + esc(u.now) + (car && u.now && !on() ? '（上次连着时）' : ''), text, (bar === '' ? '' : '<div class="prog"><i style="width:' + (bar * 100).toFixed(1) + '%"></i></div>') + act);
}

/** 打开软件时发现新版，弹出来问。手机和车机一起问、一起更新。关掉就是「忽略」，下次打开再问 */
var upping = null, sheetAt = 0, touchAt = 0;
function upSheet() {
  upping = null;
  sheet('软件更新', function () {
    if (upping) return upping.map(part).join('');
    var a = olds().filter(function (w) { return w === 'phone' || on(); }), p = Q.up.phone, c = Q.up.car, u = Q.up[a[0]] || p;
    var way = ['手机下好放进车机的 Download，再在车机上用沙发管家装。', '手机下好传过去，再到车机屏幕上点「安装」。', '手机下好传过去，车机闲下来自己换上。'][carWay()];
    return '<h1 class="ver">有新版 ' + esc(u.ver) + '</h1><p class="para">'
      + (a.length > 1 ? '手机是 ' + esc(p.now) + '，车机是 ' + esc(c.now) + '，一起更新。' + (carWay() === 2 ? '两边都会自己重新打开，设置都留着。' : '车机那份，' + way)
        : a[0] === 'car' ? '车机还是 ' + esc(c.now) + '。' + way : '现在是 ' + esc(p.now) + '。更新后软件会自己重新打开，设置和配对都留着。')
      + '</p><div class="notes">' + esc(u.notes) + '</div>' + btn('upGo', '更新', 'hi big', 'down') + '<div class="foot">' + btn('close', '忽略') + btn('upSkip', '忽略此版本') + '</div>';
  });
  sheetAt = Date.now();
  sheetKind = 'up';
  onClose = function () { if (!upping) tellBoth('later'); upping = null; };
}
function tellBoth(op) { api('me/up', {op: op, who: 'car'}); return api('me/up', {op: op, who: 'phone'}).then(pull); }
/** 手上没事的时候才弹 */
function popUp() {
  if (sheetPaint || press || drag || Q.always || Q.busy || S && (S.now || S.talk.on) || Date.now() - touchAt < 1200) return;
  if (Q.up.phone.ask || Q.up.car.ask && on() && !Q.up.phone.state) upSheet();
}

function hostSheet() {
  sheet('自己填地址', function () {
    return '<p class="para">车机的「设置 → 手机 → 显示二维码」旁边写着地址，填冒号前面那一段。</p><input class="field" id="hostText" inputmode="decimal" placeholder="例如 192.168.43.1" value="' + esc(Q.host || (Q.cars[0] ? Q.cars[0].host : '')) + '"><div class="foot">' + btn('hostGo', '连接', 'hi') + '</div>';
  });
  $('#hostText').focus();
}

function hdSheet() {
  hdStep = 0;
  sheet('高清音质', function () {
    if (!U) return '<p class="para">正在读车机的设置</p>';
    if (U.hd.way) return '<p class="para">现在录音、行车语和音效都用高清播。边说边播为了跟得上嘴，仍然是普通音质。</p><div class="foot">' + btn('hdOp:off', '换回普通') + btn('hdOp:again', '放一句听听', 'go') + '</div>';
    if (!U.hd.can) return '<p class="para">车外喇叭还没接通，或者车外系统不支持自己取文件，暂时用不了高清。</p><div class="foot">' + btn('close', '知道了', 'hi') + '</div>';
    if (hdStep === 3) return '<p class="para">两种方式都没有声音，说明这台车放不了高清。继续用普通音质就好，响度设置照样有效。</p><div class="foot">' + btn('close', '知道了', 'hi') + '</div>';
    if (hdStep) return '<p class="para">第 ' + hdStep + ' 种方式。车外说话了吗？要到车外或者开着车窗听。</p><div class="foot">' + btn('hdOp:no', '没有声音') + btn('hdOp:play', '再放一次') + '</div><div class="foot">' + btn('hdOp:yes', '听清了，打开高清', 'hi') + '</div>';
    return '<p class="para">高清带的细节多得多，字音更清楚。这台车能不能放，要听了才知道：先放一句普通的，再放一句高清的。</p><div class="foot">' + btn('hdOp:plain', '普通的') + btn('hdOp:play', '高清的', 'go') + '</div>';
  });
  sheetKind = 'hd';
}

/** 放歌、唱歌会伤喇叭：说清楚，再点一次才打开 */
function musicSheet() {
  sheet('打开放歌和唱歌？', function () {
    return '<p class="para big">' + svg('warn') + '车外喇叭是放提示音用的，不是音响。长时间放歌、唱歌会让它一直发热，有损坏的风险。</p><p class="para">一定要用的话，放一会儿歇一会儿，音量别开到最大。</p>'
      + '<div class="foot">' + btn('close', '先不打开', 'hi') + btn('musicOn', '我知道风险，打开') + '</div>';
  });
}

/** 一直开着，车里的声音都会送出去，离喇叭近了还会绕圈：头一次先说清楚，再点一次才换过去 */
function openSheet() {
  sheet('换成一直开着？', function () {
    return '<p class="para big">' + svg('warn') + '打开以后，手机听到有人说话就播到车外。车里聊天、放广播的声音也可能播出去，用完记得关。</p><p class="para">手机别放在车外喇叭旁边：放出来的声音又被手机听见，会一遍遍重复。听到重复就关掉，离远一点。</p>'
      + '<p class="para">五分钟没人说话、车外连着响半分钟没停，或者开满半小时，会自己关掉。</p><div class="foot">' + btn('close', '还是按住说', 'hi') + btn('modeOk', '知道了，换过去') + '</div>';
  });
}

/** 退出。车机的屏幕点不动了，从这里也能让它退出、恢复 */
var leaving = '';
function quitSheet() {
  leaving = '';
  sheet('退出', function () {
    if (leaving === 'car') return '<p class="para">车机端的声音已经停了，收拾好放在车外系统里的文件就自己关掉。要用时在车机上打开「车外喊话」，手机会自己连上。</p><div class="foot">' + btn('close', '知道了', 'hi') + '</div>';
    if (leaving === 'ask') return '<p class="para">车机上的声音马上停，自动响的全部关掉，放在车外系统里的文件清掉，旧版本换过的原厂锁车音换回去，然后车机端退出，开机也不再自己运行。车机自己的设置不动。</p>'
      + '<p class="para">录音、音效、配对过的手机都留着，别的设置回到刚装好的样子。以后在车机上打开软件就能接着用。</p><div class="foot">' + btn('close', '先不恢复') + btn('quitGo:factory', '紧急恢复', 'hi') + '</div>';
    var old = on() && /^1\.([0-7]|8\.0)\b/.test(Q.version);         // 车机端 1.8.1 以前没有这两样
    return '<div class="stack">' + btn('quitGo:me', '退出手机端', '', 'off') + (on() && !old ? btn('quitGo:car', '让车机端退出', '', 'off') + btn('quitGo:ask', '让车机紧急恢复原厂', '', 'warn') : '') + '</div>'
      + '<p class="para">' + (old ? '车机端更新到 1.8.1 以后，在这里也能让它退出、紧急恢复原厂。' : on() ? '车机端退出以后，悬浮球、场景音都不再工作，下次开机照常运行。乱响、卡住、怎么都停不下来，就用紧急恢复原厂。' : '连上车机以后，在这里也能让车机端退出。') + '</p>';
  });
}

/**
 * 上报问题：选一个最像的，说两句（不说也行），点一下就连日志一起发给作者，换回一个编号。
 * 作者那边没开通时，打好包由人自己发出去
 */
var WHAT = ['停不下来', '不该响的响了', '该响的没响', '车外没声音', '连不上', '装不上、更新不了', '卡住、闪退', '别的'], bug = {what: '', text: '', reach: '', go: false};
/** 重画之前先把写了一半的收好 */
function bugKeep() { ['text', 'reach'].forEach(function (k) { var e = $('#bug_' + k); if (e) bug[k] = e.value; }); }
function logJob() { return Q.jobs.filter(function (x) { return x.kind === 'log'; }).pop(); }
function bugSheet() {
  var j = logJob();
  bug.go = !!j && j.told && (j.state === 'wait' || j.state === 'run');
  sheet('上报问题', function () {
    var j = logJob(), run = !j || j.state === 'wait' || j.state === 'run';
    if (!bug.go) return '<div class="pick">' + WHAT.map(function (t, i) { return '<button class="' + (t === bug.what ? 'cur' : '') + '" data-do="bugWhat:' + i + '">' + t + '</button>'; }).join('') + '</div><div style="height:.1rem"></div>'
      + '<textarea class="field" id="bug_text" maxlength="500" placeholder="几点、在做什么、听到什么，不写也行">' + esc(bug.text) + '</textarea><div style="height:.1rem"></div>'
      + '<input class="field" id="bug_reach" maxlength="60" autocomplete="off" placeholder="怎么联系你，不填也行" value="' + esc(bug.reach) + '">'
      + '<p class="para">' + (Q.tell ? '点了才会发，只发给作者。' : '') + '里面有设备名称、局域网地址、传过的文件名和最近点过什么，没有录音，没有配对钥匙。' + (on() ? '' : '现在没连车机，只有手机的记录，连上再报更容易查清楚。') + '</p>'
      + '<div class="foot">' + btn('close', '先不报') + btn('bugGo', Q.tell ? '发给作者' : '打包，发给别人', 'hi') + '</div>';
    if (run) return '<p class="para">' + (j && j.packed ? '包打好了，正在发给作者。' : on() ? '车机正在自己检查一遍，再连同最近几天的运行记录一起取过来，大约要二十秒。只读取，不改车上任何东西。' : '正在打包。') + (Q.tell ? '可以关掉这一页，编号在「文件」里也看得到。' : '') + '</p>';
    if (j.state === 'bad') return '<p class="para">' + esc(j.why) + '。</p><div class="foot">' + btn('bugGo', '再试一次', 'hi') + '</div>';
    var less = j.why ? '<p class="para">这一包里只有手机的记录，没有车机的：' + esc(j.why) + '。</p>' : '';
    if (j.no) return '<p class="para told">发给作者了，编号 <b>' + esc(j.no) + '</b></p><p class="para">想追问进展，把编号告诉作者就行。</p>' + less + '<div class="foot">' + btn('close', '知道了', 'hi') + '</div>';
    if (j.fail) return '<p class="para">没发出去：' + esc(j.fail) + '。日志包还在手机上。</p>' + less + '<div class="foot">' + btn('share', '发给别人') + btn('bugAgain', '再发一次', 'hi') + '</div>';
    return '<p class="para">打包好了' + (j.kept ? '，也存到了手机的「下载」：' + esc(j.name) : '') + '。写的那几句也在里面。</p>' + less + '<div class="foot">' + btn('close', '知道了') + btn('share', '发给别人', 'hi') + '</div>';
  });
}

/** 导出日志。车机上点「发到手机」时也会打开它 */
function logSheet() {
  sheet('导出日志', function () {
    var j = logJob();
    if (!j || j.state === 'wait' || j.state === 'run') return '<p class="para">' + (on() ? '车机正在自己检查一遍，再连同最近几天的运行记录一起取过来，大约要二十秒。只读取，不改车上任何东西。可以关掉这一页，好了在「文件」里。' : '正在打包') + '</p>';
    if (j.state === 'bad') return '<p class="para">' + esc(j.why) + '。</p><div class="foot">' + btn('logGo', '再试一次', 'hi') + '</div>';
    return '<p class="para">' + (j.kept ? '存到手机的「下载」了：' + esc(j.name) : '打包好了。没有存储权限，没存进手机的「下载」，直接发给别人就行。') + '</p>' + (j.why ? '<p class="para">这一包里只有手机的记录，没有车机的：' + esc(j.why) + '。</p>' : '')
      + '<p class="para">里面有设备名称、局域网地址、传过的文件名和最近点过什么，没有录音，没有配对钥匙。</p><div class="foot">' + btn('logGo', '再导一次') + btn('share', '发给别人', 'hi') + '</div>';
  });
}
window.__logs = function () { pull().then(logSheet); };

/* ---------- 最近说过的、识别信号、背景 ---------- */

/** 最近说过的 10 句：车里喊的、手机喊的都在。挑一句再听、再播、存成预设 */
var TK = null, tk = '';
function pullTakes() { return api('car/takes', null, true).then(function (d) { if (!d.ok) return; TK = d.list || []; if (sheetKind === 'takes') sheetPaint(); }); }
function theTake() { return TK.filter(function (x) { return x.id === tk; })[0] || TK[0]; }
function takesSheet() {
  TK = null;
  tk = '';
  sheet('最近说过的', function () {
    if (!TK) return '<p class="para">正在读</p>';
    if (!TK.length) return '<p class="para">还没有。在车里喊的、用手机喊的，每一句都会自动留在车机里，留最近 10 句，再说新的，最早的那句就没了。</p>';
    var x = theTake(), k = x.name && S.sounds.filter(function (s) { return s.voice && s.name === x.name; })[0];
    return '<div class="ten">' + TK.map(function (t) {
      return '<button class="' + (t === x ? 'cur' : '') + '" data-do="had:' + t.id + '"><div class="at"><div class="n">' + when(t.at) + '</div><div class="d cut">' + esc(t.from || '车里') + (t.name ? '，已存' : '') + '</div></div>' + tinyWave(t.wave) + '<div class="n' + (t.dur < 60000 ? ' s' : '') + '">' + span(t.dur) + '</div></button>';
    }).join('') + '</div><div class="foot">' + btn('hadOp:listen', '车里听', '', 'play') + (S.now && S.now.id === 'take:' + x.id ? btn('hadOp:stop', '停止', 'go', 'stop') : btn('hadOp:out', '播到车外', 'go')) + '</div>'
      + '<div class="foot">' + btn('hadOp:drop', '删掉这句') + (k ? btn('hadOp:see', '已存，去看看') : btn('hadOp:save', '存为预设', 'hi')) + '</div>';
  });
  sheetKind = 'takes';
  pullTakes();
}

/** 跟着声音做两遍动作，把真正的信号找出来。声音由车机念，车里车外都听得到。画什么、说什么在 learn.js 里 */
function learnSheet(topic) {
  learnSheet.topic = topic;
  learnSheet.fresh = false;
  sheet('识别' + LEARN[topic].name + '信号', function () {
    if (!on() || !C) return '<p class="para">和车机断开了。车机那边还在继续，听着提示做完就行。</p>';
    return learnView(C.learn, topic, {known: C.learned[topic], item: item, small: 'small', ai: S.ai == null ? null : Q.ai || S.ai, wait: asked && asked.topic === topic, fresh: learnSheet.fresh,
      file: '刚才的记录都存在车机里了。总认不对的话，在「设置 → 导出日志」里打包，发给人分析。'});
  });
  sheetKind = 'learn';
}
/** 让 AI 挑：手机上填了 AI 就由手机去问，车机没连外网也行。asked = 正在问的 {topic, id} */
var asked = null;
function askPick(t) {
  function no() { asked = null; if (sheetPaint) sheetPaint(); }
  asked = {topic: t};
  sheetPaint();
  api('car/scene/learn', {op: 'prompt', topic: t}).then(function (d) {
    if (!d.ok) return no();
    return mindPull({op: 'once', messages: d.messages}).then(function (m) { if (!m.ok) return no(); asked.id = m.once.id; mindShow(); });
  });
}
/** 问完了，回答交给车机去核对 */
function askedBack(o) {
  var t = asked.topic;
  asked = null;
  if (!o.bad) return api('car/scene/learn', {op: 'answer', topic: t, text: o.text}).then(gotScene);
  toast(o.bad);
  if (sheetPaint) sheetPaint();
}

/** 信号记忆库，车机那份。手机自己存的那份由 Twin.java 去合 */
var BK = null;
function pullBook(b) { return api('car/book', b, !b).then(function (d) { if (d.ok) BK = d; if (tab === 'setup' && page === 'book') V.setup.paint(); return d; }); }

/* 现在用着的背景，没读到是 null：BG 手机的，CB 车机的；ED 正在取景的，给谁的 */
var BG = null, CB = null, bgSeq = '', ED = null;
function pullBack() {
  var c = on() && S.bg;
  bgSeq = Q.bg.seq + '/' + (c ? c.seq : '');
  function got() { if (tab === 'setup' && page === 'bg') V.setup.paint(); }
  api('me/bg', null, true).then(function (d) { BG = d.bg; got(); });
  if (c) api('car/bg', null, true).then(function (d) { CB = d.bg || null; got(); });
}
/** 挑好了：先收拾一下（转正、缩到够用），再取景。to = me 手机自己用 / car 传给车机 */
function backTake(to, name) {
  sheet(to === 'car' ? '车机的背景' : '手机的背景', function () { return '<h1 class="ver"><i class="spin"></i>正在收拾</h1><p class="para">' + esc(name) + '。图片一两秒，视频要久一点。</p>'; });
  sheetKind = 'back';
  api('me/bg/take', {to: to}).then(function (d) {
    if (sheetKind !== 'back') return;
    if (!d.ok) return closeSheet();
    if (to === 'car') { if (!on() || !S.bg) { closeSheet(); return toast('和车机断开了，连上再来一次'); } d.bg.frame = S.bg.frame; }
    backSheet(d.bg, to, true);
  });
}
/** 取景。fresh = 刚挑的，点「用这个」才换上；不然是调现在这个 */
function backSheet(b, to, fresh) {
  var car = to === 'car', dark = car ? S.dark : Q.dark;
  var html = '<div class="edit"><div class="crop" style="' + backSize(b, 3.5, Math.max(2, Math.min(3.5, innerHeight / unit() - 5.3))) + '">' + backHtml(b, dark, car ? GHOST.car : GHOST.phone) + '</div></div><div class="ctl"><div class="how"></div>' + lvl('bg_z', '大小', 0) + '<div class="rest"></div>'
    + lvl('bg_show', '背景亮度', b.show) + '</div><div class="foot">' + (fresh ? btn('bgPick:' + to, '换一个') : btn('close', '不改了')) + btn('bgUse', car ? '传给车机' : fresh ? '用这个' : '保存', 'hi') + '</div>';
  sheet(car ? '车机的背景' : '手机的背景', function () { return html; });
  ED = backEdit($('#sheet .crop'), b, dark, function () {
    var el = $('[data-lvl=bg_z]'), gap = backGap(b);
    $('i', el).style.width = ED.at() * 100 + '%';
    $('b', el).textContent = Math.round(b.z * 100) + '%';
    put($('.how'), seg('bgFit', Math.abs(b.z - 1) < 0.004 ? '1' : Math.abs(b.z - ED.least) < 0.004 ? '0' : '', [['1', '铺满'], ['0', '完整显示']]));
    put($('.rest'), gap ? seg('bgFill', b.fill, [['soft', '模糊填边'], ['color', '纯色填边'], ['stretch', '拉伸']]) + (b.fill === 'color' ? '<div class="inks">' + [''].concat(INKS).map(function (c) {
      return '<button class="' + (c === b.color ? 'cur' : '') + '" data-do="bgInk:' + c + '" style="background:' + (c || b.auto) + '">' + (c ? '' : '自动') + '</button>'; }).join('') + '</div>' : '')
      : '<p class="para">拖动画面换位置，两根手指张开、捏合改大小。</p>');
  });
  ED.fresh = fresh;
  ED.to = to;
  ED.draw();
}

function fileSheet(f) {
  var sure = false;
  sheet(f.name, function () {
    return '<p class="para">' + mb(f.size) + (/\.apk$/i.test(f.name) ? '。安装包要在车机的文件管理里点开安装。' : '') + '</p><div class="foot">' + btn('rmFile', sure ? '确定删除' : '从车机删除', sure ? 'go' : '') + btn('getFile:' + f.name, '存到手机', 'hi') + '</div>';
  });
  fileSheet.f = f;
  fileSheet.sure = function () { var was = sure; sure = true; sheetPaint(); return was; };
}

// ------------------------------------------------------------------ 点击

function refresh() { return pull(); }
var Do = {
  close: closeSheet,
  goTalk: function () { go('talk'); },
  find: function () { api('me/find').then(pull); },
  wifi: function () { api('me/wifi'); },
  join: function (v) { var i = v.lastIndexOf(':'); api('me/join', {host: v.slice(0, i), port: +v.slice(i + 1)}).then(pull); },
  cancel: function () { api('me/cancel'); },
  leave: function () { api('me/leave').then(pull); },
  forget: function (id) { api('me/forget', {id: id}).then(pull); },
  host: hostSheet,
  hostGo: function () { api('me/join', {host: $('#hostText').value}).then(function (d) { if (d.ok) { closeSheet(); page = ''; go('talk'); } }); },
  mic: function () { api('me/mic'); },
  mode: function (v) {
    if (v === 'open' && !Q.opened) return openSheet();
    if (Q.always) api('me/always', {on: false});
    api('me/set', {mode: v}).then(pull);
  },
  modeOk: function () { closeSheet(); api('me/set', {mode: 'open', opened: true}).then(pull); },
  defer: function (v) {
    api('me/set', {defer: v === '1'}).then(pull);
    toast(v === '1' ? '说完再播：最响，没有回声，车外晚几秒响' : '边说边播：车外比嘴晚一两秒');
  },

  say: function (ref) {
    if (S.now && S.now.id === ref) return api('car/stop', {sound: true}).then(refresh);
    api('car/play', {ref: ref}).then(refresh);
  },
  who: function (v) { api('car/settings', {say_who: v}).then(pullSay); },
  kind: function (v) { kind = v; if (v === 'song') pullSong(true); V.sound.paint(); $('.scroll').scrollTop = 0; },
  builtins: function () { api('car/sound/builtins').then(refresh); },
  add: addSheet, rec: recSheet, tts: ttsSheet,
  pick: function (type) { closeSheet(); forBall = false; forBack = ''; api('me/pick', {type: type}); },
  send: send,
  item: itemSheet,
  rename: function (id) { api('car/sound/rename', {id: id, name: $('#newName').value}).then(function () { closeSheet(); refresh(); }); },
  del: function (id) { if (itemSheet.sure()) api('car/sound/delete', {id: id}).then(function () { closeSheet(); refresh(); }); },
  take: function (id) {
    var x = S.sounds.filter(function (s) { return s.id === id; })[0];
    api('me/get', {kind: 'sound', id: id, name: x.name + '.wav'}).then(function (d) { if (d.ok) { closeSheet(); toast('正在存到手机的「下载」'); } });
  },
  recDo: function (op) {
    if (op === 'play') return api('me/rec', {op: 'play'});
    var n = $('#recName').value;
    toast(op === 'save' ? '正在存' : '正在送到车外');
    api('me/rec', {op: op, name: n}).then(function (d) { if (!d.ok) return; if (op === 'save') { closeSheet(); toast('已存进「行车语 → 我的」'); } refresh(); });
  },
  ttsDo: function (op) {
    var t = $('#ttsText').value.trim();
    if (!t) return toast('先打几个字');
    $('#ttsText').blur();
    toast('手机正在念');
    api('me/tts', {op: op, text: t}).then(function (d) { if (!d.ok) return; if (op === 'save') { closeSheet(); toast('已存进「行车语 → 我的」'); } refresh(); });
  },

  takes: takesSheet,
  had: function (id) { tk = id; sheetPaint(); },
  hadOp: function (op) {
    var x = theTake(), ref = 'take:' + x.id;
    if (op === 'listen') return api('car/listen', {ref: ref});
    if (op === 'out') return api('car/play', {ref: ref}).then(refresh);
    if (op === 'stop') return api('car/stop', {sound: true}).then(refresh);
    if (op === 'see') { closeSheet(); kind = 'say'; go('sound'); return; }
    if (op === 'drop') return api('car/takes/drop', {id: x.id}).then(function () { tk = ''; pullTakes(); refresh(); });
    api('car/takes/save', {id: x.id}).then(function (d) { if (d.ok) toast('存好了，在「声音 → 行车语 → 我的」：' + d.name + '。长按可以改名'); refresh().then(pullTakes); });
  },

  music: function (v) { if (v === '1') musicSheet(); else api('car/settings', {music_on: false}).then(refresh); },
  musicOn: function () { api('car/settings', {music_on: true, sure: true}).then(function (d) { closeSheet(); if (d.ok) toast('打开了，在「声音 → 歌曲」里'); refresh(); }); },
  song: function (id) { api(M && M.track && M.track.id === id ? 'car/music/toggle' : 'car/music/play', {id: id}).then(later); },
  toggle: function () { api('car/music/toggle').then(later); },
  step: function (d) { api('car/music/step', {d: +d}).then(later); },
  sing: function () { go('talk'); toast(M && M.playing ? '歌放着，' + (Q.mode === 'open' ? '点一下' : '按住') + '就能唱' : '先放歌，再来这里开麦'); },

  open: function (id) { api('me/open', {id: +id}); },
  drop: function (id) { api('me/drop', {id: +id}).then(pull); },
  carFile: function (i) { fileSheet(D.list[+i]); },
  getFile: function (name) { api('me/get', {kind: 'file', name: name}).then(function (d) { if (d.ok) { closeSheet(); go('file'); pull(); } }); },
  rmFile: function () { if (fileSheet.sure()) api('me/rm', {kind: 'file', name: fileSheet.f.name}).then(function (d) { closeSheet(); if (d.ok) pullFiles(); }); },

  page: function (p) {
    jigEnd();
    page = p;
    if (p === 'mind') mindPull(); else if (SCENES.test(p)) api('car/scene', null, true).then(gotScene); else if (p === 'book') pullBook(); else if (p && on()) pullSetup();
    V.setup.paint();
    $('.scroll').scrollTop = p === 'mind' && MD && MD.turns.length ? 1e6 : 0;
  },
  fx: function (v) { api('car/fx', {mode: +v}).then(refresh); },
  way: function (v) { api('car/shout_mode', {mode: v}).then(refresh); },
  sandbox: function (v) { api('car/settings', {mode: v === '1' ? 'sandbox' : 'qnx'}).then(refresh); },
  scene: function (k) { scenePick = k; Do.page('one'); },
  jigSwap: jigSwap, jigDrop: jigDrop, jigTake: jigTake, jigAdd: jigAdd, jigBack: jigBack, jigEnd: jigEnd,
  sceneSound: function (ref) { api('car/scene/set', {key: scenePick, sound: ref}).then(gotScene); },
  sceneLoop: function (v) { api('car/scene/set', {key: scenePick, loop: v === '1'}).then(gotScene); },
  sceneTest: function () { api('car/scene/test', {key: scenePick}); },
  ballPic: function () { api('me/pick', {type: 'image/*'}); forBall = true; forBack = ''; },
  sceneOut: function (v) { api('car/scene/set', {key: scenePick, out: v === '1'}).then(gotScene); },
  sceneAt: function (v) { api('car/scene/set', {key: scenePick, at: +v}).then(gotScene); },
  trial: function (v) { api('car/scene/trial', {on: v === '1'}).then(gotScene); },
  mark: function (m) { api('car/scene/trial', {mark: m}).then(gotScene); toast('记下了：' + m); },
  pastClear: function () { api('car/scene/trial', {clear: true}).then(gotScene); },
  learn: learnSheet,
  learnOp: function (op) {
    var t = learnSheet.topic, b = {op: op, topic: t};
    if (op === 'ai' && Q.ai) return askPick(t);
    if (op === 'again') { if (LEARN[t].number) { learnSheet.fresh = true; return sheetPaint(); } b.op = 'start'; }
    else if (op === 'start' && LEARN[t].number) { b.n = +$('#lowNow').value; if (!(b.n >= 1 && b.n <= 100)) return toast('填仪表上写的电量，1 到 100'); $('#lowNow').blur(); }
    api('car/scene/learn', b).then(function (d) { learnSheet.fresh = false; gotScene(d); });
  },
  learnUse: function (i) { var again = LEARN[learnSheet.topic].again; api('car/scene/learn', {op: 'use', index: +i}).then(function (d) { closeSheet(); gotScene(d); toast('好了，' + again); }); },
  bookOp: function (v) { pullBook(bookAsk(BK, v)).then(function () { api('car/scene', null, true).then(gotScene); }); },

  mindSend: function () { var el = $('#askText'), t = el.value.trim(); if (!t) return toast('先打几个字'); el.value = ''; el.blur(); mindAsk(t).then(function (d) { if (!d.ok) el.value = t; }); },
  mindHelp: function () { mindAsk(QUICK[7][1]); },
  mindKey: function () { api('me/key', {url: SITES[MF.site].key}); },

  bgPick: function (to) { forBall = false; forBack = to; api('me/pick', {type: 'image/*,video/*'}); },
  back: function (v) { var i = v.indexOf(':'); backTake(v.slice(0, i), v.slice(i + 1)); },
  bgAgain: function () { api('me/bg').then(function (d) { if (d.bg.on) backSheet(d.bg, 'me', false); }); },
  bgOff: function (to) { (to === 'car' ? api('car/bg/clear') : api('me/bg/clear')).then(refresh); },
  bgOwn: function (to) { (to === 'car' ? api('car/bg/clear', {own: true}) : api('me/bg/clear', {own: true})).then(refresh); },
  bgFit: function (v) { ED.zoom(v === '1' ? 1 : ED.least); },
  bgFill: function (v) { ED.b.fill = v; ED.draw(); },
  bgInk: function (c) { ED.b.color = c; ED.draw(); },
  bgUse: function () {
    var g = backGeo(ED.b, ED.fresh);
    if (ED.to !== 'car') return api('me/bg/set', g).then(function (d) { if (!d.ok) return; closeSheet(); toast('背景换好了'); refresh(); });
    g.name = ED.b.name;
    api('me/bg/send', g).then(function (d) { if (!d.ok) return; closeSheet(); toast('正在传给车机，传完就换上'); if (tab !== 'setup' || page !== 'bg') go('file'); refresh(); });
  },
  thanks: function () { api('me/thanks').then(function (d) { if (d.ok) toast('存到相册了。打开微信的「扫一扫」，点相册，选它就行'); }); },
  issues: function () { api('me/issues'); },
  up: function (v) { var a = v.split(':'); api('me/up', {op: a[0], who: a[1] || 'phone'}).then(pull); },
  /** 弹窗里的「更新」：先叫车机的，手机自己的会等它传完 */
  upGo: function () {
    upping = olds().filter(function (w) { return w === 'phone' || on(); });
    upping.slice().reverse().forEach(function (w) { api('me/up', {op: 'go', who: w}); });
    pull();
  },
  upSkip: function () { var v = news(); closeSheet(); toast(v + ' 不再提醒，想更新时到「设置 → 软件更新」'); tellBoth('skip'); },
  logs: function () { api('me/logs').then(function (d) { if (d.ok) window.__logs(); }); },
  logGo: function () { api('me/logs').then(pull); },
  share: function () { api('me/share'); },
  bug: bugSheet,
  bugWhat: function (i) { bugKeep(); bug.what = WHAT[i]; sheetPaint(); },
  bugGo: function () {
    bugKeep();
    if (!bug.what) return toast('先选一个最像的');
    api('me/logs', {say: {what: bug.what, text: bug.text.trim(), reach: bug.reach.trim()}}).then(function (d) { if (d.ok) pull().then(function () { bug.go = true; if (sheetPaint) sheetPaint(); }); });
  },
  bugAgain: function () { api('me/logs', {again: true}).then(pull); },
  quit: quitSheet,
  quitGo: function (how) {
    if (how === 'me') return api('me/quit');
    if (how === 'ask') { leaving = how; return sheetPaint(); }
    api('car/quit', {factory: how === 'factory'}).then(function (d) { if (d.ok) { leaving = 'car'; if (sheetPaint) sheetPaint(); } });
  },
  hd: hdSheet,
  hdOp: function (op) {
    if (op === 'plain') return api('car/hd', {way: 0});
    if (op === 'again') return api('car/hd', {way: U.hd.way});
    if (op === 'play') { hdStep = hdStep || 1; sheetPaint(); return api('car/hd', {way: hdStep}); }
    if (op === 'no') { hdStep++; sheetPaint(); if (hdStep < 3) api('car/hd', {way: hdStep}); return; }
    api('car/hd', {way: op === 'yes' ? hdStep : 0, set: true}).then(function () { closeSheet(); toast(op === 'yes' ? '高清音质已打开' : '已换回普通音质'); pullSetup(); });
  }
};
function later() { setTimeout(function () { pullSong(false); refresh(); }, 150); }
Object.assign(Do, MindDo);

// ------------------------------------------------------------------ AI 助手，手机这一头。共用的在 mind.js

var MIND_THERE = ['car', '车机'], MIND_SMALL = 'small', mindItem = row;
function mindApi(b) { return api('me/mind', b); }
function mindShow() {
  if (asked && asked.id === MD.once.id && MD.once.done) askedBack(MD.once);
  if (tab === 'setup' && page === 'mind') V.setup.paint();
}
function mindSee() { page = 'mind'; if (tab !== 'setup') go('setup'); else V.setup.paint(); }
function mindPages() { var o = {}; Object.keys(NAMES).forEach(function (p) { if (!/^(one|sig|book|mind)$/.test(p)) o[p] = NAMES[p]; }); return o; }
function mindKey() { return btn('mindKey', '去申请密钥，拿到了复制回来', 'big'); }
/** 要连着车机才做得了的 */
function far(f) { return function (v) { if (on()) return f(v); toast('先连上车机，再点一次'); }; }
/** AI 能建议的操作，点了才做。返回 true = 改了一项设置，要说一声 */
var HELP = {
  page: function (p) { if (!ALONE.test(p) && !on()) return toast('先连上车机，再点一次'); if (tab !== 'setup') go('setup'); Do.page(p); },
  scene: far(function (k) { api('car/scene').then(function (d) { gotScene(d); if (tab !== 'setup') go('setup'); Do.scene(k); }); }),
  on: far(function (k) { api('car/scene/set', {key: k, on: true}).then(gotScene); return true; }),
  learn: far(function (t) { api('car/scene').then(function (d) { gotScene(d); learnSheet(t); }); }),
  sig: far(function () { if (tab !== 'setup') go('setup'); Do.page('sig'); }),
  trial: far(function () { HELP.sig(); Do.trial('1'); }),
  way: far(function (v) { Do.way(v); return true; }),
  loud: far(function (v) { act('car.loud', v); return true; }),
  talk: far(function (v) { level('talk', +v); return true; }),
  sfx: far(function (v) { level('sfx', +v); return true; }),
  sceneVol: far(function (v) { api('car/scene/set', {level: +v}).then(gotScene); return true; }),
  sandbox: far(function (v) { Do.sandbox(v); return true; }),
  nr: far(function (v) { act('car.nr', v); return true; }),
  logs: function () { Do.logs(); },
  report: function () { bugSheet(); },
  update: function () { HELP.page('up'); Do.up('check'); },
  issue: function () { Do.issues(); }
};

function act(name, arg) {
  var dot = name.indexOf('.');
  if (dot < 0) return Do[name](arg);
  var where = name.slice(0, dot), key = name.slice(dot + 1), b = {};
  if (where === 'sceneOn') return api('car/scene/set', {key: key, on: arg === '1'}).then(gotScene);
  b[key] = key === 'loud' || key === 'sense' ? +arg : arg === '0' ? false : arg === '1' ? true : arg;
  if (where === 'me') return api('me/set', b).then(pull);
  api('car/settings', b).then(function () { refresh(); pullSetup(); });
}

var held0 = 0;          // 刚长按过，松手那一下不算点击
document.addEventListener('click', function (e) {
  if (Date.now() - held0 < 400) return;
  if (Date.now() - sheetAt < 600 && e.target.closest('#mask')) return;      // 刚弹出来的那一下，多半是本来要点别的
  if (e.target.id === 'mask') { closeSheet(); return; }
  var el = e.target.closest('[data-tab]');
  if (el) { page = away = ''; go(el.dataset.tab); return; }
  if (jigEats(e.target)) return;
  el = e.target.closest('[data-do]');
  if (!el) return;
  var s = el.dataset['do'], i = s.indexOf(':');
  if (i < 0) act(s); else act(s.slice(0, i), s.slice(i + 1));
});

// ------------------------------------------------------------------ 按住、拖动、长按

var drag = null, press = null, longTimer = 0;

function slide(e) {
  var r = drag.el.getBoundingClientRect(), v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  if (drag.bar) { drag.v = v; return; }
  if (drag.key === 'bg_z') { ED.slide(v); return; }
  level(drag.key, Math.round(v * 10), drag.el);
}
function level(k, v, el) {
  if (k === 'bg_show') v = Math.max(1, v);
  if (el && +$('b', el).textContent === v) return;
  if (el) { $('i', el).style.width = v * 10 + '%'; $('b', el).textContent = v; }
  var b = {};
  if (k === 'level') { M.level = v; api('car/music/level', {v: v}); }
  else if (k === 'scene') { C.level = v; api('car/scene/set', {level: v}); }
  else if (k === 'bg_show') { ED.b.show = v; ED.draw(); }
  else if (k === 'ball_op') { U.ball.op = Math.max(3, v); api('car/settings', {ball_op: U.ball.op}); }
  else { S.vol[k] = v; b[k] = v; api('car/volume', b); }
}
/** 手机的音量键 = 车外音量 */
window.volKey = function (d) {
  if (!on()) return;
  var k = tab === 'sound' && kind === 'song' && M ? 'level' : tab === 'sound' && kind === 'sfx' ? 'sfx' : 'talk', now = k === 'level' ? M.level : S.vol[k], v = Math.max(0, Math.min(10, now + d));
  if (v !== now) level(k, v, $('[data-lvl=' + k + ']'));
  toast({talk: '车外喊话音量 ', sfx: '音效音量 ', level: '伴奏音量 '}[k] + v);
};

/** 什么时候碰的，按触摸自己记的时间算。页面一忙，轮到它处理时已经晚了，点一下会被当成按住 */
function stamp(e) { return e.timeStamp || performance.now(); }
document.addEventListener('pointerdown', function (e) {
  touchAt = Date.now();
  var el = e.target.closest('.lvl') || e.target.closest('.bar');
  if (el) {
    drag = {el: el, key: el.dataset.lvl, bar: !el.dataset.lvl, v: -1, id: e.pointerId};
    el.setPointerCapture && el.setPointerCapture(e.pointerId);
    slide(e);
    return;
  }
  if (JIG.on) { if (e.target.id === 'stage') jigEnd(); return; }        // 正排着，按大键只是排完了，不喊话
  el = e.target.closest('[data-hold]');
  if (el) {
    var s = el.dataset.hold;
    longTimer = setTimeout(function () { held0 = Date.now() + 100000; api('me/buzz', null, true); Do[s.slice(0, s.indexOf(':'))](s.slice(s.indexOf(':') + 1)); }, 480);
    return;
  }
  el = e.target.closest('.recbox');
  if (el && !press) {
    press = {rec: true, at: Date.now(), id: e.pointerId};
    el.setPointerCapture(e.pointerId);
    wave.length = 0;
    api('me/rec', {op: 'start'}).then(function (d) { if (!d.ok) press = null; sheetPaint && sheetPaint(); });
    return;
  }
  if (e.target.id !== 'stage' || press || !on() || !Q.mic) return;
  /* 只有大键附近才算，上半块留给人看字，不会误碰 */
  var r = e.target.getBoundingClientRect();
  if (e.clientY < r.bottom - 2.5 * unit()) return;
  e.target.setPointerCapture(e.pointerId);
  $('#stage').classList.add('down');
  api('me/buzz', null, true);
  if (Q.mode === 'open') { press = {tap: true, id: e.pointerId}; return; }
  press = {live: true, at: Date.now(), t: stamp(e), y: e.clientY, id: e.pointerId};
  wave.length = 0;
  api('me/hold', {on: true}).then(function (d) { if (!d.ok) { press = null; paint(); } });
  paint();
});
document.addEventListener('pointermove', function (e) {
  if (longTimer && (Math.abs(e.movementX) > 3 || Math.abs(e.movementY) > 3)) { clearTimeout(longTimer); longTimer = 0; }
  if (drag && drag.id === e.pointerId) { slide(e); return; }
  if (!held() || !Q.defer || Q.song) return;
  var out = e.clientY < press.y - 1.6 * unit();
  if (out !== !!press.away) { press.away = out; api('me/buzz', null, true); paint(); }
});
function release(e) {
  clearTimeout(longTimer);
  longTimer = 0;
  if (held0 > Date.now()) held0 = Date.now();
  if (drag && drag.id === e.pointerId) {
    var d = drag;
    drag = null;
    if (d.bar && M && M.track) { M.pos = d.v * M.dur; mAt = Date.now(); api('car/music/seek', {ms: Math.round(M.pos)}); }
    paint();
    return;
  }
  if (!press || press.id !== e.pointerId) return;
  var p = press, quick = stamp(e) - p.t < 250;
  press = null;
  if ($('#stage')) $('#stage').classList.remove('down');
  if (p.rec) {
    api('me/rec', {op: 'stop'}).then(function (d) { take = d.ok ? d : null; sheetPaint && sheetPaint(); });
  } else if (p.tap) {
    if (e.type === 'pointerup') api('me/always', {on: !Q.always}).then(pull);
  } else if (!p.cut) {
    api('me/hold', {on: false, drop: !!p.away || quick || e.type !== 'pointerup'}).then(pull);
    if (quick) toast('按住说，松手停。想一直开着，点下面的「一直开着」');
    if (e.type === 'pointerup' && !p.away && !quick && S && S.now && S.now.kind === 'take') S.now = null;
  }
  paint();
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
document.addEventListener('contextmenu', function (e) { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') e.preventDefault(); });

/* 长按排一排（jig.js）要用的 */
JIG.api = function (path, b) { return api('car/' + path, b).then(path === 'settings' ? pull : gotScene); };
JIG.load = function () { return Promise.all([pullSay(), api('car/scene', null, true).then(gotScene)]); };
JIG.now = scene;
JIG.buzz = function () { api('me/buzz', null, true); };

// ------------------------------------------------------------------ 主循环

/** 手机自己的状态；连着车机时把车机的状态也拉来。正在拉的时候又有变化，拉完再来一次 */
var pulling = false, more = false, wasOn = false;
function pull() {
  if (pulling) { more = true; return Promise.resolve(); }
  pulling = true;
  return api('me/state', null, true).then(function (q) {
    q.from = Date.now() - q.ms;
    Q = q;
    document.body.className = (q.dark ? 'dark' : 'light') + (q.bg.on ? ' pic' : '');
    if (q.phase !== 'on') { S = null; wasOn = false; return null; }
    return api('car/state', null, true).then(function (s) { if (s.ok) { s.at = Date.now(); S = jigFresh(s, 'quick'); } });
  }).then(function () {
    pulling = false;
    if (on() && !wasOn) {        // 刚连上，或者换了一台车
      wasOn = true;
      SAY = {list: [], who: 'f'}; U = C = D = BK = songs = M = null;
      V[tab].open();
    }
    paint();
    if (more) { more = false; return pull(); }
  });
}
window.__me = pull;

function paint() {
  if (!Q) return;
  [['talk', '喊话', 'mic'], ['sound', '声音', 'sound'], ['file', '文件', 'file'], ['setup', '设置', 'setup']].forEach(function (x) {
    var b = $('[data-tab=' + x[0] + ']');
    b.className = x[0] === tab ? 'cur' : '';
    put(b, svg(x[2]) + x[1] + (x[0] === 'setup' && news() ? '<em class="new">新</em>' : ''));
  });
  $('#view').className = tab === 'talk' ? '' : 'veil';
  if (!on()) jigEnd();
  if (!on() && /^(takes|hd)$/.test(sheetKind)) closeSheet();          // 这两个离了车机就没内容
  V[tab].paint();
  popUp();
  if (sheetPaint && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) sheetPaint();
}
function go(t) { jigEnd(); tab = t; V[t].open(); paint(); }

setInterval(function () {
  if (document.hidden || !Q) return;
  if (V[tab].timer) V[tab].timer();
  if (upping && (Q.up.phone.state || Q.up.car.state || Q.jobs.length)) pull();      // 弹窗里的进度
}, 1000);
setInterval(function () { if (!document.hidden) pull(); }, 4000);

/** 还按着，车机那边先停了：点了停止、车里的人要说话、车外断了。别让人对着手机白说 */
function watch(b) {
  if (b & 4) { press.got = true; press.lost = 0; }
  else if (press.got && !press.cut && on()) {
    if (!press.lost) press.lost = Date.now();
    else if (Date.now() - press.lost > 600) { press.cut = true; api('me/hold', {on: false, drop: true}); api('me/buzz', null, true); paint(); }
  }
}
function frame() {
  try {
    if (Q && (press || Q.always)) {
      var r = H.live(seq).split('|'), b = +r[2];
      if (r[1]) wave.push.apply(wave, r[1].split(',').map(Number));
      if (wave.length > 400) wave.splice(0, wave.length - 400);
      seq = +r[0];
      if (b !== bits) { bits = b; if (tab === 'talk') V.talk.paint(); }
      if (press && press.live) watch(b);
    }
    if (Q && V[tab].draw) V[tab].draw();
    if (sheetTick) sheetTick();
  } catch (e) {
    var t = String(e && e.stack || e);
    if (t !== window.__err) console.error(window.__err = t);         // 进运行记录，同一个错只记一次
  }
  requestAnimationFrame(frame);
}

go0();
/* 画出来了就说一声：刚换上的新版要靠这一声知道自己没问题 */
function go0() { V.talk.open(); pull().then(function () { requestAnimationFrame(frame); api('me/up', {op: 'shown'}, true); }); }
