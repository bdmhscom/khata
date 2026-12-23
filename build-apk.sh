#!/usr/bin/env bash
set -euo pipefail

echo "=== Khata Android APK Builder ==="
echo "Requirements: Node.js 20+, Java 21, and Android SDK (ANDROID_HOME set)."
echo ""

echo "[1/5] Installing npm dependencies..."
npm install --legacy-peer-deps --no-audit --no-fund

echo "[2/5] Installing Capacitor 7 Android packages..."
npm install --legacy-peer-deps --no-audit --no-fund @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7

echo "[3/5] Building production web bundle..."
npm run build

echo "[4/5] Preparing Android project..."
if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android

echo "[5/5] Compiling Debug APK..."
cd android
chmod +x gradlew
./gradlew assembleDebug --no-daemon

echo ""
echo "DONE! Your APK file is ready at:"
echo "  android/app/build/outputs/apk/debug/app-debug.apk"
