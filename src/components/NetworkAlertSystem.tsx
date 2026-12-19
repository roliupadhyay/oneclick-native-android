import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Languages,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import {
  doesNoticeAffectCustomer,
  formatAlertTimestampIST,
  getNotificationTypeDisplayLabel,
  isNoticeActiveAt,
  NoticeAcknowledgementRecord,
  ServiceAlertLanguage,
  ServiceAlertPriority,
  ServiceNoticeRecord,
} from '../../shared/serviceAlertsCore';
import { COMPANY_INFO } from '../data/ispData';
import type { CustomerAccount } from '../types/isp';
import {
  isCapacitorNativePlatform,
  triggerAndroidNetworkAlertNotification,
  triggerHapticFeedback,
} from '../utils/nativeAppBridge';
import { NETWORK_ALERT_BRAND_TITLE } from '../utils/networkAlertStore';
import {
  BrowserPushPermission,
  checkFcmOptedIn,
  getBrowserPushPermission,
  requestFcmPushPermission,
  subscribeFcmSdkChanges,
  subscribePushPermissionChanges,
} from '../utils/fcmBridge';
import {
  acknowledgeServiceNotice,
  clearCachedServiceAlertStorage,
  fetchPublicServiceAlerts,
  getActiveSubscriberKey,
  getSavedAlertLanguagePreference,
  isNoticeAcknowledgedLocallyOrInDb,
  saveAlertLanguagePreference,
  subscribePublicServiceAlerts,
  syncPushSubscriptionToBackend,
} from '../utils/serviceAlertsClient';

const PUSH_PROMPT_DISMISSED_KEY = 'oneclick_fcm_prompt_dismissed_v1';
const SEEN_LOCKSCREEN_NOTICES_KEY = 'oneclick_seen_lockscreen_notices_v1';
const SEEN_LOCKSCREEN_INIT_KEY = 'oneclick_seen_lockscreen_init_v1';

function readSeenLockScreenIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_LOCKSCREEN_NOTICES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenLockScreenIds(ids: Set<string>): void {
  try {
    const list = Array.from(ids).slice(-100);
    window.localStorage.setItem(SEEN_LOCKSCREEN_NOTICES_KEY, JSON.stringify(list));
    window.localStorage.setItem(SEEN_LOCKSCREEN_INIT_KEY, '1');
  } catch {}
}

interface NetworkAlertSystemProps {
  isOperatorPortal: boolean;
  isAppMode: boolean;
  loggedInCustomer?: CustomerAccount | null;
}

function getNoticeTheme(notice: ServiceNoticeRecord) {
  if (
    notice.category === 'Service Restored' ||
    notice.status === 'restored' ||
    notice.status === 'resolved'
  ) {
    return {
      tickerBar: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-50',
      bannerBox: 'bg-gradient-to-r from-emerald-950 via-emerald-900/95 to-teal-950 border-emerald-400/50 text-emerald-50',
      tickerTag: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
      modalBorder: 'border-emerald-400/60',
      hairline: 'from-emerald-400 via-teal-400 to-cyan-400',
      badge: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
      icon: CheckCircle2,
    };
  }
  if (notice.priority === 'Emergency') {
    return {
      tickerBar: 'bg-[#1D0711] border-rose-500/60 text-rose-50',
      bannerBox: 'bg-gradient-to-r from-[#240815] via-[#2B0C18] to-[#1A0918] border-rose-500/55 text-rose-50',
      tickerTag: 'border-rose-400/50 bg-rose-500/25 text-rose-200',
      modalBorder: 'border-rose-500/70',
      hairline: 'from-rose-500 via-orange-500 to-amber-400',
      badge: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
      icon: ShieldAlert,
    };
  }
  if (notice.priority === 'Important') {
    return {
      tickerBar: 'bg-[#0B1736] border-amber-500/55 text-white',
      bannerBox: 'bg-gradient-to-r from-[#111E42] via-[#1C2344] to-[#0B1736] border-amber-400/55 text-white',
      tickerTag: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
      modalBorder: 'border-amber-400/65',
      hairline: 'from-amber-400 via-orange-500 to-cyan-400',
      badge: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
      icon: AlertTriangle,
    };
  }
  return {
    tickerBar: 'bg-[#060D1F] border-cyan-500/45 text-slate-100',
    bannerBox: 'bg-gradient-to-r from-[#071026] via-[#0B193A] to-[#071026] border-cyan-400/50 text-slate-100',
    tickerTag: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
    modalBorder: 'border-cyan-400/55',
    hairline: 'from-cyan-400 via-blue-500 to-amber-400',
    badge: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
    icon: Wrench,
  };
}

function getNoticeDisplayStatus(notice: ServiceNoticeRecord): string {
  if (notice.category === 'Service Restored' || notice.status === 'restored') {
    return 'Service Restored';
  }
  if (notice.status === 'resolved') return 'Resolved';
  if (notice.status === 'inactive') return 'Inactive';
  if (notice.status === 'active') return 'Active';
  if (notice.status === 'closed') return 'Closed';
  if (notice.status === 'paused') return 'Paused';
  if (notice.status === 'scheduled') return 'Scheduled';
  return notice.status;
}

const GENERIC_PUSH_BODY_STUBS = new Set([
  'tap to open oneclick internet for full details.',
  'tap to view the latest fiber update.',
  'tap to view the latest fiber service notice.',
]);

function isGenericOrBlankText(value?: string | null): boolean {
  const clean = (value || '').trim();
  if (!clean) return true;
  return GENERIC_PUSH_BODY_STUBS.has(clean.toLowerCase());
}

function hasEmptyNoticeBody(notice: ServiceNoticeRecord | null): boolean {
  if (!notice) return false;
  return isGenericOrBlankText(notice.message_en) && isGenericOrBlankText(notice.message_mr);
}

export const NetworkAlertSystem: React.FC<NetworkAlertSystemProps> = ({
  isOperatorPortal,
  isAppMode,
  loggedInCustomer,
}) => {
  const [notices, setNotices] = useState<ServiceNoticeRecord[]>([]);
  const [acknowledgements, setAcknowledgements] = useState<NoticeAcknowledgementRecord[]>([]);

  const [langPref, setLangPref] = useState<ServiceAlertLanguage>(() =>
    getSavedAlertLanguagePreference()
  );
  const [selectedModalNotice, setSelectedModalNotice] = useState<ServiceNoticeRecord | null>(null);
  const [isAutoTriggeredModal, setIsAutoTriggeredModal] = useState(false);
  const [loadingModalFallback, setLoadingModalFallback] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const autoOpenedKeysRef = useRef<Set<string>>(new Set());
  const fallbackFetchedForRef = useRef<Set<string>>(new Set());

  // Firebase Cloud Messaging (FCM) Push Permission Bar state
  const [pushPermission, setPushPermission] = useState<BrowserPushPermission>(() =>
    getBrowserPushPermission()
  );
  const [pushOptedIn, setPushOptedIn] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(PUSH_PROMPT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [requestingPush, setRequestingPush] = useState(false);
  const [pushToast, setPushToast] = useState('');
  const [fallbackBarReady, setFallbackBarReady] = useState(false);

  const subscriberKey = useMemo(
    () => getActiveSubscriberKey(loggedInCustomer),
    [loggedInCustomer]
  );

  // Clear per-session auto-open tracking when active account changes (login / logout / switch user)
  useEffect(() => {
    autoOpenedKeysRef.current.clear();
    setSelectedModalNotice(null);
    setIsAutoTriggeredModal(false);
  }, [subscriberKey]);

  const lastAlertsSyncAtRef = useRef<number>(0);
  const lastPushSyncSigRef = useRef<string>('');
  const loggedInCustomerRef = useRef<CustomerAccount | null | undefined>(loggedInCustomer);
  loggedInCustomerRef.current = loggedInCustomer;
  const loggedInCustomerId = loggedInCustomer?.id || '';
  const loggedInCustomerUserId = loggedInCustomer?.userId || '';
  const loggedInCustomerAddress = loggedInCustomer?.address || '';
  const loggedInCustomerZone = loggedInCustomer?.zone || '';

  const dispatchLockScreenNotificationsForNewNotices = useCallback(
    (incomingNotices: ServiceNoticeRecord[]) => {
      if (!Array.isArray(incomingNotices) || incomingNotices.length === 0) return;
      const nowMs = Date.now();
      const activeForUser = incomingNotices.filter(
        (n) => isNoticeActiveAt(n, nowMs) && doesNoticeAffectCustomer(n, loggedInCustomerRef.current)
      );
      if (activeForUser.length === 0) return;

      const seen = readSeenLockScreenIds();
      let initialized = false;
      try {
        initialized = localStorage.getItem(SEEN_LOCKSCREEN_INIT_KEY) === '1';
      } catch {}

      let dirty = false;
      for (const n of activeForUser) {
        if (!n.id || seen.has(n.id)) continue;
        const createdMs = Date.parse(n.created_at || n.start_at || '') || 0;
        const isRecentWithin12h = createdMs > 0 && nowMs - createdMs <= 12 * 3600 * 1000;
        if (initialized || isRecentWithin12h) {
          triggerAndroidNetworkAlertNotification({
            id: n.id,
            title: n.title_en || 'OneClick Network Alert',
            body: n.message_en || '',
            isEmergency: n.priority === 'Emergency',
          });
        }
        seen.add(n.id);
        dirty = true;
      }
      if (dirty || !initialized) {
        writeSeenLockScreenIds(seen);
      }
    },
    []
  );

  // Sync notifications and acknowledgements directly from Firestore `notices`
  const syncAlertsNow = useCallback(
    async (force = false) => {
      const now = Date.now();
      const minGap = isCapacitorNativePlatform() ? 15_000 : 20_000;
      if (!force && lastAlertsSyncAtRef.current > 0 && now - lastAlertsSyncAtRef.current < minGap) {
        return;
      }
      lastAlertsSyncAtRef.current = now;
      const publicRes = await fetchPublicServiceAlerts(loggedInCustomerRef.current);
      const nextNotices = Array.isArray(publicRes.notices) ? publicRes.notices : [];
      setNotices(nextNotices);
      dispatchLockScreenNotificationsForNewNotices(nextNotices);
      setAcknowledgements(
        Array.isArray(publicRes.acknowledgements) ? publicRes.acknowledgements : []
      );
      const nowMs = Date.now();
      if (!nextNotices.some((n) => isNoticeActiveAt(n, nowMs))) {
        clearCachedServiceAlertStorage(false);
      }
      setLangPref(getSavedAlertLanguagePreference());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loggedInCustomerId, loggedInCustomerUserId, dispatchLockScreenNotificationsForNewNotices]
  );

  useEffect(() => {
    void syncAlertsNow(true);
    const publicStatuses = new Set(['active', 'restored', 'resolved', 'closed']);
    const unsub = subscribePublicServiceAlerts((liveNotices) => {
      if (Array.isArray(liveNotices)) {
        const filtered = liveNotices.filter((n) => publicStatuses.has(n.status));
        setNotices(filtered);
        dispatchLockScreenNotificationsForNewNotices(filtered);
        const nowMs = Date.now();
        if (!filtered.some((n) => isNoticeActiveAt(n, nowMs))) {
          clearCachedServiceAlertStorage(false);
        }
        setLangPref(getSavedAlertLanguagePreference());
        return;
      }
      void syncAlertsNow(false);
    });
    const handleNetworkAlertTurnOff = (ev: Event) => {
      const detail = (ev as CustomEvent<{ is_active?: boolean }>).detail;
      if (detail && detail.is_active === false) {
        setNotices((prev) =>
          prev.map((n) => (n.status === 'active' ? { ...n, status: 'inactive' } : n))
        );
        setSelectedModalNotice(null);
        setIsAutoTriggeredModal(false);
      }
      void syncAlertsNow(true);
    };
    window.addEventListener('oneclick:network-alert-updated', handleNetworkAlertTurnOff);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncAlertsNow(false);
      }
    };
    const handleFocus = () => {
      void syncAlertsNow(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const pollMs = isCapacitorNativePlatform() ? 25_000 : 120_000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncAlertsNow(true);
      }
    }, pollMs);
    window.addEventListener('focus', handleFocus);
    return () => {
      unsub();
      window.removeEventListener('oneclick:network-alert-updated', handleNetworkAlertTurnOff);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [syncAlertsNow, dispatchLockScreenNotificationsForNewNotices]);

  // Sync FCM subscriber identity, area/PIN metadata, and Firestore push_subscriptions (deduped)
  useEffect(() => {
    if (isOperatorPortal) return;
    const sig = `${loggedInCustomerUserId}|${loggedInCustomerAddress}|${loggedInCustomerZone}|${langPref}`;
    if (lastPushSyncSigRef.current === sig) return;
    lastPushSyncSigRef.current = sig;
    void syncPushSubscriptionToBackend({
      customer: loggedInCustomerRef.current,
      preferredLanguage: langPref,
    });
  }, [
    loggedInCustomerUserId,
    loggedInCustomerAddress,
    loggedInCustomerZone,
    langPref,
    isOperatorPortal,
  ]);

  // Listen to FCM / browser permission changes
  useEffect(() => {
    let cancelled = false;
    const syncPerm = (shouldSyncBackend = false) => {
      if (cancelled) return;
      const currentPerm = getBrowserPushPermission();
      setPushPermission(currentPerm);
      if (currentPerm === 'granted') {
        void checkFcmOptedIn().then((opted) => {
          if (!cancelled) setPushOptedIn(opted);
        });
      } else {
        setPushOptedIn(false);
      }
      if (shouldSyncBackend && !isOperatorPortal) {
        void syncPushSubscriptionToBackend({
          customer: loggedInCustomerRef.current,
          preferredLanguage: getSavedAlertLanguagePreference(),
        });
      }
    };
    syncPerm(false);
    const unsub = subscribePushPermissionChanges(() => syncPerm(true));
    const unsubSdk = subscribeFcmSdkChanges(() => syncPerm(false));
    const delayTimer = window.setTimeout(() => {
      if (!cancelled) setFallbackBarReady(true);
    }, 5500);
    return () => {
      cancelled = true;
      unsub();
      unsubSdk();
      window.clearTimeout(delayTimer);
    };
  }, [loggedInCustomerUserId, isOperatorPortal]);

  // Active notices targeted specifically at the current customer (or all_customers for guests)
  const customerTargetedNotices = useMemo(() => {
    const nowMs = Date.now();
    const priorityOrder: Record<ServiceAlertPriority, number> = {
      Emergency: 0,
      Important: 1,
      Normal: 2,
    };
    return notices
      .filter((n) => isNoticeActiveAt(n, nowMs) && doesNoticeAffectCustomer(n, loggedInCustomer))
      .sort((a, b) => {
        const pDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
        if (pDiff !== 0) return pDiff;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      });
  }, [notices, loggedInCustomer]);

  // Active notices shown in the Website Home Page / Top Banner:
  // - Logged-in customers see active notices matching their area/PIN/userId.
  // - Public website visitors (not logged in) see all active notices with clear Affected Area / PIN labels.
  const homeBannerNotices = useMemo(() => {
    if (loggedInCustomer) return customerTargetedNotices;
    const nowMs = Date.now();
    const priorityOrder: Record<ServiceAlertPriority, number> = {
      Emergency: 0,
      Important: 1,
      Normal: 2,
    };
    return notices
      .filter((n) => isNoticeActiveAt(n, nowMs))
      .sort((a, b) => {
        const pDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
        if (pDiff !== 0) return pDiff;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      });
  }, [notices, loggedInCustomer, customerTargetedNotices]);

  useEffect(() => {
    if (activeBannerIdx >= homeBannerNotices.length && homeBannerNotices.length > 0) {
      setActiveBannerIdx(0);
    }
  }, [activeBannerIdx, homeBannerNotices.length]);

  // Auto-open Full-Screen Customer Alert:
  // - When a customer is logged in: opens for ANY unacknowledged active outage/maintenance/slow-internet notice matching their area/PIN/ID.
  // - When guest: opens only for unacknowledged Emergency/Important all_customers alerts (never area-specific alerts).
  useEffect(() => {
    if (isOperatorPortal) {
      setSelectedModalNotice(null);
      return;
    }

    // If modal is auto-showing an outage that was closed, paused, expired, or replaced, dismiss/update cleanly
    if (selectedModalNotice && isAutoTriggeredModal) {
      const latestMatch = customerTargetedNotices.find(
        (n) => n.id === selectedModalNotice.id && n.start_at === selectedModalNotice.start_at
      );
      if (!latestMatch) {
        setSelectedModalNotice(null);
        setIsAutoTriggeredModal(false);
      }
    }

    const triggerCandidate = customerTargetedNotices.find((n) => {
      if (n.category === 'Service Restored' || n.status === 'restored') return false;
      if (!loggedInCustomer && n.priority === 'Normal') return false;
      const versionKey = `${n.id}:${n.start_at || ''}`;
      if (autoOpenedKeysRef.current.has(versionKey)) return false;
      return !isNoticeAcknowledgedLocallyOrInDb(
        n.id,
        subscriberKey,
        acknowledgements,
        loggedInCustomer?.userId,
        n.start_at
      );
    });

    if (triggerCandidate && !selectedModalNotice) {
      autoOpenedKeysRef.current.add(`${triggerCandidate.id}:${triggerCandidate.start_at || ''}`);
      setIsAutoTriggeredModal(true);
      setSelectedModalNotice(triggerCandidate);
    }
  }, [
    customerTargetedNotices,
    acknowledgements,
    subscriberKey,
    loggedInCustomer,
    isOperatorPortal,
    selectedModalNotice,
    isAutoTriggeredModal,
  ]);

  // Listen for native Android push notification taps ('oneclick:open-alert')
  useEffect(() => {
    if (isOperatorPortal) return;
    const handleOpenAlertFromPush = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        noticeId?: string;
        title?: string;
        body?: string;
        isEmergency?: boolean;
      }>).detail;
      const incomingId = (detail?.noticeId || '').trim();
      const incomingTitle = (detail?.title || '').trim();
      const incomingBody = (detail?.body || '').trim();
      const isEmergency = Boolean(detail?.isEmergency);

      setIsAutoTriggeredModal(false);

      const existing = incomingId
        ? notices.find((n) => n.id === incomingId)
        : undefined;
      if (existing && !hasEmptyNoticeBody(existing)) {
        setSelectedModalNotice(existing);
        return;
      }

      const nowIso = new Date().toISOString();
      const synthetic: ServiceNoticeRecord = {
        id: incomingId || `push_fallback_${Date.now()}`,
        title_en: incomingTitle || 'OneClick Internet Update',
        message_en: isGenericOrBlankText(incomingBody) ? '' : incomingBody,
        title_mr: '',
        message_mr: '',
        category: isEmergency ? 'Fiber Cut / Outage' : 'Other Technical Issues',
        priority: isEmergency ? 'Emergency' : 'Important',
        target_type: 'all_customers',
        target_areas: [],
        target_customer_ids: [],
        affected_area_label: 'Kalyan East • 421306',
        status: 'active',
        start_at: nowIso,
        estimated_restoration_at: null,
        expires_at: null,
        created_at: nowIso,
      };
      setSelectedModalNotice(synthetic);
    };

    window.addEventListener('oneclick:open-alert', handleOpenAlertFromPush);
    return () => window.removeEventListener('oneclick:open-alert', handleOpenAlertFromPush);
  }, [isOperatorPortal, notices]);

  // Auto-fetch latest active notice from Firestore (default) DB if a push/alert payload has blank details
  useEffect(() => {
    if (!selectedModalNotice || isOperatorPortal) return;
    if (!hasEmptyNoticeBody(selectedModalNotice)) return;
    if (fallbackFetchedForRef.current.has(selectedModalNotice.id)) return;

    fallbackFetchedForRef.current.add(selectedModalNotice.id);
    let cancelled = false;
    setLoadingModalFallback(true);

    void fetchPublicServiceAlerts(loggedInCustomerRef.current)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.notices) ? res.notices : [];
        if (list.length === 0) return;

        const nowMs = Date.now();
        const sortedActive = list
          .filter((n) => isNoticeActiveAt(n, nowMs))
          .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));

        const matchedById = list.find((n) => n.id === selectedModalNotice.id);
        const bestMatch =
          (matchedById && !hasEmptyNoticeBody(matchedById) ? matchedById : null) ||
          sortedActive.find((n) => !hasEmptyNoticeBody(n)) ||
          list.find((n) => !hasEmptyNoticeBody(n)) ||
          sortedActive[0] ||
          list[0];

        if (bestMatch) {
          setNotices((prev) => (prev.length > 0 ? prev : list));
          setSelectedModalNotice((prev) => {
            if (!prev || prev.id !== selectedModalNotice.id) return prev;
            return {
              ...bestMatch,
              title_en: bestMatch.title_en?.trim() || prev.title_en || 'OneClick Internet Update',
              message_en: bestMatch.message_en?.trim() || prev.message_en || '',
              title_mr: bestMatch.title_mr?.trim() || prev.title_mr || '',
              message_mr: bestMatch.message_mr?.trim() || prev.message_mr || '',
              affected_area_label:
                bestMatch.affected_area_label?.trim() ||
                prev.affected_area_label ||
                'Kalyan East • 421306',
            };
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingModalFallback(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedModalNotice, isOperatorPortal]);

  const handleAcknowledge = async (notice: ServiceNoticeRecord) => {
    if (acknowledgingId) return;
    triggerHapticFeedback(10);
    autoOpenedKeysRef.current.add(`${notice.id}:${notice.start_at || ''}`);
    setSelectedModalNotice(null);
    setIsAutoTriggeredModal(false);
    setLoadingModalFallback(false);
    if (notice.id.startsWith('push_fallback_')) return;
    setAcknowledgingId(notice.id);
    try {
      await acknowledgeServiceNotice({
        noticeId: notice.id,
        customer: loggedInCustomer,
        languageViewed: langPref,
      });
      await syncAlertsNow();
    } finally {
      setAcknowledgingId(null);
    }
  };

  const handleCloseModal = (notice: ServiceNoticeRecord) => {
    if (notice.id.startsWith('push_fallback_')) {
      setSelectedModalNotice(null);
      setIsAutoTriggeredModal(false);
      setLoadingModalFallback(false);
      return;
    }
    const alreadyAcked = isNoticeAcknowledgedLocallyOrInDb(
      notice.id,
      subscriberKey,
      acknowledgements,
      loggedInCustomer?.userId,
      notice.start_at
    );
    if (!alreadyAcked) {
      void handleAcknowledge(notice);
      return;
    }
    setSelectedModalNotice(null);
    setIsAutoTriggeredModal(false);
    setLoadingModalFallback(false);
  };

  const handleChangeLanguage = (nextLang: ServiceAlertLanguage) => {
    setLangPref(nextLang);
    saveAlertLanguagePreference(nextLang);
  };

  const handleAllowAlerts = async () => {
    if (requestingPush) return;
    triggerHapticFeedback(12);
    setRequestingPush(true);
    try {
      const result = await requestFcmPushPermission();
      setPushPermission(result.permission);
      setPushOptedIn(result.optedIn);

      await syncPushSubscriptionToBackend({
        customer: loggedInCustomer,
        preferredLanguage: langPref,
      });

      if (result.permission === 'granted' || result.optedIn) {
        setPromptDismissed(true);
        try {
          window.localStorage.setItem(PUSH_PROMPT_DISMISSED_KEY, '1');
        } catch {
          // ignore
        }
        setPushToast(
          'Alerts Enabled! You will receive live OneClick service & restoration updates.'
        );
        window.setTimeout(() => setPushToast(''), 4500);
      } else if (result.permission === 'denied') {
        setPromptDismissed(true);
        try {
          window.localStorage.setItem(PUSH_PROMPT_DISMISSED_KEY, '1');
        } catch {
          // ignore
        }
      }
    } finally {
      setRequestingPush(false);
    }
  };

  const handleDismissPrompt = () => {
    triggerHapticFeedback(8);
    setPromptDismissed(true);
    try {
      window.localStorage.setItem(PUSH_PROMPT_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

  if (isOperatorPortal) return null;

  const primaryBannerNotice = homeBannerNotices[activeBannerIdx] || homeBannerNotices[0];
  const primaryTheme = primaryBannerNotice ? getNoticeTheme(primaryBannerNotice) : null;
  const PrimaryIcon = primaryTheme?.icon || BellRing;

  const showPermissionBar =
    fallbackBarReady &&
    !promptDismissed &&
    !pushOptedIn &&
    pushPermission === 'default';

  const modalTheme = selectedModalNotice ? getNoticeTheme(selectedModalNotice) : null;
  const ModalIcon = modalTheme?.icon || AlertTriangle;
  const isModalAcknowledged = selectedModalNotice
    ? isNoticeAcknowledgedLocallyOrInDb(
        selectedModalNotice.id,
        subscriberKey,
        acknowledgements,
        loggedInCustomer?.userId,
        selectedModalNotice.start_at
      )
    : false;

  return (
    <>
      {/* 1. WEBSITE HOME PAGE & PORTAL ACTIVE NOTIFICATION BANNER + SCROLLING TICKER */}
      {homeBannerNotices.length > 0 && primaryTheme && primaryBannerNotice && (
        <div
          role="region"
          aria-label="Active Service Notification Banner"
          className={`w-full border-b ${primaryTheme.bannerBox} px-3 sm:px-6 py-2.5 pl-safe pr-safe no-print`}
        >
          <div className="mx-auto max-w-6xl space-y-2">
            {/* Primary Clear Banner Strip */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 ${primaryTheme.tickerTag}`}
                >
                  <PrimaryIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0 space-y-0.5 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                    <span className={`rounded border px-1.5 py-0.5 ${primaryTheme.tickerTag}`}>
                      {getNotificationTypeDisplayLabel(primaryBannerNotice.category)}
                    </span>
                    <span className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-white">
                      {getNoticeDisplayStatus(primaryBannerNotice)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-200">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {primaryBannerNotice.affected_area_label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-300 font-medium normal-case">
                      <Clock className="h-3 w-3 text-cyan-300 shrink-0" />
                      {formatAlertTimestampIST(primaryBannerNotice.start_at)}
                      {primaryBannerNotice.expires_at
                        ? ` → Ends ${formatAlertTimestampIST(primaryBannerNotice.expires_at)}`
                        : primaryBannerNotice.estimated_restoration_at
                          ? ` · ETR ${formatAlertTimestampIST(primaryBannerNotice.estimated_restoration_at)}`
                          : ''}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                    {langPref === 'mr'
                      ? primaryBannerNotice.title_mr
                      : primaryBannerNotice.title_en}
                    {langPref === 'both' && primaryBannerNotice.title_mr
                      ? ` · ${primaryBannerNotice.title_mr}`
                      : ''}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-200 line-clamp-2 leading-relaxed">
                    {langPref === 'mr'
                      ? primaryBannerNotice.message_mr
                      : langPref === 'en'
                        ? primaryBannerNotice.message_en
                        : `${primaryBannerNotice.message_en} | ${primaryBannerNotice.message_mr}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                {homeBannerNotices.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveBannerIdx((idx) => (idx + 1) % homeBannerNotices.length)
                    }
                    className="min-h-[32px] rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer tabular-nums"
                  >
                    Alert {activeBannerIdx + 1}/{homeBannerNotices.length} · Next
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticFeedback(8);
                    setIsAutoTriggeredModal(false);
                    setSelectedModalNotice(primaryBannerNotice);
                  }}
                  className="min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 hover:bg-white/25 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>View Details</span>
                </button>
              </div>
            </div>

            {/* Live Bilingual Scrolling Top Ticker (shown for 1 or more active Firestore notices) */}
            {homeBannerNotices.length > 0 && (
              <div className={`border-t border-white/10 pt-1.5 flex items-center gap-2 ${primaryTheme.tickerBar} bg-transparent border-b-0`}>
                <span className="shrink-0 rounded border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                  LIVE
                </span>
                <div className="oneclick-ticker-viewport overflow-hidden flex-1 min-w-0">
                  <div className="oneclick-ticker-track items-center gap-8">
                    {[...homeBannerNotices, ...homeBannerNotices].map((item, idx) => {
                      const textEn = `${item.title_en}${item.message_en ? ` — ${item.message_en}` : ''}`;
                      const textMr = item.title_mr || item.message_mr
                        ? `${item.title_mr}${item.message_mr ? ` — ${item.message_mr}` : ''}`
                        : '';
                      const displayLine =
                        langPref === 'en'
                          ? textEn
                          : langPref === 'mr'
                            ? textMr || textEn
                            : textMr
                              ? `${textEn}  |  ${textMr}`
                              : textEn;
                      return (
                        <button
                          key={`${item.id}-${idx}`}
                          type="button"
                          onClick={() => {
                            triggerHapticFeedback(8);
                            setIsAutoTriggeredModal(false);
                            setSelectedModalNotice(item);
                          }}
                          className="inline-flex items-center gap-2 text-[11px] font-medium text-left hover:underline focus:outline-none focus:underline cursor-pointer whitespace-nowrap"
                        >
                          <span className="font-extrabold uppercase tracking-wider text-amber-300">
                            [{getNotificationTypeDisplayLabel(item.category)} · {item.affected_area_label}]
                          </span>
                          <span>{displayLine}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. FIREBASE CLOUD MESSAGING (FCM) PERMISSION BAR */}
      {showPermissionBar && (
        <div
          role="region"
          aria-label="Enable Network Alerts"
          className="w-full bg-[#060D1F] border-b border-cyan-500/30 text-white px-3 sm:px-6 py-2.5 pl-safe pr-safe no-print"
        >
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 shrink-0">
                <Bell className="h-4 w-4 text-amber-300" />
              </div>
              <p className="text-xs sm:text-[13px] font-semibold text-slate-100 leading-snug">
                Enable real-time outage &amp; restoration alerts from{' '}
                <strong className="text-amber-300">{NETWORK_ALERT_BRAND_TITLE}</strong>
                {isAppMode ? ' (Device Push Alerts)' : ''}
              </p>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => void handleAllowAlerts()}
                disabled={requestingPush}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3.5 py-1.5 text-xs font-bold text-white shadow-md cursor-pointer disabled:opacity-60"
              >
                <BellRing className="h-3.5 w-3.5" />
                <span>{requestingPush ? 'Enabling...' : 'Allow Alerts'}</span>
              </button>
              <button
                type="button"
                onClick={handleDismissPrompt}
                className="min-h-[34px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Toast */}
      {pushToast && (
        <div
          role="status"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 z-[85] max-w-sm rounded-2xl border border-emerald-400/50 bg-[#060D1F]/95 px-4 py-3 text-xs font-semibold text-emerald-100 shadow-2xl backdrop-blur-xl flex items-center gap-2.5 no-print"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{pushToast}</span>
        </div>
      )}

      {/* 3. FULL-SCREEN CUSTOMER SERVICE ALERT OVERLAY (WebView-safe non-collapsing block card) */}
      {selectedModalNotice && modalTheme && (() => {
        const isRestoredNotice =
          selectedModalNotice.category === 'Service Restored' ||
          selectedModalNotice.status === 'restored';
        const isUrgentNotice =
          !isRestoredNotice &&
          (selectedModalNotice.priority === 'Emergency' ||
            selectedModalNotice.priority === 'Important' ||
            selectedModalNotice.category.toLowerCase().includes('outage') ||
            selectedModalNotice.category.toLowerCase().includes('cut'));
        const topBadgeLabel = isUrgentNotice
          ? '🔔 LIVE SERVICE ALERT'
          : '📢 ONECLICK NOTICE';
        const safeTitleEn = selectedModalNotice.title_en?.trim() || '';
        const safeTitleMr = selectedModalNotice.title_mr?.trim() || '';
        const safeMsgEn = isGenericOrBlankText(selectedModalNotice.message_en)
          ? ''
          : selectedModalNotice.message_en.trim();
        const safeMsgMr = isGenericOrBlankText(selectedModalNotice.message_mr)
          ? ''
          : selectedModalNotice.message_mr.trim();
        const resolvedHeadline =
          langPref === 'mr'
            ? safeTitleMr || safeTitleEn || 'OneClick Internet Update'
            : safeTitleEn || safeTitleMr || 'OneClick Internet Update';
        const showEnglishBlock = Boolean(safeMsgEn) && (langPref !== 'mr' || !safeMsgMr);
        const showMarathiBlock = Boolean(safeMsgMr) && (langPref !== 'en' || !safeMsgEn);
        const showEmptyFallbackBlock = !showEnglishBlock && !showMarathiBlock;
        const areaText =
          selectedModalNotice.affected_area_label?.trim() || 'Kalyan East • 421306';
        const displayTime = formatAlertTimestampIST(
          selectedModalNotice.start_at || selectedModalNotice.created_at
        );
        const targetTimeLabel = isRestoredNotice
          ? 'Restored At'
          : selectedModalNotice.expires_at
            ? 'Scheduled End'
            : 'Est. Restoration';
        const targetTimeValue = isRestoredNotice
          ? formatAlertTimestampIST(
              selectedModalNotice.restored_at || selectedModalNotice.start_at
            )
          : selectedModalNotice.expires_at
            ? formatAlertTimestampIST(selectedModalNotice.expires_at)
            : selectedModalNotice.estimated_restoration_at
              ? formatAlertTimestampIST(selectedModalNotice.estimated_restoration_at)
              : 'Until Resolved';

        return (
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-[#020612]/80 backdrop-blur-sm p-4 overflow-y-auto no-print"
            role="dialog"
            aria-modal="true"
            aria-labelledby="service-alert-modal-title"
            onClick={() => handleCloseModal(selectedModalNotice)}
          >
            <div
              className={`relative block w-full max-w-md min-h-[220px] h-auto max-h-[85vh] overflow-y-auto rounded-2xl border ${
                isRestoredNotice ? 'border-emerald-400/50' : 'border-amber-500/40'
              } bg-[#0F172A] p-5 text-white shadow-2xl space-y-3.5`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Gradient Accent Bar */}
              <div
                aria-hidden="true"
                className={`h-1 w-full rounded-full bg-gradient-to-r ${modalTheme.hairline}`}
              />

              {/* Header Row: Badge + Accessible Close Button */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${modalTheme.badge}`}
                >
                  <span>{topBadgeLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCloseModal(selectedModalNotice)}
                  aria-label="Close service alert"
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center shrink-0 border border-slate-600/80 bg-slate-800 text-slate-200 hover:border-amber-400/60 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Status Meta + Language Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-100">
                    <ModalIcon className="h-3 w-3 shrink-0" />
                    <span>{getNotificationTypeDisplayLabel(selectedModalNotice.category)}</span>
                  </span>
                  <span className="inline-flex items-center rounded-md border border-white/15 bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    {getNoticeDisplayStatus(selectedModalNotice)}
                  </span>
                </div>

                {(safeMsgEn || safeMsgMr) && (
                  <div
                    className="inline-flex items-center rounded-lg border border-slate-700 bg-[#060D1F] p-0.5 text-[10px] font-bold shrink-0"
                    role="group"
                    aria-label="Alert display language"
                  >
                    {(
                      [
                        { id: 'both', label: 'EN + मराठी' },
                        { id: 'en', label: 'EN' },
                        { id: 'mr', label: 'मराठी' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChangeLanguage(opt.id)}
                        className={`min-h-[30px] px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          langPref === opt.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Bold Alert Title */}
              <h2
                id="service-alert-modal-title"
                className="font-display text-lg font-extrabold tracking-tight text-white leading-snug"
              >
                {resolvedHeadline}
              </h2>

              {/* Readable Message Body (Always Guaranteed Visible) */}
              <div className="space-y-2.5">
                {showEnglishBlock && (
                  <div className="rounded-xl border border-cyan-500/35 bg-[#070E24] p-3.5 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <Languages className="h-3 w-3 shrink-0" />
                      <span>English Notice</span>
                    </p>
                    {safeTitleEn && safeTitleEn !== resolvedHeadline && (
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {safeTitleEn}
                      </h3>
                    )}
                    <p className="whitespace-pre-line text-slate-200 text-sm leading-relaxed">
                      {safeMsgEn}
                    </p>
                  </div>
                )}

                {showMarathiBlock && (
                  <div className="rounded-xl border border-amber-400/40 bg-[#070E24] p-3.5 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <BellRing className="h-3 w-3 shrink-0" />
                      <span>मराठी सूचना (Marathi)</span>
                    </p>
                    {safeTitleMr && safeTitleMr !== resolvedHeadline && (
                      <h3 className="text-sm font-bold text-amber-200 leading-snug">
                        {safeTitleMr}
                      </h3>
                    )}
                    <p className="whitespace-pre-line text-slate-200 text-sm leading-relaxed">
                      {safeMsgMr}
                    </p>
                  </div>
                )}

                {showEmptyFallbackBlock && (
                  <div className="rounded-xl border border-slate-700 bg-[#070E24] p-3.5">
                    <p className="whitespace-pre-line text-slate-200 text-sm leading-relaxed">
                      {loadingModalFallback
                        ? 'Loading latest alert details for Kalyan East • 421306...'
                        : 'Live update received from OneClick Internet Broadband Services.\nKalyan East • 421306 network team is monitoring your line. Tap Acknowledge / Close to dismiss or contact support below.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Compact Area & Timestamp Strip */}
              <div className="rounded-xl border border-slate-700/80 bg-[#060D1F] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-400 font-semibold shrink-0">
                    <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>Area</span>
                  </span>
                  <span className="font-bold text-white text-right break-words">
                    {areaText}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-400 font-semibold shrink-0">
                    <CalendarClock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>Published</span>
                  </span>
                  <span className="font-semibold text-slate-100 text-right tabular-nums">
                    {displayTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-400 font-semibold shrink-0">
                    <Clock className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>{targetTimeLabel}</span>
                  </span>
                  <span className="font-semibold text-cyan-200 text-right tabular-nums">
                    {targetTimeValue}
                  </span>
                </div>
                <p className="pt-1 border-t border-slate-800 text-[11px] font-medium text-slate-400 text-center">
                  Kalyan East • 421306
                </p>
              </div>

              {/* Quick Support Actions */}
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${COMPANY_INFO.supportPhone.replace(/\s+/g, '')}`}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#060D1F] hover:border-cyan-400/60 hover:bg-[#0D1A38] px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
                >
                  <Phone className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">{COMPANY_INFO.supportPhone}</span>
                </a>
                <a
                  href={`https://wa.me/917208749934?text=${encodeURIComponent(
                    `Hello ONECLICK INTERNET BROADBAND SERVICES, checking status for ${areaText}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] px-3 py-2 text-xs font-bold text-white transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              </div>

              {/* Prominent Full-Width Acknowledge / Close Button */}
              <button
                type="button"
                disabled={acknowledgingId === selectedModalNotice.id}
                onClick={() => handleCloseModal(selectedModalNotice)}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 active:scale-[0.99] px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {isModalAcknowledged || selectedModalNotice.id.startsWith('push_fallback_')
                    ? 'Acknowledge / Close'
                    : acknowledgingId === selectedModalNotice.id
                      ? 'Closing...'
                      : 'Acknowledge / Close'}
                </span>
              </button>
            </div>
          </div>
        );
      })()}
    </>
  );
};
