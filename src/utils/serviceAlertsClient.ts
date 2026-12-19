import type {
  NoticeAcknowledgementRecord,
  NotificationDeliveryLogRecord,
  PushSubscriptionRecord,
  ServiceAlertAuditLogRecord,
  ServiceAlertCategory,
  ServiceAlertLanguage,
  ServiceAlertPriority,
  ServiceAlertStatus,
  ServiceAlertTargetType,
  ServiceNoticeRecord,
  ServiceRestorationLogRecord,
} from '../../shared/serviceAlertsCore';
import {
  acknowledgeServiceNoticeInFirestore,
  fetchAdminServiceAlertsFromFirestore,
  fetchPublicServiceNoticesFromFirestore,
  insertNotificationDeliveryLogInFirestore,
  publishServiceRestoredInFirestore,
  subscribeToServiceNoticesUpdates,
  turnOffAllServiceNoticesInFirestore,
  updateServiceNoticeLifecycleInFirestore,
  upsertNetworkAlertToFirestore,
  upsertPushSubscriptionInFirestore,
  upsertServiceNoticeInFirestore,
} from '../firestoreDb';
import { getBrowserPushPermission } from './fcmBridge';
import { listFirestoreCollectionViaRest, writeFirestoreDocumentViaRest } from './firestoreRest';
import { resolveApiUrl } from './nativeAppBridge';

const ALERT_LANG_KEY = 'oneclick_alert_lang_pref_v1';
const LOCAL_NOTICES_KEY = 'oneclick_local_service_notices_v1';
const LOCAL_ACKS_KEY = 'oneclick_local_notice_acks_v1';

export function getSavedAlertLanguagePreference(): ServiceAlertLanguage {
  try {
    const v = localStorage.getItem(ALERT_LANG_KEY);
    if (v === 'en' || v === 'mr' || v === 'both' || v === 'bilingual') return v;
  } catch {}
  return 'both';
}

export function saveAlertLanguagePreference(lang: ServiceAlertLanguage): void {
  try {
    localStorage.setItem(ALERT_LANG_KEY, lang);
  } catch {}
}

export function getActiveSubscriberKey(customer?: { userId?: string; mobile?: string } | null): string {
  if (customer?.userId) return `cust:${customer.userId.trim().toLowerCase()}`;
  try {
    let guestKey = localStorage.getItem('oneclick_guest_subscriber_key');
    if (!guestKey) {
      guestKey = `guest:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem('oneclick_guest_subscriber_key', guestKey);
    }
    return guestKey;
  } catch {
    return 'guest:default';
  }
}

export function isNoticeAcknowledgedLocallyOrInDb(
  noticeId: string,
  subscriberKeyOrAcks: string | NoticeAcknowledgementRecord[],
  acksOrSubscriberKey: NoticeAcknowledgementRecord[] | string,
  customerUserId?: string | null,
  _startAt?: string
): boolean {
  const subscriberKey =
    typeof subscriberKeyOrAcks === 'string'
      ? subscriberKeyOrAcks
      : typeof acksOrSubscriberKey === 'string'
        ? acksOrSubscriberKey
        : '';
  const acks = Array.isArray(acksOrSubscriberKey)
    ? acksOrSubscriberKey
    : Array.isArray(subscriberKeyOrAcks)
      ? subscriberKeyOrAcks
      : [];

  if (
    acks.some(
      (a) =>
        a.notice_id === noticeId &&
        ((subscriberKey && a.subscriber_key === subscriberKey) ||
          (customerUserId && a.customer_user_id === customerUserId))
    )
  ) {
    return true;
  }
  try {
    const raw = localStorage.getItem(LOCAL_ACKS_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(
      (subscriberKey && map[`${noticeId}:${subscriberKey}`]) ||
        (customerUserId && map[`${noticeId}:cust:${customerUserId}`])
    );
  } catch {
    return false;
  }
}

export function clearCachedServiceAlertStorage(_clearAcks = false): void {
  try {
    localStorage.removeItem(LOCAL_NOTICES_KEY);
    if (_clearAcks) localStorage.removeItem(LOCAL_ACKS_KEY);
  } catch {}
}

function readLocalNotices(): ServiceNoticeRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_NOTICES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeLocalNotices(notices: ServiceNoticeRecord[]): void {
  try {
    localStorage.setItem(LOCAL_NOTICES_KEY, JSON.stringify(notices.slice(0, 100)));
  } catch {}
}

function mapRestDocToNotice(id: string, d: Record<string, unknown>): ServiceNoticeRecord {
  const nowIso = new Date().toISOString();
  return {
    id,
    title_en: String(d.title_en || d.title || 'OneClick Fiber Update'),
    message_en: String(d.message_en || d.body || d.message || ''),
    title_mr: String(d.title_mr || ''),
    message_mr: String(d.message_mr || ''),
    category: (d.category as ServiceAlertCategory) || 'Other Technical Issues',
    priority: (d.priority as ServiceAlertPriority) || 'Important',
    target_type: (d.target_type as ServiceAlertTargetType) || 'all_customers',
    target_areas: Array.isArray(d.target_areas) ? d.target_areas.map(String) : [],
    target_customer_ids: Array.isArray(d.target_customer_ids) ? d.target_customer_ids.map(String) : [],
    affected_area_label: String(d.affected_area_label || 'All Service Areas'),
    excluded_missing_area_count: Number(d.excluded_missing_area_count) || 0,
    status: (d.status as ServiceAlertStatus) || 'active',
    start_at: typeof d.start_at === 'string' ? d.start_at : nowIso,
    estimated_restoration_at: typeof d.estimated_restoration_at === 'string' ? d.estimated_restoration_at : null,
    expires_at: typeof d.expires_at === 'string' ? d.expires_at : null,
    created_at: typeof d.created_at === 'string' ? d.created_at : nowIso,
    updated_at: typeof d.updated_at === 'string' ? d.updated_at : undefined,
  };
}

export async function fetchPublicServiceAlerts(customer?: { userId?: string; mobile?: string } | null): Promise<{
  ok: boolean;
  notices: ServiceNoticeRecord[];
  acknowledgements: NoticeAcknowledgementRecord[];
}> {
  const subscriberKey = getActiveSubscriberKey(customer);
  const sdkRes = await fetchPublicServiceNoticesFromFirestore({
    subscriberKey,
    customerUserId: customer?.userId,
  });
  if (sdkRes.ok && sdkRes.notices.length > 0) {
    writeLocalNotices(sdkRes.notices);
    return { ok: true, notices: sdkRes.notices, acknowledgements: sdkRes.acknowledgements };
  }
  const restRes = await listFirestoreCollectionViaRest('notices', 150);
  if (restRes.ok) {
    const notices = restRes.docs
      .map((d) => mapRestDocToNotice(d.id, d.data))
      .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
    if (notices.length) writeLocalNotices(notices);
    return { ok: true, notices, acknowledgements: sdkRes.acknowledgements };
  }
  return { ok: true, notices: readLocalNotices(), acknowledgements: sdkRes.acknowledgements };
}

export function subscribePublicServiceAlerts(
  onUpdate: (liveNotices: ServiceNoticeRecord[]) => void
): () => void {
  return subscribeToServiceNoticesUpdates((notices) => {
    onUpdate(notices);
  });
}

export async function acknowledgeServiceNotice(params: {
  noticeId: string;
  subscriberKey?: string;
  customer?: { userId?: string; mobile?: string } | null;
  customerUserId?: string | null;
  languageViewed?: ServiceAlertLanguage;
}): Promise<{ ok: boolean }> {
  const subKey = params.subscriberKey || getActiveSubscriberKey(params.customer);
  const custUid = params.customerUserId ?? params.customer?.userId ?? null;
  try {
    const raw = localStorage.getItem(LOCAL_ACKS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    map[`${params.noticeId}:${subKey}`] = true;
    localStorage.setItem(LOCAL_ACKS_KEY, JSON.stringify(map));
  } catch {}
  const lang: 'en' | 'mr' | 'both' =
    params.languageViewed === 'en' || params.languageViewed === 'mr' ? params.languageViewed : 'both';
  return acknowledgeServiceNoticeInFirestore({
    noticeId: params.noticeId,
    subscriberKey: subKey,
    customerUserId: custUid,
    languageViewed: lang,
  });
}

export async function syncPushSubscriptionToBackend(params: {
  subscriberKey?: string;
  customer?: { userId?: string; name?: string; area?: string; address?: string; mobile?: string } | null;
  customerUserId?: string | null;
  customerArea?: string | null;
  permission?: string;
  deviceType?: string | null;
  browser?: string | null;
  preferredLanguage: ServiceAlertLanguage;
}): Promise<{ ok: boolean }> {
  const subKey = params.subscriberKey || getActiveSubscriberKey(params.customer);
  const perm = (params.permission || getBrowserPushPermission() || 'default') as PushSubscriptionRecord['permission_status'];
  const lang: 'en' | 'mr' | 'both' =
    params.preferredLanguage === 'en' || params.preferredLanguage === 'mr' ? params.preferredLanguage : 'both';
  return upsertPushSubscriptionInFirestore({
    subscriberKey: subKey,
    customerUserId: params.customerUserId ?? params.customer?.userId ?? null,
    customerName: params.customer?.name ?? null,
    customerArea: params.customerArea ?? params.customer?.area ?? params.customer?.address ?? null,
    fcmSenderId: 'oneclick-internet',
    fcmToken: null,
    fcmExternalId: null,
    permissionStatus: perm,
    isSubscribed: perm === 'granted',
    deviceType: params.deviceType ?? (/Android|Mobile/i.test(navigator.userAgent) ? 'Mobile' : 'Web'),
    browser: params.browser ?? navigator.userAgent.slice(0, 60),
    preferredLanguage: lang,
  });
}

export async function fetchAdminServiceAlertsDashboard(_operatorToken?: string): Promise<{
  ok: boolean;
  notices: ServiceNoticeRecord[];
  deliveryLogs: NotificationDeliveryLogRecord[];
  restorationLogs: ServiceRestorationLogRecord[];
  auditLogs: ServiceAlertAuditLogRecord[];
  acknowledgements: NoticeAcknowledgementRecord[];
  subscriptions: PushSubscriptionRecord[];
  error?: string;
}> {
  const sdkRes = await fetchAdminServiceAlertsFromFirestore();
  if (sdkRes.ok) return sdkRes;

  const restRes = await listFirestoreCollectionViaRest('notices', 200);
  if (restRes.ok) {
    const notices = restRes.docs
      .map((d) => mapRestDocToNotice(d.id, d.data))
      .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
    return {
      ok: true,
      notices,
      deliveryLogs: [],
      restorationLogs: [],
      auditLogs: [],
      acknowledgements: [],
      subscriptions: [],
    };
  }
  return { ...sdkRes, notices: readLocalNotices() };
}

export async function saveOrPublishServiceNotice(
  _operatorToken: string,
  params: {
    id?: string;
    title_en: string;
    message_en: string;
    title_mr: string;
    message_mr: string;
    category: ServiceAlertCategory;
    priority: ServiceAlertPriority;
    target_type: ServiceAlertTargetType;
    target_areas: string[];
    target_customer_ids: string[];
    start_at: string;
    estimated_restoration_at: string | null;
    expires_at: string | null;
    action: 'publish_now' | 'schedule' | 'save_draft' | 'update' | 'republish';
    send_push: boolean;
    dispatch_key?: string;
    matchedCustomersCount?: number;
    excludedMissingAreaCount?: number;
    warnings?: string[];
    affectedAreaLabel: string;
  }
): Promise<{
  ok: boolean;
  notice?: ServiceNoticeRecord;
  pushResult?: { ok: boolean; topic?: string; tokenCount?: number; tokenSuccessCount?: number; error?: string };
  warnings?: string[];
  error?: string;
}> {
  const nowIso = new Date().toISOString();
  const status: ServiceAlertStatus =
    params.action === 'save_draft'
      ? 'draft'
      : params.action === 'schedule'
        ? 'scheduled'
        : 'active';
  const docId = params.id || `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const patch: Record<string, unknown> = {
    id: docId,
    title_en: params.title_en,
    message_en: params.message_en,
    title_mr: params.title_mr,
    message_mr: params.message_mr,
    title: params.title_en,
    body: params.message_en,
    category: params.category,
    priority: params.priority,
    target_type: params.target_type,
    target_areas: params.target_areas,
    target_customer_ids: params.target_customer_ids,
    affected_area_label: params.affectedAreaLabel,
    excluded_missing_area_count: params.excludedMissingAreaCount || 0,
    status,
    is_active: status === 'active',
    active: status === 'active',
    start_at: params.start_at || nowIso,
    estimated_restoration_at: params.estimated_restoration_at,
    expires_at: params.expires_at,
    dispatch_key: params.dispatch_key || `${params.action}:${docId}:${Date.now()}`,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const sdkRes = await upsertServiceNoticeInFirestore({
    id: docId,
    patch,
    actor: 'Operator Admin',
    auditAction: `notice_${params.action}`,
  });

  const restRes = await writeFirestoreDocumentViaRest('notices', docId, patch);

  const savedNotice: ServiceNoticeRecord = sdkRes.notice || mapRestDocToNotice(docId, patch);

  if (!sdkRes.ok && !restRes.ok) {
    return {
      ok: false,
      error: restRes.error || sdkRes.error || 'Failed to save notice to Firestore.',
    };
  }

  writeLocalNotices([savedNotice, ...readLocalNotices().filter((n) => n.id !== docId)]);

  if (status === 'active') {
    const tickerPayload = {
      id: 1,
      is_active: true,
      alert_version: Math.floor(Date.now() / 1000),
      preset_type: params.category === 'Service Restored' ? 'network_restored' : 'fiber_down',
      title: 'ONECLICK INTERNET BROADBAND SERVICES',
      affected_area: params.affectedAreaLabel || 'Kalyan East (421306)',
      expected_resume_time: params.estimated_restoration_at || '',
      message_en: params.message_en,
      message_mr: params.message_mr,
      combined_message: `${params.title_en}: ${params.message_en}${params.title_mr ? ` | ${params.title_mr}: ${params.message_mr}` : ''}`,
      updated_at: nowIso,
      updated_by: 'Operator Admin',
    };
    void upsertNetworkAlertToFirestore(tickerPayload);
    void writeFirestoreDocumentViaRest('network_alerts', '1', tickerPayload);
  }

  let pushResult:
    | {
        ok: boolean;
        topic?: string;
        tokenCount?: number;
        tokenSuccessCount?: number;
        deliveryMode?: 'fcm_and_realtime' | 'firestore_realtime';
        error?: string;
      }
    | undefined;
  if (params.send_push && status === 'active') {
    const pushUrl = resolveApiUrl('/api/send-push');
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 4500) : null;
    let fcmServerDispatched = false;
    try {
      const resp = await fetch(pushUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({
          title: params.title_en,
          body: params.message_en,
          message: params.message_en,
          topic: 'all_customers',
          channelId: 'network_alerts',
          category: params.category,
          priority: params.priority,
          noticeId: docId,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (resp.ok && json.ok !== false) {
        fcmServerDispatched = true;
        pushResult = {
          ok: true,
          topic: 'all_customers',
          tokenCount: Number(json.tokenCount) || 0,
          tokenSuccessCount: Number(json.tokenSuccessCount) || 0,
          deliveryMode: 'fcm_and_realtime',
        };
      }
    } catch {
      // Optional serverless push route unavailable/offline; Firestore notices realtime listener + Android WorkManager deliver it cleanly.
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    }

    if (!fcmServerDispatched) {
      pushResult = {
        ok: true,
        topic: 'all_customers',
        deliveryMode: 'firestore_realtime',
      };
    }

    void insertNotificationDeliveryLogInFirestore({
      notice_id: docId,
      delivery_event: params.action,
      provider_status: fcmServerDispatched ? 'sent' : 'realtime_delivered',
      targeted_customers_count: params.matchedCustomersCount || 0,
      eligible_subscriptions_count: pushResult?.tokenCount || 0,
      excluded_missing_area_count: params.excludedMissingAreaCount || 0,
      error_message: null,
    });
  }

  return { ok: true, notice: savedNotice, pushResult, warnings: params.warnings };
}

export async function updateServiceNoticeLifecycle(
  _operatorToken: string,
  noticeId: string,
  action: 'pause' | 'resume' | 'close' | 'resend_push' | 'republish'
): Promise<{
  ok: boolean;
  notice?: ServiceNoticeRecord;
  appliedStatus?: string;
  error?: string;
}> {
  const sdkRes = await updateServiceNoticeLifecycleInFirestore(noticeId, action, 'Operator Admin');
  if (sdkRes.ok) {
    return {
      ...sdkRes,
      appliedStatus: sdkRes.notice?.status || (action === 'pause' ? 'paused' : action === 'close' ? 'closed' : 'active'),
    };
  }

  const nowIso = new Date().toISOString();
  const nextStatus = action === 'pause' ? 'paused' : action === 'close' ? 'closed' : 'active';
  const patch: Record<string, unknown> = {
    status: nextStatus,
    is_active: nextStatus === 'active',
    updated_at: nowIso,
  };
  const restRes = await writeFirestoreDocumentViaRest('notices', noticeId, patch);
  return restRes.ok
    ? { ok: true, appliedStatus: nextStatus }
    : { ok: false, error: restRes.error || sdkRes.error };
}

export async function publishServiceRestoredNotice(
  _operatorToken: string,
  params: {
    originalNoticeId: string;
    title_en?: string;
    message_en?: string;
    title_mr?: string;
    message_mr?: string;
    send_push?: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  const res = await publishServiceRestoredInFirestore(params, 'Operator Admin');
  if (res.ok) return { ok: true };
  const nowIso = new Date().toISOString();
  const rest = await writeFirestoreDocumentViaRest('notices', params.originalNoticeId, {
    status: 'restored',
    is_active: false,
    restored_at: nowIso,
    updated_at: nowIso,
  });
  return rest.ok ? { ok: true } : { ok: false, error: rest.error || res.error };
}

export async function turnOffWebsiteTopBanner(_operatorToken?: string): Promise<{
  ok: boolean;
  deactivatedCount: number;
  appliedStatus?: string;
  error?: string;
}> {
  const sdkRes = await turnOffAllServiceNoticesInFirestore('Operator Admin');
  if (sdkRes.ok) return { ...sdkRes, appliedStatus: 'inactive' };
  const rest = await writeFirestoreDocumentViaRest('network_alerts', '1', {
    id: 1,
    is_active: false,
    updated_at: new Date().toISOString(),
  });
  return {
    ok: rest.ok,
    deactivatedCount: 0,
    appliedStatus: rest.ok ? 'inactive' : undefined,
    error: rest.ok ? undefined : rest.error,
  };
}
