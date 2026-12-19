import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  formatSyncedIstClock,
  getSyncedServerNow,
  subscribeServerClockSync,
  syncServerClock,
} from '../utils/serverTime';

interface LiveClockBadgeProps {
  variant?: 'light' | 'navy' | 'dark-header';
  className?: string;
}

export function formatLiveIstClock(date: Date = getSyncedServerNow()): string {
  return formatSyncedIstClock(date);
}

export const LiveClockBadge: React.FC<LiveClockBadgeProps> = ({
  variant = 'light',
  className = '',
}) => {
  const [formattedTime, setFormattedTime] = useState<string>(() =>
    formatSyncedIstClock(getSyncedServerNow())
  );

  useEffect(() => {
    const updateNow = () => {
      setFormattedTime(formatSyncedIstClock(getSyncedServerNow()));
    };
    updateNow();
    void syncServerClock();
    const unsubSync = subscribeServerClockSync(updateNow);

    const timer = window.setInterval(updateNow, 500);
    const periodicResync = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncServerClock(true);
      }
    }, 300_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncServerClock(false);
        updateNow();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      unsubSync();
      window.clearInterval(timer);
      window.clearInterval(periodicResync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const variantClasses =
    variant === 'dark-header'
      ? 'border-white/20 bg-white/10 text-white'
      : variant === 'navy'
        ? 'border-[#0A1E46]/15 bg-[#0A1E46]/5 text-[#0A1E46]'
        : 'border-slate-200 bg-slate-50/90 text-[#0A1E46]';

  const iconClasses =
    variant === 'dark-header' ? 'text-[#FF9A4D]' : 'text-[#F96302]';

  const hasCustomDisplay = /\b(hidden|block|inline-block|flex|inline-flex|grid)\b/.test(
    className
  );
  const displayClass = hasCustomDisplay ? '' : 'inline-flex';

  return (
    <div
      aria-label="Live Server Time (IST)"
      title={`Live Server Time (IST): ${formattedTime}`}
      className={`${displayClass} items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap select-none shrink-0 ${variantClasses} ${className}`.trim()}
    >
      <Clock className={`h-3.5 w-3.5 shrink-0 ${iconClasses}`} />
      <span>{formattedTime}</span>
    </div>
  );
};
