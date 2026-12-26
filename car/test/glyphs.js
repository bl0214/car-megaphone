const fs = require('fs');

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
module.exports = glyphs;
