#!/usr/bin/env bash
# 发布新版。在自己的电脑上跑，签名密钥不离开这台电脑：
#   export $(bash tools/get-tools.sh jar28 jar34 bt); bash tools/release.sh
# 发之前：两个 AndroidManifest.xml 和 AppVersion.java 改好版本号（或者 pre 号），CHANGELOG.md 写好这一版，推到 main，等 Actions 变绿。
#
# 它会把上面这些查一遍，用正式密钥打两个包，放进 main 上面的一个临时提交，推到 release/v<版本> 分支。
# 接下来由 GitHub 上的 release.yml 核对、发布、打标签、删掉临时分支。main 上不会出现安装包。没发成的话，改好再跑一次就行。
set -euo pipefail
cd "$(dirname "$0")/.."
: "${BT:?}" "${JAR:?}" "${JAR34:?}" "${JAVA_HOME:?}"
. tools/notes.sh
die() { echo "没有发布：$1" >&2; exit 1; }
ver() { grep -oE 'versionName="[^"]+' "$1/AndroidManifest.xml" | cut -d'"' -f2; }
REPO=$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')
ask() { curl -sS -m 30 -A CarTalk "${API:-https://api.github.com}/repos/$REPO/$1" | python -I -c "import sys, json; d = json.load(sys.stdin); print($2)" | tr -d '\r'; }

V=$(ver car); H=$(git rev-parse HEAD); B=release/v$V
[ "$V" = "$(ver phone)" ] || die "车机端和手机端的版本号不一样"
[ -n "$(notes "$V" CHANGELOG.md)" ] || die "CHANGELOG.md 里还没写 $(show "$V")"
[ -z "$(git status --porcelain)" ] || die "还有没提交的改动"
git fetch -q origin main
[ "$H" = "$(git rev-parse FETCH_HEAD)" ] || die "这里的提交和 GitHub 上的 main 不一样，先推上去"
[ -z "$(git ls-remote origin "refs/tags/v$V")" ] || die "$V 已经发布过了，先改版本号，或者把 pre 号加一"
[ -z "$(git ls-remote origin "refs/heads/$B")" ] || die "上次推的 $B 还在，等它发布完；要是卡住了，先删掉它：git push origin --delete $B"
[ "$(ask "actions/runs?head_sha=$H" "[r['conclusion'] for r in d['workflow_runs'] if r['path'].startswith('.github/workflows/build.yml')][:1]")" = "['success']" ] || die "这次提交的 Actions 还没有全绿"

T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
bash tools/build-phone.sh "$(cygpath -m "$T")/car-megaphone-phone-$V.apk"          # 先打手机端，它会被带进车机端里
bash tools/build-car.sh "$(cygpath -m "$T")/car-megaphone-car-$V.apk"

# 不动工作区和 main：借一个临时的暂存区，做出「main 加两个安装包」这样一个提交
C=$(export GIT_INDEX_FILE="$T/index"
  git read-tree "$H"
  for f in "car-megaphone-car-$V.apk" "car-megaphone-phone-$V.apk"; do git update-index --add --cacheinfo "100644,$(git hash-object -w --no-filters "$T/$f"),release/$f"; done
  git commit-tree "$(git write-tree)" -p "$H" -m "${MSG:-$V 的安装包，发布完就删}")
git push -q origin "$C:refs/heads/$B"
(cd "$T" && sha256sum *.apk)
echo "推上去了，GitHub 正在核对和发布：https://github.com/$REPO/actions/workflows/release.yml"
