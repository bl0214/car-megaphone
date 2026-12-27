/*
 * 用车机同版本的 Chromium 66 打开界面，像手指一样去点，并截图。
 * 用法: node --experimental-websocket test/browser.js <chrome.exe> <输出目录> [只跑某几步,逗号分隔]
 */
const {spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [chrome, out, only] = process.argv.slice(2);
const HTTP = 8100 + process.pid % 700, CDP = HTTP + 1000;
const W = +process.env.W || 2736, HH = +process.env.H || 980;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, fails = 0;
const wait = {};
function send(method, params) {
  return new Promise((ok, no) => { wait[++id] = [ok, no]; ws.send(JSON.stringify({id, method, params: params || {}})); });
}
async function js(code) {
  const r = await send('Runtime.evaluate', {expression: code, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(code.slice(0, 80) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 400));
  return r.result.value;
}
const touch = (type, x, y) => send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{x, y}]});
async function at(sel, n) {
  const p = await js(`(function(){var e=document.querySelectorAll(${JSON.stringify(sel)})[${n || 0}];if(!e)return null;e.scrollIntoView({block:'nearest'});var r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  if (!p) throw new Error('页面上没有 ' + sel);
  return p;
}
async function tap(sel, n) { const [x, y] = await at(sel, n); await touch('touchStart', x, y); await sleep(40); await touch('touchEnd'); await sleep(160); }
async function shot(name) {
  const r = await send('Page.captureScreenshot', {format: 'png'});
  fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64'));
}
function check(ok, what) { console.log((ok ? '  通过  ' : '  失败  ') + what); if (!ok) fails++; }
const doing = d => `[data-do="${d}"]`;

const STEPS = {
  async talk() {
    const st = () => js(`document.querySelector('#stage').dataset.s`);
    await shot('talk-idle');
    let [x, y] = await at('#stage');
    check(x < W * 0.35, '喊话键在左手边');
    await touch('touchStart', x, y);
    await sleep(1600);
    check(await js('__mock.d.talk.on && __mock.d.talk.kind') === 'hold' && await st() === 'send', '松手播出：按下去开始录');
    await shot('talk-send');
    await touch('touchEnd');
    await sleep(900);
    check(await js('__mock.d.now && __mock.d.now.kind') === 'take' && await st() === 'take', '松手就播到车外');
    await shot('talk-take');
    await touch('touchStart', x, y);
    await sleep(500);
    check(await st() === 'send', '还在播也能接着说下一句');
    for (let i = 1; i <= 8; i++) await touch('touchMove', x + i * 90, y);
    await sleep(100);
    check((await js(`document.querySelector('#stage h1').textContent`)).includes('不播'), '滑出去会提示松手就不播');
    await shot('talk-drop');
    await touch('touchEnd');
    await sleep(300);
    check(!await js('__mock.d.now') && await st() === 'idle', '滑出去松手，不播');
    await tap('#stage');
    await sleep(400);
    await tap(doing('drop'));
    check(!await js('__mock.d.now') && !await js('__mock.d.talk.on'), '点一下录着，可以不播');

    await tap(doing('mode:live'));
    [x, y] = await at('#stage');
    await touch('touchStart', x, y);
    await sleep(450);
    check(await st() === 'wait', '实时：按下去立刻开始');
    await shot('talk-wait');
    await sleep(3200);
    check(await st() === 'air', '接通后整块变橙色');
    await shot('talk-air');
    await touch('touchMove', x + 700, y + 100);
    await sleep(100);
    check(await js('__mock.d.talk.on'), '实时喊话时手指滑动不会中断');
    await js(`__mock.say('车外连着响了 10 秒。响太久可能伤到喇叭，最好歇一会儿', true);refresh()`);
    await sleep(400);
    const [bx, by, bw, bh] = await js(`(function(){var r=document.querySelector('#toast').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()`), key = await js(`document.querySelector('#stage').getBoundingClientRect().right`);
    check(await js(`document.querySelector('#toast').className`) === 'show warn' && await js('__mock.d.talk.on') && await st() === 'air', '响了 10 秒：冒黄色气泡，喊话照样继续');
    check(bx >= key && by > 0 && bw < W && bh < HH, '气泡不挡喊话键，也不出屏');
    await shot('talk-long');
    await touch('touchEnd');
    await sleep(250);
    check(!await js('__mock.d.talk.on') && await st() === 'idle', '松手就停');
    await tap('#stage');
    await sleep(300);
    check(await js('__mock.d.talk.on && __mock.d.talk.kind') === 'latch', '点一下 = 一直开着');
    await tap('#stage');
    check(!await js('__mock.d.talk.on'), '再点一下关');
    await js(`__mock.d.phone.peer='小米 14';__mock.d.talk={on:true,kind:'latch',src:'phone',at:Date.now()-5000};refresh()`);
    await sleep(300);
    await shot('talk-phone');
    [x, y] = await at('#stage');
    await touch('touchStart', x, y);
    await sleep(400);
    check(await js('__mock.d.talk.src') === 'page', '手机在说话时，按住就换成车里说');
    await touch('touchEnd');
    await js(`__mock.d.phone.peer='';refresh()`);

    await tap('.home .lvl');
    check(await js('__mock.d.vol.talk') === 5, '点音量条中间 = 5');
    [x, y] = await at('.home .lvl');
    const wide = await js(`document.querySelector('.home .lvl').clientWidth`);
    await touch('touchStart', x, y);
    for (let i = 1; i <= 10; i++) await touch('touchMove', x + i * wide * 0.04, y + i * 3);
    await touch('touchEnd');
    await sleep(100);
    check(await js('__mock.d.vol.talk') === 9, '拖动音量条跟手');
    await tap(doing('fxs'));
    await shot('sheet-fx');
    await tap(doing('fx:2'));
    check(await js('__mock.d.fx') === 2, '换声音效果');
    await js('goBack()');
    await js('__mock.api.volume({talk:8});__mock.api.fx({mode:0});__mock.api.shout_mode({mode:"send"});refresh()');

    await tap('.quick .say', 2);
    await sleep(900);
    check(await js('__mock.d.now && __mock.d.now.id') === 'say:after_you', '首页的常用句一点就播');
    await shot('talk-say');
    await tap('.quick .say', 2);
    check(!await js('__mock.d.now'), '再点一下停');
    await js(`__mock.d.phone.ask={id:'q1',name:'小米 14',code:'4821'};refresh()`);
    await sleep(200);
    await shot('sheet-ask');
    await tap(doing('phoneOp:allow'));
    await sleep(200);
    check(await js('S.phone.peer') === '小米 14' && !await js(`document.querySelector('#mask').className`), '新手机要在车机上点允许');
    await js(`__mock.d.phone.peer='';__mock.d.phone.list.pop();refresh()`);
  },
  async rec() {
    await tap(doing('mode:rec'));
    await shot('rec-idle');
    const [x, y] = await at('#stage');
    await touch('touchStart', x, y);
    await sleep(3300);
    check(await js(`document.querySelector('#stage').dataset.s`) === 'rec' && !await js('__mock.d.talk.on'), '录音时不往车外送');
    await shot('rec-on');
    await touch('touchEnd');
    await sleep(600);
    check(await js(`document.querySelector('#stage').dataset.s`) === 'ready', '松手后进入试听');
    await shot('rec-ready');
    await tap(doing('recListen'));
    await sleep(900);
    check(await js('!!__mock.d.rec.preview'), '在车里听一遍');
    await shot('rec-listen');
    await tap(doing('recSend'));
    await sleep(1500);
    check(await js(`document.querySelector('#stage').dataset.s`) === 'take', '播给车外');
    await shot('rec-play');
    await sleep(3000);
    await tap(doing('recSave'));
    await sleep(200);
    check(await js('S.sounds.length') === 11 && await js('S.sounds[10].voice'), '存起来，进「我的」行车语');
    await tap(doing('recRedo'));
    await js(`__mock.api['sound/delete']({id:'v10'});__mock.api.shout_mode({mode:'send'});refresh()`);
  },
  async sound() {
    await tap('[data-tab=sound]');
    await sleep(200);
    await shot('say');
    check(await js(`document.querySelectorAll('.says').length`) === 6, '行车语按场合分组，自己的在最前');
    await tap(doing('say:say:beam'));
    await sleep(900);
    check(await js('__mock.d.now && __mock.d.now.id') === 'say:beam', '行车语一点就播');
    await tap('#stop');
    await tap(doing('set.say_who:m'));
    await sleep(150);
    check(await js('SAY.who') === 'm', '换成男声');
    await tap(doing('edit:home'));
    await shot('say-pick');
    await tap(doing('say:say:rest'));
    check(await js('S.quick.length') === 8, '首页满 8 个就不再加');
    await tap(doing('say:say:thanks'));
    await tap(doing('say:say:rest'));
    await sleep(100);
    check(await js(`S.quick.map(function(x){return x.ref}).join()`) === 'say:sorry,say:after_you,say:excuse,say:beam,say:light,say:move,say:reverse,say:rest', '挑首页的句子，按点的先后排');
    await tap(doing('edit:'));
    await tap(doing('edit:manage'));
    await shot('say-manage');
    await tap(doing('edit:'));
    await tap(doing('kind:sfx'));
    await shot('sound');
    await tap('.tile', 3);
    await sleep(1500);
    check(await js('__mock.d.now && __mock.d.now.id') === 'lib:s3' && await js(`document.querySelectorAll('.tile.play').length`) === 1, '音效点一下就播');
    await shot('sound-play');
    await tap('.tile', 3);
    check(!await js('__mock.d.now'), '再点一下停');
    await tap(doing('loop:1'));
    await tap('.tile', 1);
    await sleep(600);
    check(await js('__mock.d.now.loop'), '循环播放');
    await tap('#stop');
    check(!await js('__mock.d.now'), '左下角停止');
    await tap(doing('loop:0'));
    await tap(doing('edit:manage'));
    await tap('.tile', 0);
    await js(`document.querySelector('#newName').value='叮咚'`);
    await shot('sound-edit');
    await tap(doing('rename:s0'));
    check(await js('S.sounds[0].name') === '叮咚', '改名');
    await tap('.tile', 7);
    await tap(doing('del:s7'));
    check(await js('S.sounds.length') === 10, '删除要点两下，第一下不删');
    await tap(doing('del:s7'));
    await sleep(100);
    check(await js('S.sounds.length') === 9, '第二下才删');
    await tap(doing('edit:'));
    await tap(doing('tts'));
    await js(`document.querySelector('#ttsText').value='请让一让，谢谢'`);
    await shot('sheet-tts');
    await tap(doing('ttsGo:play'));
    await sleep(700);
    check(await js('__mock.d.now && __mock.d.now.id') === 'tts', '打字播报');
    await js('goBack()');
    await tap('#stop');
    await tap(doing('files'));
    await sleep(500);
    await shot('sheet-files');
    await js('goBack()');
    await js('__mock.d.store=false;refresh()');
    await sleep(100);
    await tap(doing('files'));
    await sleep(100);
    check((await js(`document.querySelector('#sheet').textContent`)).includes('还没允许'), '没有存储权限时说清楚，不说成“没找到文件”');
    await shot('sheet-files-perm');
    await tap(doing('perm'));
    await js('refresh()');
    await sleep(400);
    check(await js(`!!document.querySelector('#sheet [data-do^=import]')`), '允许以后文件自己列出来');
    await js('goBack()');
    await tap(doing('phone'));
    await sleep(300);
    await shot('sheet-phone');
    await tap('#sheet .x');
    await sleep(200);
    check(!await js('__mock.d.up.on'), '关掉弹层就关掉传输服务');
  },
  async song() {
    const tabs = () => js(`[].filter.call(document.querySelectorAll('#rail [data-tab]'),function(b){return b.offsetWidth}).map(function(b){return b.textContent}).join()`);
    await js('refresh()');
    await sleep(200);
    check(!/唱歌/.test(await tabs()) && (await tabs()).split(',').length === 4, '放歌和唱歌平时关着，左边没有这一页');
    await tap('[data-tab=setup]');
    await tap(doing('page:horn'));
    await shot('music-off');
    await tap(doing('music:1'));
    await sleep(700);
    await shot('sheet-music');
    const b = await js(`[].map.call(document.querySelectorAll('#sheet .foot button'),function(e){return [e.textContent,e.getBoundingClientRect().left]})`);
    check(b.map(x => x[0]).join() === '先不打开,我知道风险，打开' && b[0][1] < b[1][1] && !await js('S.music'), '打开前先说清楚会伤喇叭，再点一次才算');
    await tap(doing('close'));
    check(!await js('__mock.d.set.music_on') && !/唱歌/.test(await tabs()), '不打开就还是关着');
    check(/先确认/.test(await js(`__mock.api.settings({music_on:true}).error`)), '没确认过，原生也不让开');
    await tap(doing('music:1'));
    await sleep(700);
    await tap(doing('musicOn'));
    await sleep(300);
    await shot('music-on');
    check(await js('S.music') && /唱歌/.test(await tabs()), '确认以后左边出现「唱歌」');
    await tap('[data-tab=song]');
    await sleep(300);
    await shot('song-idle');
    await js('__mock.d.store=false;refresh()');
    await sleep(200);
    await shot('song-perm');
    await tap(doing('perm'));
    await js('refresh()');
    await sleep(200);
    check(!await js(`document.querySelector('.songs .perm')`), '允许以后歌单里的提示消失');
    await tap('.songs .item', 1);
    await sleep(1600);
    check(await js('__mock.d.music.playing'), '点歌就放');
    await tap('#mic');
    await sleep(3000);
    check(await js('__mock.d.talk.on && __mock.d.talk.kind') === 'sing' && await js('__mock.d.music.playing'), '歌放着的同时开麦');
    await shot('song-sing');
    await tap('#mic');
    const [x, y] = await at('.bar');
    await touch('touchStart', x, y);
    await touch('touchMove', x + 200, y);
    await touch('touchEnd');
    await sleep(100);
    check(Math.abs(await js('__mock.d.music.pos') / 218000 - 0.5) > 0.05, '拖动进度');
    await tap(doing('align'));
    await tap(doing('alignBy:20'));
    await sleep(100);
    check(await js('__mock.d.music.align') === 20, '人声对齐微调');
    await shot('sheet-align');
    await js('goBack()');
    await tap('#stop');
    await sleep(200);
    check(!await js('__mock.d.music.playing'), '左下角停止也停歌');
    await tap('.songs .item', 1);
    await sleep(400);
    await js(`api('settings',{music_on:false}).then(refresh)`);
    await sleep(300);
    check(await js('tab') === 'talk' && !/唱歌/.test(await tabs()) && !await js('__mock.d.music.playing'), '在手机上关掉：歌停了，这一页也收起来');
    await tap('[data-tab=setup]');
    await tap(doing('page:horn'));
    await tap(doing('music:1'));
    await sleep(700);
    await tap(doing('musicOn'));
    await sleep(200);
    await tap(doing('music:0'));
    await sleep(200);
    check(!await js('S.music') && !await js(`document.querySelector('#mask').className`), '关掉不用确认');
  },
  async scene() {
    await tap('[data-tab=scene]');
    await sleep(300);
    await shot('scene-lock');
    await tap(doing('scene:reverse'));
    await shot('scene-reverse');
    await tap(doing('sceneSound:chime:b04.pcm'));
    await sleep(100);
    check(await js('__mock.scene.list[2].sound') === 'chime:b04.pcm' && await js('__mock.d.cabin') === 'chime:b04.pcm', '选声音：选中并在车里放一遍');
    await tap(doing('sceneOn.drive:1'));
    check(await js(`__mock.scene.list.filter(function(x){return x.key==='drive'})[0].on`), '开关场景');
    await tap(doing('sceneTest:drive'));
    await sleep(700);
    check(await js('__mock.d.now && __mock.d.now.kind') === 'scene', '车外试一下');
    await tap('#stop');
    await tap(doing('scene:belt'));
    await shot('scene-belt');
    await tap(doing('sceneTest:belt'));
    await sleep(300);
    check(!await js('__mock.d.now') && await js('S.inside') === '安全带' && await js(`document.querySelector('#stop').className`) === 'live dry', '安全带默认在车里响，左下角能停');
    await tap(doing('sceneOut:1'));
    await sleep(100);
    check(await js('__mock.scene.list[3].out') === true && !!await js(`document.querySelector('.foot .go')`), '可以改成在车外响');
    await tap(doing('sceneOut:0'));
    await tap(doing('learn:belt'));
    await shot('sheet-learn-belt');
    await tap(doing('learnOp:start'));
    await sleep(1200);
    await tap(doing('learnOp:finish'));
    await sleep(100);
    await tap(doing('learnUse:0'));
    await sleep(100);
    check(await js('__mock.scene.learned.belt') && !await js('__mock.scene.learned.lock'), '识别安全带信号');
    await tap(doing('scene:low'));
    await shot('scene-low');
    await tap(doing('sceneAt:30'));
    await sleep(100);
    check(await js('__mock.scene.list[4].at') === 30, '低电量改成 30%');
    await tap(doing('perm'));
    await js(`api('scene').then(gotScene)`);
    await sleep(100);
    check(!await js(`document.querySelector('.detail [data-do=perm]')`), '允许读电量以后按钮消失');
    await tap(doing('scene:lock'));
    await tap(doing('learn:lock'));
    await shot('sheet-learn');
    await tap(doing('learnOp:start'));
    await sleep(1200);
    await shot('sheet-learn-run');
    await tap(doing('learnOp:finish'));
    await sleep(100);
    await shot('sheet-learn-done');
    await tap(doing('learnUse:0'));
    await sleep(100);
    check(await js('__mock.scene.learned.lock'), '识别锁车信号');
  },
  async setup() {
    await tap('[data-tab=setup]');
    await sleep(300);
    await shot('setup-ball');
    await tap(doing('set.ball_sz:l'));
    await sleep(100);
    check(await js('__mock.d.set.ball_sz') === 'l', '悬浮球大小');
    await tap(doing('set.autostart:0'));
    check(await js('__mock.d.set.autostart') === false, '开关写回');
    for (const f of ['duo', 'card']) { await tap(doing('set.ball_form:' + f)); await sleep(150); await shot('setup-ball-' + f); }
    check(await js('__mock.d.set.ball_form') === 'card', '悬浮球样子');
    await tap('.tune .lvl');
    await sleep(100);
    check(await js('__mock.d.set.ball_op') === 5, '悬浮球深浅');
    await js('__mock.d.set.ball_op=10');
    await tap(doing('dbl'));
    await sleep(100);
    await shot('sheet-dbl');
    await tap(doing('setDbl:lib:s2'));
    check(await js('__mock.d.set.ball_dbl') === 'lib:s2', '双击放哪一段');
    await tap(doing('page:voice'));
    await tap(doing('set.loud:1'));
    await sleep(100);
    check(await js('__mock.d.set.loud') === 1, '响度');
    await js('__mock.d.set.loud=2');
    await tap(doing('hd'));
    await shot('sheet-hd');
    await tap(doing('hdOp:play'));
    await sleep(500);
    check(await js('__mock.d.now && __mock.d.now.id') === 'hd1' && await js('__mock.d.set.hd') === 0, '高清先放一句，还没打开');
    await shot('sheet-hd-1');
    await tap(doing('hdOp:no'));
    check(await js('hdStep') === 2, '没声音就换第二种方式');
    await tap(doing('hdOp:yes'));
    await sleep(100);
    check(await js('__mock.d.set.hd') === 2, '听清了才打开高清');
    await js('__mock.d.set.hd=0;__mock.d.now=null');
    for (const p of ['voice', 'phone', 'look', 'horn', 'key', 'about']) { await tap(doing('page:' + p)); await sleep(100); await shot('setup-' + p); }
    await tap(doing('page:horn'));
    await tap(doing('link'));
    await tap(doing('linkProbe'));
    await sleep(500);
    await shot('sheet-link');
    await js('goBack()');
    await tap(doing('diag'));
    await sleep(400);
    await shot('sheet-diag');
    check(!await js(`document.querySelector('[data-do=logs]')`), '没连手机时不放「发到手机」');
    await js(`__mock.d.phone.peer='小米 14';refresh()`);
    await sleep(150);
    await shot('sheet-diag-phone');
    await tap(doing('logs'));
    await sleep(100);
    check(await js('__mock.d.logs') === 1 && !await js(`document.querySelector('#mask').className`), '日志发到手机');
    await js(`__mock.d.phone.peer='';refresh()`);
    await tap(doing('page:look'));
    await tap(doing('update'));
    await sleep(100);
    check(/正在问/.test(await js(`document.querySelector('#sheet').textContent`)), '点检查更新就去查');
    await sleep(1500);
    check(/有新版 1.7.0/.test(await js(`document.querySelector('#sheet').textContent`)) && /忽略/.test(await js(`document.querySelector('.notes').textContent`)), '查到新版，写着改了什么');
    await shot('sheet-update');
    await js('goBack()');
    await sleep(100);
    await js('refresh()');
    await sleep(200);
    await shot('setup-new');
    check(await js(`document.querySelectorAll('.new').length`) === 2, '有新版时「设置」和「通用」上有标记');
    await tap(doing('reset'));
    await tap(doing('resetGo'));
    await sleep(100);
    check(!await js(`document.querySelector('#mask').className`), '恢复默认设置');
    await tap(doing('page:horn'));
    await tap(doing('mode:1'));
    await sleep(200);
    check(await js('__mock.d.sandbox'), '演练模式');
    await tap('[data-tab=talk]');
    await js(`__mock.api.shout_mode({mode:'live'});refresh()`);
    await tap('#stage');
    await sleep(1500);
    await shot('talk-dry');
    await tap('#stage');
    await js(`__mock.api.shout_mode({mode:'send'})`);
    await js(`__mock.d.sandbox=false;refresh()`);
  },
  /* 打开软件时有新版 */
  async up() {
    const base = 'http://127.0.0.1:' + HTTP + '/', sheet = () => js(`document.querySelector('#mask').className ? document.querySelector('#sheet').textContent : ''`);
    const open = async (q, ms) => { await send('Page.navigate', {url: base + q}); await sleep(ms || 1900); };
    await open('?new=1');
    check(/有新版 1.7.0/.test(await sheet()) && /现在是 1.6.0/.test(await sheet()), '一打开就问要不要更新');
    await shot('up-ask');
    const b = await js(`[].map.call(document.querySelectorAll('#sheet .foot button'),function(e){return [e.textContent,e.getBoundingClientRect().left,e.offsetWidth]})`);
    check(b.map(x => x[0]).join() === '更新,忽略,忽略此版本' && b[0][1] < b[1][1] && b[0][2] > b[2][2], '三个选择：更新在最左边，也最大');
    const [x, y] = await at('#stage');
    await touch('touchStart', x, y);
    await sleep(500);
    check(await js('__mock.d.talk.on') && !!await sheet(), '弹窗开着，左边照样能按住喊话');
    await touch('touchEnd');
    await js(`__mock.d.now=null;refresh()`);
    await tap(doing('close'));
    check(!await sheet() && await js('__mock.d.later') === 1, '忽略');
    await sleep(1500);
    await js('refresh()');
    await sleep(300);
    check(!await sheet() && await js(`document.querySelectorAll('.new').length`) === 1, '这次不再弹，「设置」上留着标记');
    await tap('[data-tab=setup]');
    await tap(doing('page:look'));
    await tap(doing('update'));
    check(!/忽略$/.test((await js(`[].map.call(document.querySelectorAll('#sheet .foot button'),function(e){return e.textContent}).join()`))), '自己点进来看的，不用再放「忽略」');

    await open('?new=1');
    await tap(doing('up:skip'));
    await shot('up-skip');
    check(!await sheet() && await js('__mock.api.update({}).up.skip'), '忽略此版本');
    await js('refresh()');
    await sleep(1500);
    check(!await sheet() && !await js(`document.querySelectorAll('.new').length`), '以后不弹，也没有标记');
    await tap('[data-tab=setup]');
    await tap(doing('page:look'));
    await shot('up-look-skip');
    await tap(doing('update'));
    check(/不会再弹/.test(await sheet()) && await js(`!!document.querySelector('[data-do="up:go"]')`), '想更新时，设置里还能更新');

    await open('?new=1', 100);
    await js(`new Promise(function(ok){var t=setInterval(function(){var b=window.S&&document.querySelector('[data-do="up:go"]');if(b){clearInterval(t);b.click();ok()}},20)})`);
    check(await js(`!__mock.api.update({}).up.state`), '刚弹出来那一下点不动，免得误点');
    await sleep(900);
    await js(`__mock.d.set.music_on=true;__mock.api['music/play']({id:'m1'});refresh()`);
    await tap(doing('up:go'));
    await sleep(900);
    check(await js(`parseFloat(document.querySelector('.prog i').style.width)`) > 10, '下载时看得到进度');
    await shot('up-get');
    await sleep(2400);
    await shot('up-wait');
    check(/等手上这件事做完/.test(await sheet()) && !await js('__mock.d.swapped'), '正在放歌，先等着');
    await tap(doing('up:now'));
    await sleep(500);
    check(await js('__mock.d.swapped && S.news') === '', '也可以不等，马上换');

    await open('?new=1&sys=1');
    await tap(doing('up:go'));
    await sleep(3200);
    await shot('up-sys');
    await tap(doing('up:keep'));
    await tap(doing('up:install'));
    check(await js('__mock.d.installed'), '自己换不了的：能安装，也能存出来');

    await open('?new=fell');
    check(!await sheet(), '换过没起来的那一版，不再弹');
    await tap('[data-tab=setup]');
    await tap(doing('page:look'));
    await tap(doing('update'));
    await shot('up-fell');
    check(/没起来/.test(await sheet()), '设置里说清楚，可以再试');

    await open('?new=1&net=0', 300);
    await js(`__mock.d.talk={on:true,kind:'latch',src:'page',at:Date.now()-5000};refresh()`);
    await sleep(1500);
    check(!await sheet(), '正在喊话时不弹');
    await js(`__mock.d.talk.on=false;refresh()`);
    await sleep(500);
    check(/有新版/.test(await sheet()), '喊完了再弹');
    await tap('[data-tab=sound]');
    check(!await sheet() && await js('__mock.d.later') === 1, '去别的页，就当是忽略');
    check(await js('__mock.d.shown'), '界面画出来以后，告诉过原生');
    await open('');
  },
  async light() {
    await js(`__mock.d.theme='light';__mock.d.set.music_on=true;refresh()`);
    await tap('[data-tab=talk]');
    await sleep(200);
    await shot('light-talk');
    await tap('[data-tab=sound]');
    await shot('light-say');
    await tap(doing('kind:sfx'));
    await tap('.tile', 7);
    await sleep(1500);
    await shot('light-sound');
    await tap('[data-tab=song]');
    await sleep(200);
    await shot('light-song');
    await tap('[data-tab=scene]');
    await sleep(200);
    await shot('light-scene');
    await tap('[data-tab=setup]');
    await sleep(200);
    await shot('light-setup');
    await js(`__mock.say('说了 10 秒了。一次放太久可能伤到车外喇叭，最好分几次说', true);refresh()`);
    await sleep(300);
    await shot('light-long');
  },
  /* 手机扫码打开的网页 */
  async phone() {
    await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
    await send('Page.navigate', {url: 'http://127.0.0.1:' + HTTP + '/phone'});
    await sleep(500);
    check(await js(`!document.querySelector('#app').hidden && /1.6 MB/.test(document.querySelector('#appnote').textContent) && document.querySelector('#app a').getAttribute('href') === '/app.apk'`), '扫码打开就能装手机端');
    const pick = async (sel, names) => {
      const files = names.map(n => { const f = path.join(tmp, n); fs.writeFileSync(f, Buffer.alloc(300000)); return f; });
      const {root} = await send('DOM.getDocument'), {nodeId} = await send('DOM.querySelector', {nodeId: root.nodeId, selector: sel});
      await send('DOM.setFileInputFiles', {files, nodeId});
      await js(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new Event('change',{bubbles:true}))`);
    };
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-up-'));
    await pick('[data-to=up]', ['欢迎光临.mp3', '露营 & 开饭.wav']);
    await sleep(250);
    await shot('phone-up');
    await sleep(1200);
    check(await js(`[].map.call(document.querySelectorAll('#sounds b'),function(b){return b.textContent}).join('|')`) === '叮咚礼貌提醒|谢谢礼让|欢迎光临|露营 & 开饭' && await js(`document.querySelectorAll('#q_up li').length`) === 0, '一次选两个音效，依次传完');
    await pick('[data-to=up_song]', ['公路向西.flac', '下载的歌.ncm']);
    await sleep(1500);
    check(await js(`document.querySelectorAll('#songs li').length`) === 2 && /放不了/.test(await js(`document.querySelector('#q_up_song').textContent`)), '歌曲传进去；放不了的格式说明原因');
    await js(`window.confirm=function(){return true};document.querySelector('#sounds [data-del]').click()`);
    await sleep(200);
    check(await js(`document.querySelectorAll('#sounds li').length`) === 3, '删除');
    await shot('phone');
    await send('Page.navigate', {url: 'http://127.0.0.1:' + HTTP + '/phone?nomusic'});
    await sleep(500);
    check(await js(`document.querySelector('#song').hidden && !document.querySelector('#song').offsetHeight && !!document.querySelector('#sounds li')`), '放歌和唱歌关着时，不放传歌的地方');
    await shot('phone-nomusic');
    fs.rmSync(tmp, {recursive: true});
  },
  /* 每个能点的东西量一遍：短边不小于 88 像素，字不小于 26 像素 */
  async size() {
    const seen = {};
    await js('__mock.d.set.music_on=true;refresh()');
    await sleep(200);
    for (const t of ['talk', 'sound', 'sfx', 'song', 'scene', 'setup', 'voice', 'phone', 'horn', 'key', 'look', 'about']) {
      if (t === 'sfx') await tap(doing('kind:sfx'));
      else if (await js(`!!document.querySelector('[data-tab=${t}]')`)) await tap(`[data-tab=${t}]`);
      else await tap(doing('page:' + t));
      await sleep(250);
      const r = await js(`(function(){var u=parseFloat(document.documentElement.style.fontSize)/100,o=[];
        document.querySelectorAll('button,.lvl,.bar,[data-do]').forEach(function(e){if(e.classList.contains('sw'))return;var b=e.getBoundingClientRect();if(b.width&&Math.min(b.width,b.height)/u<87.5)o.push(['小',e.textContent.slice(0,12)||e.className,Math.round(b.width/u),Math.round(b.height/u)])});
        document.querySelectorAll('body *').forEach(function(e){if(!e.childNodes.length||![].some.call(e.childNodes,function(n){return n.nodeType===3&&n.data.trim()}))return;if(!e.getBoundingClientRect().width)return;var f=parseFloat(getComputedStyle(e).fontSize)/u;if(f<25.9)o.push(['字',e.textContent.slice(0,12),f])});
        document.querySelectorAll('.btn,.seg button,.pick button,h1,.lvl span,#rail button,.say .b,.adds button').forEach(function(e){if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)o.push(['溢出',e.textContent.slice(0,14),e.scrollWidth,e.clientWidth])});
        document.querySelectorAll('button,.lvl,[data-do],h1').forEach(function(e){var b=e.getBoundingClientRect(),p=e.parentElement;if(!b.width)return;while(p&&!/auto|scroll/.test(getComputedStyle(p).overflowY))p=p.parentElement;if(!p&&(b.bottom>innerHeight+1||b.right>innerWidth+1||b.top<-1||b.left<-1))o.push(['出屏',e.textContent.slice(0,12),Math.round(b.right/u),Math.round(b.bottom/u)])});
        if(document.documentElement.scrollWidth>innerWidth)o.push(['页面横向溢出']);return o})()`);
      if (r.length) seen[t] = r;
    }
    check(!Object.keys(seen).length, '所有按钮够大、文字够大、没有挤出去的字 ' + (Object.keys(seen).length ? JSON.stringify(seen) : ''));
  }
};

(async () => {
  fs.mkdirSync(out, {recursive: true});
  const srv = spawn(process.execPath, [path.join(__dirname, 'preview_server.js'), HTTP], {stdio: 'ignore'});
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-chrome-'));
  const cr = spawn(chrome, ['--headless', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=' + CDP, '--user-data-dir=' + prof, '--window-size=' + W + ',' + HH, 'about:blank'], {stdio: 'ignore'});
  const errors = [];
  try {
    let page;
    for (let i = 0; i < 80 && !page; i++) {
      await sleep(150);
      try { page = (await (await fetch('http://127.0.0.1:' + CDP + '/json')).json()).find(x => x.type === 'page'); } catch (e) { }
    }
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(r => { ws.onopen = r; });
    ws.onmessage = m => {
      const d = JSON.parse(m.data);
      if (d.id) { const [ok, no] = wait[d.id]; delete wait[d.id]; d.error ? no(new Error(JSON.stringify(d.error))) : ok(d.result); }
      else if (d.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(d.params.exceptionDetails).slice(0, 500));
      else if (d.method === 'Runtime.consoleAPICalled') errors.push(d.params.args.map(a => a.value).join(' ').slice(0, 500));
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', {width: W, height: HH, deviceScaleFactor: 1, mobile: false});
    await send('Emulation.setTouchEmulationEnabled', {enabled: true});
    await send('Page.navigate', {url: 'http://127.0.0.1:' + HTTP + '/' + (process.env.Q || '')});
    await sleep(1500);
    await js('document.fonts.ready.then(function(){return 1})');
    for (const k of only ? only.split(',') : Object.keys(STEPS)) {
      console.log('== ' + k);
      try { await STEPS[k](); } catch (e) { check(false, e.message); }
    }
    check(!errors.length, '页面没有报错 ' + errors.slice(0, 3).join('\n'));
  } finally {
    cr.kill();
    srv.kill();
    try { fs.rmSync(prof, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); } catch (e) { }
  }
  console.log(fails ? fails + ' 项失败' : '全部通过');
  process.exit(fails ? 1 : 0);
})();
