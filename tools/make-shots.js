/*
 * 拍说明里的截图，存到 docs/images/。界面改了就重跑一次：
 *   node --experimental-websocket tools/make-shots.js <Chromium 66 的 chrome.exe> [只拍某几张,逗号分隔]
 * 画面是真的界面配测试用的假数据（car/test/mock_host.js），不用车也不用手机。
 * 环境变量 FONT 指向思源黑体 Regular 时，字和安卓上看到的一样；要同时跑几份就给不同的 PORT。
 */
const {spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const [chrome, only] = process.argv.slice(2), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs/images');
const CAR = +process.env.PORT || 8310, PHONE = CAR + 1, CDP = CAR + 2;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0;
const wait = {};
const send = (method, params) => new Promise((ok, no) => { wait[++id] = [ok, no]; ws.send(JSON.stringify({id, method, params: params || {}})); });
async function js(code) {
  const r = await send('Runtime.evaluate', {expression: code, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(code.slice(0, 80) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 300));
  return r.result.value;
}
const touch = (type, x, y) => send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
async function at(sel, n) {
  const p = await js(`(function(){var e=document.querySelectorAll(${JSON.stringify(sel)})[${n || 0}];if(!e)return null;e.scrollIntoView({block:'nearest'});var r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  if (!p) throw new Error('页面上没有 ' + sel);
  return p;
}
async function tap(sel, n) { const [x, y] = await at(sel, n); await touch('touchStart', x, y); await sleep(40); await touch('touchEnd'); await sleep(200); }
const act = d => tap(`[data-do="${d}"]`), tab = t => tap(`[data-tab=${t}]`);
/** 等到页面上成了某个样子，最多 20 秒 */
async function till(code) { for (let i = 0; i < 100; i++) { if (await js('!!(' + code + ')')) return; await sleep(200); } throw new Error('等不到 ' + code); }
let view;
const grab = async clip => (await send('Page.captureScreenshot', {format: 'png', clip: clip || view})).data;

/** 打开一个界面。宽高是它自己的，scale 是拍出来缩到几倍 */
async function open(port, q, w, h, scale) {
  await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: scale, mobile: port === PHONE});
  view = {x: 0, y: 0, width: w, height: h, scale: 1};
  await send('Page.navigate', {url: 'http://127.0.0.1:' + port + '/' + (q || '')});
  await sleep(1300);
  await js('document.fonts.ready.then(function(){return 1})');
}
const car = q => open(CAR, q, 2736, 980, 0.5), phone = q => open(PHONE, q, 390, 780, 2);

/* ---------- 套上外框 ---------- */

const CSS = `*{margin:0;box-sizing:border-box}html,body{background:transparent}body{display:inline-block;padding:14px 18px 26px}
.row{display:flex;align-items:flex-start}.row>*+*{margin-left:26px}
.car,.phone{background:#050607;display:inline-block;box-shadow:0 0 0 1px rgba(128,134,142,.55),0 8px 18px rgba(0,0,0,.28);font-size:0}
.car{border-radius:26px;padding:13px}.car img{border-radius:14px;width:1368px}.phone{border-radius:40px;padding:10px}.phone img{border-radius:31px;width:300px}`;
async function frame(name, html, css) {
  await send('Emulation.setDeviceMetricsOverride', {width: 1700, height: 1000, deviceScaleFactor: 1, mobile: false});
  await send('Page.navigate', {url: 'about:blank'});
  await sleep(150);
  await js(`document.documentElement.innerHTML=${JSON.stringify('<head><style>' + CSS + (css || '') + '</style></head><body>' + html + '</body>')};Promise.all([].map.call(document.images,function(i){return i.complete?1:new Promise(function(r){i.onload=r})})).then(function(){return 1})`);
  await send('Emulation.setDefaultBackgroundColorOverride', {color: {r: 0, g: 0, b: 0, a: 0}});
  const [w, h] = await js('[Math.ceil(document.body.getBoundingClientRect().width),Math.ceil(document.body.getBoundingClientRect().height)]');
  const png = squeeze(Buffer.from(await grab({x: 0, y: 0, width: w, height: h, scale: 1}), 'base64'));
  await send('Emulation.setDefaultBackgroundColorOverride', {});
  save(name, png, w + '×' + h);
}
function save(name, data, note) {
  fs.writeFileSync(path.join(OUT, name + '.png'), data);
  console.log(name + '.png  ' + note + '  ' + Math.round(data.length / 1024) + ' KB');
}
const img = (cls, b64) => `<div class="${cls}"><img src="data:image/png;base64,${b64}"></div>`;

/* ---------- PNG：重新压小；把一串画面接成会动的 ---------- */

const crcs = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
function chunk(type, data) {
  const b = Buffer.concat([Buffer.alloc(4), Buffer.from(type), data, Buffer.alloc(4)]);
  b.writeUInt32BE(data.length, 0);
  let c = 0xFFFFFFFF;
  for (let i = 4; i < b.length - 4; i++) c = crcs[(c ^ b[i]) & 255] ^ c >>> 8;
  b.writeUInt32BE((c ^ 0xFFFFFFFF) >>> 0, b.length - 4);
  return b;
}
const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function parts(png) {
  const p = {idat: []};
  for (let i = 8; i < png.length;) {
    const n = png.readUInt32BE(i), t = png.toString('latin1', i + 4, i + 8), d = png.slice(i + 8, i + 8 + n);
    if (t === 'IHDR') p.ihdr = d; else if (t === 'IDAT') p.idat.push(d);
    i += n + 12;
  }
  p.raw = zlib.inflateSync(Buffer.concat(p.idat));
  return p;
}
const tight = raw => zlib.deflateSync(raw, {level: 9, memLevel: 9});
function squeeze(png) {
  const p = parts(png);
  return Buffer.concat([SIG, chunk('IHDR', p.ihdr), chunk('IDAT', tight(p.raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** 解成一格一格的点，每个点四字节 */
function pixels(png) {
  const p = parts(png), w = p.ihdr.readUInt32BE(0), h = p.ihdr.readUInt32BE(4), n = p.ihdr[9] === 6 ? 4 : 3, row = w * n, px = Buffer.alloc(w * h * 4, 255);
  let up = Buffer.alloc(row);
  for (let y = 0, at = 0, o = 0; y < h; y++) {
    const f = p.raw[at++], cur = p.raw.slice(at, at += row);
    for (let i = 0; i < row; i++) {
      const a = i < n ? 0 : cur[i - n], b = up[i], c = i < n ? 0 : up[i - n];
      if (f === 1) cur[i] += a; else if (f === 2) cur[i] += b; else if (f === 3) cur[i] += a + b >> 1;
      else if (f === 4) { const A = Math.abs(b - c), B = Math.abs(a - c), C = Math.abs(a + b - 2 * c); cur[i] += A <= B && A <= C ? a : B <= C ? b : c; }
    }
    for (let i = 0; i < row; i += n, o += 4) { px[o] = cur[i]; px[o + 1] = cur[i + 1]; px[o + 2] = cur[i + 2]; }
    up = cur;
  }
  return {w, h, px};
}
/** 接成会动的 PNG。shots = [{png, ms}]，每格只存和上一格不一样的点，这样小得多 */
function movie(shots) {
  const u32 = (...a) => { const b = Buffer.alloc(a.length * 4); a.forEach((v, i) => b.writeUInt32BE(v, i * 4)); return b; }, list = [];
  let last;
  for (const s of shots) {
    const {w, h, px} = pixels(s.png);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4)
      if (!last || px.readUInt32LE(o) !== last.readUInt32LE(o)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 < 0) { list[list.length - 1].ms += s.ms; continue; }
    const W = x1 - x0 + 1, H = y1 - y0 + 1, raw = Buffer.alloc((W * 4 + 1) * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = ((y + y0) * w + x + x0) * 4;
      if (!last || px.readUInt32LE(o) !== last.readUInt32LE(o)) px.copy(raw, y * (W * 4 + 1) + 1 + x * 4, o, o + 4);
    }
    list.push({raw, W, H, x0, y0, ms: s.ms});
    last = px;
  }
  let no = 0;
  const out = [SIG, chunk('IHDR', Buffer.concat([u32(list[0].W, list[0].H), Buffer.from([8, 6, 0, 0, 0])])), chunk('acTL', u32(list.length, 0))];
  list.forEach((f, i) => {
    const tail = Buffer.alloc(6);
    tail.writeUInt16BE(Math.round(f.ms), 0); tail.writeUInt16BE(1000, 2); tail[5] = i ? 1 : 0;
    out.push(chunk('fcTL', Buffer.concat([u32(no++, f.W, f.H, f.x0, f.y0), tail])));
    out.push(i ? chunk('fdAT', Buffer.concat([u32(no++), tight(f.raw)])) : chunk('IDAT', tight(f.raw)));
  });
  return Buffer.concat(out.concat(chunk('IEND', Buffer.alloc(0))));
}
/** 让页面里的时间慢 k 倍。拍一张要四分之一秒，不放慢的话一秒只有三四格 */
const slow = k => `(function(k){var D=Date.now,P=performance.now.bind(performance),d=D(),p=P(),T=setTimeout,I=setInterval,R=requestAnimationFrame;
  Date.now=function(){return Math.round(d+(D()-d)/k)};performance.now=function(){return p+(P()-p)/k};
  setTimeout=function(f,n){return T(f,(n||0)*k)};setInterval=function(f,n){return I(f,(n||0)*k)};requestAnimationFrame=function(f){return R(function(t){f(p+(t-p)/k)})}})(${k})`;
/** 边演边拍。steps = [[第几毫秒, 做什么]]，都按放慢之前的时间算。拍和做要轮着来，中间还得歇一下，不然这版浏览器会卡住 */
async function film(k, steps, end) {
  const got = [], t0 = Date.now(), past = () => (Date.now() - t0) / k;
  while (past() < end) {
    while (steps.length && past() >= steps[0][0]) await steps.shift()[1]();
    got.push({t: past(), png: Buffer.from(await grab(), 'base64')});
    await sleep(45);
  }
  return got.map((f, i) => ({png: f.png, ms: i < got.length - 1 ? got[i + 1].t - f.t : 1200}));
}

/* ---------- 摆样子 ---------- */

/** 车机：按着实时喊话 */
async function live(ms) {
  await act('mode:live');
  const [x, y] = await at('#stage');
  await touch('touchStart', x, y);
  await sleep(ms || 3400);
}
/** 车机前面叠一台手机，靠右；右边有要紧的字就放左边 */
const duo = (name, a, b, left) => frame(name, `<div class="duo">${img('car', a)}${img('phone', b)}</div>`,
  `.duo{position:relative;width:1560px;height:620px}.duo .car{position:absolute;${left ? 'right' : 'left'}:0;top:52px}.duo .phone{position:absolute;${left ? 'left' : 'right'}:0;top:0}`);
const S = {
  /** 最上面那张：车机和手机一起 */
  async hero() {
    await car(); await live(); const a = await grab(); await touch('touchEnd');
    await phone();
    const [x, y] = await at('#stage .key');
    await touch('touchStart', x, y); await sleep(1700); const b = await grab(); await touch('touchEnd');
    await duo('hero', a, b);
  },
  async takes() { await car(); await js(`[['小米 14',2.6,5200],['',1.7,1900],['',.9,3700],['小米 14',.2,2900]].forEach(function(x){__mock.take(x[0],x[1],x[2])});refresh()`); await sleep(400); await act('takes'); await sleep(500); await frame('takes', img('car', await grab())); },
  /** 两边都换了背景 */
  async bg() {
    await car('?bg=1'); await sleep(400); const a = await grab();
    await phone('?bg=2'); await sleep(400);
    await duo('bg', a, await grab());
  },
  async say() { await car(); await tab('sound'); await sleep(200); await frame('say', img('car', await grab())); },
  async scene() { await car(); await tab('scene'); await act('scene:reverse'); await sleep(200); await frame('scene', img('car', await grab())); },
  /** 识别信号：车机上正要开始，手机上已经认出来了 */
  async learn() {
    await car(); await tab('scene'); await act('scene:reverse'); await act('learn:reverse'); await sleep(300); const a = await grab();
    await phone(); await tab('setup'); await act('page:scene'); await sleep(200); await act('scene:charge'); await sleep(200); await act('learn:charge'); await act('learnOp:start');
    await till(`/认出来了，已经用上/.test(document.querySelector('#sheet').textContent)`); await sleep(400);
    await duo('learn', a, await grab());
  },
  /** AI：车机上问了一句，手机上刚填好 */
  async mind() {
    await car('?ai=1'); await tab('setup'); await act('page:mind'); await sleep(300); await act('mindQuick:0'); await till('MD.turns.length===2&&!MD.busy'); await sleep(400); const a = await grab();
    await phone(); await tab('setup'); await act('page:mind'); await sleep(200); await act('mindSet'); await js(`document.querySelector('#m_key').value='sk-demo-7Qm2'`); await act('mindLink');
    await till(`/连上了/.test(document.querySelector('#sheet').textContent)`); await sleep(400);
    await duo('mind', a, await grab(), true);
  },
  async ball() { await car(); await tab('setup'); await act('set.ball_form:card'); await sleep(250); await frame('ball', img('car', await grab())); },
  async light() { await car('?theme=light'); await sleep(200); await frame('light', img('car', await grab())); },
  async update() { await car('?new=1'); await sleep(900); await frame('update', img('car', await grab())); },
  async song() {
    await car(); await js('__mock.d.set.music_on=true;refresh()'); await sleep(200); await tab('song'); await sleep(300);
    await tap('.songs .item', 1); await sleep(900); await tap('#mic'); await sleep(2600); await frame('song', img('car', await grab()));
  },
  async long() {
    await car(); await live(10300); await js(`__mock.say('车外连着响了 10 秒。响太久可能伤到喇叭，最好歇一会儿',true);refresh()`); await sleep(400);
    const a = await grab(); await touch('touchEnd'); await frame('long', img('car', a));
  },
  /** 手机四连 */
  async phone() {
    const all = [];
    await phone(); await act('mode:open'); let [x, y] = await at('#stage .key');
    await touch('touchStart', x, y); await sleep(50); await touch('touchEnd'); await sleep(1700); all.push(await grab());
    await phone(); await tab('sound'); await sleep(300); all.push(await grab());
    await phone(); await tab('file'); await sleep(300); all.push(await grab());
    await phone(); await tab('setup'); await sleep(300); all.push(await grab());
    await frame('phone', '<div class="row">' + all.map(b => img('phone', b)).join('') + '</div>');
  },
  /** 手机第一次连车机，两边数字一样 */
  async pair() {
    await phone('?phase=pick&first=1'); await sleep(400); await tap('#stage .acts .btn'); await sleep(500);
    const code = await js(`document.querySelector('.code').textContent`), b = await grab();
    await car(); await js(`__mock.d.phone.ask={code:${JSON.stringify(code)},name:'小米 14'};refresh()`); await sleep(500);
    await duo('pair', await grab(), b, true);
  },
  /** 会动的：按住、录、松手、播到车外。白圈是手指 */
  async demo() {
    const k = 3, {identifier} = await send('Page.addScriptToEvaluateOnNewDocument', {source: slow(k)});
    await car(); await sleep(2000);
    const [x, y] = await at('#stage .key'), finger = on => js(`(function(){var f=document.getElementById('finger')||document.body.appendChild(document.createElement('i'));f.id='finger';
      f.style.cssText='position:fixed;z-index:99;pointer-events:none;left:${x + 10}px;top:${y + 30}px;width:140px;height:140px;border-radius:50%;border:8px solid #fff;background:rgba(110,116,124,.6);box-shadow:0 0 0 4px rgba(0,0,0,.4);transition:opacity .15s,transform .15s;opacity:${on ? 1 : 0};transform:scale(${on ? 1 : 1.5})'})()`);
    await finger(false);
    const shots = await film(k, [[800, () => finger(true)], [1000, () => touch('touchStart', x, y)], [4000, () => touch('touchEnd')], [4000, () => finger(false)]], 8000);
    await send('Page.removeScriptToEvaluateOnNewDocument', {identifier});
    save('demo', movie(shots), shots.length + ' 格');
  }
};

(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const run = (f, port) => spawn(process.execPath, [path.join(ROOT, f), port], {stdio: 'ignore'});
  const kids = [run('car/test/preview_server.js', CAR), run('phone/test/preview_server.js', PHONE)], prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-shots-'));
  kids.push(spawn(chrome, ['--headless', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=' + CDP, '--user-data-dir=' + prof, 'about:blank'], {stdio: 'ignore'}));
  try {
    let page;
    for (let i = 0; i < 80 && !page; i++) { await sleep(150); try { page = (await (await fetch('http://127.0.0.1:' + CDP + '/json')).json()).find(x => x.type === 'page'); } catch (e) { } }
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(r => { ws.onopen = r; });
    ws.onmessage = m => { const d = JSON.parse(m.data); if (!d.id) return; const [ok, no] = wait[d.id]; delete wait[d.id]; d.error ? no(new Error(JSON.stringify(d.error))) : ok(d.result); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTouchEmulationEnabled', {enabled: true});
    for (const k of only ? only.split(',') : Object.keys(S)) await S[k]();
  } finally {
    kids.forEach(p => p.kill());
    try { fs.rmSync(prof, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); } catch (e) { }
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
