import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  MapPin,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  BrowserPushPermission,
  checkPersistentStorageState,
  getBrowserPushPermission,
  getGeolocationPermissionState,
  requestGeolocationPermission,
  requestFcmPushPermission,
  requestPersistentStoragePermission,
  SimplePermissionState,
} from '../utils/fcmBridge';
import {
  getNativePushPermissionState,
  isCapacitorNativePlatform,
  NATIVE_BACK_BUTTON_EVENT,
  triggerHapticFeedback,
} from '../utils/nativeAppBridge';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useAndroidAppUpdate } from '../contexts/AndroidUpdateContext';
import { OneClickLogoIcon } from './OneClickLogo';

const PERMISSIONS_PROMPT_SEEN_KEY = 'oneclick_permissions_prompt_seen_v1';
const OPEN_PERMISSIONS_EVENT = 'oneclick:open-app-permissions';

export function openAppPermissionsModal(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_PERMISSIONS_EVENT));
  }
}

interface AppPermissionsModalProps {
  isOperatorPortal: boolean;
}

export const AppPermissionsModal: React.FC<AppPermissionsModalProps> = ({ isOperatorPortal: _isOperatorPortal }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { versionLabel, apkDownloadFilename, resolvedApkDownloadUrl } =
    useAndroidAppUpdate();

  const [pushState, setPushState] = useState<BrowserPushPermission>(() =>
    getBrowserPushPermission()
  );
  const [geoState, setGeoState] = useState<SimplePermissionState>('prompt');

  const [busyPush, setBusyPush] = useState(false);
  const [busyGeo, setBusyGeo] = useState(false);
  const [busyInstall, setBusyInstall] = useState(false);
  const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);

  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);

  const refreshPermissionStates = useCallback(async () => {
    const [nextPush, nextGeo] = await Promise.all([
      isCapacitorNativePlatform()
        ? getNativePushPermissionState()
        : Promise.resolve(getBrowserPushPermission()),
      getGeolocationPermissionState(),
      checkPersistentStorageState(),
    ]);
    setPushState(nextPush);
    setGeoState(nextGeo);
    return { nextPush, nextGeo };
  }, []);

  const markPromptSeen = useCallback(() => {
    try {
      window.localStorage.setItem(PERMISSIONS_PROMPT_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleClose = useCallback(() => {
    triggerHapticFeedback(8);
    markPromptSeen();
    setIsOpen(false);
    setShowInstallGuideModal(false);
  }, [markPromptSeen]);

  // Listen for explicit "App Permissions" triggers from the top ⋮ menu or sidebar
  useEffect(() => {
    const handleOpenEvent = () => {
      triggerHapticFeedback(10);
      setStatusFeedback(null);
      void refreshPermissionStates();
      void requestPersistentStoragePermission();
      setIsOpen(true);
    };
    window.addEventListener(OPEN_PERMISSIONS_EVENT, handleOpenEvent);
    return () => {
      window.removeEventListener(OPEN_PERMISSIONS_EVENT, handleOpenEvent);
    };
  }, [refreshPermissionStates]);

  useEffect(() => {
    if (!isOpen && !showInstallGuideModal) return;
    const onNativeBack = (e: Event) => {
      e.preventDefault();
      if (showInstallGuideModal) {
        setShowInstallGuideModal(false);
        return;
      }
      handleClose();
    };
    window.addEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    return () => {
      window.removeEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    };
  }, [isOpen, showInstallGuideModal, handleClose]);

  // Keep notification permission badge live when changed automatically on open or first tap
  useEffect(() => {
    const onPushChange = () => {
      if (isCapacitorNativePlatform()) {
        void getNativePushPermissionState().then(setPushState);
      } else {
        setPushState(getBrowserPushPermission());
      }
    };
    window.addEventListener('oneclick:push-permission-changed', onPushChange);
    return () => {
      window.removeEventListener('oneclick:push-permission-changed', onPushChange);
    };
  }, []);

  const handleEnablePush = async () => {
    if (busyPush) return;
    triggerHapticFeedback(12);
    setBusyPush(true);
    setStatusFeedback(null);
    try {
      if (pushState === 'denied') {
        setStatusFeedback({
          type: 'info',
          text: 'Alerts are currently turned off in your browser settings. You can still use the full app safely, or enable Notifications in site settings anytime.',
        });
        return;
      }
      const res = await requestFcmPushPermission();
      setPushState(res.permission);
      if (res.permission === 'granted' || res.optedIn) {
        setStatusFeedback({
          type: 'success',
          text: 'Lock-screen pop-up & outage alerts are now turned on.',
        });
      } else if (res.permission === 'denied') {
        setStatusFeedback({
          type: 'info',
          text: 'Alerts remain off in your browser. Your account and connection features continue working normally.',
        });
      }
    } finally {
      setBusyPush(false);
    }
  };

  const handleEnableGeo = async () => {
    if (busyGeo) return;
    triggerHapticFeedback(12);
    setBusyGeo(true);
    setStatusFeedback(null);
    try {
      if (geoState === 'denied') {
        setStatusFeedback({
          type: 'info',
          text: 'Building Finder is off in browser settings. You can always type your building name manually during booking.',
        });
        return;
      }
      const next = await requestGeolocationPermission();
      setGeoState(next);
      if (next === 'granted') {
        setStatusFeedback({
          type: 'success',
          text: 'Quick Building Finder ready — only used when you tap Detect Building during booking.',
        });
      } else if (next === 'denied') {
        setStatusFeedback({
          type: 'info',
          text: 'No problem — you can enter your building name manually anytime when booking.',
        });
      } else if (next === 'unsupported') {
        setStatusFeedback({
          type: 'info',
          text: 'Automatic building lookup is unavailable on this browser; manual entry works normally.',
        });
      }
    } finally {
      setBusyGeo(false);
    }
  };

  const handleInstallClick = async () => {
    if (busyInstall) return;
    triggerHapticFeedback(12);
    setBusyInstall(true);
    setStatusFeedback(null);
    try {
      if (isInstallable) {
        const accepted = await install();
        if (!accepted) {
          setShowInstallGuideModal(true);
        } else {
          setStatusFeedback({
            type: 'success',
            text: 'OneClick app installed successfully on your home screen!',
          });
        }
      } else {
        setShowInstallGuideModal(true);
      }
    } finally {
      setBusyInstall(false);
    }
  };

  if (!isOpen) return null;

  const isPushAllowed = pushState === 'granted';
  const isGeoAllowed = geoState === 'granted';

  return (
    <div
      className="fixed inset-0 z-[96] flex items-center justify-center bg-[#030712]/80 backdrop-blur-md p-3 sm:p-4 pb-safe no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-permissions-modal-title"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-3xl border border-[#10B981]/35 bg-gradient-to-b from-[#08132B]/98 via-[#071126]/98 to-[#060D1F] p-5 sm:p-6 text-white shadow-2xl shadow-black/75 backdrop-blur-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#10B981] via-emerald-400 to-teal-400"
        />

        {/* Verified Safe Header */}
        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
              <span>
                Verified Safe by OneClick Internet • Zero Access to Contacts, Photos, or Bank SMS
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-[#0A1328] overflow-hidden shrink-0 shadow-md">
                <OneClickLogoIcon variant="dark" className="h-full w-full rounded-xl" />
              </div>
              <h2
                id="app-permissions-modal-title"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-white text-balance"
              >
                🔒 100% Safe &amp; Optional App Alerts
              </h2>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
              Your phone is 100% safe. We NEVER access your Contacts, Photos, Messages, or Personal
              Files. You only allow optional alerts for your Wi-Fi plan &amp; area maintenance—and
              you can turn them off anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close App Alerts and Privacy"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/70 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 Trusted Rows (Lock-Screen Pop-ups, Building Finder, Offline Saver, 1-Tap App Install) */}
        <div className="divide-y divide-slate-800/85 rounded-2xl border border-slate-700/70 bg-[#060D1F]/90">
          {/* Row 1: Lock-Screen Pop-up & Outage Alerts */}
          <div className="p-3.5 sm:p-4 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#10B981] shrink-0 mt-0.5">
                  <BellRing className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                    Lock-Screen Pop-up &amp; Outage Alerts
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-snug">
                    Shows important Wi-Fi outage &amp; plan expiry pop-ups even when your phone screen is locked. Zero spam.
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                {isPushAllowed ? (
                  <span className="inline-flex min-h-[44px] items-center px-2.5 text-xs font-bold text-[#10B981] whitespace-nowrap">
                    Allowed ✅
                  </span>
                ) : pushState === 'denied' ? (
                  <button
                    type="button"
                    onClick={() => void handleEnablePush()}
                    disabled={busyPush}
                    className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Off in Browser
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleEnablePush()}
                    disabled={busyPush || pushState === 'unsupported'}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] hover:bg-emerald-400 active:scale-95 px-3.5 py-2 text-xs font-bold text-[#042419] shadow-md shadow-emerald-500/15 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {busyPush ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <span>Allow Pop-up</span>
                    )}
                  </button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-emerald-300/90 pl-13">
              Tip: Ensure &apos;Lock screen&apos; &amp; &apos;Pop on screen&apos; are ON in Phone App Settings.
            </p>
          </div>

          {/* Row 2: Quick Building Finder (Optional) */}
          <div className="flex items-center justify-between gap-3 p-3.5 sm:p-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#10B981] shrink-0 mt-0.5">
                <MapPin className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                  Quick Building Finder (Optional)
                </p>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-snug">
                  Used ONLY when you tap &apos;Detect Building&apos; during new connection booking.
                </p>
              </div>
            </div>
            <div className="shrink-0">
              {isGeoAllowed ? (
                <span className="inline-flex min-h-[44px] items-center px-2.5 text-xs font-bold text-[#10B981] whitespace-nowrap">
                  Allowed ✅
                </span>
              ) : geoState === 'denied' ? (
                <button
                  type="button"
                  onClick={() => void handleEnableGeo()}
                  disabled={busyGeo}
                  className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Off in Browser
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleEnableGeo()}
                  disabled={busyGeo || geoState === 'unsupported'}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#10B981]/45 bg-[#10B981]/15 hover:bg-[#10B981]/25 active:scale-95 px-3.5 py-2 text-xs font-bold text-emerald-200 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {busyGeo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span>Allow Once</span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Row 3: Fast Offline Receipt Saver */}
          <div className="flex items-center justify-between gap-3 p-3.5 sm:p-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#10B981] shrink-0 mt-0.5">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                  Fast Offline Receipt Saver
                </p>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-snug">
                  Keeps your payment receipts &amp; tracking IDs saved safely on your device.
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <span className="inline-flex min-h-[44px] items-center rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2 text-xs font-bold text-[#10B981] whitespace-nowrap">
                Active ✅
              </span>
            </div>
          </div>

          {/* Row 4: Install OneClick App (Browser Mode Only — hidden inside Native Android APK) */}
          {!isCapacitorNativePlatform() && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-[#0A1328] overflow-hidden shrink-0 mt-0.5 shadow-md">
                  <OneClickLogoIcon variant="dark" className="h-full w-full rounded-xl" />
                </div>
                <div className="min-w-0 space-y-1">
                  {!isIOS && (
                    <span className="inline-flex items-center rounded-md bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white shadow-sm shadow-emerald-500/40 animate-pulse">
                      🆕 NEW UPDATE {versionLabel}
                    </span>
                  )}
                  <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                    {isIOS
                      ? 'Install OneClick App (Home Screen)'
                      : `Download ${versionLabel}`}
                  </p>
                  <p className="text-[11px] sm:text-xs font-mono text-cyan-200/90 leading-snug truncate">
                    {isIOS
                      ? 'Add OneClick to your iPhone / iPad Home Screen via Safari in 2 quick taps.'
                      : apkDownloadFilename}
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                {isInstalled ? (
                  <span className="inline-flex min-h-[44px] items-center px-2.5 text-xs font-bold text-[#10B981] whitespace-nowrap">
                    Installed ✅
                  </span>
                ) : isIOS ? (
                  <button
                    type="button"
                    onClick={() => void handleInstallClick()}
                    disabled={busyInstall}
                    className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-95 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-orange-500/20 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {busyInstall ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <span>Install App</span>
                    )}
                  </button>
                ) : (
                  <a
                    href={resolvedApkDownloadUrl}
                    download={apkDownloadFilename}
                    rel="noopener noreferrer"
                    onClick={() => triggerHapticFeedback(12)}
                    className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-95 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-orange-500/20 transition-all whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>Download {versionLabel}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Live Feedback */}
        {statusFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
              statusFeedback.type === 'success'
                ? 'border-[#10B981]/45 bg-[#10B981]/12 text-emerald-200'
                : statusFeedback.type === 'warning'
                  ? 'border-slate-600 bg-slate-800/80 text-slate-200'
                  : 'border-slate-700 bg-slate-800/70 text-slate-200'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#10B981]" />
            <span>{statusFeedback.text}</span>
          </div>
        )}

        {/* Done Button */}
        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center rounded-xl bg-[#10B981] hover:bg-emerald-400 active:scale-[0.99] px-6 py-2.5 text-xs sm:text-sm font-extrabold text-[#042419] shadow-lg shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>

        {/* Calm Android Lock-Screen Tip */}
        <div className="rounded-2xl border border-slate-800 bg-[#060D1F]/90 px-3.5 py-3 flex items-start gap-2.5 text-[11px] sm:text-xs text-slate-300 leading-relaxed">
          <Smartphone className="h-4 w-4 text-[#10B981] shrink-0 mt-0.5" />
          <p>
            <strong className="text-white">Android Lock-Screen Alerts Tip:</strong> Phone Settings →
            Apps → OneClick (or Chrome) → Notifications → Enable{' '}
            <span className="text-emerald-300 font-semibold">&apos;Lock screen&apos;</span> &amp;{' '}
            <span className="text-emerald-300 font-semibold">&apos;Pop on screen&apos;</span> if
            you want instant fiber outage banners on your lock screen.
          </p>
        </div>
      </div>

      {/* Safari / Android Install Guide Modal */}
      {showInstallGuideModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#030712]/90 backdrop-blur-md p-3 sm:p-4 pb-safe no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => setShowInstallGuideModal(false)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-orange-500/40 bg-gradient-to-b from-[#0B1F51] via-[#091538] to-[#060D1F] p-5 sm:p-6 text-white shadow-2xl shadow-black/85 backdrop-blur-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-orange-400/40 bg-[#0A1328] overflow-hidden shrink-0 shadow-lg">
                  <OneClickLogoIcon variant="dark" className="h-full w-full rounded-2xl" />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                    <Smartphone className="h-3 w-3" />
                    <span>{isIOS ? 'iPhone & iPad App' : 'OneClick App'}</span>
                  </span>
                  <h3
                    id="pwa-guide-title"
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
                onClick={() => setShowInstallGuideModal(false)}
                className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white cursor-pointer shrink-0 transition-colors"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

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
                onClick={() => setShowInstallGuideModal(false)}
                className="min-h-[46px] w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-95 px-5 py-3 text-sm font-bold text-white shadow-lg transition-transform cursor-pointer"
              >
                Got It / ठीक है
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
