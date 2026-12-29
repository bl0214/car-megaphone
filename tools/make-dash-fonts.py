"""生成「声浪」仪表用的几个字体，只留数字、字母和用得到的字，存到 car/assets/ui/dash/。
用法: python make-dash-fonts.py <放着原字体的目录>   要先装 fonttools 和 brotli
原字体在 github.com/google/fonts 的 ofl/ 下面，都是 SIL OFL 1.1，都没有保留字体名。
"""
import pathlib, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).resolve().parent.parent / 'car/assets/ui/dash'
ASCII = ''.join(map(chr, range(0x20, 0x7F))) + '×°·'
# 国风那套仪表上写的字
BRUSH = '0123456789.:-空挡转速时千米公里每分油门刹车涡轮增压进气峰值里程极用零百加弹射断换声浪山河万里云启动熄火静一二三四五六七八九十'
FONTS = [  # 存成什么名字, 原文件, 可变字体固定在哪, 留哪些字
    ('Oxanium', 'Oxanium_wght.ttf', {'wght': 650}, ASCII),
    ('Chakra', 'ChakraPetch-SemiBold.ttf', None, ASCII),
    ('Fredoka', 'Fredoka_wdth_wght.ttf', {'wght': 600, 'wdth': 100}, ASCII),
    ('Gotisch', 'GrenzeGotisch_wght.ttf', {'wght': 600}, ASCII),
    ('Cinzel', 'Cinzel_wght.ttf', {'wght': 600}, ASCII),
    ('Mono', 'JetBrainsMono_wght.ttf', {'wght': 650}, ASCII),
    ('Saira', 'Saira-Italic_wdth_wght.ttf', {'wght': 700, 'wdth': 100}, ASCII),
    ('Brush', 'MaShanZheng-Regular.ttf', None, BRUSH),
]
for name, file, at, text in FONTS:
    font = TTFont(src / file, recalcTimestamp=False)
    if at: font = instancer.instantiateVariableFont(font, at)
    o = subset.Options()
    o.flavor, o.layout_features, o.hinting, o.notdef_outline = 'woff2', ['kern', 'tnum'], False, True
    s = subset.Subsetter(o)
    s.populate(text=text)
    s.subset(font)
    font.flavor = 'woff2'
    font.save(out / (name + '.woff2'))
    print(name, len(font.getBestCmap()), '字', (out / (name + '.woff2')).stat().st_size // 1024, 'KB')
