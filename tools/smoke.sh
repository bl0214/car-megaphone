#!/usr/bin/env bash
# 把两个安装包装进已经开好的模拟器，打开，看界面出不出得来、会不会闪退，截图留底。
# 用法: tools/smoke.sh <车机.apk> <手机.apk> <截图目录>
set -uo pipefail
export MSYS_NO_PATHCONV=1      # 在 Git Bash 里跑时，别把手机上的路径改成电脑上的
CAR=$1 PHONE=$2 OUT=$3; mkdir -p "$OUT"; bad=0
api=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
say() { if [ "$1" = 0 ]; then echo "  通过  $2"; else echo "  失败  $2"; echo "::error::API $api：$2"; bad=1; fi; }

open() {   # 名字 包名 主界面 宽x高 密度 界面上该有的字
  adb shell wm size "$4"; adb shell wm density "$5"; sleep 2
  adb logcat -c
  adb shell am start -W -n "$2/$3" | grep -E "Status|TotalTime"
  local seen=1 i
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 3
    adb shell "rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml" > /dev/null 2>&1      # 画面一直在动时会失败，下一轮再试
    adb shell cat /sdcard/ui.xml 2> /dev/null | grep -q "$6" && { seen=0; break; }
  done
  adb exec-out screencap -p > "$OUT/$1.png"
  say $seen "$1：界面出来了（有「$6」）"
  adb logcat -d > "$OUT/$1.log"
  grep -A25 "FATAL EXCEPTION" "$OUT/$1.log" | grep -q "$2" && { grep -A25 "FATAL EXCEPTION" "$OUT/$1.log" | head -40; say 1 "$1：没有闪退"; } || say 0 "$1：没有闪退"
  [ -n "$(adb shell pidof "$2")" ]; say $? "$1：还在运行"
}

echo "== Android API $api"
adb install -r -g "$CAR" | tail -1; say $? "车机端装上了"
adb install -r -g "$PHONE" | tail -1; say $? "手机端装上了"
adb shell appops set com.car.talk SYSTEM_ALERT_WINDOW allow
open car com.car.talk .BoardActivity 2880x1080 160 喊话
open phone com.car.talk.phone .MainActivity 1080x2340 440 '车机\|车外'
adb shell wm size reset; adb shell wm density reset
exit $bad
