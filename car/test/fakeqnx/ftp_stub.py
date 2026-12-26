"""车外 ftp 命令的替身：只管 ftp -o <文件> http://地址:端口/路径 这一种用法。

软件跑在安卓模拟器里时，电脑够不着它的地址：先 adb forward 那几个端口，再设 FAKE_HTTP_HOST=127.0.0.1。
"""
import http.client, os, sys, urllib.parse
out, url = sys.argv[1], urllib.parse.urlsplit(sys.argv[2])
if out.startswith("/"):
    out = out[1].upper() + ":" + out[2:]
c = http.client.HTTPConnection(os.environ.get("FAKE_HTTP_HOST") or url.hostname, url.port, timeout=10)
c.request("GET", url.path)
r = c.getresponse()
if r.status != 200:
    sys.exit(1)
with open(out, "wb") as f:
    f.write(r.read())
