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
 * ready 听到第一句提示之前要准备好的    go 开始之前说的    steps 跟着念的四步
 * again 认出来以后怎么试一下          care 要当心的     number 不用做动作，照着仪表上的数去找
 */
var LEARN = {
  lock: {name: '锁车', ready: '拿上钥匙下车，关好所有车门', go: '点「开始」，拿上钥匙下车，关好所有车门，听到提示再做下面的动作。大约 60 秒，锁了车、屏幕黑了也不影响，车外也会念。', steps: ['锁车', '解锁', '再锁一次', '再解锁'], again: '再锁一次车，听听响不响'},
  belt: {name: '安全带', ready: '在主驾坐好，先别系安全带', go: '在主驾坐好，先别系安全带。点「开始」，听到提示再做下面的动作，大约 40 秒。', steps: ['系上安全带', '解开', '再系上', '再解开'], again: '不系安全带，踩住刹车挂一下 D 挡试试'},
  reverse: {name: '倒挡', ready: '踩住刹车，挡位在 P', go: '踩住刹车，挡位在 P。点「开始」，听到提示再做下面的动作，大约 45 秒。', steps: ['挂倒挡', '挂回 P 挡', '再挂倒挡', '再挂回 P 挡'], again: '踩住刹车挂一下倒挡，听听响不响',
    care: '全程踩住刹车，车后面别站人'},
  drive: {name: '前进挡', ready: '踩住刹车，挡位在 P', go: '踩住刹车，挡位在 P。点「开始」，听到提示再做下面的动作，大约 45 秒。', steps: ['挂 D 挡', '挂回 P 挡', '再挂 D 挡', '再挂回 P 挡'], again: '踩住刹车挂一下 D 挡，听听响不响',
    care: '全程踩住刹车，车前面别站人'},
  neutral: {name: '空挡', ready: '踩住刹车，挡位在 P', go: '踩住刹车，挡位在 P。点「开始」，听到提示再做下面的动作，大约 45 秒。', steps: ['挂 N 挡', '挂回 P 挡', '再挂 N 挡', '再挂回 P 挡'], again: '踩住刹车挂一下 N 挡，听听响不响',
    care: '车停在平地上，全程踩住刹车'},
  left: {name: '左转灯', ready: '先别打灯', go: '停着车，先别打灯。点「开始」，听到提示再做下面的动作，大约 40 秒。', steps: ['打开左转灯', '关掉', '再打开左转灯', '再关掉'], again: '停着车打一下左转灯，听听响不响'},
  right: {name: '右转灯', ready: '先别打灯', go: '停着车，先别打灯。点「开始」，听到提示再做下面的动作，大约 40 秒。', steps: ['打开右转灯', '关掉', '再打开右转灯', '再关掉'], again: '停着车打一下右转灯，听听响不响'},
  hazard: {name: '双闪', ready: '先关着双闪', go: '停着车，先关着双闪。点「开始」，听到提示再做下面的动作，大约 45 秒。', steps: ['打开双闪', '关掉双闪', '再打开双闪', '再关掉'], again: '再打开一次双闪，听听响不响'},
  door: {name: '车门', ready: '坐在主驾，关好车门', go: '停好车，坐在主驾，关好车门。点「开始」，听到提示再做下面的动作，大约 45 秒。', steps: ['打开主驾车门', '关上车门', '再打开', '再关上'], again: '停着车开一下车门，听听响不响',
    care: '开门前先看一眼，后面有没有人和车过来'},
  power: {name: '电源', ready: '车停好，挂在 P 挡', go: '车停好，挂在 P 挡，拉好手刹。点「开始」，听到提示再做下面的动作，大约 60 秒，车里没声音了车外也会念。熄火以后车机跟着关掉的话，这一种识别不了。', steps: ['熄火断电', '启动通电', '再断电', '再通电'], again: '熄一次火再启动，听听响不响'},
  charge: {name: '充电枪', ready: '下车，把充电枪拿在手里', go: '车停在充电桩旁边。点「开始」，下车把充电枪拿在手里，听到提示再做下面的动作。大约 90 秒，车外也会念。', steps: ['插上充电枪', '拔下来', '再插上', '再拔下来'], again: '再插一次充电枪，听听响不响'},
  low: {name: '电量', number: true, go: '车通着电，照仪表上写的电量填一个数，再点「开始」。大约 15 秒，不用做别的，软件自己找出哪个读数是它。', again: '看看低电量那一页写的电量对不对'}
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
    return care + '<h1 class="ver">' + (T.number ? '正在找写着 ' + L.n + ' 的读数' : L.step ? '第 ' + L.step + ' 步：' + T.steps[L.step - 1] : '准备：' + T.ready) + '</h1>'
      + para((T.number ? '不用做别的，还要 ' + left + ' 秒' : L.step < 4 ? left + ' 秒后念' + (L.step ? '下' : '第') + '一句，听到再做' : '马上就好') + '。已经看到 ' + L.count + ' 次变化。')
      + '<div class="prog"><i style="width:' + Math.min(100, L.ms / L.total * 100).toFixed(1) + '%"></i></div>' + foot(btn('learnOp:cancel', '取消'));
  }
  if (mine && L.state === 'done') {
    var u = L.items[L.used], asking = o.wait || L.ai === 'ask';
    var rest = L.items.map(function (i, n) { return n === L.used ? '' : item(i, btn('learnUse:' + n, '用这个', small + (u || n || o.ai ? '' : ' hi'))); }).join('');
    return (u ? '<h1 class="ver">认出来了，已经用上</h1>' + item(u) + para(T.again + '。不对的话，再来一次' + (rest ? '，或者换下面的' : '') + '。')
        : rest ? para(T.number ? '有几个读数都对得上。选一个，或者等电量变了 2% 以上再找一次，就能分清。' : '没有两遍都对得上的。下面这些有点像，选一个，' + T.again + '。')
          : '<h1 class="ver">这次没认出来</h1>' + para(T.number ? '没有和仪表一样的读数。有的车隔几分钟才报一次电量，过一会儿再找一次。' : '听到提示再做动作，做完别着急做下一个，再来一次试试。'))
      + (asking ? para('<i class="spin"></i>AI 正在看刚才的记录') : L.say ? para('AI 说：' + esc(L.say)) : o.ai === false && !u ? para('在「设置 → AI 助手」里填好以后，拿不准的可以让 AI 挑。') : '')
      + rest + (L.file && !u ? para(o.file) : '')
      + foot(btn('learnOp:again', '再来一次', u || o.ai ? '' : 'hi') + (o.ai && !asking ? btn('learnOp:ai', '让 AI 挑', u ? '' : 'hi') : '') + (u ? btn('close', '好了', 'hi') : ''));
  }
  return care + (T.number ? para(T.go) + '<input class="field" id="lowNow" inputmode="numeric" maxlength="3" placeholder="仪表上的电量，比如 76">'
      : para(T.go + '做完会自己用上，只读取，不改车上任何设置。') + '<ol class="steps">' + T.steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>')
    + foot((o.known ? btn('learnOp:clear', '不用识别到的') : '') + btn('learnOp:start', '开始', 'hi'));
}

/* ---- 信号记忆库 ---- */

/** 这一条是怎么来的 */
var FROM = {built: '软件自带', seed: '别的车主认出来的', learn: '跟着提示认出来的', pick: '自己挑的', ai: 'AI 挑的'};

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
      return item(esc(d.labels[o.key] || o.key), (x.r === 0 ? '<b>正在用</b>，' : x.r === 2 ? '试过不对，不会再用，' : '') + (FROM[o.from] || '') + (o.name ? '，' + esc(o.name) : o.car && o.car !== d.car ? '，' + esc(o.car) : '') + (o.n ? '，触发过 ' + o.n + ' 次' : ''),
        x.r === 0 ? btn('bookOp:bad:' + x.i, '不对，别用了', small) : (x.r === 2 ? btn('bookOp:ok:' + x.i, '其实是对的', small) : built ? '' : btn('bookOp:use:' + x.i, '用这个', small)) + (built ? '' : btn('bookOp:gone:' + x.i, '删掉', small)));
    }).join('') : '';
  }).join('');
}
/** 点了上面的按钮，要发给车机的 */
function bookAsk(d, v) {
  var i = v.indexOf(':'), op = v.slice(0, i), o = d.list[+v.slice(i + 1)];
  return op === 'use' ? {op: 'use', topic: o.topic, key: o.key} : {op: 'mark', topic: o.topic, key: o.key, state: op === 'ok' ? '' : op};
}
