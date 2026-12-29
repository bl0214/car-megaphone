/*
 * 画「声浪」仪表的素材，存到 car/assets/ui/dash/。改了 tools/dash/ 里的画法就重跑：
 *   node --experimental-websocket tools/make-dash.js <新一点的 Chrome 或 Edge> [素材名开头,逗号分隔] [存到哪]
 * 环境变量 PORT 换一个端口，就能同时跑几份。
 */
const {spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [chrome, only, to] = process.argv.slice(2), SRC = path.join(__dirname, 'dash'), OUT = to || path.join(__dirname, '../car/assets/ui/dash'), PORT = +process.env.PORT || 8380;
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash')), kid = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=' + PORT, '--remote-allow-origins=*', '--user-data-dir=' + dir, 'about:blank'], {stdio: 'ignore'});
  let bad = 0;
  try {
    let page;
    for (let i = 0; i < 80 && !page; i++) { await sleep(250); try { page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(x => x.type === 'page'); } catch (e) { } }
    const ws = new WebSocket(page.webSocketDebuggerUrl), wait = {};
    let id = 0;
    await new Promise(r => { ws.onopen = r; });
    ws.onmessage = e => { const m = JSON.parse(e.data); if (wait[m.id]) { wait[m.id](m); delete wait[m.id]; } };
    const js = async code => {
      const m = await new Promise(ok => { wait[++id] = ok; ws.send(JSON.stringify({id, method: 'Runtime.evaluate', params: {expression: code, awaitPromise: true, returnByValue: true}})); }), r = m.result;
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || JSON.stringify(r.exceptionDetails));
      return r.result.value;
    };
    const fonts = path.join(__dirname, '../car/assets/ui/fonts');
    for (const f of fs.readdirSync(fonts).filter(f => f.endsWith('.woff2')))
      await js(`(async()=>{const f=new FontFace(${JSON.stringify(f.replace(/[-.].*/, ''))},'url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, f)).toString('base64')})');document.fonts.add(await f.load());return 1})()`);
    for (const f of ['kit.js', ...fs.readdirSync(SRC).filter(f => f !== 'kit.js' && f.endsWith('.js'))]) await js(fs.readFileSync(path.join(SRC, f), 'utf8') + '\n;1');
    fs.mkdirSync(OUT, {recursive: true});
    const names = (await js('Object.keys(PIECES)')).filter(n => !only || only.split(',').some(o => n.startsWith(o)));
    for (const n of names) {
      const t = Date.now();
      try { const b = Buffer.from(await js('bake(' + JSON.stringify(n) + ')'), 'base64'); fs.writeFileSync(path.join(OUT, n + '.webp'), b); console.log(n.padEnd(18), (b.length / 1024).toFixed(0).padStart(5) + ' KB', ((Date.now() - t) / 1000).toFixed(1) + ' 秒'); } catch (e) { bad++; console.log(n, '画不出来：', e.message); }
    }
    ws.close();
  } finally { kid.kill(); await sleep(400); fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5}); }
  process.exit(bad ? 1 : 0);
})();
