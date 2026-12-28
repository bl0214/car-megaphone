/*
 * 手机端界面、手机端原生代码、车机端开放的接口，三边对不对得上。只读文件，不需要手机。
 * 用法：node phone/test/contract_test.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), CAR = path.join(ROOT, '../car'), SRC = path.join(ROOT, 'src/com/car/talk/phone');
const read = (f, r) => fs.readFileSync(path.join(r || ROOT, f), 'utf8');
const java = {};
fs.readdirSync(SRC).forEach(f => { java[f.replace('.java', '')] = fs.readFileSync(path.join(SRC, f), 'utf8'); });
const carJava = f => read('src/com/car/talk/' + f + '.java', CAR), update = read('../shared/src/com/car/talk/link/Update.java');
const ui = read('assets/ui/ui.js'), back2 = read('assets/ui/back.js'), learn = read('assets/ui/learn.js'), mind = read('assets/ui/mind.js'), every = learn + mind + ui, css = read('assets/ui/ui.css'), html = read('assets/ui/index.html'), manifest = read('AndroidManifest.xml');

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
/* 对 AI 设置、合记忆库是手机的原生代码自己去问车机的，页面不经手 */
car.push(...all(/link\.call\("([\w/]+)"/g, Object.values(java).join('\n')));
const uMe = [...new Set(me)], uCar = [...new Set(car)], host = all(/case "(me\/[\w/]+)"/g, java.Host), pl = carJava('PhoneLink');
const open = all(/"([\w/]+)"/g, pl.slice(pl.indexOf('Set<String> OPEN'), pl.indexOf('private static final Set<String> SLOW')));
const native = all(/case "\/api\/([\w/]+)"/g, carJava('TalkHost'));
check(uMe.length > 15 && !lack(uMe, host).length, '用到的手机接口原生都有', lack(uMe, host).join(' ') || uMe.length + ' 个');
check(!lack(host, uMe).length, '手机原生没有多余的接口', lack(host, uMe).join(' '));
check(!lack(uMe, Object.keys(win.__phone.api)).length, '假接口都有', lack(uMe, Object.keys(win.__phone.api)).join(' '));
check(uCar.length > 20 && !lack(uCar, open).length, '用到的车机接口都对手机开放', lack(uCar, open).join(' ') || uCar.length + ' 个');
/* diag：1.0.0 的手机端还在用，现在的手机端改成导出日志了 */
check(!lack(open, uCar.concat('diag')).length, '车机没有对手机多开放什么', lack(open, uCar.concat('diag')).join(' '));
check(!lack(open, native).length, '开放的接口车机真的有', lack(open, native).join(' '));
check(!open.some(x => /^(rec|log|channel|sig|phone|reset|talk\/start|file)/.test(x)), '开车里话筒、改连接参数、恢复默认设置都不开放', open.filter(x => /^(rec|log|channel|sig|phone|reset|talk\/start|file)/.test(x)).join(' '));

console.log('== 字段');
const puts = src => all(/put\("(\w+)"/g, src);
const st = java.Host.slice(java.Host.indexOf('private JSONObject state()')), q = Object.keys(win.__phone.api['me/state']()).filter(k => k !== 'bar');
check(!lack(q, puts(st)).length, '假的手机状态和原生一致', lack(q, puts(st)).join(' ') || q.length + ' 个');
const readQ = all(/\bQ\.(\w+)/g, ui);
check(!lack(readQ, puts(st).concat('from')).length, '页面读的手机状态都有', lack(readQ, puts(st).concat('from')).join(' ') || readQ.length + ' 个');
const upJava = puts(update.slice(update.indexOf('public JSONObject json('), update.indexOf('private JSONObject release()'))), upMock = Object.keys(win.__phone.api['me/state']().up.phone);
const readUp = [...new Set(all(/\bu\.(\w+)/g, ui.slice(ui.indexOf('function part('), ui.indexOf('function hostSheet'))).concat(all(/\bQ\.up\.\w+\.(\w+)/g, ui)))];
check(readUp.length > 5 && !lack(readUp.concat(upMock), upJava).length, '软件更新的字段对得上', lack(readUp.concat(upMock), upJava).join(' ') || readUp.join(' '));
const job = Object.keys((() => { win.__phone.api['me/send']({kind: 'file'}); return win.__phone.d.jobs[0]; })()), jobJava = java.Files.slice(java.Files.indexOf('JSONArray json()'));
check(!lack(all(/\bj\.(\w+)/g, ui.slice(ui.indexOf('function jobs('), ui.indexOf('var forBall')) + ui.slice(ui.indexOf('function part('))), puts(jobJava)).length && !lack(job, puts(jobJava)).length, '传文件的状态对得上', lack(job, puts(jobJava)).join(' '));
const mock = win.__mock.api;
mock['music/play']({id: 'm1'});
mock.play({ref: 'lib:s1'});
const mindJs = read('../shared/src/com/car/talk/link/Mind.java'), md = win.__phone.api['me/mind']({}), mindPut = puts(mindJs.slice(mindJs.indexOf('JSONObject json()'), mindJs.indexOf('private synchronized int begin')));
check(!lack(Object.keys(md), mindPut.concat('ok', 'car')).length && !lack(Object.keys(md.car), puts(java.Twin)).length, 'AI 助手的字段原生都给', Object.keys(md.car).join(' '));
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

/* 传文件：手机会传、会取的种类，车机都得会 */
const pf = carJava('PhoneFiles'), puts1 = [...new Set(all(/\bsend:(\w+)'/g, ui).concat(all(/\bsend\('(\w+)'\)/g, ui), all(/\.blob\([^;]*?"(\w+)" : "\w+"/g, java.Host), all(/\.blob\([^;]*?" *: "(\w+)"/g, java.Host), all(/j\.kind = oldCar\(\) \? "\w+" : "(\w+)"/g, java.Files), all(/j\.kind = "(bg)"/g, java.Files)))];
check(puts1.length >= 8 && puts1.every(k => pf.includes('case "' + k + '":')), '手机会传的车机都会收', puts1.filter(k => !pf.includes('case "' + k + '":')).join(' ') || puts1.join(' '));
check(/j\.kind = "log"/.test(java.Files) && /"log"\.equals\(kind\)/.test(pf), '车机会给日志');
/* 车机的文字里让人去手机的某一页，那一页得真有 */
const carUi = read('assets/ui/ui.js', CAR);
check(/手机的「设置 → 软件更新」/.test(carUi) && /手机端「设置 → 背景」/.test(carUi) && /手机端「设置 → AI 助手」/.test(carUi) && ui.includes("row('软件更新'") && ui.includes("row('导出日志'") && ui.includes("row('背景'") && ui.includes("row('AI 助手'"), '车机上提到的手机页面真的有');
check(!lack(all(/\bb\.(\w+)/g, back2).concat(all(/\b(?:BG|CB)\.(\w+)/g, ui)), all(/put\("(\w+)"/g, read('../shared/src/com/car/talk/link/Backdrop.java'))).length, '背景的字段原生都给');
check(/<script src="back\.js"><\/script>\s*<script src="ui\.js">/.test(html), '页面先装取景，再装界面');

console.log('== 页面');
const twin = require('../../tools/dups.js')({back: back2, learn, mind, ui});
check(!twin.length, '动作和函数没有重名，不会一个顶掉另一个', twin.join(' '));
const Do = ui.slice(ui.indexOf('var Do = {')) + mind.slice(mind.indexOf('var MindDo = {')), acts = all(/data-do="(\w+)[:"']/g, every).concat(all(/\bbtn\('(\w+)/g, every), all(/\b(?:seg|sw)\('(\w+)'/g, ui), all(/data-hold="(\w+)/g, ui));
const noAct = acts.filter(a => !new RegExp("(?:^|[\\s,{])'?" + a + "'?\\s*[:,]").test(Do));
check(!noAct.length, '每个按钮都有动作', noAct.join(' ') || acts.length + ' 种');
const icons = all(/\b(\w+): 'M/g, ui), want = all(/\bsvg\('(\w+)'\)/g, every).concat(all(/\bbtn\('[^']*'(?: \+ \w+)?, [^()]*?, '[\w ]*', '(\w+)'\)/g, ui));
check(icons.length > 10 && !lack(want, icons).length, '用到的图标都画了', lack(want, icons).join(' '));
const back = [...new Set([].concat(...Object.values(java).map(s => all(/\bjs\("(?:window\.\w+&&)?(\w+)\(/g, s))))];
check(back.length >= 4 && back.every(n => new RegExp('window\\.' + n + '\\b|function ' + n + '\\(').test(ui)), '原生回调的函数页面都有', back.join(' '));
const pages = all(/'page:(\w+)'/g, ui), P = ui.slice(ui.indexOf('var P = {'), ui.indexOf('function hostSheet'));
check(pages.every(p => new RegExp('\\n  ' + p + ': function').test(P)), '每个设置子页都画了', pages.join(' '));
/* 老手机的 WebView 可能停在很旧的版本，和车机用同一条线 */
const code = (back2 + every).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), style = css.replace(/\/\*[\s\S]*?\*\//g, '');
const newJs = code.match(/\?\.[a-zA-Z_[(]|\?\?|\.flat\(|\.flatMap\(|\.replaceAll\(|\.at\(-|fromEntries|#[a-z]+\s*=/g) || [];
check(!newJs.length, '脚本没用旧手机不认识的写法', newJs.join(' '));
const newCss = style.match(/(?:^|[;{])\s*(?:gap|row-gap|column-gap|inset|aspect-ratio|backdrop-filter)\s*:|\b(?:clamp|min|max)\(|conic-gradient|:is\(|:where\(|:has\(|\ddvh/gm) || [];
check(!newCss.length, '样式没用旧手机不认识的写法', newCss.join(' '));
const bold = require('../../car/test/glyphs.js')(path.join(CAR, 'assets/ui/fonts/NotoSansSC-Bold.woff2'));
const shown = [html].concat(every, Object.values(java)).map(s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('');
const gone = [...new Set(shown.match(/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/g))].filter(c => !bold.has(c.codePointAt(0)));
check(!gone.length, '自带的粗体字库不缺字', gone.join(''));

console.log('== 打包');
const cm = read('AndroidManifest.xml', CAR), ver = s => [s.match(/versionName="([^"]+)"/)[1], +s.match(/versionCode="(\d+)"/)[1]], [name, num] = ver(manifest), shownAs = name.replace(/^(\d+\.\d+\.\d+)\.(\d+)$/, '$1 pre$2');
check(String(ver(cm)) === String([name, num]), '两个 App 版本号一样，一起发布', ver(cm).join(' / ') + ' 和 ' + name + ' / ' + num);
check(new RegExp('^## ' + shownAs.replace(/\./g, '\\.') + '\\n+- ', 'm').test(fs.readFileSync(path.join(ROOT, '../CHANGELOG.md'), 'utf8').replace(/\r/g, '')), '更新记录里写了这一版', shownAs);
check(/^\d+\.\d+\.\d+(\.[1-9]\d*)?$/.test(name), '版本号是三个数，重新发布的再加一个 pre 号', name);
/* 系统和软件都只肯换成代号更大的。上一次发布的从标签里看；GitHub 上自检时没有标签，留给 publish.sh 比 */
const git = (...a) => require('child_process').spawnSync('git', a, {cwd: ROOT, encoding: 'utf8'}).stdout || '';
const last = git('describe', '--tags', '--abbrev=0', '--match', 'v*').trim(), was = last ? ver(git('show', last + ':phone/AndroidManifest.xml')) : ['', 0];
check(name === was[0] ? num === was[1] : num > was[1], '每发布一次，代号都更大', num + (last ? '，' + last + ' 是 ' + was[1] : '，这里没有标签，发布时再比'));
/* 装着 1.8.0 pre1 的，是从代号倒推版本号：对不上的话，新版起不来、退回去以后，会一直问要不要更新 */
const [v1, v2, v3, v4] = (name + '.0').split('.').map(Number), code2 = v1 * 10000 + v2 * 100 + v3 * 10 + v4;
check(num === code2 || v3 > 9 || v4 > 9 || code2 <= was[1], '代号照着版本号写，旧版倒推得出来', num + (num === code2 ? '' : '，该是 ' + code2));
check([manifest, cm].every(m => m.includes('android:authorities="' + m.match(/package="([^"]+)"/)[1] + '.give"') && /android:name="com\.car\.talk\.link\.Give"[\s\S]{0,120}exported="false"/.test(m) && m.includes('REQUEST_INSTALL_PACKAGES')), '安装包和日志包只递给点名的软件');
const parts = all(/android:name="\.(\w+)"/g, manifest), perms = all(/uses-permission android:name="android\.permission\.(\w+)"/g, manifest);
check(parts.every(p => java[p]), '清单里的组件都有代码', parts.join(' '));
check(perms.includes('RECORD_AUDIO') && !perms.some(p => /LOCATION|CONTACTS|READ_PHONE|CALL|SMS|CAMERA|READ_EXTERNAL|MANAGE|QUERY_ALL/.test(p)), '没要用不着的权限', perms.join(' '));
check(/allowBackup="false"/.test(manifest), '配对钥匙不进系统备份');

console.log(bad ? bad + ' 项失败' : '全部通过');
process.exit(bad ? 1 : 0);
