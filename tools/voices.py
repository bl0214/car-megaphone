"""做音色包。用法: python tools/voices.py <src.json>
src.json: {音色编号: {句编号: [wav, 文字]}}，相对路径从 src.json 所在目录算。
写 car/assets/voices/<编号>.zip（打包时进安装包），大小写回 car、phone 的 assets/voices.json；名字、地方、男女从那份清单里读。
需要 numpy、soundfile；音频不是 24 kHz 时还要 soxr 重采样。"""
import io, json, os, sys, zipfile
import numpy as np, soundfile as sf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(p): return json.load(open(p, encoding='utf-8'))


def tidy(p):
    """剪掉头尾静音，调到一样响，只压尖的地方；统一成 24 kHz 单声道（非 24 kHz 才用到 soxr）"""
    x, r = sf.read(p, dtype='float32')
    if x.ndim > 1: x = x.mean(1)
    if r != 24000:
        import soxr
        x = soxr.resample(x, r, 24000).astype('float32'); r = 24000
    w = r // 100; e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); on = np.nonzero(e > max(.004, e.max() * .03))[0]
    if not len(on): sys.exit('没有声音: ' + p)
    x = x[max(0, on[0] - r // 25):on[-1] + r // 8].copy()
    n = r // 200; x[:n] *= np.linspace(0, 1, n); x[-n:] *= np.linspace(1, 0, n)
    x *= .11 / np.sqrt(np.mean(e[on] ** 2)); a = np.abs(x)
    if a.max() > .92: x = np.where(a > .7, np.sign(x) * (.7 + .22 * np.tanh((a - .7) / .22)), x)
    return x.astype('float32'), r


at = os.path.dirname(os.path.abspath(sys.argv[1])); src = load(sys.argv[1])
ids = [o['id'] for o in load(os.path.join(ROOT, 'car/assets/say/index.json'))]
book = load(os.path.join(ROOT, 'car/assets/voices.json'))
os.makedirs(os.path.join(ROOT, 'car/assets/voices'), exist_ok=True)
assert {v['id'] for v in book['list']} == set(src), '清单和 src.json 的音色对不上'
for v in book['list']:
    c = src[v['id']]; assert set(c) == set(ids), (v['id'], set(ids) ^ set(c))
    head = {k: v[k] for k in ('id', 'name', 'place', 'who', 'sex', 'rev')}; head['say'] = {i: c[i][1] for i in ids}
    to = os.path.join(ROOT, 'car/assets/voices', v['id'] + '.zip')
    with zipfile.ZipFile(to + '.part', 'w', zipfile.ZIP_STORED) as z:
        z.writestr('voice.json', json.dumps(head, ensure_ascii=False).encode('utf-8'))
        for i in ids:
            x, r = tidy(os.path.join(at, c[i][0])); b = io.BytesIO()
            sf.write(b, x, r, format='OGG', subtype='VORBIS', compression_level=.8)
            z.writestr(i + '.ogg', b.getvalue())
    os.replace(to + '.part', to); v['size'] = os.path.getsize(to); print(v['id'], v['size'], flush=True)
for p in ('car/assets/voices.json', 'phone/assets/voices.json'):
    open(os.path.join(ROOT, p), 'w', encoding='utf-8', newline='\n').write(json.dumps(book, ensure_ascii=False) + '\n')
