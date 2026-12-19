import React, { useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web';

interface LoginLottieAnimationProps {
  className?: string;
  size?: number;
}

export const LoginLottieAnimation: React.FC<LoginLottieAnimationProps> = ({
  className = '',
  size = 96,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let animInstance: any = null;
    let active = true;

    fetch('/login-animation.json')
      .then((res) => res.json())
      .then((animationData) => {
        if (!active || !containerRef.current) return;
        animInstance = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData,
        });
        setLoaded(true);
      })
      .catch(() => {
        // Fallback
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
  }, []);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-2xl overflow-hidden bg-slate-900/80 border border-slate-700/60 shadow-lg shrink-0 flex items-center justify-center ${className}`}
    >
      <div ref={containerRef} className="w-full h-full flex items-center justify-center" />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80">
          <div className="w-6 h-6 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
        </div>
      )}
    </div>
  );
};
