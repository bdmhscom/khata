import React, { useState } from 'react';
import { Check, Copy, Download, FileArchive, ShieldCheck, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export const AndroidApkGuide: React.FC = () => {
  const [copied, setCopied] = useState<string | null>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-khata-app.run.app';

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(id);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const downloadCapacitorConfig = () => {
    const config = {
      appId: 'com.khata.finance',
      appName: 'Khata',
      webDir: 'dist',
      bundledWebRuntime: false,
      backgroundColor: '#090a14',
      server: {
        androidScheme: 'https',
        cleartext: false,
      },
      android: {
        allowMixedContent: false,
        captureInput: true,
        webContentsDebuggingEnabled: false,
      },
    };
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'capacitor.config.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const capacitorInstallCmd =
    'npm i --legacy-peer-deps @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7 && npx cap add android';
  const capacitorBuildCmd = 'npm run android:sync && npm run android:open';
  const bubblewrapCmd = `npm i -g @bubblewrap/cli && bubblewrap init --manifest ${origin}/manifest.webmanifest && bubblewrap build`;

  return (
    <section className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/10 to-[#121424] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/25 text-violet-200">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Android APK Build Kit (with Auth &amp; Cloud Sync)</h3>
            <p className="mt-0.5 text-xs text-slate-300">
              Download the complete standalone Android APK project ZIP (includes Capacitor config, Windows/Mac build scripts, GitHub Actions cloud APK builder, and step-by-step guide).
            </p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <a
            href="/downloads/khata-android-apk-project.zip"
            download="khata-android-apk-project.zip"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-teal-500 px-3.5 text-xs font-bold text-white shadow-lg transition hover:opacity-95 whitespace-nowrap"
          >
            <FileArchive className="h-4 w-4" />
            <span>Download APK Project (.zip)</span>
          </a>
          <PWAInstallButton />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-white/8 bg-black/25 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">Option 1: Standalone Project ZIP / Android Studio</p>
            <button
              type="button"
              onClick={downloadCapacitorConfig}
              className="inline-flex items-center gap-1 rounded-lg border border-violet-400/30 bg-violet-500/15 px-2 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 whitespace-nowrap"
            >
              <Download className="h-3 w-3" />
              config.json
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Upload the ZIP to GitHub to auto-build <code className="font-mono text-emerald-300">app-debug.apk</code> in the cloud via Actions — or run <code className="font-mono text-slate-300">build-apk.bat</code> / <code className="font-mono text-slate-300">build-apk.sh</code> locally.
          </p>
          <div className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/40 p-2">
            <code className="flex-1 truncate font-mono text-xs text-violet-200">
              {capacitorInstallCmd}
            </code>
            <button
              type="button"
              onClick={() => copyText('cap1', capacitorInstallCmd)}
              className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Copy Capacitor install command"
            >
              {copied === 'cap1' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/40 p-2">
            <code className="flex-1 truncate font-mono text-xs text-teal-200">
              {capacitorBuildCmd}
            </code>
            <button
              type="button"
              onClick={() => copyText('cap2', capacitorBuildCmd)}
              className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Copy Capacitor build command"
            >
              {copied === 'cap2' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/8 bg-black/25 p-4 space-y-2.5">
          <p className="text-xs font-bold text-white">Option 2: PWABuilder / Bubblewrap TWA (.apk)</p>
          <p className="text-xs text-slate-400">
            Lightweight Play Store–ready APK wrapping this hosted PWA and its Firebase Signup/Login flow.
          </p>
          <div className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/40 p-2">
            <code className="flex-1 truncate font-mono text-xs text-teal-200">
              {bubblewrapCmd}
            </code>
            <button
              type="button"
              onClick={() => copyText('bw', bubblewrapCmd)}
              className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Copy Bubblewrap command"
            >
              {copied === 'bw' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-teal-500/20 bg-teal-500/8 p-2.5 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-teal-300 mt-0.5" />
            <span>
              In Firebase Console → Authentication → Sign-in method, enable <strong>Email/Password</strong> for email signup, and register your Android app&apos;s SHA-1 fingerprint for Google Sign-In inside the APK.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
