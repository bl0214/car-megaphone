'use strict';
/*
 * 首页的卡片。喊话键、常用句、喊话方式这几张放哪、多宽，用户自己排，记在车机上。只有车机有，手机端没有。
 *
 * 版面：左右分几列，每列上下分几行，每行左右放几张卡。宽窄只记比例，所以怎么排都正好铺满，换一块别的尺寸的屏幕也一样。
 * 位置由 homeLay() 算好写到卡片上。卡片从不拆下来重画：手指正按着的那块被换掉，后面的动静就收不到了。
 *
 * 和长按排句子（jig.js）是同一个状态：JIG.on 是 home 时，句子和卡片都能排。
 */

/** 四周留多宽，卡片之间空多宽，矮的一行多高，排的时候常用句上面那条把手多高。单位都是 rem */
var PAD = 0.3, GAP = 0.2, ROW = 1.25, GRIP = 1;
/** 每张卡叫什么，最窄、最矮多少。tall = 高的，占满一列里剩下的高度；别的只要一行 */
var CARD = {
  stage: {name: '喊话键', w: 5.4, h: 4.4, tall: true},
  quick: {name: '常用句', w: 4, h: 2.4, tall: true},
  mode: {name: '喊话方式', w: 4.8, h: ROW},
  ph: {name: '手机', w: 3, h: ROW},
  vol: {name: '喊话音量', w: 3.2, h: ROW},
  last: {name: '最近说过的', w: 3, h: ROW},
  fx: {name: '声音效果', w: 3, h: ROW}
};
/** 本来的样子。[列宽, [[行高, [卡, 宽]…]…]] */
var HOME = '{"cols":[[42,[[1,["stage",1]]]],[58,[[1,["mode",67],["ph",33]],[1,["quick",1]],[1,["vol",44],["last",25],["fx",31]]]]],"tiles":{}}';
/** L 现在的版面，text 它存下来的样子，R 每一块摆在哪；at 按着的手指，wait 等它按够时间，drag 拎起来的那张，knob 正拖着的那条边；hole 圆键两边让开多宽 */
var HM = {L: null, text: null, R: null, at: null, wait: 0, drag: null, knob: null, hole: 2.15};

function homeSum(a) { return a.reduce(function (n, x) { return n + x; }, 0); }
function homeCopy(L) { return JSON.parse(JSON.stringify(L)); }
function homeOf(id) { return $('.card[data-card=' + id + ']'); }

/** 读存下来的版面。卡片少了、多了、写坏了，就用本来的样子 */
function homeRead(text) {
  var L = {cols: [], tiles: {}}, seen = {}, o;
  function num(x) { return x > 0.001 && x < 9999 ? +x : 1; }
  try {
    o = JSON.parse(text || HOME);
    o.cols.forEach(function (c) {
      var col = {w: num(c[0]), rows: []};
      c[1].forEach(function (r) {
        var row = {h: num(r[0]), cards: []};
        r.slice(1).forEach(function (k) { if (CARD.hasOwnProperty(k[0]) && !seen[k[0]]) { seen[k[0]] = true; row.cards.push({id: k[0], w: num(k[1])}); } });
        if (row.cards.length) col.rows.push(row);
      });
      if (col.rows.length) L.cols.push(col);
    });
    Object.keys(o.tiles || {}).forEach(function (ref) { L.tiles[ref] = num(o.tiles[ref]); });
  } catch (e) { seen = {}; }
  return Object.keys(CARD).every(function (id) { return seen[id]; }) ? L : homeRead('');
}
/** 要存的样子。和本来的一样就是空的 */
function homeText(L) {
  var tiles = {};
  function r2(x) { return Math.round(x * 100) / 100; }
  S.quick.forEach(function (x) { var w = L.tiles[x.ref]; if (w && Math.abs(w - 1) > 0.02) tiles[x.ref] = r2(w); });
  var t = JSON.stringify({cols: L.cols.map(function (c) { return [r2(c.w), c.rows.map(function (r) { return [r2(r.h)].concat(r.cards.map(function (k) { return [k.id, r2(k.w)]; })); })]; }), tiles: tiles});
  return t === HOME ? '' : t;
}
function homeSave(L) {
  var t = homeText(L);
  HM.L = homeRead(t);
  if (t !== HM.text) {
    HM.text = S.home = t;
    jigSend('home', t, 'settings', {home: t});
  }
  V.talk.paint();
}

// ------------------------------------------------------------------ 算位置

/** 把 all 按比例分成几份，每份至少 least[i]。实在不够分：force 就一起缩，不然返回空 */
function homeShare(all, want, least, force) {
  var need = homeSum(least), out = [], full = [];
  if (need > all + 0.01) return force ? least.map(function (x) { return all * x / need; }) : null;
  for (;;) {
    var left = all, sum = 0, more = false;
    want.forEach(function (w, i) { if (full[i]) left -= least[i]; else sum += w; });
    want.forEach(function (w, i) { out[i] = full[i] ? least[i] : left * w / sum; });
    want.forEach(function (w, i) { if (!full[i] && out[i] < least[i] - 1e-6) full[i] = more = true; });
    if (!more) return out;
  }
}
function homeTall(r) { return r.cards.some(function (k) { return CARD[k.id].tall; }); }
/** 一行、一列最窄多少，一行最矮多少 */
function homeThin(r) { return homeSum(r.cards.map(function (k) { return CARD[k.id].w; })) + GAP * (r.cards.length - 1); }
function homeSlim(c) { return Math.max.apply(null, c.rows.map(homeThin)); }
function homeLow(r) { return Math.max.apply(null, r.cards.map(function (k) { return CARD[k.id].h; })); }

/** 版面放进 W×H，每张卡在哪 [左, 上, 宽, 高]。放不下：force 就硬挤，不然返回空 */
function homeSize(L, W, H, force) {
  var n = L.cols.length, R = {card: {}, col: [], row: [], tile: []}, x = PAD, fit = true;
  var ws = homeShare(W - 2 * PAD - GAP * (n - 1), L.cols.map(function (c) { return c.w; }), L.cols.map(homeSlim), force);
  if (!ws) return null;
  L.cols.forEach(function (c, i) {
    /* 有高的：矮的各占一行，剩下的都归高的。没有高的：大家平分，一样铺满 */
    var y = PAD, any = c.rows.some(homeTall), hs = homeShare(H - 2 * PAD - GAP * (c.rows.length - 1), c.rows.map(function (r) { return any ? homeTall(r) ? r.h : 1e-6 : 1; }), c.rows.map(homeLow), force);
    if (!hs) { fit = false; return; }
    R.col.push([x, ws[i]]);
    R.row.push(c.rows.map(function (r, j) {
      var at = x, top = y, cs = homeShare(ws[i] - GAP * (r.cards.length - 1), r.cards.map(function (k) { return k.w; }), r.cards.map(function (k) { return CARD[k.id].w; }), true);
      r.cards.forEach(function (k, m) { R.card[k.id] = [at, top, cs[m], hs[j]]; at += cs[m] + GAP; });
      y += hs[j] + GAP;
      return [top, hs[j]];
    }));
    x += ws[i] + GAP;
  });
  return fit ? R : null;
}
/** n 句铺满 w×h，分几行最顺眼：一块的宽是高的一倍半上下，太窄太矮的不要 */
function homeGrid(w, h, n) {
  var best = null;
  for (var r = 1; r <= n; r++) {
    var k = Math.ceil(n / r), cw = (w - GAP * (k - 1)) / k, ch = (h - GAP * (r - 1)) / r;
    if (r > 1 && Math.ceil(n / (r - 1)) === k) continue;
    var bad = Math.abs(Math.log(Math.max(cw, 0.01) / Math.max(ch, 0.01) / 1.5)) + Math.max(0, 1.9 - cw) * 9 + Math.max(0, 1.1 - ch) * 9;
    if (!best || bad < best.bad) best = {rows: r, w: cw, h: ch, bad: bad};
  }
  return best;
}
/** 平时的首页（不带上面那条说明）放得下：每张卡不小于最小的样子，放满八句也都点得准 */
function homeFits(L) {
  var v = $('#view'), u = unit(), R = homeSize(L, v.clientWidth / u, v.clientHeight / u), q = R && R.card.quick, g = q && homeGrid(q[2], q[3], JIG_MOST);
  return !!g && g.w >= 1.7 && g.h >= 1;
}

// ------------------------------------------------------------------ 摆上去

function homeSet(el, q) {
  ['left', 'top', 'width', 'height'].forEach(function (k, i) { el.style[k] = q[i].toFixed(3) + 'rem'; });
}
/** 首页重画时调一次：车机那边的版面变了就换上，再摆好 */
function homePaint() {
  if (S.home !== HM.text && !HM.drag && !HM.knob) { HM.text = S.home; HM.L = homeRead(S.home); }
  homeLay();
}
/** 照现在的版面摆好。拎着一张的时候，摆的是放下去会成的样子 */
function homeLay() {
  var b = $('.board');
  if (!b) return;
  var u = unit(), d = HM.drag, R = HM.R = homeSize(d ? d.T : HM.L, b.clientWidth / u, b.clientHeight / u, true), spot = $('.spot', b);
  Object.keys(CARD).forEach(function (id) {
    var el = homeOf(id), q = R.card[id];
    if (d && d.id === id) return homeSet(spot, q);
    homeSet(el, q);
    el.classList.toggle('up', !CARD[id].tall && q[3] > (id === 'mode' ? 2.9 : 2) && q[2] < q[3] * 1.8);
    if (id === 'stage') homeStage(q[2], q[3]);
    if (id === 'quick') homeTiles();
  });
  spot.hidden = !d;
  homeKnobs(b.clientHeight / u);
}
/** 喊话键那张多大，里面的字、圆键、音波就跟着多大。矮的那种字放左边、键放右边；又矮又窄的只留要紧的 */
function homeStage(w, h) {
  var el = $('#stage'), low = h < 6.4, kind = !low ? '' : w < 9 ? 'mini' : 'wide', x = w / 2, y = h / 3, u = Math.min(1, w / 10), k = Math.min(3.6, w * 0.42, (h - 3) * 0.6);
  if (kind === 'wide') { u = Math.min(1, w / 14, h / 5); k = Math.min(3.6, h * 0.6); x = w * 0.7; y = h / 2; }
  if (kind === 'mini') { u = Math.min(0.62, w / 10); k = Math.min(w * 0.5, (h - 1.4) * 0.8); y = (h - 1.1) / 2; }
  el.className = kind + (w < 8 ? ' thin' : '');
  /* s：变橙色时，圆键要放大几倍才盖得住整块 */
  var v = {u: u, k: k + 'rem', x: x + 'rem', y: y + 'rem', s: 2.1 * Math.sqrt(Math.pow(Math.max(x, w - x), 2) + Math.pow(Math.max(y, h - y), 2)) / k};
  Object.keys(v).forEach(function (n) { el.style.setProperty('--' + n, v[n]); });
  HM.hole = k / 2 + 0.35;
}
/** 一句的字：名字尽量一行写完，窄了就小一点；下面的小字放得下几行写几行，一行都放不下就不写 */
function homeWords(el, w, h) {
  var b = $('.b', el), few = h < 1.7 || w < 2.3, most = few ? 0.42 : 0.56, n = 0, f, m, left;
  if (!b) return;
  b.textContent.split('').forEach(function (c) { n += c < '\u2e80' ? 0.6 : 1; });
  w -= few ? 0.4 : 0.64;
  f = Math.max(few ? 0.32 : 0.42, Math.min(most, Math.floor(w / n * 100) / 100));
  left = h - (JIG.on ? 0.42 : few ? 0.16 : 0.3) - 0.12;
  m = Math.max(1, Math.floor(left / f / 1.3));
  left -= Math.min(m, Math.ceil(n / Math.max(1, Math.floor(w / f + 0.02)))) * f * 1.3 + 0.06;
  el.classList.toggle('sm', few || left < 0.435);
  el.style.setProperty('--f', f + 'rem');
  el.style.setProperty('--m', m);
  el.style.setProperty('--n', Math.max(1, Math.floor(left / 0.435)));
}
/** 常用句铺满自己那张卡。一行里谁宽谁窄，照用户拖的来 */
function homeTiles() {
  var box = $('.quick'), all = [].slice.call(box.children), n = all.length, q = HM.R.card.quick, g = homeGrid(q[2], q[3] - (JIG.on ? GRIP + 0.1 : 0), n), i = 0, y = 0;
  HM.R.tile = [];
  for (var r = 0; r < g.rows; r++) {
    var line = all.slice(i, i + Math.ceil((n - i) / (g.rows - r))), x = 0;
    var ws = homeShare(q[2] - GAP * (line.length - 1), line.map(function (el) { return HM.L.tiles[el.dataset.ref] || 1; }), line.map(function () { return 1.5; }), true);
    line.forEach(function (el, k) { homeSet(el, [x, y, ws[k], g.h]); homeWords(el, ws[k], g.h); x += ws[k] + GAP; });
    HM.R.tile.push({y: y, w: ws, refs: line.map(function (el) { return el.dataset.ref || ''; }), h: g.h});
    i += line.length;
    y += g.h + GAP;
  }
}

// ------------------------------------------------------------------ 拖边上的竖条，改宽窄

/** 每条能拖的边放一个竖条。位置变了只挪不重做：手指可能正拖着其中一条 */
function homeKnobs(H) {
  var b = $('.board'), R = HM.R, want = {}, q = R.card.quick, t = R.tile[0];
  /** 边在 x，上下从 y 到 y+h。挨着常用句的，往下放一点，别盖住句子角上的按钮 */
  function edge(key, x, y, h) {
    if (t && (Math.abs(q[0] - x) < GAP || Math.abs(q[0] + q[2] - x) < GAP)) { y = q[1] + GRIP + 1.05; h = t.h - 1.1; }
    h = Math.max(0.9, h);
    var k = Math.min(3, h);
    want[key] = [x - 0.45, y + (h - k) / 2, 0.9, k];
  }
  if (JIG.on === 'home' && !HM.drag) {
    HM.L.cols.forEach(function (c, i) {
      if (i) edge('c:' + i, R.col[i][0] - GAP / 2, 0, H);
      c.rows.forEach(function (r, j) {
        var at = R.row[i][j];
        if (j && homeTall(r) && homeTall(c.rows[j - 1])) want['h:' + i + ':' + j] = [R.col[i][0] + R.col[i][1] / 2 - 1.5, at[0] - GAP / 2 - 0.45, 3, 0.9];
        r.cards.forEach(function (k, m) { if (m) edge('r:' + i + ':' + j + ':' + m, R.card[k.id][0] - GAP / 2, at[0], at[1]); });
      });
    });
    R.tile.forEach(function (line, i) {
      var x = q[0];
      line.refs.forEach(function (ref, m) {
        if (m && ref) want['t:' + i + ':' + m] = [x - GAP / 2 - 0.4, q[1] + GRIP + 0.1 + line.y + 0.95, 0.8, Math.max(0.6, line.h - 1.1)];
        x += line.w[m] + GAP;
      });
    });
  }
  [].forEach.call(b.querySelectorAll('.knob'), function (el) {
    var k = el.dataset.knob;
    if (!want[k]) return b.removeChild(el);
    homeSet(el, want[k]);
    delete want[k];
  });
  Object.keys(want).forEach(function (k) {
    var el = document.createElement('i');
    el.className = 'knob' + (k[0] === 'h' ? ' flat' : '');
    el.dataset.knob = k;
    homeSet(el, want[k]);
    b.appendChild(el);
  });
}
/** 这条边两旁是一排里的第 i-1 份和第 i 份。now 每一份现在多大，least 最小多少，set 改 */
function homeEdge(key) {
  var p = key.split(':'), a = +p[1], b = +p[2], m = +p[3], L = HM.L, R = HM.R, row, all, refs;
  if (p[0] === 'c') return {i: a, now: R.col.map(function (c) { return c[1]; }), least: L.cols.map(homeSlim), set: function (w) { L.cols.forEach(function (c, i) { c.w = w[i]; }); }};
  if (p[0] === 'h') {
    all = L.cols[a].rows.filter(homeTall);
    return {i: all.indexOf(L.cols[a].rows[b]), flat: true, now: R.row[a].filter(function (r, j) { return homeTall(L.cols[a].rows[j]); }).map(function (r) { return r[1]; }), least: all.map(homeLow), set: function (h) { all.forEach(function (r, i) { r.h = h[i]; }); }};
  }
  if (p[0] === 'r') {
    row = L.cols[a].rows[b].cards;
    return {i: m, now: row.map(function (k) { return R.card[k.id][2]; }), least: row.map(function (k) { return CARD[k.id].w; }), set: function (w) { row.forEach(function (k, i) { k.w = w[i]; }); }};
  }
  refs = R.tile[a].refs;
  return {i: b, now: R.tile[a].w, least: refs.map(function () { return 1.7; }), set: function (w) { refs.forEach(function (ref, i) { if (ref) L.tiles[ref] = w[i] * w.length / homeSum(w); }); }};
}
/** 这边宽多少，那边就窄多少，加起来不变，所以一直是满的 */
function homeSlide() {
  var e = HM.knob, i = e.i, both = e.now[i - 1] + e.now[i], w = e.now.slice(), x = e.now[i - 1] + (e.flat ? HM.at.y - HM.at.y0 : HM.at.x - HM.at.x0) / unit();
  if (Math.abs(x * 2 - both) < 0.3) x = both / 2;            // 差不多一样宽了，就让它正好一样
  w[i - 1] = Math.max(e.least[i - 1], Math.min(both - e.least[i], x));
  w[i] = both - w[i - 1];
  e.set(w);
  if (homeFits(HM.L)) e.last = w; else e.set(e.last || e.now);
  homeLay();
}

// ------------------------------------------------------------------ 拎起来，换个地方

/** 拿走一张，空了的行和列也去掉。原来那一行做个记号，放回去还是原来的宽窄 */
function homeCut(L, id) {
  var T = homeCopy(L);
  T.cols = T.cols.filter(function (c) {
    c.rows = c.rows.filter(function (r) {
      r.cards = r.cards.filter(function (k) { if (k.id !== id) return true; T.had = {w: k.w, col: c.w}; r.mine = c.mine = true; return false; });
      return r.cards.length;
    });
    return c.rows.length;
  });
  return T;
}
/** 放进去。at = {c}：新开一列；{c, r}：在那一列里新开一行；{c, r, k}：放进那一行，排第几 */
function homePut(L, id, at) {
  var T = homeCopy(L), c = T.cols[at.c], one = {id: id, w: 1}, big = id === 'stage' ? 0.42 : CARD[id].tall ? 0.55 : 0, r;
  /** 新来的占几成，别人按原来的比例让出来 */
  function come(list, part) { return homeSum(list.map(function (x) { return x.w; })) * part / (1 - part); }
  if (at.r === undefined) T.cols.splice(at.c, 0, {w: T.cols.some(function (x) { return x.mine; }) ? come(T.cols, big || 0.2) : T.had.col, rows: [{h: 1, cards: [one]}]});
  else if (at.k === undefined) c.rows.splice(at.r, 0, {h: homeSum(c.rows.map(function (x) { return x.h; })) / c.rows.length, cards: [one]});
  else {
    r = c.rows[at.r];
    one.w = r.mine ? T.had.w : come(r.cards, big || (homeTall(r) ? 0.2 : 1 / (r.cards.length + 1)));
    r.cards.splice(at.k, 0, one);
  }
  return T;
}
/** 手指在这里松开，放到哪。贴着列的边是新开一列，靠近一张卡的上下是新开一行，靠近左右是和它并排。放不下的不算 */
function homeZone(d, x, y, W) {
  var L = d.base, R = d.R, n = L.cols.length, i = 0, j = 0, k = 0, edge = CARD[d.id].tall ? 1.4 : 0.8, go = [], col, row, q;
  while (i < n - 1 && x > R.col[i][0] + R.col[i][1] + GAP / 2) i++;
  col = R.col[i];
  if (x < (i ? col[0] + edge / 2 : edge)) go.push({c: i});
  if (x > (i < n - 1 ? col[0] + col[1] - edge / 2 : W - edge)) go.push({c: i + 1});
  while (j < R.row[i].length - 1 && y > R.row[i][j][0] + R.row[i][j][1] + GAP / 2) j++;
  row = L.cols[i].rows[j].cards;
  while (k < row.length - 1 && x > R.card[row[k].id][0] + R.card[row[k].id][2] + GAP / 2) k++;
  q = R.card[row[k].id];
  var u = (x - q[0]) / q[2], v = (y - q[1]) / q[3], up = Math.min(v, 1 - v), next = {c: i, r: j, k: k + (u > 0.5 ? 1 : 0)}, line = {c: i, r: j + (v > 0.5 ? 1 : 0)};
  go = go.concat(up < (q[3] < 2 ? 0.22 : Math.min(u, 1 - u)) ? [line, next] : [next, line]);
  return go.filter(function (at) { return homeFits(homePut(L, d.id, at)); })[0] || null;
}

function homeLift() {
  var a = HM.at, el = homeOf(a.card), r = el.getBoundingClientRect(), u = unit(), face = $('.face', el), b, w = r.width / u, h = r.height / u;
  clearTimeout(HM.wait);
  HM.wait = 0;
  jigBegin('home');
  JIG.buzz();
  b = $('.board').getBoundingClientRect();
  HM.drag = {id: a.card, el: el, base: homeCut(HM.L, a.card), T: HM.L, at: null, key: ''};
  HM.drag.R = homeSize(HM.drag.base, b.width / u, b.height / u, true);
  /* 它自己留在原地不动，画面缩小一点跟着手指走，好看清下面 */
  el.classList.add('lift');
  homeSet(el, [(r.left - b.left) / u, (r.top - b.top) / u, w, h]);
  face.style.transformOrigin = (a.x0 - r.left) + 'px ' + (a.y0 - r.top) + 'px';
  face.style.transform = 'scale(' + Math.min(1, 5 / w, 3.4 / h).toFixed(3) + ')';
  homeLay();
  homeFollow();
}
function homeFollow() {
  var d = HM.drag, a = HM.at, b = $('.board').getBoundingClientRect(), u = unit(), key;
  d.el.style.transform = 'translate(' + (a.x - a.x0).toFixed(1) + 'px,' + (a.y - a.y0).toFixed(1) + 'px)';
  if (!d.go && Math.abs(a.x - a.x0) + Math.abs(a.y - a.y0) < 2 * jigSlack()) return;
  d.go = true;
  d.at = homeZone(d, (a.x - b.left) / u, (a.y - b.top) / u, b.width / u);
  key = JSON.stringify(d.at);
  if (key === d.key) return;
  d.key = key;
  /* 路过的不算，停一下才让别人挪开 */
  clearTimeout(d.wait);
  d.wait = setTimeout(function () { d.T = homeGoal(d); homeLay(); }, 90);
}
function homeGoal(d) { return d.at ? homePut(d.base, d.id, d.at) : HM.L; }

function homeStop() {
  clearTimeout(HM.wait);
  HM.wait = 0;
  HM.at = null;
}
/** 松手。cancel = 系统把这一下收走了，当没拖过 */
function homeDrop(cancel) {
  var d = HM.drag, L = HM.L;
  homeStop();
  if (d) {
    clearTimeout(d.wait);
    if (d.go && !cancel) L = homeGoal(d);
    HM.drag = null;
    d.el.classList.remove('lift');
    d.el.style.transform = $('.face', d.el).style.transform = '';
  } else if (HM.knob) {
    HM.knob = null;
    $('.board').classList.remove('sizing');
    [].forEach.call(document.querySelectorAll('.knob.held'), function (el) { el.classList.remove('held'); });
  } else return;
  homeSave(L);
}
/** 换页了，手上的都不算了 */
function homeOpen() { homeStop(); HM.drag = HM.knob = null; }
/** 排的时候点在卡片上，什么都不做。返回 true = 这一下不用再管 */
function homeEats(t) { return JIG.on === 'home' && !!t.closest('.board') && !t.closest('[data-do]'); }

document.addEventListener('pointerdown', function (e) {
  if (HM.drag || HM.knob) return e.stopImmediatePropagation();          // 正拖着，别的手指先不理
  homeStop();
  if (tab !== 'talk' || JIG.drag || JIG.wait) return;
  var on = JIG.on === 'home', k = on && e.target.closest('.knob'), c = e.target.closest(on ? '.grab' : '.card');
  c = c && c.closest('.card').dataset.card;
  /* 平时长按小卡片也能开始排。喊话键按住是喊话，音量条按住是调音量，句子归 jig.js 管 */
  if (!k && (!c || !on && CARD[c].tall || !on && c === 'vol')) return;
  HM.at = {id: e.pointerId, card: c, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY};
  if (!k) { HM.wait = setTimeout(homeLift, on ? 150 : 480); return; }
  HM.knob = homeEdge(k.dataset.knob);
  k.classList.add('held');
  $('.board').classList.add('sizing');
});
document.addEventListener('pointermove', function (e) {
  var a = HM.at;
  if (!a || e.pointerId !== a.id) return;
  a.x = e.clientX;
  a.y = e.clientY;
  if (HM.knob) return homeSlide();
  if (HM.wait && Math.abs(a.x - a.x0) + Math.abs(a.y - a.y0) > jigSlack()) { if (!JIG.on) return homeStop(); homeLift(); }
  if (HM.drag) homeFollow();
});
document.addEventListener('pointerup', function (e) { if (HM.at && e.pointerId === HM.at.id) homeDrop(false); });
document.addEventListener('pointercancel', function (e) { if (HM.at && e.pointerId === HM.at.id) homeDrop(true); });

/** 喊话键旁边哪头空得多，弹出来的东西就放哪头，不挡着它。返回左右各让开多少像素；空着的不到 w rem 就返回空 */
function homeBeside(w) {
  var e = $('#stage'), r = e && e.getBoundingClientRect(), rail = $('#rail').getBoundingClientRect().right;
  if (!r || Math.max(r.left - rail, innerWidth - r.right) < w * unit()) return null;
  return innerWidth - r.right >= r.left - rail ? {left: r.right, right: 0} : {left: rail, right: innerWidth - r.left};
}
