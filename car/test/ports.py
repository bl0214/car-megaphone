"""挑一段空着的端口，打印第一个。Windows 会把一段一段的端口留给自己，撞上了怎么也连不上。
用法: ports.py <从哪开始> <要几个>    后面加 1000（单独重跑）、30000（假喇叭）的那几段也要空着，见 test.sh 和 ext_test.sh"""
import socket, sys

start, n = map(int, sys.argv[1:])


def free(p):
    with socket.socket() as s:
        try: s.bind(('127.0.0.1', p))
        except OSError: return False
        return True


for base in range(start, 34000, 1200):
    if all(free(base + more + i) for more in (0, 1000, 30000, 31000) for i in range(n)): print(base); break
else: sys.exit('找不到一段空着的端口')
