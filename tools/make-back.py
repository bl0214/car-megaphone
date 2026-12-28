#!/usr/bin/env python3
"""画两个 App 自带的背景：雾里的山脊，一张夜里，一张清晨。全是算出来的，没有用别人的图。

  pip install numpy numba pillow
  python tools/make-back.py              四张都画，放进两边的 assets/ui，一张大约半分钟
  python tools/make-back.py 0.4 试画     先画小图看看，放进「试画」目录；后面再写 dark 或 light，只画那一种

山是一张算出来的高低图，沿着每个像素的视线走过去，碰到哪里就按那里的坡向、阳光、远近和雾上色。
"""
import math, sys, time
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
TAB = np.random.default_rng(400).random((256, 256))


@njit(fastmath=True, cache=True)
def noise(x, y, tab):
    """平滑的随机起伏，连同两个方向的坡度"""
    fx, fy = math.floor(x), math.floor(y)
    ix, iy, x, y = int(fx), int(fy), x - fx, y - fy
    u, v = x * x * x * (x * (x * 6 - 15) + 10), y * y * y * (y * (y * 6 - 15) + 10)
    du, dv = 30 * x * x * (x * (x - 2) + 1), 30 * y * y * (y * (y - 2) + 1)
    a, b = tab[iy & 255, ix & 255], tab[iy & 255, ix + 1 & 255]
    c, d = tab[iy + 1 & 255, ix & 255], tab[iy + 1 & 255, ix + 1 & 255]
    k = a - b - c + d
    return a + (b - a) * u + (c - a) * v + k * u * v, du * (b - a + k * v), dv * (c - a + k * u)


@njit(fastmath=True, cache=True)
def height(x, y, n, tab, at):
    """山有多高。越陡的地方细节越少，像被水冲过：沟是沟，脊是脊。近处留一条河谷，远处慢慢抬起来。
    at：取这片山的哪一块（两个数）、河谷多宽、往远处张开多少、山多高"""
    px, py, a, b, dx, dy = x * 0.0011 + at[0], y * 0.0011 + at[1], 0.0, 1.0, 0.0, 0.0
    for _ in range(n):
        v, gx, gy = noise(px, py, tab)
        dx += gx; dy += gy
        a += b * v / (1 + dx * dx + dy * dy)
        b *= 0.49
        px, py = (0.8 * px - 0.6 * py) * 2.02, (0.6 * px + 0.8 * py) * 2.02
    side = min(1.0, abs(x + 160 * math.sin(y * 0.0011)) / (at[2] + y * at[3]))
    return at[4] * a * (0.16 + 0.84 * side * side * (3 - 2 * side)) + max(0.0, y - 1500) * 0.035


@njit(parallel=True, fastmath=True, cache=True)
def render(w, h, f, hx, hy, eye, yaw, sun, tab, look, at):
    """look：雾的浓淡、雾面高度、光晕收得多紧，山体、受光、天光的颜色，天空从上到下三段和光晕的颜色，光晕多亮。见下面的 LOOKS"""
    out = np.zeros((h, w, 4))                    # 第四个：是不是天空
    fog, low, tight, rock, lit, sky = look[0, 0], look[0, 1], look[0, 2], look[1], look[2], look[3]
    top, mid, hor, glow = look[4], look[5], look[6], look[7]
    halo = look[8, 0]
    cy, sy = math.cos(yaw), math.sin(yaw)
    for j in prange(h):
        for i in range(w):
            u, v = (i - hx) / f, (hy - j) / f
            k = 1 / math.sqrt(1 + u * u + v * v)
            rx, ry, rz = (u * cy + sy) * k, (cy - u * sy) * k, v * k      # 右、前、上
            s = max(0.0, rx * sun[0] + ry * sun[1] + rz * sun[2])
            # 天空
            t = max(0.0, rz)
            a, b = min(1.0, t / 0.16), min(1.0, max(0.0, t - 0.10) / 0.42)
            a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
            g = halo * (0.55 * s ** tight + 0.45 * s ** (tight * 8))
            cr, cg, cb = [(hor[c] * (1 - a) + mid[c] * a) * (1 - b) + top[c] * b + glow[c] * g for c in range(3)]
            sr, sg, sb = cr, cg, cb
            # 一步步走，碰到山为止
            d, dd, hit = 60.0, 0.0, False
            while d < 26000:
                z = eye + rz * d - height(rx * d, ry * d, 7, tab, at)
                if z < 0.0012 * d: hit = True; break
                if rz > 0 and eye + rz * d > 1500: break
                dd = max(0.28 * z, 0.0016 * d); d += dd
            if hit:
                lo, hi = d - dd, d
                for _ in range(8):
                    m = (lo + hi) / 2
                    if eye + rz * m - height(rx * m, ry * m, 11, tab, at) < 0: hi = m
                    else: lo = m
                d = hi; x, y, z = rx * d, ry * d, eye + rz * d
                e = max(0.7, d / f * 0.8)
                q = height(x, y, 13, tab, at)
                nx, ny = (q - height(x + e, y, 13, tab, at)) / e, (q - height(x, y + e, 13, tab, at)) / e
                n = 1 / math.sqrt(nx * nx + ny * ny + 1); nx *= n; ny *= n
                sun_ = max(0.0, nx * sun[0] + ny * sun[1] + n * sun[2])
                if sun_ > 0:                                             # 被前面的山挡住了没有
                    m = 12.0
                    for _ in range(26):
                        c = z + sun[2] * m - height(x + sun[0] * m, y + sun[1] * m, 6, tab, at) + 4
                        sun_ *= min(1.0, max(0.0, 0.5 + c / (0.06 * m)))
                        if sun_ < 0.01: break
                        m *= 1.28
                amb = 0.45 + 0.55 * n
                tone = 0.86 + 0.28 * noise(x * 0.02, y * 0.02, tab)[0]
                cr, cg, cb = [rock[c] * tone * (sky[c] * amb + lit[c] * sun_) for c in range(3)]
                # 远了发白，低处积着雾
                m = max(-40.0, z - low)
                air = 1 - math.exp(-((d * fog) ** 1.25))
                lie = math.exp(-max(0.0, m) / 75) * (1 - math.exp(-d / 2600))
                wisp = 0.72 + 0.56 * noise(x * 0.0021 + 7, y * 0.0009 + 3, tab)[0]
                a = 1 - (1 - air) * (1 - min(0.94, lie * wisp))
                g = halo * 0.40 * s ** 8
                b = min(1.0, max(0.0, d - 5000) / 15000)
                cr, cg, cb = [(cr, cg, cb)[c] * (1 - a) + a * ((hor[c] + glow[c] * g) * (1 - b * 0.5) + (sr, sg, sb)[c] * b * 0.5) for c in range(3)]
            out[j, i, 0], out[j, i, 1], out[j, i, 2], out[j, i, 3] = cr, cg, cb, 0.0 if hit else 1.0
    return out


def rgb(s): return [((int(s[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)]


def look(fog, low, tight, rock, lit, sky, top, mid, hor, glow, halo):
    return np.array([[fog, low, tight], rgb(rock), lit, sky, rgb(top), rgb(mid), rgb(hor), rgb(glow), [halo, 0, 0]], dtype=float)


# 第二个是光从哪边来：右、前、上。清晨的太阳在画面左边外头；夜里没写，看月光从哪里透出来（FRAMES）。
# 不画月亮：它在半透明的面板底下就是一个灰点，像多出来的按钮
LOOKS = {
    'dark': (look(1 / 13000, 200, 26, '#2b323b', (0.42, 0.52, 0.70), (0.10, 0.135, 0.20), '#04070c', '#0c1520', '#2c4056', '#a9c0d8', 0.70), None),
    'light': (look(1 / 8000, 230, 6, '#86919c', (1.30, 1.18, 1.04), (0.58, 0.66, 0.76), '#a9bac9', '#cbd7e0', '#f0ede9', '#fff1dc', 0.30), (-0.50, 0.74, 0.26)),
}
# 取哪一块山、河谷多宽、往远处张开多少、山多高
AT = (124.7, 155.3, 900.0, 0.30, 900.0)
# 车机的窗口横着，手机竖着，两张是同一个地方：多大、镜头多长、地平线中点放在哪、往右偏多少、月光从画面哪里透出来
FRAMES = {'car': (2736, 1080, 0.62, (0.52, 0.52), 0.0, (0.50, 0.36)), 'phone': (1080, 2400, 1.9, (0.50, 0.45), 0.24, (0.30, 0.36))}


def paint(who, tone, scale, to):
    w, h, f, (hx, hy), yaw, moon = FRAMES[who]
    lk, sun = LOOKS[tone]
    if not sun:
        u, v = (moon[0] - hx) / f, (hy - moon[1]) * h / (f * w)
        sun = u * math.cos(yaw) + math.sin(yaw), math.cos(yaw) - u * math.sin(yaw), v
    w, h, ss = round(w * scale), round(h * scale), 2
    img = render(w * ss, h * ss, f * w * ss, hx * w * ss, hy * h * ss, 330.0, yaw, np.array(sun) / np.linalg.norm(sun), TAB, lk, np.array(AT))
    img = img.reshape(h, ss, w, ss, 4).mean((1, 3))
    img, air = img[..., :3], img[..., 3]
    rng = np.random.default_rng(7)
    if tone == 'dark':                                 # 几颗很淡的星，只在天空上半截
        for _ in range(round(w * h / 9000)):
            x, y = rng.integers(0, w), int(rng.random() ** 1.6 * h * 0.34)
            if air[y, x] == 1 and img[y, x].max() < 0.05: img[y, x] += rng.random() ** 3 * 0.22
    img = np.clip(img, 0, 1) ** (1 / 2.2)
    img = img + (rng.random(img.shape[:2])[..., None] - 0.5) * 2.2 / 255           # 一点颗粒，渐变才不会一道一道的
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    out = (Path(to) if to else ROOT / who / 'assets' / 'ui') / ('%sback-%s.webp' % (who + '-' if to else '', tone))
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, quality=90, method=6, use_sharp_yuv=True)          # 夜里大片渐变，压狠了会一块一块的
    return out


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    scale, to = float(sys.argv[1]) if len(sys.argv) > 1 else 1, sys.argv[2] if len(sys.argv) > 2 else ''
    for who in FRAMES:
        for tone in sys.argv[3:4] or LOOKS:
            t = time.time()
            p = paint(who, tone, scale, to)
            print('%s  %d KB  %.0f 秒' % (p, p.stat().st_size // 1024, time.time() - t))
