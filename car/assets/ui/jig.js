'use strict';
/*
 * 长按排一排：首页的常用句、场景里能挑的声音。长按一块就都晃起来，左上角换一个，右上角拿掉，按住拖着换位置，
 * 和手机桌面上排图标一个用法。车机端和手机端各放一份，两份一模一样（contract_test.js 会核对）。
 *
 * 页面把一组放进 <div data-jig="home 或 scene">，每一块用 jigCell() 包起来。晃不晃、角上的按钮露不露，只靠 body 上的
 * 记号和样式，不重画：手指正按着的那一块要是被换成新的，后面的拖动就收不到了。从按下去到放下手，put() 都不动这一组。
 *
 * 页面要给的：JIG.api（交给车机）、JIG.load（把行车语、提示音的单子读来）、JIG.now（正看着哪个场景）、JIG.buzz（震一下）。
 * JIG.lay 只有车机给：首页的句子宽窄不一，换了次序要重新算位置（home.js）。
 */
var JIG = {on: '', cell: null, drag: null, wait: 0, id: 0, x: 0, y: 0, px: 0, py: 0, sent: {}, take: null, api: null, load: null, now: null, lay: null, buzz: function () { }};
/** 首页最多放几句 */
var JIG_MOST = 8;

/** 一块。平时就是里面那个按钮，角上两个藏着 */
function jigCell(ref, html) {
  return '<div class="cell" data-ref="' + esc(ref) + '"><div class="in">' + html + '<button class="ex swp" data-do="jigSwap:' + esc(ref) + '">' + svg('swap') + '</button><button class="ex del" data-do="jigDrop:' + esc(ref) + '">' + svg('x') + '</button></div></div>';
}
function jigCells(box) { return [].filter.call(box.children, function (c) { return c.dataset.ref; }); }
function jigRefs(box) { return jigCells(box).map(function (c) { return c.dataset.ref; }); }
/** 手指按着的那块在不在 el 里。声音放完、状态变了都会重画，正赶上按着的那半秒，长按就丢了 */
function jigHolds(el) { return !!JIG.cell && el.contains(JIG.cell); }
function jigFind(ref) { return [].filter.call(document.querySelectorAll('#view .cell'), function (c) { return c.dataset.ref === ref; })[0]; }

function jigBegin(group) {
  if (JIG.on) return;
  JIG.on = document.body.dataset.jigging = group;
  V[tab].paint();
}
/** 排完了。本来就没在排，返回 false */
function jigEnd() {
  if (!JIG.on) return false;
  JIG.on = '';
  delete document.body.dataset.jigging;
  V[tab].paint();
  return true;
}
/**
 * 排的时候点到方块上，不播也不选；点到空白处，就是排完了。返回 true = 这一下不用再管。
 * 手指刚松开，系统可能补一下点击。手机上方块已经摊开了，它会落在别人角上的按钮上，也不能算
 */
function jigEats(t) {
  if (JIG.drag) return true;
  if (!JIG.on || t.closest('#mask') || t.closest('.ex')) return false;
  if (t.closest('.cell')) return true;
  if (t.closest('[data-do],[data-tab],.lvl,#stage,#stop')) return false;
  jigEnd();
  return true;
}

// ------------------------------------------------------------------ 换、拿掉、加

/** 能放的声音，分好组：[[组名, [[编号, 名字]…]]…] */
function jigAll() {
  function own(voice) { return S.sounds.filter(function (x) { return x.voice === voice; }).map(function (x) { return ['lib:' + x.id, x.name]; }); }
  return [['我的', own(true)], ['行车语', SAY.list.filter(function (x) { return x.group; }).map(function (x) { return ['say:' + x.id, x.name]; })], ['音效', own(false)],
    ['提示音', chimes.map(function (c) { return ['chime:' + c.file, c.name]; })]];
}
function jigName(ref) {
  var n = '';
  S.quick.forEach(function (x) { if (x.ref === ref) n = x.name; });
  jigAll().forEach(function (g) { g[1].forEach(function (x) { if (x[0] === ref) n = x[1]; }); });
  return n;
}
/** 挑一段。skip = 已经摆着的，不再列 */
function jigPick(title, skip, done) {
  sheet(title, function () {
    return jigAll().map(function (g) {
      var a = g[1].filter(function (x) { return skip.indexOf(x[0]) < 0; });
      return a.length ? '<div class="sub"><span>' + g[0] + '</span></div><div class="pick">' + a.map(function (x) { return '<button class="cut" data-do="jigTake:' + esc(x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' : '';
    }).join('') || '<p class="para">正在读取</p>';
  }, 0, 'wide');
  JIG.take = done;
  if (!SAY.list.length || !chimes.length) JIG.load().then(function () { if (JIG.take === done && sheetPaint) sheetPaint(); });
}
function jigTake(ref) { var f = JIG.take; JIG.take = null; closeSheet(); if (f) f(ref); }

function jigSwap(ref) {
  var box = jigFind(ref).parentNode, group = box.dataset.jig, set = box.dataset.set, refs = jigRefs(box);
  jigPick('替换「' + jigName(ref) + '」', refs, function (to) {
    refs[refs.indexOf(ref)] = to;
    jigSave(group, set, refs, ref);
    if (group === 'scene' && JIG.now().sound === ref) Do.sceneSound(to);
  });
}
function jigDrop(ref) {
  var box = jigFind(ref).parentNode, group = box.dataset.jig, refs = jigRefs(box).filter(function (r) { return r !== ref; });
  jigSave(group, box.dataset.set, refs, ref);
  if (group === 'home' && !refs.length) jigEnd();
  if (group !== 'scene' || JIG.now().sound !== ref) return;
  toast('「' + JIG.now().name + '」已换回默认提示音');
  Do.sceneSound('default');
}
/** 首页再加一句 */
function jigAdd() {
  var refs = S.quick.map(function (x) { return x.ref; });
  if (refs.length >= JIG_MOST) return toast('最多放 ' + JIG_MOST + ' 个，请先删除一个');
  jigPick('添加到首页', refs, function (ref) { jigSave('home', '', refs.concat(ref)); });
}

/** 先按新的画出来，再告诉车机。out = 换下来、拿掉的那个 */
function jigSave(group, set, refs, out) {
  if (group === 'home') {
    var old = {};
    S.quick.forEach(function (x) { old[x.ref] = x; });
    S.quick = refs.map(function (r) { return old[r] || {ref: r, name: jigName(r), text: ''}; });
    jigSend('quick', S.quick, 'settings', {quick: refs.join(',')});
  } else {
    var d = {}, was = C.deck;
    JIG_SETS.forEach(function (k) { if (was[k]) d[k] = was[k].filter(function (r) { return refs.indexOf(r) < 0; }); });          // 一个声音只摆在一组里
    d[set] = refs;
    d.gone = (was.gone || []).concat(out || []).filter(function (r) { return !JIG_SETS.some(function (k) { return d[k] && d[k].indexOf(r) >= 0; }); });
    C.deck = d;
    jigSend('deck', d, 'scene/set', {deck: d});
  }
  V[tab].paint();
}
/** 场景的声音全部还原成本来的样子 */
function jigBack() {
  C.deck = {};
  jigSend('deck', C.deck, 'scene/set', {deck: {}});
  V[tab].paint();
}
function jigSend(key, v, path, body) {
  JIG.sent[key] = v;
  JIG.api(path, body).then(function () { if (JIG.sent[key] === v) delete JIG.sent[key]; });
}
/** 刚改的还在路上时，读回来的是旧的：先按改了的来，不然会跳回去一下 */
function jigFresh(o, key) { if (key in JIG.sent) o[key] = JIG.sent[key]; return o; }

/*
 * 场景里能挑的声音分三组：提示音、行车语、自己的。车机记着用户改过的样子（C.deck）：每一组排成什么样，拿掉了哪些。
 * 没改过就是空的；后来新录的、新版里多出来的，排在那一组最后。每个场景看到的是同一份。
 */
var JIG_SETS = ['chime', 'say', 'own'];
/** all = 每一组本来有哪些 {chime: [[编号, 名字]…], say: …, own: …}；now = 这个场景正在用的。@return 样子一样，按用户改过的来 */
function jigDeck(all, now) {
  var deck = C.deck || {}, gone = deck.gone || [], names = {}, put = {}, out = {}, seen = {};
  JIG_SETS.forEach(function (k) {
    all[k].forEach(function (x) { names[x[0]] = x[1]; });
    (deck[k] || []).forEach(function (r) { put[r] = k; });
  });
  JIG_SETS.forEach(function (k) {
    out[k] = (deck[k] || []).filter(function (r) { return names[r]; }).map(function (r) { return [r, names[r]]; })
      .concat(all[k].filter(function (x) { return !put[x[0]] && gone.indexOf(x[0]) < 0; }));
    out[k].forEach(function (x) { seen[x[0]] = 1; });
  });
  /* 拿掉了，可是这个场景还用着：照样列出来，不然看不出现在是哪个 */
  if (names[now] && !seen[now]) out[{chime: 'chime', say: 'say', lib: 'own'}[now.split(':')[0]]].unshift([now, names[now]]);
  return out;
}

// ------------------------------------------------------------------ 长按、拖动

/** 这一块按排版该在画面的哪里，不算它正在挪动的那一下 */
function jigSpot(c) {
  var b = c.parentNode, r = b.getBoundingClientRect();
  return [r.left + b.clientLeft + c.offsetLeft - b.scrollLeft, r.top + b.clientTop + c.offsetTop - b.scrollTop, c.offsetWidth, c.offsetHeight];
}
/** 外面哪一层能上下滚，没有就是空 */
function jigView(el) {
  for (; el && el !== document.body; el = el.parentNode) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return null;
}

document.addEventListener('pointerdown', function (e) {
  var c = e.target.closest('[data-jig] .cell');
  if (!c || JIG.drag || JIG.wait || e.target.closest('.ex')) return;
  var r = c.getBoundingClientRect();
  JIG.id = e.pointerId; JIG.x = e.clientX; JIG.y = e.clientY;
  JIG.px = e.clientX - r.left; JIG.py = e.clientY - r.top;
  JIG.cell = c;
  /* 已经在排了，按住一小会儿就能拖；这一小会儿里就滑走的，是要滚动 */
  JIG.wait = setTimeout(jigLift, JIG.on ? 170 : 480);
});
/** 手指按着的时候难免会动一点，这么多以内不算动 */
function jigSlack() { return Math.min(innerWidth, innerHeight) / 60; }
function jigLift() {
  clearTimeout(JIG.wait);
  JIG.wait = 0;
  var c = JIG.cell, box = c.parentNode;
  if (!document.contains(c)) return;
  jigBegin(box.dataset.jig);
  JIG.buzz();
  /* 手机上一开始排，方块的大小会变：手指还得按在它身上 */
  JIG.drag = {el: c, box: box, view: jigView(box), dx: Math.min(JIG.px, c.offsetWidth * 0.85), dy: Math.min(JIG.py, c.offsetHeight * 0.85), was: jigRefs(box).join(), x: JIG.x, y: JIG.y};
  c.classList.add('up');
  jigStep();
}
document.addEventListener('pointermove', function (e) {
  if (e.pointerId !== JIG.id || !JIG.wait && !JIG.drag) return;
  if (JIG.wait) {
    if (Math.abs(e.clientX - JIG.x) + Math.abs(e.clientY - JIG.y) < jigSlack()) return;
    /* 这一页滚不动，那滑动只能是要拖 */
    if (JIG.on && !jigView(JIG.cell.parentNode)) { jigLift(); if (!JIG.drag) return; }
    else { clearTimeout(JIG.wait); JIG.wait = 0; return; }
  }
  JIG.x = e.clientX;
  JIG.y = e.clientY;
});
/** 每一帧：跟着手指走；到了上下边，带着列表一起滚；盖到谁身上就占谁的位置 */
function jigStep() {
  var d = JIG.drag;
  if (!d || d.down) return;
  /* 只是长按、手指没动：手机上方块刚摊开，手指底下已经是别人的格子了，不能就这么换过去 */
  if (Math.abs(JIG.x - d.x) + Math.abs(JIG.y - d.y) > jigSlack()) d.go = true;
  if (d.view && d.go) {
    var r = d.view.getBoundingClientRect(), edge = Math.min(innerWidth, innerHeight) / 9, up = Math.max(0, r.top) + edge - JIG.y, low = JIG.y - Math.min(innerHeight, r.bottom) + edge;
    if (up > 0 || low > 0) d.view.scrollTop += (low > 0 ? Math.min(low, edge) : -Math.min(up, edge)) * 0.16;
  }
  var c = d.el, list = jigCells(d.box), me = list.indexOf(c), s = jigSpot(c), X = JIG.x - d.dx, Y = JIG.y - d.dy, x = X + s[2] / 2, y = Y + s[3] / 2, to = me, a = jigSpot(list[0]), z = jigSpot(list[list.length - 1]);
  list.forEach(function (o, i) { var q = o === c ? s : jigSpot(o); if (x >= q[0] && x <= q[0] + q[2] && y >= q[1] && y <= q[1] + q[3]) to = i; });
  /* 同一行里宽窄不一样的，换过去以后手指还在自己身上才换，不然两块会来回跳 */
  if (to !== me) { var q = jigSpot(list[to]); if (Math.abs(q[1] - s[1]) < 2 && (to > me ? x < q[0] + q[2] - s[2] : x > q[0] + s[2])) to = me; }
  if (y < a[1] || y <= a[1] + a[3] && x < a[0]) to = 0;
  if (y > z[1] + z[3] || y >= z[1] && x > z[0] + z[2]) to = list.length - 1;
  if (d.go && to !== me) { jigShift(d.box, list, me, to); s = jigSpot(c); }
  c.style.transform = 'translate(' + (X - s[0]).toFixed(1) + 'px,' + (Y - s[1]).toFixed(1) + 'px)';
  requestAnimationFrame(jigStep);
}
/** 第 me 个挪到第 to 个。拖着的那个留在原处不动，挪的是别人：把它从页面上拿下来过，手指的动静就断了 */
function jigShift(box, list, me, to) {
  var c = list[me], move = to > me ? list.slice(me + 1, to + 1) : list.slice(to, me).reverse(), all = JIG.lay ? list.filter(function (o) { return o !== c; }) : move, old = all.map(function (o) { return o.getBoundingClientRect(); });
  move.forEach(function (o) { box.insertBefore(o, to > me ? c : c.nextSibling); });
  if (JIG.lay) JIG.lay(box);
  all.forEach(function (o, i) {
    o.style.transition = 'none';
    o.style.transform = '';
    var r = o.getBoundingClientRect();
    o.style.transform = 'translate(' + (old[i].left - r.left) + 'px,' + (old[i].top - r.top) + 'px)';
  });
  box.offsetWidth;                                     // 让它先认下从哪里开始挪
  all.forEach(function (o) { o.style.transition = o.style.transform = ''; });
}
function jigLand(e) {
  if (e.pointerId !== JIG.id) return;
  clearTimeout(JIG.wait);
  JIG.wait = 0;
  var d = JIG.drag;
  if (!d && JIG.cell) {                                // 只是点了一下、滑了一下：按着的时候没重画的，等点击过去了补上
    JIG.cell = null;
    setTimeout(function () { V[tab].paint(); }, 100);
  }
  if (!d || d.down) return;
  d.down = true;
  d.el.classList.remove('up');
  d.el.style.transform = '';                           // 落回自己的格子
  setTimeout(function () {
    JIG.drag = JIG.cell = null;
    if (jigRefs(d.box).join() !== d.was) jigSave(d.box.dataset.jig, d.box.dataset.set, jigRefs(d.box)); else V[tab].paint();
  }, 210);
}
document.addEventListener('pointerup', jigLand);
document.addEventListener('pointercancel', jigLand);
/* 拖着的时候别让页面跟着滚。挂在 #view 上：等要拖了再挂，系统就不认了 */
document.querySelector('#view').addEventListener('touchmove', function (e) { if (JIG.drag && e.cancelable) e.preventDefault(); }, {passive: false});
document.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-jig]')) e.preventDefault(); });
