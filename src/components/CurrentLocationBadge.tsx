import React from 'react';
import { Loader2, MapPin } from 'lucide-react';
import {
  detectUserLocationWithNominatim,
  getLocationAvailabilityBanner,
  useLiveLocation,
} from '../utils/liveLocation';

interface CurrentLocationBadgeProps {
  variant?: 'topbar' | 'hero' | 'card' | 'compact';
  theme?: 'light' | 'dark';
  title?: string;
  className?: string;
  onUseDetectedPincode?: (pincode: string) => void;
}

export const CurrentLocationBadge: React.FC<CurrentLocationBadgeProps> = ({
  variant = 'card',
  theme = 'light',
  className = '',
  onUseDetectedPincode,
}) => {
  const loc = useLiveLocation();
  const banner = getLocationAvailabilityBanner(loc);
  const isDark = theme === 'dark' || variant === 'topbar' || variant === 'hero';
  const isDetecting = loc.status === 'detecting';

  const handleDetectClick = async () => {
    const resolved = await detectUserLocationWithNominatim();
    if (resolved.status === 'gps_active' && resolved.pincode && onUseDetectedPincode) {
      onUseDetectedPincode(resolved.pincode);
    }
  };

  /* 1) TOPBAR VARIANT — Full-width top location bar with bright pill Detect My Location button right next to location */
  if (variant === 'topbar') {
    return (
      <section
        aria-label="Current location and fiber availability"
        className={`w-full border-b border-white/10 bg-gradient-to-r from-[#071538] via-[#0B2054] to-[#0D286B] text-white no-print ${className}`}
      >
        <div className="mx-auto max-w-6xl px-3 sm:px-6 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex flex-wrap items-center gap-2 sm:gap-2.5">
              {isDetecting ? (
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/35 bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-100">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF8533] shrink-0" />
                  <span>Detecting your exact building &amp; area...</span>
                </div>
              ) : banner.detected ? (
                <div
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs sm:text-[13px] font-semibold leading-snug ${
                    banner.available
                      ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100'
                      : 'border-amber-300/45 bg-amber-500/15 text-amber-100'
                  }`}
                >
                  <span className="break-words">{banner.message}</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 border border-white/20">
                    <MapPin className="h-3.5 w-3.5 text-[#FF8533]" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-white leading-tight">
                    {banner.label}
                  </span>
                </div>
              )}

              {/* Bright pill button placed directly next to the location label */}
              <button
                type="button"
                disabled={isDetecting}
                onClick={() => void handleDetectClick()}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#F97316] hover:from-[#FF7D1A] hover:to-[#FB923C] disabled:opacity-65 px-3.5 py-1 text-xs font-bold text-white shadow-md ring-2 ring-orange-300/60 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isDetecting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    <span>Detecting...</span>
                  </>
                ) : (
                  <>
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>Detect My Location</span>
                  </>
                )}
              </button>

              {loc.errorMessage && !isDetecting && (
                <span className="text-[11px] font-medium text-amber-200 leading-snug">
                  {loc.errorMessage}
                </span>
              )}
            </div>

            {onUseDetectedPincode && loc.status === 'gps_active' && loc.pincode && (
              <button
                type="button"
                onClick={() => onUseDetectedPincode(loc.pincode!)}
                className="hidden sm:inline-flex min-h-[30px] items-center rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1 font-mono text-[11px] font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                PIN {loc.pincode}
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  /* 2) HERO VARIANT — Green availability badge/banner inside the Hero section */
  if (variant === 'hero') {
    return (
      <div
        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition-colors ${
          banner.detected
            ? banner.available
              ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-50'
              : 'border-amber-300/45 bg-amber-500/15 text-amber-50'
            : 'border-white/20 bg-white/10 text-blue-50'
        } ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            {isDetecting ? (
              <p className="inline-flex items-center gap-2 font-semibold text-white">
                <Loader2 className="h-4 w-4 animate-spin text-[#FF8533] shrink-0" />
                <span>Detecting your exact building / society &amp; fiber availability...</span>
              </p>
            ) : banner.detected ? (
              <p className="font-semibold leading-snug break-words">{banner.message}</p>
            ) : (
              <p className="font-medium leading-snug text-blue-100">
                <strong className="text-white">Kalyan East, Maharashtra</strong> · Check instant
                fiber availability at your exact building or society.
              </p>
            )}
            {loc.errorMessage && !isDetecting && (
              <p className="mt-1 text-[11px] text-amber-200">{loc.errorMessage}</p>
            )}
          </div>

          <button
            type="button"
            disabled={isDetecting}
            onClick={() => void handleDetectClick()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 hover:bg-white/25 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDetecting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>Detecting...</span>
              </>
            ) : (
              <span>{banner.detected ? '📍 Update Location' : '📍 Detect My Location'}</span>
            )}
          </button>
        </div>
      </div>
    );
  }

  /* 3) COMPACT & CARD VARIANTS */
  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
        banner.detected && banner.available
          ? isDark
            ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-50'
            : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          : isDark
            ? 'border-white/20 bg-white/10 backdrop-blur-xs text-white'
            : 'border-slate-200/90 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 text-[#0B1F51] shadow-2xs'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1 flex items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              isDark ? 'border-white/20 bg-white/10' : 'border-orange-200/70 bg-orange-50'
            }`}
          >
            {isDetecting ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#F96302]" />
            ) : (
              <MapPin className={`h-4 w-4 ${isDark ? 'text-[#FF8533]' : 'text-[#F96302]'}`} />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <p
              className={`text-xs sm:text-sm font-bold leading-snug break-words ${
                isDark ? 'text-white' : 'text-[#0B1F51]'
              }`}
            >
              {isDetecting
                ? 'Detecting exact building & area...'
                : banner.detected
                  ? banner.message
                  : banner.label}
            </p>
            {loc.errorMessage && !isDetecting && (
              <p className={`mt-0.5 text-[11px] ${isDark ? 'text-amber-200' : 'text-amber-700'}`}>
                {loc.errorMessage}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isDetecting}
          onClick={() => void handleDetectClick()}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{isDetecting ? 'Detecting...' : '📍 Detect My Location'}</span>
        </button>
      </div>
    </div>
  );
};
