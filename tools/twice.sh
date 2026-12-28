# 给两个 test.sh 用。电脑卡一两秒，按时间算的检查就会误报：没过的单独再来一次，还不过才算。
# 第一次没过也会照样打出来，在 GitHub 上还会留一条提醒。用法: twice <名字> <命令...>，要先有 $T 和 rc
twice() {
  local name=$1 f="$T/twice.txt"; shift
  if "$@" > "$f" 2>&1; then grep -v "Picked up" "$f"; return 0; fi
  grep -v "Picked up" "$f"
  [ -z "${GITHUB_ACTIONS:-}" ] || echo "::warning::「$name」第一次没过，重跑：$(grep -E "^ *失败|FAIL|Exception" "$f" | head -1)"
  echo "-- 重跑 $name"
  "$@" > "$f" 2>&1 || rc=1
  grep -v "Picked up" "$f"
}
# 同一件事换着参数做，最多同时几件，做完按顺序打出来。没过的等别的都做完，单独再来一次，还不过才算。用法: together <最多几件> <名字> <函数> <参数...>
together() {
  local most=$1 name=$2 run=$3 d a i=0 pids=() again=(); shift 3
  d="$(mktemp -d "$T/XXXXXX")"
  for a in "$@"; do
    while [ "$(jobs -rp | wc -l)" -ge "$most" ]; do wait -n || true; done
    "$run" "$a" > "$d/$i" 2>&1 & pids+=($!); i=$((i + 1))
  done
  i=0
  for a in "$@"; do
    wait "${pids[$i]}" || again+=("$a")
    grep -v "Picked up" "$d/$i"; i=$((i + 1))
  done
  for a in "${again[@]}"; do
    [ -z "${GITHUB_ACTIONS:-}" ] || echo "::warning::「$name $a」第一次没过，单独重跑"
    echo "-- 单独重跑 $name $a"
    "$run" "$a" > "$d/again" 2>&1 || rc=1
    grep -v "Picked up" "$d/again"
  done
}
