#!/usr/bin/env python3
"""画两个 App 的图标，写成安卓的矢量图，多大都清楚。用法: python tools/make-icon.py

车机端是夕阳下的一辆越野车，进气格栅是一段声波：车在说话。
手机端是夜里的一支话筒，话筒头就是一部手机，屏幕上是同一段声波：手机当话筒。
一个橙底深色车，一个深底橙手机，摆在一起也分得开；背后的山和软件自带的背景是一路的。

写出来的：两边 res/drawable 里的 ic_launcher_*.xml，说明里用的 docs/images/icon-*.svg。改完打开那两个 svg 就能看。
画布 108×108，桌面会把四周 18 裁掉，再裁成圆的、方的，所以要紧的都画在正中半径 36 的圆里。

桌面上的图标是系统从装着的安装包里取的。自己更新上来的没有经过系统安装，桌面上还是当初装的那一版的图标。
"""
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FULL = 'M0,0h108v108h-108z'


# ---------------------------------------------------------------- 图形

def f(x):
    s = ('%.2f' % x).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def poly(pts, r):
    """圆角多边形。r 是每个角的半径，一个数就是都一样"""
    n, out = len(pts), ''
    for i, p in enumerate(pts):
        u, v = [(q[0] - p[0], q[1] - p[1]) for q in (pts[i - 1], pts[(i + 1) % n])]
        a, b, rr = math.hypot(*u), math.hypot(*v), r[i] if isinstance(r, (list, tuple)) else r
        half = math.tan(math.acos(max(-1, min(1, (u[0] * v[0] + u[1] * v[1]) / a / b))) / 2)
        d = min(rr / half, a / 2, b / 2)
        out += '%s%s,%s' % ('L' if i else 'M', f(p[0] + u[0] / a * d), f(p[1] + u[1] / a * d))
        if d: out += 'A%s,%s 0 0,%d %s,%s' % (f(d * half), f(d * half), u[0] * v[1] < u[1] * v[0], f(p[0] + v[0] / b * d), f(p[1] + v[1] / b * d))
    return out + 'z'


def box(x, y, w, h, r): return poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], r)
def disc(x, y, r): return 'M%s,%sa%s,%s 0 1,0 %s,0a%s,%s 0 1,0 %s,0z' % tuple(map(f, (x - r, y, r, r, 2 * r, r, r, -2 * r)))


def wave(x, y, step, w):
    """声波，两个图标用同一段"""
    return ''.join(box(x + (i - 2) * step - w / 2, y - h / 2, w, h, w / 2) for i, h in enumerate((4.8, 9, 12.6, 9, 4.8)))


# 颜色写成 #RRGGBB，半透明的后面加 /0.3
def line(x1, y1, x2, y2, *stops): return dict(type='linear', startX=x1, startY=y1, endX=x2, endY=y2), stops
def down(y1, y2, *colors): return line(54, y1, 54, y2, *((i / (len(colors) - 1), c) for i, c in enumerate(colors)))
def round_(x, y, r, *stops): return dict(type='radial', centerX=x, centerY=y, gradientRadius=r), stops
def path(d, fill=None, stroke=None, width=0, squash=None): return dict(d=d, fill=fill, stroke=stroke, width=width, squash=squash)


def glow(x, y, r, color, a, mid=.4, squash=None):
    """中间亮、边上淡掉的一团。squash 压扁到几分之几，当地上的影子"""
    return path(disc(x, y, r), round_(x, y, r, (0, '%s/%s' % (color, a)), (mid, '%s/%s' % (color, a * .4)), (1, color + '/0')), squash=squash and (y, squash))


# ---------------------------------------------------------------- 画什么

FAR = 'M0,63L12,56L22,60L36,45L46,54L60,43L74,55L86,48L97,57L108,50V108H0z'
NEAR = 'M0,75L12,66L22,71L34,57L46,68L63,55L75,66L87,58L97,68L108,60V108H0z'
HILL = 'M0,81C18,76.5 36,74.2 54,74.2C72,74.2 90,76.5 108,81V108H0z'


def dusk():
    return [path(FULL, down(14, 94, '#FFA14B', '#FF7822', '#E5460C')), path(FULL, round_(54, 42, 42, (0, '#FFECCB/0.85'), (.4, '#FFCF98/0.42'), (1, '#FFC48A/0'))),
            path(FAR, '#FF7A28/0.45'), path(NEAR, down(54, 90, '#EF5C13/0.88', '#DE470C/0.95')), path(HILL, down(74, 94, '#C53A08', '#972804'))]


def night():
    return [path(FULL, down(14, 94, '#4A5765', '#262D35', '#12161A')), path(FULL, round_(54, 40, 44, (0, '#C6D5E4/0.42'), (.45, '#93A7BC/0.17'), (1, '#8FA3B8/0'))),
            path(FAR, '#4B5865/0.34'), path(NEAR, down(54, 90, '#2A323B/0.92', '#1D242A/0.95')), path(HILL, down(74, 94, '#191E24', '#0D1013'))]


def car(cy=53.4, s=.97):
    """方头方脑的越野车正脸。坐标从车的正中算起，左右对称的只写一边"""
    x, y = lambda v: 54 + v * s, lambda v: cy + v * s
    shape = lambda pts, r: poly([(x(a), y(b)) for a, b in pts], [v * s for v in (r if isinstance(r, tuple) else (r,) * len(pts))])
    both = lambda pts, r: shape(pts, r) + shape([(-a, b) for a, b in pts][::-1], r[::-1] if isinstance(r, tuple) else r)
    return [
        glow(54, y(23.2), 33, '#2A0A00', .8, .6, .08),
        path(both([(-25, 15.5), (-15.6, 15.5), (-15.6, 23), (-25, 23)], (0, 0, 2, 2)), '#0A0C0E'),                                                # 轮胎
        path(shape([(-12.8, -22.8), (12.8, -22.8), (12.8, -21.1), (-12.8, -21.1)], .85) + both([(-10.5, -21.7), (-8.7, -21.7), (-8.7, -18.8), (-10.5, -18.8)], 0), '#1B2025'),     # 行李架
        path(both([(-16.6, -7.4), (-18.6, -9.2), (-18.6, -12.8), (-23.4, -12.8), (-23.4, -9.2), (-21.6, -7.4)], (0, .6, 1.3, 1.3, 1.2, .5)), '#29313A'),                           # 后视镜
        path(shape([(-15.2, -19.3), (15.2, -19.3), (18.2, -7), (-18.2, -7)], (2.8, 2.8, 0, 0)), down(y(-19), y(-6), '#46525E', '#2A3138')),        # 车顶和窗框，顶上有一道夕阳
        path(shape([(-12.6, -19.3), (12.6, -19.3), (12.6, -18.5), (-12.6, -18.5)], 0), line(x(-12.6), 30, x(12.6), 30, (0, '#FFD3A0/0'), (.3, '#FFD3A0/0.75'), (.7, '#FFD3A0/0.75'), (1, '#FFD3A0/0'))),
        path(shape([(-12.8, -16.6), (12.8, -16.6), (14.8, -8.9), (-14.8, -8.9)], (1.4, 1.4, .9, .9)), down(y(-16.6), y(-8.9), '#FFE3BE', '#FF9246')),      # 车窗，透出后面的天
        path(shape([(-7, -16.6), (-1.6, -16.6), (-5.1, -8.9), (-11, -8.9)], 0), '#FFFFFF/0.3'),
        path(both([(-24.2, 1.6), (-27.2, 3.6), (-27.2, 14), (-24.8, 17), (-14, 17), (-14, 9)], (0, 1.6, 1.6, 1.2, 0, 0)), down(y(1), y(17), '#20272D', '#0F1214')),                # 轮眉
        path(shape([(-24.4, -4.4), (24.4, -4.4), (25.4, -.6), (25.4, 10.8), (-25.4, 10.8), (-25.4, -.6)], (.6, .6, 1.4, 0, 0, 1.4)), down(y(-4.4), y(10), '#323B44', '#1C2126')),  # 车头
        path(shape([(-19.6, -7.8), (19.6, -7.8), (24.4, -4.3), (-24.4, -4.3)], (1.4, 1.4, 0, 0)), down(y(-7.8), y(-4.3), '#667380', '#434E59')),   # 引擎盖，中间鼓起一块
        path(shape([(-9, -7.8), (9, -7.8), (11.6, -4.3), (-11.6, -4.3)], 0), '#FFFFFF/0.08'),
        path(shape([(-24.6, 11.2), (24.6, 11.2), (24.6, 14.2), (21.6, 17.4), (-21.6, 17.4), (-24.6, 14.2)], (0, 0, 1, 1, 1, 1)), down(y(11), y(17), '#2B333A', '#1B2025')),        # 保险杠、护板、拖车钩
        path(shape([(-25.4, 10.5), (25.4, 10.5), (25.4, 11.3), (-25.4, 11.3)], 0), '#0A0C0E'),
        path(shape([(-8.6, 13.2), (8.6, 13.2), (6.9, 17.4), (-6.9, 17.4)], (.8, .8, 0, 0)), down(y(13), y(17.4), '#A3AFBB', '#6C7884')),
        path(both([(-13.4, 13.1), (-11.4, 13.1), (-11.4, 15.5), (-13.4, 15.5)], .9), '#FF6A13'),
        path(shape([(-11.4, -3), (11.4, -3), (10.9, 9.2), (-10.9, 9.2)], 1.8), '#0B0D10/0.62'),                                                    # 格栅
        glow(x(-17), y(3.1), 9.5 * s, '#FFDDA8', .42), glow(x(17), y(3.1), 9.5 * s, '#FFDDA8', .42),                                               # 大灯和转向灯
        path(both([(-20.9, 0), (-13.8, 0), (-12.9, 6.2), (-20.9, 6.2)], (.7, 1.1, 1.1, .7)), down(y(0), y(6.2), '#FFFFFF', '#FFE3B5')),
        path(both([(-23.4, 0), (-21.8, 0), (-21.8, 6.2), (-23.4, 6.2)], (.7, .3, .3, .7)), '#FF8A2B'),
        path(wave(54, y(3.1), 3.85 * s, 2.45 * s), '#FFFFFF'),
    ]


def mic(cy=52.9, s=.97):
    x, y = lambda v: 54 + v * s, lambda v: cy + v * s
    phone, slot, bars = box(x(-11), y(-24), 22 * s, 37 * s, 5.8 * s), box(x(-2.8), y(-21), 5.6 * s, 1.6 * s, .8 * s), wave(54, y(-4.8), 3.6 * s, 2.3 * s)
    stand = 'M%s,%sv%sa%s,%s 0 0,0 %s,0v%sM54,%sv%sM%s,%sh%s' % tuple(map(f, (x(-17.4), y(-3), 3.2 * s, 17.4 * s, 17.4 * s, 34.8 * s, -3.2 * s, y(17.6), 5 * s, x(-8), y(22.8), 16 * s)))
    full = [glow(54, y(24.6), 22, '#000000', .85, .6, .1), path(stand, stroke=down(48, 78, '#FFFFFF', '#C3CCD6'), width=3.9 * s),
            path(phone, line(44, 30, 66, 68, (0, '#FFA65A'), (.5, '#FF7420'), (1, '#EA480A'))),
            path(box(x(-10.55), y(-23.55), 21.1 * s, 36.1 * s, 5.35 * s), stroke=line(43, 30, 64, 62, (0, '#FFFFFF/0.7'), (.55, '#FFFFFF/0.1'), (1, '#FFFFFF/0')), width=.9),
            path(bars, '#FFFFFF'), path(slot, '#FFFFFF/0.92')]
    # 安卓 13 起，桌面可以把图标都换成一种颜色：只要一个剪影，声波和听筒镂空
    return full, [path(phone + bars + slot, '#000000'), path(stand, stroke='#000000', width=3.9 * s)]


# ---------------------------------------------------------------- 写出来

def split(c): h, _, a = c.partition('/'); return h, float(a or 1)


def android(layers):
    def paint(name, p):
        if isinstance(p, str): h, a = split(p); return ' android:%s="#%02X%s"' % (name, round(a * 255), h[1:]), ''
        stops = ''.join('\n                <item android:offset="%s" android:color="#%02X%s" />' % (f(o), round(split(c)[1] * 255), c[1:7]) for o, c in p[1])
        g = ''.join(' android:%s="%s"' % (k, v if k == 'type' else f(v)) for k, v in p[0].items())
        return '', '\n        <aapt:attr name="android:%s">\n            <gradient%s>%s\n            </gradient>\n        </aapt:attr>' % (name, g, stops)
    out = ''
    for p in layers:
        a, b = paint('strokeColor' if p['stroke'] else 'fillColor', p['stroke'] or p['fill'])
        if p['stroke']: a += ' android:strokeWidth="%s" android:strokeLineCap="round" android:strokeLineJoin="round"' % f(p['width'])
        elif p['fill'] == '#000000': a += ' android:fillType="evenOdd"'
        t = '    <path%s android:pathData="%s"%s' % (a, p['d'], '>%s\n    </path>\n' % b if b else ' />\n')
        out += '    <group android:pivotY="%s" android:scaleY="%s">\n%s    </group>\n' % (f(p['squash'][0]), f(p['squash'][1]), t) if p['squash'] else t
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- tools/make-icon.py 画的，别直接改 -->\n<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"\n'
            '    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n%s</vector>\n' % out)


def svg(layers):
    defs, body = [], []
    def paint(name, p):
        if isinstance(p, str): h, a = split(p); return ' %s="%s"%s' % (name, h, '' if a == 1 else ' %s-opacity="%s"' % (name, f(a)))
        k = p[0]; tag = k['type'] + 'Gradient'
        at = 'x1="%s" y1="%s" x2="%s" y2="%s"' % tuple(f(k[i]) for i in ('startX', 'startY', 'endX', 'endY')) if k['type'] == 'linear' else 'cx="%s" cy="%s" r="%s"' % tuple(f(k[i]) for i in ('centerX', 'centerY', 'gradientRadius'))
        defs.append('<%s id="g%d" gradientUnits="userSpaceOnUse" %s>%s</%s>' % (tag, len(defs), at, ''.join('<stop offset="%s" stop-color="%s" stop-opacity="%s"/>' % (f(o), split(c)[0], f(split(c)[1])) for o, c in p[1]), tag))
        return ' %s="url(#g%d)"' % (name, len(defs) - 1)
    for p in layers:
        a = ' fill="none"%s stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"' % (paint('stroke', p['stroke']), f(p['width'])) if p['stroke'] else paint('fill', p['fill'])
        if p['squash']: a += ' transform="translate(0 %s) scale(1 %s)"' % (f(p['squash'][0] * (1 - p['squash'][1])), f(p['squash'][1]))
        body.append('<path%s d="%s"/>' % (a, p['d']))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="216" height="216"><defs><clipPath id="c"><rect x="18" y="18" width="72" height="72" rx="16.5"/></clipPath>%s</defs>\n<g clip-path="url(#c)">\n%s\n</g></svg>\n'
            % (''.join(defs), '\n'.join(body)))


def write(name, text): (ROOT / name).write_bytes(text.encode()); print('%6d  %s' % (len(text.encode()), name))


if __name__ == '__main__':
    (front, mono), res = mic(), '%s/res/drawable/ic_launcher_%s.xml'
    write(res % ('car', 'background'), android(dusk())); write(res % ('car', 'foreground'), android(car())); write('docs/images/icon-car.svg', svg(dusk() + car()))
    write(res % ('phone', 'background'), android(night())); write(res % ('phone', 'foreground'), android(front)); write(res % ('phone', 'mono'), android(mono)); write('docs/images/icon-phone.svg', svg(night() + front))
