#!/usr/bin/env bash
# 把两个安装包装进已经开好的模拟器，打开，看界面出不出得来、会不会闪退，截图留底。
# 给了上一个发布版的话，再试一遍用户真正会走的那条路：装着旧版，换成这一版。
# 用法: tools/smoke.sh <车机.apk> <手机.apk> <截图目录> [放上一个发布版的目录]
set -uo pipefail
export MSYS_NO_PATHCONV=1      # 在 Git Bash 里跑时，别把手机上的路径改成电脑上的
CAR=$1 PHONE=$2 OUT=$3 LAST=${4:-}; mkdir -p "$OUT"; bad=0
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

code() { adb shell dumpsys package "$1" | grep -oE 'versionCode=[0-9]+' | head -1 | cut -d= -f2; }
shell() { python3 -I -c "import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); print(z.read('assets/shell').decode().strip() if 'assets/shell' in z.namelist() else '')" "$1" | tr -d '\r'; }

# 装着上一个发布版，换成这一版。外壳一样就是软件自己换：真的更新时由它下载、核对，这里直接把文件放到它去找的地方；
# 外壳不一样（动了清单），用户要重新安装一次，就试覆盖安装
upgrade() {   # 旧包 新包，后面和 open 一样
  local from=$1 to=$2 name=$3 pkg=$4 new old d="/data/data/$4/no_backup/run"; shift 2
  [ -f "$from" ] || { echo "  跳过  $name：没有上一个发布版"; return; }
  new=$(code "$pkg"); adb uninstall "$pkg" > /dev/null; adb install -g "$from" | tail -1; old=$(code "$pkg")
  [ "$new" -gt "$old" ] || { echo "  跳过  $name：上一个发布版已经是 $old"; return; }
  adb shell am start -W -n "$pkg/$3" > /dev/null; sleep 6; adb shell am force-stop "$pkg"
  if [ -n "$(shell "$from")" ] && [ "$(shell "$from")" = "$(shell "$to")" ]; then
    adb push "$to" /data/local/tmp/new.apk > /dev/null
    adb shell "mkdir -p $d && cp /data/local/tmp/new.apk $d/$new.apk && chmod 400 $d/$new.apk && printf 'now=$new\nlen=$(wc -c < "$to" | tr -d ' ')\nfresh=1\n' > $d/state && chown -R \$(stat -c %u:%g /data/data/$pkg) $d && restorecon -R $d" > /dev/null
    open "$@"
    adb shell "cat /proc/\$(pidof $pkg)/maps" | grep -q "run/$new.apk"; say $? "$name：$old 自己换到了 $new"
  elif [[ $to == *-testkey.apk ]]; then echo "  跳过  $name：动过清单，要覆盖安装，可这个包是临时密钥签的"
  else
    adb install -r -g "$to" | tail -1; say $? "$name：盖在 $old 上装好了"
    open "$@"
  fi
}

echo "== Android API $api"
adb install -r -g "$CAR" | tail -1; say $? "车机端装上了"
adb install -r -g "$PHONE" | tail -1; say $? "手机端装上了"
adb shell appops set com.car.talk SYSTEM_ALERT_WINDOW allow
C=(com.car.talk .BoardActivity 2880x1080 160 喊话) P=(com.car.talk.phone .MainActivity 1080x2340 440 '车机\|车外')
open car "${C[@]}"
open phone "${P[@]}"
if [ -n "$LAST" ]; then
  echo "== 从上一个发布版换过来"
  adb root > /dev/null; sleep 2; adb wait-for-device
  upgrade "$(ls "$LAST"/CarTalk-car-*.apk 2> /dev/null | head -1)" "$CAR" car-new "${C[@]}"
  upgrade "$(ls "$LAST"/CarTalk-phone-*.apk 2> /dev/null | head -1)" "$PHONE" phone-new "${P[@]}"
fi
adb shell wm size reset; adb shell wm density reset
exit $bad
