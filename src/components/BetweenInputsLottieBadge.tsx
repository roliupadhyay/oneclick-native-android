import React, { useEffect, useRef } from 'react';
import lottie, { AnimationItem } from 'lottie-web';

interface BetweenInputsLottieBadgeProps {
  state: 'default' | 'scan' | 'error' | 'success';
  statusText?: string;
  progressPercent?: number;
  className?: string;
}

const ANIMATION_PATHS = {
  scan: '/scan-animation.json',
  error: '/error-animation.lottie',
  success: '/smile-animation.json',
} as const;

const FALLBACK_PATHS: Partial<Record<keyof typeof ANIMATION_PATHS, string>> = {
  error: '/error-animation.json',
};

const animationCache: Partial<Record<keyof typeof ANIMATION_PATHS, unknown>> = {};
const inflightRequests: Partial<Record<keyof typeof ANIMATION_PATHS, Promise<unknown>>> = {};

async function fetchJsonAnimation(path: string): Promise<unknown> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function loadAnimationData(key: keyof typeof ANIMATION_PATHS): Promise<unknown> {
  if (animationCache[key]) {
    return Promise.resolve(animationCache[key]);
  }
  if (!inflightRequests[key]) {
    inflightRequests[key] = fetchJsonAnimation(ANIMATION_PATHS[key])
      .catch(async (err) => {
        const fallback = FALLBACK_PATHS[key];
        if (fallback) {
          return fetchJsonAnimation(fallback);
        }
        throw err;
      })
      .then((data) => {
        animationCache[key] = data;
        return data;
      })
      .catch((err) => {
        delete inflightRequests[key];
        throw err;
      });
  }
  return inflightRequests[key]!;
}

let preloadedOnce = false;
function ensureAllAnimationsPreloaded(): void {
  if (preloadedOnce || typeof window === 'undefined') return;
  preloadedOnce = true;
  void loadAnimationData('scan').catch(() => {});
  void loadAnimationData('success').catch(() => {});
  void loadAnimationData('error').catch(() => {});
}

export const BetweenInputsLottieBadge: React.FC<BetweenInputsLottieBadgeProps> = ({
  state,
  statusText,
  progressPercent,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<AnimationItem | null>(null);

  useEffect(() => {
    ensureAllAnimationsPreloaded();
    let active = true;
    const key: keyof typeof ANIMATION_PATHS =
      state === 'success' ? 'success' : state === 'error' ? 'error' : 'scan';

    const renderFallback = () => {
      if (!active || !containerRef.current) return;
      if (key === 'success') {
        containerRef.current.innerHTML =
          '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="#10B981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#FDE047" stroke="#10B981"/><circle cx="9" cy="10" r="1.2" fill="#0F172A" stroke="none"/><circle cx="15" cy="10" r="1.2" fill="#0F172A" stroke="none"/><path d="M8 14c1.2 2 6.8 2 8 0" stroke="#0F172A"/></svg>';
      } else if (key === 'error') {
        containerRef.current.innerHTML =
          '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="#EF4444" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#FDE047" stroke="#EF4444"/><circle cx="9" cy="10" r="1.2" fill="#0F172A" stroke="none"/><circle cx="15" cy="10" r="1.2" fill="#0F172A" stroke="none"/><path d="M8.5 16c1.2-1.8 5.8-1.8 7 0" stroke="#0F172A"/></svg>';
      } else {
        containerRef.current.innerHTML =
          '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="#22D3EE" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1" fill="#67E8F9"/><circle cx="15" cy="10" r="1" fill="#67E8F9"/><line x1="9" y1="14.5" x2="15" y2="14.5"/></svg>';
      }
    };

    loadAnimationData(key)
      .then((animationData) => {
        if (!active || !containerRef.current) return;
        if (animRef.current) {
          try {
            animRef.current.destroy();
          } catch {
            // ignore
          }
          animRef.current = null;
        }
        containerRef.current.innerHTML = '';
        animRef.current = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData,
        });
      })
      .catch(renderFallback);

    return () => {
      active = false;
      if (animRef.current) {
        try {
          animRef.current.destroy();
        } catch {
          // ignore
        }
        animRef.current = null;
      }
    };
  }, [state]);

  const ringStyle =
    state === 'success'
      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400 shadow-[0_0_12px_rgba(22,163,74,0.6)] animate-[happyBounce_0.5s_ease-in-out]'
      : state === 'error'
        ? 'border-red-500 bg-red-500/15 text-red-400 shadow-[0_0_10px_rgba(220,38,38,0.45)] animate-[lockShake_0.4s_ease-in-out]'
        : 'border-cyan-500/50 bg-[#0A1328] text-cyan-400';

  return (
    <div className={`flex flex-col items-center my-1.5 ${className}`}>
      <style>{`
        @keyframes lockShake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-4px); }
          40%, 80% { transform: translateX(4px); }
        }
        @keyframes happyBounce {
          0% { transform: scale(1); }
          30% { transform: scale(1.15); }
          60% { transform: scale(0.95); }
          100% { transform: scale(1); }
        }
      `}</style>
      <div
        style={{ width: 28, height: 28 }}
        className={`relative flex items-center justify-center rounded-full border shadow-sm overflow-hidden transition-all duration-300 w-7 h-7 shrink-0 ${ringStyle}`}
      >
        <div
          ref={containerRef}
          className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:object-contain"
        />
      </div>
      {statusText && (
        <div className="mt-1.5 w-full max-w-[260px] space-y-1 text-center">
          <p
            className={`font-mono text-[11px] font-bold ${
              state === 'success'
                ? 'text-emerald-300'
                : state === 'error'
                  ? 'text-red-300'
                  : 'text-cyan-300 animate-pulse'
            }`}
          >
            {statusText}
          </p>
          {state !== 'success' && state !== 'error' && progressPercent !== undefined && progressPercent >= 0 && (
            <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden border border-cyan-500/30 shadow-[0_0_8px_rgba(6,182,212,0.4)]">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
