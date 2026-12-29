#!/usr/bin/env python3
"""pack.py 的自检：上报的地址加密后打不打得开，许可证对不对。外壳的编号由 car/test/contract_test.js 查。python tools/pack_test.py"""
import base64, re, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
import pack
sys.stdout.reconfigure(encoding='utf-8')
bad = 0


def check(ok, what):
    global bad
    print('  ' + ('通过' if ok else '失败') + '  ' + what)
    if not ok: bad += 1


print('== 上报的地址和许可证怎么放进安装包')
secret, salt = bytes(range(256)) * 3, bytes(range(16))
box = pack.seal(secret, ('https://box.example/\n' + '凭证:abc_-=:' * 9).encode(), salt)
check(base64.b64encode(box).decode() in (HERE / '../car/test/TellCheck.java').read_text('utf-8'), '加密的写法和软件里解的是同一套（TellCheck 里那一份）')
check(pack.unseal(secret, box).endswith('凭证:abc_-=:'.encode()) and pack.unseal(secret + b'x', box) is None and pack.seal(secret, b'a') != pack.seal(secret, b'a'), '打得开，密钥不对打不开，每次加密都不一样')

with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    ks, pem, cert = t / 'a.jks', t / 'a.pem', bytes(range(99, 220)) * 7
    ks.write_bytes(secret)
    pem.write_text('Alias name: x\n-----BEGIN CERTIFICATE-----\n' + base64.encodebytes(cert).decode() + '-----END CERTIFICATE-----\n')
    (t / 'tell.txt').write_text('# 说明\nuntil 2030-01-01\n' + base64.b64encode(box).decode() + '\n', 'utf-8')
    check(pack.unseal(cert, pack.tell(t / 'tell.txt', ks, pem)) == pack.unseal(secret, box), '放进安装包的那一份，用证书打得开')
    ks.write_bytes(b'other')
    check(pack.tell(t / 'tell.txt', ks, pem) is None and pack.tell(t / 'none.txt', ks, pem) is None, '用别的密钥打包：没有这一份，照样能打包')

a, b, n = ((HERE / '..' / x).read_text('utf-8') for x in ('LICENSE', 'LICENSE-MIT', 'car/assets/ui/credit.js'))
check(a.startswith('# PolyForm Noncommercial License 1.0.0\n') and 'Required Notice: Copyright 2026 ' + re.search("name: '([^']+)'", n).group(1) in a, '声明里说不能商用，许可证也是这样写的')
check('car-outward-speaker contributors' in b and b.startswith('MIT License'), '原项目的 MIT 许可证还在')

f = HERE / '../shared/tell.txt'
if f.is_file():
    import datetime
    day = datetime.date.fromisoformat(re.search(r'until (\S+)', f.read_text('utf-8')).group(1))
    check((day - datetime.date.today()).days > 60, '上报的凭证至少还能用两个月（到 %s）。快到期时要换一张' % day)
    ks = HERE / '../keys/tank400-sign.jks'
    if ks.is_file():
        s = pack.unseal(ks.read_bytes(), base64.b64decode([x for x in f.read_text('utf-8').split() if len(x) > 60][0]))
        check(s is not None and re.fullmatch(rb'https://\S+\n\S+:\S+:\S+', s) is not None, 'shared/tell.txt 用正式密钥打得开')
print('全部通过' if not bad else '%d 项失败' % bad)
sys.exit(1 if bad else 0)
