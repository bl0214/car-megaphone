/*
 * 手机端界面、手机端原生代码、车机端开放的接口，三边对不对得上。只读文件，不需要手机。
 * 用法：node phone/test/contract_test.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), CAR = path.join(ROOT, '../car'), SRC = path.join(ROOT, 'src/com/car/talk/phone');
const read = (f, r) => fs.readFileSync(path.join(r || ROOT, f), 'utf8');
const java = {};
fs.readdirSync(SRC).forEach(f => { java[f.replace('.java', '')] = fs.readFileSync(path.join(SRC, f), 'utf8'); });
const carJava = f => read('src/com/car/talk/' + f + '.java', CAR);
const ui = read('assets/ui/ui.js'), css = read('assets/ui/ui.css'), html = read('assets/ui/index.html'), manifest = read('AndroidManifest.xml');

let bad = 0;
function check(ok, name, detail) {
  if (!ok) bad++;
  console.log((ok ? '  通过  ' : '  失败  ') + name + (detail ? '：' + detail : ''));
}
const all = (re, s) => { const a = new Set(); s.replace(re, (m, x) => { a.add(x); return m; }); return [...a]; };
const lack = (a, b) => a.filter(x => !b.includes(x));

console.log('== 接口');
const win = {location: {search: ''}, __SAY: JSON.parse(read('assets/say/index.json', CAR)), URLSearchParams, setInterval() { }, setTimeout() { }, Date, Math, JSON, Object, console};
win.window = win;
vm.runInNewContext(read('test/mock_host.js', CAR), win);
vm.runInNewContext(read('test/mock_phone.js'), win);
const calls = [].concat(...(ui.match(/\bapi\([^,)]+/g) || []).map(s => all(/'((?:me|car)\/[\w/]+)'/g, s)));
const me = calls.filter(x => x.startsWith('me/')), car = calls.filter(x => x.startsWith('car/')).map(x => x.slice(4));
const uMe = [...new Set(me)], uCar = [...new Set(car)], host = all(/case "(me\/\w+)"/g, java.Host), pl = carJava('PhoneLink');
const open = all(/"([\w/]+)"/g, pl.slice(pl.indexOf('Set<String> OPEN'), pl.indexOf('private static final Set<String> SLOW')));
const native = all(/case "\/api\/([\w/]+)"/g, carJava('TalkHost'));
check(uMe.length > 15 && !lack(uMe, host).length, '用到的手机接口原生都有', lack(uMe, host).join(' ') || uMe.length + ' 个');
check(!lack(host, uMe).length, '手机原生没有多余的接口', lack(host, uMe).join(' '));
check(!lack(uMe, Object.keys(win.__phone.api)).length, '假接口都有', lack(uMe, Object.keys(win.__phone.api)).join(' '));
check(uCar.length > 20 && !lack(uCar, open).length, '用到的车机接口都对手机开放', lack(uCar, open).join(' ') || uCar.length + ' 个');
check(!lack(open, uCar).length, '车机没有对手机多开放什么', lack(open, uCar).join(' '));
check(!lack(open, native).length, '开放的接口车机真的有', lack(open, native).join(' '));
check(!open.some(x => /^(rec|log|channel|sig|phone|reset|talk\/start|file)/.test(x)), '开车里话筒、改连接参数、恢复出厂都不开放', open.filter(x => /^(rec|log|channel|sig|phone|reset|talk\/start|file)/.test(x)).join(' '));

console.log('== 字段');
const puts = src => all(/put\("(\w+)"/g, src);
const st = java.Host.slice(java.Host.indexOf('private JSONObject state()')), q = Object.keys(win.__phone.api['me/state']()).filter(k => k !== 'bar');
check(!lack(q, puts(st)).length, '假的手机状态和原生一致', lack(q, puts(st)).join(' ') || q.length + ' 个');
const readQ = all(/\bQ\.(\w+)/g, ui);
check(!lack(readQ, puts(st).concat('from')).length, '页面读的手机状态都有', lack(readQ, puts(st).concat('from')).join(' ') || readQ.length + ' 个');
const job = Object.keys((() => { win.__phone.api['me/send']({kind: 'file'}); return win.__phone.d.jobs[0]; })()), jobJava = java.Files.slice(java.Files.indexOf('JSONArray json()'));
check(!lack(all(/\bj\.(\w+)/g, ui.slice(ui.indexOf('function jobs()'), ui.indexOf('var forBall'))), puts(jobJava)).length && !lack(job, puts(jobJava)).length, '传文件的状态对得上', lack(job, puts(jobJava)).join(' '));
const mock = win.__mock.api;
mock['music/play']({id: 'm1'});
mock.play({ref: 'lib:s1'});
const data = {S: mock.state(), U: mock.setup(), M: mock.music({}).play, C: mock.scene().scene};
Object.keys(data).forEach(k => {
  const o = data[k], wrong = [];
  ui.replace(new RegExp('\\b' + k + '\\.(\\w+)(?:\\.(\\w+))?', 'g'), (m, a, b, at) => {
    if (/[\w.$]/.test(ui[at - 1])) return m;
    if (!(a in o) && !(k === 'S' && a === 'at')) wrong.push(m);
    else if (b && o[a] && typeof o[a] === 'object' && !Array.isArray(o[a]) && !(b in o[a])) wrong.push(m);
    return m;
  });
  check(!wrong.length, '页面读的车机 ' + k + '.* 都存在', [...new Set(wrong)].join(' '));
});
const th = carJava('TalkHost'), sb = th.slice(th.indexOf('private JSONObject settings('), th.indexOf('private JSONObject settings(') + 2200);
const keys = all(/\b(?:seg|sw)\('car\.(\w+)'/g, ui).concat('ball_op', 'say_who', 'mode');
check(keys.length > 8 && keys.every(k => sb.includes('"' + k + '"')), '每个车机设置项车机都会存', keys.filter(k => !sb.includes('"' + k + '"')).join(' ') || keys.join(' '));
const mine = all(/\b(?:seg|sw)\('me\.(\w+)'/g, ui).concat('mode'), sett = java.Host.slice(java.Host.indexOf('case "me/set"'), java.Host.indexOf('case "me/mic"'));
check(mine.every(k => sett.includes('"' + k + '"')), '每个手机设置项手机都会存', mine.join(' '));

console.log('== 手机和车机之间的话');
/* 主连接上来回的消息：一头发的，另一头得认得 */
const kinds = src => all(/put\("t", "(\w+)"/g, src).concat(all(/\\"t\\":\\"(\w+)\\"/g, src)), heard = src => all(/"(\w+)"\.equals\(t\)/g, src).concat(all(/case "(\w+)":/g, src));
const cl = java.CarLink, up = [...new Set(kinds(cl).concat(kinds(java.Talker)))], down = [...new Set(kinds(pl))];
check(up.length >= 5 && !lack(up, heard(pl)).length, '手机发的车机都认得', lack(up, heard(pl)).join(' ') || up.join(' '));
/* pong 不用专门认：收到任何东西都算车机还在 */
check(down.length >= 5 && !lack(down, heard(cl).concat('pong')).length, '车机发的手机都认得', lack(down, heard(cl).concat('pong')).join(' ') || down.join(' '));

console.log('== 页面');
const Do = ui.slice(ui.indexOf('var Do = {')), acts = all(/data-do="(\w+)[:"']/g, ui).concat(all(/\bbtn\('(\w+)/g, ui), all(/\b(?:seg|sw)\('(\w+)'/g, ui), all(/data-hold="(\w+)/g, ui));
const noAct = acts.filter(a => !new RegExp("(?:^|[\\s,{])'?" + a + "'?\\s*[:,]").test(Do));
check(!noAct.length, '每个按钮都有动作', noAct.join(' ') || acts.length + ' 种');
const icons = all(/\b(\w+): 'M/g, ui), want = all(/\bsvg\('(\w+)'\)/g, ui).concat(all(/\bbtn\('[^']*'(?: \+ \w+)?, [^()]*?, '[\w ]*', '(\w+)'\)/g, ui));
check(icons.length > 10 && !lack(want, icons).length, '用到的图标都画了', lack(want, icons).join(' '));
const back = [...new Set([].concat(...Object.values(java).map(s => all(/\bjs\("(?:window\.\w+&&)?(\w+)\(/g, s))))];
check(back.length >= 4 && back.every(n => new RegExp('window\\.' + n + '\\b|function ' + n + '\\(').test(ui)), '原生回调的函数页面都有', back.join(' '));
const pages = all(/'page:(\w+)'/g, ui), P = ui.slice(ui.indexOf('var P = {'), ui.indexOf('function hostSheet'));
check(pages.every(p => new RegExp('\\n  ' + p + ': function').test(P)), '每个设置子页都画了', pages.join(' '));
/* 老手机的 WebView 可能停在很旧的版本，和车机用同一条线 */
const code = ui.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), style = css.replace(/\/\*[\s\S]*?\*\//g, '');
const newJs = code.match(/\?\.[a-zA-Z_[(]|\?\?|\.flat\(|\.flatMap\(|\.replaceAll\(|\.at\(-|fromEntries|#[a-z]+\s*=/g) || [];
check(!newJs.length, '脚本没用旧手机不认识的写法', newJs.join(' '));
const newCss = style.match(/(?:^|[;{])\s*(?:gap|row-gap|column-gap|inset|aspect-ratio|backdrop-filter)\s*:|\b(?:clamp|min|max)\(|conic-gradient|:is\(|:where\(|:has\(|\ddvh/gm) || [];
check(!newCss.length, '样式没用旧手机不认识的写法', newCss.join(' '));
const bold = require('../../car/test/glyphs.js')(path.join(CAR, 'assets/ui/fonts/NotoSansSC-Bold.woff2'));
const shown = [html].concat(ui, Object.values(java)).map(s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('');
const gone = [...new Set(shown.match(/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/g))].filter(c => !bold.has(c.codePointAt(0)));
check(!gone.length, '自带的粗体字库不缺字', gone.join(''));

console.log('== 打包');
const parts = all(/android:name="\.(\w+)"/g, manifest), perms = all(/uses-permission android:name="android\.permission\.(\w+)"/g, manifest);
check(parts.every(p => java[p]), '清单里的组件都有代码', parts.join(' '));
check(perms.includes('RECORD_AUDIO') && !perms.some(p => /LOCATION|CONTACTS|READ_PHONE|CALL|SMS|CAMERA|READ_EXTERNAL|MANAGE|QUERY_ALL/.test(p)), '没要用不着的权限', perms.join(' '));
check(/allowBackup="false"/.test(manifest), '配对钥匙不进系统备份');

console.log(bad ? bad + ' 项失败' : '全部通过');
process.exit(bad ? 1 : 0);
