#!/usr/bin/env bash
# 只在 GitHub Actions 里跑（release.yml）：把 tools/release.sh 推来的两个安装包核对一遍，没问题才发布。
#   只多了这两个文件；下面那次提交在 main 上，自检全绿；签名是正式的那把；包名和版本对得上。
set -Eeuo pipefail
trap 'echo "::error::publish.sh 第 $LINENO 行出错：$BASH_COMMAND"' ERR
: "${GITHUB_REF_NAME:?}" "${GITHUB_REPOSITORY:?}" "${GH_TOKEN:?}" "${TOOLS:=$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)}"
# 正式密钥的证书指纹。换了密钥，已经装着的就更新不了
CERT=c7299b89880322ae53c68fc40d9692e3127b1b92a6a17a4265be8a5cd1ce9201
. tools/notes.sh
die() { echo "::error::没有发布：$1"; exit 1; }
trap 'git push -q origin --delete "$GITHUB_REF_NAME" || true' EXIT          # 成没成都删掉临时分支，没成的改好再推

V=${GITHUB_REF_NAME#release/v}; CAR=CarTalk-car-$V.apk PHONE=CarTalk-phone-$V.apk
[[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "分支名不对：$GITHUB_REF_NAME"
P=$(git rev-parse HEAD~1)
[ "$(git diff --name-only HEAD~1 HEAD | sort | xargs)" = "release/$CAR release/$PHONE" ] || die "除了两个安装包还动了别的文件"
s=$(gh api "repos/$GITHUB_REPOSITORY/compare/$P...main" --jq .status)
[ "$s" = identical ] || [ "$s" = ahead ] || die "打包用的那次提交不在 main 上（$s）"
s=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/build.yml/runs?head_sha=$P" --jq '.workflow_runs[0].conclusion')
[ "$s" = success ] || die "那次提交的自检没有全过（$s）"

check() {   # 安装包 包名 清单
  local code certs info
  code=$(grep -oE 'versionCode="[0-9]+' "$3" | cut -d'"' -f2)
  certs=$("$TOOLS/apksigner" verify --print-certs "$1" | grep -oE 'certificate SHA-256 digest: [0-9a-f]+' | sort -u)
  info=$("$TOOLS/aapt2" dump badging "$1")
  [ "$certs" = "certificate SHA-256 digest: $CERT" ] || die "$1 不是用正式密钥签的"
  [[ $info == "package: name='$2' versionCode='$code' versionName='$V' "* ]] || die "$1 的包名或版本不对"
}
check "release/$CAR" com.car.talk car/AndroidManifest.xml
check "release/$PHONE" com.car.talk.phone phone/AndroidManifest.xml

N=$(notes "$V" CHANGELOG.md)
[ -n "$N" ] || die "CHANGELOG.md 里没写 $V"
# GitHub 的接口连不上时，App 会改取这个文件，里面有大小和哈希
python3 -I - "$V" "$N" "release/$CAR" "release/$PHONE" > release/update.json <<'PY'
import sys, json, os, hashlib
one = lambda p: {'name': os.path.basename(p), 'size': os.path.getsize(p), 'sha': hashlib.sha256(open(p, 'rb').read()).hexdigest()}
ver, notes, car, phone = sys.argv[1:]
print(json.dumps({'ver': ver, 'notes': notes, 'car': one(car), 'phone': one(phone)}, ensure_ascii=False, indent=1))
PY
cat release/update.json
gh release create "v$V" "release/$CAR" "release/$PHONE" release/update.json --repo "$GITHUB_REPOSITORY" --target "$P" --latest --title "车外喊话 $V" --notes "$N"
