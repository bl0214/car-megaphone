/*
 * 用车机同版本的 Chromium 66 打开界面，像手指一样去点，并截图。
 * 用法: node --experimental-websocket test/browser.js <chrome.exe> <输出目录> [只跑某几步,逗号分隔]
 * SLOW=6 把浏览器调慢六倍再跑，看看有没有按毫秒猜的检查：GitHub 上的机器慢，那种在那边才会不过
 */
const {spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [chrome, out, only] = process.argv.slice(2);
/** 从 from 起找一个空着的端口：固定的号可能正被别的程序占着，那样页面怎么也打不开 */
const free = from => new Promise(r => { const s = require('net').createServer(); s.once('error', () => r(free(from + 7))); s.listen(from, '127.0.0.1', () => s.close(() => r(from))); });
let HTTP, CDP;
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
/** 打开一个网址，等到页面真的装好、sel 出来了再往下走。电脑忙的时候，固定等一两秒不一定够 */
async function go(url, sel) {
  for (let i = 0; i < 150; i++) {
    if (i % 50 === 0) { await js('window.__old=1').catch(() => 0); await send('Page.navigate', {url}); }
    await sleep(100);
    if (await js(`!window.__old&&document.readyState==='complete'&&!!document.querySelector(${JSON.stringify(sel)})`).catch(() => false)) return;
  }
  throw new Error('页面打不开 ' + url);
}
/** 截图时浏览器会把画面临时放大一倍，截完再改回来。没改回来就去按，会按到别处：截过图的，按之前等它重新画过两遍 */
let shaken = false;
const drawn = () => js('new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(function(){setTimeout(r,50)})})})');
const still = async () => { if (shaken) { shaken = false; await drawn(); } };
const touch = async (type, x, y) => { const up = type === 'touchEnd' || type === 'touchCancel'; if (!up) await still(); return send('Input.dispatchTouchEvent', {type, touchPoints: up ? [] : [{x, y}]}); };
/** 要按的东西在哪。还没出来就等它出来，还在动（弹层正往上滑）就等它停稳再按，最多等 8 秒：机器一慢，过了几百毫秒也不一定好了 */
async function at(sel, n) {
  const p = await js(`new Promise(function(ok){var t=Date.now(),was=[0,0],same=0;(function look(){
    var e=document.querySelectorAll(${JSON.stringify(sel)})[${n || 0}],late=Date.now()-t>8000,r,p;
    if(!e)return late?ok(null):setTimeout(look,50);
    e.scrollIntoView({block:'nearest'});r=e.getBoundingClientRect();p=[r.left+r.width/2,r.top+r.height/2];
    same=Math.abs(p[0]-was[0])<3&&Math.abs(p[1]-was[1])<3?same+1:0;was=p;
    if(late||same>1)return ok(p);                       // 刚要动的头一两帧看着也是不动的，连着三帧没动才算
    requestAnimationFrame(look)})()})`);
  if (!p) throw new Error('页面上没有 ' + sel);
  return p;
}
/** 等 code 成立，最多等 8 秒。跟着状态走，不按固定时间等，电脑忙的时候也不会误报 */
async function till(code) { for (const t = Date.now(); Date.now() - t < 8000; await sleep(50)) if (await js(code)) return true; return false; }
async function tap(sel, n) { const [x, y] = await at(sel, n); await touch('touchStart', x, y); await sleep(40); await touch('touchEnd'); await sleep(160); }
async function shot(name) {
  const r = await send('Page.captureScreenshot', {format: 'png'});
  fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.data, 'base64'));
  shaken = true;
}
function check(ok, what) { console.log((ok ? '  通过  ' : '  失败  ') + what); if (!ok) fails++; }
const doing = d => `[data-do="${d}"]`, text = sel => js(`(document.querySelector(${JSON.stringify(sel)})||{textContent:''}).textContent`);

/** 排首页卡片用的几样，home 和 lay 两组都用 */
function homeKit() {
  const card = id => `.card[data-card=${id}]`, on = () => js(`document.body.dataset.jigging||''`), at0 = '__mock.d.home', all = ['stage', 'quick', 'mode', 'ph', 'vol', 'last', 'fx'];
  /** 每张卡在卡片区里的位置，单位是设计稿的 100 像素 */
  const where = id => js(`(function(){var u=unit(),b=document.querySelector('.board').getBoundingClientRect(),r=document.querySelector('${card(id)}').getBoundingClientRect();return {x:(r.left-b.left)/u,y:(r.top-b.top)/u,w:r.width/u,h:r.height/u}})()`);
  /** 铺满了没有：卡片、句子两两不重叠，加上缝正好是整块。返回说得出的毛病 */
  const full = () => js(`(function(){var u=unit(),bad=[];function look(box,els,pad){var b=box.getBoundingClientRect(),W=b.width/u-2*pad+GAP,H=b.height/u-2*pad+GAP,sum=0,rs=els.map(function(e){var r=e.getBoundingClientRect();return [(r.left-b.left)/u-pad,(r.top-b.top)/u-pad,r.width/u,r.height/u]});
    rs.forEach(function(r,i){sum+=(r[2]+GAP)*(r[3]+GAP);if(r[0]<-0.02||r[1]<-0.02||r[0]+r[2]>W-GAP+0.02||r[1]+r[3]>H-GAP+0.02)bad.push('出界 '+(els[i].dataset.card||els[i].dataset.ref));rs.forEach(function(o,j){if(j>i&&r[0]<o[0]+o[2]-0.02&&o[0]<r[0]+r[2]-0.02&&r[1]<o[1]+o[3]-0.02&&o[1]<r[1]+r[3]-0.02)bad.push('重叠')})});
    if(Math.abs(sum/W/H-1)>0.004)bad.push('没铺满 '+(sum/W/H).toFixed(3))}
    look(document.querySelector('.board'),[].slice.call(document.querySelectorAll('.card')),PAD);look(document.querySelector('.quick'),[].slice.call(document.querySelectorAll('.quick>*')),0);
    [].forEach.call(document.querySelectorAll('.quick .say'),function(e){[].forEach.call(e.querySelectorAll('.b,.d'),function(x){var h=x.offsetHeight/parseFloat(getComputedStyle(x).lineHeight),t=x.textContent;
      if(h&&(x.offsetTop+x.offsetHeight>e.clientHeight+1||x.offsetLeft+x.offsetWidth>e.clientWidth-0.12*u||Math.abs(h-Math.round(h))>0.16||x.className==='b'&&t.length<5&&h>1.5))bad.push('字切了或者折了 '+t+' '+[h.toFixed(2),(e.clientWidth/u).toFixed(2),(e.clientHeight/u).toFixed(2)])})});
    return bad.join('，')})()`);
  const settle = async () => { await sleep(260); await drawn(); };
  /** 按住 sel，拖到卡片区里的 x、y（占宽高的几成），停一下再松手。hold = 停住时先看一眼 */
  const haul = async (sel, x, y, hold) => {
    const [a, b] = await at(sel), [l, t, w, h] = await js(`(function(){var r=document.querySelector('.board').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()`), X = l + w * x, Y = t + h * y;
    await touch('touchStart', a, b);
    await sleep(30);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', a + (X - a) * i / 8, b + (Y - b) * i / 8); await sleep(25); }
    await sleep(200);
    if (hold) { await settle(); await hold(); }
    await touch('touchEnd');
    await settle();
  };
  const pull = async (key, dx, dy) => { const [x, y] = await at(`.knob[data-knob="${key}"]`); await touch('touchStart', x, y); await sleep(30); for (let i = 1; i <= 6; i++) { await touch('touchMove', x + dx * i / 6, y + (dy || 0) * i / 6); await sleep(20); } await touch('touchEnd'); await settle(); };
  const cols = () => js(`HM.L.cols.map(function(c){return c.rows.map(function(r){return r.cards.map(function(k){return k.id}).join('+')}).join('/')}).join(' | ')`), back = async () => { await js('Do.homeBack()'); await settle(); };
  return {card, on, at0, all, where, full, settle, haul, pull, cols, back};
}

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
    check((await js(`document.querySelector('#stage h1').textContent`)).includes('取消'), '滑出去会提示松手就取消');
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
    await js(`__mock.say('车外已连续响 10 秒。播放太久可能损伤喇叭，建议停一会儿', true);refresh()`);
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
    check((await js(`document.querySelector('#sheet').textContent`)).includes('没有存储权限'), '没有存储权限时说清楚，不说成“没找到文件”');
    await shot('sheet-files-perm');
    await tap(doing('perm'));
    await js('refresh()');
    await sleep(400);
    check(await js(`!!document.querySelector('#sheet [data-do^=import]')`), '允许以后文件自己列出来');
    await js('goBack()');
    await tap(doing('phone:in'));
    await sleep(300);
    check(await js(`document.querySelector('#sheet h2').textContent`) === '手机传入' && /网页/.test(await text('#sheet .qr')) && !await js(`!!document.querySelector('.qrs')`), '往车机传声音：一个码，打开网页');
    await shot('sheet-phone-in');
    await tap('#sheet .x');
    await sleep(200);
    check(!await js('__mock.d.up.on'), '关掉弹层就关掉传输服务');
    await tap('[data-tab=talk]');
    await tap('.ph [data-do=phone]');
    await sleep(300);
    check(/安装手机端 1\.8\.0/.test(await text('#sheet .body')) && await js(`document.querySelectorAll('.qrs .qr').length`) === 2 && /192\.168\.43\.1/.test(await text('.qrs')) && /GitHub/.test(await text('.qrs')), '手机当话筒：写明是哪一版，连着热点的、没连热点的各扫一个码');
    await shot('sheet-phone');
    await tap(doing('phoneNext'));
    await sleep(300);
    check(/172\.16\.11\.99/.test(await text('.qrs')), '扫了打不开，能换一个地址');
    await tap('#sheet .x');
    await sleep(200);
    check(!await js('__mock.d.up.on'), '关掉弹层，网页也关掉');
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
    check(b.map(x => x[0]).join() === '取消,我知道风险，打开' && b[0][1] < b[1][1] && !await js('S.music'), '打开前先说清楚会伤喇叭，再点一次才算');
    await tap(doing('close'));
    check(!await js('__mock.d.set.music_on') && !/唱歌/.test(await tabs()), '不打开就还是关着');
    check(/需要确认/.test(await js(`__mock.api.settings({music_on:true}).error`)), '没确认过，原生也不让开');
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
    await sleep(1300);
    check(/第 [12] 步：(系上安全带|解开)/.test(await text('#sheet')) && !/完成|做完了/.test(await text('#sheet .foot')), '识别：跟着提示做，不用按「完成」');
    await sleep(2900);
    check(await js('__mock.scene.learned.belt') && !await js('__mock.scene.learned.lock') && /识别成功，已启用/.test(await text('#sheet')), '识别安全带信号：两遍对得上就自己用上');
    await tap('#sheet .foot .hi');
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
    await js('__mock.d.nolearn=true');
    await tap(doing('learnOp:start'));
    await sleep(1200);
    await shot('sheet-learn-run');
    await sleep(3000);
    await shot('sheet-learn-maybe');
    check(!await js('__mock.scene.learned.lock') && /比较接近，选一个/.test(await text('#sheet')), '对不上的不自己用，列出来让人选');
    await tap(doing('learnUse:0'));
    await sleep(100);
    check(await js('__mock.scene.learned.lock') && !await js(`document.querySelector('#mask').className`), '选一个用上');
    /* 倒车：认不出挡位的车型上 */
    await js(`__mock.d.nolearn=2;__mock.scene.list.forEach(function(x){if(x.key==='reverse'){x.sig='learn';x.sig_text='无法判断倒挡，需要识别信号'}});api('scene').then(gotScene)`);
    await tap(doing('scene:reverse'));
    check(await text('.detail .top .hi') === '识别倒挡信号' && /无法判断倒挡/.test(await text('.detail .top')), '倒车也有识别按钮，说清楚还没认出倒挡');
    await tap(doing('learn:reverse'));
    check(/踩住刹车，车后不要站人/.test(await text('#sheet')), '识别倒挡：先提醒踩住刹车');
    await shot('sheet-learn-reverse');
    await tap(doing('learnOp:start'));
    await sleep(4100);
    check(/没有识别到/.test(await text('#sheet')) && await js(`!!document.querySelector('[data-do="learnOp:again"]')`), '没认出来，可以再来一次');
    await js('__mock.d.nolearn=0');
    await tap(doing('learnOp:again'));
    await sleep(4100);
    await shot('sheet-learn-done');
    await js('goBack()');
    await sleep(100);
    check(await js('__mock.scene.learned.reverse') && /重新识别倒挡信号/.test(await text('.detail .top')), '识别倒挡信号');
    /* 车辆信号、试车 */
    await tap(doing('scene:'));
    await shot('scene-car');
    check(await text('.detail h1') === '车辆信号' && await js(`document.querySelectorAll('.now>div').length`) === 7 && await js(`document.querySelectorAll('.did').length`) === 4 && await js(`[].every.call(document.querySelectorAll('.did .n'),function(x){return /^(\\d+ 月 \\d+ 日 )?\\d{1,2}:\\d\\d:\\d\\d$/.test(x.textContent)})`), '车辆信号：现在读到什么，最近几点几分认出了什么');
    await tap(doing('trial:1'));
    await sleep(200);
    await shot('scene-trial');
    check(await js('__mock.scene.trial.on') && /试车中，还有 1[45]:/.test(await text('.list .item')) && /结束试车/.test(await text('.detail .top')), '开始试车，看得到还剩多久');
    await tap(doing('mark:刚锁了车'));
    check(await js('__mock.d.marks.join()') === '刚锁了车', '没念出来的，点一下记进日志');
    await tap(doing('trial:0'));
    await tap(doing('pastClear'));
    await sleep(100);
    check(!await js('__mock.scene.trial.on') && !await js(`document.querySelectorAll('.did').length`) && /还没有记录/.test(await text('.detail .scroll')), '结束试车，清掉记录');
  },
  /* 最近说过的 10 句 */
  /* 每个场景都能识别；电量照着数去找；认准的进记忆库 */
  /* 长按排一排：首页的常用句、场景能挑的声音 */
  async jig() {
    const on = () => js(`document.body.dataset.jigging||''`), cell = ref => `.cell[data-ref="${ref}"]`, order = box => js(`jigRefs(document.querySelector('${box}'))`), seen = sel => js(`(function(){var e=document.querySelector(${JSON.stringify(sel)});return !!e&&e.offsetWidth>0})()`);
    /** 按住一块不放，到它真的晃起来为止（已经在排了，就是等它能拖）。数着毫秒松手的话，机器一慢就松早了 */
    const hold = async sel => { const p = await at(sel); await touch('touchStart', p[0], p[1]); await till('!!JIG.drag'); await sleep(60); return p; };
    const slide = async (a, b) => { for (let i = 1; i <= 10; i++) { await touch('touchMove', a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10); await sleep(25); } await sleep(120); await drawn(); };
    const drop = async () => { await touch('touchEnd'); await till('!JIG.drag'); await sleep(200); };
    const all = 'say:thanks,say:sorry,say:after_you,say:excuse,say:beam,say:light,say:move,say:reverse';

    await hold(cell('say:sorry'));
    check(await on() === 'home' && await seen('.ex.del') && await seen('.ex.swp') && await js('getComputedStyle(document.querySelector(".cell:not(.up) .in")).animationName') !== 'none', '首页的常用句长按：都晃起来，角上露出换、拿掉');
    await shot('jig-home');
    await js(`document.querySelectorAll('.quick .swp')[5].click();document.querySelectorAll('.quick .del')[3].click()`);
    await drop();
    check(!await js('__mock.d.now') && !await js('sheetPaint') && await on() === 'home' && await js('__mock.d.quick') === all, '松手还在排，不会顺带播出去、点到别的按钮，顺序也没动');
    await tap(cell('say:excuse') + ' .say');
    check(!await js('__mock.d.now') && await on() === 'home', '排的时候点方块，不播');
    let a = await hold(cell('say:thanks')), b = await at(cell('say:light'));
    await slide(a, b);
    check(await js(`document.querySelector('.cell.up').dataset.ref`) === 'say:thanks' && (await order('.quick')).join() === 'say:sorry,say:after_you,say:excuse,say:beam,say:light,say:thanks,say:move,say:reverse', '按住拖到第六个，后面的往前补');
    const [tx, ty] = await js(`(function(){var r=document.querySelector('.cell.up').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
    check(Math.abs(tx - b[0]) < 6 && Math.abs(ty - b[1]) < 6, '拖着的那块跟着手指');
    await shot('jig-drag');
    await drop();
    check(await js('__mock.d.quick') === 'say:sorry,say:after_you,say:excuse,say:beam,say:light,say:thanks,say:move,say:reverse' && !await js(`document.querySelector('.cell.up')`), '松手就记下新的顺序');
    a = await hold(cell('say:thanks'));
    await slide(a, [a[0] - W * 0.6, a[1] - HH * 0.9]);
    await drop();
    check(await js('__mock.d.quick') === all, '拖到最前面外头去，就排第一个');
    await tap(cell('say:beam') + ' .del');
    check(await js('__mock.d.quick') === all.replace('say:beam,', '') && await js(`document.querySelectorAll('.quick .cell').length`) === 7 && await seen('.quick .add'), '右上角拿掉一个，空出来的地方能再加');
    await tap(cell('say:sorry') + ' .swp');
    check(await js('!!sheetPaint') && !await js(`!!document.querySelector('[data-do="jigTake:say:thanks"]')`) && await js(`!!document.querySelector('[data-do="jigTake:say:beam"]')`), '左上角换一个：列出能挑的，已经摆着的不再列');
    await till(`document.querySelectorAll('[data-do^="jigTake:chime:"]').length>20`);
    await shot('jig-pick');
    const chime = await js(`document.querySelector('[data-do^="jigTake:chime:"]').dataset.do.slice(8)`);
    await tap(doing('jigTake:' + chime));
    check((await js('__mock.d.quick')).split(',')[1] === chime && await on() === 'home' && (await text(cell(chime))).length > 1, '换成一个提示音，还在原来的位置');
    await tap('.quick .add');
    await tap(doing('jigTake:say:beam'));
    check((await js('__mock.d.quick')).split(',')[7] === 'say:beam' && !await js(`document.querySelector('.quick .add')`), '再加一个，满八个就不能加了');
    await tap('.home .tip');
    check(await on() === '' && !await seen('.ex.del') && await seen('.home .mode .seg'), '点空白处就排完了');
    await tap('.quick .say', 1);
    await sleep(300);
    check(await js('__mock.d.now.id') === chime, '换上的提示音点一下就播');
    /* 声音放完，界面要重画。正赶上手指按着的那半秒，不能把手指底下那块换掉 */
    const ring = `!!document.querySelector('.quick .play')`;
    await till(ring);
    a = await at(cell('say:move'));
    await touch('touchStart', a[0], a[1]); await sleep(150); await js('__mock.d.now=null;refresh()');
    check(await till('!!JIG.drag'), '按着的时候声音正好放完，长按照样认');
    await drop();
    check(!await js(ring) && await on() === 'home', '放下手，放完的样子也补上了');
    await tap(doing('jigEnd'));
    await hold(cell('say:move'));
    await drop();
    check(await js('goBack()') === true && await on() === '', '按返回也是排完了');
    await hold(cell('say:move'));
    await drop();
    await tap(doing('jigEnd'));
    check(await on() === '', '点「完成」');
    let p = await at('.quick .say', 3);
    await touch('touchStart', p[0], p[1]); await sleep(100); await touch('touchMove', p[0] + 160, p[1]); await sleep(600); await touch('touchEnd'); await sleep(200);
    check(await on() === '', '手指滑开了就不算长按');

    /* 场景 */
    await tap('[data-tab=scene]');
    await sleep(500);
    await tap(doing('scene:unlock'));
    const CH = '.pick[data-set=chime]', SAY = '.pick[data-set=say]', deck = () => js('__mock.scene.deck'), was = await order(CH), sound = k => js(`__mock.scene.list.filter(function(x){return x.key==='${k}'})[0].sound`);
    check(await js(`document.querySelector('${CH}>button').dataset.do`) === 'sceneSound:default', '默认提示音排最前，不能拿掉');
    await hold(cell(was[1]));
    check(await on() === 'scene' && await seen('.detail > .foot .tip'), '场景里的声音长按也晃起来');
    await shot('jig-scene');
    await drop();
    check(await sound('unlock') === 'default' && !await js('__mock.d.now'), '长按不会顺带选上、也不响');
    a = await hold(cell(was[0])); b = await at(cell(was[2]));
    await slide(a, b);
    await drop();
    check((await deck()).chime.slice(0, 3).join() === [was[1], was[2], was[0]].join(), '拖动换位置，记在车机上');
    await tap(cell(was[1]) + ' .del');
    check((await deck()).gone.join() === was[1] && (await order(CH)).indexOf(was[1]) < 0, '拿掉一个');
    await tap(cell(was[2]) + ' .swp');
    await tap(doing('jigTake:say:thanks'));
    check((await deck()).chime[0] === 'say:thanks' && !await js(`!!document.querySelector('${SAY} ${cell('say:thanks')}')`), '提示音换成一句行车语：摆到这一格，原来那组里就不再有');
    p = await at(cell(was[4]));
    await touch('touchStart', p[0], p[1]); await sleep(30); await touch('touchMove', p[0], p[1] - 90); await sleep(300);
    check(!await js('JIG.drag') && !await js('JIG.wait'), '排的时候一滑就走，是滚动，不是拖');
    await touch('touchEnd');
    await sleep(200);
    await js(`document.querySelector('.detail .scroll').scrollTop=0`);
    a = await hold(cell(was[4]));
    await slide(a, [a[0], HH - 190]);
    check(await till(`document.querySelector('.detail .scroll').scrollTop>100`), '拖到最下边，列表自己往下滚');
    await drop();
    await tap(doing('jigEnd'));
    await tap(doing('scene:door'));
    check((await order(CH))[0] === 'say:thanks' && (await order(CH)).indexOf(was[1]) < 0, '别的场景看到的也是这样排');
    await tap(cell('say:thanks') + ' button');
    await sleep(300);
    check(await sound('door') === 'say:thanks', '平时点一下还是选上');
    await js('__mock.d.now=null;refresh()');
    await hold(cell('say:thanks'));
    await drop();
    await tap(cell('say:thanks') + ' .del');
    await sleep(300);
    check(await sound('door') === 'default' && /已换回默认提示音/.test(await text('#toast')), '拿掉的正用着：换回默认提示音，说一声');
    await tap(doing('jigBack'));
    check(Object.keys(await deck()).length === 0 && (await order(CH)).join() === was.join(), '全部还原');
    await js(`Do.sceneSound('${was[3]}')`);
    await sleep(300);
    await tap(cell(was[3]) + ' .swp');
    await tap(doing('jigTake:say:bye'));
    await sleep(300);
    check(await sound('door') === 'say:bye' && (await order(CH))[3] === 'say:bye', '换掉的正用着：跟着换成新的');
    await tap(doing('jigBack'));
    await tap('[data-tab=talk]');
    check(await on() === '', '换到别的页，就算排完了');
    await js(`__mock.d.now=null;__mock.d.quick='${all}';Do.sceneSound&&refresh()`);
  },
  /* 首页的卡片：换位置、改宽窄、铺满、记得住 */
  async home() {
    const {card, on, at0, where, full, settle, haul, pull, cols, back} = homeKit();
    check(await cols() === 'stage | mode+ph/quick/vol+last+fx' && !await full(), '刚装好：喊话键在左，其余在右，铺满 ' + await full());
    check(await js(at0) === '', '没动过就不存');
    /* 怎么进去 */
    let [x, y] = await at(card('last'));
    await touch('touchStart', x, y);
    check(await till(`document.body.dataset.jigging==='home'`), '长按小卡片，也开始排');
    await touch('touchEnd');
    await settle();
    check(!await js('sheetPaint') && await on() === 'home' && await js(at0) === '', '松手不会顺带点开它，也没挪动');
    check(!await full(), '上面多一条说明，下面照样铺满 ' + await full());
    await shot('home-edit');
    await tap(card('stage'));
    check(!await js('__mock.d.talk.on') && await on() === 'home', '排的时候按喊话键不会喊出去');
    [x, y] = await at(card('stage'));
    await touch('touchStart', x, y); await sleep(500);
    check(!await js('__mock.d.talk.on') && await js('!!HM.drag'), '按住就是拎起来');
    await touch('touchEnd');
    await settle();
    check(await cols() === 'stage | mode+ph/quick/vol+last+fx' && await js(at0) === '', '没拖走就放回原处');

    /* 喊话键搬到最右边 */
    const was = await where('stage');
    await haul(card('stage') + ' .grab', 0.985, 0.5, async () => { check(await js(`!document.querySelector('.spot').hidden`), '拖着的时候看得到会放到哪'); await shot('home-drag'); });
    check(await cols() === 'mode+ph/quick/vol+last+fx | stage' && !await full(), '喊话键拖到最右边，单独一列 ' + await full());
    const now = await where('stage');
    check(Math.abs(now.w - was.w) < 0.05 && now.x > 12, '宽窄还是原来的');
    check(/"stage"/.test(await js(at0)) && JSON.parse(await js(at0)).cols.length === 2, '记在车机上');
    await tap(doing('jigEnd'));
    await settle();
    check(await on() === '' && !await full() && !await js(`document.querySelectorAll('.knob').length`), '点「完成」，还是铺满的 ' + await full());
    await shot('home-right');
    const saved = await js(at0), base = 'http://127.0.0.1:' + HTTP + '/?bg=0';
    await go(base + '&home=' + encodeURIComponent(saved), '#stage');
    await sleep(700);
    check(await cols() === 'mode+ph/quick/vol+last+fx | stage' && !await full(), '重新打开还是这样');
    /* 搬到右边以后，喊话照旧 */
    [x, y] = await at('#stage');
    await touch('touchStart', x, y); await sleep(500);
    check(await js('__mock.d.talk.on') && x > W * 0.6, '右边的喊话键照样能按');
    for (let i = 1; i <= 8; i++) await touch('touchMove', x - i * 110, y);
    await sleep(100);
    check(/取消/.test(await text('#stage h1')), '往左滑开也是不播');
    await touch('touchEnd');
    await sleep(300);
    check(!await js('__mock.d.now'), '滑开松手，没有播');
    await js(`__mock.say('车外已连续响 10 秒。播放太久可能损伤喇叭，建议停一会儿', true);refresh()`);
    await sleep(300);
    check(await js(`document.querySelector('#toast').getBoundingClientRect().right<=document.querySelector('#stage').getBoundingClientRect().left&&document.querySelector('#toast').getBoundingClientRect().left>=document.querySelector('#rail').getBoundingClientRect().right`), '黄色气泡换到左边，不挡喊话键');
    await shot('home-right-toast');
    await go(base + '&new=1&home=' + encodeURIComponent(saved), '#stage');
    await till('!!sheetPaint');
    await sleep(700);
    check(await js(`document.querySelector('#mask').className==='show half'&&document.querySelector('#mask').getBoundingClientRect().right<=document.querySelector('#stage').getBoundingClientRect().left+1`), '「有新版」也弹在左边，喊话键能按');
    await shot('home-right-update');

    /* 改宽窄 */
    await go(base, '#stage');
    await sleep(500);
    await js('Do.homeEdit()');
    await settle();
    check(await on() === 'home', '设置里点「调整」也能进来');
    const px = await js('unit()'), s0 = await where('stage'), q0 = await where('quick');
    await pull('c:1', 3 * px);
    const s1 = await where('stage'), q1 = await where('quick');
    check(Math.abs(s1.w - s0.w - 3) < 0.06 && Math.abs(q0.w - q1.w - 3) < 0.06 && !await full(), '拖列中间的竖条：一边宽多少，另一边窄多少 ' + await full());
    await pull('c:1', -20 * px);
    check(Math.abs((await where('stage')).w - 5.4) < 0.05 && !await full(), '最窄到还能按为止 ' + await full());
    await shot('home-narrow');
    await pull('c:1', 20 * px);
    check((await where('quick')).w > 3.9 && !await full(), '另一边也一样 ' + await full());
    await back();
    check(await js(at0) === '' && await cols() === 'stage | mode+ph/quick/vol+last+fx', '恢复默认布局');
    const v0 = await where('vol');
    await pull('r:1:2:1', -1.5 * px);
    check(Math.abs(v0.w - (await where('vol')).w - 1.5) < 0.06 && !await full(), '一行里的卡片也能改宽窄 ' + await full());
    const wide = ref => js(`document.querySelector('.cell[data-ref="${ref}"]').offsetWidth/unit()`), t0 = await wide('say:thanks'), t1 = await wide('say:sorry');
    await pull('t:0:1', 1.2 * px);
    check(Math.abs(await wide('say:thanks') - t0 - 1.2) < 0.06 && Math.abs(t1 - await wide('say:sorry') - 1.2) < 0.06 && !await full(), '常用句也能一块宽一块窄 ' + await full());
    check(JSON.parse(await js(at0)).tiles['say:thanks'] > 1.2, '句子的宽窄也记下了');
    await shot('home-tiles');
    /* 宽窄不一样的句子换位置，不会来回跳 */
    const order = () => js(`jigRefs(document.querySelector('.quick')).join()`), first = await order();
    [x, y] = await at('.cell[data-ref="say:sorry"]');
    await touch('touchStart', x, y); await till('!!JIG.drag');
    const [ex, ey] = await js(`(function(){var r=document.querySelector('.cell[data-ref="say:thanks"]').getBoundingClientRect();return [r.left+r.width*0.3,r.top+r.height/2]})()`), seen = [];
    for (let i = 1; i <= 10; i++) { await touch('touchMove', x + (ex - x) * i / 10, y + (ey - y) * i / 10); await sleep(30); }
    for (let i = 0; i < 8; i++) { seen.push(await order()); await sleep(40); }
    check(new Set(seen).size === 1 && seen[0] !== first && seen[0].startsWith('say:sorry,say:thanks'), '窄的盖到宽的上面，换一次就停住');
    await touch('touchEnd');
    await till('!JIG.drag');
    await settle();
    check((await js('__mock.d.quick')).startsWith('say:sorry,say:thanks') && await wide('say:thanks') > await wide('say:sorry') + 1 && !await full(), '换了位置，各自还是原来的宽窄 ' + await full());
    await back();
    await js(`__mock.d.quick='say:thanks,say:sorry,say:after_you,say:excuse,say:beam';refresh()`);
    await settle();
    check(!await full() && await js(`document.querySelectorAll('.quick>*').length`) === 6, '只放五句：连着「再挑几句」一起铺满 ' + await full());
    await shot('home-five');
    await js(`__mock.d.quick='';refresh()`);
    await settle();
    check(!await full(), '一句都不放，也铺满 ' + await full());
    await js(`__mock.d.quick='say:thanks,say:sorry,say:after_you,say:excuse,say:beam,say:light,say:move,say:reverse';refresh()`);
    await settle();
  },
  /* 首页的卡片换各种摆法，每一种都要铺满 */
  async lay() {
    const {card, on, at0, all, full, settle, haul, cols, back} = homeKit();
    const base = 'http://127.0.0.1:' + HTTP + '/?bg=0';
    let x, y;
    await js('Do.homeEdit()');
    await settle();
    /* 别的摆法，各看一眼 */
    await haul(card('stage') + ' .grab', 0.3, 0.5);
    check(await cols() === 'mode+ph/stage+quick/vol+last+fx' && !await full(), '和常用句并排，上下各一条 ' + await full());
    await shot('home-row');
    await haul(card('stage') + ' .grab', 0.5, 0.2);
    check(await cols() === 'mode+ph/stage+quick/vol+last+fx' && !await full(), '上下叠着太矮，放不下，就还是并排 ' + await cols());
    await back();
    await haul(card('vol') + ' .grab', 0.2, 0.97);
    check(await cols() === 'stage/vol | mode+ph/quick/last+fx' && !await full(), '音量放到喊话键下面 ' + await cols() + await full());
    await shot('home-under');
    await haul(card('fx') + ' .grab', 0.99, 0.5);
    check(await cols() === 'stage/vol | mode+ph/quick/last | fx' && !await full(), '单独一列的小卡片，从上到下占满 ' + await cols() + await full());
    await haul(card('last') + ' .grab', 0.95, 0.9);
    check(!await full(), '一列里全是小卡片，平分 ' + await cols() + await full());
    await shot('home-three');
    await tap(doing('jigEnd'));
    await settle();
    await shot('home-three-done');
    /* 乱拖一通：每次都得铺满，卡片一张不少 */
    await js('Do.homeEdit()');
    await settle();
    let bad = '', n = 7;
    const rnd = k => { n = n * 1103515245 + 12345 & 0x7fffffff; return n / 0x7fffffff * k; };
    for (let i = 0; i < 22 && !bad; i++) {
      const id = all[Math.floor(rnd(7))], X = rnd(1), Y = rnd(1);
      await haul(card(id) + ' .grab', X, Y);
      bad = await full();
      if ((await js(`Object.keys(HM.R.card).sort().join()`)) !== all.slice().sort().join() || !await js('homeFits(HM.L)')) bad += '少了卡片或者太小';
      if (bad) bad = [id, X.toFixed(2), Y.toFixed(2), await cols(), bad].join(' ');
      if (i % 7 === 6) await shot('home-any-' + i);
    }
    check(!bad, '随便拖 22 次，次次铺满 ' + bad);
    const many = await js(at0);
    await go(base + '&home=' + encodeURIComponent(many), '#stage');
    await sleep(500);
    check(!await full() && await js('HM.text===homeText(HM.L)'), '存下来再读，一样');
    for (const s of ['{', '[]', '{"cols":[]}', '{"cols":[[1,[[1,["stage",1]]]]]}', '{"cols":[[1,[[1,["stage",1],["stage",1],["constructor",3]]]]]}', '{"cols":3,"tiles":null}', JSON.stringify({cols: [[1, all.map(id => [1, [id, 'x']])]], tiles: {'say:thanks': -4}})]) {
      await js(`__mock.d.home=${JSON.stringify(s)};refresh()`);
      await settle();
      const f = await full();
      if (f || await js(`Object.keys(HM.R.card).length`) !== 7) bad += s + f;
    }
    check(!bad, '存坏了就用本来的样子，不会白屏 ' + bad);
    await js(`__mock.d.home='';refresh()`);
    /* 拖到一半被系统收走、来了弹窗，都不乱 */
    await js('Do.homeEdit()');
    await settle();
    [x, y] = await at(card('stage') + ' .grab');
    await touch('touchStart', x, y); await sleep(200); await touch('touchMove', x + 900, y); await sleep(200); await touch('touchCancel'); await settle();
    check(await cols() === 'stage | mode+ph/quick/vol+last+fx' && !await js('HM.drag||HM.at') && await js(at0) === '', '拖到一半被系统打断，当没拖过');
    check(await js('goBack()') === true && await on() === '' && !await full(), '按返回，排完了');
    await js('refresh()');
  },
  /* 第一次打开的引导：每一步都放得下，能进能退，跳过也算看过 */
  async guide() {
    const base = 'http://127.0.0.1:' + HTTP + '/?bg=0', step = () => js('GD.on?GD.at+1:0'), next = doing('guide:1');
    /** 这一步有没有东西出界、压在一起 */
    const fits = () => js(`(function(){var g=document.querySelector('#guide').getBoundingClientRect(),f=document.querySelector('.gf').getBoundingClientRect(),t=document.querySelector('.gt').getBoundingClientRect(),b=document.querySelector('.gb').getBoundingClientRect();
      return t.bottom<=f.top+1&&b.bottom<=f.top+1&&b.top>=g.top&&b.right<=g.right&&t.right<=b.left+1&&!document.querySelector('.cars,.gb .cut')||(document.querySelector('.cars')&&t.bottom<=f.top+1&&b.bottom<=f.top+1)?'':[t.bottom,b.bottom,f.top,b.right,g.right].join(' ')})()`);
    check(await step() === 0, '看过的不再出来');
    await go(base + '&guide=1&new=1', '#guide.show');
    await sleep(900);
    check(await step() === 1 && /car-megaphone-car-.*car-megaphone-phone-/.test(await text('#guide')) && !await js('sheetPaint'), '第一次打开先讲两个 app 各装哪里，「有新版」等看完再问');
    const bad = [];
    for (let i = 1; i <= 6; i++) {
      await sleep(250);
      const f = await fits();
      if (f || await step() !== i) bad.push(i + ' ' + f);
      await shot('guide-' + i);
      if (i === 2) check(/坦克 400 Hi4-T（2024 款）适合这台车/.test(await text('#guide')) && !await js(`!!document.querySelector('[data-do^="guideCar"]')`), '认得出是坦克 400，不让选车型：选错了车外没声音');
      if (i === 4) check(await js('__mock.d.up.on'), '翻到二维码那一页才打开传文件的网页');
      if (i === 5) check(/深度睡眠/.test(await text('#guide')) && /原车没有解锁音效/.test(await text('#guide')), '讲清楚解锁音什么时候不响');
      if (i < 6) await tap(next);
    }
    check(!bad.length, '六步都放得下 ' + bad.join('，'));
    await js('goBack()');
    check(await step() === 5, '返回键退一步');
    await tap(next);
    await tap(doing('guide:end'));
    await sleep(300);
    check(await step() === 0 && await js('__mock.d.guided') && !await js('__mock.d.up.on') && !await js('__mock.d.again'), '看完记下来，网页关掉，没换车型就不重启');
    check(await till(`sheetKind==='update'`), '看完才问要不要更新');
    await go(base + '&guide=1&car=stock', '#guide.show');
    await sleep(400);
    await tap(next);
    check(/坦克 400 Hi4-T（2024 款）适合这台车/.test(await text('.cars button')) && await text('.cars .cur .b') === '其他车型', '正用着「其他车型」的，标出哪份适合这台车');
    await shot('guide-pick');
    await tap(doing('guideCar:tank400-hi4t-2024'));
    await tap(doing('guide:end'));
    await sleep(300);
    check(await js('__mock.api.cars({}).cars.now') === 'tank400-hi4t-2024' && await js('__mock.d.again'), '点一下就能换回来');
    await go(base + '&guide=1&wrong=1&fits=0&theme=light', '#guide.show');
    await sleep(400);
    check(/装错了/.test(await text('#guide h1')), '车机端装到手机上：直接说装错了');
    await shot('guide-wrong');
    await tap(doing('guideGet'));
    check(await js('__mock.d.got'), '点一下去下载手机端');
    await tap(next);
    await sleep(200);
    const both = await text('#guide');
    check(/坦克 400 选第一个/.test(both) && /其他车型/.test(both) && !/适合这台车/.test(both), '认不出是哪款车才让选');
    await tap(doing('guideCar:stock'));
    check(await js('guideCar') === 'stock' && await js('__mock.api.cars({}).cars.now') === 'tank400-hi4t-2024', '挑了车型先记着，看完再换');
    await tap(doing('guide:end'));
    await sleep(300);
    check(await js('__mock.d.guided') && await js('__mock.api.cars({}).cars.now') === 'stock' && await js('__mock.d.again'), '跳过也算看过，挑好的车型照样换上');
    await go(base, '#stage');
    await js(`__mock.d.did=[]`);
    await tap('[data-tab=setup]');
    await tap(doing('page:gen'));
    await tap(doing('guideOpen'));
    check(await step() === 1, '设置里能再看一遍');
    await tap(doing('guide:end'));
    check((await js('__mock.d.did')).join('，') === 'talk tab:setup，setup ball page:gen，setup gen guideOpen，guide1 guide:end', '点过什么都记进操作记录 ' + (await js('__mock.d.did')).join('，'));
  },
  /* 车型配置：看、导入、换、删、导出 */
  async cars() {
    const now = () => js('__mock.api.cars({}).cars.now'), n = () => js('__mock.api.cars({}).cars.list.length'), body = () => text('#sheet .body'), page = () => text('.detail .scroll');
    await tap('[data-tab=setup]');
    await tap(doing('page:cars'));
    await sleep(300);
    check(/坦克 400 Hi4-T（2024 款）正在使用。适合这台车/.test(await page()) && /其他车型没有自带信号/.test(await page()) && !/原厂/.test(await page()), '自带两份，坦克 400 的正用着');
    check(await js(`(function(){var l=document.querySelector('.list');return l.scrollHeight<=l.clientHeight+1&&l.children.length===10})()`), '左边十页一眼看全');
    await shot('cars');
    await tap(doing('carPick'));
    await sleep(500);
    check(/没有存储权限/.test(await body()) || /坦克300\.json/.test(await body()), '列出 U 盘里的配置文件');
    await tap('#sheet .line .btn');
    await sleep(400);
    check(/坦克 300（2023 款）/.test(await body()) && /老<b>张/.test(await body()) && !await js(`document.querySelector('#sheet .body b')`), '导入前先看是什么、谁写的，写了代码也只当字');
    check(/要另外填密码/.test(await body()) && /车门锁、挡位/.test(await body()), '自带哪些信号、要不要密码');
    await shot('cars-look');
    await tap(doing('carAdd'));
    await sleep(300);
    check(await n() === 3 && await now() === 'tank400-hi4t-2024' && !await js('sheetPaint') && /坦克 300/.test(await page()), '只保存，不换');
    await tap(doing('carShop'));
    await sleep(500);
    check(/适合这台车/.test(await body()) && /坦克 300/.test(await body()), '网上的配置，适合这台车的有标记');
    await shot('cars-shop');
    await tap('#sheet .line .btn', 1);
    await sleep(500);
    check(/会覆盖/.test(await body()), '已经有的，说明会覆盖');
    await tap(doing('close'));
    await tap(doing('carSee:stock'));
    check(/没有自带信号/.test(await body()) && /这台车适合用「坦克 400 Hi4-T（2024 款）」。换了以后，锁车、解锁、倒车可能不响/.test(await body()) && /重启/.test(await body()) && await now() === 'tank400-hi4t-2024', '换之前先说清楚');
    await shot('cars-use');
    await tap(doing('carUse:stock'));
    await sleep(300);
    check(await now() === 'stock' && await js('__mock.d.again') && /正在重启/.test(await body()), '点「使用」就换上，软件重启');
    await tap(doing('close'));
    await tap(doing('page:key'));
    await sleep(200);
    check(/没有方向盘按键的配置/.test(await page()), '没配方向盘按键的车，不给开关');
    await tap(doing('page:cars'));
    await sleep(200);
    await tap(doing('carDrop:tank300-2023-ab12'));
    await sleep(300);
    check(await n() === 3 && /确定删除「坦克 300/.test(await body()), '删除前先确认');
    await tap(doing('carDropGo:tank300-2023-ab12'));
    await sleep(300);
    check(await n() === 2 && !await js('sheetPaint'), '导入的能删');
    check(!await js(`document.querySelector('[data-do="carDrop:tank400-hi4t-2024"]')`), '自带的没有删除');
    await tap(doing('carOut'));
    check(await js(`document.querySelector('#carName').value`) === '其他车型', '导出时先写上车型');
    await shot('cars-out');
    await tap(doing('carSave'));
    await sleep(300);
    check(/已存到/.test(await text('#toast')), '存到 Download');
    await js('__mock.d.offline=true');
    await tap(doing('carShop'));
    await sleep(500);
    check(/手机端/.test(await body()), '车机没网，提示可以在手机上弄');
    await tap(doing('close'));
    await js(`__mock.d.offline=false;Do.carUse('tank400-hi4t-2024');closeSheet();page='ball'`);
  },
  async learn() {
    await tap('[data-tab=scene]');
    await sleep(300);
    const names = await js(`C.list.map(function(x){Do.scene(x.key);var b=document.querySelector('.detail .top [data-do^="learn:"]');return x.name+'='+(b?b.textContent:'')})`);
    check(names.length === 15 && names.every(x => /=(重新)?识别\S+信号$/.test(x)), '十五个场景都能识别', names.join(' '));
    await tap(doing('scene:left'));
    await shot('learn-left');
    await tap(doing('learn:left'));
    await tap(doing('learnOp:start'));
    check(await till(`/识别成功，已启用/.test($('#sheet').textContent)`) && await js('__mock.scene.learned.left'), '左转灯也认得出');
    await js('goBack()');
    await tap(doing('scene:low'));
    await tap(doing('learn:low'));
    await sleep(100);
    check(await js(`$('#mask').className`) === 'show type', '要填数的靠上放，不被键盘挡住');
    await tap(doing('learnOp:start'));
    check(/1 到 100/.test(await text('#toast')) && await js('C.learn.topic') !== 'low', '没填数，不开始');
    await js(`$('#lowNow').value='76'`);
    await shot('sheet-learn-low');
    await tap(doing('learnOp:start'));
    check(await till(`/正在查找读数 76/.test($('#sheet').textContent)&&$('#mask').className==='show'`), '照仪表上的数去找');
    check(await till(`/有几个读数都符合/.test($('#sheet').textContent)`) && !await js('__mock.scene.learned.low'), '有几个一样的，不替他选');
    await shot('sheet-learn-low-maybe');
    await tap(doing('learnOp:again'));
    check(await js(`!!$('#lowNow')&&$('#lowNow').value===''`), '再来一次要重新填数');
    await js(`$('#lowNow').value='70'`);
    await tap(doing('learnOp:start'));
    check(await till(`/识别成功，已启用/.test($('#sheet').textContent)`) && await js('__mock.scene.learned.low'), '电量变了再找一次，就分清了');
    await js('goBack()');
    /* 拿不准，让 AI 挑 */
    await js('__mock.d.nolearn=true');
    await tap(doing('scene:charge'));
    await tap(doing('learn:charge'));
    await tap(doing('learnOp:start'));
    check(await till(`/比较接近，选一个/.test($('#sheet').textContent)`) && /填写后，可以让 AI 帮忙选/.test(await text('#sheet')) && !await js(`!!$('[data-do="learnOp:ai"]')`), '没填 AI，只说一声在哪里填');
    await js(`__mock.mind.on();refresh()`);
    check(await till(`!!$('[data-do="learnOp:ai"]')`), '填好了就能让它挑');
    await shot('sheet-learn-ai');
    await tap(doing('learnOp:ai'));
    check(await till(`/AI 正在分析/.test($('#sheet').textContent)`) && await till(`/识别成功，已启用/.test($('#sheet').textContent)`) && /AI：/.test(await text('#sheet')) && await js(`__mock.book.list.some(function(x){return x.topic==='charge'&&x.from==='ai'})`), 'AI 挑了一个，说得出为什么');
    await shot('sheet-learn-ai-done');
    await js('goBack()');
    await js('__mock.d.nolearn=2');
    await tap(doing('scene:door'));
    await tap(doing('learn:door'));
    await tap(doing('learnOp:start'));
    await till(`/没有识别到/.test($('#sheet').textContent)`);
    await tap(doing('learnOp:ai'));
    check(/没有收到信号变化/.test(await text('#toast')), '什么都没看到，不白问');
    await js('goBack();__mock.d.nolearn=0');
    /* 记忆库 */
    await tap(doing('scene:'));
    await sleep(200);
    check(/已保存 \d+ 条信号/.test(await text('.detail .scroll')) && /问 AI/.test(await text('.detail .scroll')), '车辆信号里看得到记忆库');
    await tap(doing('book'));
    await sleep(300);
    await shot('sheet-book');
    const row = n => js(`(function(){var r=[].filter.call(document.querySelectorAll('#sheet .line'),function(e){return e.textContent.indexOf('${n}')>=0})[0];return r?r.textContent:''})()`);
    check(/正在使用，软件自带，坦克 400/.test(await row('BCM_DoorLockSts')) && /已标为不对/.test(await row('LockCar')) && !await row('BCM_HzrdReq'), '记着从哪来、用没用、对不对；删掉的不列');
    const op = async (n, w) => { const v = await js(`[].filter.call(document.querySelectorAll('#sheet .line'),function(e){return e.textContent.indexOf('${n}')>=0})[0].querySelector('[data-do^="bookOp:${w}"]').getAttribute('data-do')`); await tap(doing(v)); await sleep(200); };
    await op('BCM_DoorLockSts', 'bad');
    check(await js(`!__mock.scene.learned.lock&&!__mock.book.use.lock`) && /已标为不对/.test(await row('BCM_DoorLockSts')), '标成不对，马上不用了');
    await op('BCM_DoorLockSts', 'ok');
    check(!/已标为不对/.test(await row('BCM_DoorLockSts')), '标错了能改回来');
    await op('TCM_GearLvrPos', 'use');
    check(/正在使用/.test(await row('TCM_GearLvrPos')) && await js('__mock.scene.learned.reverse'), '以前认准的，点一下就用上');
    await op('LockCar', 'gone');
    check(!await row('LockCar') && await js(`__mock.book.list.some(function(x){return x.label==='LockCar'&&x.state==='gone'})`), '删掉的不再列，留个记号');
    await js('goBack()');
  },
  async mind() {
    const body = () => text('.detail .scroll'), S1 = () => text('#sheet');
    await tap('[data-tab=setup]');
    await tap(doing('page:mind'));
    await sleep(300);
    await shot('mind-empty');
    check(/锁车怎么不响/.test(await body()) && /建议在手机端/.test(await body()) && !await js(`!!$('[data-do=mindType]')`), '没填过：说清楚是干什么的，怎么填省事');
    await tap(doing('mindSet'));
    await sleep(200);
    await shot('mind-set');
    check(/cloud\.siliconflow\.cn/.test(await S1()) && await js(`document.querySelectorAll('.sites button').length`) === 8, '常见的几家点一下就行，写着去哪申请');
    await tap(doing('mindLink'));
    check(/请填写密钥/.test(await text('#toast')), '没填密钥，说一声');
    await tap(doing('mindPick:7'));
    check(await js(`!!$('#m_url')`), '别的服务自己填地址');
    await shot('mind-set-own');
    await tap(doing('mindPick:0'));
    await js(`$('#m_key').value='bad-1'`);
    await tap(doing('mindLink'));
    check(await till(`/正在连接/.test($('#sheet').textContent)`) && await till(`/密钥不对/.test($('#sheet').textContent)`) && await js(`$('#m_key').value`) === 'bad-1' && !await js('MD.on'), '连不上说原因，填过的字还在');
    await shot('mind-set-bad');
    await js(`$('#m_key').value='sk-demo-7Qm2'`);
    await tap(doing('mindLink'));
    check(await till(`/已连接，模型 deepseek-ai/.test($('#sheet').textContent)`) && await js(`$('#m_key').value===''&&/尾号 7Qm2/.test($('#m_key').placeholder)`), '连上了，密钥只留末尾四位');
    await shot('mind-set-ok');
    await js(`$('#m_model').value='qwen';$('#m_model').dispatchEvent(new Event('input',{bubbles:true}))`);
    check(await js(`document.querySelectorAll('.models button').length`) === 2, '模型多的时候，打几个字母就筛出来');
    await tap(doing('mindModel:Qwen/Qwen3-8B'));
    check(await till(`/已连接，模型 Qwen\\/Qwen3-8B/.test($('#sheet').textContent)`), '换一个模型');
    await tap('#sheet .foot .hi');
    check(!await js(`$('#mask').className`) && /硅基流动，Qwen/.test(await text('.detail .top')) && await js(`document.querySelectorAll('.asks button').length`) === 8, '填好了，常见的问题点一下就问');
    await js(`refresh()`);
    await shot('mind-ready');
    await tap(doing('mindQuick:0'));
    check(await till(`/正在思考|正在读取/.test($('.chat').textContent)`), '问出去，看得到它在想');
    await shot('mind-think');
    check(await till(`/可能是信号/.test($('.chat').textContent)&&!$('.chat .ops')`), '一个字一个字往外说，没说完不出按钮');
    check(await till(`!MD.busy`) && await js(`[].map.call(document.querySelectorAll('.chat .ops .btn'),function(b){return b.textContent}).join()`) === '识别锁车信号,开始试车' && !/操作/.test(await text('.chat')), '说完了，能帮着做的变成按钮');
    await shot('mind-talk');
    check(/^page ball（悬浮球）/.test(await js('__mock.d.acts')) && !/issue|^page [^\n]*mind/.test(await js('__mock.d.acts')), '只告诉它这一端真的有的操作');
    await tap(doing('mindDo:learn lock'));
    check(await till(`/识别锁车信号/.test($('#sheet').textContent)`), '点了就打开识别');
    await js('goBack()');
    await tap(doing('mindType'));
    await shot('sheet-mind-type');
    await js(`$('#askText').value='声音不够大'`);
    await send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13});
    check(await till(`MD.turns.length===4&&!MD.busy`) && !await js(`$('#mask').className`), '自己打字问，回车就行');
    check(await js(`document.querySelectorAll('.chat .ai:last-child .ops .btn').length`) === 3 && await js(`(function(e){return e.scrollHeight-e.scrollTop-e.clientHeight<3})($('.detail .scroll'))`), '按钮最多三个，编的不认；页面跟着最新的一句');
    await js('__mock.d.set.loud=1');
    await tap(doing('mindDo:loud 2'));
    await sleep(100);
    check(await js('__mock.d.set.loud') === 2 && /已执行：响度换成「最响」/.test(await text('#toast')), '点了才改，改完说一声');
    await js(`__mock.d.aiBad='余额不够了，去它的网站充值，或者换一个免费的模型'`);
    await js(`Do.mindHelp()`);
    check(await till(`/余额不够了/.test($('.chat').textContent)&&!!$('[data-do=mindAgain]')`), '没答上来说原因，能再问');
    await shot('mind-bad');
    await js(`__mock.d.aiBad='';__mock.d.aiSlow=500`);            // 说慢点，来得及打断
    await tap(doing('mindAgain'));
    check(await till(`MD.busy==='ask'&&MD.now.length>4`), '再问一次');
    await tap(doing('mindStop'));
    check(await till(`!MD.busy&&/……$/.test(MD.turns[MD.turns.length-1].text)`), '不想听了就停');
    await js('__mock.d.aiSlow=0');
    await tap(doing('mindClear'));
    await sleep(100);
    check(await js(`!MD.turns.length&&!!$('.asks')`), '清掉聊天');
    await tap(doing('mindLook'));
    check(await till(`/现在的情况/.test($('#sheet').textContent)`) && /不含录音、位置、文件名/.test(await S1()), '看得到会发出去什么');
    await shot('mind-look');
    await js('goBack()');
    check(!/传到手机/.test(await body()), '没连手机，不提送过去');
    await js(`__mock.d.phone.peer='小米 14';__mock.mind.m.fine=false;__mock.mind.m.say='密钥不对，或者已经作废了';mindPull()`);
    await sleep(200);
    await tap(doing('mindSet'));
    check(/传到手机/.test(await S1()) && !/密钥不对/.test(await S1()), '软件重开过，设置里照样能送过去；以前没连成的不再提');
    await tap(doing('close'));
    await tap(doing('mindGive'));
    await sleep(200);
    check(/已和手机同步/.test(await body()) && /已传到手机/.test(await text('#toast')), '也给手机用，点一下送过去');
    await js(`__mock.d.phone.peer='';refresh()`);
    await tap(doing('mindSet'));
    await tap(doing('mindPick:1'));
    check(!/尾号/.test(await js(`$('#m_key').placeholder`)), '换了一家，要另填密钥');
    await tap(doing('mindPick:0'));
    await tap(doing('mindOff'));
    check(await js('MD.on') && /确定删除/.test(await S1()), '删掉要点两次');
    await tap(doing('mindOff'));
    await sleep(200);
    check(!await js('MD.on') && /填写 AI 服务后/.test(await body()), '删掉设置');
  },
  async takes() {
    const n = () => js(`document.querySelectorAll('.ten button').length`), cur = () => js(`[].indexOf.call(document.querySelectorAll('.ten button'),document.querySelector('.ten .cur'))`);
    await tap('[data-tab=talk]');
    await tap(doing('takes'));
    await sleep(200);
    await shot('takes');
    check(await n() === 6 && await cur() === 0 && /小米 14/.test(await text('.ten')) && /车里/.test(await text('.ten')) && await js(`[].every.call(document.querySelectorAll('.ten .at .n'),function(x){return /^(\\d+ 月 \\d+ 日 )?\\d{1,2}:\\d\\d$/.test(x.textContent)})`), '车里说的、手机说的都在，几点说的写着，先选中最新的一句');
    await tap(doing('take:t2'));
    check(await cur() === 2, '点一句选中');
    await tap(doing('listen:take:t2'));
    check(await js('__mock.d.cabin') === 'take:t2' && !await js('__mock.d.now'), '先在车里听');
    await tap(doing('takeOut'));
    await sleep(300);
    check(await js('__mock.d.now.id') === 'take:t2' && !!await js(`document.querySelector('.takes [data-do=stopSound]')`), '再播给车外，随时能停');
    await tap(doing('stopSound'));
    await js(`__mock.d.quick='say:thanks';refresh()`);
    await tap(doing('takeSave'));
    await sleep(300);
    await shot('takes-saved');
    check(await js('S.sounds.filter(function(x){return x.voice}).length') === 3 && /已存到「声音 → 行车语 → 我的」/.test(await text('.takes')), '一点就存为预设');
    await tap('.takes [data-do^="takeHome:"]');
    await sleep(200);
    check(await js('S.quick.length') === 2, '存好的能直接放到首页');
    await tap(doing('takeDrop'));
    await sleep(200);
    check(await n() === 5, '不想留的删掉');
    await js(`for(var i=0;i<8;i++)__mock.take(i%2?'':'小米 14');pullTakes()`);
    await sleep(300);
    await shot('takes-full');
    check(await n() === 10 && await js(`(function(){var b=document.querySelector('#sheet .body');return b.scrollHeight<=b.clientHeight+1})()`), '最多 10 句，一屏放得下，不用滑');
    await js(`__mock.api['takes/drop']({id:''});pullTakes()`);
    await sleep(200);
    check(/还没有/.test(await text('#sheet')), '一句都没有时，说明白怎么来的');
    await js('goBack()');
  },
  /* 自己的背景 */
  async back() {
    const b = k => js('ED.b.' + k), pic = () => js(`document.body.classList.contains('pic')`), two = async (type, p) => { if (p.length) await still(); return send('Input.dispatchTouchEvent', {type, touchPoints: p.map((q, i) => ({x: q[0], y: q[1], id: i + 1}))}); };
    await go('http://127.0.0.1:' + HTTP + '/', '[data-tab]');
    await sleep(600);
    await tap('[data-tab=setup]');
    await tap(doing('page:look'));
    const still = () => js('__mock.back().still'), ACTS = `[].map.call(document.querySelectorAll('.paper .btn'),function(e){return e.textContent}).join()`;
    check(await pic() && await still() === 'back-dark.webp' && /可以换成自己的/.test(await text('.paper')) && await js(ACTS) === '选图片或视频,不用背景', '装上就有一张自带的');
    await shot('back-own');
    await js(`__mock.d.theme='light';refresh()`);
    check(await till(`/back-light/.test(document.querySelector('.paper .crop').innerHTML)`) && await pic(), '换成浅色，跟着换成白天那张');
    await js(`__mock.d.theme='dark';refresh()`);
    await sleep(300);
    await tap(doing('bgPick'));
    await sleep(500);
    await shot('back-pick');
    check(await js(`document.querySelectorAll('.shots button').length`) === 4, 'U 盘和车机里的图片、视频列出来');
    await tap('.shots button', 1);
    await sleep(600);
    await shot('back-edit');
    check(Math.abs(await js(`(function(){var r=document.querySelector('#sheet .crop').getBoundingClientRect();return r.width/r.height})()`) - 2736 / 1080) < 0.01 && await b('z') === 1 && await js('__mock.back().own'), '取景框和屏幕一个比例，还没点「用这个」就不动现在的背景');
    const [x, y] = await at('#sheet .crop');
    await touch('touchStart', x, y);
    for (let i = 1; i <= 6; i++) await touch('touchMove', x, y - i * 30);
    await touch('touchEnd');
    check(await b('cy') > 0.55 && await b('cx') === 0.5, '拖动换位置');
    await touch('touchStart', x, y);
    for (let i = 1; i <= 8; i++) await touch('touchMove', x, y - i * 300);
    await touch('touchEnd');
    check(await js('backGap(ED.b)') === false && Math.abs(await js('(function(){var p=backPlace(ED.b);return p[1]+p[3]})()') - 1080) < 1, '拖到头就停，不露边');
    await two('touchStart', [[x - 100, y], [x + 100, y]]);
    for (let i = 1; i <= 5; i++) await two('touchMove', [[x - 100 - i * 20, y], [x + 100 + i * 20, y]]);
    await two('touchEnd', []);
    check(Math.abs(await b('z') - 2) < 0.08, '两根手指张开放大');
    await tap(doing('bgFit:0'));
    await sleep(100);
    check(await js('backGap(ED.b)') && await js(`document.querySelectorAll('[data-do^="bgFill:"]').length`) === 3, '完整显示：露出边来，可以选怎么填');
    await tap(doing('bgFill:color'));
    await tap(doing('bgInk:#1E3A5F'));
    await shot('back-color');
    check(await js(`getComputedStyle(document.querySelector('#sheet .crop').children[1]).backgroundColor`) === 'rgb(30, 58, 95)', '纯色填边');
    await tap(doing('bgFill:stretch'));
    check(await js(`document.querySelector('#sheet .crop').children[2].style.width`) === '100%' && await js(`document.querySelector('#sheet .crop').children[2].style.height`) === '100%', '拉伸铺满');
    await tap(doing('bgFill:soft'));
    await shot('back-soft');
    await tap(doing('bgFit:1'));
    await tap('[data-lvl=bg_show]');
    check(await b('show') === 5, '背景亮度');
    await tap(doing('bgUse'));
    await sleep(300);
    check(await pic() && await js('S.bg.on') && await js('__mock.back().show') === 5 && await js('__mock.back().name') === '竖着拍的.jpg', '点「用这个」才换上');
    await shot('back-setup');
    await sleep(2500);
    for (const t of ['talk', 'sound', 'scene']) { await tap(`[data-tab=${t}]`); await sleep(300); await shot('back-' + t); }
    check(await js(`getComputedStyle(document.body).backgroundColor`) === 'rgba(0, 0, 0, 0)' && !/rgba/.test(await js(`getComputedStyle(document.querySelector('#sheet')).backgroundColor`)), '页面是透明的，弹层不透');
    await tap('[data-tab=setup]');
    await tap(doing('bgAgain'));
    await sleep(200);
    await tap('[data-lvl=bg_z]');
    const z = await b('z');
    check(z > 1.05 && /取消/.test(await text('#sheet .foot')), '回来还能调，滑条改大小');
    await tap(doing('bgUse'));
    await sleep(200);
    check(Math.abs(await js('__mock.back().z') - z) < 1e-6, '调完存上');
    await js(`__mock.d.theme='light';refresh()`);
    await sleep(2300);
    await tap('[data-tab=talk]');
    await sleep(200);
    await shot('back-light');
    await js(`__mock.d.theme='dark';refresh()`);
    await tap('[data-tab=setup]');
    await shot('back-mine');
    check(await js(ACTS) === '更换,调整,用自带的,不用背景' && await js(`(function(){var a=document.querySelectorAll('.paper .btn'),z=a[a.length-1].getBoundingClientRect(),p=document.querySelector('.detail').getBoundingClientRect();return [].every.call(a,function(e){return e.scrollWidth<=e.clientWidth})&&z.right<=p.right})()`), '用着自己的：能换、能调、能换回自带的，四个按钮都放得下');
    await tap(doing('bgOff'));
    await sleep(200);
    check(!await pic() && await js(ACTS) === '选图片或视频,用自带的', '不用背景，就是素的');
    await tap(doing('bgOff:own'));
    await sleep(200);
    check(await pic() && await still() === 'back-dark.webp', '还能换回自带的');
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
    for (const p of ['voice', 'phone', 'look', 'gen', 'horn', 'key', 'about']) { await tap(doing('page:' + p)); await sleep(100); await shot('setup-' + p); }
    check(await js(`[].every.call(document.querySelectorAll('.gifts img'),function(i){return i.naturalWidth>200&&i.offsetWidth>300})&&document.querySelectorAll('.gifts img').length`) === 2 && /自愿打赏/.test(await text('.gifts')) && /提意见/.test(await text('.gifts')) && !/不收费|没有打赏|没有捐赠/.test(await text('.detail')), '致谢：自愿的收款码、提意见的入口都在，看得清');
    await tap(doing('page:horn'));
    await tap(doing('wake'));
    await shot('sheet-wake');
    await tap(doing('wakeMs:600'));
    check(await js('__mock.d.wake.ms') === 600, '提前多久叫醒喇叭，可以自己选');
    await tap(doing('wakeOp:start'));
    await sleep(300);
    check(/请保持安静/.test(await text('#sheet')), '也可以让它自己量');
    await sleep(2300);
    await shot('sheet-wake-done');
    check(await js('__mock.d.wake.ms') === 850 && /喇叭启动要 0.7 秒/.test(await text('#sheet')) && !!await js(`document.querySelector('[data-do="wakeMs:850"].cur')`), '量完说清楚，自己设好');
    await js('goBack()');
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
    await tap(doing('page:gen'));
    await tap(doing('update'));
    await sleep(100);
    check(/正在检查/.test(await js(`document.querySelector('#sheet').textContent`)), '点检查更新就去查');
    await sleep(1500);
    check(/有新版 1.9.0/.test(await js(`document.querySelector('#sheet').textContent`)) && /忽略/.test(await js(`document.querySelector('.notes').textContent`)), '查到新版，写着改了什么');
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
    check(!await js(`!!document.querySelector('[data-do=say]')`), '还没开通直接上报：车机上不放这一行');
    await js(`__mock.d.tell=true;pullSetup()`);
    await sleep(200);
    await tap(doing('bug'));
    await shot('sheet-say');
    check(await js(`document.querySelectorAll('#sheet .pick button').length`) === 8 && !await js('__mock.d.told'), '上报问题：先选哪里不对，没点之前什么都不发');
    await tap(doing('bugGo:1'));
    await sleep(60);
    check(/约半分钟/.test(await js(`document.querySelector('#sheet').textContent`)), '点了写着正在打包');
    await sleep(1100);
    check(await js('__mock.d.told') === '不该响的响了' && /编号 R1228-7KQM/.test(await js(`document.querySelector('#sheet').textContent`)), '发好了给一个编号');
    await shot('sheet-say-done');
    await js('goBack()');
    await js('__mock.d.offline=true');
    await tap(doing('bug'));
    await tap(doing('bugGo:0'));
    await sleep(1200);
    check(/发送失败：连接失败/.test(await js(`document.querySelector('#sheet').textContent`)) && await js(`!!document.querySelector('[data-do="bugGo:0"]')`), '没发出去：说原因，能再试');
    await js('goBack();__mock.d.offline=false;__mock.d.told="";HELP.report()');
    await sleep(100);
    check(await js(`document.querySelectorAll('#sheet .pick button').length`) === 8 && await js(`mindLabel('report','')`) === '上报问题' && !await js('__mock.d.told'), 'AI 助手给的「上报问题」，点了也是先选哪里不对');
    await js('goBack()');
    await tap(doing('quit'));
    await shot('sheet-quit');
    await tap(doing('quitGo:never'));
    await sleep(60);
    check(await js(`JSON.stringify(__mock.d.quit)`) === '{"factory":false,"never":true}' && /正在退出/.test(await js(`document.querySelector('#sheet').textContent`)), '完全退出：先问一次，点了写着正在退出');
    await js('goBack()');
    await tap(doing('quit:factory'));
    await shot('sheet-rescue');
    check(await js(`__mock.d.quit.never`) === true, '紧急恢复原厂：没确认之前什么都不做');
    await tap(doing('quitGo:factory'));
    await sleep(60);
    check(await js(`__mock.d.quit.factory`) === true && /正在恢复/.test(await js(`document.querySelector('#sheet').textContent`)), '紧急恢复原厂');
    await js('goBack()');
    await shot('setup-gen');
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
    const open = async (q, ms) => { await go(base + q, '[data-tab]'); await sleep(ms || 1700); };
    await open('?new=1');
    check(/有新版 1.9.0/.test(await sheet()) && /当前 1.8.0/.test(await sheet()), '一打开就问要不要更新');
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
    await tap(doing('page:gen'));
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
    await tap(doing('page:gen'));
    await shot('up-gen-skip');
    await tap(doing('update'));
    check(/不再弹窗/.test(await sheet()) && await js(`!!document.querySelector('[data-do="up:go"]')`), '想更新时，设置里还能更新');

    await open('?new=1&next=1.8.0+pre1');
    check(/有新版 1\.8\.0 pre1当前 1\.8\.0。/.test(await sheet()), '版本号没变、只加了 pre 号的，写得清楚');
    await shot('up-pre');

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
    check(/当前操作结束后/.test(await sheet()) && !await js('__mock.d.swapped'), '正在放歌，先等着');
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
    await tap(doing('page:gen'));
    await tap(doing('update'));
    await shot('up-fell');
    check(/更新失败/.test(await sheet()), '设置里说清楚，可以再试');

    await open('?new=1&net=0&talking');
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
    await js(`__mock.mind.on();Do.page('mind');Do.mindQuick('3')`);
    await till('MD.busy&&MD.now.length>4');
    await till('!MD.busy');
    await shot('light-mind');
    await js('Do.mindSet()');
    await sleep(200);
    await shot('light-mind-set');
    await js('goBack()');
    await js(`__mock.say('说了 10 秒了。一次放太久可能伤到车外喇叭，最好分几次说', true);refresh()`);
    await sleep(300);
    await shot('light-long');
  },
  /* 手机扫码打开的网页 */
  async phone() {
    await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
    await go('http://127.0.0.1:' + HTTP + '/phone', '#sounds li');
    await sleep(300);
    check(await js(`document.querySelector('#appgo').textContent`) === '安装手机端 1.8.0', '网页上写明是哪一版');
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
    check(await js(`document.querySelectorAll('#songs li').length`) === 2 && /不支持/.test(await js(`document.querySelector('#q_up_song').textContent`)), '歌曲传进去；不支持的格式说明原因');
    await js(`window.confirm=function(){return true};document.querySelector('#sounds [data-del]').click()`);
    await sleep(200);
    check(await js(`document.querySelectorAll('#sounds li').length`) === 3, '删除');
    await shot('phone');
    await go('http://127.0.0.1:' + HTTP + '/phone?nomusic', '#sounds li');
    await sleep(300);
    check(await js(`document.querySelector('#song').hidden && !document.querySelector('#song').offsetHeight && !!document.querySelector('#sounds li')`), '放歌和唱歌关着时，不放传歌的地方');
    await shot('phone-nomusic');
    fs.rmSync(tmp, {recursive: true});
  },
  /* 每个能点的东西量一遍：短边不小于 88 像素，字不小于 26 像素 */
  async size() {
    const seen = {};
    await js('__mock.d.set.music_on=true;refresh()');
    await sleep(200);
    /* 带冒号的是弹层：开在哪一页、怎么打开 */
    const SHEET = {'talk:takes': 'Do.takes()', 'talk:phone': 'Do.phone()', 'talk:in': `Do.phone('in')`, 'scene:car': `Do.scene('')`, 'scene:learn': `Do.learn('reverse')`, 'scene:low': `Do.learn('low')`, 'scene:book': 'Do.book()', 'setup:mind': `mindPull().then(Do.mindSet)`, 'setup:wake': 'Do.wake()', 'setup:pick': 'Do.bgPick()', 'setup:edit': `Do.bgTake('/storage/U/1/竖着拍的.jpg');setTimeout(function(){Do.bgFit('0');Do.bgFill('color')},350)`,
      'talk:edit': 'Do.homeEdit()', 'scene:unlock': `Do.scene('unlock')`, 'setup:use': `pullCars().then(function(){Do.carSee('stock')})`, 'setup:out': 'Do.carOut()', 'setup:shop': 'Do.carShop()', 'setup:file': 'Do.carPick()'};
    for (let i = 1; i <= 6; i++) SHEET['setup:step' + i] = `guideOpen();for(var i=1;i<${i};i++)guideGo(1)`;
    for (const t of ['talk', 'sound', 'sfx', 'song', 'scene', 'setup', 'voice', 'phone', 'horn', 'key', 'cars', 'look', 'mind', 'gen', 'about'].concat(Object.keys(SHEET))) {
      if (SHEET[t]) { await js(`GD.on&&guideGo('end');goBack()`); await sleep(60); await tap(`[data-tab=${t.split(':')[0]}]`); await sleep(250); if (t === 'setup:edit') { await js('Do.bgPick()'); await sleep(400); } await js(SHEET[t] + ';1'); await sleep(500); }
      else if (t === 'sfx') await tap(doing('kind:sfx'));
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
  HTTP = await free(8100 + process.pid % 700); CDP = await free(9100 + process.pid % 700);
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
    if (process.env.SLOW) await send('Emulation.setCPUThrottlingRate', {rate: +process.env.SLOW});
    /* 没有显卡帮忙，铺着背景的页面每一帧都要多算一整张图，几份一起跑就挤了：背景只在 back 里看 */
    await go('http://127.0.0.1:' + HTTP + '/' + (process.env.Q || '?bg=0'), '[data-tab]');
    await sleep(1200);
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
