@echo off
setlocal enabledelayedexpansion

echo === Khata Android APK Builder (Windows) ===
echo Requirements: Node.js 20+, Java 21, and Android Studio / Android SDK.
echo.

echo [1/5] Installing npm dependencies...
call npm install --legacy-peer-deps --no-audit --no-fund || goto :error

echo [2/5] Installing Capacitor 7 Android packages...
call npm install --legacy-peer-deps --no-audit --no-fund @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7 || goto :error

echo [3/5] Building production web bundle...
call npm run build || goto :error

echo [4/5] Preparing Android project...
if not exist "android" (
  call npx cap add android || goto :error
)
call npx cap sync android || goto :error

echo [5/5] Compiling Debug APK...
cd android
call gradlew.bat assembleDebug --no-daemon || goto :error

echo.
echo DONE! Your APK file is ready at:
echo   android\app\build\outputs\apk\debug\app-debug.apk
pause
exit /b 0

:error
echo.
echo Build failed. Check that Node.js 20+, Java 21, and Android SDK are installed.
pause
exit /b 1
