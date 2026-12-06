#!/usr/bin/env bash
# One-time: creates the Android release signing key and stores it as GitHub
# repo secrets so the "Android release" workflow can sign APKs.
# A backup goes to ~/.local/share/braindump-signing/. Keep it: without this
# key, future APKs can't update the installed app (you'd have to reinstall).
set -euo pipefail
cd "$(dirname "$0")/.."
D="$HOME/.local/share/braindump-signing"
mkdir -p "$D" && chmod 700 "$D"
if [ -f "$D/release.jks" ]; then
  echo "Using existing key in $D"
  PW=$(cat "$D/password.txt")
else
  PW=$(openssl rand -base64 24 | tr -d '/+=')
  printf '%s' "$PW" > "$D/password.txt"
  docker build -q -t braindump-android-builder -f docker/Dockerfile docker >/dev/null
  docker run --rm --user "$(id -u):$(id -g)" -v "$D":/k braindump-android-builder \
    keytool -genkeypair -keystore /k/release.jks -storetype PKCS12 -alias braindump \
      -keyalg RSA -keysize 4096 -validity 36500 -storepass "$PW" -dname "CN=braindump"
  chmod 600 "$D/release.jks" "$D/password.txt"
fi
base64 -w0 "$D/release.jks" | gh secret set ANDROID_KEYSTORE_BASE64
printf '%s' "$PW" | gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS --body braindump
echo "Signing secrets set; key backup is in $D"
gh workflow run android-release.yml && echo "Started the first release build: gh run watch"
