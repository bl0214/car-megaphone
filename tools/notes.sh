# 给 release.sh 和 publish.sh 用：取出 CHANGELOG.md 里某一版那一节。用法: notes <版本> <文件>
notes() { tr -d '\r' < "$2" | awk -v h="## $1" '$0 == h {on = 1; next} /^## / {on = 0} on && (some || NF) {some = 1; print}'; }
