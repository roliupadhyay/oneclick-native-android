import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  FileText,
  Languages,
  Loader2,
  MapPin,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  BILINGUAL_CATEGORY_TEMPLATES,
  buildPresetBilingualTemplate,
  computeReportsSummary,
  extractAvailableAreas,
  extractAvailablePincodes,
  formatAlertTimestampIST,
  getNotificationTypeDisplayLabel,
  NotificationDeliveryLogRecord,
  NoticeAcknowledgementRecord,
  normalizeTargetToken,
  PushSubscriptionRecord,
  resolveCustomerArea,
  resolveCustomerAreaWithPincode,
  resolveTargetAudience,
  SERVICE_ALERT_CATEGORIES,
  SERVICE_ALERT_PRIORITIES,
  SERVICE_NOTIFICATION_TYPE_PRESETS,
  ServiceAlertAuditLogRecord,
  ServiceAlertCategory,
  ServiceAlertPriority,
  ServiceAlertStatus,
  ServiceAlertTargetType,
  ServiceNoticeRecord,
  ServiceNotificationTypePresetId,
  ServiceRestorationLogRecord,
} from '../../../shared/serviceAlertsCore';
import type { CustomerAccount } from '../../types/isp';
import { NETWORK_ALERT_BRAND_TITLE } from '../../utils/networkAlertStore';
import { sanitizeFreeText } from '../../utils/securitySanitizer';
import {
  fetchAdminServiceAlertsDashboard,
  publishServiceRestoredNotice,
  saveOrPublishServiceNotice,
  subscribePublicServiceAlerts,
  turnOffWebsiteTopBanner,
  updateServiceNoticeLifecycle,
} from '../../utils/serviceAlertsClient';

interface AdminNetworkAlertTabProps {
  operatorToken: string;
  customers?: CustomerAccount[];
}

type AdminSubTab = 'composer' | 'notices' | 'reports';

function toLocalDateTimeInputValue(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '';
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function fromLocalDateTimeInputValue(val: string): string | null {
  if (!val || !val.trim()) return null;
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}

function getStatusBadgeClasses(status: ServiceAlertStatus): string {
  switch (status) {
    case 'active':
      return 'border-amber-500/50 bg-amber-500/15 text-amber-300';
    case 'scheduled':
      return 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300';
    case 'paused':
      return 'border-slate-500/60 bg-slate-700/40 text-slate-200';
    case 'restored':
    case 'resolved':
      return 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300';
    case 'inactive':
    case 'closed':
      return 'border-slate-600 bg-slate-800/70 text-slate-400';
    default:
      return 'border-slate-600 bg-slate-800/50 text-slate-300';
  }
}

function getPriorityBadgeClasses(priority: ServiceAlertPriority): string {
  switch (priority) {
    case 'Emergency':
      return 'border-rose-500/50 bg-rose-500/20 text-rose-200';
    case 'Important':
      return 'border-amber-500/50 bg-amber-500/20 text-amber-200';
    default:
      return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200';
  }
}

function getProviderStatusBadge(log: NotificationDeliveryLogRecord): {
  label: string;
  classes: string;
} {
  switch (log.provider_status) {
    case 'sent':
      return {
        label: 'FCM Push + Firestore Live',
        classes: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
      };
    case 'failed':
      return {
        label: 'Ticker Live (Push Pending)',
        classes: 'border-amber-500/45 bg-amber-500/15 text-amber-300',
      };
    case 'skipped_no_subscribers':
      return {
        label: 'Live in Ticker',
        classes: 'border-cyan-500/45 bg-cyan-500/15 text-cyan-300',
      };
    default:
      return {
        label: 'Recorded',
        classes: 'border-slate-500/45 bg-slate-700/30 text-slate-300',
      };
  }
}

export const AdminNetworkAlertTab: React.FC<AdminNetworkAlertTabProps> = ({
  operatorToken,
  customers: rawCustomers = [],
}) => {
  const customers = useMemo(
    () => (Array.isArray(rawCustomers) ? rawCustomers.filter(Boolean) : []),
    [rawCustomers]
  );
  const [subTab, setSubTab] = useState<AdminSubTab>('composer');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Dashboard state synced directly from Firebase Firestore (`notices` collection)
  const [notices, setNotices] = useState<ServiceNoticeRecord[]>([]);
  const [deliveryLogs, setDeliveryLogs] = useState<NotificationDeliveryLogRecord[]>([]);
  const [restorationLogs, setRestorationLogs] = useState<ServiceRestorationLogRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<ServiceAlertAuditLogRecord[]>([]);
  const [acknowledgements, setAcknowledgements] = useState<NoticeAcknowledgementRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<PushSubscriptionRecord[]>([]);

  // Composer State
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<ServiceNotificationTypePresetId | ''>('Fiber Cut');
  const [category, setCategory] = useState<ServiceAlertCategory>('Fiber Cable Cut');
  const [priority, setPriority] = useState<ServiceAlertPriority>('Emergency');
  const [titleEn, setTitleEn] = useState(() =>
    BILINGUAL_CATEGORY_TEMPLATES['Fiber Cable Cut'].titleEn('All Service Areas')
  );
  const [messageEn, setMessageEn] = useState(() =>
    BILINGUAL_CATEGORY_TEMPLATES['Fiber Cable Cut'].messageEn('All Service Areas', '')
  );
  const [titleMr, setTitleMr] = useState(() =>
    BILINGUAL_CATEGORY_TEMPLATES['Fiber Cable Cut'].titleMr('All Service Areas')
  );
  const [messageMr, setMessageMr] = useState(() =>
    BILINGUAL_CATEGORY_TEMPLATES['Fiber Cable Cut'].messageMr('All Service Areas', '')
  );
  const [targetType, setTargetType] = useState<ServiceAlertTargetType>('all_customers');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [customAreaPinInput, setCustomAreaPinInput] = useState('');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [startAtLocal, setStartAtLocal] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [etrAtLocal, setEtrAtLocal] = useState('');
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [sendPushOnSave, setSendPushOnSave] = useState(true);
  const [savingNotice, setSavingNotice] = useState(false);
  const [lifecycleBusyId, setLifecycleBusyId] = useState<string | null>(null);
  const [turningOffBanner, setTurningOffBanner] = useState(false);

  // Notice list filters
  const [filterStatus, setFilterStatus] = useState<'all' | ServiceAlertStatus>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | ServiceAlertCategory>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | ServiceAlertPriority>('all');
  const [noticeSearch, setNoticeSearch] = useState('');

  // Reports filters
  const [reportCategory, setReportCategory] = useState<'all' | ServiceAlertCategory>('all');
  const [reportDateFrom, setReportDateFrom] = useState('');
  const [reportDateTo, setReportDateTo] = useState('');

  // Service Restored modal state
  const [restoreModalNotice, setRestoreModalNotice] = useState<ServiceNoticeRecord | null>(null);
  const [restoreTitleEn, setRestoreTitleEn] = useState('');
  const [restoreMsgEn, setRestoreMsgEn] = useState('');
  const [restoreTitleMr, setRestoreTitleMr] = useState('');
  const [restoreMsgMr, setRestoreMsgMr] = useState('');
  const [restoreSendPush, setRestoreSendPush] = useState(true);
  const [publishingRestore, setPublishingRestore] = useState(false);

  // Feedback banner
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    title: string;
    detail: string;
  } | null>(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await fetchAdminServiceAlertsDashboard(operatorToken);
        setNotices(Array.isArray(res?.notices) ? res.notices.filter(Boolean) : []);
        setDeliveryLogs(Array.isArray(res?.deliveryLogs) ? res.deliveryLogs.filter(Boolean) : []);
        setRestorationLogs(Array.isArray(res?.restorationLogs) ? res.restorationLogs.filter(Boolean) : []);
        setAuditLogs(Array.isArray(res?.auditLogs) ? res.auditLogs.filter(Boolean) : []);
        setAcknowledgements(Array.isArray(res?.acknowledgements) ? res.acknowledgements.filter(Boolean) : []);
        setSubscriptions(Array.isArray(res?.subscriptions) ? res.subscriptions.filter(Boolean) : []);
      } catch (err) {
        setFeedback({
          type: 'error',
          title: 'Failed to Load Service Alerts Console',
          detail: err instanceof Error ? err.message : 'Unable to sync notice records from Firestore.',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [operatorToken]
  );

  useEffect(() => {
    void loadDashboard(false);
    const unsub = subscribePublicServiceAlerts((liveNotices) => {
      if (Array.isArray(liveNotices)) {
        setNotices(liveNotices);
      }
    });
    return () => unsub();
  }, [loadDashboard]);

  // Real available areas & PIN codes extracted strictly from customer directory + canonical area list
  const availableAreas = useMemo(() => extractAvailableAreas(customers), [customers]);
  const availablePincodes = useMemo(() => extractAvailablePincodes(customers), [customers]);

  // Live Target Audience resolution (including strict missing-area exclusion!)
  const audiencePreview = useMemo(
    () =>
      resolveTargetAudience(customers, {
        targetType,
        targetAreas: selectedAreas,
        targetCustomerIds: selectedCustomerIds,
      }),
    [customers, targetType, selectedAreas, selectedCustomerIds]
  );

  // Live filtered customers for selected_customers picker
  const filteredCustomersForPicker = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return (
          (c.name || '').toLowerCase().includes(q) ||
          (c.userId || '').toLowerCase().includes(q) ||
          (c.mobile || '').toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q) ||
          (c.zone || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [customers, customerSearch]);

  const getTemplateAreaLabel = (overrideAreaLabel?: string) => {
    if (overrideAreaLabel) return overrideAreaLabel;
    if (targetType === 'selected_areas' && selectedAreas.length > 0) {
      return selectedAreas.map((a) => (/^\d{6}$/.test(a) ? `PIN ${a}` : a)).join(', ');
    }
    if (targetType === 'selected_customers' && audiencePreview.matchedCustomers.length > 0) {
      return audiencePreview.effectiveAreaLabel;
    }
    return 'All Service Areas';
  };

  const applyPresetType = (presetId: ServiceNotificationTypePresetId) => {
    setSelectedPreset(presetId);
    const areaText = getTemplateAreaLabel();
    const etrIso = etrAtLocal ? fromLocalDateTimeInputValue(etrAtLocal) : null;
    const etrLabel = etrIso ? formatAlertTimestampIST(etrIso) : '';
    const tpl = buildPresetBilingualTemplate(presetId, areaText, etrLabel);
    setCategory(tpl.category);
    setPriority(tpl.priority);
    setTitleEn(tpl.titleEn);
    setMessageEn(tpl.messageEn);
    setTitleMr(tpl.titleMr);
    setMessageMr(tpl.messageMr);
  };

  const applyBilingualTemplate = (
    cat: ServiceAlertCategory,
    overrideAreaLabel?: string,
    overrideEtr?: string
  ) => {
    const tpl = BILINGUAL_CATEGORY_TEMPLATES[cat];
    const areaText = getTemplateAreaLabel(overrideAreaLabel);
    const etrIso =
      overrideEtr !== undefined
        ? overrideEtr
        : etrAtLocal
          ? fromLocalDateTimeInputValue(etrAtLocal)
          : null;
    const etrLabel = etrIso ? formatAlertTimestampIST(etrIso) : '';
    setPriority(tpl.defaultPriority);
    setTitleEn(tpl.titleEn(areaText));
    setMessageEn(tpl.messageEn(areaText, etrLabel));
    setTitleMr(tpl.titleMr(areaText));
    setMessageMr(tpl.messageMr(areaText, etrLabel));
  };

  const resetComposer = () => {
    setEditingNoticeId(null);
    setSelectedPreset('Fiber Cut');
    setCategory('Fiber Cable Cut');
    setTargetType('all_customers');
    setSelectedAreas([]);
    setCustomAreaPinInput('');
    setSelectedCustomerIds([]);
    setStartAtLocal(toLocalDateTimeInputValue(new Date()));
    setEtrAtLocal('');
    setExpiresAtLocal('');
    setSendPushOnSave(true);
    applyBilingualTemplate('Fiber Cable Cut', 'All Service Areas', '');
  };

  const handleLoadNoticeForEdit = (n: ServiceNoticeRecord) => {
    setEditingNoticeId(n.id);
    setCategory(n.category);
    const matchedPreset = SERVICE_NOTIFICATION_TYPE_PRESETS.find((p) => p.category === n.category);
    setSelectedPreset(matchedPreset ? matchedPreset.id : '');
    setPriority(n.priority);
    setTitleEn(n.title_en);
    setMessageEn(n.message_en);
    setTitleMr(n.title_mr);
    setMessageMr(n.message_mr);
    setTargetType(n.target_type);
    setSelectedAreas(Array.isArray(n.target_areas) ? n.target_areas : []);
    setSelectedCustomerIds(Array.isArray(n.target_customer_ids) ? n.target_customer_ids : []);
    setStartAtLocal(toLocalDateTimeInputValue(n.start_at));
    setEtrAtLocal(toLocalDateTimeInputValue(n.estimated_restoration_at));
    setExpiresAtLocal(toLocalDateTimeInputValue(n.expires_at));
    setSubTab('composer');
    setFeedback(null);
  };

  const toggleAreaSelection = (areaOrPin: string) => {
    const clean = normalizeTargetToken(areaOrPin);
    if (!clean) return;
    setSelectedAreas((prev) =>
      prev.includes(clean) ? prev.filter((a) => a !== clean) : [...prev, clean]
    );
  };

  const handleAddCustomAreaPin = () => {
    const clean = normalizeTargetToken(customAreaPinInput);
    if (!clean) return;
    setSelectedAreas((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomAreaPinInput('');
  };

  const toggleCustomerSelection = (userId: string) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleComposerAction = async (
    action: 'save_draft' | 'publish_now' | 'schedule' | 'update' | 'republish'
  ) => {
    if (savingNotice) return;

    const cleanStartIso =
      action === 'publish_now' || action === 'republish'
        ? new Date().toISOString()
        : fromLocalDateTimeInputValue(startAtLocal) || new Date().toISOString();
    const cleanEndIso = fromLocalDateTimeInputValue(expiresAtLocal);

    if (cleanEndIso && Date.parse(cleanEndIso) <= Date.parse(cleanStartIso)) {
      setFeedback({
        type: 'error',
        title: 'End Date & Time Must Be After Start Time',
        detail: 'Please select an End / Expiry Date & Time later than Start Date & Time.',
      });
      return;
    }

    if (action === 'schedule' && Date.parse(cleanStartIso) <= Date.now()) {
      setFeedback({
        type: 'error',
        title: 'Future Start Time Required for Scheduling',
        detail:
          'To schedule a notice for later, choose a Start Date & Time in the future, or click "Publish Immediately".',
      });
      return;
    }

    if (
      targetType === 'selected_areas' &&
      selectedAreas.length === 0
    ) {
      setFeedback({
        type: 'error',
        title: 'Select At Least One Area or PIN Code',
        detail: 'Pick an affected area, PIN code, or enter a custom area/PIN before publishing.',
      });
      return;
    }

    if (
      targetType === 'selected_areas' &&
      customers.length > 0 &&
      audiencePreview.matchedCustomers.length === 0
    ) {
      setFeedback({
        type: 'error',
        title: 'No Eligible Area / PIN Customers Found',
        detail:
          'Selected area(s)/PIN(s) matched 0 customers with valid area metadata. Update customer addresses or pick another area/PIN.',
      });
      return;
    }

    setSavingNotice(true);
    setFeedback(null);

    try {
      const dispatchKey =
        !editingNoticeId || action === 'republish'
          ? `${action}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`
          : undefined;

      const res = await saveOrPublishServiceNotice(operatorToken, {
        id: editingNoticeId || undefined,
        title_en: sanitizeFreeText(titleEn, 180),
        message_en: sanitizeFreeText(messageEn, 1500),
        title_mr: sanitizeFreeText(titleMr, 180),
        message_mr: sanitizeFreeText(messageMr, 1500),
        category,
        priority,
        target_type: targetType,
        target_areas: audiencePreview.targetAreas,
        target_customer_ids:
          targetType === 'selected_customers'
            ? audiencePreview.targetCustomerIds
            : audiencePreview.matchedCustomers.map((c) => c.userId),
        start_at: cleanStartIso,
        estimated_restoration_at: fromLocalDateTimeInputValue(etrAtLocal),
        expires_at: fromLocalDateTimeInputValue(expiresAtLocal),
        action,
        send_push: sendPushOnSave,
        dispatch_key: dispatchKey,
        matchedCustomersCount: audiencePreview.matchedCustomers.length,
        excludedMissingAreaCount: audiencePreview.excludedMissingAreaCustomers.length,
        warnings: audiencePreview.warnings,
        affectedAreaLabel: audiencePreview.effectiveAreaLabel,
      });

      if (!res.ok) {
        setFeedback({
          type: 'error',
          title: 'Unable to Save Service Notice',
          detail: res.error || 'Please check required English & Marathi fields and try again.',
        });
        return;
      }

      if (res.notice?.status === 'active') {
        if (sendPushOnSave && res.pushResult && !res.pushResult.ok) {
          setFeedback({
            type: 'warning',
            title: 'Saved to Firestore Top Ticker · Android Push Delivery Pending',
            detail: `Alert saved to Firestore (notices/${res.notice.id}) and live on the website top ticker, but /api/send-push returned: ${res.pushResult.error || 'Unable to dispatch FCM push.'}`,
          });
        } else if (sendPushOnSave && res.pushResult?.ok) {
          const tokenNote =
            typeof res.pushResult.tokenSuccessCount === 'number' && res.pushResult.tokenCount
              ? ` + ${res.pushResult.tokenSuccessCount}/${res.pushResult.tokenCount} saved device token(s)`
              : '';
          setFeedback({
            type: 'success',
            title:
              action === 'republish'
                ? 'Notice Republished & Instant FCM Push Sent'
                : 'Notice Saved & Instant FCM Push Notification Sent',
            detail: `Saved to Firestore (notices/${res.notice.id}) and pushed via FCM to topic '${res.pushResult.topic || 'all_customers'}'${tokenNote}. Live across Android apps, Website & Customer Portal.`,
          });
        } else {
          setFeedback({
            type: 'success',
            title:
              action === 'republish'
                ? 'Notice Republished Live to Website Top Ticker'
                : 'Notice Published Live to Website Top Ticker',
            detail: `Saved to Firestore (notices/${res.notice.id}) · Target: ${audiencePreview.effectiveAreaLabel}. Active immediately across Website & Customer Portal.`,
          });
        }
      } else {
        setFeedback({
          type: 'success',
          title:
            action === 'schedule'
              ? 'Notice Scheduled Successfully'
              : action === 'save_draft'
                ? 'Notice Saved as Draft in Firestore'
                : 'Service Notice Updated in Firestore',
          detail:
            res.warnings && res.warnings.length > 0
              ? res.warnings.join(' ')
              : `Saved in Firestore notices collection · Target: ${audiencePreview.effectiveAreaLabel}.`,
        });
      }

      resetComposer();
      await loadDashboard(true);
      if (action !== 'save_draft') setSubTab('notices');
    } finally {
      setSavingNotice(false);
    }
  };

  const handleLifecycleAction = async (
    noticeId: string,
    action: 'pause' | 'resume' | 'close' | 'resend_push' | 'republish'
  ) => {
    if (lifecycleBusyId) return;
    setLifecycleBusyId(`${noticeId}:${action}`);
    setFeedback(null);
    try {
      const res = await updateServiceNoticeLifecycle(operatorToken, noticeId, action);
      if (!res.ok) {
        setFeedback({
          type: 'error',
          title: 'Action Failed',
          detail: res.error || 'Unable to update notice lifecycle status.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        title:
          action === 'pause'
            ? 'Notice Paused (Hidden from Website Top Ticker)'
            : action === 'resume'
              ? 'Notice Resumed Live in Website Top Ticker'
              : action === 'republish'
                ? 'Notice Republished Live (Acknowledgements Reset)'
                : action === 'resend_push'
                  ? 'Live Alert Re-Broadcasted to Website Top Ticker'
                  : 'Notice Closed & Removed From Website Top Ticker',
        detail: 'Updated immediately in Firestore notices collection and synced across Website & Customer Portal.',
      });
      await loadDashboard(true);
    } finally {
      setLifecycleBusyId(null);
    }
  };

  const openRestoreModal = (n: ServiceNoticeRecord) => {
    const areaLabel = n.affected_area_label || 'All Service Areas';
    const tpl = BILINGUAL_CATEGORY_TEMPLATES['Service Restored'];
    setRestoreModalNotice(n);
    setRestoreTitleEn(tpl.titleEn(areaLabel));
    setRestoreMsgEn(tpl.messageEn(areaLabel, 'Live Now'));
    setRestoreTitleMr(tpl.titleMr(areaLabel));
    setRestoreMsgMr(tpl.messageMr(areaLabel, 'सुरू आहे'));
    setRestoreSendPush(true);
  };

  const handlePublishServiceRestored = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreModalNotice || publishingRestore) return;
    setPublishingRestore(true);
    setFeedback(null);

    try {
      const res = await publishServiceRestoredNotice(operatorToken, {
        originalNoticeId: restoreModalNotice.id,
        title_en: sanitizeFreeText(restoreTitleEn, 180),
        message_en: sanitizeFreeText(restoreMsgEn, 1500),
        title_mr: sanitizeFreeText(restoreTitleMr, 180),
        message_mr: sanitizeFreeText(restoreMsgMr, 1500),
        send_push: restoreSendPush,
      });

      if (!res.ok) {
        setFeedback({
          type: 'error',
          title: 'Service Restored Failed',
          detail: res.error || 'Could not publish Service Restored update.',
        });
        return;
      }

      setRestoreModalNotice(null);
      setFeedback({
        type: 'success',
        title: 'Service Restored Published & Original Outage Closed',
        detail:
          'Saved to Firestore notices collection. Affected visitors now see the live green Service Restored update in the website top ticker.',
      });
      await loadDashboard(true);
    } finally {
      setPublishingRestore(false);
    }
  };

  const handleTurnOffWebsiteBanner = async () => {
    if (turningOffBanner) return;
    setTurningOffBanner(true);
    setFeedback(null);
    try {
      const res = await turnOffWebsiteTopBanner(operatorToken);
      if (!res.ok) {
        setFeedback({
          type: 'error',
          title: 'Failed to Turn Off Website Top Banner',
          detail: res.error || 'Unable to deactivate active service notices.',
        });
        return;
      }

      const nextStatus: ServiceAlertStatus =
        res.appliedStatus === 'closed' ? 'closed' : 'inactive';
      const nowIso = new Date().toISOString();
      setNotices((prev) =>
        (Array.isArray(prev) ? prev : []).map((n) =>
          n && n.status === 'active' ? { ...n, status: nextStatus, closed_at: nowIso } : n
        )
      );
      setFeedback({
        type: 'success',
        title: 'Website Top Banner Turned Off',
        detail:
          res.deactivatedCount > 0
            ? `Updated ${res.deactivatedCount} active notice(s) to "${nextStatus}", cleared local cache, and removed the top banner across Website & App immediately.`
            : 'Cleared cached notices and ensured no active top banner is displayed across Website & App.',
      });
      await loadDashboard(true);
    } finally {
      setTurningOffBanner(false);
    }
  };

  // Filtered notices list
  const filteredNotices = useMemo(() => {
    const safeNotices = Array.isArray(notices) ? notices.filter(Boolean) : [];
    const q = noticeSearch.trim().toLowerCase();
    return safeNotices.filter((n) => {
      if (filterStatus !== 'all' && n.status !== filterStatus) return false;
      if (filterCategory !== 'all' && n.category !== filterCategory) return false;
      if (filterPriority !== 'all' && n.priority !== filterPriority) return false;
      if (q) {
        const hay = `${n.title_en || ''} ${n.message_en || ''} ${n.title_mr || ''} ${n.message_mr || ''} ${n.affected_area_label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notices, filterStatus, filterCategory, filterPriority, noticeSearch]);

  // Filtered Reports metrics & logs
  const { filteredReportNotices, filteredDeliveryLogs, reportSummary } = useMemo(() => {
    const safeNotices = Array.isArray(notices) ? notices.filter(Boolean) : [];
    const safeLogs = Array.isArray(deliveryLogs) ? deliveryLogs.filter(Boolean) : [];
    const safeAcks = Array.isArray(acknowledgements) ? acknowledgements.filter(Boolean) : [];
    const safeSubs = Array.isArray(subscriptions) ? subscriptions.filter(Boolean) : [];

    const fromMs = reportDateFrom ? Date.parse(`${reportDateFrom}T00:00:00`) : null;
    const toMs = reportDateTo ? Date.parse(`${reportDateTo}T23:59:59`) : null;

    const rNotices = safeNotices.filter((n) => {
      if (reportCategory !== 'all' && n.category !== reportCategory) return false;
      const createdMs = Date.parse(n.created_at || n.start_at || '');
      if (fromMs && Number.isFinite(createdMs) && createdMs < fromMs) return false;
      if (toMs && Number.isFinite(createdMs) && createdMs > toMs) return false;
      return true;
    });

    const allowedIds = new Set(rNotices.map((n) => n.id));
    const rLogs = safeLogs.filter((l) => allowedIds.has(l.notice_id));
    const rAcks = safeAcks.filter((a) => allowedIds.has(a.notice_id));

    return {
      filteredReportNotices: rNotices,
      filteredDeliveryLogs: rLogs,
      reportSummary: computeReportsSummary(rNotices, rLogs, rAcks, safeSubs),
    };
  }, [notices, deliveryLogs, acknowledgements, subscriptions, reportCategory, reportDateFrom, reportDateTo]);

  const activeAlertsCount = (Array.isArray(notices) ? notices : []).filter((n) => n?.status === 'active').length;
  const scheduledAlertsCount = (Array.isArray(notices) ? notices : []).filter((n) => n?.status === 'scheduled').length;

  return (
    <div className="space-y-5">
      {/* Executive Header & Sub-Navigation */}
      <div className="rounded-3xl border border-slate-700/70 bg-gradient-to-br from-[#060D1F] via-[#0B1736] to-[#0F1C3F] p-5 sm:p-6 text-white shadow-2xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Megaphone className="h-3.5 w-3.5" />
              <span>{NETWORK_ALERT_BRAND_TITLE}</span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Service Alert &amp; Push Notification Console
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Publish bilingual English &amp; Marathi network alerts directly to Firebase Firestore
              (<code className="font-mono text-amber-300">notices</code>) and broadcast live to the
              website top ticker and Customer Portal in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="rounded-xl border border-slate-700 bg-[#070E24] px-3 py-2 text-xs tabular-nums">
              <span className="text-slate-400">Active: </span>
              <span className="font-bold text-amber-300">{activeAlertsCount}</span>
              <span className="text-slate-600 mx-2">|</span>
              <span className="text-slate-400">Scheduled: </span>
              <span className="font-bold text-cyan-300">{scheduledAlertsCount}</span>
            </div>

            <button
              type="button"
              onClick={() => void handleTurnOffWebsiteBanner()}
              disabled={turningOffBanner}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-rose-400/75 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-60"
            >
              {turningOffBanner ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : null}
              <span>
                {turningOffBanner
                  ? 'Turning Off Banner...'
                  : '🛑 Turn Off Top Banner (Web + Android APK + iPhone)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void loadDashboard(true)}
              disabled={refreshing}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:border-cyan-400/50 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-cyan-400' : ''}`} />
              <span>Sync Now</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
          {(
            [
              {
                id: 'composer',
                label: editingNoticeId ? 'Edit Service Notice' : 'Create & Publish Notice',
                icon: Send,
              },
              {
                id: 'notices',
                label: `Manage Notices (${notices.length})`,
                icon: ClipboardList,
              },
              {
                id: 'reports',
                label: `Reports & Logs (${deliveryLogs.length})`,
                icon: BarChart3,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-amber-400/70 bg-amber-500/20 text-white shadow-lg shadow-amber-500/10'
                    : 'border-slate-700/80 bg-[#070E24] text-slate-300 hover:border-cyan-500/40 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Feedback */}
      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border p-4 flex items-start justify-between gap-3 ${
            feedback.type === 'success'
              ? 'border-emerald-500/45 bg-emerald-950/60 text-emerald-100'
              : feedback.type === 'warning'
                ? 'border-amber-500/45 bg-amber-950/60 text-amber-100'
                : 'border-rose-500/45 bg-rose-950/60 text-rose-100'
          }`}
        >
          <div className="flex items-start gap-3">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 text-xs sm:text-sm">
              <p className="font-bold">{feedback.title}</p>
              <p className="opacity-90">{feedback.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notice"
            className="rounded-lg p-1 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-700/60 bg-[#0B1736]/90 p-10 flex flex-col items-center justify-center gap-3 text-slate-300">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          <p className="text-xs font-semibold uppercase tracking-wider">
            Loading Service Alerts, Subscriptions &amp; Delivery Logs...
          </p>
        </div>
      ) : subTab === 'composer' ? (
        /* ================================================================
           1. CREATE / EDIT BILINGUAL NOTICE COMPOSER
           ================================================================ */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-3xl border border-slate-700/60 bg-[#0B1736]/95 p-5 sm:p-6 text-white space-y-5 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {editingNoticeId ? 'Edit Existing Service Notice' : 'Compose New Service Notice'}
                </h3>
                <p className="text-xs text-slate-400">
                  Separate English &amp; Marathi fields ensure each language displays cleanly.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyBilingualTemplate(category)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 text-xs font-bold text-cyan-200 cursor-pointer"
                >
                  <Languages className="h-3.5 w-3.5" />
                  <span>Auto-Fill Template (EN + MR)</span>
                </button>
                {editingNoticeId && (
                  <button
                    type="button"
                    onClick={resetComposer}
                    className="min-h-[38px] rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>

            {/* Notification Type Quick Presets (5 Core Types) */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Notification Type (Quick Select)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {SERVICE_NOTIFICATION_TYPE_PRESETS.map((preset) => {
                  const active = selectedPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPresetType(preset.id)}
                      className={`min-h-[46px] rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? preset.id === 'Service Restored'
                            ? 'border-emerald-400 bg-emerald-500/25 text-white'
                            : 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-slate-700 bg-[#070E24] text-slate-300 hover:border-cyan-400/50'
                      }`}
                    >
                      <span className="block text-xs font-bold leading-tight">{preset.label}</span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">{preset.labelMr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category (10 Exact) & Priority (3 Exact) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="alert-category"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Detailed Issue Category
                </label>
                <select
                  id="alert-category"
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value as ServiceAlertCategory;
                    setCategory(nextCat);
                    const matched = SERVICE_NOTIFICATION_TYPE_PRESETS.find((p) => p.category === nextCat);
                    setSelectedPreset(matched ? matched.id : '');
                    if (!editingNoticeId) {
                      applyBilingualTemplate(nextCat);
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] px-3.5 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                >
                  {SERVICE_ALERT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Priority Level
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {SERVICE_ALERT_PRIORITIES.map((p) => {
                    const active = priority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? p === 'Emergency'
                              ? 'border-rose-400 bg-rose-500/25 text-white'
                              : p === 'Important'
                                ? 'border-amber-400 bg-amber-500/25 text-white'
                                : 'border-cyan-400 bg-cyan-500/25 text-white'
                            : 'border-slate-700 bg-[#070E24] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {priority === 'Normal'
                    ? 'Shown in Top Ticker, Customer Notification Center & Optional Push.'
                    : 'Triggers Full-Screen Alert on site/app open until acknowledged + High-Priority Push.'}
                </p>
              </div>
            </div>

            {/* Separate English & Marathi Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-cyan-500/30 bg-[#070E24] p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  English Notice Content
                </p>
                <div>
                  <label htmlFor="title-en" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Notice Title (English)
                  </label>
                  <input
                    id="title-en"
                    type="text"
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    maxLength={180}
                    placeholder="e.g. Fiber Cable Cut Alert — Kalyan East"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="msg-en" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Notice Message (English)
                  </label>
                  <textarea
                    id="msg-en"
                    rows={4}
                    value={messageEn}
                    onChange={(e) => setMessageEn(e.target.value)}
                    maxLength={1500}
                    placeholder="Detailed service update for customers in English..."
                    className="w-full rounded-xl border border-slate-700 bg-[#060D1F] p-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-amber-500/35 bg-[#070E24] p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  मराठी सूचना मजकूर (Marathi)
                </p>
                <div>
                  <label htmlFor="title-mr" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Notice Title (Marathi / मराठी शीर्षक)
                  </label>
                  <input
                    id="title-mr"
                    type="text"
                    value={titleMr}
                    onChange={(e) => setTitleMr(e.target.value)}
                    maxLength={180}
                    placeholder="उदा. फायबर केबल कट सूचना — कल्याण पूर्व"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="msg-mr" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Notice Message (Marathi / मराठी संदेश)
                  </label>
                  <textarea
                    id="msg-mr"
                    rows={4}
                    value={messageMr}
                    onChange={(e) => setMessageMr(e.target.value)}
                    maxLength={1500}
                    placeholder="ग्राहकांसाठी सविस्तर मराठी सूचना..."
                    className="w-full rounded-xl border border-slate-700 bg-[#060D1F] p-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Target Audience Engine (All / Selected Areas / Selected Customers) */}
            <div className="rounded-2xl border border-slate-700/80 bg-[#070E24] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  <span>Target Audience (Strict Area-Wise &amp; Customer Targeting)</span>
                </p>
                <span className="text-xs font-bold text-cyan-300 tabular-nums">
                  {audiencePreview.matchedCustomers.length} Customer
                  {audiencePreview.matchedCustomers.length === 1 ? '' : 's'} Matched
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'all_customers', label: 'All Customers & Visitors', icon: Megaphone },
                    { id: 'selected_areas', label: 'Selected Areas Only', icon: MapPin },
                    { id: 'selected_customers', label: 'Specific Customers', icon: Users },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = targetType === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setTargetType(mode.id)}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-slate-700 bg-[#060D1F] text-slate-300 hover:border-cyan-400/40'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 text-amber-300" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {targetType === 'selected_areas' && (
                <div className="space-y-3.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Select one or more service areas &amp; PIN codes:</span>
                    {selectedAreas.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedAreas([])}
                        className="text-amber-300 hover:underline cursor-pointer"
                      >
                        Clear ({selectedAreas.length})
                      </button>
                    )}
                  </div>

                  {/* PIN Code Selector */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      Target PIN Codes
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {availablePincodes.map((pinItem) => {
                        const checked = selectedAreas.includes(pinItem.pincode);
                        return (
                          <button
                            key={pinItem.pincode}
                            type="button"
                            onClick={() => toggleAreaSelection(pinItem.pincode)}
                            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                              checked
                                ? 'border-amber-400 bg-amber-500/20 text-white font-bold'
                                : 'border-slate-700/80 bg-[#060D1F] text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span>PIN {pinItem.pincode}</span>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              ({pinItem.customerCount})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Areas Grid */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Target Locality / Areas
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                      {availableAreas.map((item) => {
                        const checked = selectedAreas.includes(item.area);
                        return (
                          <button
                            key={item.area}
                            type="button"
                            onClick={() => toggleAreaSelection(item.area)}
                            className={`min-h-[40px] flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                              checked
                                ? 'border-cyan-400 bg-cyan-500/20 text-white font-bold'
                                : 'border-slate-700/80 bg-[#060D1F] text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span className="truncate">{item.area}</span>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {item.customerCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Area / PIN Input */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customAreaPinInput}
                      onChange={(e) => setCustomAreaPinInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomAreaPin();
                        }
                      }}
                      placeholder="Add custom locality or 6-digit PIN (e.g. 421306)..."
                      className="flex-1 min-h-[38px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomAreaPin}
                      disabled={!customAreaPinInput.trim()}
                      className="min-h-[38px] rounded-xl border border-cyan-500/45 bg-cyan-500/20 hover:bg-cyan-500/30 px-3.5 text-xs font-bold text-cyan-200 cursor-pointer disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>

                  {selectedAreas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedAreas.map((token) => (
                        <span
                          key={token}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-100"
                        >
                          <span>{/^\d{6}$/.test(token) ? `PIN ${token}` : token}</span>
                          <button
                            type="button"
                            onClick={() => toggleAreaSelection(token)}
                            aria-label={`Remove ${token}`}
                            className="text-slate-300 hover:text-white cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Strict Missing-Area Exclusion Warning */}
                  {audiencePreview.excludedMissingAreaCustomers.length > 0 && (
                    <div className="rounded-xl border border-amber-500/45 bg-amber-950/40 p-3 text-xs text-amber-100 space-y-1">
                      <p className="font-bold flex items-center gap-1.5 text-amber-300">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>
                          {audiencePreview.excludedMissingAreaCustomers.length} customer record(s)
                          have missing area/address data and are strictly excluded:
                        </span>
                      </p>
                      <p className="text-[11px] text-amber-200/90 leading-relaxed">
                        {audiencePreview.excludedMissingAreaCustomers
                          .slice(0, 8)
                          .map((c) => `${c.name} (${c.userId})`)
                          .join(', ')}
                        {audiencePreview.excludedMissingAreaCustomers.length > 8
                          ? ` +${audiencePreview.excludedMissingAreaCustomers.length - 8} more`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {targetType === 'selected_customers' && (
                <div className="space-y-2.5 pt-1">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search customer by Name, User ID, Mobile or Area..."
                      className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                    {filteredCustomersForPicker.map((c) => {
                      const checked = selectedCustomerIds.includes(c.userId);
                      const resolvedArea = resolveCustomerAreaWithPincode(c) || resolveCustomerArea(c);
                      return (
                        <button
                          key={c.userId}
                          type="button"
                          onClick={() => toggleCustomerSelection(c.userId)}
                          className={`w-full min-h-[42px] flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            checked
                              ? 'border-cyan-400 bg-cyan-500/20 text-white'
                              : 'border-slate-700/80 bg-[#060D1F] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold truncate">
                              {c.name} <span className="font-mono text-cyan-300">({c.userId})</span>
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {resolvedArea || 'Area Missing'} · {c.mobile}
                            </p>
                          </div>
                          {checked && <Check className="h-4 w-4 text-cyan-300 shrink-0" />}
                        </button>
                      );
                    })}
                    {filteredCustomersForPicker.length === 0 && (
                      <p className="text-xs text-slate-400 py-3 text-center">
                        No customers matched your search.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Schedule, ETR & Expiry */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label htmlFor="start-at" className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Start Date &amp; Time
                </label>
                <input
                  id="start-at"
                  type="datetime-local"
                  value={startAtLocal}
                  onChange={(e) => setStartAtLocal(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#070E24] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="etr-at" className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Est. Restoration (Optional)
                </label>
                <input
                  id="etr-at"
                  type="datetime-local"
                  value={etrAtLocal}
                  onChange={(e) => setEtrAtLocal(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#070E24] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="expires-at" className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  End Date &amp; Time (Optional)
                </label>
                <input
                  id="expires-at"
                  type="datetime-local"
                  value={expiresAtLocal}
                  onChange={(e) => setExpiresAtLocal(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#070E24] px-3 py-2 text-xs text-white focus:border-slate-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Live Broadcast Toggle + Action Buttons */}
            <div className="space-y-4 border-t border-slate-800 pt-4">
              <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendPushOnSave}
                  onChange={(e) => setSendPushOnSave(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-500"
                />
                <span>
                  Save to Firestore <code className="font-mono text-cyan-300">notices</code> &amp;
                  send instant FCM Push Notification to all installed Android apps (
                  <code className="font-mono text-amber-300">all_customers</code> +{' '}
                  <code className="font-mono text-amber-300">device_tokens</code>)
                </span>
              </label>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                {editingNoticeId ? (
                  <>
                    <button
                      type="button"
                      disabled={savingNotice}
                      onClick={() => void handleComposerAction('update')}
                      className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer disabled:opacity-60"
                    >
                      {savingNotice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      <span>Save Updated Notice</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingNotice}
                      onClick={() => void handleComposerAction('republish')}
                      className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer disabled:opacity-60"
                    >
                      {savingNotice ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      <span>Republish &amp; Send Push Notification</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={savingNotice}
                      onClick={() => void handleComposerAction('publish_now')}
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/20 cursor-pointer disabled:opacity-60"
                    >
                      {savingNotice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      <span>{sendPushOnSave ? 'Send Push Notification' : 'Publish to Ticker Only'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingNotice}
                      onClick={() => void handleComposerAction('schedule')}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border border-cyan-400/55 bg-cyan-500/20 hover:bg-cyan-500/30 px-4 py-2.5 text-xs sm:text-sm font-bold text-cyan-200 cursor-pointer disabled:opacity-60"
                    >
                      <CalendarClock className="h-4 w-4" />
                      <span>Schedule Notice</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingNotice}
                      onClick={() => void handleComposerAction('save_draft')}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-[#070E24] hover:border-slate-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-300 cursor-pointer disabled:opacity-60"
                    >
                      <FileText className="h-4 w-4" />
                      <span>Save Draft</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right Column Live Bilingual Preview & Push Key Check */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl border border-slate-700/60 bg-[#0B1736]/95 p-5 text-white space-y-3.5 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Live Bilingual Preview</span>
                </p>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${getPriorityBadgeClasses(priority)}`}>
                  {priority}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-700 bg-[#060D1F] p-3.5 space-y-2">
                <p className="text-[11px] font-bold text-amber-300">{category} · {audiencePreview?.effectiveAreaLabel || 'All Service Areas'}</p>
                <p className="text-xs font-bold text-white">{titleEn || 'English Title'}</p>
                <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">{messageEn || 'English message...'}</p>
                <div className="border-t border-slate-800 pt-2">
                  <p className="text-xs font-bold text-amber-200">{titleMr || 'मराठी शीर्षक'}</p>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">{messageMr || 'मराठी संदेश...'}</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-700/80 bg-[#070E24] p-3 text-xs space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Firestore Collection:</span>
                  <span className="font-mono font-bold text-emerald-300">notices (Realtime)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Active Ticker Alerts:</span>
                  <span className="font-bold text-amber-300">{activeAlertsCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Target Audience Count:</span>
                  <span className="font-bold text-cyan-300">{audiencePreview?.matchedCustomers?.length || 0}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : subTab === 'notices' ? (
        /* ================================================================
           2. MANAGE NOTICES (PAUSE / RESUME / CLOSE / EDIT / SERVICE RESTORED)
           ================================================================ */
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl border border-slate-700/60 bg-[#0B1736]/95 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={noticeSearch}
                onChange={(e) => setNoticeSearch(e.target.value)}
                placeholder="Search title, area, message..."
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | ServiceAlertStatus)}
              className="min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="scheduled">Scheduled</option>
              <option value="paused">Paused</option>
              <option value="restored">Service Restored</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="draft">Draft</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as 'all' | ServiceAlertCategory)}
              className="min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {SERVICE_ALERT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as 'all' | ServiceAlertPriority)}
              className="min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All Priorities</option>
              {SERVICE_ALERT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Notices List */}
          {filteredNotices.length === 0 ? (
            <div className="rounded-3xl border border-slate-700/60 bg-[#0B1736]/95 p-10 text-center text-slate-300 space-y-2">
              <BellOff className="h-8 w-8 mx-auto text-slate-500" />
              <p className="font-bold text-sm text-white">No Service Notices Found</p>
              <p className="text-xs text-slate-400">
                Create a new service notice in the Composer tab or adjust your filters.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotices.map((n) => {
                const latestLog = deliveryLogs.find((l) => l.notice_id === n.id);
                const ackCount = acknowledgements.filter((a) => a.notice_id === n.id).length;
                const canRestore =
                  (n.status === 'active' || n.status === 'paused') &&
                  n.category !== 'Service Restored';

                return (
                  <div
                    key={n.id}
                    className="rounded-2xl border border-slate-700/70 bg-[#0B1736]/95 p-4 sm:p-5 text-white space-y-3 shadow-lg"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className={`rounded-md border px-2 py-0.5 uppercase ${getStatusBadgeClasses(n.status)}`}>
                            {n.status}
                          </span>
                          <span className={`rounded-md border px-2 py-0.5 ${getPriorityBadgeClasses(n.priority)}`}>
                            {n.priority}
                          </span>
                          <span className="text-cyan-300">
                            {getNotificationTypeDisplayLabel(n.category)}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-amber-300 flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {n.affected_area_label}
                          </span>
                        </div>

                        <h4 className="font-display text-sm sm:text-base font-bold text-white">
                          {n.title_en}
                        </h4>
                        <p className="text-xs text-slate-300 leading-relaxed">{n.message_en}</p>
                        <p className="text-xs font-semibold text-amber-200">{n.title_mr}</p>
                        <p className="text-xs text-slate-400 leading-relaxed">{n.message_mr}</p>
                      </div>

                      {/* Lifecycle Action Controls */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadNoticeForEdit(n)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#060D1F] hover:border-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>

                        {n.status !== 'draft' && n.status !== 'scheduled' && (
                          <button
                            type="button"
                            disabled={lifecycleBusyId === `${n.id}:republish`}
                            onClick={() => void handleLifecycleAction(n.id, 'republish')}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/45 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-50"
                            title="Re-open alert and reset customer acknowledgements so Full-Screen Alert displays again"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Republish</span>
                          </button>
                        )}

                        {n.status === 'active' && (
                          <button
                            type="button"
                            disabled={lifecycleBusyId === `${n.id}:pause`}
                            onClick={() => void handleLifecycleAction(n.id, 'pause')}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800/80 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                          >
                            <PauseCircle className="h-3.5 w-3.5 text-amber-300" />
                            <span>Pause</span>
                          </button>
                        )}

                        {n.status === 'paused' && (
                          <button
                            type="button"
                            disabled={lifecycleBusyId === `${n.id}:resume`}
                            onClick={() => void handleLifecycleAction(n.id, 'resume')}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-500/20 hover:bg-cyan-500/30 px-3 py-1.5 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-50"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>Resume</span>
                          </button>
                        )}

                        {n.status === 'active' && (
                          <button
                            type="button"
                            disabled={lifecycleBusyId === `${n.id}:resend_push`}
                            onClick={() => void handleLifecycleAction(n.id, 'resend_push')}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer disabled:opacity-50"
                          >
                            <BellRing className="h-3.5 w-3.5" />
                            <span>Resend Push</span>
                          </button>
                        )}

                        {(n.status === 'active' || n.status === 'paused' || n.status === 'scheduled') && (
                          <button
                            type="button"
                            disabled={lifecycleBusyId === `${n.id}:close`}
                            onClick={() => void handleLifecycleAction(n.id, 'close')}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-200 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Close</span>
                          </button>
                        )}

                        {canRestore && (
                          <button
                            type="button"
                            onClick={() => openRestoreModal(n)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Publish Service Restored</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Metadata & Real Push Telemetry Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-[11px] text-slate-400 tabular-nums">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-cyan-400" />
                          Start: {formatAlertTimestampIST(n.start_at)}
                        </span>
                        {n.estimated_restoration_at && (
                          <span>ETR: {formatAlertTimestampIST(n.estimated_restoration_at)}</span>
                        )}
                        {n.expires_at && <span>End: {formatAlertTimestampIST(n.expires_at)}</span>}
                        <span className="text-slate-300 font-semibold">
                          Acknowledged: {ackCount}
                        </span>
                      </div>

                      {latestLog && (
                        <span
                          className={`rounded-md border px-2 py-0.5 font-semibold ${getProviderStatusBadge(latestLog).classes}`}
                          title={latestLog.error_message || undefined}
                        >
                          Push: {getProviderStatusBadge(latestLog).label}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ================================================================
           3. REPORTS, REAL DELIVERY LOGS & RESTORATION HISTORY
           ================================================================ */
        <div className="space-y-5">
          {/* Date & Category Filters */}
          <div className="rounded-2xl border border-slate-700/60 bg-[#0B1736]/95 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-white">
            <div>
              <label htmlFor="rpt-cat" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Filter by Category
              </label>
              <select
                id="rpt-cat"
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value as 'all' | ServiceAlertCategory)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white"
              >
                <option value="all">All Categories</option>
                {SERVICE_ALERT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rpt-from" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                From Date
              </label>
              <input
                id="rpt-from"
                type="date"
                value={reportDateFrom}
                onChange={(e) => setReportDateFrom(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="rpt-to" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                To Date
              </label>
              <input
                id="rpt-to"
                type="date"
                value={reportDateTo}
                onChange={(e) => setReportDateTo(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-xs text-white"
              />
            </div>
          </div>

          {/* KPI Grid (Real Counts from DB / Provider Logs Only) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
            {[
              { label: 'Total Published', value: reportSummary.totalPublished, tone: 'text-white' },
              { label: 'Active Alerts', value: reportSummary.activeNotices, tone: 'text-amber-300' },
              { label: 'Scheduled Alerts', value: reportSummary.scheduledNotices, tone: 'text-cyan-300' },
              { label: 'Restored / Closed', value: reportSummary.restoredNotices + reportSummary.closedNotices, tone: 'text-emerald-300' },
              { label: 'Targeted Customers', value: reportSummary.totalTargetedCustomers, tone: 'text-white' },
              { label: 'Notification Attempts', value: reportSummary.notificationAttempts, tone: 'text-cyan-300' },
              { label: 'Broadcasts Sent', value: reportSummary.successfulDeliveries, tone: 'text-emerald-300' },
              { label: 'Failed Deliveries', value: reportSummary.failedDeliveries, tone: 'text-rose-300' },
              { label: 'Skipped (No Subs)', value: reportSummary.skippedNoSubscribers, tone: 'text-amber-300' },
              { label: 'Acknowledged', value: reportSummary.acknowledgedCount, tone: 'text-cyan-300' },
              { label: 'Subscribed Devices', value: reportSummary.subscribedDevicesCount, tone: 'text-emerald-300' },
              { label: 'Unsubscribed/Denied', value: reportSummary.unsubscribedOrDeniedCount, tone: 'text-slate-400' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-700/70 bg-[#0B1736]/95 p-3.5"
              >
                <p className="text-[11px] font-semibold text-slate-400">{kpi.label}</p>
                <p className={`mt-1 font-display text-xl font-extrabold ${kpi.tone}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Firestore Broadcast Delivery Logs Table */}
          <div className="rounded-3xl border border-slate-700/60 bg-[#0B1736]/95 p-5 text-white space-y-3 shadow-xl">
            <h3 className="font-display text-base font-bold text-white">
              Firestore Broadcast &amp; Ticker Logs ({filteredDeliveryLogs.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 uppercase text-[10px]">
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Notice</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Targeted / Subscribed</th>
                    <th className="py-2 pr-3">Provider Result</th>
                    <th className="py-2">Provider ID / Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredDeliveryLogs.map((log) => {
                    const notice = filteredReportNotices.find((n) => n.id === log.notice_id);
                    const badge = getProviderStatusBadge(log);
                    return (
                      <tr key={log.id} className="align-top">
                        <td className="py-2.5 pr-3 whitespace-nowrap text-slate-300">
                          {formatAlertTimestampIST(log.created_at)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-white">{notice?.title_en || log.notice_id}</p>
                          <p className="text-[11px] text-slate-400">
                            {notice?.category} · {notice?.affected_area_label}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 uppercase text-[11px] text-cyan-300">
                          {log.delivery_event}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-200">
                          {log.targeted_customers_count} targeted · {log.eligible_subscriptions_count} eligible
                          {log.excluded_missing_area_count > 0 && (
                            <span className="block text-[10px] text-amber-300">
                              {log.excluded_missing_area_count} excluded (missing area)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.classes}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 text-[11px] text-slate-300 max-w-xs break-words">
                          {log.fcm_message_id && (
                            <span className="block font-mono text-cyan-300">
                              ID: {log.fcm_message_id}
                            </span>
                          )}
                          <span>{log.error_message || `HTTP ${log.provider_http_status ?? '-'}`}</span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDeliveryLogs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No delivery attempts recorded for the selected filters yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Restoration History + Audit Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-700/60 bg-[#0B1736]/95 p-4 text-white space-y-2.5">
              <h4 className="font-display text-sm font-bold text-emerald-300">
                Service Restoration History ({restorationLogs.length})
              </h4>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
                {restorationLogs.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-800 bg-[#060D1F] p-3 space-y-1">
                    <div className="flex justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
                      <span>By {r.restored_by}</span>
                      <span>{formatAlertTimestampIST(r.restored_at)}</span>
                    </div>
                    <p className="text-slate-200">{r.restoration_note_en}</p>
                    <p className="text-[11px] text-emerald-300 tabular-nums">
                      Affected Customers Notified: {r.affected_customers_count}
                    </p>
                  </div>
                ))}
                {restorationLogs.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No restorations logged yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-700/60 bg-[#0B1736]/95 p-4 text-white space-y-2.5">
              <h4 className="font-display text-sm font-bold text-cyan-300">
                Admin Alert Audit Log ({auditLogs.length})
              </h4>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
                {auditLogs.slice(0, 30).map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-800 bg-[#060D1F] p-2.5 flex justify-between gap-2 tabular-nums">
                    <div>
                      <p className="font-semibold text-white">{a.action}</p>
                      <p className="text-[11px] text-slate-400">Actor: {a.actor}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatAlertTimestampIST(a.created_at)}
                    </span>
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No audit events recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SERVICE RESTORED CONFIRMATION & BILINGUAL COMPOSER MODAL
          ==================================================================== */}
      {restoreModalNotice && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setRestoreModalNotice(null)}
        >
          <form
            onSubmit={handlePublishServiceRestored}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl border border-emerald-500/50 bg-[#0B1736] p-5 sm:p-6 text-white space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Publish Service Restored Update
                </p>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Close Outage &amp; Notify Exact Affected Audience
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRestoreModalNotice(null)}
                aria-label="Close modal"
                className="rounded-xl p-2 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-[#060D1F] p-3 text-xs space-y-1">
              <p className="text-slate-400">
                Closing Outage: <strong className="text-white">{restoreModalNotice.title_en}</strong>
              </p>
              <p className="text-slate-400">
                Exact Restoration Target Audience:{' '}
                <strong className="text-emerald-300">{restoreModalNotice.affected_area_label}</strong>
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-cyan-300 mb-1">
                  Restoration Title (English)
                </label>
                <input
                  type="text"
                  value={restoreTitleEn}
                  onChange={(e) => setRestoreTitleEn(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-cyan-300 mb-1">
                  Restoration Message (English)
                </label>
                <textarea
                  rows={2}
                  value={restoreMsgEn}
                  onChange={(e) => setRestoreMsgEn(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#060D1F] p-2.5 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  पुनर्संचयित शीर्षक (Marathi)
                </label>
                <input
                  type="text"
                  value={restoreTitleMr}
                  onChange={(e) => setRestoreTitleMr(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#060D1F] px-3 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  पुनर्संचयित संदेश (Marathi)
                </label>
                <textarea
                  rows={2}
                  value={restoreMsgMr}
                  onChange={(e) => setRestoreMsgMr(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#060D1F] p-2.5 text-sm text-white"
                  required
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={restoreSendPush}
                onChange={(e) => setRestoreSendPush(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              <span>Publish green Service Restored update to Website Top Ticker immediately</span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRestoreModalNotice(null)}
                className="min-h-[42px] rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishingRestore}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 text-xs sm:text-sm font-extrabold text-white cursor-pointer disabled:opacity-60"
              >
                {publishingRestore ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>Confirm &amp; Publish Restored</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
