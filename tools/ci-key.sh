#!/usr/bin/env bash
# GitHub Actions 里准备签名密钥，放进 KEYS 指的空目录。
# 仓库的 Secrets 配了 SIGN_KEYSTORE_BASE64 和 SIGN_PASSWORD 就用它们；没配（或者是别人提的 PR，
# 拿不到 Secrets）就现做一把临时的：能装，但不能覆盖用正式密钥签的版本。
# 最后打印包名后缀：正式的为空，临时的是 -testkey
set -euo pipefail
: "${KEYS:?}" "${JAVA_HOME:?}"
mkdir -p "$KEYS"
[ -z "$(ls -A "$KEYS")" ] || { echo "$KEYS 不是空的，不敢动" >&2; exit 1; }
if [ -n "${SIGN_KEYSTORE_BASE64:-}" ] && [ -n "${SIGN_PASSWORD:-}" ]; then
  printf %s "$SIGN_KEYSTORE_BASE64" | tr -d '\r\n ' | base64 -d > "$KEYS/tank400-sign.jks"
  printf %s "$SIGN_PASSWORD" > "$KEYS/password.txt"
else
  echo "::warning::没有配置签名密钥，这次用临时密钥签名：能安装，但不能覆盖已经装着的正式版" >&2
  openssl rand -hex 16 | tr -d '\r\n' > "$KEYS/password.txt"
  "$(cygpath -u "$JAVA_HOME")/bin/keytool" -genkeypair -keystore "$(cygpath -m "$KEYS/tank400-sign.jks")" -storetype PKCS12 \
    -storepass:file "$(cygpath -m "$KEYS/password.txt")" -alias test -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=CarTalk test build" >&2
  echo "-testkey"
fi
