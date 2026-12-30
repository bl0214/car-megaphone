'use strict';
/*
 * AI 助手里车机和手机一样的部分：有哪些服务可选、问什么、它的回答怎么画、填设置的那张表。
 * 两边各放一份，自检会比一个字都不差。不一样的由各自的 ui.js 给：
 *   mindApi(b)   发请求，见 Mind.java           mindShow()   有变化了，重画
 *   HELP         能替用户做的操作，名字在 ACTS 里     mindPages()  设置里有哪几页 {编号: 名字}
 *   mindSee()    翻到 AI 助手那一页             mindKey(s)   告诉用户去哪里申请密钥
 *   mindItem(标题, 说明, 右边)  画一行            MIND_SMALL   小按钮的样式
 *   MIND_THERE   另一头：[Mind 那份里叫什么, 名字]      Do.mindSend  把 #askText 里的字问出去
 *
 * AI 只能说话。它在回答末尾写「操作：名字 参数」，和 ACTS 对得上的才变成按钮，点了才做，别的一律丢掉。
 */

/** 常见的几家，都兼容 OpenAI 的接口。model 是先试哪个，它没有就自动另挑；key 是申请密钥的网页 */
var SITES = [
  {name: '硅基流动', url: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V4-Flash', key: 'https://cloud.siliconflow.cn/account/ak'},
  {name: 'DeepSeek', url: 'https://api.deepseek.com', model: 'deepseek-flash', key: 'https://platform.deepseek.com/api_keys'},
  {name: '阿里百炼', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen3.8-flash', key: 'https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key'},
  {name: '智谱', url: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-5.3-flash', key: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys'},
  {name: 'Kimi', url: 'https://api.moonshot.cn/v1', model: 'kimi-k3.1-pro', key: 'https://platform.kimi.com/console/api-keys'},
  {name: '豆包', url: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seed-2-2-turbo-261215', key: 'https://ark.volcengine.com/region:cn-beijing/apiKey'},
  {name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-5.4-mini', key: 'https://platform.openai.com/api-keys'},
  {name: '其他', url: '', model: '', key: ''}
];

/** 点一下就问的 */
var QUICK = [
  ['锁车没声音', '锁车时车外没有声音，是什么原因？'], ['倒车没声音', '挂倒挡时车外没有声音，是什么原因？'],
  ['自己乱响', '没有锁车、没有挂挡，车外却响了，怎么办？'], ['声音不够大', '车外声音不够大，怎么调？'],
  ['开头听不到', '开头几个字车外听不到，怎么办？'], ['有回声', '喊话时有回声，怎么办？'],
  ['手机连不上', '手机连不上车机，怎么办？'], ['检查设置', '检查一下现在的设置和记录有没有问题。']
];

/**
 * 它能建议的操作。say 怎么跟它说，label 按钮上的字，# 换成参数的意思。
 * of 参数能填什么：{值: 意思}，或者 page、scene、learn 三张现成的单子；10 = 0 到 10；没有就是不带参数
 */
var ACTS = {
  page: {say: '打开设置里的这一页', of: 'page', label: '打开「#」'},
  scene: {say: '打开这个场景，能换声音、试一下', of: 'scene', label: '打开「#」场景'},
  on: {say: '让这个场景以后自动响', of: 'scene', label: '打开「#」场景音'},
  learn: {say: '识别这种信号', of: 'learn', label: '识别#信号'},
  sig: {say: '看车辆信号：当前读数、最近识别到的动作', label: '查看车辆信号'},
  trial: {say: '开始试车，15 分钟内识别到动作就报一声', label: '开始试车'},
  auto: {say: '打开自动播放：上车时、到达地点自动放电台、播客或自己的声音', label: '打开「自动播放」'},
  way: {say: '换喊话方式', of: {send: '松手播出', live: '实时喊话', rec: '录音试听'}, label: '换成「#」'},
  talk: {say: '调喊话音量', of: 10, label: '喊话音量调到 #'},
  sfx: {say: '调音效音量', of: 10, label: '音效音量调到 #'},
  sceneVol: {say: '调场景音量', of: 10, label: '场景音量调到 #'},
  sandbox: {say: '演练模式，打开后所有声音只在车里响', of: {0: '关闭', 1: '打开'}, label: '#演练模式'},
  nr: {say: '车机话筒喊话时降噪', of: {0: '关闭', 1: '打开'}, label: '#喊话降噪'},
  test: {say: '播一声到车外，看喇叭通不通', label: '播放测试音'},
  wake: {say: '测量喇叭要预热多久，用于车外听不到开头', label: '设置喇叭预热'},
  logs: {say: '把日志打包成文件', label: '导出日志'},
  report: {say: '软件确实有问题：选择问题，连同日志发给作者', label: '上报问题'},
  update: {say: '检查有没有新版', label: '检查更新'},
  issue: {say: '到 GitHub 写一条 issue 给作者', label: '提意见'}
};

/** 这个操作的参数有哪些可填 */
function mindOf(a) {
  if (a.of === 'page') return mindPages();
  if (a.of === 'scene') return SCENE;
  if (a.of !== 'learn') return a.of;
  var o = {};
  Object.keys(LEARN).forEach(function (k) { o[k] = LEARN[k].name; });
  return o;
}
/** 普通模式不发送采集操作，也不把历史回答里的采集建议变成按钮。 */
function mindAllowed(id) {
  return !!HELP[id] && (!/^(learn|trial)$/.test(id) || !!(S && S.debug));
}
/** 告诉 AI 能给出哪些按钮：只说这一端真的有的 */
function mindActs() {
  return Object.keys(ACTS).filter(mindAllowed).map(function (k) {
    var m = mindOf(ACTS[k]);
    return k + (!m ? '' : m === 10 ? ' 0 到 10' : ' ' + Object.keys(m).map(function (v) { return v + '（' + m[v] + '）'; }).join(' ')) + '：' + ACTS[k].say;
  }).join('\n');
}
/** 它写的一个操作 → 按钮上的字；没有这个操作、参数不对就是空 */
function mindLabel(id, arg) {
  if (!ACTS.hasOwnProperty(id) || !mindAllowed(id)) return '';
  var m = mindOf(ACTS[id]);
  if (m === 10) return /^(\d|10)$/.test(arg) ? ACTS[id].label.replace('#', arg) : '';
  return !m ? ACTS[id].label : m.hasOwnProperty(arg) ? ACTS[id].label.replace('#', m[arg]) : '';
}

/** 一段回答拆成要显示的字和按钮。live = 还没说完，先不出按钮，写到一半的操作也先藏着 */
function mindRead(text, live) {
  var ops = [], html = '';
  text.split(/\r?\n/).forEach(function (s) {
    var had = false;
    s = s.replace(/操作\s*[:：]\s*[^a-zA-Z\n]{0,2}([a-zA-Z]+)[^a-zA-Z0-9\n]{0,2}([a-zA-Z0-9]*)(?:\s*[（(][^（）()\n]*[）)])?/g, function (m, id, arg) {
      var label = mindLabel(id, arg);
      had = true;
      if (label && ops.length < 3 && !ops.some(function (o) { return o.label === label; })) ops.push({act: id + ' ' + arg, label: label});
      return '';
    });
    s = s.replace(/^\s*#{1,6}\s+/, '').replace(/\*\*|`/g, '').replace(/^\s*[-*•]\s+/, '· ').trim();
    if (!s || /^[-=—\s]+$/.test(s) || had && !/[\u4e00-\u9fffa-zA-Z0-9]/.test(s) || live && /^[·\s「（(]*操(作.{0,3})?$/.test(s)) return;
    html += '<p>' + esc(s) + '</p>';
  });
  return {html: html, ops: live ? [] : ops};
}

// ------------------------------------------------------------------ 聊天

/** 最近一次问到的，样子见 Mind.json()；没问过是 null */
var MD = null;
/** 发一个操作过去，不带 op 就是看看 */
function mindPull(b) {
  return mindApi(b || {}).then(function (d) {
    if (!d.ok) return d;
    MD = d;
    if (MF && MF.sent && !d.busy) {             // 试完了
      MF.sent = false;
      if (d.fine) { MF.key = ''; MF.model = d.model; if (sheetKind === 'mindset') sheetPaint(); }
    }
    mindShow();
    mindFill();
    return d;
  });
}
setInterval(function () { if (MD && MD.busy && !document.hidden) mindPull(); }, 350);

function mindAsk(text) {
  mindSee();
  return mindPull({op: 'ask', text: text, acts: mindActs()});
}
/** 连的是哪一家、哪个模型 */
function mindName() { return SITES[mindSite(MD.url)].url ? SITES[mindSite(MD.url)].name + '，' + MD.model : MD.model; }

function mindTalk() {
  var last = MD.turns.length - 1;
  function ops(s) { return s ? '<div class="ops">' + s + '</div>' : ''; }
  return '<div class="chat">' + MD.turns.map(function (t, i) {
    if (t.who === 'me') return '<div class="me"><p>' + esc(t.text) + '</p></div>';
    if (t.who === 'bad') return '<div class="bad"><p>' + esc(t.text) + '</p>' + ops(i === last && !MD.busy ? btn('mindAgain', '重试', MIND_SMALL) : '') + '</div>';
    var r = mindRead(t.text);
    return '<div class="ai">' + r.html + ops(r.ops.map(function (o, n) { return btn('mindDo:' + o.act, o.label, MIND_SMALL + (n ? '' : ' hi')); }).join('')) + '</div>';
  }).join('') + (MD.busy !== 'ask' ? '' : '<div class="ai">' + (MD.now && mindRead(MD.now, true).html || '<p class="dim"><i class="spin"></i>' + (MD.think ? '正在思考' : '正在读取设置和记录') + '</p>') + '</div>') + '</div>';
}
/** 画聊天：人没有往上翻，就一直跟着最新的一句 */
var mindSeen = 0;
function mindStick(el, html) {
  var low = el.scrollHeight - el.scrollTop - el.clientHeight < 80, was = el._h, n = MD ? MD.turns.length : 0;
  put(el, html);
  if (n && el._h !== was && (low || n !== mindSeen)) el.scrollTop = el.scrollHeight;
  mindSeen = n;
}

/** 还没填过时说的 */
function mindIntro() {
  return '<p class="para">填写 AI 服务后，可以在这里提问，例如「锁车怎么不响」。AI 会根据软件的设置和最近的记录给出建议，需要改设置时给出按钮，点了才执行。</p>'
    + '<p class="para">支持兼容 OpenAI 接口的服务，如硅基流动、DeepSeek、阿里百炼、智谱，也可以用自己电脑上的。费用由服务商收取，部分模型免费。</p>';
}
function mindQuick() { return '<div class="pick asks">' + QUICK.map(function (q, i) { return '<button data-do="mindQuick:' + i + '">' + q[0] + '</button>'; }).join('') + '</div>'; }
/** 会发出去什么，说在前头 */
function mindNote() {
  return mindItem('发送的内容', '问题、软件设置、最近的记录和车机型号，不含录音、位置和文件名', btn('mindLook', '查看', MIND_SMALL))
    + '<p class="para">AI 的回答不一定正确。按钮点了才执行，之后可以在设置里改回。</p>';
}

/** 「传到手机」「传到车机」那一行。没连着就没有 */
function mindShare() {
  var x = MD[MIND_THERE[0]], who = MIND_THERE[1];
  if (!x) return '';
  if (x.old) return mindItem('传到' + who, who + '端需要 1.8 以上版本', '');
  if (!MD.on) return x.has ? mindItem(who + '已填写', '在' + who + '的「设置 → AI 助手」里点「发送」，这边就能用', '') : '';
  return x.same ? mindItem('已和' + who + '同步', '修改后自动同步', '')
    : mindItem('传到' + who, x.has ? who + '填写的内容不同，发送后覆盖' : '连同密钥一起发送，' + who + '不用再填', btn('mindGive', '发送', MIND_SMALL));
}

// ------------------------------------------------------------------ 填设置

/** 正在填的：{site 第几家, url, key, model, sent 正在等结果, quiet 上次连得怎样不说了：换了一家，或者是以前没连成, sure 点过一次删掉} */
var MF = null;
/** 是哪一家，认不出就是最后的「别的」；还没填过当成第一家 */
function mindSite(url) {
  for (var i = 0; url && i < SITES.length - 1; i++) if (url.split('/')[2] === SITES[i].url.split('/')[2]) return i;
  return url ? SITES.length - 1 : 0;
}
function mindSheet() {
  MF = {site: mindSite(MD.url), url: MD.url, key: '', model: MD.model, sent: false, quiet: !MD.fine && !MD.busy, sure: false};
  sheet('AI 助手', function () { setTimeout(mindFill, 0); return mindForm(); }, 0, 'wide');
  sheetKind = 'mindset';
  mindFill();
}
/** 上半：选哪一家、密钥、模型。框里的字不写进来，由 mindFill 放：不然字一变就要重画，正在打的会丢 */
function mindForm() {
  var s = SITES[MF.site], kept = MD.key && MF.site === mindSite(MD.url);
  function field(id, name, hint) { return '<label>' + name + '<input class="field" id="' + id + '" placeholder="' + hint + '" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'; }
  return '<div class="pick sites">' + SITES.map(function (x, i) { return '<button class="' + (i === MF.site ? 'cur' : '') + '" data-do="mindPick:' + i + '">' + x.name + '</button>'; }).join('') + '</div>'
    + '<div class="form' + (s.url ? '' : ' three') + '">' + (s.url ? '' : field('m_url', '地址', 'https:// 开头，一般以 /v1 结尾'))
    + field('m_key', '密钥', kept ? '已保存' + (MD.tail ? '，尾号 ' + MD.tail : '') + '，不改就留空' : s.url ? '粘贴 API Key' : '没有就留空') + field('m_model', '模型', '不填则自动选择') + '</div>'
    + (s.key ? mindKey(s) : '<p class="para">需要兼容 OpenAI 的接口。自己电脑上的服务，连同一个 Wi-Fi 后填 http://电脑地址:端口/v1。</p>') + '<div class="ms"></div>';
}
/** 下半：连得怎么样、换个模型。隔一会儿就变，和上半分开画 */
function mindFill() {
  var el = $('#sheet .ms'), m = MD;
  if (sheetKind !== 'mindset' || !el || !m) return;
  ['url', 'key', 'model'].forEach(function (k) { var box = $('#m_' + k); if (box && !box._mine) { box._mine = true; box.value = MF[k]; } });   // 新画出来的框，把填过的放回去
  var run = m.busy === 'link', fine = m.on && m.fine && !MF.quiet, f = $('#m_model').value.trim().toLowerCase();
  var some = m.models.filter(function (x) { return f === m.model.toLowerCase() || x.toLowerCase().indexOf(f) >= 0; });
  put(el, (m.say && !MF.quiet ? '<p class="para told">' + (run ? '<i class="spin"></i>' : '') + esc(m.say) + '</p>' : '')
    + '<div class="foot">' + (run ? btn('mindStop', '取消') : (m.on && !fine ? btn('mindOff', MF.sure ? '确定删除' : '删除设置') : '') + btn('mindLink', fine ? '重新连接' : '连接', fine ? '' : 'hi') + (fine ? btn('close', '完成', 'hi') : '')) + '</div>'
    + (m.on && !run && (fine || !m.say || MF.quiet) && MF.site === mindSite(m.url) ? mindShare() : '')
    + (m.models.length < 2 || run || MF.quiet ? '' : '<div class="sub"><span>可选模型 ' + m.models.length + ' 个' + (m.models.length > 12 ? '，在「模型」里输入字母可筛选' : '') + '</span></div><div class="pick models">' + some.map(function (x) {
      return '<button class="cut ' + (x === m.model ? 'cur' : '') + '" data-do="mindModel:' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>'));
}
document.addEventListener('input', function (e) { if (/^m_/.test(e.target.id)) { mindKeep(); mindFill(); } });
/* 键盘上的回车就是「问」 */
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'askText') { e.preventDefault(); Do.mindSend(); } });
/** 打在框里的先记下来，再重画 */
function mindKeep() { ['url', 'key', 'model'].forEach(function (k) { var el = $('#m_' + k); if (el) MF[k] = el.value.trim(); }); }
function mindLink() {
  var s = SITES[MF.site];
  MF.sent = true;
  MF.quiet = false;
  mindPull({op: 'link', url: s.url || MF.url, key: MF.key, model: MF.model, like: s.model}).then(function (d) { if (!d.ok) MF.sent = false; });
}

/** 这一页的按钮，各自并进 ui.js 的 Do 里 */
var MindDo = {
  mindSet: mindSheet,
  mindPick: function (i) { mindKeep(); MF.site = +i; MF.quiet = true; MF.model = MF.site === mindSite(MD.url) ? MD.model : ''; sheetPaint(); mindFill(); },
  mindLink: function () { mindKeep(); if (document.activeElement) document.activeElement.blur(); mindLink(); },
  mindModel: function (x) { mindKeep(); MF.model = x; sheetPaint(); mindLink(); },
  mindStop: function () { mindPull({op: 'stop'}); },
  mindOff: function () { if (!MF.sure) { MF.sure = true; return mindFill(); } mindPull({op: 'off'}).then(function () { closeSheet(); toast('设置和密钥已删除'); }); },
  mindGive: function () { mindPull({op: 'give'}).then(function (d) { if (d.ok) toast('已传到' + MIND_THERE[1]); }); },
  mindClear: function () { mindPull({op: 'clear'}); },
  mindLook: function () {
    mindApi({op: 'look', acts: mindActs()}).then(function (d) {
      if (d.ok) sheet('发送的内容', function () { return '<p class="para">每次提问会附上下面的内容，不含录音、位置、文件名和手机名称。让 AI 选信号时，发送的是识别期间变化过的信号名和读数。</p><pre class="diag">' + esc(d.text) + '</pre>'; }, 0, 'wide');
    });
  },
  mindQuick: function (i) { mindAsk(QUICK[+i][1]); },
  mindAgain: function () { var q = MD.turns.filter(function (t) { return t.who === 'me'; }).pop(); if (q) mindAsk(q.text); },
  mindDo: function (v) {
    var i = v.indexOf(' '), id = i < 0 ? v : v.slice(0, i), arg = i < 0 ? '' : v.slice(i + 1), label = mindLabel(id, arg);
    if (label && HELP[id](arg)) toast('已执行：' + label);
  }
};
