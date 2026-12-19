import { useCallback, useEffect, useState } from 'react';
import { detectIsAppMode, isCapacitorNativePlatform } from '../utils/nativeAppBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPromptEvent: BeforeInstallPromptEvent | null = null;

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function usePWAInstall(): {
  isAppMode: boolean;
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  install: () => Promise<boolean>;
} {
  const [isInstallable, setIsInstallable] = useState<boolean>(() => Boolean(deferredPromptEvent));
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      isCapacitorNativePlatform() ||
      detectIsAppMode() ||
      window.matchMedia?.('(display-mode: standalone)')?.matches === true
    );
  });

  const isIOS =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent || '');

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptEvent = e as BeforeInstallPromptEvent;
      setIsInstallable(true);
    };
    const handleInstalled = () => {
      deferredPromptEvent = null;
      setIsInstallable(false);
      setIsInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPromptEvent) return false;
    try {
      await deferredPromptEvent.prompt();
      const choice = await deferredPromptEvent.userChoice;
      deferredPromptEvent = null;
      setIsInstallable(false);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  return {
    isAppMode: detectIsAppMode() || isCapacitorNativePlatform(),
    isInstalled,
    isInstallable,
    isIOS,
    install,
  };
}
