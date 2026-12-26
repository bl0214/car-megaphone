/*
 * 页面、原生代码、测试用的假接口，三边对不对得上。只读文件，不需要车机。
 * 用法：node test/contract_test.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src/com/car/talk');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const java = {};
fs.readdirSync(SRC).forEach(f => { java[f.replace('.java', '')] = fs.readFileSync(path.join(SRC, f), 'utf8'); });
const ui = read('assets/ui/ui.js'), css = read('assets/ui/ui.css'), phone = read('assets/ui/upload.html'), manifest = read('AndroidManifest.xml');

let bad = 0;
function check(ok, name, detail) {
  if (!ok) bad++;
  console.log((ok ? '  通过  ' : '  失败  ') + name + (detail ? '：' + detail : ''));
}
const all = (re, s) => { const a = new Set(); s.replace(re, (m, x) => { a.add(x); return m; }); return [...a]; };
const lack = (a, b) => a.filter(x => !b.includes(x));

console.log('== 接口');
const win = {location: {search: ''}, __SAY: JSON.parse(read('assets/say/index.json')), URLSearchParams, setInterval() { }, setTimeout() { }, Date, Math, JSON, Object, console};
win.window = win;
vm.runInNewContext(read('test/mock_host.js'), win);
const mock = win.__mock.api;
const names = [].concat(...(ui.match(/\bapi\([^,)]+/g) || []).map(s => all(/'([a-z]+(?:[/_][a-z]+)*)'/g, s))), used = [...new Set(names)].filter(n => n !== 'rec'), native = all(/case "\/api\/([\w/]+)"/g, java.TalkHost);
check(!lack(used, native).length, '页面用到的接口原生都有', lack(used, native).join(' ') || used.length + ' 个');
check(!lack(native, used.concat('log')).length, '原生没有多余的接口', lack(native, used.concat('log')).join(' '));
check(!lack(used, Object.keys(mock)).length, '假接口都有', lack(used, Object.keys(mock)).join(' '));
const phoneUsed = all(/(\/(?:del_song|del|dl|api\/list|app\.apk))\b/g, phone).concat(all(/data-to="(\w+)"/g, phone).map(x => '/' + x));
check(phoneUsed.length === 7 && phoneUsed.every(p => java.UploadServer.includes('path.equals("' + p + '")')), '手机传音频那一页的地址原生都有', phoneUsed.join(' '));

console.log('== 字段');
mock['music/play']({id: 'm1'});
mock.play({ref: 'lib:s1'});
const data = {
  S: [mock.state(), ['TalkHost', 'RecShout', 'PhoneLink']],
  U: [mock.setup(), ['TalkHost', 'ChannelConfig', 'ChannelStore', 'FactorySound', 'Iccoa', 'PhoneLink']],
  M: [mock.music({}).play, ['MusicEngine', 'MusicLib', 'TalkHost']],
  C: [mock.scene().scene, ['Scenes', 'SignalLearn']]
};
/* 假接口故意不给的：只有出过问题的车上才有 */
const RARE = {U: ['factory'], S: ['at']};      // S.at 是页面自己记的收到时间
Object.keys(data).forEach(k => {
  const [o, files] = data[k], src = files.map(f => java[f] || '').join('\n'), put = all(/put\("(\w+)"/g, src);
  const names = [];
  (function walk(x) { Object.keys(x).forEach(n => { names.push(n); if (x[n] && typeof x[n] === 'object' && !Array.isArray(x[n])) walk(x[n]); }); })(o);
  const ghost = lack(names, put.concat('ok'));
  check(!ghost.length, k + ' 的字段原生都给', ghost.join(' ') || names.length + ' 个');
  const wrong = [];
  ui.replace(new RegExp('\\b' + k + '\\.(\\w+)(?:\\.(\\w+))?', 'g'), (m, a, b, at) => {
    if (/[\w.$]/.test(ui[at - 1])) return m;
    if (!(a in o) && !(RARE[k] || []).includes(a)) wrong.push(m);
    else if (b && o[a] && typeof o[a] === 'object' && !Array.isArray(o[a]) && !(b in o[a])) wrong.push(m);
    return m;
  });
  check(!wrong.length, '页面读的 ' + k + '.* 都存在', [...new Set(wrong)].join(' '));
});
const setBody = java.TalkHost.slice(java.TalkHost.indexOf('private JSONObject settings('), java.TalkHost.indexOf('private JSONObject settings(') + 2200);
const keys = all(/\b(?:seg|sw)\('set\.(\w+)'/g, ui);
check(keys.length > 5 && keys.every(k => setBody.includes('"' + k + '"')), '每个设置项原生都会存', keys.join(' '));

console.log('== 页面');
const DoBody = ui.slice(ui.indexOf('var Do = {')), acts = all(/data-do="(\w+)/g, ui).concat(all(/\bbtn\('(\w+)/g, ui), all(/\b(?:seg|sw)\('(\w+)'/g, ui));
const noAct = acts.filter(a => !new RegExp("(?:^|[\\s,{])'?" + a + "'?\\s*:").test(DoBody));
check(!noAct.length, '每个按钮都有动作', noAct.join(' ') || acts.length + ' 种');
const icons = all(/\b(\w+): 'M/g, ui), want = all(/\bsvg\('(\w+)'\)/g, ui);
check(icons.length > 10 && !lack(want, icons).length, '用到的图标都画了', lack(want, icons).join(' '));
/* 车机是 Chromium 66：这些写法要么不认，要么不起作用 */
const code = ui.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), style = css.replace(/\/\*[\s\S]*?\*\//g, '');
const newJs = code.match(/\?\.[a-zA-Z_[(]|\?\?|\.flat\(|\.flatMap\(|\.replaceAll\(|\.at\(-|fromEntries|#[a-z]+\s*=/g) || [];
check(!newJs.length, '脚本没用车机不认识的写法', newJs.join(' '));
const newCss = style.match(/(?:^|[;{])\s*(?:gap|row-gap|column-gap|inset|aspect-ratio|backdrop-filter)\s*:|\b(?:clamp|min|max)\(|conic-gradient|:is\(|:where\(|:has\(|\ddvh/gm) || [];
check(!newCss.length, '样式没用车机不认识的写法', newCss.join(' '));

/** WOFF2 里有哪些字：表目录后面是一整段 brotli，cmap 在里面没有变换过 */
function glyphs(file) {
  const b = fs.readFileSync(file), n = b.readUInt16BE(12), size = b.readUInt32BE(20), have = new Set();
  let p = 48, at = 0, cmap = null;
  const num = () => { let v = 0, c; do { c = b[p++]; v = v * 128 + (c & 127); } while (c & 128); return v; };
  for (let i = 0; i < n; i++) {
    const f = b[p++], tag = f & 63, ver = f >> 6;
    if (tag === 63) p += 4;
    const orig = num(), len = (tag === 10 || tag === 11 ? ver !== 3 : ver !== 0) ? num() : orig;
    if (tag === 0) cmap = [at, at + len];
    at += len;
  }
  const c = require('zlib').brotliDecompressSync(b.subarray(p, p + size)).subarray(cmap[0], cmap[1]);
  for (let i = 0; i < c.readUInt16BE(2); i++) {
    const t = c.subarray(c.readUInt32BE(4 + i * 8 + 4)), fmt = t.readUInt16BE(0);
    if (fmt === 12) for (let g = 0; g < t.readUInt32BE(12); g++) for (let x = t.readUInt32BE(16 + g * 12); x <= t.readUInt32BE(20 + g * 12); x++) have.add(x);
    if (fmt === 4) {
      const k = t.readUInt16BE(6);
      for (let g = 0; g < k; g += 2) for (let x = t.readUInt16BE(16 + k + g), e = t.readUInt16BE(14 + g); x <= e && x !== 65535; x++) have.add(x);
    }
  }
  return have;
}
const bold = glyphs(path.join(ROOT, 'assets/ui/fonts/NotoSansSC-Bold.woff2'));
const shown = [ui.replace(/\/\*[\s\S]*?\*\//g, ''), read('assets/ui/index.html'), java.Scenes, java.TalkHost, java.Chimes, java.BuiltinSounds, java.MusicLib].join('');
const gone = [...new Set(shown.match(/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/g))].filter(c => !bold.has(c.codePointAt(0)));
check(bold.size > 3000 && !gone.length, '自带的粗体字库不缺字', gone.join('') || bold.size + ' 个字');

console.log('== 打包');
const name = (manifest.match(/versionName="([^"]+)"/) || [])[1], num = (manifest.match(/versionCode="(\d+)"/) || [])[1];
check(java.AppVersion.includes('NAME = "' + name + '"') && java.AppVersion.includes('CODE = ' + num + ';'), '版本号两处一致', name + ' / ' + num);
const parts = all(/android:name="\.(\w+)"/g, manifest);
check(parts.every(p => java[p]), '清单里的组件都有代码', parts.join(' '));

console.log('== 车上的底线');
const src = Object.keys(java).map(k => java[k].replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('\n');
/* 实车上连过车厂的车辆服务，触发了整车保护重启 */
check(!/com\.gwm\.android\.adapter|gwm_adapter|IGwmAdapter/.test(src), '不碰车厂的车辆服务');
check(!/"[^"\n]*(?:\bslay\b|\bshutdown\b|\breboot\b|slog2info [^"]*-c\b)/.test(src), '不结束别人的进程、不重启、不清日志');
const etc = Object.keys(java).filter(k => /\/etc\/nobo_audio/.test(java[k].replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
check(etc.join() === 'FactorySound', '只有“换回原厂锁车音文件”会写车外系统的 /etc', etc.join(' '));

console.log(bad ? bad + ' 项失败' : '全部通过');
process.exit(bad ? 1 : 0);
