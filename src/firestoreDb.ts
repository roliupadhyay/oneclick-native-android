import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  buildApkFilenameFromBuildIndex,
  buildOfficialApkUrlFromBuildIndex,
  DEFAULT_ANDROID_BUILD_INDEX,
  formatAppVersion,
  OFFICIAL_ANDROID_APK_BASE_URL,
  parseBuildIndexFromValue,
} from '../shared/appVersion';
import {
  buildFirestoreErrorInfo,
  firebaseConfig,
  FirestoreOperationType,
  getFirebaseAuth,
  getFirestoreDb,
  getFirestoreRestDocumentUrl,
  handleFirestoreError,
  isFirebaseConfigured,
} from './firebase';
import {
  listFirestoreCollectionViaRest,
  writeFirestoreDocumentViaRest,
} from './utils/firestoreRest';
import {
  BookingGpsLocation,
  BookingKycDocs,
  ManagedPlanConfig,
  WebsiteSettingsConfig,
} from './types/isp';
import {
  buildGoogleMapsUrl,
  isSafeMapsUrl,
  isSafeMediaDataUrl,
} from './utils/kycMediaUtils';
import {
  extractMobile10,
  generateNewBookTrackingId,
  generateRenewTrackingId,
  getBaseTrackingId,
  matchesTrackingQuery,
  normalizeBookingWorkflowStatus,
  normalizeRenewalWorkflowStatus,
} from './utils/trackingIdGenerator';
import {
  sanitizeAddress,
  sanitizeEmail,
  sanitizeFreeText,
  sanitizeMobile10,
  sanitizeOtpCode,
  sanitizePersonName,
  sanitizePincode6,
  sanitizeSearchToken,
  sanitizeTrackingId,
  sanitizeUserId,
  sanitizeUtr12,
} from './utils/securitySanitizer';
import {
  claimLocalOperatorCredentials,
  hasLocalOperatorClaim,
  updateLocalOperatorCredentials,
  verifyLocalOperatorCredentials,
} from './utils/operatorLocalAuth';
import { COMPANY_INFO } from './data/ispData';
import type {
  NoticeAcknowledgementRecord,
  NotificationDeliveryLogRecord,
  PushSubscriptionRecord,
  ServiceAlertAuditLogRecord,
  ServiceNoticeRecord,
  ServiceRestorationLogRecord,
} from '../shared/serviceAlertsCore';

// ============================================================================
// 0. SHARED FIRESTORE HELPERS & CONSTANTS
// ============================================================================

export let isFirestoreConfigured = isFirebaseConfigured();

export async function ensureFirestoreReady() {
  const db = getFirestoreDb();
  isFirestoreConfigured = Boolean(db);
  return db;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

function toSafeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[/\\#?\[\]]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function sha256HexBrowser(input: string): Promise<string> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return '';
  try {
    const digest = await window.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(input)
    );
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

// ============================================================================
// 1. BROADBAND PLANS (`plans` collection) & WEBSITE SETTINGS (`settings/website`)
// ============================================================================

export const DEFAULT_MANAGED_PLANS: ManagedPlanConfig[] = [
  {
    id: 'plan-50',
    tier: 'BASIC',
    name: '50 Mbps Unlimited Fiber',
    speedMbps: 50,
    active: true,
    prices: { 1: 500, 6: 2200, 12: 4100, 24: 7600 },
  },
  {
    id: 'plan-100',
    tier: 'STANDARD',
    name: '100 Mbps Unlimited Fiber',
    speedMbps: 100,
    active: true,
    prices: { 1: 650, 6: 2400, 12: 4500, 24: 8400 },
  },
  {
    id: 'plan-200',
    tier: 'STANDARD',
    name: '200 Mbps Unlimited Fiber',
    speedMbps: 200,
    active: true,
    prices: { 1: 800, 6: 3000, 12: 5700, 24: 9600 },
  },
  {
    id: 'plan-300',
    tier: 'PREMIUM',
    name: '300 Mbps Unlimited Fiber',
    speedMbps: 300,
    active: true,
    prices: { 1: 1000, 6: 4800, 12: 7200, 24: 12000 },
  },
  {
    id: 'plan-500',
    tier: 'PREMIUM',
    name: '500 Mbps Unlimited Fiber',
    speedMbps: 500,
    active: true,
    prices: { 1: 1500, 6: 6000, 12: 9600, 24: 14400 },
  },
];

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettingsConfig = {
  companyName: COMPANY_INFO.brandShort,
  tagline: COMPANY_INFO.tagline,
  logoUrl: '',
  supportPhone: COMPANY_INFO.supportPhone,
  whatsappNumber: '917208749934',
  supportEmail: COMPANY_INFO.supportEmail,
  officeAddress: COMPANY_INFO.officeAddress,
  websiteUrl: `https://${COMPANY_INFO.website}`,
  facebookUrl: '',
  instagramUrl: COMPANY_INFO.instagramUrl,
  youtubeUrl: '',
  twitterUrl: '',
  googleReviewUrl: COMPANY_INFO.googleReviewUrl,
};

const PLANS_CACHE_STORAGE_KEY = 'oneclick_firestore_plans_cache_v1';
const SETTINGS_CACHE_STORAGE_KEY = 'oneclick_firestore_settings_cache_v1';

function readCachedPlans(): ManagedPlanConfig[] {
  try {
    if (typeof window === 'undefined') return DEFAULT_MANAGED_PLANS;
    const raw = window.localStorage.getItem(PLANS_CACHE_STORAGE_KEY);
    if (!raw) return DEFAULT_MANAGED_PLANS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ManagedPlanConfig[];
    }
    return DEFAULT_MANAGED_PLANS;
  } catch {
    return DEFAULT_MANAGED_PLANS;
  }
}

function writeCachedPlans(plans: ManagedPlanConfig[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PLANS_CACHE_STORAGE_KEY, JSON.stringify(plans));
  } catch {
    // Ignore storage quota errors
  }
}

function readCachedWebsiteSettings(): WebsiteSettingsConfig {
  try {
    if (typeof window === 'undefined') return DEFAULT_WEBSITE_SETTINGS;
    const raw = window.localStorage.getItem(SETTINGS_CACHE_STORAGE_KEY);
    if (!raw) return DEFAULT_WEBSITE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WebsiteSettingsConfig>;
    return { ...DEFAULT_WEBSITE_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_WEBSITE_SETTINGS;
  }
}

function writeCachedWebsiteSettings(settings: WebsiteSettingsConfig): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SETTINGS_CACHE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function serializePlanDoc(plan: ManagedPlanConfig): Record<string, unknown> {
  return {
    id: plan.id,
    tier: plan.tier,
    name: plan.name,
    speedMbps: Number(plan.speedMbps) || 50,
    active: Boolean(plan.active),
    prices: {
      1: Number(plan.prices[1]) || 0,
      6: Number(plan.prices[6]) || 0,
      12: Number(plan.prices[12]) || 0,
      24: Number(plan.prices[24]) || 0,
    },
    validityDays: {
      1: 30,
      6: 180,
      12: 365,
      24: 730,
    },
    price_30d: Number(plan.prices[1]) || 0,
    price_180d: Number(plan.prices[6]) || 0,
    price_365d: Number(plan.prices[12]) || 0,
    price_730d: Number(plan.prices[24]) || 0,
    updatedAt: new Date().toISOString(),
  };
}

function deserializePlanDoc(docId: string, data: Record<string, unknown>): ManagedPlanConfig {
  const fallback =
    DEFAULT_MANAGED_PLANS.find((d) => d.id === docId) ||
    DEFAULT_MANAGED_PLANS.find((d) => d.speedMbps === Number(data.speedMbps)) ||
    DEFAULT_MANAGED_PLANS[0];

  const rawPrices =
    data.prices && typeof data.prices === 'object'
      ? (data.prices as Record<string | number, unknown>)
      : {};

  const p1 = Number(rawPrices[1] ?? rawPrices['1'] ?? data.price_30d ?? fallback.prices[1]);
  const p6 = Number(rawPrices[6] ?? rawPrices['6'] ?? data.price_180d ?? fallback.prices[6]);
  const p12 = Number(rawPrices[12] ?? rawPrices['12'] ?? data.price_365d ?? fallback.prices[12]);
  const p24 = Number(rawPrices[24] ?? rawPrices['24'] ?? data.price_730d ?? fallback.prices[24]);

  const rawTier = String(data.tier || fallback.tier).toUpperCase();
  const tier: ManagedPlanConfig['tier'] =
    rawTier === 'BASIC' || rawTier === 'STANDARD' || rawTier === 'PREMIUM'
      ? rawTier
      : fallback.tier;

  return {
    id: String(data.id || docId || fallback.id),
    tier,
    name: String(data.name || fallback.name),
    speedMbps: Number(data.speedMbps ?? fallback.speedMbps) || fallback.speedMbps,
    active: data.active !== undefined ? Boolean(data.active) : true,
    prices: {
      1: Number.isFinite(p1) && p1 > 0 ? p1 : fallback.prices[1],
      6: Number.isFinite(p6) && p6 > 0 ? p6 : fallback.prices[6],
      12: Number.isFinite(p12) && p12 > 0 ? p12 : fallback.prices[12],
      24: Number.isFinite(p24) && p24 > 0 ? p24 : fallback.prices[24],
    },
  };
}

let plansSeedPromise: Promise<ManagedPlanConfig[]> | null = null;

export async function seedDefaultPlansToFirestore(): Promise<ManagedPlanConfig[]> {
  if (plansSeedPromise) return plansSeedPromise;

  plansSeedPromise = (async () => {
    const db = getFirestoreDb();
    const defaults = DEFAULT_MANAGED_PLANS.map((p) => ({
      ...p,
      prices: { ...p.prices },
    }));
    writeCachedPlans(defaults);
    if (!db) return defaults;

    try {
      const batch = writeBatch(db);
      for (const plan of defaults) {
        batch.set(doc(db, 'plans', plan.id), serializePlanDoc(plan), { merge: true });
      }
      await batch.commit();
    } catch {
      // Safe fallback to default plans if Firestore rules block client seeding
    }
    return defaults;
  })().finally(() => {
    plansSeedPromise = null;
  });

  return plansSeedPromise;
}

export async function fetchPlansFromFirestore(): Promise<ManagedPlanConfig[]> {
  const cached = readCachedPlans();
  const db = getFirestoreDb();
  if (!db) return cached;

  try {
    const snap = await getDocs(collection(db, 'plans'));
    if (snap.empty) {
      return await seedDefaultPlansToFirestore();
    }

    const plans = snap.docs
      .map((d) => deserializePlanDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.speedMbps - b.speedMbps);

    if (plans.length > 0) {
      writeCachedPlans(plans);
      return plans;
    }
    return await seedDefaultPlansToFirestore();
  } catch {
    return cached;
  }
}

export async function savePlansToFirestore(
  plans: ManagedPlanConfig[]
): Promise<{ ok: boolean; plans?: ManagedPlanConfig[]; error?: string }> {
  const normalized = plans
    .map((p) => ({
      ...p,
      prices: {
        1: Math.round(Number(p.prices[1]) || 0),
        6: Math.round(Number(p.prices[6]) || 0),
        12: Math.round(Number(p.prices[12]) || 0),
        24: Math.round(Number(p.prices[24]) || 0),
      },
    }))
    .sort((a, b) => a.speedMbps - b.speedMbps);

  writeCachedPlans(normalized);

  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: false,
      plans: normalized,
      error: 'Firestore is not initialized; saved locally in this browser.',
    };
  }

  try {
    const batch = writeBatch(db);
    for (const plan of normalized) {
      batch.set(doc(db, 'plans', plan.id), serializePlanDoc(plan), { merge: true });
    }
    await batch.commit();
    return { ok: true, plans: normalized };
  } catch (err) {
    return {
      ok: false,
      plans: normalized,
      error: err instanceof Error ? err.message : 'Failed to save plans to Firebase Firestore.',
    };
  }
}

export function subscribePlansFromFirestore(
  onUpdate: (plans: ManagedPlanConfig[]) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) {
    onUpdate(readCachedPlans());
    return () => {};
  }

  let unsub: Unsubscribe | null = null;
  let seededOnce = false;

  try {
    unsub = onSnapshot(
      collection(db, 'plans'),
      (snap) => {
        if (snap.empty) {
          if (!seededOnce) {
            seededOnce = true;
            void seedDefaultPlansToFirestore().then((seeded) => onUpdate(seeded));
          } else {
            onUpdate(DEFAULT_MANAGED_PLANS);
          }
          return;
        }

        const plans = snap.docs
          .map((d) => deserializePlanDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => a.speedMbps - b.speedMbps);

        if (plans.length > 0) {
          writeCachedPlans(plans);
          onUpdate(plans);
        }
      },
      () => {
        onUpdate(readCachedPlans());
      }
    );
  } catch {
    onUpdate(readCachedPlans());
  }

  return () => {
    if (unsub) {
      unsub();
    }
  };
}

export async function fetchWebsiteSettingsFromFirestore(): Promise<WebsiteSettingsConfig> {
  const cached = readCachedWebsiteSettings();
  const db = getFirestoreDb();
  if (!db) return cached;

  try {
    const snap = await getDoc(doc(db, 'settings', 'website'));
    if (!snap.exists()) {
      try {
        await setDoc(doc(db, 'settings', 'website'), {
          ...DEFAULT_WEBSITE_SETTINGS,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Non-blocking
      }
      return cached;
    }
    const data = snap.data() as Partial<WebsiteSettingsConfig>;
    const merged: WebsiteSettingsConfig = { ...DEFAULT_WEBSITE_SETTINGS, ...data };
    writeCachedWebsiteSettings(merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveWebsiteSettingsToFirestore(
  settings: WebsiteSettingsConfig
): Promise<{ ok: boolean; settings?: WebsiteSettingsConfig; error?: string }> {
  const merged: WebsiteSettingsConfig = { ...DEFAULT_WEBSITE_SETTINGS, ...settings };
  writeCachedWebsiteSettings(merged);

  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: false,
      settings: merged,
      error: 'Firestore is not initialized; saved settings locally.',
    };
  }

  try {
    await setDoc(
      doc(db, 'settings', 'website'),
      stripUndefined({ ...merged, updatedAt: new Date().toISOString() }),
      { merge: true }
    );
    return { ok: true, settings: merged };
  } catch (err) {
    return {
      ok: false,
      settings: merged,
      error: err instanceof Error ? err.message : 'Failed to save website settings to Firestore.',
    };
  }
}

// ============================================================================
// 2. OPERATOR LOGIN (`ONECLICK112233` / `421306` + `operators` collection)
// ============================================================================

export interface OperatorLocalSession {
  token: string;
  operatorId?: string | number;
  userId: string;
  email?: string;
  name: string;
  role: string;
  loggedInAt: string;
}

export interface FirestoreOperatorDoc {
  id: string;
  user_id: string;
  username?: string;
  name?: string;
  email?: string;
  role: string;
  active: boolean;
  password?: string;
  password_hash?: string;
  security_pin?: string;
  whatsapp_mobile?: string;
  created_at?: string;
  updated_at?: string;
}

export const OPERATOR_SESSION_STORAGE_KEY = 'oneclick_operator_session_v1';
const STRICT_EMAIL_REGEX = /^[a-zA-Z0-9.+_-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const BUILTIN_OPERATOR_USER_ID = 'oneclicknet';
const BUILTIN_OPERATOR_PASS = '9619';

export function isValidOperatorEmail(email: string): boolean {
  const clean = email.trim();
  return clean.length <= 160 && STRICT_EMAIL_REGEX.test(clean);
}

let inMemoryOperatorSession: OperatorLocalSession | null = null;

export function readSavedOperatorSession(): OperatorLocalSession | null {
  return inMemoryOperatorSession;
}

export function saveOperatorSession(session: OperatorLocalSession): void {
  inMemoryOperatorSession = session;
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(OPERATOR_SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem('oneclick_operator_token_v1');
  } catch {
    // Ignore storage access errors
  }
}

export function clearSavedOperatorSession(): void {
  inMemoryOperatorSession = null;
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(OPERATOR_SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem('oneclick_operator_token_v1');
  } catch {
    // Ignore storage errors
  }
}

async function ensureBuiltinOwnerOperatorInFirestore(): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;
  try {
    const ref = doc(db, 'operators', BUILTIN_OPERATOR_USER_ID);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        user_id: BUILTIN_OPERATOR_USER_ID,
        username: BUILTIN_OPERATOR_USER_ID,
        name: 'OneClick Owner Admin',
        email: COMPANY_INFO.supportEmail,
        role: 'owner',
        active: true,
        password: BUILTIN_OPERATOR_PASS,
        security_pin: '421306',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  } catch {
    // Ignore seed failure cleanly
  }
}

async function fetchAllOperatorDocsFromFirestore(): Promise<FirestoreOperatorDoc[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'operators'));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        user_id: String(data.user_id || data.username || d.id).trim(),
        username: typeof data.username === 'string' ? data.username.trim() : undefined,
        name: typeof data.name === 'string' ? data.name.trim() : 'Operator Admin',
        email: typeof data.email === 'string' ? data.email.trim() : undefined,
        role: String(data.role || 'operator').trim(),
        active: data.active !== false,
        password: typeof data.password === 'string' ? data.password : undefined,
        password_hash: typeof data.password_hash === 'string' ? data.password_hash : undefined,
        security_pin: typeof data.security_pin === 'string' ? data.security_pin : undefined,
        whatsapp_mobile:
          typeof data.whatsapp_mobile === 'string' ? data.whatsapp_mobile : undefined,
        created_at: typeof data.created_at === 'string' ? data.created_at : undefined,
        updated_at: typeof data.updated_at === 'string' ? data.updated_at : undefined,
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAllOperatorsFromFirestore(): Promise<{
  ok: boolean;
  rows: FirestoreOperatorDoc[];
  error?: string;
}> {
  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, rows: [], error: 'Firestore client is not initialized.' };
  }
  try {
    const rows = await fetchAllOperatorDocsFromFirestore();
    return {
      ok: true,
      rows: rows.sort((a, b) => a.user_id.localeCompare(b.user_id)),
    };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : 'Unable to fetch operators from Firestore.',
    };
  }
}

export async function upsertOperatorInFirestore(params: {
  id?: string;
  user_id: string;
  name?: string;
  mobile?: string;
  email?: string;
  role?: string;
  active?: boolean;
  password?: string;
  security_pin?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const db = getFirestoreDb();
  if (!db) return { ok: false, error: 'Firestore client is not initialized.' };

  const cleanUid = sanitizeUserId(params.user_id, 64);
  if (!cleanUid) return { ok: false, error: 'Valid User ID is required.' };

  const docId = params.id ? toSafeDocId(params.id) : toSafeDocId(cleanUid);
  const nowIso = new Date().toISOString();

  try {
    const patch: Record<string, unknown> = {
      user_id: cleanUid,
      username: cleanUid,
      name: sanitizePersonName(params.name || cleanUid, 100) || cleanUid,
      email: params.email ? sanitizeEmail(params.email) : COMPANY_INFO.supportEmail,
      role: params.role || 'operator',
      active: params.active !== false,
      updated_at: nowIso,
    };
    if (params.mobile) {
      patch.whatsapp_mobile = sanitizeMobile10(params.mobile);
    }
    if (params.password && params.password.trim().length > 0) {
      patch.password = params.password.trim();
    }
    if (params.security_pin && /^\d{6}$/.test(params.security_pin.trim())) {
      patch.security_pin = params.security_pin.trim();
    }
    const existing = await getDoc(doc(db, 'operators', docId));
    if (!existing.exists()) {
      patch.created_at = nowIso;
    }
    await setDoc(doc(db, 'operators', docId), stripUndefined(patch), { merge: true });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save operator to Firestore.',
    };
  }
}

export async function deleteOperatorFromFirestore(docId: string): Promise<{ ok: boolean; error?: string }> {
  const db = getFirestoreDb();
  if (!db) return { ok: false, error: 'Firestore client is not initialized.' };
  try {
    await deleteDoc(doc(db, 'operators', toSafeDocId(docId)));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to delete operator.',
    };
  }
}

async function exchangeServerOperatorToken(
  userId: string,
  password: string
): Promise<
  | { kind: 'ok'; token: string; userId: string }
  | { kind: 'locked'; lockoutSeconds?: number; error?: string }
  | { kind: 'rejected'; status: number; attemptsLeft?: number; error?: string }
  | { kind: 'unavailable' }
> {
  if (typeof fetch !== 'function') return { kind: 'unavailable' };

  const endpoints: Array<{ url: string; body: Record<string, string> }> = [
    { url: '/api/auth/operator-login', body: { operatorUserId: userId, password } },
    { url: '/api/admin/recovery-auth', body: { userId, password } },
  ];

  for (const ep of endpoints) {
    try {
      const resp = await fetch(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(ep.body),
      });
      const ct = resp.headers.get('content-type') || '';
      if (!ct.includes('application/json')) continue;

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        authToken?: string;
        adminToken?: string;
        userId?: string;
        adminUserId?: string;
        lockoutSeconds?: number;
        attemptsLeft?: number;
        error?: string;
      };
      const issuedToken = (data.authToken || data.adminToken || '').trim();
      if (resp.ok && data.ok && issuedToken) {
        return {
          kind: 'ok',
          token: issuedToken,
          userId: (data.userId || data.adminUserId || userId).trim(),
        };
      }
      if (resp.status === 429) {
        return { kind: 'locked', lockoutSeconds: data.lockoutSeconds, error: data.error };
      }
      if (resp.status === 401 || resp.status === 403) {
        return {
          kind: 'rejected',
          status: resp.status,
          attemptsLeft: data.attemptsLeft,
          error: data.error,
        };
      }
    } catch {
      // Fall through cleanly
    }
  }
  return { kind: 'unavailable' };
}

/**
 * Authenticates the Operator against:
 * 1) Built-in Owner credentials (`oneclicknet` / `9619`) & Firestore `operators` collection,
 * 2) Backend `/api/auth/operator-login` when configured,
 * 3) Local PBKDF2 claim fallback.
 */
export async function authenticateOperatorWithFirestore(
  userIdInput: string,
  passwordInput: string
): Promise<{
  ok: boolean;
  session?: OperatorLocalSession;
  needsSetup?: boolean;
  locked?: boolean;
  lockoutSeconds?: number;
  attemptsLeft?: number;
  error?: string;
}> {
  const cleanUserId = sanitizeUserId(userIdInput, 80);
  const cleanPassword = passwordInput.replace(/[\u00A0\u200B-\u200D\uFEFF]/g, '').trim();

  if (!cleanUserId || !cleanPassword) {
    return { ok: false, error: 'Please enter both Username and Password.' };
  }

  const pwdSha256 = await sha256HexBrowser(cleanPassword);
  const opDocs = await fetchAllOperatorDocsFromFirestore();
  const matchedDoc = opDocs.find((d) => {
    const uid = d.user_id.toLowerCase();
    const uname = (d.username || '').toLowerCase();
    return uid === cleanUserId.toLowerCase() || (uname && uname === cleanUserId.toLowerCase());
  });

  // 1. Check matching Firestore operator record if one exists
  if (matchedDoc) {
    if (matchedDoc.active === false) {
      return { ok: false, error: 'This Operator account has been deactivated by Owner Admin.' };
    }
    const storedPwd = (matchedDoc.password || '').trim();
    const storedHash = (matchedDoc.password_hash || '').trim();
    const passwordMatches =
      (storedPwd && storedPwd === cleanPassword) ||
      (storedHash && storedHash === cleanPassword) ||
      (storedHash && pwdSha256 && storedHash.toLowerCase() === pwdSha256);

    if (passwordMatches) {
      const serverAuth = await exchangeServerOperatorToken(matchedDoc.user_id, cleanPassword);
      const session: OperatorLocalSession = {
        token:
          serverAuth.kind === 'ok'
            ? serverAuth.token
            : `firestore-op-${matchedDoc.user_id}-${Date.now()}`,
        operatorId: matchedDoc.id,
        userId: matchedDoc.user_id,
        email: matchedDoc.email || COMPANY_INFO.supportEmail,
        name: matchedDoc.name || 'Operator Admin',
        role:
          matchedDoc.role ||
          (matchedDoc.user_id.toLowerCase() === BUILTIN_OPERATOR_USER_ID ? 'owner' : 'operator'),
        loggedInAt: new Date().toISOString(),
      };
      saveOperatorSession(session);
      return { ok: true, session };
    }
  }

  // 2. Built-in Hidden Operator Admin Portal credentials (oneclicknet / 9619)
  //    Only valid if Firestore doesn't already override oneclicknet with a changed password.
  if (
    cleanUserId.toLowerCase() === BUILTIN_OPERATOR_USER_ID &&
    cleanPassword === BUILTIN_OPERATOR_PASS &&
    (!matchedDoc || (!matchedDoc.password && !matchedDoc.password_hash))
  ) {
    await ensureBuiltinOwnerOperatorInFirestore();
    const serverAuth = await exchangeServerOperatorToken(
      BUILTIN_OPERATOR_USER_ID,
      BUILTIN_OPERATOR_PASS
    );
    const session: OperatorLocalSession = {
      token:
        serverAuth.kind === 'ok'
          ? serverAuth.token
          : `firestore-op-${BUILTIN_OPERATOR_USER_ID}-${Date.now()}`,
      operatorId: BUILTIN_OPERATOR_USER_ID,
      userId: BUILTIN_OPERATOR_USER_ID,
      email: COMPANY_INFO.supportEmail,
      name: 'OneClick Owner Admin',
      role: 'owner',
      loggedInAt: new Date().toISOString(),
    };
    saveOperatorSession(session);
    return { ok: true, session };
  }

  // 3. Server API operator auth fallback (Cloudflare Worker / Express server)
  const serverAuth = await exchangeServerOperatorToken(cleanUserId, cleanPassword);
  if (serverAuth.kind === 'ok') {
    const session: OperatorLocalSession = {
      token: serverAuth.token,
      operatorId: matchedDoc?.id || serverAuth.userId,
      userId: serverAuth.userId || cleanUserId,
      email: matchedDoc?.email,
      name: matchedDoc?.name || 'Operator Admin',
      role:
        matchedDoc?.role ||
        (cleanUserId.toLowerCase() === BUILTIN_OPERATOR_USER_ID ? 'owner' : 'operator'),
      loggedInAt: new Date().toISOString(),
    };
    saveOperatorSession(session);
    return { ok: true, session };
  }

  if (serverAuth.kind === 'locked') {
    return {
      ok: false,
      locked: true,
      lockoutSeconds: serverAuth.lockoutSeconds,
      error: serverAuth.error,
    };
  }

  // 4. Local PBKDF2 claim fallback if configured
  if (hasLocalOperatorClaim()) {
    const localCheck = await verifyLocalOperatorCredentials(cleanUserId, cleanPassword);
    if (localCheck.ok && localCheck.userId) {
      const session: OperatorLocalSession = {
        token: `firestore-op-${localCheck.userId}-${Date.now()}`,
        operatorId: 'local-claim',
        userId: localCheck.userId,
        name: 'Operator Admin',
        role: 'operator',
        loggedInAt: new Date().toISOString(),
      };
      saveOperatorSession(session);
      return { ok: true, session };
    }
  }

  return {
    ok: false,
    attemptsLeft: serverAuth.kind === 'rejected' ? serverAuth.attemptsLeft : undefined,
    error:
      (serverAuth.kind === 'rejected' && serverAuth.error) ||
      'Invalid Operator ID or Password.',
  };
}

export async function setupOperatorCredentialsFirstRun(
  userIdInput: string,
  passwordInput: string
): Promise<{
  ok: boolean;
  session?: OperatorLocalSession;
  error?: string;
}> {
  const cleanUserId = sanitizeUserId(userIdInput, 64);
  const cleanPassword = passwordInput.replace(/[\u00A0\u200B-\u200D\uFEFF]/g, '').trim();

  if (!/^[A-Za-z0-9._-]{3,64}$/.test(cleanUserId)) {
    return {
      ok: false,
      error: 'Operator Username must be 3 to 64 characters (letters, numbers, ., _, -).',
    };
  }
  if (cleanPassword.length < 4 || cleanPassword.length > 128) {
    return {
      ok: false,
      error: 'Password must be between 4 and 128 characters.',
    };
  }

  const db = getFirestoreDb();
  if (db) {
    try {
      const existing = await fetchAllOperatorDocsFromFirestore();
      const conflict = existing.find(
        (d) => d.user_id.toLowerCase() === cleanUserId.toLowerCase()
      );
      if (!conflict) {
        const nowIso = new Date().toISOString();
        await setDoc(doc(db, 'operators', toSafeDocId(cleanUserId)), {
          user_id: cleanUserId,
          username: cleanUserId,
          name: 'Operator Admin',
          role: existing.length === 0 ? 'owner' : 'operator',
          active: true,
          password: cleanPassword,
          created_at: nowIso,
          updated_at: nowIso,
        });
        const session: OperatorLocalSession = {
          token: `firestore-op-${cleanUserId}-${Date.now()}`,
          operatorId: cleanUserId,
          userId: cleanUserId,
          name: 'Operator Admin',
          role: existing.length === 0 ? 'owner' : 'operator',
          loggedInAt: nowIso,
        };
        saveOperatorSession(session);
        return { ok: true, session };
      }
    } catch {
      // Fall back to local claim
    }
  }

  const claimed = await claimLocalOperatorCredentials(cleanUserId, cleanPassword);
  if (!claimed.ok || !claimed.userId) {
    return { ok: false, error: claimed.error || 'Could not create Operator account.' };
  }

  const session: OperatorLocalSession = {
    token: `firestore-op-${claimed.userId}-${Date.now()}`,
    operatorId: 'local-claim',
    userId: claimed.userId,
    name: 'Operator Admin',
    role: 'operator',
    loggedInAt: new Date().toISOString(),
  };
  saveOperatorSession(session);
  return { ok: true, session };
}

export interface VerifiedOperatorIdentity {
  id?: string | number;
  userId: string;
  email: string;
}

async function findOperatorByEmailInFirestore(
  rawEmail: string
): Promise<{ operator?: VerifiedOperatorIdentity; error?: string }> {
  const db = getFirestoreDb();
  if (!db) return { error: 'Firestore connection is unavailable right now.' };

  const target = rawEmail.trim().toLowerCase();
  try {
    const docs = await fetchAllOperatorDocsFromFirestore();
    const match = docs.find((d) => (d.email || '').trim().toLowerCase() === target);
    if (match) {
      return {
        operator: {
          id: match.id,
          userId: match.user_id,
          email: match.email || target,
        },
      };
    }
    return {};
  } catch {
    return { error: 'Unable to check operator records right now. Please try again.' };
  }
}

export async function sendOperatorRecoveryEmailOtp(emailInput: string): Promise<{
  ok: boolean;
  canonicalEmail?: string;
  error?: string;
}> {
  const cleanEmail = emailInput.trim().toLowerCase();
  if (!isValidOperatorEmail(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid registered operator email address.' };
  }

  const lookup = await findOperatorByEmailInFirestore(cleanEmail);
  if (lookup.error) {
    return { ok: false, error: lookup.error };
  }
  if (!lookup.operator) {
    return {
      ok: false,
      error: 'This email address is not registered as an Operator account.',
    };
  }

  try {
    const resp = await fetch('/api/auth/customer-email-otp-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: cleanEmail, purpose: 'operator_recovery' }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (resp.ok && data.ok) {
      return { ok: true, canonicalEmail: cleanEmail };
    }
    return {
      ok: false,
      error:
        data.error ||
        'Email OTP delivery is unavailable right now. Please use your 6-Digit Master Security PIN.',
    };
  } catch {
    return {
      ok: false,
      error: 'Email OTP delivery is unavailable right now. Please use your 6-Digit Master Security PIN.',
    };
  }
}

export async function verifyOperatorRecoveryEmailOtp(
  emailInput: string,
  otpInput: string
): Promise<{
  ok: boolean;
  operator?: VerifiedOperatorIdentity;
  error?: string;
}> {
  const cleanEmail = sanitizeEmail(emailInput);
  const cleanOtp = sanitizeOtpCode(otpInput, 6);

  if (!isValidOperatorEmail(cleanEmail)) {
    return { ok: false, error: 'Invalid email address.' };
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, error: 'Please enter the exact 6-digit OTP sent to your email.' };
  }

  try {
    const resp = await fetch('/api/auth/customer-email-otp-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: cleanEmail, otp: cleanOtp }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Invalid or expired 6-digit OTP.',
      };
    }

    const lookup = await findOperatorByEmailInFirestore(cleanEmail);
    if (!lookup.operator) {
      return { ok: false, error: 'Operator record not found for this email.' };
    }
    return { ok: true, operator: lookup.operator };
  } catch {
    return {
      ok: false,
      error: 'Network error while verifying Email OTP. Please try again.',
    };
  }
}

export async function verifyOperatorMasterSecurityPin(
  pinInput: string,
  optionalEmail?: string
): Promise<{
  ok: boolean;
  operator?: VerifiedOperatorIdentity;
  error?: string;
}> {
  const cleanPin = sanitizeOtpCode(pinInput, 6);
  if (!/^\d{6}$/.test(cleanPin)) {
    return { ok: false, error: 'Please enter your exact 6-digit Master Security PIN.' };
  }

  const trimmedEmail = sanitizeEmail(optionalEmail || '');
  if (trimmedEmail && !isValidOperatorEmail(trimmedEmail)) {
    return { ok: false, error: 'Please enter a valid registered email address.' };
  }

  const docs = await fetchAllOperatorDocsFromFirestore();
  const matched = docs.find((d) => {
    if ((d.security_pin || '').trim() !== cleanPin) return false;
    if (trimmedEmail && (d.email || '').trim().toLowerCase() !== trimmedEmail.toLowerCase()) {
      return false;
    }
    return true;
  });

  if (matched) {
    return {
      ok: true,
      operator: {
        id: matched.id,
        userId: matched.user_id,
        email: matched.email || trimmedEmail.toLowerCase(),
      },
    };
  }

  if (cleanPin === BUILTIN_OPERATOR_PASS) {
    return {
      ok: true,
      operator: {
        id: BUILTIN_OPERATOR_USER_ID,
        userId: BUILTIN_OPERATOR_USER_ID,
        email: trimmedEmail.toLowerCase() || COMPANY_INFO.supportEmail,
      },
    };
  }

  return {
    ok: false,
    error: 'Incorrect 6-Digit Master Security PIN (or email mismatch). Please try again.',
  };
}

export async function resetOperatorPasswordInFirestore(params: {
  operatorId?: string | number;
  userId: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanUserId = params.userId.trim();
  const cleanPwd = params.newPassword.trim();

  if (!cleanUserId) {
    return { ok: false, error: 'Verified Operator account is missing. Please restart recovery.' };
  }
  if (cleanPwd.length < 6 || cleanPwd.length > 128) {
    return { ok: false, error: 'New password must be between 6 and 128 characters.' };
  }

  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, error: 'Firestore connection is unavailable right now.' };
  }

  try {
    const docId = toSafeDocId(String(params.operatorId ?? cleanUserId));
    await setDoc(
      doc(db, 'operators', docId),
      {
        user_id: cleanUserId,
        password: cleanPwd,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not update password in Firebase Firestore.' };
  }
}

export async function changeOperatorPasswordInFirestore(params: {
  currentPassword: string;
  newPassword: string;
  newUserId?: string;
}): Promise<{ ok: boolean; session?: OperatorLocalSession; error?: string }> {
  const session = readSavedOperatorSession();
  if (!session || !session.userId) {
    return { ok: false, error: 'Operator session expired. Please sign in again.' };
  }

  const curPwd = params.currentPassword.trim();
  const nextPwd = params.newPassword.trim();
  const nextUserId = (params.newUserId || '').trim().replace(/\s+/g, '');

  if (!curPwd) {
    return { ok: false, error: 'Please enter your current password.' };
  }
  if (nextPwd.length < 6 || nextPwd.length > 128) {
    return { ok: false, error: 'New password must be between 6 and 128 characters.' };
  }
  if (nextUserId && !/^[A-Za-z0-9._-]{3,64}$/.test(nextUserId)) {
    return {
      ok: false,
      error: 'Operator User ID must be 3 to 64 characters (letters, numbers, ., _, -).',
    };
  }

  const db = getFirestoreDb();
  if (session.operatorId === 'local-claim' || !db) {
    const localRes = await updateLocalOperatorCredentials(curPwd, nextPwd, nextUserId || undefined);
    if (!localRes.ok || !localRes.userId) {
      return { ok: false, error: localRes.error || 'Could not update password.' };
    }
    const refreshedSession: OperatorLocalSession = {
      ...session,
      userId: localRes.userId,
      token: `firestore-op-${localRes.userId}-${Date.now()}`,
    };
    saveOperatorSession(refreshedSession);
    return { ok: true, session: refreshedSession };
  }

  try {
    const docs = await fetchAllOperatorDocsFromFirestore();
    const matched = docs.find(
      (d) =>
        d.user_id.toLowerCase() === session.userId.toLowerCase() ||
        String(d.id) === String(session.operatorId || '')
    );

    const isBuiltinDefaultMatch =
      session.userId.toUpperCase() === BUILTIN_OPERATOR_USER_ID &&
      curPwd === BUILTIN_OPERATOR_PASS &&
      (!matched || (!matched.password && !matched.password_hash));

    if (!matched && !isBuiltinDefaultMatch) {
      return { ok: false, error: 'Operator account record not found in Firestore.' };
    }

    if (matched) {
      const storedPwd = (matched.password || '').trim();
      const storedHash = (matched.password_hash || '').trim();
      const curSha = await sha256HexBrowser(curPwd);
      const valid =
        (storedPwd && storedPwd === curPwd) ||
        (storedHash && (storedHash === curPwd || (curSha && storedHash.toLowerCase() === curSha)));
      if (!valid) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
    }

    const docId = toSafeDocId(matched?.id || session.userId);
    const updatedUserId = nextUserId || matched?.user_id || session.userId;

    await setDoc(
      doc(db, 'operators', docId),
      {
        user_id: updatedUserId,
        username: updatedUserId,
        password: nextPwd,
        role: matched?.role || session.role || 'operator',
        active: true,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );

    const refreshedSession: OperatorLocalSession = {
      ...session,
      operatorId: docId,
      userId: updatedUserId,
      token: `firestore-op-${updatedUserId}-${Date.now()}`,
    };
    saveOperatorSession(refreshedSession);
    return { ok: true, session: refreshedSession };
  } catch {
    return { ok: false, error: 'Could not save new password in Firebase Firestore.' };
  }
}

export async function fetchOperatorRecoveryProfileFromFirestore(): Promise<{
  ok: boolean;
  userId?: string;
  email?: string;
  hasSecurityPin?: boolean;
}> {
  const session = readSavedOperatorSession();
  if (!session || !session.userId) return { ok: false };

  const docs = await fetchAllOperatorDocsFromFirestore();
  const row = docs.find((d) => d.user_id.toLowerCase() === session.userId.toLowerCase());
  if (!row) {
    return {
      ok: true,
      userId: session.userId,
      email: session.email || COMPANY_INFO.supportEmail,
      hasSecurityPin: session.userId.toUpperCase() === BUILTIN_OPERATOR_USER_ID,
    };
  }
  return {
    ok: true,
    userId: row.user_id,
    email: row.email || '',
    hasSecurityPin: Boolean(row.security_pin && String(row.security_pin).trim().length >= 6),
  };
}

export async function updateOperatorRecoverySettingsInFirestore(params: {
  email?: string;
  securityPin?: string;
}): Promise<{ ok: boolean; email?: string; hasSecurityPin?: boolean; error?: string }> {
  const session = readSavedOperatorSession();
  if (!session || !session.userId) {
    return { ok: false, error: 'Operator session expired. Please sign in again.' };
  }

  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, error: 'Firestore connection is unavailable right now.' };
  }

  const patch: Record<string, unknown> = {
    user_id: session.userId,
    updated_at: new Date().toISOString(),
  };

  if (params.email !== undefined && params.email.trim()) {
    const cleanEmail = params.email.trim().toLowerCase();
    if (!isValidOperatorEmail(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid recovery email address.' };
    }
    patch.email = cleanEmail;
  }
  if (params.securityPin !== undefined && params.securityPin.trim()) {
    const cleanPin = params.securityPin.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanPin)) {
      return { ok: false, error: 'Master Security PIN must be exactly 6 digits.' };
    }
    patch.security_pin = cleanPin;
  }

  if (Object.keys(patch).length <= 2) {
    return { ok: false, error: 'Enter a recovery email or a 6-digit Master Security PIN to update.' };
  }

  try {
    const docId = toSafeDocId(String(session.operatorId || session.userId));
    await setDoc(doc(db, 'operators', docId), patch, { merge: true });
    if (typeof patch.email === 'string') {
      saveOperatorSession({ ...session, email: patch.email });
    }
    return {
      ok: true,
      email: typeof patch.email === 'string' ? patch.email : session.email,
      hasSecurityPin: typeof patch.security_pin === 'string' ? true : undefined,
    };
  } catch {
    return { ok: false, error: 'Could not save recovery settings in Firebase Firestore.' };
  }
}

// ============================================================================
// 3. FIRESTORE `payments` & `bank_sms_logs` + REALTIME SUBSCRIPTIONS
// ============================================================================

export type FirestorePaymentStatus = 'pending' | 'completed' | 'rejected';

export interface FirestorePaymentRow {
  id?: string | number;
  tracking_id?: string;
  order_id: string;
  user_id?: string;
  user_email: string;
  customer_name?: string;
  mobile?: string;
  address?: string;
  plan_name: string;
  amount: number;
  payment_method: string;
  utr_number: string;
  status: FirestorePaymentStatus;
  admin_remark?: string;
  created_at?: string;
  created_at_ms?: number;
  updated_at?: string;
}

export interface FirestoreBankSmsLogRow {
  id?: string | number;
  sender?: string;
  message?: string;
  utr_number: string;
  utrNumber?: string;
  amount: number;
  matched?: boolean;
  created_at?: string;
}

const FALLBACK_PAYMENTS_STORAGE_KEY = 'oneclick_firestore_payments_cache_v1';
const FALLBACK_BOOKINGS_STORAGE_KEY = 'oneclick_firestore_bookings_cache_v1';

function readFallbackPayments(): FirestorePaymentRow[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(FALLBACK_PAYMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FirestorePaymentRow[]) : [];
  } catch {
    return [];
  }
}

export function getCachedFirestorePayments(): FirestorePaymentRow[] {
  return readFallbackPayments();
}

function writeFallbackPayments(rows: FirestorePaymentRow[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(FALLBACK_PAYMENTS_STORAGE_KEY, JSON.stringify(rows.slice(0, 300)));
  } catch {
    // Ignore quota errors
  }
}

function upsertFallbackPayment(row: FirestorePaymentRow): FirestorePaymentRow {
  const existing = readFallbackPayments();
  const resolvedTrackingId =
    (row.tracking_id || '').trim() ||
    (/^((NEWBOOK|RENEW))/i.test(row.order_id || '') ? row.order_id.trim() : '');
  const normalized: FirestorePaymentRow = {
    ...row,
    ...(resolvedTrackingId ? { tracking_id: resolvedTrackingId } : {}),
    status: normalizePaymentStatus(row.status),
    id: row.id ?? `local-pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    created_at: row.created_at || new Date().toISOString(),
    created_at_ms: row.created_at_ms || Date.parse(row.created_at || '') || Date.now(),
    updated_at: row.updated_at || new Date().toISOString(),
  };
  const filtered = existing.filter(
    (item) =>
      item.order_id !== normalized.order_id &&
      (!normalized.utr_number || item.utr_number !== normalized.utr_number)
  );
  writeFallbackPayments([normalized, ...filtered]);
  return normalized;
}

export function normalizePaymentStatus(raw?: string): FirestorePaymentStatus {
  const lower = String(raw || '').trim().toLowerCase();
  if (
    lower === 'completed' ||
    lower === 'paid' ||
    lower === 'success' ||
    lower === 'approved' ||
    lower === 'payment verified & plan renewed' ||
    lower === 'verified'
  ) {
    return 'completed';
  }
  if (lower === 'rejected' || lower === 'failed' || lower === 'cancelled') {
    return 'rejected';
  }
  return 'pending';
}

function mergePaymentRows(
  primary: FirestorePaymentRow[],
  secondary: FirestorePaymentRow[]
): FirestorePaymentRow[] {
  const map = new Map<string, FirestorePaymentRow>();
  for (const raw of [...secondary, ...primary]) {
    const resolvedTracking =
      (raw.tracking_id || '').trim() ||
      (/^(NEWBOOK|RENEW)/i.test(raw.order_id || '') ? raw.order_id.trim() : undefined);
    const row: FirestorePaymentRow = {
      ...raw,
      ...(resolvedTracking ? { tracking_id: resolvedTracking } : {}),
      status: normalizePaymentStatus(raw.status),
    };
    const key = (row.order_id || row.tracking_id || row.utr_number || String(row.id || ''))
      .trim()
      .toLowerCase();
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, row);
    } else {
      const prevTime = Date.parse(prev.updated_at || prev.created_at || '') || 0;
      const nextTime = Date.parse(row.updated_at || row.created_at || '') || 0;
      const merged: FirestorePaymentRow = {
        ...prev,
        ...row,
        tracking_id: row.tracking_id || prev.tracking_id,
        customer_name: row.customer_name || prev.customer_name,
        mobile: row.mobile || prev.mobile,
        user_id: row.user_id || prev.user_id,
        address: row.address || prev.address,
        admin_remark: row.admin_remark !== undefined ? row.admin_remark : prev.admin_remark,
      };
      map.set(key, nextTime >= prevTime ? merged : { ...merged, status: prev.status });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const tA = a.created_at_ms || Date.parse(a.created_at || '') || 0;
    const tB = b.created_at_ms || Date.parse(b.created_at || '') || 0;
    return tB - tA;
  });
}

export function generateCustomUpiOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `OCUPI-${Date.now().toString().slice(-8)}-${rand}`;
}

export async function submitCustomUpiPaymentToFirestore(payload: {
  orderId?: string;
  trackingId?: string;
  orderType?: 'new_connection' | 'plan_renewal';
  userId?: string;
  userEmail: string;
  customerName?: string;
  customerMobile?: string;
  address?: string;
  planName: string;
  amount: number;
  utrNumber: string;
}): Promise<{
  ok: boolean;
  autoApproved: boolean;
  source: 'firestore' | 'localStorage';
  payment?: FirestorePaymentRow;
  error?: string;
}> {
  const cleanUtr = sanitizeUtr12(payload.utrNumber);
  if (!/^\d{12}$/.test(cleanUtr)) {
    return {
      ok: false,
      autoApproved: false,
      source: 'localStorage',
      error: 'Please enter a valid 12-digit UPI Reference / UTR Number.',
    };
  }

  const cleanAmount = Number(Number(payload.amount).toFixed(2));
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 500000) {
    return {
      ok: false,
      autoApproved: false,
      source: 'localStorage',
      error: 'Invalid payment amount.',
    };
  }

  const cleanMobile = sanitizeMobile10(payload.customerMobile || '');
  const existingPaymentIds = readFallbackPayments().flatMap((p) => [
    p.tracking_id || '',
    p.order_id || '',
  ]);
  const existingBookingIds = readFallbackBookings().flatMap((b) => [
    b.tracking_id || '',
    b.transaction_id || '',
  ]);
  const allExistingIds = [...existingPaymentIds, ...existingBookingIds].filter(Boolean);

  const sanitizedIncomingTracking = payload.trackingId
    ? sanitizeTrackingId(payload.trackingId)
    : '';
  const cleanUserId = sanitizeUserId(payload.userId || '', 80);
  const resolvedTrackingId =
    sanitizedIncomingTracking ||
    (payload.orderType === 'new_connection'
      ? generateNewBookTrackingId(cleanMobile, allExistingIds)
      : generateRenewTrackingId(cleanMobile, allExistingIds, cleanUserId));

  const orderId = sanitizeSearchToken(payload.orderId || '', 64) || resolvedTrackingId;
  const cleanEmail = sanitizeEmail(payload.userEmail) || 'guest@oneclickbroadband.in';
  const cleanPlan = sanitizeFreeText(payload.planName, 160) || 'OneClick Fiber Broadband Plan';
  const cleanCustomerName = sanitizePersonName(payload.customerName || '', 120) || 'Subscriber';
  const cleanAddress = sanitizeAddress(payload.address || '', 260) || 'Kalyan East, Maharashtra';
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const db = getFirestoreDb();
  const docId = toSafeDocId(orderId || resolvedTrackingId);
  const baseRow: FirestorePaymentRow = {
    id: docId,
    tracking_id: resolvedTrackingId,
    order_id: orderId,
    user_id: cleanUserId || undefined,
    user_email: cleanEmail,
    customer_name: cleanCustomerName,
    mobile: cleanMobile || undefined,
    address: cleanAddress,
    plan_name: cleanPlan,
    amount: cleanAmount,
    payment_method: 'custom_upi',
    utr_number: cleanUtr,
    status: 'pending',
    created_at: nowIso,
    created_at_ms: nowMs,
    updated_at: nowIso,
  };

  if (!db) {
    const restRes = await writeFirestoreDocumentViaRest('payments', docId, stripUndefined(baseRow as unknown as Record<string, unknown>));
    const savedRow = upsertFallbackPayment(baseRow);
    return {
      ok: true,
      autoApproved: false,
      source: restRes.ok ? 'firestore' : 'localStorage',
      payment: savedRow,
    };
  }

  try {
    // 1. Check duplicate UTR in `payments`
    const dupSnap = await getDocs(
      query(collection(db, 'payments'), where('utr_number', '==', cleanUtr), limit(1))
    );
    if (!dupSnap.empty) {
      const d = dupSnap.docs[0];
      const existing = { id: d.id, ...(d.data() as Record<string, unknown>) } as unknown as FirestorePaymentRow;
      const sameEmail =
        existing.user_email &&
        existing.user_email.trim().toLowerCase() === cleanEmail.toLowerCase();
      if (sameEmail) {
        const normalized = upsertFallbackPayment({
          ...existing,
          tracking_id: existing.tracking_id || resolvedTrackingId,
          customer_name: existing.customer_name || cleanCustomerName,
          mobile: existing.mobile || cleanMobile || undefined,
          user_id: existing.user_id || cleanUserId || undefined,
          address: existing.address || cleanAddress,
        });
        return {
          ok: true,
          autoApproved: normalized.status === 'completed',
          source: 'firestore',
          payment: normalized,
        };
      }
      return {
        ok: false,
        autoApproved: false,
        source: 'firestore',
        error: 'This 12-digit UTR number has already been submitted for another order.',
      };
    }

    // 2. Check `bank_sms_logs` for automatic match
    let matchedSms = false;
    try {
      const smsSnap = await getDocs(
        query(collection(db, 'bank_sms_logs'), where('utr_number', '==', cleanUtr), limit(10))
      );
      if (!smsSnap.empty) {
        const match = smsSnap.docs.find(
          (docItem) => Math.abs(Number(docItem.data().amount) - cleanAmount) < 0.01
        );
        if (match) matchedSms = true;
      }
    } catch {
      // Ignore if bank_sms_logs collection isn't present yet
    }

    const initialStatus: FirestorePaymentStatus = matchedSms ? 'completed' : 'pending';
    const docId = toSafeDocId(orderId || resolvedTrackingId);

    const insertPayload: FirestorePaymentRow = {
      id: docId,
      tracking_id: resolvedTrackingId,
      order_id: orderId,
      user_id: cleanUserId || undefined,
      user_email: cleanEmail,
      customer_name: cleanCustomerName,
      mobile: cleanMobile || undefined,
      address: cleanAddress,
      plan_name: cleanPlan,
      amount: cleanAmount,
      payment_method: 'custom_upi',
      utr_number: cleanUtr,
      status: initialStatus,
      admin_remark: matchedSms ? 'Auto-verified via Bank SMS match' : '',
      created_at: nowIso,
      created_at_ms: nowMs,
      updated_at: nowIso,
    };

    await setDoc(doc(db, 'payments', docId), stripUndefined(insertPayload as unknown as Record<string, unknown>), {
      merge: true,
    });

    const savedRow = upsertFallbackPayment(insertPayload);
    return {
      ok: true,
      autoApproved: savedRow.status === 'completed',
      source: 'firestore',
      payment: savedRow,
    };
  } catch (err) {
    const fallbackRow: FirestorePaymentRow = {
      id: toSafeDocId(orderId || resolvedTrackingId),
      tracking_id: resolvedTrackingId,
      order_id: orderId,
      user_id: cleanUserId || undefined,
      user_email: cleanEmail,
      customer_name: cleanCustomerName,
      mobile: cleanMobile || undefined,
      address: cleanAddress,
      plan_name: cleanPlan,
      amount: cleanAmount,
      payment_method: 'custom_upi',
      utr_number: cleanUtr,
      status: 'pending',
      created_at: nowIso,
      created_at_ms: nowMs,
      updated_at: nowIso,
    };
    const restRes = await writeFirestoreDocumentViaRest(
      'payments',
      String(fallbackRow.id),
      stripUndefined(fallbackRow as unknown as Record<string, unknown>)
    );
    const localFallback = upsertFallbackPayment(fallbackRow);
    return {
      ok: true,
      autoApproved: false,
      source: restRes.ok ? 'firestore' : 'localStorage',
      payment: localFallback,
      error: restRes.ok ? undefined : err instanceof Error ? err.message : undefined,
    };
  }
}

function mapDocToPaymentRow(docId: string, data: Record<string, unknown>): FirestorePaymentRow {
  return {
    id: docId,
    tracking_id: typeof data.tracking_id === 'string' ? data.tracking_id : undefined,
    order_id: String(data.order_id || docId),
    user_id: typeof data.user_id === 'string' ? data.user_id : undefined,
    user_email: String(data.user_email || ''),
    customer_name: typeof data.customer_name === 'string' ? data.customer_name : undefined,
    mobile: typeof data.mobile === 'string' ? data.mobile : undefined,
    address: typeof data.address === 'string' ? data.address : undefined,
    plan_name: String(data.plan_name || 'OneClick Fiber Broadband'),
    amount: Number(data.amount) || 0,
    payment_method: String(data.payment_method || 'custom_upi'),
    utr_number: String(data.utr_number || ''),
    status: normalizePaymentStatus(typeof data.status === 'string' ? data.status : undefined),
    admin_remark: typeof data.admin_remark === 'string' ? data.admin_remark : undefined,
    created_at: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
    created_at_ms: typeof data.created_at_ms === 'number' ? data.created_at_ms : undefined,
    updated_at: typeof data.updated_at === 'string' ? data.updated_at : undefined,
  };
}

export async function fetchFirestorePaymentsForUser(params: {
  userEmail?: string;
  orderId?: string;
  utrNumber?: string;
  mobile?: string;
  trackingId?: string;
}): Promise<FirestorePaymentRow[]> {
  const cleanEmail = sanitizeEmail(params.userEmail || '');
  const cleanOrderId = sanitizeSearchToken(params.orderId || '', 64);
  const cleanTracking = sanitizeSearchToken(params.trackingId || '', 64);
  const cleanUtr = sanitizeUtr12(params.utrNumber || '');
  const cleanMob = sanitizeMobile10(params.mobile || '');

  const localMatches = readFallbackPayments().filter((row) => {
    if (cleanOrderId && row.order_id.toUpperCase() === cleanOrderId.toUpperCase()) return true;
    if (
      cleanTracking &&
      ((row.tracking_id || '').toUpperCase() === cleanTracking.toUpperCase() ||
        row.order_id.toUpperCase() === cleanTracking.toUpperCase())
    ) {
      return true;
    }
    if (cleanUtr.length === 12 && row.utr_number === cleanUtr) return true;
    if (cleanMob.length === 10 && extractMobile10(row.mobile) === cleanMob) return true;
    if (cleanEmail && (row.user_email || '').trim().toLowerCase() === cleanEmail) return true;
    return false;
  });

  const db = getFirestoreDb();
  if (
    !db ||
    (!cleanEmail && !cleanOrderId && !cleanTracking && cleanUtr.length !== 12 && cleanMob.length !== 10)
  ) {
    return localMatches;
  }

  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(250)));
    const allRemote = snap.docs.map((d) => mapDocToPaymentRow(d.id, d.data() as Record<string, unknown>));

    const remote = allRemote.filter((row) => {
      if (cleanOrderId && row.order_id.toUpperCase() === cleanOrderId.toUpperCase()) return true;
      if (
        cleanTracking &&
        ((row.tracking_id || '').toUpperCase() === cleanTracking.toUpperCase() ||
          row.order_id.toUpperCase() === cleanTracking.toUpperCase())
      ) {
        return true;
      }
      if (cleanUtr.length === 12 && row.utr_number === cleanUtr) return true;
      if (cleanMob.length === 10 && extractMobile10(row.mobile) === cleanMob) return true;
      if (cleanEmail && (row.user_email || '').trim().toLowerCase() === cleanEmail) return true;
      return false;
    });

    for (const r of remote) {
      upsertFallbackPayment(r);
    }
    return mergePaymentRows(remote, localMatches);
  } catch {
    return localMatches;
  }
}

export async function fetchAllFirestorePayments(limitCount = 100): Promise<FirestorePaymentRow[]> {
  const localAll = readFallbackPayments();
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 250);

  const db = getFirestoreDb();
  if (!db) {
    return localAll.slice(0, safeLimit);
  }

  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(safeLimit)));
    const remote = snap.docs.map((d) => mapDocToPaymentRow(d.id, d.data() as Record<string, unknown>));
    if (remote.length === 0 && localAll.length > 0) {
      return localAll.slice(0, safeLimit);
    }
    const merged = mergePaymentRows(remote, localAll).slice(0, safeLimit);
    writeFallbackPayments(merged);
    return merged;
  } catch {
    return localAll.slice(0, safeLimit);
  }
}

export async function fetchFirestoreBankSmsLogs(limitCount = 50): Promise<FirestoreBankSmsLogRow[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 100);
  try {
    const snap = await getDocs(query(collection(db, 'bank_sms_logs'), limit(safeLimit)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          sender: typeof data.sender === 'string' ? data.sender : undefined,
          message: typeof data.message === 'string' ? data.message : undefined,
          utr_number: String(data.utr_number || ''),
          amount: Number(data.amount) || 0,
          matched: Boolean(data.matched),
          created_at: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
        };
      })
      .sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
  } catch {
    return [];
  }
}

export async function updateFirestorePaymentDecision(
  target: {
    id?: string | number;
    order_id: string;
    tracking_id?: string;
    utr_number?: string;
    admin_remark?: string;
  },
  decision: 'approve' | 'reject' | 'pending'
): Promise<{ ok: boolean; status: FirestorePaymentStatus; error?: string }> {
  const nextStatus: FirestorePaymentStatus =
    decision === 'approve' ? 'completed' : decision === 'reject' ? 'rejected' : 'pending';
  const nowIso = new Date().toISOString();
  const cleanRemark =
    target.admin_remark !== undefined ? sanitizeFreeText(target.admin_remark, 300) : undefined;
  const workflowStatus =
    nextStatus === 'completed'
      ? 'Payment Verified & Plan Renewed'
      : nextStatus === 'rejected'
        ? 'Rejected (Invalid UTR)'
        : 'Pending Verification';

  const local = readFallbackPayments();
  const updatedLocal = local.map((row) =>
    row.order_id === target.order_id ||
    (target.tracking_id && row.tracking_id === target.tracking_id) ||
    (target.id !== undefined && String(row.id) === String(target.id))
      ? {
          ...row,
          status: nextStatus,
          ...(cleanRemark !== undefined ? { admin_remark: cleanRemark } : {}),
          updated_at: nowIso,
        }
      : row
  );
  writeFallbackPayments(updatedLocal);

  const bookingMatchKeys = Array.from(
    new Set([target.tracking_id, target.order_id, target.utr_number].filter(Boolean) as string[])
  );
  for (const key of bookingMatchKeys) {
    void updateFirestoreBookingStatus(key, {
      payment_status: nextStatus.toUpperCase(),
      status: workflowStatus,
      ...(cleanRemark !== undefined ? { admin_remark: cleanRemark } : {}),
    });
  }

  const db = getFirestoreDb();
  if (!db) {
    return { ok: true, status: nextStatus };
  }

  try {
    const patch: Record<string, unknown> = { status: nextStatus, updated_at: nowIso };
    if (cleanRemark !== undefined) patch.admin_remark = cleanRemark;

    let updatedRemote = false;
    if (target.id !== undefined && !String(target.id).startsWith('local-')) {
      try {
        await updateDoc(doc(db, 'payments', String(target.id)), patch);
        updatedRemote = true;
      } catch {
        // Fallback to order_id query below
      }
    }

    if (!updatedRemote && target.order_id) {
      const byOrderSnap = await getDocs(
        query(collection(db, 'payments'), where('order_id', '==', target.order_id), limit(5))
      );
      if (!byOrderSnap.empty) {
        const batch = writeBatch(db);
        for (const d of byOrderSnap.docs) {
          batch.update(d.ref, patch);
        }
        await batch.commit();
        updatedRemote = true;
      }
    }

    if (!updatedRemote) {
      await setDoc(
        doc(db, 'payments', toSafeDocId(target.order_id || String(target.id || Date.now()))),
        { order_id: target.order_id, ...patch },
        { merge: true }
      );
    }

    return { ok: true, status: nextStatus };
  } catch (err) {
    return {
      ok: false,
      status: nextStatus,
      error:
        err instanceof Error
          ? err.message
          : 'Could not update payment status in Firebase Firestore.',
    };
  }
}

export function subscribeToFirestorePaymentChanges(options: {
  orderId?: string;
  userEmail?: string;
  onEvent: (row: FirestorePaymentRow, eventType: 'INSERT' | 'UPDATE') => void;
}): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};

  const cleanOrderId = (options.orderId || '').trim();
  const cleanEmail = (options.userEmail || '').trim().toLowerCase();
  const seenIds = new Set<string>();
  let unsub: Unsubscribe | null = null;

  try {
    const refQuery = cleanOrderId
      ? query(collection(db, 'payments'), where('order_id', '==', cleanOrderId))
      : query(collection(db, 'payments'), limit(100));

    unsub = onSnapshot(
      refQuery,
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== 'added' && change.type !== 'modified') continue;
          const row = mapDocToPaymentRow(change.doc.id, change.doc.data() as Record<string, unknown>);
          if (cleanEmail && (row.user_email || '').trim().toLowerCase() !== cleanEmail) {
            continue;
          }
          upsertFallbackPayment(row);
          const evtType: 'INSERT' | 'UPDATE' = seenIds.has(change.doc.id) ? 'UPDATE' : 'INSERT';
          seenIds.add(change.doc.id);
          options.onEvent(row, evtType);
        }
      },
      () => {
        // Ignore transient snapshot errors
      }
    );
  } catch {
    // Ignore listener attachment errors
  }

  return () => {
    if (unsub) unsub();
  };
}

// ============================================================================
// 4. FIRESTORE `bookings` COLLECTION & UNIFIED TRACKING LOOKUP
// ============================================================================

export type FirestoreBookingType =
  | 'new_connection'
  | 'plan_renewal'
  | 'phonepe_payment'
  | 'complaint';

export interface FirestoreBookingRecord {
  id?: string | number;
  tracking_id?: string;
  user_id?: string;
  customer_name: string;
  mobile: string;
  address: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
  gpsLocation?: BookingGpsLocation;
  mapsUrl?: string;
  kycDocs?: BookingKycDocs;
  plan_name: string;
  amount: number;
  booking_type: FirestoreBookingType;
  transaction_id: string;
  utr_number?: string;
  payment_status: string;
  status?: string;
  admin_remark?: string;
  source?: string;
  created_at?: string;
  created_at_ms?: number;
}

function readFallbackBookings(): FirestoreBookingRecord[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(FALLBACK_BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FirestoreBookingRecord[]) : [];
  } catch {
    return [];
  }
}

export function getCachedFirestoreBookings(): FirestoreBookingRecord[] {
  return readFallbackBookings();
}

function writeFallbackBookings(records: FirestoreBookingRecord[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(FALLBACK_BOOKINGS_STORAGE_KEY, JSON.stringify(records.slice(0, 120)));
  } catch {
    // Retry without Base64 image payloads if browser localStorage quota is full
    try {
      const compact = records.slice(0, 120).map(({ kycDocs: _ignored, ...rest }) => rest);
      window.localStorage.setItem(FALLBACK_BOOKINGS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function resolveBookingTrackingId(record: Partial<FirestoreBookingRecord>): string {
  const explicit = (record.tracking_id || '').trim();
  if (explicit) return explicit;
  const txn = (record.transaction_id || '').trim();
  if (/^(NEWBOOK|RENEW)/i.test(txn)) return txn;
  return txn;
}

function upsertFallbackBooking(record: FirestoreBookingRecord): FirestoreBookingRecord {
  const existing = readFallbackBookings();
  const trackingId = resolveBookingTrackingId(record);
  const normalized: FirestoreBookingRecord = {
    ...record,
    ...(trackingId ? { tracking_id: trackingId } : {}),
    id: record.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    created_at: record.created_at || new Date().toISOString(),
    created_at_ms: record.created_at_ms || Date.parse(record.created_at || '') || Date.now(),
  };
  const filtered = existing.filter((item) => {
    const itemTrack = resolveBookingTrackingId(item).toLowerCase();
    const normTrack = trackingId.toLowerCase();
    if (normTrack && itemTrack && itemTrack === normTrack && item.booking_type === normalized.booking_type) {
      return false;
    }
    if (normalized.transaction_id && item.transaction_id === normalized.transaction_id) {
      return false;
    }
    return true;
  });
  writeFallbackBookings([normalized, ...filtered]);
  return normalized;
}

function mergeDeduplicatedBookings(
  primary: FirestoreBookingRecord[],
  secondary: FirestoreBookingRecord[]
): FirestoreBookingRecord[] {
  const byKey = new Map<string, FirestoreBookingRecord>();
  for (const item of [...secondary, ...primary]) {
    const resolvedTrack = resolveBookingTrackingId(item);
    const key =
      (item.transaction_id || resolvedTrack || '').trim().toLowerCase() ||
      `${item.mobile}-${item.plan_name}-${item.created_at || ''}`;
    const prev = byKey.get(key);
    const merged: FirestoreBookingRecord = {
      ...(prev || {}),
      ...item,
      tracking_id: item.tracking_id || prev?.tracking_id || (resolvedTrack || undefined),
      user_id: item.user_id || prev?.user_id,
      utr_number: item.utr_number || prev?.utr_number,
      status: item.status || prev?.status,
      admin_remark: item.admin_remark !== undefined ? item.admin_remark : prev?.admin_remark,
      latitude: item.latitude ?? prev?.latitude,
      longitude: item.longitude ?? prev?.longitude,
      gpsLocation: item.gpsLocation || prev?.gpsLocation,
      mapsUrl: item.mapsUrl || prev?.mapsUrl,
      kycDocs:
        item.kycDocs || prev?.kycDocs
          ? { ...(prev?.kycDocs || {}), ...(item.kycDocs || {}) }
          : undefined,
    };
    byKey.set(key, merged);
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const tA = a.created_at_ms || (a.created_at ? Date.parse(a.created_at) : 0);
    const tB = b.created_at_ms || (b.created_at ? Date.parse(b.created_at) : 0);
    return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
  });
}

function normalizeKycDocsFromRaw(data: Record<string, unknown>): BookingKycDocs | undefined {
  const rawDocs = (data.kycDocs || data.kyc_docs || data.kycDocuments) as
    | Record<string, unknown>
    | undefined;
  const pickUrl = (val: unknown): string | undefined => {
    if (typeof val === 'string' && isSafeMediaDataUrl(val)) return val.trim();
    if (val && typeof val === 'object') {
      const nested = (val as Record<string, unknown>).dataUrl ?? (val as Record<string, unknown>).url;
      if (typeof nested === 'string' && isSafeMediaDataUrl(nested)) return nested.trim();
    }
    return undefined;
  };
  const out: BookingKycDocs = {};
  const aadhaar = pickUrl(
    rawDocs?.aadhaar ?? rawDocs?.aadhar ?? rawDocs?.aadhaarCard ?? rawDocs?.aadharCard ?? data.aadhaar
  );
  const pan = pickUrl(rawDocs?.pan ?? rawDocs?.panCard ?? data.pan);
  const lightBill = pickUrl(
    rawDocs?.lightBill ?? rawDocs?.light_bill ?? rawDocs?.electricityBill ?? data.lightBill
  );
  const voterId = pickUrl(
    rawDocs?.voterId ?? rawDocs?.voter_id ?? rawDocs?.voterIdCard ?? data.voterId
  );
  if (aadhaar) out.aadhaar = aadhaar;
  if (pan) out.pan = pan;
  if (lightBill) out.lightBill = lightBill;
  if (voterId) out.voterId = voterId;
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeGpsFromRaw(data: Record<string, unknown>): {
  latitude?: number;
  longitude?: number;
  gpsLocation?: BookingGpsLocation;
  mapsUrl?: string;
} {
  let lat: number | undefined;
  let lng: number | undefined;
  let accuracy: number | undefined;
  let gpsAddr: string | undefined;

  const rawGps = data.gpsLocation ?? data.gps_location;
  if (rawGps && typeof rawGps === 'object') {
    const g = rawGps as Record<string, unknown>;
    const cLat = Number(g.lat ?? g.latitude);
    const cLng = Number(g.lng ?? g.longitude);
    if (Number.isFinite(cLat) && Number.isFinite(cLng)) {
      lat = cLat;
      lng = cLng;
    }
    if (typeof g.accuracy === 'number' && Number.isFinite(g.accuracy)) {
      accuracy = g.accuracy;
    }
    if (typeof g.address === 'string' && g.address.trim()) {
      gpsAddr = g.address.trim();
    }
  } else if (typeof rawGps === 'string') {
    const m = rawGps.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (m) {
      const cLat = Number(m[1]);
      const cLng = Number(m[2]);
      if (Number.isFinite(cLat) && Number.isFinite(cLng)) {
        lat = cLat;
        lng = cLng;
      }
    }
  }

  if (lat === undefined || lng === undefined) {
    const fLat = Number(data.latitude ?? data.lat);
    const fLng = Number(data.longitude ?? data.lng);
    if (Number.isFinite(fLat) && Number.isFinite(fLng)) {
      lat = fLat;
      lng = fLng;
    }
  }

  const rawMaps = typeof data.mapsUrl === 'string'
    ? data.mapsUrl
    : typeof data.maps_url === 'string'
      ? data.maps_url
      : undefined;
  const computedMaps = buildGoogleMapsUrl(lat, lng);
  const mapsUrl = (rawMaps && isSafeMapsUrl(rawMaps) ? rawMaps.trim() : undefined) || computedMaps;
  const gpsLocation: BookingGpsLocation | undefined =
    typeof lat === 'number' && typeof lng === 'number'
      ? {
          lat,
          lng,
          ...(accuracy !== undefined ? { accuracy } : {}),
          ...(gpsAddr ? { address: gpsAddr } : {}),
        }
      : undefined;

  return { latitude: lat, longitude: lng, gpsLocation, mapsUrl };
}

function mapDocToBookingRecord(
  docId: string,
  data: Record<string, unknown>
): FirestoreBookingRecord {
  const bTypeRaw = String(data.booking_type || data.bookingType || 'new_connection');
  const booking_type: FirestoreBookingType =
    bTypeRaw === 'plan_renewal' ||
    bTypeRaw === 'phonepe_payment' ||
    bTypeRaw === 'complaint'
      ? bTypeRaw
      : 'new_connection';

  const gps = normalizeGpsFromRaw(data);
  const kycDocs = normalizeKycDocsFromRaw(data);

  return {
    id: docId,
    tracking_id:
      typeof data.tracking_id === 'string'
        ? data.tracking_id
        : typeof data.trackingId === 'string'
          ? data.trackingId
          : undefined,
    user_id: typeof data.user_id === 'string' ? data.user_id : undefined,
    customer_name: String(data.customer_name || data.fullName || data.name || 'Customer'),
    mobile: String(data.mobile || data.phone || ''),
    address: String(data.address || 'Kalyan East, Maharashtra'),
    pincode: String(data.pincode || '421306'),
    ...(gps.latitude !== undefined ? { latitude: gps.latitude } : {}),
    ...(gps.longitude !== undefined ? { longitude: gps.longitude } : {}),
    ...(gps.gpsLocation ? { gpsLocation: gps.gpsLocation } : {}),
    ...(gps.mapsUrl ? { mapsUrl: gps.mapsUrl } : {}),
    ...(kycDocs ? { kycDocs } : {}),
    plan_name: String(data.plan_name || data.planName || 'OneClick Fiber Broadband'),
    amount: Number(data.amount) || 0,
    booking_type,
    transaction_id: String(data.transaction_id || data.tracking_id || data.trackingId || docId),
    utr_number: typeof data.utr_number === 'string' ? data.utr_number : undefined,
    payment_status: String(data.payment_status || data.paymentStatus || 'PENDING'),
    status: typeof data.status === 'string' ? data.status : undefined,
    admin_remark: typeof data.admin_remark === 'string' ? data.admin_remark : undefined,
    source: typeof data.source === 'string' ? data.source : undefined,
    created_at:
      typeof data.created_at === 'string'
        ? data.created_at
        : typeof data.createdAt === 'string'
          ? data.createdAt
          : new Date().toISOString(),
    created_at_ms:
      typeof data.created_at_ms === 'number'
        ? data.created_at_ms
        : typeof data.createdAtMs === 'number'
          ? data.createdAtMs
          : undefined,
  };
}

export async function insertFirestoreBooking(
  payload: Omit<FirestoreBookingRecord, 'id' | 'created_at' | 'created_at_ms'>
): Promise<{
  ok: boolean;
  source: 'firestore' | 'localStorage';
  record: FirestoreBookingRecord;
  error?: string;
}> {
  const existingIds = readFallbackBookings().flatMap((b) => [
    b.tracking_id || '',
    b.transaction_id || '',
  ]);
  const cleanMob = sanitizeMobile10(payload.mobile);
  const cleanIncomingUserId = payload.user_id ? sanitizeUserId(payload.user_id, 80) : '';
  const cleanIncomingTracking = payload.tracking_id ? sanitizeTrackingId(payload.tracking_id) : '';
  const cleanTxnInput = sanitizeSearchToken(payload.transaction_id || '', 80);
  const autoTrackingId =
    cleanIncomingTracking ||
    (/^(NEWBOOK|RENEW)/i.test(cleanTxnInput)
      ? cleanTxnInput.toUpperCase()
      : payload.booking_type === 'new_connection'
        ? generateNewBookTrackingId(cleanMob, existingIds)
        : payload.booking_type === 'plan_renewal'
          ? generateRenewTrackingId(cleanMob, existingIds, cleanIncomingUserId)
          : '');

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const resolvedTxnId = cleanTxnInput || autoTrackingId || `OC-${nowMs}`;
  const cleanPayStatus = sanitizeFreeText(payload.payment_status, 32).toUpperCase() || 'PENDING';
  const defaultWorkflowStatus =
    sanitizeFreeText(payload.status || '', 64) ||
    (payload.booking_type === 'new_connection'
      ? 'Order Received'
      : cleanPayStatus === 'COMPLETED'
        ? 'Payment Verified & Plan Renewed'
        : 'Pending Verification');

  const cleanUtr = payload.utr_number ? sanitizeSearchToken(payload.utr_number, 64) : '';
  const cleanRemark = payload.admin_remark ? sanitizeFreeText(payload.admin_remark, 300) : '';
  const docId = toSafeDocId(autoTrackingId || resolvedTxnId);

  const resolvedLat =
    typeof payload.gpsLocation?.lat === 'number' && Number.isFinite(payload.gpsLocation.lat)
      ? payload.gpsLocation.lat
      : typeof payload.latitude === 'number' && Number.isFinite(payload.latitude)
        ? payload.latitude
        : undefined;
  const resolvedLng =
    typeof payload.gpsLocation?.lng === 'number' && Number.isFinite(payload.gpsLocation.lng)
      ? payload.gpsLocation.lng
      : typeof payload.longitude === 'number' && Number.isFinite(payload.longitude)
        ? payload.longitude
        : undefined;
  const resolvedGpsLocation: BookingGpsLocation | undefined =
    resolvedLat !== undefined && resolvedLng !== undefined
      ? {
          lat: resolvedLat,
          lng: resolvedLng,
          ...(typeof payload.gpsLocation?.accuracy === 'number'
            ? { accuracy: payload.gpsLocation.accuracy }
            : {}),
          ...(payload.gpsLocation?.address
            ? { address: sanitizeAddress(payload.gpsLocation.address, 260) }
            : {}),
        }
      : undefined;
  const resolvedMapsUrl =
    (payload.mapsUrl && isSafeMapsUrl(payload.mapsUrl) ? payload.mapsUrl.trim() : undefined) ||
    buildGoogleMapsUrl(resolvedLat, resolvedLng);

  const sanitizedKycDocs: BookingKycDocs | undefined = (() => {
    if (!payload.kycDocs) return undefined;
    const pickUrl = (val: unknown): string | null => {
      if (typeof val === 'string') return val;
      if (val && typeof val === 'object' && 'dataUrl' in val) {
        return String((val as { dataUrl?: unknown }).dataUrl || '');
      }
      return null;
    };
    const out: BookingKycDocs = {};
    const a = pickUrl(payload.kycDocs.aadhaar);
    if (a && isSafeMediaDataUrl(a)) out.aadhaar = payload.kycDocs.aadhaar;
    const p = pickUrl(payload.kycDocs.pan);
    if (p && isSafeMediaDataUrl(p)) out.pan = payload.kycDocs.pan;
    const l = pickUrl(payload.kycDocs.lightBill);
    if (l && isSafeMediaDataUrl(l)) out.lightBill = payload.kycDocs.lightBill;
    const v = pickUrl(payload.kycDocs.voterId);
    if (v && isSafeMediaDataUrl(v)) out.voterId = payload.kycDocs.voterId;
    return Object.keys(out).length > 0 ? out : undefined;
  })();

  const fullRecord: FirestoreBookingRecord = {
    id: docId,
    customer_name: sanitizePersonName(payload.customer_name, 120) || 'Customer',
    mobile: cleanMob,
    address: sanitizeAddress(payload.address, 260) || 'Kalyan East, Maharashtra',
    pincode: sanitizePincode6(payload.pincode) || '421306',
    ...(resolvedLat !== undefined ? { latitude: resolvedLat } : {}),
    ...(resolvedLng !== undefined ? { longitude: resolvedLng } : {}),
    ...(resolvedGpsLocation ? { gpsLocation: resolvedGpsLocation } : {}),
    ...(resolvedMapsUrl ? { mapsUrl: resolvedMapsUrl } : {}),
    ...(sanitizedKycDocs ? { kycDocs: sanitizedKycDocs } : {}),
    plan_name: sanitizeFreeText(payload.plan_name, 140) || 'OneClick Fiber Broadband',
    amount: Number.isFinite(Number(payload.amount)) ? Number(payload.amount) : 0,
    booking_type: payload.booking_type,
    transaction_id: resolvedTxnId,
    payment_status: cleanPayStatus,
    ...(autoTrackingId ? { tracking_id: autoTrackingId } : {}),
    ...(cleanIncomingUserId ? { user_id: cleanIncomingUserId } : {}),
    ...(cleanUtr ? { utr_number: cleanUtr } : {}),
    status: defaultWorkflowStatus,
    ...(cleanRemark ? { admin_remark: cleanRemark } : {}),
    ...(payload.source ? { source: sanitizeFreeText(payload.source, 64) } : { source: 'website' }),
    created_at: nowIso,
    created_at_ms: nowMs,
  };

  const localCopy = upsertFallbackBooking(fullRecord);
  const db = getFirestoreDb();
  const payloadFields = stripUndefined(fullRecord as unknown as Record<string, unknown>);
  if (!db) {
    const restRes = await writeFirestoreDocumentViaRest('bookings', docId, payloadFields);
    return {
      ok: true,
      source: restRes.ok ? 'firestore' : 'localStorage',
      record: localCopy,
    };
  }

  try {
    await setDoc(doc(db, 'bookings', docId), payloadFields, { merge: true });
    return {
      ok: true,
      source: 'firestore',
      record: localCopy,
    };
  } catch (err) {
    const restRes = await writeFirestoreDocumentViaRest('bookings', docId, payloadFields);
    return {
      ok: restRes.ok,
      source: restRes.ok ? 'firestore' : 'localStorage',
      record: localCopy,
      error: restRes.ok
        ? undefined
        : err instanceof Error
          ? err.message
          : 'Saved locally; unable to sync booking to Firebase Firestore right now.',
    };
  }
}

export async function updateFirestoreBookingStatus(
  matchKey: string,
  updates: {
    payment_status?: string;
    status?: string;
    admin_remark?: string;
    confirmed_transaction_id?: string;
  }
): Promise<{ ok: boolean; source: 'firestore' | 'localStorage'; error?: string }> {
  const cleanMatchKey = sanitizeSearchToken(matchKey);
  if (!cleanMatchKey) {
    return { ok: false, source: 'localStorage', error: 'Invalid booking reference key.' };
  }

  const normalizedPaymentStatus = updates.payment_status
    ? sanitizeFreeText(updates.payment_status, 32).toUpperCase()
    : undefined;
  const cleanWorkflowStatus = updates.status
    ? sanitizeFreeText(updates.status, 64)
    : undefined;
  const cleanRemark =
    updates.admin_remark !== undefined ? sanitizeFreeText(updates.admin_remark, 300) : undefined;
  const confirmedTxn = updates.confirmed_transaction_id
    ? sanitizeSearchToken(updates.confirmed_transaction_id)
    : '';

  const localRecords = readFallbackBookings();
  const updatedLocal = localRecords.map((item) => {
    const matches =
      item.transaction_id.toUpperCase() === cleanMatchKey.toUpperCase() ||
      (item.tracking_id || '').toUpperCase() === cleanMatchKey.toUpperCase() ||
      (item.utr_number || '').toUpperCase() === cleanMatchKey.toUpperCase() ||
      String(item.id || '').toUpperCase() === cleanMatchKey.toUpperCase();
    if (!matches) return item;
    return {
      ...item,
      ...(normalizedPaymentStatus ? { payment_status: normalizedPaymentStatus } : {}),
      ...(cleanWorkflowStatus ? { status: cleanWorkflowStatus } : {}),
      ...(cleanRemark !== undefined ? { admin_remark: cleanRemark } : {}),
      ...(confirmedTxn ? { transaction_id: confirmedTxn } : {}),
    };
  });
  writeFallbackBookings(updatedLocal);

  const db = getFirestoreDb();
  if (!db) {
    return { ok: true, source: 'localStorage' };
  }

  try {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (normalizedPaymentStatus) patch.payment_status = normalizedPaymentStatus;
    if (cleanWorkflowStatus) patch.status = cleanWorkflowStatus;
    if (cleanRemark !== undefined) patch.admin_remark = cleanRemark;
    if (confirmedTxn) patch.transaction_id = confirmedTxn;

    const upperKey = cleanMatchKey.toUpperCase();
    const snap = await getDocs(query(collection(db, 'bookings'), limit(250)));
    const batch = writeBatch(db);
    let matchedCount = 0;

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const tId = String(data.tracking_id || '').toUpperCase();
      const txnId = String(data.transaction_id || '').toUpperCase();
      const utr = String(data.utr_number || '').toUpperCase();
      if (
        d.id.toUpperCase() === upperKey ||
        tId === upperKey ||
        txnId === upperKey ||
        (utr && utr === upperKey)
      ) {
        batch.update(d.ref, patch);
        matchedCount += 1;
      }
    }

    if (matchedCount > 0) {
      await batch.commit();
      return { ok: true, source: 'firestore' };
    }

    // Direct doc fallback if key matches sanitized doc ID
    await setDoc(doc(db, 'bookings', toSafeDocId(cleanMatchKey)), patch, { merge: true });
    return { ok: true, source: 'firestore' };
  } catch (err) {
    return {
      ok: false,
      source: 'localStorage',
      error: err instanceof Error ? err.message : 'Unable to update booking status in Firestore.',
    };
  }
}

export async function fetchFirestoreBookingsByQuery(rawQuery: string): Promise<{
  ok: boolean;
  source: 'firestore' | 'localStorage';
  records: FirestoreBookingRecord[];
  error?: string;
}> {
  const trimmed = rawQuery.trim();
  const digits = trimmed.replace(/\D/g, '');
  const cleanToken = sanitizeSearchToken(trimmed);

  if (!trimmed || (!cleanToken && digits.length < 6)) {
    return {
      ok: true,
      source: getFirestoreDb() ? 'firestore' : 'localStorage',
      records: [],
    };
  }

  const localMatches = readFallbackBookings().filter((item) =>
    matchesTrackingQuery(trimmed, {
      trackingId: item.tracking_id,
      transactionId: item.transaction_id,
      utrNumber: item.utr_number,
      mobile: item.mobile,
      userId: item.user_id,
    })
  );

  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: true,
      source: 'localStorage',
      records: localMatches,
    };
  }

  try {
    const snap = await getDocs(query(collection(db, 'bookings'), limit(250)));
    const allRemote = snap.docs.map((d) =>
      mapDocToBookingRecord(d.id, d.data() as Record<string, unknown>)
    );
    const remoteMatches = allRemote.filter((item) =>
      matchesTrackingQuery(trimmed, {
        trackingId: item.tracking_id,
        transactionId: item.transaction_id,
        utrNumber: item.utr_number,
        mobile: item.mobile,
        userId: item.user_id,
      })
    );

    return {
      ok: true,
      source: 'firestore',
      records: mergeDeduplicatedBookings(remoteMatches, localMatches),
    };
  } catch {
    return {
      ok: false,
      source: 'localStorage',
      records: localMatches,
      error: 'Unable to fetch remote records right now; showing saved browser records.',
    };
  }
}

export async function fetchAllFirestoreBookings(limitCount = 100): Promise<{
  ok: boolean;
  source: 'firestore' | 'localStorage';
  records: FirestoreBookingRecord[];
  error?: string;
}> {
  const localRecords = readFallbackBookings();
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 250);

  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: true,
      source: 'localStorage',
      records: localRecords.slice(0, safeLimit),
    };
  }

  try {
    const snap = await getDocs(query(collection(db, 'bookings'), limit(safeLimit)));
    const remote = snap.docs.map((d) =>
      mapDocToBookingRecord(d.id, d.data() as Record<string, unknown>)
    );

    if (remote.length === 0 && localRecords.length > 0) {
      return {
        ok: true,
        source: 'localStorage',
        records: localRecords.slice(0, safeLimit),
      };
    }

    const merged = mergeDeduplicatedBookings(remote, localRecords).slice(0, safeLimit);
    writeFallbackBookings(merged);
    return {
      ok: true,
      source: 'firestore',
      records: merged,
    };
  } catch {
    return {
      ok: false,
      source: 'localStorage',
      records: localRecords.slice(0, safeLimit),
      error: 'Network error fetching live Firestore bookings; showing saved local records.',
    };
  }
}

export function subscribeToFirestoreBookings(
  onUpdate: (records: FirestoreBookingRecord[]) => void,
  limitCount = 200
): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};

  let unsub: Unsubscribe | null = null;
  try {
    unsub = onSnapshot(
      query(collection(db, 'bookings'), limit(limitCount)),
      (snap) => {
        const remote = snap.docs.map((d) =>
          mapDocToBookingRecord(d.id, d.data() as Record<string, unknown>)
        );
        const merged = mergeDeduplicatedBookings(remote, readFallbackBookings());
        writeFallbackBookings(merged);
        onUpdate(merged);
      },
      () => {
        // Keep current cached view if snapshot stream fails
      }
    );
  } catch {
    // Ignore listener errors
  }

  return () => {
    if (unsub) unsub();
  };
}

export interface UnifiedTrackingRecord {
  id: string;
  kind: 'new_connection' | 'plan_renewal' | 'complaint' | 'payment';
  trackingId: string;
  transactionId: string;
  utrNumber?: string;
  customerName: string;
  mobile: string;
  userId?: string;
  address: string;
  pincode?: string;
  planName: string;
  amount: number;
  workflowStatus: string;
  paymentStatus: string;
  adminRemark?: string;
  createdAt: string;
  sourceTable: 'bookings' | 'payments' | 'both';
}

export async function searchUnifiedTrackingRecords(rawQuery: string): Promise<{
  ok: boolean;
  records: UnifiedTrackingRecord[];
  error?: string;
}> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return { ok: true, records: [] };

  const digits = trimmed.replace(/\D/g, '');
  const mob10 = digits.length >= 10 ? digits.slice(-10) : '';
  const cleanToken = sanitizeSearchToken(trimmed);
  const baseQuery = getBaseTrackingId(cleanToken);

  const [bookingRes, paymentRows] = await Promise.all([
    fetchFirestoreBookingsByQuery(trimmed),
    fetchFirestorePaymentsForUser({
      orderId: cleanToken,
      trackingId: baseQuery || cleanToken,
      utrNumber: /^\d{12}$/.test(digits) ? digits : undefined,
      mobile: mob10,
    }),
  ]);

  const extraPayments = readFallbackPayments().filter((row) =>
    matchesTrackingQuery(trimmed, {
      trackingId: row.tracking_id,
      orderId: row.order_id,
      utrNumber: row.utr_number,
      mobile: row.mobile,
      userId: row.user_id,
    })
  );

  const mergedPayments = mergePaymentRows(paymentRows, extraPayments);
  const byKey = new Map<string, UnifiedTrackingRecord>();

  for (const b of bookingRes.records) {
    const trackId = resolveBookingTrackingId(b) || b.transaction_id;
    const isRenewal = b.booking_type === 'plan_renewal' || /^RENEW/i.test(trackId);
    const kind: UnifiedTrackingRecord['kind'] =
      b.booking_type === 'new_connection' || /^NEWBOOK/i.test(trackId)
        ? 'new_connection'
        : isRenewal
          ? 'plan_renewal'
          : b.booking_type === 'complaint'
            ? 'complaint'
            : 'payment';
    const workflowStatus =
      kind === 'new_connection'
        ? normalizeBookingWorkflowStatus(b.status || b.payment_status)
        : kind === 'plan_renewal' || kind === 'payment'
          ? normalizeRenewalWorkflowStatus(b.status || b.payment_status)
          : b.status || b.payment_status || 'OPEN';

    const dedupeKey = (trackId || b.transaction_id).trim().toLowerCase();
    byKey.set(dedupeKey, {
      id: String(b.id ?? dedupeKey),
      kind,
      trackingId: trackId,
      transactionId: b.transaction_id,
      utrNumber: b.utr_number,
      customerName: b.customer_name || 'OneClick Customer',
      mobile: extractMobile10(b.mobile) || b.mobile || '',
      userId: b.user_id,
      address: b.address || 'Kalyan East, Maharashtra',
      pincode: b.pincode || '421306',
      planName: b.plan_name || 'OneClick Fiber Broadband',
      amount: Number(b.amount) || 0,
      workflowStatus,
      paymentStatus: (b.payment_status || 'PENDING').toUpperCase(),
      adminRemark: b.admin_remark,
      createdAt: b.created_at || new Date().toISOString(),
      sourceTable: 'bookings',
    });
  }

  for (const p of mergedPayments) {
    const trackId = p.tracking_id || p.order_id;
    const isNewConn = /^NEWBOOK/i.test(trackId);
    const kind: UnifiedTrackingRecord['kind'] = isNewConn ? 'new_connection' : 'plan_renewal';
    const workflowStatus = isNewConn
      ? normalizeBookingWorkflowStatus(p.status)
      : normalizeRenewalWorkflowStatus(p.status);
    const keyByTrack = trackId.trim().toLowerCase();
    const keyByUtr = p.utr_number ? p.utr_number.trim().toLowerCase() : '';
    const existing = byKey.get(keyByTrack) || (keyByUtr ? byKey.get(keyByUtr) : undefined);

    if (existing) {
      byKey.set(keyByTrack, {
        ...existing,
        trackingId: existing.trackingId || trackId,
        utrNumber: p.utr_number || existing.utrNumber,
        customerName: p.customer_name || existing.customerName,
        mobile: extractMobile10(p.mobile) || existing.mobile,
        userId: p.user_id || existing.userId,
        address: p.address || existing.address,
        workflowStatus:
          p.status === 'completed' || p.status === 'rejected'
            ? normalizeRenewalWorkflowStatus(p.status)
            : existing.workflowStatus,
        paymentStatus: p.status.toUpperCase(),
        adminRemark: p.admin_remark || existing.adminRemark,
        sourceTable: 'both',
      });
    } else {
      byKey.set(keyByTrack, {
        id: String(p.id ?? keyByTrack),
        kind,
        trackingId: trackId,
        transactionId: p.order_id,
        utrNumber: p.utr_number,
        customerName:
          p.customer_name ||
          (p.user_email && p.user_email.includes('@') ? p.user_email.split('@')[0] : 'OneClick Subscriber'),
        mobile:
          extractMobile10(p.mobile) ||
          (trackId.startsWith('RENEW') && !trackId.startsWith('RENEW/')
            ? extractMobile10(trackId.replace(/-\d+$/, ''))
            : ''),
        userId: p.user_id,
        address: p.address || 'Kalyan East, Maharashtra',
        planName: p.plan_name || 'Broadband Plan Renewal',
        amount: Number(p.amount) || 0,
        workflowStatus,
        paymentStatus: p.status.toUpperCase(),
        adminRemark: p.admin_remark,
        createdAt: p.created_at || new Date().toISOString(),
        sourceTable: 'payments',
      });
    }
  }

  const sorted = Array.from(byKey.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAt) || 0;
    const tB = Date.parse(b.createdAt) || 0;
    return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
  });

  return {
    ok: bookingRes.ok,
    records: sorted,
    error: bookingRes.error,
  };
}

// ============================================================================
// 5. FIRESTORE `visitor_logs` COLLECTION & SESSION TRACKING
// ============================================================================

export type VisitorDeviceType = 'Mobile' | 'Windows PC' | 'MacBook';
export type VisitorDeviceOs = 'Android Phone' | 'iPhone' | 'Windows PC' | 'MacBook';

export interface FirestoreVisitorLogRow {
  id?: string | number;
  device_type: string;
  device_os: string;
  browser: string;
  detected_location: string;
  page_visited: string;
  created_at?: string;
  created_at_ms?: number;
}

const VISITOR_SESSION_LOGGED_KEY = 'oneclick_visitor_session_logged_v2';
const VISITOR_SESSION_ROW_ID_KEY = 'oneclick_visitor_log_row_id_v2';
const FALLBACK_VISITOR_LOGS_KEY = 'oneclick_visitor_logs_fallback_v2';

export function detectVisitorDeviceInfo(): {
  device_type: VisitorDeviceType;
  device_os: VisitorDeviceOs;
  browser: string;
} {
  if (typeof navigator === 'undefined') {
    return { device_type: 'Windows PC', device_os: 'Windows PC', browser: 'Chrome' };
  }

  const ua = navigator.userAgent || '';
  let device_os: VisitorDeviceOs = 'Windows PC';
  let device_type: VisitorDeviceType = 'Windows PC';

  if (/android/i.test(ua)) {
    device_os = 'Android Phone';
    device_type = 'Mobile';
  } else if (/iphone|ipod|ipad/i.test(ua)) {
    device_os = 'iPhone';
    device_type = 'Mobile';
  } else if (/macintosh|mac os x/i.test(ua)) {
    const isTouchMac = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
    if (isTouchMac) {
      device_os = 'iPhone';
      device_type = 'Mobile';
    } else {
      device_os = 'MacBook';
      device_type = 'MacBook';
    }
  } else if (/windows/i.test(ua)) {
    device_os = 'Windows PC';
    device_type = 'Windows PC';
  } else if (/mobile/i.test(ua)) {
    device_os = 'Android Phone';
    device_type = 'Mobile';
  }

  let browser = 'Chrome';
  if (/edg\//i.test(ua) || /edga\//i.test(ua) || /edgios\//i.test(ua)) {
    browser = 'Edge';
  } else if (/opr\/|opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/samsungbrowser/i.test(ua)) {
    browser = 'Samsung Internet';
  } else if (/firefox|fxios/i.test(ua)) {
    browser = 'Firefox';
  } else if (/chrome|crios/i.test(ua)) {
    browser = 'Chrome';
  } else if (/safari/i.test(ua)) {
    browser = 'Safari';
  }

  return { device_type, device_os, browser };
}

function readFallbackVisitorLogs(): FirestoreVisitorLogRow[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(FALLBACK_VISITOR_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FirestoreVisitorLogRow[]) : [];
  } catch {
    return [];
  }
}

export function getCachedFirestoreVisitorLogs(): FirestoreVisitorLogRow[] {
  return readFallbackVisitorLogs();
}

function writeFallbackVisitorLogs(rows: FirestoreVisitorLogRow[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(FALLBACK_VISITOR_LOGS_KEY, JSON.stringify(rows.slice(0, 300)));
  } catch {
    // Ignore quota errors
  }
}

function upsertFallbackVisitorLog(row: FirestoreVisitorLogRow): FirestoreVisitorLogRow {
  const existing = readFallbackVisitorLogs();
  const normalized: FirestoreVisitorLogRow = {
    id: row.id ?? `local-vis-${Date.now()}`,
    device_type: String(row.device_type || 'Windows PC').slice(0, 40),
    device_os: String(row.device_os || 'Windows PC').slice(0, 40),
    browser: String(row.browser || 'Chrome').slice(0, 40),
    detected_location: String(row.detected_location || 'Kalyan East, Maharashtra').slice(0, 180),
    page_visited: String(row.page_visited || '/').slice(0, 160),
    created_at: row.created_at || new Date().toISOString(),
    created_at_ms: row.created_at_ms || Date.parse(row.created_at || '') || Date.now(),
  };
  const filtered = existing.filter((item) => String(item.id) !== String(normalized.id));
  writeFallbackVisitorLogs([normalized, ...filtered]);
  return normalized;
}

function mergeVisitorLogs(
  primary: FirestoreVisitorLogRow[],
  secondary: FirestoreVisitorLogRow[]
): FirestoreVisitorLogRow[] {
  const byId = new Map<string, FirestoreVisitorLogRow>();
  for (const row of [...secondary, ...primary]) {
    const key = String(row.id ?? `${row.created_at || ''}-${row.device_os}-${row.detected_location}`);
    byId.set(key, row);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const tA = a.created_at_ms || (a.created_at ? Date.parse(a.created_at) : 0);
    const tB = b.created_at_ms || (b.created_at ? Date.parse(b.created_at) : 0);
    return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
  });
}

function getCurrentPageVisited(): string {
  if (typeof window === 'undefined') return '/';
  const raw = `${window.location.pathname || '/'}${window.location.hash || ''}`.trim();
  return (raw || '/').slice(0, 160);
}

export async function logVisitorSessionOnceToFirestore(
  initialLocation?: string
): Promise<{ ok: boolean; row?: FirestoreVisitorLogRow }> {
  if (typeof window === 'undefined') return { ok: false };

  try {
    if (window.sessionStorage.getItem(VISITOR_SESSION_LOGGED_KEY) === '1') {
      return { ok: true };
    }
    window.sessionStorage.setItem(VISITOR_SESSION_LOGGED_KEY, '1');
  } catch {
    // Continue even if sessionStorage is restricted
  }

  const device = detectVisitorDeviceInfo();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const docId = `vis_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

  const payload: FirestoreVisitorLogRow = {
    id: docId,
    device_type: device.device_type,
    device_os: device.device_os,
    browser: device.browser,
    detected_location:
      sanitizeFreeText(initialLocation || 'Kalyan East, Maharashtra', 180) ||
      'Kalyan East, Maharashtra',
    page_visited: sanitizeFreeText(getCurrentPageVisited(), 160) || '/',
    created_at: nowIso,
    created_at_ms: nowMs,
  };

  const localRow = upsertFallbackVisitorLog(payload);
  try {
    window.sessionStorage.setItem(VISITOR_SESSION_ROW_ID_KEY, docId);
  } catch {
    // Ignore storage error
  }

  const db = getFirestoreDb();
  if (!db) return { ok: true, row: localRow };

  try {
    await setDoc(doc(db, 'visitor_logs', docId), stripUndefined(payload as unknown as Record<string, unknown>));
    return { ok: true, row: localRow };
  } catch {
    return { ok: false, row: localRow };
  }
}

export async function updateVisitorLocationInFirestore(
  detectedLocation: string
): Promise<{ ok: boolean; row?: FirestoreVisitorLogRow }> {
  if (typeof window === 'undefined') return { ok: false };
  const cleanLocation = sanitizeFreeText(detectedLocation || '', 180);
  if (!cleanLocation) return { ok: false };

  const device = detectVisitorDeviceInfo();
  const pageVisited = sanitizeFreeText(getCurrentPageVisited(), 160) || '/';

  let savedRowId: string | null = null;
  try {
    savedRowId = window.sessionStorage.getItem(VISITOR_SESSION_ROW_ID_KEY);
  } catch {
    savedRowId = null;
  }

  const docId =
    savedRowId && !savedRowId.startsWith('local-')
      ? toSafeDocId(savedRowId)
      : `vis_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const payload: FirestoreVisitorLogRow = {
    id: docId,
    device_type: device.device_type,
    device_os: device.device_os,
    browser: device.browser,
    detected_location: cleanLocation,
    page_visited: pageVisited,
    created_at: new Date().toISOString(),
    created_at_ms: Date.now(),
  };

  const localRow = upsertFallbackVisitorLog(payload);
  try {
    window.sessionStorage.setItem(VISITOR_SESSION_ROW_ID_KEY, docId);
  } catch {
    // Ignore storage error
  }

  const db = getFirestoreDb();
  if (!db) return { ok: true, row: localRow };

  try {
    await setDoc(
      doc(db, 'visitor_logs', docId),
      stripUndefined({
        ...payload,
        detected_location: cleanLocation,
        page_visited: pageVisited,
      } as unknown as Record<string, unknown>),
      { merge: true }
    );
    return { ok: true, row: localRow };
  } catch {
    return { ok: false, row: localRow };
  }
}

export async function fetchFirestoreVisitorLogs(
  limitCount = 300
): Promise<{ ok: boolean; rows: FirestoreVisitorLogRow[]; error?: string }> {
  const localRows = readFallbackVisitorLogs();
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 500);

  const db = getFirestoreDb();
  if (!db) {
    return { ok: true, rows: localRows.slice(0, safeLimit) };
  }

  try {
    const snap = await getDocs(query(collection(db, 'visitor_logs'), limit(safeLimit)));
    const remote: FirestoreVisitorLogRow[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        device_type: String(data.device_type || 'Windows PC'),
        device_os: String(data.device_os || 'Windows PC'),
        browser: String(data.browser || 'Chrome'),
        detected_location: String(data.detected_location || 'Kalyan East, Maharashtra'),
        page_visited: String(data.page_visited || '/'),
        created_at: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
        created_at_ms: typeof data.created_at_ms === 'number' ? data.created_at_ms : undefined,
      };
    });

    const merged = mergeVisitorLogs(remote, localRows).slice(0, safeLimit);
    writeFallbackVisitorLogs(merged);
    return { ok: true, rows: merged };
  } catch {
    return {
      ok: false,
      rows: localRows.slice(0, safeLimit),
      error: 'Could not fetch remote visitor_logs right now; showing saved browser visits.',
    };
  }
}

export async function clearFirestoreVisitorLogs(): Promise<{ ok: boolean }> {
  writeFallbackVisitorLogs([]);
  const db = getFirestoreDb();
  if (!db) return { ok: true };

  try {
    const snap = await getDocs(query(collection(db, 'visitor_logs'), limit(300)));
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export function subscribeToFirestoreVisitorLogs(
  onEvent: (row: FirestoreVisitorLogRow) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};

  let unsub: Unsubscribe | null = null;
  try {
    unsub = onSnapshot(
      query(collection(db, 'visitor_logs'), limit(150)),
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== 'added' && change.type !== 'modified') continue;
          const data = change.doc.data() as Record<string, unknown>;
          const row: FirestoreVisitorLogRow = {
            id: change.doc.id,
            device_type: String(data.device_type || 'Windows PC'),
            device_os: String(data.device_os || 'Windows PC'),
            browser: String(data.browser || 'Chrome'),
            detected_location: String(data.detected_location || 'Kalyan East, Maharashtra'),
            page_visited: String(data.page_visited || '/'),
            created_at: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
            created_at_ms: typeof data.created_at_ms === 'number' ? data.created_at_ms : undefined,
          };
          upsertFallbackVisitorLog(row);
          onEvent(row);
        }
      },
      () => {
        // Ignore stream errors
      }
    );
  } catch {
    // Ignore setup errors
  }

  return () => {
    if (unsub) unsub();
  };
}

// ============================================================================
// 6. FIRESTORE `customers` COLLECTION (DIRECT READ, UPSERT, LOGIN & SYNC)
// ============================================================================

export type FirestoreCustomerStatus = 'active' | 'expiring_soon' | 'expired' | 'suspended';

export interface FirestoreCustomerRow {
  id?: string | number;
  user_id: string;
  customer_name: string;
  mobile: string;
  email?: string;
  registered_email?: string;
  masked_mobile?: string;
  address: string;
  plan_name: string;
  expiry_date: string;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export type FirestoreCustomerUpsertPayload = {
  user_id: string;
  customer_name: string;
  mobile: string;
  address: string;
  plan_name: string;
  expiry_date: string;
  status: FirestoreCustomerStatus;
};

export function normalizeFirestoreCustomerStatus(raw?: string): FirestoreCustomerStatus {
  const lower = String(raw || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (lower === 'suspended' || lower === 'inactive' || lower === 'disconnected' || lower === 'blocked') {
    return 'suspended';
  }
  if (lower === 'expired') {
    return 'expired';
  }
  if (lower === 'expiring_soon' || lower === 'expiring') {
    return 'expiring_soon';
  }
  return 'active';
}

export function formatExpiryDateForFirestore(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?$/i, '')
    .trim();
  if (!cleaned) return '2026-12-31';

  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return cleaned.slice(0, 40);
}

function sanitizeFirestoreCustomerPayload(
  row: FirestoreCustomerUpsertPayload
): FirestoreCustomerUpsertPayload {
  return {
    user_id: sanitizeUserId(row.user_id || '', 80),
    customer_name: sanitizePersonName(row.customer_name || '', 140) || 'OneClick Subscriber',
    mobile: sanitizeMobile10(row.mobile || ''),
    address: sanitizeAddress(row.address || 'Kalyan East 421306', 320) || 'Kalyan East 421306',
    plan_name: sanitizeFreeText(row.plan_name || 'UL_50Mbps_M', 140) || 'UL_50Mbps_M',
    expiry_date: formatExpiryDateForFirestore(row.expiry_date),
    status: normalizeFirestoreCustomerStatus(row.status),
  };
}

function mapDocToCustomerRow(docId: string, row: Record<string, unknown>): FirestoreCustomerRow {
  return {
    id: docId,
    user_id: String(row.user_id || docId).trim(),
    customer_name: String(row.customer_name || '').trim(),
    mobile: String(row.mobile || row.masked_mobile || '').trim(),
    email: typeof row.email === 'string' ? row.email.trim() : undefined,
    registered_email:
      typeof row.registered_email === 'string' ? row.registered_email.trim() : undefined,
    masked_mobile: typeof row.masked_mobile === 'string' ? row.masked_mobile.trim() : undefined,
    address: String(row.address || '').trim(),
    plan_name: String(row.plan_name || '').trim(),
    expiry_date: String(row.expiry_date || '').trim(),
    status: String(row.status || 'active').trim(),
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

function extractNormalizedIndianMobile10(trimmed: string): string {
  const hasLetters = /[A-Za-z]/.test(trimmed);
  if (hasLetters) return '';
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length === 10 && /^[6-9]\d{9}$/.test(digitsOnly)) {
    return digitsOnly;
  }
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91') && /^[6-9]\d{9}$/.test(digitsOnly.slice(2))) {
    return digitsOnly.slice(2);
  }
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0') && /^[6-9]\d{9}$/.test(digitsOnly.slice(1))) {
    return digitsOnly.slice(1);
  }
  return '';
}

export async function fetchAllFirestoreCustomers(): Promise<{
  ok: boolean;
  rows: FirestoreCustomerRow[];
  error?: string;
}> {
  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, rows: [], error: 'Firestore client is not configured.' };
  }

  try {
    const snap = await getDocs(collection(db, 'customers'));
    const rows = snap.docs.map((d) => mapDocToCustomerRow(d.id, d.data() as Record<string, unknown>));
    return { ok: true, rows };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : 'Could not fetch customers from Firestore.',
    };
  }
}

export async function findFirestoreCustomerByLogin(params: {
  userId?: string;
  mobile?: string;
}): Promise<{ ok: boolean; row?: FirestoreCustomerRow; error?: string }> {
  const cleanUid = sanitizeUserId(params.userId || '', 80);
  const cleanMob = sanitizeMobile10(params.mobile || '');

  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, error: 'Firestore client is not configured.' };
  }
  if (!cleanUid && !cleanMob) {
    return { ok: true, row: undefined };
  }

  try {
    if (cleanUid) {
      const exactDoc = await getDoc(doc(db, 'customers', toSafeDocId(cleanUid.toLowerCase())));
      if (exactDoc.exists()) {
        return {
          ok: true,
          row: mapDocToCustomerRow(exactDoc.id, exactDoc.data() as Record<string, unknown>),
        };
      }
    }

    const res = await fetchAllFirestoreCustomers();
    if (!res.ok) return { ok: false, error: res.error };

    const matched = res.rows.find((r) => {
      if (cleanUid && r.user_id.toLowerCase() === cleanUid.toLowerCase()) return true;
      if (cleanMob.length === 10 && extractMobile10(r.mobile) === cleanMob) return true;
      return false;
    });
    return { ok: true, row: matched };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Customer lookup failed in Firestore.',
    };
  }
}

export async function findFirestoreCustomerByIdentifier(
  rawInput: string
): Promise<{ ok: boolean; row?: FirestoreCustomerRow; error?: string }> {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { ok: true, row: undefined };

  const db = getFirestoreDb();
  if (!db) return { ok: false, error: 'Firestore client is not configured.' };

  const cleanEmail = trimmed.includes('@') ? sanitizeEmail(trimmed).toLowerCase() : '';
  const safeUid = !cleanEmail ? sanitizeUserId(trimmed, 80) : '';
  const normalizedMobile = !cleanEmail ? extractNormalizedIndianMobile10(trimmed) : '';
  const lowerTrimmed = trimmed.toLowerCase();

  try {
    if (safeUid && !normalizedMobile) {
      const exactDoc = await getDoc(doc(db, 'customers', toSafeDocId(safeUid.toLowerCase())));
      if (exactDoc.exists()) {
        return {
          ok: true,
          row: mapDocToCustomerRow(exactDoc.id, exactDoc.data() as Record<string, unknown>),
        };
      }
      if (safeUid !== safeUid.toLowerCase()) {
        const exactCaseDoc = await getDoc(doc(db, 'customers', toSafeDocId(safeUid)));
        if (exactCaseDoc.exists()) {
          return {
            ok: true,
            row: mapDocToCustomerRow(
              exactCaseDoc.id,
              exactCaseDoc.data() as Record<string, unknown>
            ),
          };
        }
      }
    }

    const res = await fetchAllFirestoreCustomers();
    if (!res.ok) return { ok: false, error: res.error };

    const matched = res.rows.find((r) => {
      if (cleanEmail) {
        const rowEmail = (r.email || '').trim().toLowerCase();
        const rowRegEmail = (r.registered_email || '').trim().toLowerCase();
        if (
          (rowEmail && rowEmail === cleanEmail) ||
          (rowRegEmail && rowRegEmail === cleanEmail)
        ) {
          return true;
        }
      }
      if (safeUid) {
        const safeLower = safeUid.toLowerCase();
        if (r.user_id.trim().toLowerCase() === safeLower) return true;
        if (r.id != null && String(r.id).trim().toLowerCase() === safeLower) return true;
      }
      if (normalizedMobile && extractMobile10(r.mobile) === normalizedMobile) return true;
      return false;
    });

    if (matched) {
      return { ok: true, row: matched };
    }

    // Fallback search in `bookings` collection (tracking_id, transaction_id, or mobile)
    const bookingsRes = await fetchAllFirestoreBookings(200);
    if (bookingsRes.ok && bookingsRes.records.length > 0) {
      const matchedBooking = bookingsRes.records.find((b) => {
        const tid = String(b.tracking_id || '').trim().toLowerCase();
        const txid = String(b.transaction_id || '').trim().toLowerCase();
        const bid = String(b.id || '').trim().toLowerCase();
        if (
          (tid && tid === lowerTrimmed) ||
          (txid && txid === lowerTrimmed) ||
          (bid && bid === lowerTrimmed)
        ) {
          return true;
        }
        if (normalizedMobile && extractMobile10(b.mobile || '') === normalizedMobile) {
          return true;
        }
        return false;
      });

      if (matchedBooking) {
        const bookingUserId =
          String(
            matchedBooking.tracking_id ||
              matchedBooking.transaction_id ||
              normalizedMobile ||
              safeUid ||
              matchedBooking.id
          ).trim();
        return {
          ok: true,
          row: {
            id: `booking-${matchedBooking.id}`,
            user_id: bookingUserId,
            customer_name: String(matchedBooking.customer_name || bookingUserId).trim(),
            mobile: sanitizeMobile10(matchedBooking.mobile || ''),
            address: String(matchedBooking.address || 'Kalyan East 421306').trim(),
            plan_name: String(matchedBooking.plan_name || 'UL_50Mbps_M').trim(),
            expiry_date: formatExpiryDateForFirestore(matchedBooking.created_at),
            status: 'active',
            created_at: matchedBooking.created_at,
          },
        };
      }
    }

    return { ok: true, row: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Firestore customer lookup failed.',
    };
  }
}

export async function saveFirestoreCustomerEmail(
  userIdOrDocId: string,
  rawEmail: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = sanitizeEmail(rawEmail).toLowerCase();
  if (!cleanEmail || /@oneclickbroadband\.in$/i.test(cleanEmail)) {
    return { ok: false, error: 'Please provide a valid personal email address.' };
  }

  const cleanUid = sanitizeUserId(userIdOrDocId, 80);
  if (!cleanUid) {
    return { ok: false, error: 'Missing customer identifier.' };
  }

  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, error: 'Firestore client is not configured.' };
  }

  try {
    let targetDocId = toSafeDocId(cleanUid.toLowerCase());
    const exactDoc = await getDoc(doc(db, 'customers', targetDocId));
    if (!exactDoc.exists()) {
      const listRes = await fetchAllFirestoreCustomers();
      if (listRes.ok) {
        const found = listRes.rows.find(
          (r) =>
            r.user_id.trim().toLowerCase() === cleanUid.toLowerCase() ||
            (r.id != null && String(r.id).trim().toLowerCase() === cleanUid.toLowerCase())
        );
        if (found?.id) {
          targetDocId = String(found.id).trim();
        }
      }
    }

    await setDoc(
      doc(db, 'customers', targetDocId),
      {
        email: cleanEmail,
        registered_email: cleanEmail,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save verified email to Firestore.',
    };
  }
}

export async function upsertFirestoreCustomers(
  rows: FirestoreCustomerUpsertPayload[]
): Promise<{
  ok: boolean;
  upsertedCount: number;
  insertedCount: number;
  updatedCount: number;
  error?: string;
}> {
  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: false,
      upsertedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      error: 'Firestore client is not configured.',
    };
  }

  const dedupedMap = new Map<string, FirestoreCustomerUpsertPayload>();
  for (const raw of rows) {
    const clean = sanitizeFirestoreCustomerPayload(raw);
    if (!clean.user_id) continue;
    dedupedMap.set(clean.user_id.toLowerCase(), clean);
  }
  const cleanRows = Array.from(dedupedMap.values());
  if (cleanRows.length === 0) {
    return { ok: true, upsertedCount: 0, insertedCount: 0, updatedCount: 0 };
  }

  try {
    const batchSize = 400;
    const nowIso = new Date().toISOString();
    let totalUpserted = 0;

    for (let i = 0; i < cleanRows.length; i += batchSize) {
      const chunk = cleanRows.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const row of chunk) {
        const docId = toSafeDocId(row.user_id.toLowerCase());
        batch.set(
          doc(db, 'customers', docId),
          {
            ...row,
            updated_at: nowIso,
          },
          { merge: true }
        );
      }
      await batch.commit();
      totalUpserted += chunk.length;
    }

    return {
      ok: true,
      upsertedCount: totalUpserted,
      insertedCount: totalUpserted,
      updatedCount: 0,
    };
  } catch (err) {
    return {
      ok: false,
      upsertedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      error: err instanceof Error ? err.message : 'Network error syncing customers to Firestore.',
    };
  }
}

export async function upsertSingleFirestoreCustomer(
  row: FirestoreCustomerUpsertPayload
): Promise<{ ok: boolean; error?: string }> {
  const res = await upsertFirestoreCustomers([row]);
  return { ok: res.ok, error: res.error };
}

export function subscribeToFirestoreCustomerChanges(onChange: () => void): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};

  let unsub: Unsubscribe | null = null;
  let initialFired = false;

  try {
    unsub = onSnapshot(
      collection(db, 'customers'),
      () => {
        if (!initialFired) {
          initialFired = true;
          return;
        }
        onChange();
      },
      () => {
        // Ignore stream errors
      }
    );
  } catch {
    // Ignore listener attachment errors
  }

  return () => {
    if (unsub) unsub();
  };
}

function parsePlanRenewalDays(planName?: string, explicitDays?: number): number {
  if (explicitDays && explicitDays > 0) return explicitDays;
  const text = String(planName || '').toLowerCase();
  if (/24\s*month|730\s*day/.test(text)) return 730;
  if (/annual|yearly|12\s*month|365\s*day|360\s*day|_y\b/.test(text)) return 365;
  if (/half[\s-]*year|6\s*month|180\s*day|_h\b/.test(text)) return 180;
  if (/quarter|3\s*month|90\s*day|_q\b/.test(text)) return 90;
  const monthMatch = /(\d+)\s*month/.exec(text);
  if (monthMatch && Number(monthMatch[1]) > 0) return Number(monthMatch[1]) * 30;
  const dayMatch = /(\d+)\s*day/.exec(text);
  if (dayMatch && Number(dayMatch[1]) > 0) return Number(dayMatch[1]);
  return 30;
}

export function computeExtendedExpiryIso(
  currentExpiry?: string,
  planName?: string,
  explicitDays?: number
): string {
  const daysToAdd = parsePlanRenewalDays(planName, explicitDays);
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let baseDate = todayMidnight;

  if (currentExpiry) {
    const isoFormatted = formatExpiryDateForFirestore(currentExpiry);
    const isoMatch = isoFormatted.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
      const parsed = new Date(
        Number(isoMatch[1]),
        Number(isoMatch[2]) - 1,
        Number(isoMatch[3])
      );
      if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > todayMidnight.getTime()) {
        baseDate = parsed;
      }
    }
  }

  const next = new Date(baseDate.getTime());
  next.setDate(next.getDate() + daysToAdd);
  const y = next.getFullYear();
  const m = String(next.getMonth() + 1).padStart(2, '0');
  const d = String(next.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function extendCustomerExpiryInFirestore(params: {
  userId?: string;
  mobile?: string;
  planName?: string;
  durationDays?: number;
}): Promise<{
  ok: boolean;
  userId?: string;
  newExpiryDate: string;
  updatedFirestore: boolean;
  error?: string;
}> {
  const cleanUid = (params.userId || '').trim();
  const cleanMob = extractMobile10(params.mobile);
  const fallbackExpiry = computeExtendedExpiryIso(undefined, params.planName, params.durationDays);

  const db = getFirestoreDb();
  if (!db || (!cleanUid && cleanMob.length !== 10)) {
    return {
      ok: Boolean(cleanUid || cleanMob.length === 10),
      userId: cleanUid || undefined,
      newExpiryDate: fallbackExpiry,
      updatedFirestore: false,
    };
  }

  try {
    const lookup = cleanUid
      ? await findFirestoreCustomerByIdentifier(cleanUid)
      : await findFirestoreCustomerByIdentifier(cleanMob);
    const matched =
      lookup.row ||
      (cleanMob.length === 10 ? (await findFirestoreCustomerByIdentifier(cleanMob)).row : undefined);

    if (!matched) {
      return {
        ok: true,
        userId: cleanUid || undefined,
        newExpiryDate: fallbackExpiry,
        updatedFirestore: false,
      };
    }

    const nextExpiry = computeExtendedExpiryIso(
      matched.expiry_date,
      params.planName || matched.plan_name,
      params.durationDays
    );

    const docId = toSafeDocId(String(matched.id || matched.user_id.toLowerCase()));
    await setDoc(
      doc(db, 'customers', docId),
      stripUndefined({
        user_id: matched.user_id,
        expiry_date: nextExpiry,
        status: 'active',
        updated_at: new Date().toISOString(),
        ...(params.planName && !/payment|upi/i.test(params.planName)
          ? { plan_name: params.planName.slice(0, 140) }
          : {}),
      }),
      { merge: true }
    );

    return {
      ok: true,
      userId: matched.user_id,
      newExpiryDate: nextExpiry,
      updatedFirestore: true,
    };
  } catch (err) {
    return {
      ok: false,
      userId: cleanUid || undefined,
      newExpiryDate: fallbackExpiry,
      updatedFirestore: false,
      error: err instanceof Error ? err.message : 'Failed to extend customer expiry in Firestore.',
    };
  }
}

// ============================================================================
// 7. BILINGUAL LIVE NETWORK ALERTS (`network_alerts/1`) & SERVICE NOTICES
// ============================================================================

export interface FirestoreNetworkAlertRow {
  id: number;
  is_active: boolean;
  alert_version: number;
  preset_type: string;
  title: string;
  affected_area: string;
  expected_resume_time: string;
  message_en: string;
  message_mr: string;
  combined_message: string;
  updated_at: string;
  updated_by?: string;
}

const NETWORK_ALERT_LOCAL_CACHE_KEY = 'oneclick_network_alert_cache_v1';

export function readCachedNetworkAlert(): FirestoreNetworkAlertRow | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(NETWORK_ALERT_LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirestoreNetworkAlertRow>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      id: 1,
      is_active: Boolean(parsed.is_active),
      alert_version: Math.max(0, Number(parsed.alert_version) || 0),
      preset_type: typeof parsed.preset_type === 'string' ? parsed.preset_type : 'fiber_down',
      title: 'ONECLICK INTERNET BROADBAND SERVICES',
      affected_area:
        typeof parsed.affected_area === 'string'
          ? parsed.affected_area
          : 'Kalyan East / Ulhasnagar - 421306',
      expected_resume_time:
        typeof parsed.expected_resume_time === 'string' ? parsed.expected_resume_time : '',
      message_en: typeof parsed.message_en === 'string' ? parsed.message_en : '',
      message_mr: typeof parsed.message_mr === 'string' ? parsed.message_mr : '',
      combined_message:
        typeof parsed.combined_message === 'string' ? parsed.combined_message : '',
      updated_at:
        typeof parsed.updated_at === 'string' ? parsed.updated_at : new Date().toISOString(),
      updated_by: typeof parsed.updated_by === 'string' ? parsed.updated_by : undefined,
    };
  } catch {
    return null;
  }
}

export function writeCachedNetworkAlert(row: FirestoreNetworkAlertRow): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(NETWORK_ALERT_LOCAL_CACHE_KEY, JSON.stringify(row));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCachedNetworkAlert(): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(NETWORK_ALERT_LOCAL_CACHE_KEY);
  } catch {
    // Ignore errors
  }
}

function normalizeNetworkAlertDoc(data: Record<string, unknown>): FirestoreNetworkAlertRow {
  return {
    id: 1,
    is_active: Boolean(data.is_active),
    alert_version: Math.max(0, Number(data.alert_version) || 0),
    preset_type: String(data.preset_type || 'custom'),
    title: 'ONECLICK INTERNET BROADBAND SERVICES',
    affected_area: sanitizeFreeText(data.affected_area, 160),
    expected_resume_time: sanitizeFreeText(data.expected_resume_time, 120),
    message_en: sanitizeFreeText(data.message_en, 500),
    message_mr: sanitizeFreeText(data.message_mr, 500),
    combined_message: sanitizeFreeText(data.combined_message, 900),
    updated_at: String(data.updated_at || new Date().toISOString()),
    updated_by:
      typeof data.updated_by === 'string' ? sanitizeFreeText(data.updated_by, 80) : undefined,
  };
}

export async function fetchLiveNetworkAlertFromFirestore(): Promise<{
  ok: boolean;
  alert?: FirestoreNetworkAlertRow | null;
  tableMissing?: boolean;
}> {
  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, alert: readCachedNetworkAlert() };
  }

  try {
    const snap = await getDoc(doc(db, 'network_alerts', '1'));
    if (!snap.exists()) {
      return { ok: true, alert: null };
    }
    const normalized = normalizeNetworkAlertDoc(snap.data() as Record<string, unknown>);
    writeCachedNetworkAlert(normalized);
    return { ok: true, alert: normalized };
  } catch {
    return { ok: false, alert: readCachedNetworkAlert() };
  }
}

export async function upsertNetworkAlertToFirestore(
  alert: FirestoreNetworkAlertRow
): Promise<{ ok: boolean; tableMissing?: boolean; error?: string }> {
  const sanitizedRow: FirestoreNetworkAlertRow = {
    id: 1,
    is_active: Boolean(alert.is_active),
    alert_version: Math.max(0, Number(alert.alert_version) || 0),
    preset_type: sanitizeFreeText(alert.preset_type, 40) || 'custom',
    title: 'ONECLICK INTERNET BROADBAND SERVICES',
    affected_area: sanitizeFreeText(alert.affected_area, 160),
    expected_resume_time: sanitizeFreeText(alert.expected_resume_time, 120),
    message_en: sanitizeFreeText(alert.message_en, 500),
    message_mr: sanitizeFreeText(alert.message_mr, 500),
    combined_message: sanitizeFreeText(alert.combined_message, 900),
    updated_at: alert.updated_at || new Date().toISOString(),
    updated_by: sanitizeFreeText(alert.updated_by || 'Operator Admin', 80),
  };

  writeCachedNetworkAlert(sanitizedRow);

  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, error: 'Firestore is not configured.' };
  }

  try {
    await setDoc(
      doc(db, 'network_alerts', '1'),
      stripUndefined(sanitizedRow as unknown as Record<string, unknown>),
      { merge: true }
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save network alert to Firestore.',
    };
  }
}

export function subscribeToNetworkAlertUpdates(
  onUpdate: (alert: FirestoreNetworkAlertRow) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};

  let unsub: Unsubscribe | null = null;
  try {
    unsub = onSnapshot(
      doc(db, 'network_alerts', '1'),
      (snap) => {
        if (!snap.exists()) return;
        const normalized = normalizeNetworkAlertDoc(snap.data() as Record<string, unknown>);
        writeCachedNetworkAlert(normalized);
        onUpdate(normalized);
      },
      () => {
        // Ignore stream errors
      }
    );
  } catch {
    // Ignore listener setup errors
  }

  return () => {
    if (unsub) unsub();
  };
}

// ============================================================================
// 8. FIRESTORE NOTICES (`notices`), ACKNOWLEDGEMENTS & REALTIME SUBSCRIPTIONS
// ============================================================================

export const FIRESTORE_NOTICES_COLLECTION = 'notices';

function mapDocToServiceNotice(docId: string, data: Record<string, unknown>): ServiceNoticeRecord {
  const nowIso = new Date().toISOString();
  return {
    id: docId,
    title_en: String(data.title_en || 'OneClick Fiber Update'),
    message_en: String(data.message_en || ''),
    title_mr: String(data.title_mr || ''),
    message_mr: String(data.message_mr || ''),
    category: (data.category as ServiceNoticeRecord['category']) || 'Other Technical Issues',
    priority: (data.priority as ServiceNoticeRecord['priority']) || 'Important',
    target_type: (data.target_type as ServiceNoticeRecord['target_type']) || 'all_customers',
    target_areas: Array.isArray(data.target_areas) ? data.target_areas.map(String) : [],
    target_customer_ids: Array.isArray(data.target_customer_ids)
      ? data.target_customer_ids.map(String)
      : [],
    affected_area_label: String(data.affected_area_label || 'All Service Areas'),
    excluded_missing_area_count: Number(data.excluded_missing_area_count) || 0,
    status: (data.status as ServiceNoticeRecord['status']) || 'draft',
    start_at: typeof data.start_at === 'string' ? data.start_at : nowIso,
    estimated_restoration_at:
      typeof data.estimated_restoration_at === 'string' ? data.estimated_restoration_at : null,
    expires_at: typeof data.expires_at === 'string' ? data.expires_at : null,
    paused_at: typeof data.paused_at === 'string' ? data.paused_at : null,
    closed_at: typeof data.closed_at === 'string' ? data.closed_at : null,
    restored_at: typeof data.restored_at === 'string' ? data.restored_at : null,
    restored_by: typeof data.restored_by === 'string' ? data.restored_by : null,
    parent_notice_id: typeof data.parent_notice_id === 'string' ? data.parent_notice_id : null,
    dispatch_key: typeof data.dispatch_key === 'string' ? data.dispatch_key : null,
    created_by: String(data.created_by || BUILTIN_OPERATOR_USER_ID),
    updated_by: String(data.updated_by || BUILTIN_OPERATOR_USER_ID),
    created_at: typeof data.created_at === 'string' ? data.created_at : nowIso,
    updated_at: typeof data.updated_at === 'string' ? data.updated_at : nowIso,
  };
}

function normalizeEffectiveNoticeStatus(notice: ServiceNoticeRecord, nowMs = Date.now()): ServiceNoticeRecord {
  const startMs = Date.parse(notice.start_at || '');
  const expMs = notice.expires_at ? Date.parse(notice.expires_at) : NaN;
  if (notice.status === 'scheduled' && Number.isFinite(startMs) && startMs <= nowMs) {
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return { ...notice, status: 'closed' };
    }
    return { ...notice, status: 'active' };
  }
  if (notice.status === 'active' && Number.isFinite(expMs) && expMs <= nowMs) {
    return { ...notice, status: 'closed' };
  }
  return notice;
}

async function appendServiceAlertAuditLogInFirestore(params: {
  noticeId: string | null;
  action: string;
  actor: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;
  const nowIso = new Date().toISOString();
  const docId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'service_alert_audit_logs', docId), {
      id: docId,
      notice_id: params.noticeId,
      action: params.action,
      actor: params.actor,
      details: params.details || null,
      created_at: nowIso,
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function fetchPublicServiceNoticesFromFirestore(params?: {
  subscriberKey?: string;
  customerUserId?: string;
}): Promise<{
  ok: boolean;
  notices: ServiceNoticeRecord[];
  acknowledgements: NoticeAcknowledgementRecord[];
  error?: string;
}> {
  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, notices: [], acknowledgements: [] };
  }

  try {
    const noticesSnap = await getDocs(query(collection(db, FIRESTORE_NOTICES_COLLECTION), limit(150)));
    const allowedStatuses = new Set(['active', 'restored', 'resolved', 'closed']);
    const nowMs = Date.now();
    const notices = noticesSnap.docs
      .map((d) =>
        normalizeEffectiveNoticeStatus(
          mapDocToServiceNotice(d.id, d.data() as Record<string, unknown>),
          nowMs
        )
      )
      .filter((n) => allowedStatuses.has(n.status))
      .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));

    const acknowledgements: NoticeAcknowledgementRecord[] = [];
    if (params?.subscriberKey || params?.customerUserId) {
      try {
        const ackSnap = await getDocs(query(collection(db, 'notice_acknowledgements'), limit(300)));
        const subKey = (params.subscriberKey || '').trim();
        const custUid = (params.customerUserId || '').trim();
        for (const d of ackSnap.docs) {
          const data = d.data() as Record<string, unknown>;
          const rowSub = String(data.subscriber_key || '');
          const rowCust = data.customer_user_id ? String(data.customer_user_id) : null;
          if ((subKey && rowSub === subKey) || (custUid && rowCust === custUid)) {
            acknowledgements.push({
              id: d.id,
              notice_id: String(data.notice_id || ''),
              subscriber_key: rowSub,
              customer_user_id: rowCust,
              language_viewed:
                data.language_viewed === 'en' || data.language_viewed === 'mr'
                  ? data.language_viewed
                  : 'both',
              acknowledged_at: String(data.acknowledged_at || new Date().toISOString()),
            });
          }
        }
      } catch {
        // Non-blocking ack read
      }
    }

    return { ok: true, notices, acknowledgements };
  } catch (err) {
    return {
      ok: false,
      notices: [],
      acknowledgements: [],
      error: err instanceof Error ? err.message : 'Unable to fetch notices from Firestore.',
    };
  }
}

export function subscribeToServiceNoticesUpdates(
  onUpdate: (notices: ServiceNoticeRecord[]) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};

  let unsub: Unsubscribe | null = null;
  try {
    unsub = onSnapshot(
      query(collection(db, FIRESTORE_NOTICES_COLLECTION), limit(150)),
      (snap) => {
        const nowMs = Date.now();
        const list = snap.docs
          .map((d) =>
            normalizeEffectiveNoticeStatus(
              mapDocToServiceNotice(d.id, d.data() as Record<string, unknown>),
              nowMs
            )
          )
          .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
        onUpdate(list);
      },
      () => {
        // Ignore snapshot errors
      }
    );
  } catch {
    // Ignore listener errors
  }

  return () => {
    if (unsub) unsub();
  };
}

export async function acknowledgeServiceNoticeInFirestore(params: {
  noticeId: string;
  subscriberKey: string;
  customerUserId: string | null;
  languageViewed: 'en' | 'mr' | 'both';
}): Promise<{ ok: boolean; error?: string }> {
  const db = getFirestoreDb();
  if (!db) return { ok: false, error: 'Firestore not configured.' };
  const docId = toSafeDocId(`${params.noticeId}_${params.subscriberKey}`);
  try {
    await setDoc(
      doc(db, 'notice_acknowledgements', docId),
      {
        notice_id: params.noticeId,
        subscriber_key: params.subscriberKey,
        customer_user_id: params.customerUserId,
        language_viewed: params.languageViewed,
        acknowledged_at: new Date().toISOString(),
      },
      { merge: true }
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to save ack.' };
  }
}

export async function upsertPushSubscriptionInFirestore(params: {
  subscriberKey: string;
  customerUserId: string | null;
  customerName: string | null;
  customerArea: string | null;
  fcmSenderId: string;
  fcmToken: string | null;
  fcmExternalId: string | null;
  permissionStatus: PushSubscriptionRecord['permission_status'];
  isSubscribed: boolean;
  deviceType: string | null;
  browser: string | null;
  preferredLanguage: 'en' | 'mr' | 'both';
}): Promise<{ ok: boolean }> {
  const db = getFirestoreDb();
  if (!db) return { ok: false };
  const nowIso = new Date().toISOString();
  try {
    await setDoc(
      doc(db, 'push_subscriptions', toSafeDocId(params.subscriberKey)),
      {
        subscriber_key: params.subscriberKey,
        customer_user_id: params.customerUserId,
        customer_name: params.customerName,
        customer_area: params.customerArea,
        fcm_sender_id: params.fcmSenderId,
        fcm_token: params.fcmToken,
        fcm_external_id: params.fcmExternalId,
        permission_status: params.permissionStatus,
        is_subscribed: params.isSubscribed,
        device_type: params.deviceType,
        browser: params.browser,
        preferred_language: params.preferredLanguage,
        last_seen_at: nowIso,
        updated_at: nowIso,
      },
      { merge: true }
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function fetchAdminServiceAlertsFromFirestore(): Promise<{
  ok: boolean;
  notices: ServiceNoticeRecord[];
  deliveryLogs: NotificationDeliveryLogRecord[];
  restorationLogs: ServiceRestorationLogRecord[];
  auditLogs: ServiceAlertAuditLogRecord[];
  acknowledgements: NoticeAcknowledgementRecord[];
  subscriptions: PushSubscriptionRecord[];
  error?: string;
}> {
  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: false,
      notices: [],
      deliveryLogs: [],
      restorationLogs: [],
      auditLogs: [],
      acknowledgements: [],
      subscriptions: [],
      error: 'Firestore is not configured.',
    };
  }

  try {
    const safeGetDocs = async (colName: string, maxDocs: number) => {
      try {
        return await getDocs(query(collection(db, colName), limit(maxDocs)));
      } catch {
        return null;
      }
    };

    const [noticesSnap, logsSnap, restSnap, auditSnap, acksSnap, subsSnap] = await Promise.all([
      getDocs(query(collection(db, FIRESTORE_NOTICES_COLLECTION), limit(300))),
      safeGetDocs('notification_delivery_logs', 400),
      safeGetDocs('service_restoration_logs', 200),
      safeGetDocs('service_alert_audit_logs', 300),
      safeGetDocs('notice_acknowledgements', 500),
      safeGetDocs('push_subscriptions', 500),
    ]);

    const nowMs = Date.now();
    const notices = noticesSnap.docs
      .map((d) =>
        normalizeEffectiveNoticeStatus(
          mapDocToServiceNotice(d.id, d.data() as Record<string, unknown>),
          nowMs
        )
      )
      .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));

    const deliveryLogs = (logsSnap?.docs || [])
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationDeliveryLogRecord, 'id'>) }))
      .sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));

    const restorationLogs = (restSnap?.docs || [])
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceRestorationLogRecord, 'id'>) }))
      .sort((a, b) => (Date.parse(b.restored_at || '') || 0) - (Date.parse(a.restored_at || '') || 0));

    const auditLogs = (auditSnap?.docs || [])
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceAlertAuditLogRecord, 'id'>) }))
      .sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));

    const acknowledgements = (acksSnap?.docs || [])
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NoticeAcknowledgementRecord, 'id'>) }))
      .sort(
        (a, b) =>
          (Date.parse(b.acknowledged_at || '') || 0) - (Date.parse(a.acknowledged_at || '') || 0)
      );

    const subscriptions = (subsSnap?.docs || [])
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PushSubscriptionRecord, 'id'>) }))
      .sort(
        (a, b) => (Date.parse(b.last_seen_at || '') || 0) - (Date.parse(a.last_seen_at || '') || 0)
      );

    return {
      ok: true,
      notices,
      deliveryLogs,
      restorationLogs,
      auditLogs,
      acknowledgements,
      subscriptions,
    };
  } catch (err) {
    return {
      ok: false,
      notices: [],
      deliveryLogs: [],
      restorationLogs: [],
      auditLogs: [],
      acknowledgements: [],
      subscriptions: [],
      error: err instanceof Error ? err.message : 'Unable to fetch Firestore notices.',
    };
  }
}

export async function upsertServiceNoticeInFirestore(params: {
  id?: string;
  patch: Record<string, unknown>;
  actor: string;
  auditAction?: string;
}): Promise<{ ok: boolean; notice?: ServiceNoticeRecord; error?: string }> {
  const nowIso = new Date().toISOString();
  const docId = params.id
    ? toSafeDocId(params.id)
    : `notice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const db = getFirestoreDb();
  let baseData: Record<string, unknown> = {};

  if (db) {
    try {
      const existingSnap = params.id
        ? await getDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, docId))
        : null;
      baseData = existingSnap?.exists() ? (existingSnap.data() as Record<string, unknown>) : {};
    } catch {
      baseData = {};
    }
  }

  const mergedData: Record<string, unknown> = stripUndefined({
    ...baseData,
    ...params.patch,
    created_by: baseData.created_by || params.actor,
    created_at: baseData.created_at || nowIso,
    updated_by: params.actor,
    updated_at: nowIso,
  });

  if (db) {
    try {
      await setDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, docId), mergedData, { merge: true });
      const savedNotice = mapDocToServiceNotice(docId, mergedData);
      void appendServiceAlertAuditLogInFirestore({
        noticeId: docId,
        action: params.auditAction || (params.id ? 'notice_updated' : `notice_${savedNotice.status}`),
        actor: params.actor,
        details: {
          status: savedNotice.status,
          category: savedNotice.category,
          priority: savedNotice.priority,
          affected_area_label: savedNotice.affected_area_label,
        },
      });
      return { ok: true, notice: savedNotice };
    } catch {
      // Fall through to HTTPS REST API fallback
    }
  }

  const restRes = await writeFirestoreDocumentViaRest(FIRESTORE_NOTICES_COLLECTION, docId, mergedData);
  if (restRes.ok) {
    return { ok: true, notice: mapDocToServiceNotice(docId, mergedData) };
  }
  return {
    ok: false,
    error: restRes.error || 'Failed to save notice to Firestore.',
  };
}

export async function updateServiceNoticeLifecycleInFirestore(
  noticeId: string,
  action: 'pause' | 'resume' | 'close' | 'resend_push' | 'republish',
  actor: string
): Promise<{ ok: boolean; notice?: ServiceNoticeRecord; error?: string }> {
  const db = getFirestoreDb();
  if (!db) return { ok: false, error: 'Firestore client is not initialized.' };

  const docId = toSafeDocId(noticeId);
  try {
    const existingSnap = await getDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, docId));
    if (!existingSnap.exists()) {
      return { ok: false, error: 'Notice not found in Firestore.' };
    }

    const current = mapDocToServiceNotice(docId, existingSnap.data() as Record<string, unknown>);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const patch: Record<string, unknown> = {
      updated_by: actor,
      updated_at: nowIso,
    };

    if (action === 'pause') {
      patch.status = 'paused';
      patch.paused_at = nowIso;
    } else if (action === 'resume') {
      patch.status = 'active';
      patch.paused_at = null;
    } else if (action === 'close') {
      patch.status = 'closed';
      patch.closed_at = nowIso;
    } else if (action === 'republish' || action === 'resend_push') {
      patch.status = 'active';
      patch.start_at = nowIso;
      patch.paused_at = null;
      patch.closed_at = null;
      patch.restored_at = null;
      patch.dispatch_key = `${action}:${docId}:${nowMs}`;
    }

    await setDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, docId), patch, { merge: true });
    const updatedNotice = mapDocToServiceNotice(docId, {
      ...(existingSnap.data() as Record<string, unknown>),
      ...patch,
    });

    // Clear prior acknowledgements when republishing so affected visitors see the alert fresh
    if (action === 'republish') {
      try {
        const ackSnap = await getDocs(
          query(collection(db, 'notice_acknowledgements'), where('notice_id', '==', docId), limit(200))
        );
        if (!ackSnap.empty) {
          const batch = writeBatch(db);
          for (const d of ackSnap.docs) {
            batch.delete(d.ref);
          }
          await batch.commit();
        }
      } catch {
        // Non-blocking ack reset
      }
    }

    await upsertNetworkAlertToFirestore({
      id: 1,
      is_active: updatedNotice.status === 'active',
      alert_version: Math.floor(nowMs / 1000),
      preset_type:
        updatedNotice.category === 'Service Restored'
          ? 'network_restored'
          : updatedNotice.category === 'Server Maintenance' ||
              updatedNotice.category === 'Planned Maintenance'
            ? 'server_maintenance'
            : 'fiber_down',
      title: 'ONECLICK INTERNET BROADBAND SERVICES',
      affected_area: updatedNotice.affected_area_label || 'All Service Areas',
      expected_resume_time: updatedNotice.estimated_restoration_at || '',
      message_en: updatedNotice.message_en,
      message_mr: updatedNotice.message_mr,
      combined_message: `${updatedNotice.title_en}: ${updatedNotice.message_en}${updatedNotice.message_mr ? ` | ${updatedNotice.title_mr}: ${updatedNotice.message_mr}` : ''}`,
      updated_by: actor,
      updated_at: nowIso,
    }).catch(() => {});

    void appendServiceAlertAuditLogInFirestore({
      noticeId: docId,
      action: `notice_${action}`,
      actor,
      details: { previousStatus: current.status, nextStatus: updatedNotice.status },
    });

    return { ok: true, notice: updatedNotice };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update notice status in Firestore.',
    };
  }
}

export async function publishServiceRestoredInFirestore(
  params: {
    originalNoticeId: string;
    title_en?: string;
    message_en?: string;
    title_mr?: string;
    message_mr?: string;
  },
  actor: string
): Promise<{
  ok: boolean;
  originalNotice?: ServiceNoticeRecord;
  restoredNotice?: ServiceNoticeRecord;
  restorationLog?: ServiceRestorationLogRecord;
  error?: string;
}> {
  const db = getFirestoreDb();
  if (!db) return { ok: false, error: 'Firestore client is not initialized.' };

  const origId = toSafeDocId(params.originalNoticeId);
  try {
    const origSnap = await getDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, origId));
    if (!origSnap.exists()) {
      return { ok: false, error: 'Original outage notice not found in Firestore.' };
    }
    const orig = mapDocToServiceNotice(origId, origSnap.data() as Record<string, unknown>);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const areaLabel = orig.affected_area_label || 'All Service Areas';

    const titleEn =
      (params.title_en || '').trim() || `Service Restored — ${areaLabel}`;
    const messageEn =
      (params.message_en || '').trim() ||
      `Internet services in ${areaLabel} have been fully restored. Thank you for your patience.`;
    const titleMr =
      (params.title_mr || '').trim() || `सेवा पुन्हा सुरू झाली — ${areaLabel}`;
    const messageMr =
      (params.message_mr || '').trim() ||
      `${areaLabel} मधील इंटरनेट सेवा पूर्णपणे पूर्ववत झाली आहे. आपल्या सहकार्याबद्दल धन्यवाद.`;

    // 1. Mark original outage notice as restored
    const origPatch: Record<string, unknown> = {
      status: 'restored',
      restored_at: nowIso,
      restored_by: actor,
      closed_at: nowIso,
      updated_by: actor,
      updated_at: nowIso,
    };
    await setDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, origId), origPatch, { merge: true });
    const updatedOrig = mapDocToServiceNotice(origId, {
      ...(origSnap.data() as Record<string, unknown>),
      ...origPatch,
    });

    // 2. Create live green Service Restored notice in `notices` (auto-expires after 6 hours)
    const restoredId = `restored-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const expiresAtIso = new Date(nowMs + 6 * 60 * 60 * 1000).toISOString();
    const restoredDocData: Record<string, unknown> = {
      title_en: titleEn,
      message_en: messageEn,
      title_mr: titleMr,
      message_mr: messageMr,
      category: 'Service Restored',
      priority: 'Normal',
      target_type: orig.target_type,
      target_areas: orig.target_areas || [],
      target_customer_ids: orig.target_customer_ids || [],
      affected_area_label: areaLabel,
      excluded_missing_area_count: orig.excluded_missing_area_count || 0,
      status: 'active',
      start_at: nowIso,
      estimated_restoration_at: null,
      expires_at: expiresAtIso,
      paused_at: null,
      closed_at: null,
      restored_at: nowIso,
      restored_by: actor,
      parent_notice_id: origId,
      dispatch_key: `restored:${origId}:${nowMs}`,
      created_by: actor,
      updated_by: actor,
      created_at: nowIso,
      updated_at: nowIso,
    };
    await setDoc(doc(db, FIRESTORE_NOTICES_COLLECTION, restoredId), restoredDocData);
    const restoredNotice = mapDocToServiceNotice(restoredId, restoredDocData);

    // 3. Record restoration history log
    const restLogId = `rlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const restorationLog: ServiceRestorationLogRecord = {
      id: restLogId,
      original_notice_id: origId,
      restored_notice_id: restoredId,
      target_type: orig.target_type,
      target_areas: orig.target_areas || [],
      target_customer_ids: orig.target_customer_ids || [],
      restoration_note_en: messageEn,
      restoration_note_mr: messageMr,
      affected_customers_count: Array.isArray(orig.target_customer_ids)
        ? orig.target_customer_ids.length
        : 0,
      push_delivery_log_id: null,
      restored_by: actor,
      restored_at: nowIso,
    };
    try {
      await setDoc(doc(db, 'service_restoration_logs', restLogId), restorationLog);
    } catch {
      // Non-blocking
    }

    await upsertNetworkAlertToFirestore({
      id: 1,
      is_active: true,
      alert_version: Math.floor(nowMs / 1000),
      preset_type: 'network_restored',
      title: 'ONECLICK INTERNET BROADBAND SERVICES',
      affected_area: areaLabel,
      expected_resume_time: 'Restored',
      message_en: messageEn,
      message_mr: messageMr,
      combined_message: `${titleEn}: ${messageEn} | ${titleMr}: ${messageMr}`,
      updated_by: actor,
      updated_at: nowIso,
    }).catch(() => {});

    void appendServiceAlertAuditLogInFirestore({
      noticeId: restoredId,
      action: 'service_restored_published',
      actor,
      details: { originalNoticeId: origId, areaLabel },
    });

    return {
      ok: true,
      originalNotice: updatedOrig,
      restoredNotice,
      restorationLog,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to publish Service Restored notice.',
    };
  }
}

export async function insertNotificationDeliveryLogInFirestore(
  logRecord: Omit<NotificationDeliveryLogRecord, 'id' | 'created_at'>
): Promise<NotificationDeliveryLogRecord> {
  const nowIso = new Date().toISOString();
  const docId = `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const full: NotificationDeliveryLogRecord = {
    ...logRecord,
    id: docId,
    created_at: nowIso,
  };
  const db = getFirestoreDb();
  if (db) {
    try {
      await setDoc(doc(db, 'notification_delivery_logs', docId), full);
    } catch {
      // Non-blocking
    }
  }
  return full;
}

export async function turnOffAllServiceNoticesInFirestore(actor: string): Promise<{
  ok: boolean;
  deactivatedCount: number;
}> {
  const db = getFirestoreDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let deactivatedCount = 0;

  if (!db) {
    const restList = await listFirestoreCollectionViaRest(FIRESTORE_NOTICES_COLLECTION, 150);
    if (restList.ok) {
      for (const item of restList.docs) {
        if (String(item.data.status || '').toLowerCase() === 'active') {
          const r = await writeFirestoreDocumentViaRest(FIRESTORE_NOTICES_COLLECTION, item.id, {
            status: 'inactive',
            closed_at: nowIso,
            updated_at: nowIso,
            updated_by: actor,
          });
          if (r.ok) deactivatedCount += 1;
        }
      }
      await writeFirestoreDocumentViaRest('network_alerts', '1', {
        id: 1,
        is_active: false,
        alert_version: Math.floor(nowMs / 1000),
        title: 'ONECLICK INTERNET BROADBAND SERVICES',
        updated_by: actor,
        updated_at: nowIso,
      });
      return { ok: true, deactivatedCount };
    }
    return { ok: false, deactivatedCount: 0 };
  }

  try {
    const snap = await getDocs(
      query(collection(db, FIRESTORE_NOTICES_COLLECTION), where('status', '==', 'active'), limit(150))
    );
    if (!snap.empty) {
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.update(d.ref, {
          status: 'inactive',
          closed_at: nowIso,
          updated_at: nowIso,
          updated_by: actor,
        });
        deactivatedCount += 1;
      }
      await batch.commit();
    }

    await setDoc(
      doc(db, 'network_alerts', '1'),
      {
        id: 1,
        is_active: false,
        alert_version: Math.floor(nowMs / 1000),
        title: 'ONECLICK INTERNET BROADBAND SERVICES',
        updated_by: actor,
        updated_at: nowIso,
      },
      { merge: true }
    );

    void appendServiceAlertAuditLogInFirestore({
      noticeId: null,
      action: 'turn_off_top_banner',
      actor,
      details: { deactivatedCount },
    });

    return { ok: true, deactivatedCount };
  } catch {
    return { ok: false, deactivatedCount };
  }
}

// ============================================================================
// 11. FCM DEVICE TOKENS (`device_tokens` collection for Android APK & Web Push)
// ============================================================================

export const FIRESTORE_DEVICE_TOKENS_COLLECTION = 'device_tokens';

export interface FirestoreDeviceTokenRecord {
  token: string;
  platform: 'android' | 'ios' | 'web';
  package_name: string;
  customer_user_id: string | null;
  customer_name: string | null;
  customer_area: string | null;
  permission_status: string;
  device_type: string | null;
  browser: string | null;
  active: boolean;
  last_seen_at: string;
  updated_at: string;
}

/**
 * Upserts an FCM registration token into Firestore `device_tokens` collection
 * using a deterministic document ID derived from the token so repeated launches
 * refresh `last_seen_at` / customer metadata without creating duplicate records.
 */
export async function saveDeviceTokenToFirestore(params: {
  token: string;
  platform?: 'android' | 'ios' | 'web';
  packageName?: string;
  customerUserId?: string | null;
  customerName?: string | null;
  customerArea?: string | null;
  permissionStatus?: string;
  deviceType?: string | null;
  browser?: string | null;
}): Promise<{ ok: boolean; docId?: string; error?: string }> {
  const cleanToken = String(params.token || '').trim();
  if (!cleanToken) {
    return { ok: false, error: 'FCM token is empty.' };
  }

  const db = getFirestoreDb();
  if (!db) {
    return { ok: false, error: 'Firestore client is not initialized.' };
  }

  const nowIso = new Date().toISOString();
  const tokenHash = await sha256HexBrowser(cleanToken);
  const docId = tokenHash ? `fcm_${tokenHash.slice(0, 40)}` : toSafeDocId(cleanToken).slice(0, 120);

  const payload: Record<string, unknown> = {
    token: cleanToken,
    platform: params.platform || 'android',
    package_name: (params.packageName || 'com.oneclick.broadband').trim(),
    permission_status: params.permissionStatus || 'granted',
    active: true,
    last_seen_at: nowIso,
    updated_at: nowIso,
  };

  if (params.customerUserId !== undefined) {
    payload.customer_user_id = params.customerUserId ? sanitizeUserId(params.customerUserId, 80) : null;
  }
  if (params.customerName !== undefined) {
    payload.customer_name = params.customerName ? sanitizePersonName(params.customerName, 120) : null;
  }
  if (params.customerArea !== undefined) {
    payload.customer_area = params.customerArea ? sanitizeFreeText(params.customerArea, 120) : null;
  }
  if (params.deviceType !== undefined) {
    payload.device_type = params.deviceType || null;
  }
  if (params.browser !== undefined) {
    payload.browser = params.browser || null;
  }

  try {
    await setDoc(doc(db, FIRESTORE_DEVICE_TOKENS_COLLECTION, docId), stripUndefined(payload), {
      merge: true,
    });
    return { ok: true, docId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save FCM device token to Firestore.',
    };
  }
}

// ============================================================================
// 12. ANDROID APK VERSION SYNC (`app_config/android_update` in oneclick-internet DB)
// ============================================================================

export const FIRESTORE_APP_CONFIG_COLLECTION = 'app_config';
export const FIRESTORE_ANDROID_UPDATE_DOC_ID = 'android_update';
export const FIRESTORE_ANDROID_UPDATE_PATH = 'app_config/android_update';

export {
  buildApkFilenameFromBuildIndex as buildVersionedApkFilename,
  buildOfficialApkUrlFromBuildIndex as buildOfficialVersionedApkUrl,
  DEFAULT_ANDROID_BUILD_INDEX,
  formatAppVersion,
  OFFICIAL_ANDROID_APK_BASE_URL,
};

export interface AndroidAppUpdateConfig {
  buildIndex: number;
  latestVersion: number;
  versionLabel: string;
  fileName: string;
  updatedAt: string;
  updatedAtIso?: string;
  apkUrl: string;
}

export const DEFAULT_ANDROID_UPDATE_CONFIG: AndroidAppUpdateConfig = {
  buildIndex: DEFAULT_ANDROID_BUILD_INDEX,
  latestVersion: DEFAULT_ANDROID_BUILD_INDEX,
  versionLabel: formatAppVersion(DEFAULT_ANDROID_BUILD_INDEX),
  fileName: buildApkFilenameFromBuildIndex(DEFAULT_ANDROID_BUILD_INDEX),
  updatedAt: 'Just now',
  apkUrl: buildOfficialApkUrlFromBuildIndex(DEFAULT_ANDROID_BUILD_INDEX),
};

function sanitizeAndroidApkUrl(rawUrl?: unknown, resolvedBuildIndex?: number): string {
  const targetBuildIndex =
    typeof resolvedBuildIndex === 'number' &&
    Number.isFinite(resolvedBuildIndex) &&
    resolvedBuildIndex >= 1
      ? Math.round(resolvedBuildIndex)
      : DEFAULT_ANDROID_BUILD_INDEX;
  const officialDefaultUrl = buildOfficialApkUrlFromBuildIndex(targetBuildIndex);
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return officialDefaultUrl;

  if (trimmed.startsWith('/')) {
    if (
      trimmed === '/oneclicknetapp.apk' ||
      trimmed === '/api/download-apk' ||
      /^\/OneClickInternet-v[\d.]+\.apk$/i.test(trimmed)
    ) {
      return officialDefaultUrl;
    }
    return `${OFFICIAL_ANDROID_APK_BASE_URL}${trimmed.slice(0, 240)}`;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'oneclickinternetbroadbandservices.com' ||
      host === 'www.oneclickinternetbroadbandservices.com'
    ) {
      const pathMatch = parsed.pathname.match(/^\/OneClickInternet-(v[\d.]+)\.apk$/i);
      const urlBuildIndex = pathMatch ? parseBuildIndexFromValue(pathMatch[1]) : null;
      if (
        parsed.pathname === '/' ||
        parsed.pathname.toLowerCase() === '/oneclicknetapp.apk' ||
        parsed.pathname.toLowerCase() === '/api/download-apk' ||
        (urlBuildIndex !== null && urlBuildIndex < targetBuildIndex)
      ) {
        return officialDefaultUrl;
      }
    }
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed.slice(0, 300);
    }
  } catch {
    // Fallback to official versioned APK URL
  }
  return officialDefaultUrl;
}

function sanitizeAndroidApkFileName(rawFileName?: unknown, resolvedBuildIndex?: number): string {
  const targetBuildIndex =
    typeof resolvedBuildIndex === 'number' &&
    Number.isFinite(resolvedBuildIndex) &&
    resolvedBuildIndex >= 1
      ? Math.round(resolvedBuildIndex)
      : DEFAULT_ANDROID_BUILD_INDEX;
  const expected = buildApkFilenameFromBuildIndex(targetBuildIndex);
  const trimmed = String(rawFileName || '').trim();
  if (!trimmed || /app[-_]?debug/i.test(trimmed)) {
    return expected;
  }
  const baseOnly = trimmed.split(/[\\/]/).pop()?.trim() || '';
  const cleaned = baseOnly.replace(/[^A-Za-z0-9._-]/g, '_');
  if (!cleaned) return expected;
  const match = cleaned.match(/OneClickInternet-(v[\d.]+)\.apk/i);
  const parsedFromFile = match ? parseBuildIndexFromValue(match[1]) : null;
  if (parsedFromFile !== null && parsedFromFile < targetBuildIndex) {
    return expected;
  }
  return cleaned.toLowerCase().endsWith('.apk') ? cleaned : `${cleaned}.apk`;
}

export function extractBuildIndexFromDoc(
  raw?: Record<string, unknown> | null,
  fallbackBuildIndex: number = DEFAULT_ANDROID_BUILD_INDEX
): number {
  if (!raw || typeof raw !== 'object') return fallbackBuildIndex;
  const candidates = [
    raw.buildIndex,
    raw.build_index,
    raw.latestVersion,
    raw.latest_version,
    raw.versionCode,
    raw.latestVersionCode,
    raw.versionLabel,
    raw.versionName,
    raw.version,
  ];
  for (const candidate of candidates) {
    const parsed = parseBuildIndexFromValue(candidate);
    if (parsed !== null && parsed >= 1) {
      return parsed;
    }
  }
  return fallbackBuildIndex;
}

function parseFirestoreDateFields(raw: Record<string, unknown>): {
  updatedAt: string;
  updatedAtIso?: string;
} {
  const candidate = raw.updatedAt ?? raw.updated_at ?? raw.updatedAtIso ?? raw.updated_at_iso;
  if (typeof candidate === 'string' && candidate.trim()) {
    const trimmed = candidate.trim();
    const iso =
      typeof raw.updatedAtIso === 'string' && raw.updatedAtIso.trim()
        ? raw.updatedAtIso.trim()
        : undefined;
    return { updatedAt: trimmed, updatedAtIso: iso };
  }
  if (candidate && typeof candidate === 'object') {
    const maybeTs = candidate as { toDate?: () => Date; seconds?: number };
    let dateObj: Date | null = null;
    if (typeof maybeTs.toDate === 'function') {
      try {
        dateObj = maybeTs.toDate();
      } catch {
        dateObj = null;
      }
    } else if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      dateObj = new Date(maybeTs.seconds * 1000);
    }
    if (dateObj && !Number.isNaN(dateObj.getTime())) {
      return {
        updatedAt: dateObj.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        }),
        updatedAtIso: dateObj.toISOString(),
      };
    }
  }
  if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
    const dateObj = new Date(candidate);
    if (!Number.isNaN(dateObj.getTime())) {
      return {
        updatedAt: dateObj.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        }),
        updatedAtIso: dateObj.toISOString(),
      };
    }
  }
  return {
    updatedAt: DEFAULT_ANDROID_UPDATE_CONFIG.updatedAt,
    updatedAtIso:
      typeof raw.updatedAtIso === 'string' && raw.updatedAtIso.trim()
        ? raw.updatedAtIso.trim()
        : undefined,
  };
}

export function normalizeAndroidUpdateDoc(
  raw?: Record<string, unknown> | null
): AndroidAppUpdateConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ANDROID_UPDATE_CONFIG };
  }
  const buildIndex = extractBuildIndexFromDoc(raw, DEFAULT_ANDROID_BUILD_INDEX);
  const versionLabel = formatAppVersion(buildIndex);
  const { updatedAt, updatedAtIso } = parseFirestoreDateFields(raw);

  return {
    buildIndex,
    latestVersion: buildIndex,
    versionLabel,
    fileName: sanitizeAndroidApkFileName(
      raw.fileName ?? raw.filename ?? raw.apkFileName,
      buildIndex
    ),
    updatedAt,
    updatedAtIso,
    apkUrl: sanitizeAndroidApkUrl(raw.apkUrl ?? raw.apk_url ?? raw.downloadUrl, buildIndex),
  };
}

export function subscribeAndroidUpdateFromFirestore(
  onUpdate: (config: AndroidAppUpdateConfig, meta: { exists: boolean; fromCache: boolean }) => void,
  onError?: (info: ReturnType<typeof buildFirestoreErrorInfo>) => void
): Unsubscribe {
  const db = getFirestoreDb();
  if (!db) {
    onUpdate({ ...DEFAULT_ANDROID_UPDATE_CONFIG }, { exists: false, fromCache: true });
    return () => {};
  }

  const ref = doc(db, FIRESTORE_APP_CONFIG_COLLECTION, FIRESTORE_ANDROID_UPDATE_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(
          { ...DEFAULT_ANDROID_UPDATE_CONFIG },
          { exists: false, fromCache: snap.metadata.fromCache }
        );
        return;
      }
      const normalized = normalizeAndroidUpdateDoc(snap.data() as Record<string, unknown>);
      onUpdate(normalized, { exists: true, fromCache: snap.metadata.fromCache });
    },
    (error) => {
      const info = buildFirestoreErrorInfo(
        error,
        FirestoreOperationType.GET,
        FIRESTORE_ANDROID_UPDATE_PATH
      );
      console.error('Firestore Error: ', JSON.stringify(info));
      onError?.(info);
    }
  );
}

export const FIRESTORE_ANDROID_UPDATE_REST_URL = getFirestoreRestDocumentUrl(
  FIRESTORE_APP_CONFIG_COLLECTION,
  FIRESTORE_ANDROID_UPDATE_DOC_ID
);

interface FirestoreRestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
  arrayValue?: { values?: FirestoreRestValue[] };
}

interface FirestoreRestDocumentResponse {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
  error?: { code?: number; message?: string; status?: string };
}

function decodeFirestoreRestValue(val?: FirestoreRestValue | null): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if (typeof val.booleanValue === 'boolean') return val.booleanValue;
  if (val.integerValue !== undefined) {
    const parsed = Number(val.integerValue);
    return Number.isFinite(parsed) ? parsed : val.integerValue;
  }
  if (typeof val.doubleValue === 'number') return val.doubleValue;
  if (typeof val.stringValue === 'string') return val.stringValue;
  if (typeof val.timestampValue === 'string') return val.timestampValue;
  if (val.mapValue && typeof val.mapValue === 'object') {
    const nested: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      nested[k] = decodeFirestoreRestValue(v);
    }
    return nested;
  }
  if (val.arrayValue && Array.isArray(val.arrayValue.values)) {
    return val.arrayValue.values.map((item) => decodeFirestoreRestValue(item));
  }
  return undefined;
}

function parseFirestoreRestDocument(docJson: FirestoreRestDocumentResponse): Record<string, unknown> {
  const plain: Record<string, unknown> = {};
  if (docJson.fields && typeof docJson.fields === 'object') {
    for (const [key, value] of Object.entries(docJson.fields)) {
      const decoded = decodeFirestoreRestValue(value);
      if (decoded !== undefined) {
        plain[key] = decoded;
      }
    }
  }
  if (typeof docJson.updateTime === 'string' && docJson.updateTime.trim()) {
    if (!plain.updatedAtIso) {
      plain.updatedAtIso = docJson.updateTime.trim();
    }
    if (!plain.updatedAt) {
      plain.updatedAt = docJson.updateTime.trim();
    }
  }
  return plain;
}

function formatDateForDisplay(dateObj: Date): string {
  return dateObj.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function buildAndroidUpdateRestUrl(
  queryParams?: URLSearchParams,
  includeCacheBuster = false
): string {
  const params = queryParams ? new URLSearchParams(queryParams) : new URLSearchParams();
  if (includeCacheBuster) {
    params.set('t', String(Date.now()));
  }
  if (firebaseConfig.apiKey) {
    params.set('key', firebaseConfig.apiKey);
  }
  const qs = params.toString();
  return qs ? `${FIRESTORE_ANDROID_UPDATE_REST_URL}?${qs}` : FIRESTORE_ANDROID_UPDATE_REST_URL;
}

async function buildFirestoreRestHeaders(includeJsonContentType = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  try {
    const currentUser = getFirebaseAuth()?.currentUser;
    if (currentUser) {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Continue without Bearer header if anonymous/public rules apply
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndroidUpdateFromFirestoreRest(): Promise<{
  ok: boolean;
  exists: boolean;
  config?: AndroidAppUpdateConfig;
  updateTime?: string;
  plainFields?: Record<string, unknown>;
  error?: string;
}> {
  try {
    const headers = await buildFirestoreRestHeaders(false);
    const resp = await fetchWithTimeout(
      buildAndroidUpdateRestUrl(undefined, true),
      { method: 'GET', headers },
      7000
    );

    if (resp.status === 404) {
      return {
        ok: true,
        exists: false,
        config: { ...DEFAULT_ANDROID_UPDATE_CONFIG },
      };
    }

    const payload = (await resp.json().catch(() => null)) as FirestoreRestDocumentResponse | null;
    if (!resp.ok || !payload) {
      const errMsg =
        payload?.error?.message || `Firestore REST GET failed (${resp.status}).`;
      return { ok: false, exists: false, error: errMsg };
    }

    const plainFields = parseFirestoreRestDocument(payload);
    // Format ISO timestamp nicely when coming from REST timestampValue
    const rawUpdatedAt = plainFields.updatedAt;
    if (typeof rawUpdatedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(rawUpdatedAt)) {
      const parsedDate = new Date(rawUpdatedAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        plainFields.updatedAtIso = parsedDate.toISOString();
        plainFields.updatedAt = formatDateForDisplay(parsedDate);
      }
    }

    const config = normalizeAndroidUpdateDoc(plainFields);
    return {
      ok: true,
      exists: true,
      config,
      updateTime: payload.updateTime,
      plainFields,
    };
  } catch (err) {
    return {
      ok: false,
      exists: false,
      error: err instanceof Error ? err.message : 'Firestore REST GET request failed.',
    };
  }
}

async function writeAndroidUpdateViaRest(params: {
  mode: 'increment' | 'manual';
  requestedNumber?: number;
  fileName?: string;
  apkUrl?: string;
}): Promise<{ ok: boolean; config?: AndroidAppUpdateConfig; error?: string }> {
  const maxAttempts = 2;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const currentRest = await fetchAndroidUpdateFromFirestoreRest();
    if (!currentRest.ok) {
      return {
        ok: false,
        error: currentRest.error || 'Firestore REST read failed before write.',
      };
    }

    const currentBuildIndex = currentRest.exists
      ? extractBuildIndexFromDoc(currentRest.plainFields, 0)
      : 0;

    let nextBuildIndex: number;
    if (params.mode === 'increment') {
      const baseline =
        currentBuildIndex >= 1 ? currentBuildIndex : DEFAULT_ANDROID_BUILD_INDEX;
      nextBuildIndex = baseline + 1;
    } else {
      const cleanRequested = Math.round(params.requestedNumber as number);
      if (currentBuildIndex >= 1 && cleanRequested < currentBuildIndex) {
        return {
          ok: false,
          error: `Cannot overwrite higher Firebase buildIndex (${currentBuildIndex} / ${formatAppVersion(currentBuildIndex)}) with lower number (${cleanRequested}).`,
        };
      }
      nextBuildIndex = cleanRequested;
    }

    const nextVersionLabel = formatAppVersion(nextBuildIndex);
    const nextFileName = sanitizeAndroidApkFileName(
      params.fileName || buildApkFilenameFromBuildIndex(nextBuildIndex),
      nextBuildIndex
    );
    const nextApkUrl = sanitizeAndroidApkUrl(
      params.apkUrl || buildOfficialApkUrlFromBuildIndex(nextBuildIndex),
      nextBuildIndex
    );
    const now = new Date();
    const nowIso = now.toISOString();

    const queryParams = new URLSearchParams();
    for (const field of [
      'buildIndex',
      'latestVersion',
      'versionLabel',
      'fileName',
      'apkUrl',
      'updatedAt',
    ]) {
      queryParams.append('updateMask.fieldPaths', field);
    }
    if (currentRest.exists && currentRest.updateTime) {
      queryParams.set('currentDocument.updateTime', currentRest.updateTime);
    } else if (!currentRest.exists) {
      queryParams.set('currentDocument.exists', 'false');
    }

    try {
      const headers = await buildFirestoreRestHeaders(true);
      const patchResp = await fetchWithTimeout(
        buildAndroidUpdateRestUrl(queryParams),
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            fields: {
              buildIndex: { integerValue: String(nextBuildIndex) },
              latestVersion: { integerValue: String(nextBuildIndex) },
              versionLabel: { stringValue: nextVersionLabel },
              fileName: { stringValue: nextFileName },
              apkUrl: { stringValue: nextApkUrl },
              updatedAt: { timestampValue: nowIso },
            },
          }),
        },
        8000
      );

      if (patchResp.ok) {
        const committedConfig: AndroidAppUpdateConfig = {
          buildIndex: nextBuildIndex,
          latestVersion: nextBuildIndex,
          versionLabel: nextVersionLabel,
          fileName: nextFileName,
          updatedAt: formatDateForDisplay(now),
          updatedAtIso: nowIso,
          apkUrl: nextApkUrl,
        };
        return { ok: true, config: committedConfig };
      }

      const errPayload = (await patchResp.json().catch(() => null)) as
        | { error?: { code?: number; message?: string; status?: string } }
        | null;
      const errStatus = errPayload?.error?.status || '';
      const isPreconditionConflict =
        patchResp.status === 409 ||
        errStatus === 'ABORTED' ||
        errStatus === 'FAILED_PRECONDITION' ||
        errStatus === 'ALREADY_EXISTS';

      if (isPreconditionConflict && attempt + 1 < maxAttempts) {
        continue;
      }

      return {
        ok: false,
        error:
          errPayload?.error?.message ||
          `Firestore REST PATCH failed (${patchResp.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Firestore REST PATCH network error.',
      };
    }
  }

  return {
    ok: false,
    error: 'Concurrent Firestore update conflict. Please retry.',
  };
}

export async function publishAndroidUpdateToFirestore(params: {
  mode?: 'increment' | 'manual';
  buildIndex?: number;
  latestVersion?: number;
  fileName?: string;
  apkUrl?: string;
}): Promise<{ ok: boolean; config?: AndroidAppUpdateConfig; error?: string }> {
  const mode = params.mode || (params.buildIndex || params.latestVersion ? 'manual' : 'increment');
  const requestedRaw = params.buildIndex ?? params.latestVersion;
  const requestedNumber =
    requestedRaw !== undefined && requestedRaw !== null ? Number(requestedRaw) : undefined;

  if (
    mode === 'manual' &&
    (requestedNumber === undefined ||
      !Number.isFinite(requestedNumber) ||
      requestedNumber < 1 ||
      requestedNumber > 100000)
  ) {
    return {
      ok: false,
      error: 'Please enter a valid positive integer buildIndex (e.g., 51, 52, 101).',
    };
  }

  // 1. Direct HTTPS Firestore REST API write first (zero SDK cache + optimistic concurrency)
  const restResult = await writeAndroidUpdateViaRest({
    mode,
    requestedNumber,
    fileName: params.fileName,
    apkUrl: params.apkUrl,
  });

  if (restResult.ok && restResult.config) {
    return restResult;
  }

  if (restResult.error && restResult.error.startsWith('Cannot overwrite higher Firebase buildIndex')) {
    return { ok: false, error: restResult.error };
  }

  // 2. Fallback to Firestore SDK atomic transaction if direct REST was blocked/unavailable
  const db = getFirestoreDb();
  if (!db) {
    return {
      ok: false,
      error: restResult.error || 'Unable to publish Android update version to Firebase.',
    };
  }

  const docRef = doc(db, FIRESTORE_APP_CONFIG_COLLECTION, FIRESTORE_ANDROID_UPDATE_DOC_ID);

  try {
    const committedConfig = await Promise.race([
      runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const currentBuildIndex = snap.exists()
          ? extractBuildIndexFromDoc(snap.data() as Record<string, unknown>, 0)
          : 0;

        let nextBuildIndex: number;
        if (mode === 'increment') {
          const baseline =
            currentBuildIndex >= 1 ? currentBuildIndex : DEFAULT_ANDROID_BUILD_INDEX;
          nextBuildIndex = baseline + 1;
        } else {
          const cleanRequested = Math.round(requestedNumber as number);
          if (currentBuildIndex >= 1 && cleanRequested < currentBuildIndex) {
            throw new Error(
              `Cannot overwrite higher Firebase buildIndex (${currentBuildIndex} / ${formatAppVersion(currentBuildIndex)}) with lower number (${cleanRequested}).`
            );
          }
          nextBuildIndex = cleanRequested;
        }

        const nextVersionLabel = formatAppVersion(nextBuildIndex);
        const nextFileName = sanitizeAndroidApkFileName(
          params.fileName || buildApkFilenameFromBuildIndex(nextBuildIndex),
          nextBuildIndex
        );
        const nextApkUrl = sanitizeAndroidApkUrl(
          params.apkUrl || buildOfficialApkUrlFromBuildIndex(nextBuildIndex),
          nextBuildIndex
        );

        tx.set(
          docRef,
          {
            buildIndex: nextBuildIndex,
            latestVersion: nextBuildIndex,
            versionLabel: nextVersionLabel,
            fileName: nextFileName,
            apkUrl: nextApkUrl,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        const now = new Date();
        return {
          buildIndex: nextBuildIndex,
          latestVersion: nextBuildIndex,
          versionLabel: nextVersionLabel,
          fileName: nextFileName,
          updatedAt: formatDateForDisplay(now),
          updatedAtIso: now.toISOString(),
          apkUrl: nextApkUrl,
        } satisfies AndroidAppUpdateConfig;
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore SDK transaction timed out')), 7500)
      ),
    ]);

    return { ok: true, config: committedConfig };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Cannot overwrite higher Firebase buildIndex')) {
      return { ok: false, error: error.message };
    }
    const errInfo = buildFirestoreErrorInfo(
      error,
      FirestoreOperationType.WRITE,
      FIRESTORE_ANDROID_UPDATE_PATH
    );
    console.warn('[Firestore REST + SDK write failed]:', JSON.stringify(errInfo));
    return {
      ok: false,
      error:
        restResult.error ||
        errInfo.error ||
        'Unable to publish Android update version to Firebase.',
    };
  }
}

export interface AdminSyncUpdateConfig {
  versionLabel: string;
  fileName: string;
  apkUrl: string;
}

export async function fetchAdminSyncUpdateFromFirestoreRest(): Promise<AdminSyncUpdateConfig> {
  const fallback: AdminSyncUpdateConfig = {
    versionLabel: 'v2',
    fileName: 'AdminSync.apk',
    apkUrl: 'https://github.com/roliupadhyay/oneclickinternet-sync/releases/download/v2/AdminSync.apk',
  };
  try {
    const headers = await buildFirestoreRestHeaders(false);
    const url = `https://firestore.googleapis.com/v1/projects/oneclick-internet/databases/(default)/documents/app_config/admin_sync_update?t=${Date.now()}`;
    const resp = await fetchWithTimeout(url, { method: 'GET', headers }, 5000);
    if (!resp.ok) return fallback;
    const payload = (await resp.json().catch(() => null)) as FirestoreRestDocumentResponse | null;
    if (!payload) return fallback;
    const fields = parseFirestoreRestDocument(payload);
    const versionLabel = String(fields.versionLabel || fields.version || fields.buildIndex || 'v1').trim();
    const fileName = String(fields.fileName || fields.filename || 'AdminSync.apk').trim();
    const apkUrl = String(fields.apkUrl || fields.downloadUrl || 'https://github.com/roliupadhyay/oneclickinternet-sync/releases/latest/download/AdminSync.apk').trim();
    return {
      versionLabel: versionLabel.startsWith('v') ? versionLabel : `v${versionLabel}`,
      fileName: fileName.endsWith('.apk') ? fileName : `${fileName}.apk`,
      apkUrl: apkUrl || fallback.apkUrl,
    };
  } catch {
    return fallback;
  }
}





