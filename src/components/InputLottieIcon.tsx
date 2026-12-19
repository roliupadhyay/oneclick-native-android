import React, { useEffect, useRef } from 'react';
import lottie from 'lottie-web';

interface InputLottieIconProps {
  state?: 'default' | 'error' | 'success';
  className?: string;
  size?: number;
}

export const InputLottieIcon: React.FC<InputLottieIconProps> = ({
  state = 'default',
  className = '',
  size = 24,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let animInstance: any = null;
    let active = true;

    // Use error-animation for error state, login-animation for scanning/typing state
    const jsonFile = state === 'error' ? '/error-animation.lottie' : '/login-animation.json';

    fetch(jsonFile)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.json();
      })
      .then((animationData) => {
        if (!active || !containerRef.current) return;
        containerRef.current.innerHTML = '';
        animInstance = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData,
        });
      })
      .catch(() => {
        // Fallback rendering if JSON/lottie file is missing
        if (containerRef.current) {
          containerRef.current.innerHTML =
            state === 'error'
              ? '<span style="color:#DC2626; font-size:14px; font-weight:bold;">✕</span>'
              : state === 'success'
                ? '<span style="color:#16A34A; font-size:14px; font-weight:bold;">✓</span>'
                : '<span style="color:#2563EB; font-size:12px;">◎</span>';
        }
      });

    return () => {
      active = false;
      if (animInstance) {
        try {
          animInstance.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [state]);

  const borderColor =
    state === 'error' ? '#DC2626' : state === 'success' ? '#16A34A' : '#2563EB';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden rounded-md transition-colors ${className}`}
    >
      <div ref={containerRef} className="w-full h-full flex items-center justify-center scale-110" />
    </div>
  );
};
