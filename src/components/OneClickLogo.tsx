import React from 'react';

export interface OneClickLogoIconProps {
  variant?: 'light' | 'dark';
  className?: string;
}

/**
 * Official OneClick dark-navy & neon orange/cyan hand-click app icon.
 * Used uniformly across headers, login cards, mobile app download cards, banners, and popups.
 */
export const OneClickLogoIcon: React.FC<OneClickLogoIconProps> = ({
  variant: _variant = 'light',
  className = 'h-10 w-10 shrink-0',
}) => {
  const hasRoundedClass = /\brounded(?:-[^\s]+)?\b/.test(className);
  return (
    <img
      src="/oneclick-logo.png"
      alt="OneClick"
      decoding="async"
      className={`${hasRoundedClass ? '' : 'rounded-xl '}object-contain select-none max-w-full max-h-full block ${className}`}
    />
  );
};

interface OneClickLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  showSubtext?: boolean;
}

export const OneClickLogo: React.FC<OneClickLogoProps> = ({
  variant = 'light',
  compact = false,
  showSubtext = true,
}) => {
  const oneColor = variant === 'dark' ? 'text-white' : 'text-[#0B1F51]';
  const subColor = variant === 'dark' ? 'text-blue-200' : 'text-slate-600';

  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5 shrink-0 select-none overflow-hidden">
      {/* Official OneClick Hand-Click Emblem + Fiber Wi-Fi Waves */}
      <OneClickLogoIcon
        variant={variant}
        className={compact ? 'h-8 w-8 min-[400px]:h-9 min-[400px]:w-9 shrink-0' : 'h-10 w-10 shrink-0'}
      />

      {/* Wordmark: ONECLICK INTERNET BROADBAND SERVICES */}
      <span className="flex flex-col leading-none min-w-0">
        <span
          className={`font-display font-extrabold tracking-tight uppercase whitespace-nowrap ${
            compact ? 'text-[13px] min-[400px]:text-[15px] sm:text-base' : 'text-lg sm:text-xl'
          }`}
        >
          <span className={oneColor}>ONE</span>
          <span className="text-[#F96302]">CLICK</span>
          {!showSubtext && <span className={oneColor}> INTERNET</span>}
        </span>
        {showSubtext && (
          <span
            className={`mt-0.5 font-bold uppercase tracking-tight sm:tracking-wider whitespace-nowrap ${subColor} ${
              compact
                ? 'text-[7px] min-[390px]:text-[8px] sm:text-[9px]'
                : 'text-[8.5px] sm:text-[9.5px]'
            }`}
          >
            INTERNET BROADBAND SERVICES
          </span>
        )}
      </span>
    </span>
  );
};
