#!/usr/bin/env bash
# 打包车机端。在 Git Bash 里跑：
#   BT=<build-tools 目录> JAR=<android-28/android.jar> JAVA_HOME=<jdk17> tools/build-car.sh <输出.apk>
# 签名用 keys/tank400-sign.jks（不入库），密码在 keys/password.txt。换了密钥就不能覆盖安装旧版
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../car" && pwd -W)"; KEYS="${KEYS:-$ROOT/../keys}"; OUT="$1"
: "${BT:?}" "${JAR:?}" "${JAVA_HOME:?}"
export JAVA_HOME
JB="$(cygpath -u "$JAVA_HOME")/bin"
B="$(cygpath -m "$(mktemp -d)")"; trap 'rm -rf "$B"' EXIT
mkdir -p "$B/gen" "$B/obj" "$B/dex"
"$BT/aapt2.exe" compile --dir "$ROOT/res" -o "$B/res.zip"
"$BT/aapt2.exe" link -o "$B/base.apk" -I "$JAR" --manifest "$ROOT/AndroidManifest.xml" \
    -R "$B/res.zip" --java "$B/gen" --auto-add-overlay -A "$ROOT/assets"
find "$ROOT/src" "$ROOT/../shared/src" "$B/gen" -name '*.java' | sed 's/\\/\//g' > "$B/sources.txt"
# -encoding 必须显式给：Windows 默认 GBK 会把源码里的中文编坏
"$JB/javac" -encoding UTF-8 -source 8 -target 8 -nowarn -Xlint:-options -bootclasspath "$JAR" -d "$B/obj" @"$B/sources.txt"
"$JB/java" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$JAR" --output "$B/dex" \
    $(find "$B/obj" -name '*.class' | sort)
# 重新写一遍 zip（而不是往里追加），避免 zipalign 报 header mismatch
python -I -c "
import sys, zipfile
src, dex, out = sys.argv[1:4]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(out, 'w') as b:
    for i in a.infolist():
        b.writestr(i, a.read(i.filename))
    b.write(dex, 'classes.dex', zipfile.ZIP_DEFLATED)
" "$B/base.apk" "$B/dex/classes.dex" "$B/unsigned.apk"
"$BT/zipalign.exe" -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
"$JB/java" -jar "$BT/lib/apksigner.jar" sign --ks "$KEYS/tank400-sign.jks" --ks-pass "file:$KEYS/password.txt" \
    --min-sdk-version 21 --out "$OUT" "$B/aligned.apk"
"$JB/java" -jar "$BT/lib/apksigner.jar" verify --print-certs "$OUT" | head -2
rm -f "$OUT.idsig"
ls -l "$OUT"
