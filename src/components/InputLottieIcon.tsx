import React, { useEffect, useRef } from 'react';
import lottie, { AnimationItem } from 'lottie-web';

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
    let animInstance: AnimationItem | null = null;
    let active = true;

    const jsonFile =
      state === 'error'
        ? '/error-animation.lottie'
        : state === 'success'
          ? '/smile-animation.json'
          : '/scan-animation.json';

    fetch(jsonFile)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.json();
      })
      .catch(() => (state === 'error' ? fetch('/error-animation.json').then((r) => r.json()) : Promise.reject()))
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
        if (containerRef.current) {
          containerRef.current.innerHTML =
            state === 'error'
              ? '<span style="color:#DC2626; font-size:14px; font-weight:bold;">✕</span>'
              : state === 'success'
                ? '<span style="color:#16A34A; font-size:14px; font-weight:bold;">✓</span>'
                : '<span style="color:#22D3EE; font-size:12px;">◎</span>';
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

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden rounded-full transition-colors ${className}`}
    >
      <div
        ref={containerRef}
        className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:object-contain"
      />
    </div>
  );
};
