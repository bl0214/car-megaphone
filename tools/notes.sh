# 给 release.sh 和 publish.sh 用。
# 版本号的第四个数是 pre 号，给人看的写成「1.8.0 pre1」，CHANGELOG.md 的标题也这么写
show() { sed -E 's/^([0-9]+\.[0-9]+\.[0-9]+)\.([0-9]+)$/\1 pre\2/' <<< "$1"; }
# 取出 CHANGELOG.md 里某一版那一节。用法: notes <版本> <文件>。带 pre 号的，后面接着列出同一个版本号前几次的，免得从更早的版本升上来的人漏看
notes() {
  tr -d '\r' < "$2" | awk -v v="$(show "$1")" '
    BEGIN {b = v; sub(/ pre[0-9]+$/, "", b)}
    /^## / {t = substr($0, 4); some = 0
      if (t == v) on = 1; else if (on && b != v && (t == b || index(t, b " pre") == 1)) print t " 的改动："; else on = 0
      next}
    on && (some || NF) {some = 1; print}'
}
