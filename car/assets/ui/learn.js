'use strict';
/*
 * 识别信号、信号记忆库里要说的话和要画的内容，车机和手机各放一份，自检会比一个字都不差。
 * 能识别哪十二种、每一步留多久由车机端的 Topic.java 定，这里跟着它写；画按钮、画一行用的是各自 ui.js 里的。
 */

/** 十五个场景叫什么，和车机端的 Scenes.java 一样 */
var SCENE = {lock: '锁车', unlock: '解锁', reverse: '倒车', belt: '安全带', low: '低电量', left: '左转', right: '右转', drive: '起步', park: '停车', start: '启动', off: '熄火', neutral: '空挡', hazard: '双闪', door: '开门', charge: '充电'};
/** 试车时做了没念的，回来点一下 */
var MARKS = ['刚锁了车', '刚解了锁', '刚挂了倒挡', '刚开了门', '刚打了转向灯', '刚打了双闪'];

/**
 * ready 第一句提示之前要准备好的    go 开始之前的说明    steps 播报的四步
 * again 认出来以后怎么试一下          care 要当心的     number 不用做动作，照着仪表上的数去找
 */
var LEARN = {
  lock: {name: '锁车', ready: '带钥匙下车，关好车门', go: '点「开始」后带钥匙下车，关好车门，按提示操作。约 60 秒，锁车、黑屏不影响，车外也有语音提示。', steps: ['锁车', '解锁', '再锁一次', '再解锁'], again: '再锁一次车试试'},
  belt: {name: '安全带', ready: '坐在主驾，不系安全带', go: '坐在主驾，不系安全带。点「开始」后按提示操作，约 40 秒。', steps: ['系上安全带', '解开', '再系上', '再解开'], again: '不系安全带，踩住刹车挂 D 挡试试'},
  reverse: {name: '倒挡', ready: '踩住刹车，挡位在 P', go: '踩住刹车，挡位在 P。点「开始」后按提示操作，约 45 秒。', steps: ['挂倒挡', '挂回 P 挡', '再挂倒挡', '再挂回 P 挡'], again: '踩住刹车挂倒挡试试',
    care: '全程踩住刹车，车后不要站人'},
  drive: {name: '前进挡', ready: '踩住刹车，挡位在 P', go: '踩住刹车，挡位在 P。点「开始」后按提示操作，约 45 秒。', steps: ['挂 D 挡', '挂回 P 挡', '再挂 D 挡', '再挂回 P 挡'], again: '踩住刹车挂 D 挡试试',
    care: '全程踩住刹车，车前不要站人'},
  neutral: {name: '空挡', ready: '踩住刹车，挡位在 P', go: '踩住刹车，挡位在 P。点「开始」后按提示操作，约 45 秒。', steps: ['挂 N 挡', '挂回 P 挡', '再挂 N 挡', '再挂回 P 挡'], again: '踩住刹车挂 N 挡试试',
    care: '停在平地，全程踩住刹车'},
  left: {name: '左转灯', ready: '不打转向灯', go: '停车，不打转向灯。点「开始」后按提示操作，约 40 秒。', steps: ['打开左转灯', '关掉', '再打开左转灯', '再关掉'], again: '停车打左转灯试试'},
  right: {name: '右转灯', ready: '不打转向灯', go: '停车，不打转向灯。点「开始」后按提示操作，约 40 秒。', steps: ['打开右转灯', '关掉', '再打开右转灯', '再关掉'], again: '停车打右转灯试试'},
  hazard: {name: '双闪', ready: '关闭双闪', go: '停车，关闭双闪。点「开始」后按提示操作，约 45 秒。', steps: ['打开双闪', '关掉双闪', '再打开双闪', '再关掉'], again: '再打开一次双闪试试'},
  door: {name: '车门', ready: '坐在主驾，关好车门', go: '停车，坐在主驾，关好车门。点「开始」后按提示操作，约 45 秒。', steps: ['打开主驾车门', '关上车门', '再打开', '再关上'], again: '停车开一下车门试试',
    care: '开门前先看后方有没有人和车'},
  power: {name: '电源', ready: '停车，挂 P 挡', go: '停车，挂 P 挡，拉好手刹。点「开始」后按提示操作，约 60 秒，车外也有语音提示。熄火后车机马上断电的车识别不了。', steps: ['熄火断电', '启动通电', '再断电', '再通电'], again: '熄火再启动试试'},
  charge: {name: '充电枪', ready: '下车，拿好充电枪', go: '车停在充电桩旁。点「开始」后下车拿好充电枪，按提示操作。约 90 秒，车外也有语音提示。', steps: ['插上充电枪', '拔下来', '再插上', '再拔下来'], again: '再插一次充电枪试试'},
  low: {name: '电量', number: true, go: '保持通电，输入仪表显示的电量，点「开始」。约 15 秒，不用操作。', again: '看「低电量」页显示的电量对不对'}
};

/**
 * 识别信号那张弹层里的内容。
 * @param L 车机报上来的进展
 * @param o known 这一种已经认识了 / item(标题, 说明, 右边) 画一行 / small 小按钮的样式 / file 总认不对时，记录去哪里拿
 *          ai 有没有 AI 能问，null = 车机端太旧，还不会 / wait 手机正拿着去问自己的 AI / fresh 不看上次的结果，重新填
 */
function learnView(L, topic, o) {
  var T = LEARN[topic], mine = L.topic === topic && !o.fresh, care = T.care ? '<p class="para big">' + svg('warn') + T.care + '</p>' : '', small = o.small || '';
  function para(s) { return '<p class="para">' + s + '</p>'; }
  function foot(s) { return '<div class="foot">' + s + '</div>'; }
  function item(i, ctl) { return o.item(esc(i.label), esc(i.detail) + (i.why ? '。' + esc(i.why) : ''), ctl); }
  if (mine && L.state === 'run') {
    var left = Math.ceil(L.next / 1000);
    return care + '<h1 class="ver">' + (T.number ? '正在查找读数 ' + L.n : L.step ? '第 ' + L.step + ' 步：' + T.steps[L.step - 1] : '准备：' + T.ready) + '</h1>'
      + para((T.number ? '不用操作，还剩 ' + left + ' 秒' : L.step < 4 ? left + ' 秒后播报' + (L.step ? '下' : '第') + '一步，听到再做' : '即将完成') + '。已收到 ' + L.count + ' 次变化。')
      + '<div class="prog"><i style="width:' + Math.min(100, L.ms / L.total * 100).toFixed(1) + '%"></i></div>' + foot(btn('learnOp:cancel', '取消'));
  }
  if (mine && L.state === 'done') {
    var u = L.items[L.used], asking = o.wait || L.ai === 'ask';
    var rest = L.items.map(function (i, n) { return n === L.used ? '' : item(i, btn('learnUse:' + n, '用这个', small + (u || n || o.ai ? '' : ' hi'))); }).join('');
    return (u ? '<h1 class="ver">识别成功，已启用</h1>' + item(u) + para(T.again + '。不对就重新识别' + (rest ? '，或换用下面的信号' : '') + '。')
        : rest ? para(T.number ? '有几个读数都符合。选一个，或等电量变化 2% 以上再识别。' : '没有完全符合的信号。下面几个比较接近，选一个，' + T.again + '。')
          : '<h1 class="ver">没有识别到</h1>' + para(T.number ? '没有和仪表一致的读数。有的车几分钟才报一次电量，请稍后再试。' : '听到提示再操作，每次只做一步。请重新识别。'))
      + (asking ? para('<i class="spin"></i>AI 正在分析') : L.say ? para('AI：' + esc(L.say)) : o.ai === false && !u ? para('在「设置 → AI 助手」填写后，可以让 AI 帮忙选。') : '')
      + rest + (L.file && !u ? para(o.file) : '')
      + foot(btn('learnOp:again', '重新识别', u || o.ai ? '' : 'hi') + (o.ai && !asking ? btn('learnOp:ai', '让 AI 选', u ? '' : 'hi') : '') + (u ? btn('close', '完成', 'hi') : ''));
  }
  return care + (T.number ? para(T.go) + '<input class="field" id="lowNow" inputmode="numeric" maxlength="3" placeholder="仪表电量，如 76">'
      : para(T.go + '只读取信号，不改车辆设置。') + '<ol class="steps">' + T.steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>')
    + foot((o.known ? btn('learnOp:clear', '清除识别结果') : '') + btn('learnOp:start', '开始', 'hi'));
}

/* ---- 信号记忆库 ---- */

/** 这一条是怎么来的 */
var FROM = {built: '软件自带', seed: '其他车主提供', learn: '识别得到', pick: '手动选择', ai: 'AI 选择'};

/** 好的有几条 */
function bookCount(d) { return d.list.filter(function (o) { return !o.state; }).length; }

/** 按信号分组，正在用的在前，标成不对的在后。删掉的只留个记号，不给人看。按钮上的数是第几条 */
function bookView(d, item, small) {
  return Object.keys(LEARN).map(function (t) {
    var l = [];
    d.list.forEach(function (o, i) { if (o.topic === t && o.state !== 'gone') l.push({o: o, i: i, r: d.use[t] === o.key ? 0 : o.state ? 2 : 1}); });
    l.sort(function (a, b) { return a.r - b.r || (b.o.n || 0) - (a.o.n || 0) || a.i - b.i; });
    return l.length ? '<div class="sub"><span>' + LEARN[t].name + '</span></div>' + l.map(function (x) {
      var o = x.o, built = o.from === 'built';
      return item(esc(d.labels[o.key] || o.key), (x.r === 0 ? '<b>正在使用</b>，' : x.r === 2 ? '已标为不对，' : '') + (FROM[o.from] || '') + (o.name ? '，' + esc(o.name) : o.car && o.car !== d.car ? '，' + esc(o.car) : '') + (o.n ? '，触发过 ' + o.n + ' 次' : ''),
        x.r === 0 ? btn('bookOp:bad:' + x.i, '不对', small) : (x.r === 2 ? btn('bookOp:ok:' + x.i, '恢复', small) : built ? '' : btn('bookOp:use:' + x.i, '用这个', small)) + (built ? '' : btn('bookOp:gone:' + x.i, '删除', small)));
    }).join('') : '';
  }).join('');
}
/** 点了上面的按钮，要发给车机的 */
function bookAsk(d, v) {
  var i = v.indexOf(':'), op = v.slice(0, i), o = d.list[+v.slice(i + 1)];
  return op === 'use' ? {op: 'use', topic: o.topic, key: o.key} : {op: 'mark', topic: o.topic, key: o.key, state: op === 'ok' ? '' : op};
}
