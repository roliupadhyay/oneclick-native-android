import { COMPANY_INFO } from '../data/ispData';

export const NATIVE_BACK_BUTTON_EVENT = 'oneclick:native-back-button';

export const ANDROID_APK_DOWNLOAD_URL =
  'https://github.com/roliupadhyay/oneclick-native-android/releases/latest/download/OneClickInternet-v53.apk';

export const PRODUCTION_WEB_ORIGIN = 'https://oneclickinternetbroadbandservices.com';

interface OneClickAndroidBridgeApi {
  isNativeApp?: () => boolean;
  triggerHaptic?: (style: string) => void;
  hideSplashScreen?: () => void;
  getFcmToken?: () => string;
  getPushPermissionStatus?: () => string;
  requestNotificationPermission?: () => void;
  getInstalledBuildIndex?: () => number;
  downloadPdfBase64?: (fileName: string, base64Data: string) => void;
  generateNativeInvoicePdf?: (jsonPayload: string) => void;
  openExternalUrl?: (url: string) => void;
  shareText?: (title: string, text: string) => void;
  showNetworkAlertNotification?: (
    noticeId: string,
    title: string,
    body: string,
    isEmergency: boolean
  ) => void;
}

declare global {
  interface Window {
    OneClickAndroidBridge?: OneClickAndroidBridgeApi;
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  }
}

export function getAndroidBridge(): OneClickAndroidBridgeApi | null {
  if (typeof window === 'undefined') return null;
  return window.OneClickAndroidBridge || null;
}

export function isCapacitorNativePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.OneClickAndroidBridge?.isNativeApp?.()) return true;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('native_app') === '1';
}

export function resolveApiUrl(path: string): string {
  const clean = path.trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  const normalized = clean.startsWith('/') ? clean : `/${clean}`;
  if (typeof window === 'undefined') {
    return `${PRODUCTION_WEB_ORIGIN}${normalized}`;
  }
  const origin = window.location?.origin || '';
  const isLocalShell =
    isCapacitorNativePlatform() ||
    origin.startsWith('file:') ||
    origin.startsWith('capacitor:') ||
    origin.includes('://localhost') ||
    origin.includes('://127.0.0.1');
  return isLocalShell ? `${PRODUCTION_WEB_ORIGIN}${normalized}` : normalized;
}

export function triggerAndroidNetworkAlertNotification(params: {
  id: string;
  title: string;
  body: string;
  isEmergency?: boolean;
}): boolean {
  try {
    const bridge = getAndroidBridge();
    if (bridge?.showNetworkAlertNotification) {
      bridge.showNetworkAlertNotification(
        params.id,
        params.title,
        params.body,
        Boolean(params.isEmergency)
      );
      return true;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(params.title || 'OneClick Network Alert', {
        body: params.body,
        icon: '/oneclick-logo.png',
        tag: params.id,
      });
      return true;
    }
  } catch {}
  return false;
}

export function detectIsAppMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNativePlatform()) return true;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  if ((window.navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  return false;
}

export function triggerHapticFeedback(
  style: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | number = 'light'
): void {
  try {
    const strStyle =
      typeof style === 'number'
        ? style >= 20
          ? 'heavy'
          : style >= 10
            ? 'medium'
            : 'light'
        : style;
    const bridge = getAndroidBridge();
    if (bridge?.triggerHaptic) {
      bridge.triggerHaptic(strStyle);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = typeof style === 'number' ? style : strStyle === 'heavy' || strStyle === 'error' ? 30 : 12;
      navigator.vibrate(ms);
    }
  } catch {}
}

export async function hideNativeSplashScreen(delayMs = 0): Promise<void> {
  if (delayMs > 0) {
    await new Promise((r) => window.setTimeout(r, delayMs));
  }
  try {
    getAndroidBridge()?.hideSplashScreen?.();
  } catch {}
}

export function getNativePushPermissionState(): 'granted' | 'denied' | 'prompt' | 'default' {
  try {
    const bridge = getAndroidBridge();
    const st = bridge?.getPushPermissionStatus?.();
    if (st === 'granted' || st === 'denied' || st === 'prompt') return st;
  } catch {}
  if (typeof Notification !== 'undefined') {
    return Notification.permission;
  }
  return 'default';
}

export function getNativeExternalLinkProps(isAppOrHref?: boolean | string): {
  href?: string;
  target?: string;
  rel?: string;
} {
  if (typeof isAppOrHref === 'string') {
    return {
      href: isAppOrHref,
      target: isCapacitorNativePlatform() ? '_self' : '_blank',
      rel: 'noopener noreferrer',
    };
  }
  const appMode = typeof isAppOrHref === 'boolean' ? isAppOrHref : detectIsAppMode();
  return appMode
    ? { rel: 'noopener noreferrer' }
    : { target: '_blank', rel: 'noopener noreferrer' };
}

export function launchExternalUrl(url: string): boolean {
  if (!url) return false;
  try {
    const bridge = getAndroidBridge();
    if (bridge?.openExternalUrl) {
      bridge.openExternalUrl(url);
      return true;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  } catch {
    return false;
  }
}

export function buildDirectUpiIntentUri(params: {
  upiId?: string;
  payeeName?: string;
  amount: number;
  note?: string;
  transactionRef?: string;
  trackingId?: string;
}): string {
  const pa = (params.upiId || '7208749934@ptsbi').trim();
  const query = new URLSearchParams({
    pa,
    pn: (params.payeeName || COMPANY_INFO.merchantName).trim(),
    am: Number(params.amount || 0).toFixed(2),
    cu: 'INR',
    tn: (params.note || 'OneClick Fiber Payment').slice(0, 80),
  });
  const ref = params.transactionRef || params.trackingId;
  if (ref) {
    query.set('tr', ref.slice(0, 35));
  }
  return `upi://pay?${query.toString()}`;
}

export function launchDirectUpiApp(params: {
  upiId?: string;
  payeeName?: string;
  amount: number;
  note?: string;
  transactionRef?: string;
  trackingId?: string;
}): boolean {
  const uri = buildDirectUpiIntentUri(params);
  try {
    const bridge = getAndroidBridge();
    if (bridge?.openExternalUrl) {
      bridge.openExternalUrl(uri);
      return true;
    }
    window.location.href = uri;
    return true;
  } catch {
    return false;
  }
}

export function openWhatsAppIntent(message: string, phone = '917208749934'): void {
  const cleanPhone = phone.replace(/\D/g, '') || '917208749934';
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  const bridge = getAndroidBridge();
  if (bridge?.openExternalUrl) {
    bridge.openExternalUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openReferNeighborWhatsAppShare(
  arg?: string | { referralCode?: string; customerName?: string }
): void {
  const name = typeof arg === 'string' ? arg : arg?.customerName;
  const code = typeof arg === 'object' && arg ? arg.referralCode : undefined;
  const msg = `${name ? `${name} invites you to try ` : ''}OneClick Internet Broadband (50–500 Mbps FTTH Fiber + IPTV in Kalyan East).${code ? ` Referral Code: ${code}.` : ''} Book new connection @ ₹300: https://oneclickinternetbroadbandservices.com`;
  openWhatsAppIntent(msg);
}

export async function shareAppAndReferFriend(
  arg?: string | { referralCode?: string; customerName?: string }
): Promise<{ ok: boolean; method: 'native' | 'clipboard' | 'whatsapp' }> {
  const code = typeof arg === 'object' && arg ? arg.referralCode : undefined;
  const cust = typeof arg === 'object' && arg ? arg.customerName : undefined;
  const url = typeof arg === 'string' && arg ? arg : 'https://oneclickinternetbroadbandservices.com';
  const text = `${cust ? `${cust} invites you: ` : ''}Get lightning-fast 50–500 Mbps FTTH Fiber & One IPTV in Kalyan East!${code ? ` Referral Code: ${code}.` : ''} Book @ ₹300: ${url}`;
  const bridge = getAndroidBridge();
  if (bridge?.shareText) {
    bridge.shareText('OneClick Internet Broadband', text);
    return { ok: true, method: 'native' };
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'OneClick Internet Broadband', text, url });
      return { ok: true, method: 'native' };
    } catch {
      // fall through
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    } catch {}
  }
  openWhatsAppIntent(text);
  return { ok: true, method: 'whatsapp' };
}

export type NativePositionResult = {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
  };
};

export async function getNativeCurrentPosition(
  options?: PositionOptions
): Promise<NativePositionResult | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
          coords: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
          },
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000, ...(options || {}) }
    );
  });
}
