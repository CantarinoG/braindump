#!/usr/bin/env bash
# Builds the debug APK and installs it on a USB-connected phone (USB debugging on), via adb in Docker.
set -euo pipefail
cd "$(dirname "$0")"

./build-apk.sh assembleDebug

docker run --rm \
  -v /dev/bus/usb:/dev/bus/usb \
  -v braindump-adb-keys:/root/.android \
  -v "$PWD":/project \
  --device-cgroup-rule='c 189:* rmw' \
  braindump-android-builder \
  adb install -r /project/android/app/build/outputs/apk/debug/app-debug.apk

echo "Installed on device."
