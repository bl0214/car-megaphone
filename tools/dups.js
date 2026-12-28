/*
 * 一个页面里的几个脚本共用一个全局。动作、函数重了名，后一个悄悄顶掉前一个，不报错：
 * 1.8.1 就差点让「上报问题」顶掉「点一下就播行车语」。两边的 contract_test.js 都会用它查。
 */
/** 跳过字符串、注释、正则，只留下代码的骨架，长度不变 */
function bones(s) {
  let r = '', i = 0;
  while (i < s.length) {
    const c = s[i];
    let j = i + 1;
    if (s.startsWith('//', i)) j = (s.indexOf('\n', i) + 1 || s.length + 1) - 1;
    else if (s.startsWith('/*', i)) j = s.indexOf('*/', i) + 2;
    else if (c === '\'' || c === '"' || c === '`') { while (s[j] !== c) j += s[j] === '\\' ? 2 : 1; j++; }
    else if (c === '/' && /(^|[(,=:[!&|?{};+\n]|return)$/.test(r.replace(/ +$/, '').slice(-8))) {
      for (let set = false; set || s[j] !== '/'; j++) { if (s[j] === '\\') j++; else if (s[j] === '[') set = true; else if (s[j] === ']') set = false; }
      j++;
    } else { r += c; i = j; continue; }
    r += s.slice(i, j).replace(/[^\n]/g, '~');
    i = j;
  }
  return r;
}
/** @param files {名字: 代码}  @return 重名的，写成「Do.say」「函数 say」 */
module.exports = files => {
  const bad = [], names = {};
  Object.keys(files).forEach(f => {
    const b = bones(files[f]);
    b.replace(/^function (\w+)/gm, (m, n) => { if (names['f ' + n]) bad.push('函数 ' + n); names['f ' + n] = 1; return m; });
    b.replace(/^var (\w+) = \{/gm, (m, obj, at) => {
      let deep = 0, fresh = true;
      const seen = {};
      for (let i = at + m.length - 1; ; i++) {
        const c = b[i];
        if ('([{'.includes(c)) { deep++; fresh = deep === 1; continue; }
        if (')]}'.includes(c)) { if (!--deep) break; continue; }
        if (deep !== 1) continue;
        if (c === ',') { fresh = true; continue; }
        const k = fresh && /^(\w+|~+)\s*:/.exec(b.slice(i, i + 60));
        if (k) { const key = files[f].slice(i, i + k[1].length).replace(/^['"]|['"]$/g, ''); if (seen[key]) bad.push(obj + '.' + key); seen[key] = 1; }
        if (/\S/.test(c) && c !== '~') fresh = false;
        else if (k) fresh = false;
      }
      return m;
    });
  });
  return bad;
};
