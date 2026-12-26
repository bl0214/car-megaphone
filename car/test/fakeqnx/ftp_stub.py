"""车外 ftp 命令的替身：只管 ftp -o <文件> http://地址:端口/路径 这一种用法。"""
import http.client, sys, urllib.parse
out, url = sys.argv[1], urllib.parse.urlsplit(sys.argv[2])
if out.startswith("/"):
    out = out[1].upper() + ":" + out[2:]
c = http.client.HTTPConnection(url.hostname, url.port, timeout=10)
c.request("GET", url.path)
r = c.getresponse()
if r.status != 200:
    sys.exit(1)
with open(out, "wb") as f:
    f.write(r.read())
