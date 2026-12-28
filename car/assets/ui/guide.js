'use strict';
/*
 * 第一次打开时的引导。车机和手机是同一份，两边要一模一样；每一步写什么由各自的 ui.js 给：
 *   guideSteps()  [{t: 标题, p: [几句话], pic: 旁边画什么}]
 *   guideEnd()    看完了，或者跳过了
 */
var GD = {on: false, at: 0};

function guideOpen() { GD.on = true; GD.at = 0; guideDraw(); }
/** 画现在这一步。里面的东西变了（二维码到了、选了车型）再叫一次 */
function guideDraw() {
  if (!GD.on) return;
  var l = guideSteps(), s = l[GD.at], last = GD.at === l.length - 1;
  $('#guide').className = 'show';
  put($('#guide'), '<div class="gd"><div class="gt"><div class="n">' + (GD.at + 1) + ' / ' + l.length + '</div><h1>' + s.t + '</h1>' + s.p.map(function (x) { return '<p>' + x + '</p>'; }).join('')
    + '</div><div class="gb">' + s.pic + '</div></div><div class="gf">' + (last ? '' : btn('guide:end', '跳过')) + '<i></i>' + (GD.at ? btn('guide:-1', '上一步') : '')
    + btn(last ? 'guide:end' : 'guide:1', last ? '开始使用' : '下一步', 'hi') + '</div>');
}
function guideGo(v) {
  if (v !== 'end') { GD.at = Math.max(0, GD.at + +v); return guideDraw(); }
  GD.on = false;
  $('#guide').className = '';
  put($('#guide'), '');
  guideEnd();
}
/** 返回键：退一步。引导没开着返回 false */
function guideBack() { if (GD.on && GD.at) guideGo(-1); return GD.on; }
