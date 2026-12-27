'use strict';
/*
 * 背景怎么摆。车机端和手机端各放一份，两份一模一样（contract_test.js 会核对）。
 * Fit 和 shared/src/…/Fit.java 是同一套算法：取景框里看到的，就是铺上去的样子。
 */
var Fit = {
  /**
   * 图 w×h 放进画面 W×H。cx、cy = 图上哪一点放在画面正中间，0~1；z = 1 刚好铺满，再小就露出边。
   * 返回左、上、宽、高。比画面大的不许拉出边来，比画面小的不许跑出去
   */
  place: function (w, h, W, H, cx, cy, z) {
    var k = Math.max(W / w, H / h) * z;
    function at(size, room, c) {
      var p = room / 2 - c * size;
      return size >= room ? Math.min(0, Math.max(room - size, p)) : Math.max(0, Math.min(room - size, p));
    }
    return [at(w * k, W, cx), at(h * k, H, cy), w * k, h * k];
  },
  /** 四边有没有露出来 */
  gap: function (p, W, H) { return p[2] < W - 0.5 || p[3] < H - 0.5; },
  /** 整张图都看得见，z 是多少 */
  least: function (w, h, W, H) { return Math.min(W / w, H / h) / Math.max(W / w, H / h); }
};

/** 界面大概挡住哪些地方。车机：左边的标签、喊话键、右边的句子；手机：大键、常用句、两排按钮、底下的标签 */
function ghost(a) { return a.map(function (r) { return '<b style="left:' + r[0] + '%;top:' + r[1] + '%;width:' + r[2] + '%;height:' + r[3] + '%' + (r[4] || '') + '"></b>'; }).join(''); }
var GHOST = {
  car: ghost([[0, 0, 8.8, 100], [8.8, 0, 38, 100]].concat([0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return [48.4 + i % 4 * 12.8, i < 4 ? 19 : 52, 12, 30]; }))),
  phone: ghost([[27.5, 43.5, 45, 20, ';border-radius:50%'], [5, 69, 29, 5.8], [36, 69, 29, 5.8], [67, 69, 33, 5.8], [5, 76, 90, 6], [5, 83, 90, 6], [0, 90.5, 100, 9.5, ';border-radius:0']])
};

function backPlace(b) { return Fit.place(b.w, b.h, b.frame[0], b.frame[1], b.cx, b.cy, b.z); }
function backGap(b) { return Fit.gap(backPlace(b), b.frame[0], b.frame[1]); }

/** 四层各放在哪：模糊的底、纯色的底、图、压暗。b = 原生给的那一份（Backdrop.java） */
function backCss(b, dark) {
  var W = b.frame[0], H = b.frame[1], p = backPlace(b), gap = backGap(b);
  function box(r) { return 'left:' + r[0] / W * 100 + '%;top:' + r[1] / H * 100 + '%;width:' + r[2] / W * 100 + '%;height:' + r[3] / H * 100 + '%'; }
  return [
    box(Fit.place(b.w, b.h, W, H, 0.5, 0.5, 1.06)),
    b.fill === 'color' ? 'background:' + (b.color || b.auto) : 'display:none',
    box(gap && b.fill === 'stretch' ? [0, 0, W, H] : p),
    'background:rgba(' + (dark ? '16,18,20,' : '233,235,238,') + (10 - b.show) * 0.085 + ')'
  ];
}
/** 取景框里的内容。ghost = 界面的大概样子，好看出哪里会被挡住 */
function backHtml(b, dark, ghost) {
  var c = backCss(b, dark);
  return '<img src="' + b.soft + '" style="' + c[0] + '"><i style="' + c[1] + '"></i><img src="' + b.still + '" style="' + c[2] + '"><i style="' + c[3] + '"></i><div class="ghost">' + ghost + '</div>';
}
/** 取景框多大：放得进 w×h 里，样子和画面一样 */
function backSize(b, w, h) {
  var k = Math.min(w / b.frame[0], h / b.frame[1]);
  return 'width:' + (b.frame[0] * k).toFixed(3) + 'rem;height:' + (b.frame[1] * k).toFixed(3) + 'rem';
}

/**
 * 让一个取景框能动：一根手指拖，两根手指放大缩小。
 * changed = 每动一下叫一声，滑条、按钮好跟着变
 */
function backEdit(el, b, dark, changed) {
  var W = b.frame[0], H = b.frame[1], least = Fit.least(b.w, b.h, W, H), most = 5, fingers = {};
  function draw() {
    var c = backCss(b, dark);
    for (var i = 0; i < 4; i++) el.children[i].style.cssText = c[i];
    changed();
  }
  /** 图的左上角放到 x、y。放不到那里就放到最近的地方 */
  function move(x, y) {
    var p = backPlace(b);
    b.cx = (W / 2 - x) / p[2];
    b.cy = (H / 2 - y) / p[3];
    p = backPlace(b);
    b.cx = (W / 2 - p[0]) / p[2];
    b.cy = (H / 2 - p[1]) / p[3];
  }
  /** 换成 z 倍，画面上 x、y 那一点不动 */
  function zoom(z, x, y) {
    var p = backPlace(b), fx = (x - p[0]) / p[2], fy = (y - p[1]) / p[3];
    b.z = Math.max(least, Math.min(most, z));
    p = backPlace(b);
    move(x - fx * p[2], y - fy * p[3]);
    draw();
  }
  function spot(e) { var r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
  function pair() { return Object.keys(fingers).map(function (k) { return fingers[k]; }); }
  function mid(a) { return a.length < 2 ? a[0] : [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; }
  function apart(a) { return a.length < 2 ? 1 : Math.max(1, Math.sqrt(Math.pow(a[0][0] - a[1][0], 2) + Math.pow(a[0][1] - a[1][1], 2))); }
  el.addEventListener('pointerdown', function (e) {
    if (pair().length > 1) return;
    fingers[e.pointerId] = spot(e);
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', function (e) {
    if (!fingers[e.pointerId]) return;
    var was = pair(), m = mid(was), d = apart(was), now, n;
    fingers[e.pointerId] = spot(e);
    now = pair();
    n = mid(now);
    var p = backPlace(b);
    move(p[0] + n[0] - m[0], p[1] + n[1] - m[1]);
    if (now.length > 1) zoom(b.z * apart(now) / d, n[0], n[1]); else draw();
  });
  function up(e) { delete fingers[e.pointerId]; }
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  /* 滑条走的是倍数：每走一格，大小变化的比例一样 */
  var span = Math.log(most / least);
  return {
    b: b, draw: draw, least: least,
    /** 滑条在哪，0~1 */
    at: function () { return Math.log(b.z / least) / span; },
    slide: function (v) { zoom(least * Math.exp(v * span), W / 2, H / 2); },
    zoom: function (z) { zoom(z, W / 2, H / 2); }
  };
}
/** 填边的几种颜色。空的 = 图四边的平均颜色 */
var INKS = ['#000000', '#2B2F36', '#8A8F98', '#F2F3F5', '#1E3A5F', '#27483A'];
/** 交给原生的那几样 */
function backGeo(b, fresh) { return {fresh: !!fresh, cx: b.cx, cy: b.cy, z: b.z, fill: b.fill, color: b.color, show: b.show}; }
