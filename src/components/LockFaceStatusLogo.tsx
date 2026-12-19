import React from 'react';

export type LockFaceState = 'default' | 'error' | 'success';

interface LockFaceStatusLogoProps {
  state: LockFaceState;
  className?: string;
  size?: number;
}

export const LockFaceStatusLogo: React.FC<LockFaceStatusLogoProps> = ({
  state,
  className = '',
  size = 52,
}) => {
  const isError = state === 'error';
  const isSuccess = state === 'success';

  const strokeColor = isError ? '#DC2626' : isSuccess ? '#16A34A' : '#2563EB';
  const fillColor = isError ? '#FEE2E2' : isSuccess ? '#DCFCE7' : '#EFF6FF';

  return (
    <div
      className={`inline-flex items-center justify-center select-none ${
        isError
          ? 'animate-[lockShake_0.4s_ease-in-out]'
          : isSuccess
            ? 'animate-[lockBounce_0.45s_ease-in-out]'
            : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <style>{`
        @keyframes lockShake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-5px); }
          40%, 80% { transform: translateX(5px); }
        }
        @keyframes lockBounce {
          0% { transform: scale(1); }
          30% { transform: scale(1.18); }
          60% { transform: scale(0.94); }
          100% { transform: scale(1); }
        }
      `}</style>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="transition-colors duration-300"
      >
        {/* Shackle */}
        <path
          d={
            isSuccess
              ? 'M17 17V10a7 7 0 0 1 14 0v3'
              : 'M17 17V10a7 7 0 0 1 14 0v7'
          }
          stroke={strokeColor}
          strokeWidth="4"
          strokeLinecap="round"
          className="transition-all duration-300 origin-bottom"
          style={
            isSuccess
              ? { transform: 'translate(3px, -2px) rotate(16deg)', transformOrigin: '24px 17px' }
              : { transform: 'none' }
          }
        />
        {/* Body */}
        <rect
          x="10"
          y="17"
          width="28"
          height="25"
          rx="6"
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth="4"
          className="transition-colors duration-300"
        />
        {/* Keyhole */}
        <circle cx="24" cy="27" r="2" fill={strokeColor} className="transition-colors duration-300" />
        <path d="M23 27v4h2v-4z" fill={strokeColor} className="transition-colors duration-300" />

        {/* Face Elements */}
        {isError ? (
          <>
            {/* Sad / Droopy Eyes */}
            <path d="M17 25l3 1.5M31 25l-3 1.5" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round" />
            {/* Frown Mouth */}
            <path d="M20 34c2 -2.5 6 -2.5 8 0" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </>
        ) : isSuccess ? (
          <>
            {/* Happy Closed / Upward Eyes */}
            <path d="M17 26c1.5 -2 3.5 -2 5 0M26 26c1.5 -2 3.5 -2 5 0" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round" fill="none" />
            {/* Big Smile */}
            <path d="M19 31c2 3 6 3 8 0" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            {/* Neutral Dot Eyes */}
            <circle cx="19" cy="26" r="2" fill={strokeColor} />
            <circle cx="29" cy="26" r="2" fill={strokeColor} />
            {/* Neutral Mouth */}
            <path d="M20 33h8" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
};
