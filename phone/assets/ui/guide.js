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

/* 两端共用。每次只展开一个问题，窄屏上也看得清操作步骤。 */
var FAQ = [
  ['为什么不宜长时间大音量使用车外喇叭？',
    '车外喇叭主要用来播放短提示音。持续大音量播放容易积热，可能损坏喇叭。',
    '尽量短时、低音量使用。放歌、唱歌和声浪优先选车内，听到失真或收到过热提醒就停止播放。'],
  ['锁车或解锁为什么没声音？',
    '一直没声音，先检查车机「设置 → 车外喇叭」是否接通，再确认对应场景已开启，音量大于 0。若「场景 → 车辆信号」里没有锁车记录，这款车可能还没适配。',
    '偶尔没声音，可能是车机已经关机或应用已停止运行，收不到车辆信号。行车自动落锁、停车自动开锁通常不会触发音效。'],
  ['车内声浪、演练模式没声音怎么办？',
    '检查车机媒体音量和应用内音量。停车后打开车机「设置 → 音量和音质 → 车内音效兼容」，点「车内试听」，再试声浪或演练模式。',
    '仍无声，可备份自定义声音和设置后卸载重装。已经重装过就不用再试，请在「设置 → 上报问题」发送日志，注明车外是否有声。'],
  ['转向灯、双闪的声音会响多久？',
    '默认信号在就一直循环，关掉转向灯或双闪就停。内置声音和自己上传的音效都这样循环，不是只响一遍。',
    '连续响约 20 秒后会自动改成响一段、歇一段，防止车外喇叭积热，信号还在就保持这个节奏，不会到固定时间就停。不想循环，可到「场景」里关掉对应场景的循环。'],
  ['遇到问题或想提需求怎么办？',
    '先在车机上安装应用，停车后试几次相关场景，记下发生时间、操作和实际结果。',
    '打开「设置 → 上报问题」，选择最接近的情况，发送日志并保留编号。想补充说明或提新需求，可连接手机端后在上报页填写。'],
  ['原车喇叭连不上（坦克 500、25 款坦克 300 等）怎么用 USB 外接喇叭？',
    '部分车型原车仪表系统加密或未开放车外通道（如坦克 500、25 款坦克 300 等）。把免驱 USB 声卡插到车机中控 USB 数据口（注意不是纯充电口），再到车机「设置 → 车外喇叭」把输出通道切到 USB 声卡，即可喊话、播音效、放场景音，且尽量不打断车内音乐。',
    '方案一（有线直连，稳、无延迟，推荐）：车机 USB 数据口 → 免驱 USB 外置声卡（3.5mm 输出）→ 3.5mm 音频线穿防火墙或门缝 → 12V 迷你功放板（保险盒 ACC 取电，熄火自动断电）→ 机舱防水号角喇叭（固定在进气格栅内侧避高温处）。',
    '方案二（无线免走线，安装简单）：车机 USB 数据口 → 免驱 USB 无线音频发射器（优先选 2.4G 低延迟款，其次蓝牙 5.3）→ 车外或机舱放防水蓝牙音箱，或无线接收器配 12V 防水号角。',
    '选购避坑：① USB 声卡（约 15~40 元）搜「免驱 USB 外置声卡 3.5mm 车机」，选 UAC 1.0 免驱芯片（CM108 / KT0210 等），带绿色 3.5mm 输出口，不要买需装电脑驱动的；② 功放和喇叭（约 40~120 元）搜「12V 车载防水号角喇叭 喊话器」配「12V 迷你功放板 3.5mm 输入」（15~30W，注意防水与加装保险丝）；③ 全程走 USB 外设，不改动原车线路与总线。',
    [['faq-usb-wire.webp', '有线直连 / 无线免走线两种接线示意图'], ['faq-usb-parts.webp', '推荐购买件外观与选购要点样例']]]
], faqAt = 1;
function faqView(action) {
  return '<div class="faq">' + FAQ.map(function (entry, i) {
    var open = i === faqAt;
    return '<div class="qa' + (open ? ' current' : '') + '"><button data-do="faqToggle:' + i + '" aria-expanded="' + open + '"><span>' + entry[0] + '</span><b>' + (open ? '−' : '+') + '</b></button>'
      + (open ? '<div class="answer">' + entry.slice(1).map(function (part) {
        if (typeof part === 'string') return '<p>' + part + '</p>';
        return '<div class="faq-pics">' + part.map(function (pic) {
          return '<div class="faq-pic"><img src="' + pic[0] + '" alt="' + pic[1] + '"><span>' + pic[1] + '</span></div>';
        }).join('') + '</div>';
      }).join('')
        + (i > 0 && action ? btn(action, '上报问题', 'hi') : '') + '</div>' : '') + '</div>';
  }).join('') + '</div>';
}
function faqToggle(i) { faqAt = +i === faqAt ? -1 : +i; V.setup.paint(); }

/** 正在运行新版，Android 装的仍是旧包。同一个包名覆盖安装，最后一步在系统里确认。 */
function moveBody(u, car) {
  u = u || {};
  if (u.state === 'reload' || u.state === 'copy') {
    return '<p class="para">' + (u.state === 'copy' ? '正在校验本机安装包' : '正在下载并校验 Megaphone 安装包' + (u.done ? '，已下载 ' + mb(u.done) : '')) + '…</p>'
      + '<div class="foot">' + btn('up:cancel', '取消') + '</div>';
  }
  return '<p class="para">CarTalk 旧安装包将于 2027 年 1 月 12 日停止更新。请尽快换用「鸣野」Megaphone 安装包，继续接收更新。</p>'
    + '<p class="para">新版已在本机。点「覆盖安装」，在系统中确认即可，设置和配对都会保留。' + (car ? '车机无法直接安装时，可先保存到 Download。' : '') + '</p>'
    + (u.state === 'bad' && u.why ? '<p class="para">' + esc(u.why) + '</p>' : '')
    + '<div class="foot">' + btn('up:again', '覆盖安装', 'hi') + btn('up:reload', '重新下载', '', 'down') + '</div>'
    + '<div class="foot">' + (car ? btn('autoOp:keep', '保存到 Download') : '') + btn('close', '稍后提醒') + '</div>';
}
