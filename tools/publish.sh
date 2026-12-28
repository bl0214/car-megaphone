#!/usr/bin/env bash
# 只在 GitHub Actions 里跑：把两个安装包核对一遍，没问题才发布。包名、版本、签名对不上的一律不发。两种用法：
#   tools/publish.sh dist    build.yml 用：发刚刚测过的那两个包。版本号连同 pre 号已经发布过、或者没配签名密钥，就什么也不做
#   tools/publish.sh         release.yml 用：发 tools/release.sh 推到 release/v<版本> 分支的两个包，发完删掉那个分支
set -Eeuo pipefail
trap 'echo "::error::publish.sh 第 $LINENO 行出错：$BASH_COMMAND"' ERR
: "${GITHUB_REF_NAME:?}" "${GITHUB_REPOSITORY:?}" "${GH_TOKEN:?}" "${TOOLS:=$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)}"
# 正式密钥的证书指纹。换了密钥，已经装着的就更新不了
CERT=c7299b89880322ae53c68fc40d9692e3127b1b92a6a17a4265be8a5cd1ce9201
. tools/notes.sh
die() { echo "::error::没有发布：$1"; exit 1; }
skip() { echo "::notice::$1"; exit 0; }
ver() { grep -oE 'versionName="[^"]+' "$1/AndroidManifest.xml" | cut -d'"' -f2; }
num() { grep -oE 'versionCode="[0-9]+' | cut -d'"' -f2; }
released() { gh api "repos/$GITHUB_REPOSITORY/git/ref/tags/v$1" > /dev/null 2>&1; }

V=$(ver car); CAR=car-megaphone-car-$V.apk PHONE=car-megaphone-phone-$V.apk
# 1.8.0 pre1 和更早的软件只认这两个名字，不带上的话，他们再也收不到新版。内容和上面两个一样，等大家都更新上来了再去掉
OLD_CAR=CarTalk-car-$V.apk OLD_PHONE=CarTalk-phone-$V.apk
[ "$V" = "$(ver phone)" ] || die "车机端和手机端的版本号不一样"
[[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+(\.[1-9][0-9]*)?$ ]] || die "版本号要写成 1.2.3 这样，重新发布的加上 pre 号，写成 1.2.3.1：$V"

if [ $# -gt 0 ]; then
  DIR=$1 COMMIT=${GITHUB_SHA:?}
  released "$V" && skip "$V 已经发布过，这次只测试和打包。要发布，先改版本号，或者把 pre 号加一"
  [ -f "$DIR/$CAR" ] && [ -f "$DIR/$PHONE" ] ||
    skip "$V 还没有发布：仓库的 Secrets 里没有签名密钥。加上 SIGN_KEYSTORE_BASE64 和 SIGN_PASSWORD，再点这一页右上角的 Re-run all jobs；或者在有密钥的电脑上跑 tools/release.sh"
else
  DIR=release COMMIT=$(git rev-parse HEAD~1)
  trap 'git push -q origin --delete "$GITHUB_REF_NAME" || true' EXIT          # 成没成都删掉临时分支，没成的改好再推
  [ "$GITHUB_REF_NAME" = "release/v$V" ] || die "分支名和版本号对不上：$GITHUB_REF_NAME"
  [ "$(git diff --name-only HEAD~1 HEAD | sort | xargs)" = "release/$CAR release/$PHONE" ] || die "除了两个安装包还动了别的文件"
  released "$V" && die "$V 已经发布过了，先改版本号，或者把 pre 号加一"
  s=$(gh api "repos/$GITHUB_REPOSITORY/compare/$COMMIT...main" --jq .status)
  [ "$s" = identical ] || [ "$s" = ahead ] || die "打包用的那次提交不在 main 上（$s）"
  s=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/build.yml/runs?head_sha=$COMMIT" --jq '.workflow_runs[0].conclusion')
  [ "$s" = success ] || die "那次提交的自检没有全过（$s）"
fi

# 软件只会往新的换，版本号倒着走，谁也收不到
L=$(gh api "repos/$GITHUB_REPOSITORY/releases/latest" --jq .tag_name 2> /dev/null || true)
[ "$(printf '%s\n' "${L#v}" "$V" | sort -V | tail -1)" = "$V" ] || die "$V 比已经发布的 ${L#v} 还旧"
# 查得到新版，可代号没变大的话，下载完装不上
if [ -n "$L" ]; then
  was=$(gh api -H "Accept: application/vnd.github.raw+json" "repos/$GITHUB_REPOSITORY/contents/car/AndroidManifest.xml?ref=$L" | num)
  now=$(num < car/AndroidManifest.xml)
  [ "$now" -gt "$was" ] || die "versionCode 是 $now，要比上一次发布的 $was 大，两个 AndroidManifest.xml 和 AppVersion.java 都要改"
fi

check() {   # 安装包 包名 清单
  local code certs info
  code=$(num < "$3")
  certs=$("$TOOLS/apksigner" verify --print-certs "$1" | grep -oE 'certificate SHA-256 digest: [0-9a-f]+' | sort -u)
  info=$("$TOOLS/aapt2" dump badging "$1")
  [ "$certs" = "certificate SHA-256 digest: $CERT" ] || die "$1 不是用正式密钥签的。看看 Secrets 里放的是不是 tank400-sign.jks"
  [[ $info == "package: name='$2' versionCode='$code' versionName='$V' "* ]] || die "$1 的包名或版本不对"
}
check "$DIR/$CAR" com.car.talk car/AndroidManifest.xml
check "$DIR/$PHONE" com.car.talk.phone phone/AndroidManifest.xml

N=$(notes "$V" CHANGELOG.md)
[ -n "$N" ] || die "CHANGELOG.md 里没写 $(show "$V")"
cp "$DIR/$CAR" "$DIR/$OLD_CAR"; cp "$DIR/$PHONE" "$DIR/$OLD_PHONE"
# GitHub 的接口连不上时，App 会改取这个文件，里面有大小和哈希。旧版也要看，所以写旧名字，新版两种都认
python3 -I - "$V" "$N" "$DIR/$OLD_CAR" "$DIR/$OLD_PHONE" > "$DIR/update.json" <<'PY'
import sys, json, os, hashlib
one = lambda p: {'name': os.path.basename(p), 'size': os.path.getsize(p), 'sha': hashlib.sha256(open(p, 'rb').read()).hexdigest()}
ver, notes, car, phone = sys.argv[1:]
print(json.dumps({'ver': ver, 'notes': notes, 'car': one(car), 'phone': one(phone)}, ensure_ascii=False, indent=1))
PY
cat "$DIR/update.json"
gh release create "v$V" "$DIR/$CAR" "$DIR/$PHONE" "$DIR/$OLD_CAR" "$DIR/$OLD_PHONE" "$DIR/update.json" --repo "$GITHUB_REPOSITORY" --target "$COMMIT" --latest --title "车外喊话 $(show "$V")" --notes "$N"

# 发布页上不显示文件名，显示这几句话，一看就知道该下哪个。没标成也不碍事，已经发出去了
label() {
  local id
  id=$(gh api "repos/$GITHUB_REPOSITORY/releases/tags/v$V" --jq ".assets[] | select(.name == \"$1\") | .id") &&
    gh api -X PATCH "repos/$GITHUB_REPOSITORY/releases/assets/$id" -f label="$2" > /dev/null || echo "::warning::$1 没标上说明"
}
label "$CAR" "车机装这个：$CAR"
label "$PHONE" "手机装这个：$PHONE"
label "$OLD_CAR" "不用下载：给 1.8.0 和更早的版本自动更新用（车机）"
label "$OLD_PHONE" "不用下载：给 1.8.0 和更早的版本自动更新用（手机）"
label update.json "不用下载：软件查新版用"
