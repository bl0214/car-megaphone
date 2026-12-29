"""车外喇叭替身：按真实 wave 的方式读文件、按真实时间「播放」，把听到的内容记下来。

与 QNX 官方 wave.c 一致的几点：
  · 打开时核对 WAV 头里的长度，比文件大就报错退出；
  · 先读满声卡缓冲才出声，之后一边播一边往前读（默认缓冲约 2.7 秒，-n 可以限制）；
  · 喇叭同一时刻只能被一个进程占用，占用时直接失败退出；
  · 放到一半文件被截短了，读不到就停，已经读进来的放完。
和实车一致的一点：车外喇叭是声卡 0:4。没写 -a、写成别的，照样放完、不报错，只是车外没有声音。
记录: <共享目录>/.play/<开始毫秒>_<pid>.pcm 与同名 .txt（每次启动一行摘要）。没放到车外喇叭的记在 .inside
"""
import os, socket, struct, sys, time

t_open = time.time()
if os.environ.get("FAKE_NATIVE"):          # Python 自己启动要零点几秒，真的 wave 不用：从进程创建那一刻算起
    import ctypes
    ft = [ctypes.c_uint64() for _ in range(4)]
    k = ctypes.WinDLL("kernel32"); k.GetCurrentProcess.restype = ctypes.c_void_p
    k.GetProcessTimes(ctypes.c_void_p(k.GetCurrentProcess()), *[ctypes.byref(x) for x in ft])
    t_open = min(t_open, ft[0].value / 1e7 - 11644473600)
share, args = sys.argv[1], sys.argv[2:]
frag, frags, path, card, i = 768, 56, None, "", 0
while i < len(args):
    x = args[i]
    if x == "-f": frag = int(args[i + 1]); i += 2
    elif x == "-n":
        if os.environ.get("FAKE_NO_N"):
            print("wave: unknown option -- n"); sys.exit(1)
        frags = int(args[i + 1]) - 1; i += 2
    elif x.startswith("-a"): card = x[2:]; i += 1
    elif x.startswith("-"): i += 1
    else: path = x; i += 1
if path.startswith("/"):
    path = path[1].upper() + ":" + path[2:]

play, run = os.path.join(share, ".play" if card == "0:4" else ".inside"), os.path.join(share, ".run")
os.makedirs(play, exist_ok=True); os.makedirs(run, exist_ok=True)
stamp = "%d_%d" % (int(t_open * 1000), os.getpid())
log = open(os.path.join(play, stamp + ".txt"), "w", encoding="utf-8")


def note(s):
    log.write(s + "\n"); log.flush()


note("args " + " ".join(args))
dev = socket.socket()                      # 端口当独占锁用：进程一结束就自动释放
try:                                       # FAKE_MIX=1 模拟喇叭允许两个声音叠着放
    dev.bind(("127.0.0.1", 0 if os.environ.get("FAKE_MIX") else int(os.environ.get("FAKE_DEV", "23999"))))
except OSError:
    note("busy"); print("snd_pcm_open failed: Device or resource busy"); sys.exit(1)

f = open(path, "rb", buffering=int(os.environ.get("FAKE_STDIO") or 1024))
head = f.read(44)
size = struct.unpack("<I", head[40:44])[0]
if head[:4] != b"RIFF" or size == 0 or size > os.path.getsize(path) - 44:
    note("conflict %d %d" % (size, os.path.getsize(path)))
    print("wave data size conflicts with file size"); sys.exit(1)

period = frag / (2.0 * struct.unpack("<I", head[24:28])[0])
t0 = (t_open if os.environ.get("FAKE_NATIVE") else time.time()) + 0.045     # 打开声卡的开销
note("start %.3f size %d" % (t0, size))
cap = open(os.path.join(play, stamp + ".pcm"), "wb", buffering=0)
done = n = 0
while done < size:
    due = t0 + max(0, n - frags) * period  # 第 n 块什么时候被读走
    d = due - time.time()
    if d > 0:
        time.sleep(d)
    b = f.read(min(frag, size - done))
    if not b:
        note("eof"); break
    cap.write(b); done += len(b); n += 1
left = t0 + n * period - time.time()
if left > 0:
    time.sleep(left)
note("end %.3f played %d" % (time.time(), done))
