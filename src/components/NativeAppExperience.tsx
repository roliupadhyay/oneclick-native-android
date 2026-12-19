import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useAndroidAppUpdate } from '../contexts/AndroidUpdateContext';
import {
  hideNativeSplashScreen,
  isCapacitorNativePlatform,
  triggerHapticFeedback,
} from '../utils/nativeAppBridge';
import { OneClickLogoIcon } from './OneClickLogo';

const SPLASH_SHOWN_KEY = 'oneclick_cold_splash_shown_v1';
const DOWNLOAD_BANNER_DISMISSED_KEY = 'oneclick_download_banner_dismissed_v1';

/**
 * Crisp Obsidian (#040814) OneClick hand logo + "ONECLICK FIBER" launch screen
 * that seamlessly hands off from Capacitor's native SplashScreen and fades into the app.
 */
export const AppSplashScreen: React.FC<{ isAppMode: boolean }> = ({ isAppMode }) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>(() => {
    if (!isAppMode || typeof window === 'undefined') return 'hidden';
    try {
      if (window.sessionStorage.getItem(SPLASH_SHOWN_KEY) === '1') {
        return 'hidden';
      }
      window.sessionStorage.setItem(SPLASH_SHOWN_KEY, '1');
      return 'visible';
    } catch {
      return 'visible';
    }
  });

  useEffect(() => {
    if (isCapacitorNativePlatform()) {
      void hideNativeSplashScreen(300);
    }
    if (phase === 'hidden') return;
    const isNative = isCapacitorNativePlatform();
    const fadeDelay = isNative ? 950 : 620;
    const hideDelay = isNative ? 1300 : 820;
    const fadeTimer = window.setTimeout(() => setPhase('fading'), fadeDelay);
    const hideTimer = window.setTimeout(() => setPhase('hidden'), hideDelay);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [phase]);

  if (phase === 'hidden') return null;

  return (
    <div
      aria-label="Launching OneClick Fiber App"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#040814] text-white transition-opacity duration-300 select-none ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center px-6 text-center">
        {/* Official OneClick Hand-Click Logo */}
        <div className="relative mb-5">
          <div
            aria-hidden="true"
            className="absolute -inset-4 rounded-3xl bg-[#10B981]/15 blur-2xl"
          />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-cyan-400/35 bg-[#0A1328] shadow-2xl overflow-hidden">
            <OneClickLogoIcon variant="dark" className="h-full w-full rounded-3xl" />
          </div>
        </div>

        <h1 className="font-display text-2xl font-extrabold tracking-[0.14em] uppercase text-white">
          ONECLICK FIBER
        </h1>

        <p className="mt-1.5 text-xs font-medium tracking-wide text-slate-400">
          Kalyan East · Unlimited FTTH Broadband
        </p>
      </div>
    </div>
  );
};

interface PullToRefreshLayerProps {
  onRefresh: () => Promise<void> | void;
}

const PULL_THRESHOLD = 66;
const MAX_PULL_DISTANCE = 104;

/**
 * Smooth native mobile pull-to-refresh gesture at the top of the screen.
 * Refreshes live Firestore plans, active customer status, and service notices with a sleek spinner.
 */
export const PullToRefreshLayer: React.FC<PullToRefreshLayerProps> = ({ onRefresh }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);

  const startYRef = useRef<number | null>(null);
  const thresholdHapticFiredRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(false);
  refreshingRef.current = refreshing;

  useEffect(() => {
    const isInsideModalOrScrollable = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      if (target.closest('[role="dialog"], [aria-modal="true"], input, textarea, select')) {
        return true;
      }
      return false;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (window.scrollY > 2) return;
      if (isInsideModalOrScrollable(e.target)) return;
      startYRef.current = e.touches[0].clientY;
      thresholdHapticFiredRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || refreshingRef.current) return;
      if (window.scrollY > 2) {
        startYRef.current = null;
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }
      const deltaY = e.touches[0].clientY - startYRef.current;
      if (deltaY <= 8) {
        if (pullDistanceRef.current > 0) {
          pullDistanceRef.current = 0;
          setPullDistance(0);
        }
        return;
      }
      // Smooth elastic resistance curve
      const damped = Math.min(MAX_PULL_DISTANCE, Math.round(deltaY * 0.48));
      pullDistanceRef.current = damped;
      setPullDistance(damped);

      if (damped >= PULL_THRESHOLD && !thresholdHapticFiredRef.current) {
        thresholdHapticFiredRef.current = true;
        triggerHapticFeedback('light');
      }
    };

    const handleTouchEnd = () => {
      if (startYRef.current === null) return;
      const dist = pullDistanceRef.current;
      startYRef.current = null;
      pullDistanceRef.current = 0;

      if (dist >= PULL_THRESHOLD && !refreshingRef.current) {
        setRefreshing(true);
        setPullDistance(54);
        triggerHapticFeedback('medium');
        Promise.resolve(onRefresh())
          .catch(() => {})
          .finally(() => {
            window.setTimeout(() => {
              setRefreshing(false);
              setPullDistance(0);
              setJustRefreshed(true);
              triggerHapticFeedback('success');
              window.setTimeout(() => setJustRefreshed(false), 1400);
            }, 320);
          });
      } else {
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [onRefresh]);

  const visible = pullDistance > 6 || refreshing || justRefreshed;
  if (!visible) return null;

  const readyToRelease = pullDistance >= PULL_THRESHOLD;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-[calc(0.65rem+env(safe-area-inset-top,0px))] z-[85] -translate-x-1/2 transition-transform duration-150 no-print"
      style={{
        transform: `translate(-50%, ${refreshing || justRefreshed ? 10 : Math.min(38, Math.round(pullDistance * 0.48))}px)`,
      }}
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0A1328]/95 px-4 py-2 text-xs font-semibold text-white shadow-2xl shadow-black/60 backdrop-blur-xl">
        {refreshing ? (
          <>
            <RefreshCw className="h-3.5 w-3.5 text-[#10B981] animate-spin" />
            <span>Refreshing live status...</span>
          </>
        ) : justRefreshed ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
            <span className="text-emerald-200">Up to date</span>
          </>
        ) : (
          <>
            <ArrowDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                readyToRelease ? 'rotate-180 text-[#10B981]' : 'text-blue-400'
              }`}
            />
            <span>{readyToRelease ? 'Release to refresh' : 'Pull to refresh'}</span>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Sleek Floating "Get App / Download Android App" Banner — shown ONLY in Website Browser Mode (`!isAppMode && !isInstalled`),
 * automatically hidden inside the installed PWA / standalone app mode (`appinstalled` or `display-mode: standalone`).
 */
export const FloatingDownloadAppBanner: React.FC = () => {
  const { isAppMode, isInstalled, isInstallable, isIOS, install } = usePWAInstall();
  const { versionLabel, apkDownloadFilename, resolvedApkDownloadUrl } =
    useAndroidAppUpdate();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DOWNLOAD_BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  // Automatically hide inside Capacitor Native Android APK, once installed, or when dismissed
  if (isCapacitorNativePlatform() || isAppMode || isInstalled || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    triggerHapticFeedback(8);
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DOWNLOAD_BANNER_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    triggerHapticFeedback(12);
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setDismissed(true);
      } else {
        // User dismissed or native prompt wasn't completed — show smart manual instructions
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:w-[440px] z-40 no-print">
        <div className="relative flex items-center justify-between gap-2.5 rounded-2xl border border-emerald-400/50 bg-[#0B1736]/95 px-3.5 py-2.5 text-white shadow-2xl shadow-emerald-950/60 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-[#0A1328] overflow-hidden shrink-0 shadow-md shadow-cyan-500/20">
              <OneClickLogoIcon variant="dark" className="h-full w-full rounded-xl" />
            </div>
            <div className="min-w-0 flex-1">
              {isIOS ? (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    1-Tap Safe App Install
                  </p>
                  <p className="truncate text-xs sm:text-sm font-bold text-white">
                    Install OneClick iOS App
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="inline-flex items-center rounded-md bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white shadow-sm shadow-emerald-500/40 animate-pulse">
                      🆕 NEW UPDATE {versionLabel}
                    </span>
                  </div>
                  <p className="truncate text-xs sm:text-sm font-bold text-white">
                    Download {versionLabel}
                  </p>
                  <p className="truncate text-[10px] font-mono text-cyan-200/90">
                    {apkDownloadFilename}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isIOS ? (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-95 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-orange-500/25 transition-transform cursor-pointer whitespace-nowrap"
              >
                <span>Get App</span>
              </button>
            ) : (
              <a
                href={resolvedApkDownloadUrl}
                download={apkDownloadFilename}
                rel="noopener noreferrer"
                onClick={() => triggerHapticFeedback(12)}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-95 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-orange-500/25 transition-transform cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Download {versionLabel}</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss app download banner"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-800/70 text-slate-300 hover:bg-slate-700 hover:text-white active:scale-95 transition-transform cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#030712]/80 backdrop-blur-md p-3 sm:p-4 pb-safe no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="floating-app-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-700/70 bg-[#0F1C3F]/95 p-5 sm:p-6 text-white shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/40 bg-[#0A1328] overflow-hidden shrink-0 shadow-lg">
                  <OneClickLogoIcon variant="dark" className="h-full w-full rounded-2xl" />
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                    <Smartphone className="h-3 w-3" />
                    <span>OneClickBroadband App</span>
                  </span>
                  <h3
                    id="floating-app-install-title"
                    className="mt-2 font-display text-lg font-bold text-white"
                  >
                    Install OneClickBroadband in 1 Tap
                  </h3>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    Install safely straight from your browser — zero APK download and zero &quot;Unknown
                    Sources&quot; warning.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div
                className={`rounded-2xl border p-4 text-xs sm:text-sm text-slate-200 space-y-1.5 ${
                  !isIOS
                    ? 'border-cyan-500/45 bg-[#070E24]'
                    : 'border-slate-700/60 bg-[#070E24]/80'
                }`}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  For Android Chrome
                </p>
                <p>
                  Tap the <strong className="text-white">3 dots (⋮)</strong> at top-right → Tap{' '}
                  <strong className="text-orange-400">&quot;Install app&quot;</strong> (or{' '}
                  <strong className="text-orange-400">&quot;Add to Home screen&quot;</strong>).
                </p>
              </div>

              <div
                className={`rounded-2xl border p-4 text-xs sm:text-sm text-slate-200 space-y-1.5 ${
                  isIOS
                    ? 'border-cyan-500/45 bg-[#070E24]'
                    : 'border-slate-700/60 bg-[#070E24]/80'
                }`}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  For iPhone (Safari)
                </p>
                <p>
                  Tap the <strong className="text-white">Share icon (⬆️)</strong> at bottom → Tap{' '}
                  <strong className="text-orange-400">&quot;Add to Home Screen&quot;</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-95 text-sm font-bold text-white transition-transform cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
