import React, { useState } from 'react';
import { Smartphone, X, WifiOff, Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useAndroidAppUpdate } from '../contexts/AndroidUpdateContext';
import {
  isCapacitorNativePlatform,
  triggerHapticFeedback,
} from '../utils/nativeAppBridge';
import { OneClickLogoIcon } from './OneClickLogo';

interface PWAInstallButtonProps {
  variant?: 'default' | 'subtle' | 'sidebar';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'default' }) => {
  const { isAppMode, isInstalled, isIOS } = usePWAInstall();
  const { versionLabel, apkDownloadFilename, resolvedApkDownloadUrl } =
    useAndroidAppUpdate();
  const [showGuide, setShowGuide] = useState(false);

  if (isCapacitorNativePlatform() || isAppMode || isInstalled) {
    return null;
  }

  const buttonClasses =
    variant === 'sidebar'
      ? 'w-full min-h-[48px] flex flex-col items-start justify-center gap-1 rounded-xl border border-emerald-400/45 bg-gradient-to-r from-[#0A1E46] to-[#112A5E] px-3 py-2.5 text-left text-xs font-semibold text-white hover:from-[#132c5e] hover:to-[#18387A] shadow-md shadow-emerald-500/10 transition-all max-w-full cursor-pointer'
      : variant === 'subtle'
        ? 'inline-flex min-h-[44px] max-w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-emerald-400/55 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0A1E46] hover:bg-emerald-50 shadow-md shadow-emerald-500/15 transition-all cursor-pointer'
        : 'inline-flex min-h-[44px] max-w-full flex-wrap items-center justify-center gap-2 rounded-xl bg-[#0A1E46] border border-emerald-400/40 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#132c5e] shadow-md shadow-emerald-500/15 transition-all cursor-pointer';

  const iosButtonClasses =
    variant === 'sidebar'
      ? 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0A1E46] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'subtle'
        ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0A1E46] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0A1E46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#132c5e] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      {isIOS ? (
        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(12);
            setShowGuide(true);
          }}
          className={iosButtonClasses}
        >
          <OneClickLogoIcon
            variant={variant === 'default' ? 'dark' : 'light'}
            className="h-5 w-5 rounded-md shrink-0"
          />
          <span>Get App (iOS)</span>
        </button>
      ) : (
        <a
          href={resolvedApkDownloadUrl}
          download={apkDownloadFilename}
          rel="noopener noreferrer"
          onClick={() => triggerHapticFeedback(12)}
          className={buttonClasses}
        >
          {variant === 'sidebar' ? (
            <>
              <span className="inline-flex items-center gap-1.5 w-full">
                <OneClickLogoIcon variant="dark" className="h-4 w-4 rounded shrink-0" />
                <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white shadow-sm shadow-emerald-500/40 animate-pulse">
                  <span>🆕 NEW UPDATE {versionLabel}</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white leading-tight">
                <Download className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                <span>Download {versionLabel}</span>
              </span>
              <span className="pl-5 text-[10px] font-mono font-medium text-cyan-200/90 truncate max-w-full">
                {apkDownloadFilename}
              </span>
            </>
          ) : (
            <>
              <OneClickLogoIcon
                variant={variant === 'default' ? 'dark' : 'light'}
                className="h-5 w-5 rounded-md shrink-0"
              />
              <span className="inline-flex items-center rounded-md bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white shadow-sm shadow-emerald-500/40 animate-pulse shrink-0">
                🆕 NEW UPDATE {versionLabel}
              </span>
              <span className="flex flex-col items-start text-left leading-tight">
                <span className="inline-flex items-center gap-1 font-extrabold">
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>Download {versionLabel}</span>
                </span>
                <span
                  className={
                    variant === 'subtle'
                      ? 'text-[10px] font-mono font-semibold text-slate-500'
                      : 'text-[10px] font-mono font-medium text-cyan-200/90'
                  }
                >
                  {apkDownloadFilename}
                </span>
              </span>
            </>
          )}
        </a>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#030712]/85 backdrop-blur-md p-3 sm:p-4 pb-safe no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-cyan-500/40 bg-gradient-to-b from-[#0B1F51] via-[#091538] to-[#060D1F] p-5 sm:p-6 text-white shadow-2xl shadow-black/80 backdrop-blur-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/40 bg-[#0A1328] overflow-hidden shrink-0 shadow-lg">
                  <OneClickLogoIcon variant="dark" className="h-full w-full rounded-2xl" />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                    <Smartphone className="h-3 w-3" />
                    <span>{isIOS ? 'iPhone & iPad App' : 'OneClick App'}</span>
                  </span>
                  <h3
                    id="pwa-install-title"
                    className="font-display text-lg sm:text-xl font-bold tracking-tight text-white"
                  >
                    {isIOS ? 'Install OneClick on iPhone' : 'Install OneClick App in 1 Tap'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isIOS
                      ? 'Add OneClick to your iPhone / iPad home screen for instant full-screen access.'
                      : 'Install safely from your browser — zero APK download and zero warnings.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white cursor-pointer shrink-0 transition-colors"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="space-y-3 pt-1">
              {isIOS ? (
                <>
                  <div className="rounded-2xl border border-cyan-500/35 bg-[#070E24] p-4 space-y-2">
                    <p className="text-xs font-bold text-cyan-300 flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-cyan-500 text-[11px] font-extrabold text-[#060D1F]">
                        1
                      </span>
                      <span>Tap the Safari Share Icon</span>
                    </p>
                    <p className="text-xs text-slate-200 leading-relaxed pl-7">
                      Tap the <strong className="text-white">Share button (<span className="font-mono text-cyan-300">⬆️</span>)</strong> at the bottom center of your Safari toolbar (or top-right on iPad).
                    </p>
                  </div>

                  <div className="rounded-2xl border border-orange-500/35 bg-[#070E24] p-4 space-y-2">
                    <p className="text-xs font-bold text-orange-300 flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 text-[11px] font-extrabold text-[#060D1F]">
                        2
                      </span>
                      <span>Select &quot;Add to Home Screen&quot;</span>
                    </p>
                    <p className="text-xs text-slate-200 leading-relaxed pl-7">
                      Scroll down the share sheet and tap <strong className="text-white">&quot;Add to Home Screen&quot;</strong>, then tap <strong className="text-emerald-300">&quot;Add&quot;</strong> at top right. The OneClick app icon will appear instantly on your home screen!
                    </p>
                  </div>

                  {/* In-App Browser Warning Tip */}
                  <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed">
                    <strong className="text-white">Safari Browser Tip:</strong> If you opened this link from WhatsApp or Facebook in-app browser, tap the <span className="font-mono text-amber-300">···</span> or share menu at top/bottom right and choose <strong className="text-white">&quot;Open in Safari&quot;</strong> first to install.
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-cyan-500/35 bg-[#070E24] p-4 space-y-2">
                  <p className="text-xs font-bold text-cyan-300">Android Chrome Instructions</p>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Tap the <strong className="text-white">3 dots (⋮)</strong> at top-right of Chrome → Tap <strong className="text-orange-400">&quot;Install app&quot;</strong> (or <strong className="text-orange-400">&quot;Add to Home screen&quot;</strong>).
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[46px] w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-95 px-5 py-3 text-sm font-bold text-white shadow-lg transition-transform cursor-pointer"
              >
                Got It / ठीक है
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [wasOffline, setWasOffline] = React.useState(false);
  const [showBackOnline, setShowBackOnline] = React.useState(false);

  React.useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
      setShowBackOnline(false);
    } else if (wasOffline) {
      setShowBackOnline(true);
      const timer = window.setTimeout(() => {
        setShowBackOnline(false);
        setWasOffline(false);
      }, 2600);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  if (isOnline && !showBackOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(4.7rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 sm:left-4 sm:right-auto z-[75] flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs font-semibold text-white shadow-2xl shadow-black/50 backdrop-blur-xl no-print ${
        !isOnline
          ? 'border-amber-400/45 bg-[#0B1736]/95'
          : 'border-emerald-400/45 bg-emerald-950/95'
      }`}
    >
      {!isOnline ? (
        <>
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 shrink-0">
            <WifiOff className="h-3.5 w-3.5" />
          </span>
          <span>No Internet Connection — Showing Cached Plan Details</span>
        </>
      ) : (
        <>
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="text-emerald-200">Back Online — Syncing Latest Data</span>
        </>
      )}
    </div>
  );
};
