#!/usr/bin/env bash
# 纯计算部分的检查，几组同时跑。用法: JAVA_HOME=<jdk17> JAR=<android.jar> test/pure_test.sh [align|down|loud|scene|signal|dsp|wav|cmd|link|log|runs|long|fit|said|voice|loop ...]
# voice 是喊话音质那一套（回声抑制、降噪、音量、二维码），用真人录音 voice8k.wav；loop 是实时喊话的闭环模拟
set -euo pipefail
cd "$(dirname "$0")/.."
: "${JAVA_HOME:?}" "${JAR:?}"
JB="$(cygpath -u "$JAVA_HOME")/bin"
T="$(cygpath -m "$(mktemp -d)")"; trap 'rm -rf "$T"' EXIT
S=src/com/car/talk
"$JB/javac" -encoding UTF-8 -source 8 -target 8 -nowarn -Xlint:-options -cp "$JAR" -d "$T/obj" test/android/util/Log.java \
  $S/{AlignFinder,AudioDecoder,Clip,RateStream,Rates,Loud,LiveLoud,Render,ExtPlayer,ExtStream,PieceOut,MusicOut,Feed,MixTrack,SceneLogic,SignalMatch,CarLog,StreamDsp,StreamEnhancer,EchoCancel,WavUtil,LiveTalk,QnxClient,ChannelConfig,VoiceFx,BuiltinSounds,QrCode,Mic,PhoneMic,TooLong,Outside,Talking,LiveGain,EchoPath,TuneCalc,Spoken}.java ../shared/src/com/car/talk/link/*.java \
  test/PureCheck.java test/LoopCheck.java test/OfflineCheck.java
[ $# -gt 0 ] || set -- align down loud scene signal dsp wav cmd link log runs long fit said voice loop
pids=()
for m in "$@"; do
  c="com.car.talk.PureCheck $m"; [ "$m" = voice ] && c=OfflineCheck; [ "$m" = loop ] && c=com.car.talk.LoopCheck
  "$JB/java" -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Djava.io.tmpdir="$T" -cp "$T/obj;$JAR;$(cygpath -m "$PWD/test")" $c > "$T/$m.txt" 2>&1 & pids+=($!)
done
rc=0; for p in "${pids[@]}"; do wait "$p" || rc=1; done
for m in "$@"; do cat "$T/$m.txt"; done
exit $rc
