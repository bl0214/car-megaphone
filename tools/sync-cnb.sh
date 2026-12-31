#!/usr/bin/env bash
# 把发布好的安装包和 update.json 自动同步到国内 CNB 加速镜像（cnb.cool）。
# 需在仓库 Secrets 中配置 CNB_TOKEN（访问令牌勾选 repo-code:rw 与 repo-release:rw）。
# 用法: NAME=1.10.7 LAST= tools/sync-cnb.sh <放安装包的目录>
set -Eeuo pipefail
trap 'echo "::error::sync-cnb.sh 第 $LINENO 行出错：$BASH_COMMAND"' ERR
: "${NAME:?}"

[ -n "${CNB_TOKEN:-}" ] || { echo "::notice::未配置 CNB_TOKEN，跳过同步 CNB 加速镜像"; exit 0; }

DIR=$1
V=$NAME
REPO=${CNB_REPO:-shimmerjordan/car-megaphone}
API="https://api.cnb.cool/$REPO"
CAR="car-megaphone-car-$V.apk"
PHONE="car-megaphone-phone-$V.apk"

[ -f "$DIR/$CAR" ] && [ -f "$DIR/$PHONE" ] || { echo "::notice::缺少正式签名包，跳过同步 CNB 镜像"; exit 0; }

OLD=''
[ "$(date -u +%Y%m%d)" -ge 20270112 ] || OLD=CarTalk
N=$(bash tools/version.sh notes "$V" "${LAST:-}")
SHOW=$(bash tools/version.sh show "$V")

FILES=("$DIR/$CAR" "$DIR/$PHONE")
for w in car phone; do
  if [ -n "$OLD" ]; then
    [ -f "$DIR/$OLD-$w-$V.apk" ] || cp "$DIR/car-megaphone-$w-$V.apk" "$DIR/$OLD-$w-$V.apk"
    FILES+=("$DIR/$OLD-$w-$V.apk")
  fi
done
if [ ! -f "$DIR/update.json" ]; then
  python3 -I - "$V" "$N" "$DIR/${OLD:-car-megaphone}-car-$V.apk" "$DIR/${OLD:-car-megaphone}-phone-$V.apk" > "$DIR/update.json" <<'PY'
import sys, json, os, hashlib
one = lambda p: {'name': os.path.basename(p), 'size': os.path.getsize(p), 'sha': hashlib.sha256(open(p, 'rb').read()).hexdigest()}
ver, notes, car, phone = sys.argv[1:]
print(json.dumps({'ver': ver, 'notes': notes, 'car': one(car), 'phone': one(phone)}, ensure_ascii=False, indent=1))
PY
fi
FILES+=("$DIR/update.json")

# 1. 同步主干和本次发布标签到 CNB（用 http.extraHeader，不把 Token 放进 URL）
AUTH_B64=$(printf 'cnb:%s' "$CNB_TOKEN" | base64 | tr -d '\r\n')
git tag -f "v$V" HEAD
git -c "http.https://cnb.cool/.extraHeader=Authorization: Basic $AUTH_B64" push --force "https://cnb.cool/$REPO.git" "HEAD:refs/heads/main" "refs/tags/v$V:refs/tags/v$V" || {
  echo "::error::推送代码/标签到 CNB 失败，请检查 CNB_TOKEN 是否勾选了 repo-code:rw 权限"
  exit 1
}

# 2. 创建或更新 CNB Release，并上传全部附件（APK + update.json）
python3 -I - "$API" "$REPO" "v$V" "鸣野 $SHOW" "$N" "${FILES[@]}" <<'PY'
import json, os, subprocess, sys, urllib.error, urllib.request

api, repo, tag, title, body, *files = sys.argv[1:]
token = os.environ['CNB_TOKEN']
hdrs = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.cnb.api+json',
    'User-Agent': 'CarTalk-CI',
}

def call(method, url, payload=None, allow_404=False):
    data = None
    h = dict(hdrs)
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode('utf-8', 'replace').strip()
            return r.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        err = e.read().decode('utf-8', 'replace')
        if allow_404 and e.code == 404:
            return 404, {}
        print(f'::error::CNB API {method} {url} 返回 {e.code}（请检查 CNB_TOKEN 的 repo-release:rw 权限）: {err[:400]}', file=sys.stderr)
        sys.exit(1)

status, rel = call('GET', f'{api}/-/releases/tags/{tag}', allow_404=True)
form = {
    'name': title,
    'body': body,
    'draft': False,
    'prerelease': False,
    'make_latest': 'true',
}
if status == 404:
    form['tag_name'] = tag
    form['target_commitish'] = 'main'
    _, rel = call('POST', f'{api}/-/releases', form)
    print(f'已创建 CNB Release: {tag} (id={rel["id"]})')
else:
    call('PATCH', f'{api}/-/releases/{rel["id"]}', form)
    print(f'已更新 CNB Release: {tag} (id={rel["id"]})')

rid = rel['id']
for path in files:
    name = os.path.basename(path)
    size = os.path.getsize(path)
    _, up = call('POST', f'{api}/-/releases/{rid}/asset-upload-url', {
        'asset_name': name,
        'size': size,
        'overwrite': True,
        'ttl': 0,
    })
    upload_url = up['upload_url']
    verify_url = up['verify_url']
    if verify_url.startswith('/'):
        verify_url = 'https://api.cnb.cool' + verify_url
    if 'ttl=' not in verify_url:
        verify_url += ('&' if '?' in verify_url else '?') + 'ttl=0'
    print(f'上传 {name} ({size} bytes) ...')
    cmd = ['curl', '-fsS', '--retry', '3', '--retry-delay', '3', '-X', 'PUT', '-T', path]
    if 'content-type' in upload_url.lower():
        cmd += ['-H', 'Content-Type: application/octet-stream']
    cmd.append(upload_url)
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(f'::error::上传 {name} 到 CNB 存储失败 (rc={r.returncode}): {r.stderr[:400]}', file=sys.stderr)
        sys.exit(1)
    call('POST', verify_url)
    print(f'  完成 {name}')

# 3. 匿名抽检一次国内直链是否立即可用
check_url = f'https://cnb.cool/{repo}/-/releases/latest/download/update.json'
req = urllib.request.Request(check_url, headers={'User-Agent': 'CarTalk'})
with urllib.request.urlopen(req, timeout=30) as r:
    got = json.loads(r.read().decode('utf-8'))
    assert got.get('ver') == tag.lstrip('v'), f"CNB latest update.json 版本不对: {got.get('ver')} vs {tag}"
print(f'CNB 匿名直链核对通过: {check_url} (ver={got["ver"]})')
PY
