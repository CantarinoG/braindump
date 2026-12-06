#!/usr/bin/env bash
# Builds the Android APK inside Docker: nothing but Docker is needed on the host.
#   ./build-apk.sh                 -> debug APK
#   ./build-apk.sh assembleRelease -> release build
# The APK ends up in android/app/build/outputs/apk/
set -euo pipefail
cd "$(dirname "$0")"

IMAGE_NAME="braindump-android-builder"
TASK="${1:-assembleDebug}"

[ -f .env ] || { echo "Missing .env (copy .env.example and fill in your Supabase URL/key)"; exit 1; }

docker build -q -t "$IMAGE_NAME" -f docker/Dockerfile docker >/dev/null

docker run --rm \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp/home \
  -e GRADLE_USER_HOME=/gradle-cache \
  -e ANDROID_USER_HOME=/gradle-cache/android \
  -e npm_config_cache=/gradle-cache/npm \
  -v "$PWD":/project \
  -v braindump-gradle-cache:/gradle-cache \
  -w /project \
  "$IMAGE_NAME" \
  bash -c "
    set -e
    [ -d node_modules ] || npm ci
    npm run build
    [ -d android ] || npx cap add android
    npx cap sync android
    cd android && ./gradlew $TASK --no-daemon --console=plain
  "

echo ""
echo "Done:"
find android/app/build/outputs/apk -name '*.apk' 2>/dev/null
