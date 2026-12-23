import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded-lg border border-teal-400/30 bg-teal-500/12 px-2.5 py-1.5 text-xs font-semibold text-teal-200 transition hover:bg-teal-500/20 whitespace-nowrap shrink-0'
            : 'inline-flex w-full items-center justify-center gap-2 rounded-xl border border-teal-400/30 bg-teal-500/15 px-3.5 py-2.5 text-xs font-semibold text-teal-100 transition hover:bg-teal-500/25 whitespace-nowrap'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Install Offline'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#141729] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                  <Smartphone className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Install Khata Offline</h3>
                  <p className="text-xs text-slate-400">Runs offline like an app</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-300">
              {isIOS ? (
                <>
                  <p>1. Tap the <strong className="text-white">Share</strong> icon in Safari&apos;s toolbar.</p>
                  <p>2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.</p>
                  <p>3. Launch Khata anytime without an internet connection.</p>
                </>
              ) : (
                <>
                  <p>
                    <strong className="text-white">Android (Chrome):</strong> Tap the browser menu (⋮) and choose <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
                  </p>
                  <p>
                    <strong className="text-white">Desktop (Chrome/Edge):</strong> Click the install icon in the address bar to save Khata for offline use.
                  </p>
                  <p className="text-slate-400">
                    All records stay locally on your device in offline storage until you choose to back them up to Google Drive or download a JSON file.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-white/10 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
