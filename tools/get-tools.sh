#!/usr/bin/env bash
# 备齐打包和测试要用的东西，下到 tools/.cache/（不入库），版本和哈希都固定。在 Windows 的 Git Bash 里跑：
#   export $(bash tools/get-tools.sh)            # 全要：BT JAR JAR34 JSON CHROME 就都设好了
#   export $(bash tools/get-tools.sh jar28)      # 只要其中几样：jar28 jar34 json bt chrome
# 另外要自己装：JDK 17（设好 JAVA_HOME）、Node 20 以上、Python 3
set -Eeuo pipefail
trap 'echo "::error::get-tools.sh 第 $LINENO 行出错：$BASH_COMMAND" >&2' ERR
D="$(cd "$(dirname "$0")" && pwd)/.cache"; mkdir -p "$D"

need() {   # 目录 SHA-256 网址 [只解开哪些文件…]
  [ -f "$D/$1/.ok" ] && return
  echo "下载 $1" >&2
  curl -fsSL --retry 3 -o "$D/$1.zip" "$3"
  echo "$2 *$D/$1.zip" | sha256sum -c - >&2
  rm -rf "${D:?}/$1"; mkdir "$D/$1"
  # 新一些的 Git Bash 不带 unzip，用 Python 解
  python -I -c "
import sys, zipfile, fnmatch
src, out, want = sys.argv[1], sys.argv[2], sys.argv[3:]
with zipfile.ZipFile(src) as z:
    z.extractall(out, [n for n in z.namelist() if not want or any(fnmatch.fnmatch(n, w) for w in want)])
" "$(cygpath -m "$D/$1.zip")" "$(cygpath -m "$D/$1")" "${@:4}"
  rm "$D/$1.zip"; touch "$D/$1/.ok"
}
say() { echo "$1=$(cygpath -m "$D/$2")"; }

SDK=https://dl.google.com/android/repository
[ $# -gt 0 ] || set -- jar28 jar34 json bt chrome
for x in "$@"; do
  case $x in
    jar28)  need android-28 8452dbbf9668a428abb243c4f02a943b7aa83af3cca627629a15c4c09f28e7bd $SDK/platform-28_r06.zip '*/android.jar'
            say JAR android-28/android-9/android.jar;;
    jar34)  need android-34 16fdb74c55e59ae3ef52def135aec713508467bd56d7dabcd8c9be31fa8b20f3 $SDK/platform-34-ext7_r03.zip '*/android.jar'
            say JAR34 android-34/android-34/android.jar;;
    json)   # android.jar 里的 org.json 是空壳，在电脑上跑测试要这份从安卓源码抽出来的
            need android-json dfb7bae2f404cfe0b72b4d23944698cb716b7665171812a0a4d0f5926c0fac79 \
              https://repo1.maven.org/maven2/com/vaadin/external/google/android-json/0.0.20131108.vaadin1/android-json-0.0.20131108.vaadin1.jar 'org/*'
            say JSON android-json;;
    bt)     need build-tools-34 9be665ad74ef22bf0e489b37db465074484df79b95f26d759945d5c25a47b326 $SDK/build-tools_r34-windows.zip \
              '*/aapt2.exe' '*/zipalign.exe' '*/libwinpthread-1.dll' '*/lib/d8.jar' '*/lib/apksigner.jar'
            say BT build-tools-34/android-14;;
    chrome) # 66.0.3359.0，和车机 WebView 同一版
            need chromium-66 d1bb728118c12ea436d8ea07dba980789e7d860aa664dd1fad78bc20e8d9391c https://commondatastorage.googleapis.com/chromium-browser-snapshots/Win_x64/540270/chrome-win32.zip
            say CHROME chromium-66/chrome-win32/chrome.exe;;
    *) echo "不认识 $x" >&2; exit 2;;
  esac
done
