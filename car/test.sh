#!/usr/bin/env bash
# 全部自检，不需要车机。在 Git Bash 里跑：
#   JAVA_HOME=<jdk17> JAR=<android-28/android.jar> [NODE=<node>] [CHROME=<Chromium 66 的 chrome.exe>] ./test.sh
# 界面检查要和车机同版本的 Chromium 66，没给就跳过
set -uo pipefail
cd "$(dirname "$0")"
: "${JAVA_HOME:?}" "${JAR:?}"
NODE=${NODE:-node}; rc=0; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:--Xmx220m -XX:+UseSerialGC}"

"$NODE" test/contract_test.js || rc=1
bash test/pure_test.sh > "$T/pure.txt" 2>&1 || rc=1
grep -v "Picked up" "$T/pure.txt"

echo "== 车外通道（假的车外系统）"
# 按真实时间播放，电脑太忙会误报，所以同时最多三个。没过的连运行日志一起打出来
port=2331; pids=()
for x in clip kill pull "nopull|--no-ftp" "hang|--ftp-hang 2" stream piece overlay long "stream|--no-n" "full|--full" selftest "selftest-stale|--stale" \
         "stall|--stall 2,14,27" "clip|--stall-up 1" "crowd|--max 3" again "stream|--lose 3,6,8,11,15,19,24" \
         "clip|--no-go" "clip|--no-cksum" "full|--no-go" "late|--slow-go" "clip|--lose-up 1,2"; do
  while [ "$(jobs -rp | wc -l)" -ge 3 ]; do wait -n || true; done
  a=""; [[ $x == *"|"* ]] && a="${x#*|}"
  LOG=1 PORT=$port FAKE_ARGS="$a" bash test/ext_test.sh "${x%%|*}" > "$T/$port.txt" 2>&1 & pids+=($!); port=$((port + 1))
done
for i in "${!pids[@]}"; do
  f="$T/$((2331 + i)).txt"
  if wait "${pids[$i]}"; then grep -vE "Picked up|^[DIWE] [0-9]+ " "$f"; else rc=1; grep -v "Picked up" "$f"; fi
done

if [ -n "${CHROME:-}" ]; then
  for g in talk,rec sound,song scene,setup light size phone; do
    "$NODE" --experimental-websocket --no-warnings test/browser.js "$CHROME" "$(cygpath -m "$T")" $g || rc=1
  done
else echo "（没给 CHROME，界面检查跳过）"; fi
[ $rc = 0 ] && echo "全部自检通过" || echo "有没过的，往上翻"
exit $rc
