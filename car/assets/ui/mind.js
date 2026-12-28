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
  {name: '别的', url: '', model: '', key: ''}
];

/** 点一下就问的 */
var QUICK = [
  ['锁车没声音', '锁车时车外没有声音，是什么原因？'], ['倒车没声音', '挂倒挡时车外没有声音，是什么原因？'],
  ['自己乱响', '没有锁车、没有挂挡，车外自己响了，怎么办？'], ['声音不够大', '车外的声音不够大，怎么调到最响？'],
  ['开头听不到', '开头几个字车外听不到，怎么办？'], ['有回声', '喊话时有回声，怎么办？'],
  ['手机连不上', '手机连不上车机，怎么办？'], ['帮我查一遍', '按现在的情况，帮我看看有没有哪里不对。']
];

/**
 * 它能建议的操作。say 怎么跟它说，label 按钮上的字，# 换成参数的意思。
 * of 参数能填什么：{值: 意思}，或者 page、scene、learn 三张现成的单子；10 = 0 到 10；没有就是不带参数
 */
var ACTS = {
  page: {say: '打开设置里的这一页', of: 'page', label: '打开「#」'},
  scene: {say: '打开这个场景，能换声音、试一下', of: 'scene', label: '打开「#」这个场景'},
  on: {say: '让这个场景以后自动响', of: 'scene', label: '让「#」自动响'},
  learn: {say: '识别这种信号', of: 'learn', label: '识别#信号'},
  sig: {say: '看车辆信号：现在读到什么、最近认出了哪些动作', label: '看车辆信号'},
  trial: {say: '开始试车，一刻钟内认出一个动作就念一声', label: '开始试车'},
  way: {say: '换喊话方式', of: {send: '松手播出', live: '实时喊话', rec: '录音试听'}, label: '换成「#」'},
  loud: {say: '换响度', of: {0: '自然', 1: '响亮', 2: '最响'}, label: '响度换成「#」'},
  talk: {say: '调喊话音量', of: 10, label: '喊话音量调到 #'},
  sfx: {say: '调音效音量', of: 10, label: '音效音量调到 #'},
  sceneVol: {say: '调场景音量', of: 10, label: '场景音量调到 #'},
  sandbox: {say: '演练模式，打开后所有声音只在车里响', of: {0: '关掉', 1: '打开'}, label: '#演练模式'},
  nr: {say: '车机话筒喊话时降噪', of: {0: '关掉', 1: '打开'}, label: '#喊话降噪'},
  test: {say: '让车外响一声，看喇叭通不通', label: '车外响一声'},
  wake: {say: '量一量喇叭多久才醒，治开头听不到', label: '量一量喇叭多久才醒'},
  logs: {say: '把运行记录打包，发给别人看', label: '导出日志'},
  report: {say: '软件真的出了毛病：选一下哪里不对，连同运行记录发给作者', label: '上报问题'},
  update: {say: '看看有没有新版', label: '检查更新'},
  issue: {say: '去写一条 issue 告诉作者', label: '去提意见'}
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
/** 告诉 AI 能给出哪些按钮：只说这一端真的有的 */
function mindActs() {
  return Object.keys(ACTS).filter(function (k) { return HELP[k]; }).map(function (k) {
    var m = mindOf(ACTS[k]);
    return k + (!m ? '' : m === 10 ? ' 0 到 10' : ' ' + Object.keys(m).map(function (v) { return v + '（' + m[v] + '）'; }).join(' ')) + '：' + ACTS[k].say;
  }).join('\n');
}
/** 它写的一个操作 → 按钮上的字；没有这个操作、参数不对就是空 */
function mindLabel(id, arg) {
  if (!ACTS.hasOwnProperty(id) || !HELP[id]) return '';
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
    if (t.who === 'bad') return '<div class="bad"><p>' + esc(t.text) + '</p>' + ops(i === last && !MD.busy ? btn('mindAgain', '再问一次', MIND_SMALL) : '') + '</div>';
    var r = mindRead(t.text);
    return '<div class="ai">' + r.html + ops(r.ops.map(function (o, n) { return btn('mindDo:' + o.act, o.label, MIND_SMALL + (n ? '' : ' hi')); }).join('')) + '</div>';
  }).join('') + (MD.busy !== 'ask' ? '' : '<div class="ai">' + (MD.now && mindRead(MD.now, true).html || '<p class="dim"><i class="spin"></i>' + (MD.think ? '正在想' : '正在看现在的情况') + '</p>') + '</div>') + '</div>';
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
  return '<p class="para">填一个 AI 服务，就能在这里问「锁车怎么不响」这样的问题。它看得到软件现在的设置和最近的记录，会照着说怎么办，能直接改的还会给出按钮，点了才动。识别信号拿不准时，也能让它挑。</p>'
    + '<p class="para">硅基流动、DeepSeek、阿里百炼、智谱这些兼容 OpenAI 接口的都行，自己电脑上跑的也行。费用由那家服务收，有的有免费的模型。</p>';
}
function mindQuick() { return '<div class="pick asks">' + QUICK.map(function (q, i) { return '<button data-do="mindQuick:' + i + '">' + q[0] + '</button>'; }).join('') + '</div>'; }
/** 会发出去什么，说在前头 */
function mindNote() {
  return mindItem('会发出去什么', '问的话、软件的设置、最近的记录和车机型号，发给上面这个服务。没有录音、位置和文件名', btn('mindLook', '看看', MIND_SMALL))
    + '<p class="para">它说的不一定都对。按钮点了才会动，动错了，在原来的地方改回来就行。</p>';
}

/** 「也给那边用」那一行。没连着就没有 */
function mindShare() {
  var x = MD[MIND_THERE[0]], who = MIND_THERE[1];
  if (!x) return '';
  if (x.old) return mindItem('也给' + who + '用', '那边更新到 1.8 以后才能收', '');
  if (!MD.on) return x.has ? mindItem(who + '上已经填好了', '在' + who + '的「设置 → AI 助手」里点「送过去」，这边就能用', '') : '';
  return x.same ? mindItem(who + '用的也是这一份', '这边改了，那边跟着改', '')
    : mindItem('也给' + who + '用', x.has ? who + '上填的是另一份' : '连同密钥一起送过去，那边不用再填', btn('mindGive', x.has ? '换成这份' : '送过去', MIND_SMALL));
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
    + '<div class="form' + (s.url ? '' : ' three') + '">' + (s.url ? '' : field('m_url', '地址', 'https:// 开头，多半以 /v1 结尾'))
    + field('m_key', '密钥', kept ? '已保存' + (MD.tail ? '，尾号 ' + MD.tail : '') + '，不改就留空' : s.url ? '粘贴 API Key' : '没有就留空') + field('m_model', '模型', '不填就自动挑') + '</div>'
    + (s.key ? mindKey(s) : '<p class="para">要兼容 OpenAI 的接口。自己电脑上跑的，连着同一个 Wi-Fi 就能用，填 http://电脑的地址:端口/v1。</p>') + '<div class="ms"></div>';
}
/** 下半：连得怎么样、换个模型。隔一会儿就变，和上半分开画 */
function mindFill() {
  var el = $('#sheet .ms'), m = MD;
  if (sheetKind !== 'mindset' || !el || !m) return;
  ['url', 'key', 'model'].forEach(function (k) { var box = $('#m_' + k); if (box && !box._mine) { box._mine = true; box.value = MF[k]; } });   // 新画出来的框，把填过的放回去
  var run = m.busy === 'link', fine = m.on && m.fine && !MF.quiet, f = $('#m_model').value.trim().toLowerCase();
  var some = m.models.filter(function (x) { return f === m.model.toLowerCase() || x.toLowerCase().indexOf(f) >= 0; });
  put(el, (m.say && !MF.quiet ? '<p class="para told">' + (run ? '<i class="spin"></i>' : '') + esc(m.say) + '</p>' : '')
    + '<div class="foot">' + (run ? btn('mindStop', '不连了') : (m.on && !fine ? btn('mindOff', MF.sure ? '确定删掉' : '删掉设置') : '') + btn('mindLink', fine ? '重新连接' : '连接', fine ? '' : 'hi') + (fine ? btn('close', '好了', 'hi') : '')) + '</div>'
    + (m.on && !run && (fine || !m.say || MF.quiet) && MF.site === mindSite(m.url) ? mindShare() : '')
    + (m.models.length < 2 || run || MF.quiet ? '' : '<div class="sub"><span>换一个模型，它有 ' + m.models.length + ' 个' + (m.models.length > 12 ? '。在上面「模型」里打几个字母能筛' : '') + '</span></div><div class="pick models">' + some.map(function (x) {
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
  mindOff: function () { if (!MF.sure) { MF.sure = true; return mindFill(); } mindPull({op: 'off'}).then(function () { closeSheet(); toast('删掉了，密钥也不在了'); }); },
  mindGive: function () { mindPull({op: 'give'}).then(function (d) { if (d.ok) toast('送过去了，' + MIND_THERE[1] + '上也能用了'); }); },
  mindClear: function () { mindPull({op: 'clear'}); },
  mindLook: function () {
    mindApi({op: 'look', acts: mindActs()}).then(function (d) {
      if (d.ok) sheet('会发出去的内容', function () { return '<p class="para">除了你打的字，每次还会带上下面这些。没有录音、位置、文件名，也没有手机的名字。让它挑信号时，发的是识别那几十秒里变过的信号名和读数。</p><pre class="diag">' + esc(d.text) + '</pre>'; }, 0, 'wide');
    });
  },
  mindQuick: function (i) { mindAsk(QUICK[+i][1]); },
  mindAgain: function () { var q = MD.turns.filter(function (t) { return t.who === 'me'; }).pop(); if (q) mindAsk(q.text); },
  mindDo: function (v) {
    var i = v.indexOf(' '), id = i < 0 ? v : v.slice(0, i), arg = i < 0 ? '' : v.slice(i + 1), label = mindLabel(id, arg);
    if (label && HELP[id](arg)) toast('好了：' + label);
  }
};
