"""假的车外系统：在电脑上模拟 QNX 的 telnet 登录、shell 和车外喇叭。

命令由真的 sh / awk / dd / cksum 执行，所以能查出命令写错、时序不对、文件写坏；
只有 /bin/wave（出声）、ftp、stty、pidin 是替身。喇叭替身按真实时间「播放」，
并把每一刻车外应该听到的声音记下来，供测试核对。

终端按最不讲情面的情况来：命令回显；一行最多 255 字节，多的丢掉；
接收程序没说「可以发了」之前到的音频数据全部丢掉。

用法: python -I fake_qnx.py --port 2323 --dir <共享目录> [--bash <bash.exe>] [--no-n] [--stale] [--full] [--stall 3,14] [--stall-up 1] [--max 3] [--lose 4] [--lose-up 1] [--no-go] [--slow-go] [--no-cksum] [--no-ftp] [--ftp-hang 2] [--jam-up 1] [--flow-jam 2] [--stdio 4096] [--password tank] [--lock-after 2]
"""
import argparse, os, re, socket, subprocess, sys, threading, time

ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, default=2323)
ap.add_argument("--host", default="127.0.0.1")
ap.add_argument("--dir", required=True)
ap.add_argument("--bash", default=r"C:\Program Files\Git\usr\bin\bash.exe")
ap.add_argument("--no-n", action="store_true", help="模拟不认 -n 参数的 wave")
ap.add_argument("--stale", action="store_true", help="模拟共享目录改写后读者仍读到旧内容")
ap.add_argument("--full", action="store_true", help="模拟车外存储快满了：超过约 230 KB 的位置写不进去")
ap.add_argument("--stall", default="", help="第几次按区块写入时卡死，逗号隔开（所有连接一起数）")
ap.add_argument("--stall-up", default="", help="第几次整段上传时卡死")
ap.add_argument("--max", type=int, default=8, help="最多同时几个登录（QNX 默认 8 个终端）")
ap.add_argument("--lose", default="", help="第几次按区块写入时丢一个字节")
ap.add_argument("--no-go", action="store_true", help="接收程序不会报「可以发了」")
ap.add_argument("--slow-go", action="store_true", help="第一次传东西时「可以发了」晚 3.4 秒才报（刚开机很忙）")
ap.add_argument("--no-cksum", action="store_true", help="没有 cksum 这个命令")
ap.add_argument("--no-ftp", action="store_true", help="没有 ftp 这个命令")
ap.add_argument("--ftp-hang", type=int, default=0, help="第几次用 ftp 取文件时卡死")
ap.add_argument("--jam-up", default="", help="第几次整段上传时，收到一半就不收了，连接也不断")
ap.add_argument("--lose-up", default="", help="第几次整段上传时丢一个字节")
ap.add_argument("--flow-jam", default="", help="第几次一块一块接着写时，写到一半就不收了，连接也不断")
ap.add_argument("--stdio", type=int, default=1024, help="wave 一次从文件里读多少字节")
ap.add_argument("--login-ms", type=int, default=1200, help="登录耗时")
ap.add_argument("--password", default=None, help="模拟 root 要密码（坦克 500 那类）：只有这个密码能进")
ap.add_argument("--lock-after", type=int, default=0, help="累计几次密码错后锁定，之后登录直接拒")
a = ap.parse_args()

HERE = os.path.dirname(os.path.abspath(__file__))
SHARE = os.path.abspath(a.dir)
os.makedirs(SHARE, exist_ok=True)


def posix(p):
    p = os.path.abspath(p).replace("\\", "/")
    return "/" + p[0].lower() + p[2:]


INIT = """
export LC_ALL=C PATH=/usr/bin:/bin
stty() { :; }
[ -n "$FAKE_NO_CKSUM" ] && cksum() { echo "sh: cksum: cannot execute - No such file or directory" >&2; return 127; }
mount() { :; }
dd() {
  if [ -n "$FAKE_FULL" ]; then for x in "$@"; do case "$x" in seek=*) [ "${x#seek=}" -gt 300 ] && return 1;; esac; done; fi
  command dd "$@"
}
ftp() {
  [ -n "$FAKE_NO_FTP" ] && { echo "sh: ftp: cannot execute - No such file or directory" >&2; return 127; }
  echo "ftp $*" >> "$FAKE_SHARE/ftp_calls.txt"
  [ "$(wc -l < "$FAKE_SHARE/ftp_calls.txt")" = "$FAKE_FTP_HANG" ] && sleep 25
  [ "$1" = -o ] && "$FAKE_PY" -I "$FAKE_FTP" "$2" "$3"
}
hang() { echo "$*" >> "$FAKE_SHARE/.stalls"; sleep 25; }
slogpick() { if [ -n "$1" ]; then grep --line-buffered -E " (${1//,/|})[.][0-9]+[^ ]* "; else cat; fi; }
slog2info() {
  echo "slog2info $*" >> "$FAKE_SHARE/slog_calls.txt"; : >> "$FAKE_SHARE/slog.txt"
  local s="" t; case "$*" in *"-b "*) s="$*"; s=${s##*-b }; s=${s%% *};; esac
  case "$*" in
    *-W*) ;;
    *) slogpick "$s" < "$FAKE_SHARE/slog.txt"; return;;          # 不带 -W 的把现有的放完就退出
  esac
  # 一直听着，直到这条连接上来了 Ctrl+C。slog_live.txt 里一个 + 是开始、一个 - 是真的停了
  rm -f "$FAKE_SHARE/.int_$FAKE_ID"; echo + >> "$FAKE_SHARE/slog_live.txt"
  tail -n 0 -s 0.1 -f --pid=$$ "$FAKE_SHARE/slog.txt" > >(slogpick "$s") & t=$!
  local n=0
  while kill -0 $t 2>/dev/null; do
    [ -e "$FAKE_SHARE/.int_$FAKE_ID" ] && kill $t
    n=$((n+1)); [ $((n%100)) = 0 ] && [ -n "$(find "$FAKE_SHARE/.beat" -mmin +0.5)" ] && kill $t      # 假车机被直接结束了，这里也跟着停
    sleep 0.1
  done 2>/dev/null
  echo - >> "$FAKE_SHARE/slog_live.txt"
}
mkdir -p "$FAKE_SHARE/.run"
pidin() { for f in "$FAKE_SHARE"/.run/*; do p=${f##*/}; kill -0 "$p" 2>/dev/null && echo "   $p $(sed "s#$FAKE_SHARE/#/usr/nfs_share/common/#g" "$f")"; done; }
runwave() { case "$FAKE_NO_N $*" in "1 "*" -n "*) echo "wave: unknown option -- n"; exit 1;; esac; echo "/bin/wave $*" > "$FAKE_SHARE/.run/$BASHPID"; exec "$FAKE_PY" -I "$FAKE_WAVE" "$FAKE_SHARE_WIN" "$@"; }
fakewave() { if [ "$BASHPID" = "$$" ]; then (runwave "$@"); else runwave "$@"; fi; }
""".strip()


writes, ups, flows, users, fails, count = [0], [0], [0], [0, 0], [0], threading.Lock()


def serve(c, peer):
    c.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    p = None
    with count:
        free = users[0] < a.max
        if free:
            users[0] += 1
            users[1] = max(users)
            with open(os.path.join(SHARE, ".users"), "w") as f:
                f.write("%d" % users[1])
    try:
        if not free:
            print("full", flush=True)
            c.sendall(b"telnetd: All network ports in use.\r\n")
            return
        c.sendall(b"\xff\xfd\x18\xff\xfb\x01\r\nQNX Neutrino (fake) (ttyp0)\r\n\r\n")
        time.sleep(a.login_ms / 1000 * 0.6)
        c.sendall(b"login: ")
        buf = b""
        while b"\n" not in buf:
            d = c.recv(4096)
            if not d:
                return
            buf += d
        time.sleep(a.login_ms / 1000 * 0.4)
        if a.password is not None:                          # 模拟 root 要密码
            with count:
                over = a.lock_after > 0 and fails[0] >= a.lock_after
            if over:
                c.sendall(b"Maximum number of login attempts exceeded, account locked.\r\n")
                return
            c.sendall(b"Password for root@localhost: ")
            pb = b""
            while b"\n" not in pb:
                d = c.recv(4096)
                if not d:
                    return
                pb += re.sub(rb"\xff[\xfb-\xfe].", b"", d, flags=re.S)
            if pb.split(b"\n", 1)[0].replace(b"\r", b"").strip() != a.password.encode():
                with count:
                    fails[0] += 1
                c.sendall(b"\r\nLogin incorrect\r\n")       # telnetd 这时会断开
                return
            c.sendall(b"\r\n# ")
        else:
            c.sendall(b"root\r\n# ")
        env = dict(os.environ, FAKE_SHARE=posix(SHARE), FAKE_SHARE_WIN=SHARE, FAKE_PY=posix(sys.executable),
                   FAKE_WAVE=os.path.join(HERE, "wave_stub.py"), FAKE_NO_N="1" if a.no_n else "", FAKE_FULL="1" if a.full else "",
                   FAKE_NO_CKSUM="1" if a.no_cksum else "", FAKE_NO_FTP="1" if a.no_ftp else "",
                   FAKE_FTP=os.path.join(HERE, "ftp_stub.py"), FAKE_FTP_HANG=str(a.ftp_hang), FAKE_ID=str(peer[1]), FAKE_STDIO=str(a.stdio),
                   MSYS2_ARG_CONV_EXCL="*", MSYS_NO_PATHCONV="1")
        p = subprocess.Popen([a.bash, "--noprofile", "--norc", "-s"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, env=env, bufsize=0)
        p.stdin.write((INIT + "\n").encode())

        go = threading.Event()

        def pump():
            last = b""
            try:
                while True:
                    d = p.stdout.read(4096)
                    if not d:
                        break
                    if b"CTGO_" in last + d:
                        go.set()
                    last = d[-8:]
                    c.sendall(d.replace(b"\n", b"\r\n"))
            except OSError:
                pass
        threading.Thread(target=pump, daemon=True).start()

        buf = buf.split(b"\n", 1)[1]
        rows, asks, lose, jam = 0, False, False, False       # rows > 0：正在收音频数据
        while True:
            while b"\n" in buf:
                line, buf = buf.split(b"\n", 1)
                if rows:
                    rows += 1
                    if jam and rows == (40 if jam is True else 280):
                        print("jam", peer, flush=True)
                        time.sleep(60)
                    if line == b"CTEND":
                        rows = 0
                    elif asks and not go.is_set():
                        print("early data dropped", peer, flush=True)
                        continue
                    elif lose and rows == 6:
                        line = line[:30] + line[31:]
                else:
                    if len(line) > 254:
                        print("line too long", len(line), peer, flush=True)
                        line = line[:254]
                    c.sendall(line + b"\r\n")
                    flow = b'"$CTF"' in line
                    asks = b'"$CTA"' in line or flow
                    if asks or b"; awk '/^CTEND" in line:
                        rows, lose, jam = 1, False, False
                        go.clear()
                    line = line.replace(b"/bin/wave", b"fakewave").replace(b"/tmp/ct_", posix(SHARE).encode() + b"/ct_").replace(b"/usr/nfs_share/common/", posix(SHARE).encode() + b"/").replace(b"/etc/nobo_audio/", posix(SHARE).encode() + b"/nobo/")
                    if a.no_go:
                        line = line.replace(b'print g>"/dev/stderr"', b"")
                    if a.slow_go and asks:
                        a.slow_go = False
                        line = line.replace(b"; awk ", b"; sleep 3.4; awk ", 1)
                    if flow:
                        with count:
                            flows[0] += 1
                            if str(flows[0]) in a.flow_jam.split(","):
                                jam = "flow"
                    elif b"; awk " in line:
                        with count:
                            part = b"conv=notrunc" in line
                            n = writes if part else ups
                            n[0] += 1
                            lose = str(n[0]) in (a.lose if part else a.lose_up).split(",")
                            jam = not part and str(n[0]) in a.jam_up.split(",")
                            if str(n[0]) in (a.stall if part else a.stall_up).split(","):
                                line = line.replace(b"| dd of=", b"| hang dd of=") if part else line.replace(b"; awk ", b"; hang; awk ", 1)
                    if a.stale and b"conv=notrunc" in line:
                        line = re.sub(rb"dd of=(\S+) ", rb"dd of=\1.stale ", line)
                p.stdin.write(line + b"\n")
            d = c.recv(65536)
            if not d:
                break
            # 去掉客户端回应的 telnet 协商
            buf += re.sub(rb"\xff[\xfb-\xfe].", b"", d, flags=re.S)
            if b"\x03" in buf:
                # 终端收到 Ctrl+C：前面排着没读的字作废，正在跑的命令收到中断
                buf = buf[buf.rindex(b"\x03") + 1:]
                open(os.path.join(SHARE, ".int_%d" % peer[1]), "w").close()
    except (OSError, ValueError) as e:
        print("conn end", peer, e, flush=True)
    finally:
        if p:
            p.kill()
        c.close()
        if free:
            with count:
                users[0] -= 1


def beat():
    while True:
        try:
            open(os.path.join(SHARE, ".beat"), "w").close()
        except OSError:
            pass
        time.sleep(3)


threading.Thread(target=beat, daemon=True).start()
s = socket.socket()
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
if a.jam_up:
    s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 8192)      # 电脑的缓冲大得能装下整段，那样发的一头感觉不到卡
s.bind((a.host, a.port))
s.listen(16)
print("fake qnx on", a.host, a.port, "share", SHARE, flush=True)
while True:
    conn, peer = s.accept()
    threading.Thread(target=serve, args=(conn, peer), daemon=True).start()
