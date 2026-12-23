# How to Build the Khata Android APK

This folder is the **complete standalone Khata Android APK project** (React + Vite + Tailwind + Firebase Auth & Cloud Sync + Capacitor 7 config).

Package ID: `com.khata.finance` · App Name: `Khata`

---

## Option 1: Build APK Free in the Cloud (NO Android Studio / NO Java Needed!)

Use GitHub Actions to compile the real `.apk` automatically on GitHub's servers:

1. Create a free repository at **https://github.com/new** (e.g., `khata-app`).
2. Extract this `.zip` file and upload **all files and folders** (including the hidden `.github/workflows/build-apk.yml` folder) to your new GitHub repository.
   - Easiest via Git:
     ```bash
     git init
     git add .
     git commit -m "Khata Android APK project"
     git branch -M main
     git remote add origin https://github.com/YOUR_USERNAME/khata-app.git
     git push -u origin main
     ```
3. Open your repository on GitHub → click the **Actions** tab.
4. Click **Build Khata Android APK** (it starts automatically on push, or click **Run workflow**).
5. Wait ~3–4 minutes until the green checkmark appears.
6. Scroll down to **Artifacts** and click **Khata-Android-APK** to download the `.zip` containing `app-debug.apk`.
7. Copy `app-debug.apk` to your Android phone and tap it to install! *(Enable "Install unknown apps" if Android asks.)*

---

## Option 2: Build APK on Your Computer (One Command)

### Requirements
- **Node.js 22+** (https://nodejs.org)
- **Java JDK 21** (https://adoptium.net)
- **Android Studio** (with Android SDK & Platform Tools installed)

### On Windows
Double-click **`build-apk.bat`** in this folder.

### On macOS / Linux
Open Terminal in this folder and run:
```bash
chmod +x build-apk.sh
./build-apk.sh
```

When finished, your installable APK is located at:
```
android/app/build/outputs/apk/debug/app-debug.apk
```

---

## Option 3: Create a Signed Release APK (for Play Store / Sharing)

1. Run Option 2 once (or run `npm install --legacy-peer-deps && npm install --legacy-peer-deps @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7 && npm run build && npx cap add android && npx cap sync android`).
2. Open the project in Android Studio:
   ```bash
   npx cap open android
   ```
3. In Android Studio menu: **Build → Generate Signed Bundle / APK…**
4. Choose **APK**, create or select your keystore file, select **release**, and click **Create**.
5. Output APK: `android/app/release/app-release.apk`.

---

## Firebase Signup, Login & Cloud Sync Checklist

Before distributing the APK, open your Firebase Console for project **`gen-lang-client-0728018562`**:

1. **Email/Password Signup & Login:**
   Go to **Authentication → Sign-in method → Email/Password** → turn **Enable** on → **Save**.
2. **Google Sign-In inside the Android APK:**
   Go to **Project Settings → General → Your apps → Add app → Android**:
   - Package name: `com.khata.finance`
   - Paste your debug/release **SHA-1** fingerprint.
   - *(Tip: get your debug SHA-1 by running `cd android && ./gradlew signingReport`.)*
3. **Firestore Security Rules:**
   `firestore.rules` is included in this folder. Review and harden the rules before sharing broadly.
4. **Authorized Domains:**
   For web / WebView testing, ensure your hosting domain (and `localhost`) is listed under **Authentication → Settings → Authorized domains**.

---

## Troubleshooting

- **Gradle says wrong Java version:** Install **Java JDK 21** and set `JAVA_HOME` (or select JDK 21 in Android Studio under *Settings → Build, Execution, Deployment → Build Tools → Gradle*).
- **`auth/operation-not-allowed`:** Enable **Email/Password** in Firebase Console → Authentication → Sign-in method.
- **Permission denied on Firestore:** Ensure the signed-in email is verified (`email_verified == true`) and `firestore.rules` is deployed to database `ai-studio-khata-84bded08-c871-4181-a52c-374f0e33a389`.
- **Android Studio can't find `android/` folder:** Run `npx cap add android && npx cap sync android` first after `npm run build`.
