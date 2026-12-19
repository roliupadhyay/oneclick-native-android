import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence, type Auth } from 'firebase/auth';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  logEvent,
  type Analytics,
} from 'firebase/analytics';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import {
  getMessaging,
  getToken,
  isSupported as isMessagingSupported,
  onMessage,
  type MessagePayload,
  type Messaging,
} from 'firebase/messaging';

export enum FirestoreOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: FirestoreOperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: FirestoreOperationType,
  path: string | null
): FirestoreErrorInfo {
  const currentUser = getFirebaseAuth()?.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: FirestoreOperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Web Firebase Configuration (Firestore + Analytics + Cloud Messaging).
 */
export const firebaseConfig = {
  projectId: "oneclick-internet",
  appId: "1:946474977733:web:871935f57385a8bb09e3ac",
  apiKey: "AIzaSyAyKy6aTuZyJx_wDjyg8oEb80vnwPqq2_I",
  authDomain: "oneclick-internet.firebaseapp.com",
  firestoreDatabaseId: "(default)",
  storageBucket: "oneclick-internet.firebasestorage.app",
  messagingSenderId: "946474977733",
  measurementId: "G-HTLKCENDBZ"
};

export const FIREBASE_VAPID_KEY: string = (
  import.meta.env.VITE_FIREBASE_VAPID_KEY || ''
).trim();

function isConfiguredValue(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.length > 0 &&
    !trimmed.startsWith('PASTE_YOUR_') &&
    !trimmed.includes('Apna firebaseConfig')
  );
}

export function isFirebaseConfigured(): boolean {
  return (
    isConfiguredValue(firebaseConfig.apiKey) &&
    isConfiguredValue(firebaseConfig.projectId) &&
    isConfiguredValue(firebaseConfig.appId)
  );
}

let firebaseAppInstance: FirebaseApp | null = null;
let firestoreInstance: Firestore | null = null;
let firebaseAuthInstance: Auth | null = null;
let firebaseAnalyticsInstance: Analytics | null = null;
let analyticsInitPromise: Promise<Analytics | null> | null = null;
let gtagFallbackReady = false;
let gtagLoadStarted = false;
let lastTrackedPageKey = '';
let lastTrackedPageAt = 0;
let connectionTestStarted = false;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function initDirectGtagFallback(measurementId: string): boolean {
  if (typeof window === 'undefined' || !isConfiguredValue(measurementId)) return false;
  if (gtagFallbackReady) return true;

  try {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
    }
    window.gtag('js', new Date());
    window.gtag('config', measurementId, { send_page_view: false });

    if (!gtagLoadStarted) {
      gtagLoadStarted = true;
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}"]`
      );
      if (!existing) {
        const script = document.createElement('script');
        script.async = true;
        script.src = `https://googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
        document.head.appendChild(script);
      }
    }
    gtagFallbackReady = true;
    return true;
  } catch {
    return false;
  }
}

export function getFirebaseApp(): FirebaseApp | null {
  if (firebaseAppInstance) return firebaseAppInstance;

  try {
    firebaseAppInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    return firebaseAppInstance;
  } catch (err) {
    console.error('[Firebase] Failed to initialize app:', err);
    return null;
  }
}

async function runStartupConnectionCheck(db: Firestore): Promise<void> {
  if (connectionTestStarted || typeof window === 'undefined') return;
  connectionTestStarted = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function getFirestoreRestDocumentUrl(collectionName: string, docId: string): string {
  const projectId = firebaseConfig.projectId || 'oneclick-internet';
  const rawDbId = (firebaseConfig.firestoreDatabaseId || '(default)').trim() || '(default)';
  const dbSegment = rawDbId === '(default)' ? '(default)' : encodeURIComponent(rawDbId);
  const safeCol = encodeURIComponent(collectionName.trim());
  const safeDoc = encodeURIComponent(docId.trim());
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbSegment}/documents/${safeCol}/${safeDoc}`;
}

export function getFirebaseFirestore(): Firestore | null {
  if (firestoreInstance) return firestoreInstance;
  const app = getFirebaseApp();
  if (!app) return null;

  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  try {
    firestoreInstance = initializeFirestore(
      app,
      { experimentalForceLongPolling: true },
      databaseId
    );
    void runStartupConnectionCheck(firestoreInstance);
    return firestoreInstance;
  } catch (initErr) {
    try {
      firestoreInstance = getFirestore(app, databaseId);
      void runStartupConnectionCheck(firestoreInstance);
      return firestoreInstance;
    } catch (err) {
      console.error('[Firebase] Failed to get Firestore instance:', initErr, err);
      return null;
    }
  }
}

export function getFirebaseAuth(): Auth | null {
  if (firebaseAuthInstance) return firebaseAuthInstance;
  const app = getFirebaseApp();
  if (!app) return null;

  try {
    firebaseAuthInstance = getAuth(app);
    void setPersistence(firebaseAuthInstance, browserLocalPersistence).catch(() => {});
    return firebaseAuthInstance;
  } catch (err) {
    console.error('[Firebase] Failed to get Auth instance:', err);
    return null;
  }
}

export async function getFirebaseAnalyticsAsync(): Promise<Analytics | null> {
  if (firebaseAnalyticsInstance) return firebaseAnalyticsInstance;
  if (analyticsInitPromise) return analyticsInitPromise;

  const app = getFirebaseApp();
  if (!app || typeof window === 'undefined') return null;

  analyticsInitPromise = (async () => {
    try {
      const supported = await isAnalyticsSupported().catch(() => false);
      if (supported && isConfiguredValue(firebaseConfig.measurementId)) {
        firebaseAnalyticsInstance = getAnalytics(app);
        initDirectGtagFallback(firebaseConfig.measurementId);
        return firebaseAnalyticsInstance;
      }
      initDirectGtagFallback(firebaseConfig.measurementId);
      return null;
    } catch (err) {
      console.warn('[Firebase] Analytics initialization skipped:', err);
      initDirectGtagFallback(firebaseConfig.measurementId);
      return null;
    }
  })();

  return analyticsInitPromise;
}

export function initFirebaseAnalytics(): void {
  void getFirebaseAnalyticsAsync();
}

export function trackFirebasePageView(pageName: string, pathName?: string): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const pageKey = `${pageName}|${pathName || window.location.pathname}`;
  if (pageKey === lastTrackedPageKey && now - lastTrackedPageAt < 5000) {
    return;
  }
  lastTrackedPageKey = pageKey;
  lastTrackedPageAt = now;

  void getFirebaseAnalyticsAsync().then((analytics) => {
    if (analytics) {
      try {
        logEvent(analytics, 'page_view', {
          page_title: pageName,
          page_location: window.location.href,
          page_path: pathName || window.location.pathname,
        });
      } catch {
        // Ignore analytics log failure
      }
    }
    if (typeof window.gtag === 'function' && isConfiguredValue(firebaseConfig.measurementId)) {
      try {
        window.gtag('event', 'page_view', {
          page_title: pageName,
          page_path: pathName || window.location.pathname,
        });
      } catch {
        // Ignore gtag error
      }
    }
  });
}

export function trackFirebasePlanSelection(
  planNameOrObj: string | Record<string, unknown>,
  amountVal?: number
): void {
  const obj = typeof planNameOrObj === 'object' && planNameOrObj !== null ? planNameOrObj : {};
  const planName =
    typeof planNameOrObj === 'string'
      ? planNameOrObj
      : String(obj.planName || obj.name || obj.planId || 'Broadband Plan');
  const amount =
    typeof amountVal === 'number'
      ? amountVal
      : Number(obj.amount || obj.monthlyTariff || obj.priceInr || 0);

  void getFirebaseAnalyticsAsync().then((analytics) => {
    if (analytics) {
      try {
        logEvent(analytics, 'select_item', {
          item_list_name: 'broadband_plans',
          items: [{ item_name: planName, price: amount, quantity: 1 }],
        });
      } catch {
        // Ignore
      }
    }
    if (typeof window.gtag === 'function' && isConfiguredValue(firebaseConfig.measurementId)) {
      try {
        window.gtag('event', 'select_content', {
          content_type: 'broadband_plan',
          item_id: planName,
          value: amount,
        });
      } catch {
        // Ignore
      }
    }
  });
}

export async function requestFcmNotificationToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const app = getFirebaseApp();
  if (!app) return null;

  try {
    const supported = await isMessagingSupported().catch(() => false);
    if (!supported) return null;

    const permission = await Notification.requestPermission().catch(() => 'denied');
    if (permission !== 'granted') {
      return null;
    }

    const messaging: Messaging = getMessaging(app);
    const currentToken = await getToken(messaging, {
      vapidKey: FIREBASE_VAPID_KEY || undefined,
    }).catch(() => null);

    return currentToken || null;
  } catch (err) {
    console.warn('[Firebase FCM] Token request skipped/failed:', err);
    return null;
  }
}

export function getFirestoreDb(): Firestore | null {
  return getFirebaseFirestore();
}

export function setupForegroundFcmListener(onMessageCallback: (payload: MessagePayload) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const app = getFirebaseApp();
  if (!app) return () => {};

  let unsub: (() => void) | null = null;
  void isMessagingSupported()
    .then((supported) => {
      if (!supported) return;
      const messaging = getMessaging(app);
      unsub = onMessage(messaging, (payload) => {
        onMessageCallback(payload);
      });
    })
    .catch(() => {});

  return () => {
    if (unsub) unsub();
  };
}

export async function getFcmDeviceToken(): Promise<string | null> {
  return requestFcmNotificationToken();
}

export async function initFirebaseMessaging(): Promise<Messaging | null> {
  const app = getFirebaseApp();
  if (!app) return null;
  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) return null;
  return getMessaging(app);
}

export function subscribeFcmForegroundMessages(onMsg: (payload: MessagePayload) => void): () => void {
  return setupForegroundFcmListener(onMsg);
}
