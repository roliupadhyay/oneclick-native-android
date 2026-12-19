import { saveDeviceTokenToFirestore } from '../firestoreDb';
import { getAndroidBridge, isCapacitorNativePlatform } from './nativeAppBridge';

export type BrowserPushPermission = 'granted' | 'denied' | 'default' | 'prompt' | 'unsupported';
export type SimplePermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const permListeners = new Set<() => void>();
const sdkListeners = new Set<() => void>();

export function getBrowserPushPermission(): BrowserPushPermission {
  try {
    const bridge = getAndroidBridge();
    const nativePerm = bridge?.getPushPermissionStatus?.();
    if (nativePerm === 'granted' || nativePerm === 'denied' || nativePerm === 'prompt') {
      return nativePerm;
    }
  } catch {}
  if (typeof Notification !== 'undefined') {
    return Notification.permission;
  }
  return 'default';
}

export async function checkFcmOptedIn(_forceRefresh = false): Promise<boolean> {
  if (isCapacitorNativePlatform()) {
    return getBrowserPushPermission() === 'granted';
  }
  return getBrowserPushPermission() === 'granted';
}

export async function requestFcmPushPermission(meta?: {
  customerUserId?: string;
  customerName?: string;
  customerArea?: string;
}): Promise<{ ok: boolean; optedIn: boolean; permission: BrowserPushPermission; token?: string }> {
  try {
    const bridge = getAndroidBridge();
    if (bridge?.requestNotificationPermission) {
      bridge.requestNotificationPermission();
      const nativeToken = bridge.getFcmToken?.() || '';
      const perm = getBrowserPushPermission();
      if (nativeToken) {
        void saveDeviceTokenToFirestore({
          token: nativeToken,
          platform: 'android',
          customerUserId: meta?.customerUserId || null,
          customerName: meta?.customerName || null,
          customerArea: meta?.customerArea || null,
          permissionStatus: 'granted',
        });
      }
      permListeners.forEach((cb) => cb());
      sdkListeners.forEach((cb) => cb());
      return { ok: true, optedIn: perm === 'granted' || Boolean(nativeToken), permission: perm, token: nativeToken };
    }

    if (typeof Notification !== 'undefined' && Notification.requestPermission) {
      const res = await Notification.requestPermission();
      permListeners.forEach((cb) => cb());
      sdkListeners.forEach((cb) => cb());
      return { ok: res === 'granted', optedIn: res === 'granted', permission: res };
    }
  } catch {}
  const fallbackPerm = getBrowserPushPermission();
  return { ok: false, optedIn: fallbackPerm === 'granted', permission: fallbackPerm };
}

export function subscribePushPermissionChanges(cb: () => void): () => void {
  permListeners.add(cb);
  return () => permListeners.delete(cb);
}

export function subscribeFcmSdkChanges(cb: () => void): () => void {
  sdkListeners.add(cb);
  return () => sdkListeners.delete(cb);
}

export async function initAutoPermissionsOnLaunch(customerMeta?: {
  userId?: string;
  name?: string;
  area?: string;
}): Promise<void> {
  try {
    const bridge = getAndroidBridge();
    const nativeToken = bridge?.getFcmToken?.() || '';
    if (nativeToken) {
      await saveDeviceTokenToFirestore({
        token: nativeToken,
        platform: 'android',
        customerUserId: customerMeta?.userId || null,
        customerName: customerMeta?.name || null,
        customerArea: customerMeta?.area || null,
        permissionStatus: getBrowserPushPermission(),
      });
    }
  } catch {}
}

export async function logoutFcmSubscriberIdentity(): Promise<void> {
  try {
    localStorage.removeItem('oneclick_fcm_subscriber_key');
  } catch {}
}

export async function getGeolocationPermissionState(): Promise<SimplePermissionState> {
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      return status.state === 'granted' ? 'granted' : status.state === 'denied' ? 'denied' : 'prompt';
    }
  } catch {}
  return typeof navigator !== 'undefined' && navigator.geolocation ? 'prompt' : 'unsupported';
}

export async function requestGeolocationPermission(): Promise<SimplePermissionState> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return 'unsupported';
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve('granted'),
      () => resolve('denied'),
      { timeout: 8000 }
    );
  });
}

export async function checkPersistentStorageState(): Promise<SimplePermissionState> {
  try {
    if (navigator.storage?.persisted) {
      const ok = await navigator.storage.persisted();
      return ok ? 'granted' : 'prompt';
    }
  } catch {}
  return typeof navigator !== 'undefined' && navigator.storage ? 'prompt' : 'unsupported';
}

export async function requestPersistentStoragePermission(): Promise<SimplePermissionState> {
  try {
    if (navigator.storage?.persist) {
      const ok = await navigator.storage.persist();
      return ok ? 'granted' : 'denied';
    }
  } catch {}
  return 'unsupported';
}
