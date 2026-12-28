"""打包的最后一步：把 classes.dex 放进 aapt2 出的包里，再写进外壳的编号。两个 build-*.sh 都用它。

用法: python -I tools/pack.py <aapt2 出的.apk> <classes.dex> <AndroidManifest.xml> <输出.apk>

外壳的编号（assets/shell）决定用户那边怎么更新：
  和装着的那一版一样 → 软件自己换上，不经过系统安装器；
  不一样 → 只能走系统安装器，要用户点。
清单里除了版本号、注释和开机广播的先后（android:priority），改了任何一个字编号都会变，因为系统只认装着的那份清单。
开机广播的先后不算：旧外壳照样跑得了新版，只是开机时还按老次序轮到它，重新安装一次才会提前。
外壳那几个类（shared/…/link 里的 Shell、Runs、Again）改得和旧版对不上时，把 PROTOCOL 加一。
"""
import hashlib
import re
import sys
import zipfile

PROTOCOL = 1


def shell(manifest):
    s = re.sub(r'<!--.*?-->', '', manifest, flags=re.S)
    s = re.sub(r'\sandroid:(versionCode|versionName|priority)="[^"]*"', '', s)
    s = re.sub(r'\s+', ' ', s).replace(' >', '>').replace(' />', '/>').replace('> <', '><').strip()
    return hashlib.sha256(('%d\n%s' % (PROTOCOL, s)).encode()).hexdigest()[:16]


def main():
    base, dex, manifest, out = sys.argv[1:5]
    sys.stdout.reconfigure(encoding='utf-8')        # GitHub 上是英文 Windows，默认的编码写不出中文
    with open(manifest, encoding='utf-8') as f:
        mark = shell(f.read())
    # 重新写一遍 zip（而不是往里追加），避免 zipalign 报 header mismatch
    with zipfile.ZipFile(base) as a, zipfile.ZipFile(out, 'w') as b:
        for i in a.infolist():
            b.writestr(i, a.read(i.filename))
        b.write(dex, 'classes.dex', zipfile.ZIP_DEFLATED)
        b.writestr('assets/shell', mark)
    print('外壳 ' + mark)


if __name__ == '__main__':
    main()
