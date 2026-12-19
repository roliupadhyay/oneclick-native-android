import { KALYAN_EAST_421306_AREAS } from '../src/data/ispData';

export type ServiceAlertLanguage = 'both' | 'en' | 'mr' | 'bilingual';

export type ServiceAlertStatus =
  | 'active'
  | 'inactive'
  | 'scheduled'
  | 'paused'
  | 'restored'
  | 'resolved'
  | 'closed'
  | 'draft';

export type ServiceAlertCategory =
  | 'Fiber Cut / Outage'
  | 'Fiber Cable Cut'
  | 'Emergency Maintenance'
  | 'Server Maintenance'
  | 'Planned Maintenance'
  | 'Service Restored'
  | 'Speed / Latency Advisory'
  | 'Billing / UPI Notice'
  | 'Other Technical Issues';

export type ServiceAlertPriority = 'Normal' | 'Important' | 'Emergency';

export type ServiceAlertTargetType =
  | 'all_customers'
  | 'selected_areas'
  | 'selected_customers';

export type ServiceNotificationTypePresetId =
  | 'fiber_cut'
  | 'Fiber Cut'
  | 'server_maintenance'
  | 'planned_maintenance'
  | 'speed_advisory'
  | 'service_restored'
  | 'Service Restored'
  | 'general_notice';

export const SERVICE_ALERT_CATEGORIES: ServiceAlertCategory[] = [
  'Fiber Cut / Outage',
  'Fiber Cable Cut',
  'Emergency Maintenance',
  'Server Maintenance',
  'Planned Maintenance',
  'Service Restored',
  'Speed / Latency Advisory',
  'Billing / UPI Notice',
  'Other Technical Issues',
];

export const SERVICE_ALERT_PRIORITIES: ServiceAlertPriority[] = [
  'Emergency',
  'Important',
  'Normal',
];

export interface ServiceNotificationTypePreset {
  id: ServiceNotificationTypePresetId;
  label: string;
  labelMr?: string;
  category: ServiceAlertCategory;
  priority: ServiceAlertPriority;
  shortTag: string;
}

export const SERVICE_NOTIFICATION_TYPE_PRESETS: ServiceNotificationTypePreset[] = [
  {
    id: 'fiber_cut',
    label: 'Fiber Cut / Outage',
    labelMr: 'फायबर कट / सेवा बंद',
    category: 'Fiber Cable Cut',
    priority: 'Emergency',
    shortTag: 'Outage',
  },
  {
    id: 'server_maintenance',
    label: 'Server Maintenance',
    labelMr: 'सर्व्हर देखभाल',
    category: 'Server Maintenance',
    priority: 'Important',
    shortTag: 'Server Maint.',
  },
  {
    id: 'planned_maintenance',
    label: 'Planned Maintenance',
    labelMr: 'नियोजित देखभाल',
    category: 'Planned Maintenance',
    priority: 'Important',
    shortTag: 'Maintenance',
  },
  {
    id: 'speed_advisory',
    label: 'Speed / Latency Advisory',
    labelMr: 'इंटरनेट स्पीड सूचना',
    category: 'Speed / Latency Advisory',
    priority: 'Normal',
    shortTag: 'Advisory',
  },
  {
    id: 'service_restored',
    label: 'Service Restored',
    labelMr: 'सेवा पूर्ववत झाली',
    category: 'Service Restored',
    priority: 'Normal',
    shortTag: 'Restored',
  },
  {
    id: 'general_notice',
    label: 'Billing / General Notice',
    labelMr: 'बिलिंग व सामान्य सूचना',
    category: 'Billing / UPI Notice',
    priority: 'Normal',
    shortTag: 'Notice',
  },
];

export interface ServiceNoticeRecord {
  id: string;
  title_en: string;
  message_en: string;
  title_mr: string;
  message_mr: string;
  category: ServiceAlertCategory;
  priority: ServiceAlertPriority;
  target_type: ServiceAlertTargetType;
  target_areas: string[];
  target_customer_ids: string[];
  affected_area_label: string;
  excluded_missing_area_count?: number;
  status: ServiceAlertStatus;
  start_at: string;
  estimated_restoration_at: string | null;
  expires_at: string | null;
  paused_at?: string | null;
  closed_at?: string | null;
  restored_at?: string | null;
  restored_by?: string | null;
  parent_notice_id?: string | null;
  dispatch_key?: string | null;
  created_by?: string;
  updated_by?: string;
  created_at: string;
  updated_at?: string;
}

export interface NoticeAcknowledgementRecord {
  id: string;
  notice_id: string;
  subscriber_key: string;
  customer_user_id?: string | null;
  language_viewed?: ServiceAlertLanguage;
  acknowledged_at: string;
}

export interface NotificationDeliveryLogRecord {
  id: string;
  notice_id: string;
  delivery_event: string;
  provider_status: 'sent' | 'failed' | 'skipped_no_subscribers' | string;
  targeted_customers_count: number;
  eligible_subscriptions_count: number;
  excluded_missing_area_count: number;
  fcm_message_id?: string | null;
  provider_http_status?: number | null;
  error_message?: string | null;
  created_at: string;
}

export interface ServiceRestorationLogRecord {
  id: string;
  original_notice_id: string;
  restored_notice_id: string;
  target_type: ServiceAlertTargetType;
  target_areas: string[];
  target_customer_ids: string[];
  restoration_note_en: string;
  restoration_note_mr: string;
  affected_customers_count: number;
  push_delivery_log_id?: string | null;
  restored_by: string;
  restored_at: string;
}

export interface ServiceAlertAuditLogRecord {
  id: string;
  notice_id: string | null;
  action: string;
  actor: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  subscriber_key?: string;
  customer_user_id?: string | null;
  customer_name?: string | null;
  customer_area?: string | null;
  fcm_sender_id?: string;
  fcm_token?: string | null;
  fcm_external_id?: string | null;
  permission?: string;
  permission_status?: string;
  is_subscribed?: boolean;
  device_type?: string | null;
  browser?: string | null;
  preferred_language?: ServiceAlertLanguage;
  active?: boolean;
  last_seen_at?: string;
}

const FIBER_CUT_TPL = {
  defaultPriority: 'Emergency' as ServiceAlertPriority,
  titleEn: (area: string) => `Service Alert: Temporary Internet Outage in ${area}`,
  messageEn: (area: string, etr: string) =>
    `Broadband services in ${area} are temporarily down due to a Fiber Cable Cut. Our NOC field engineers are working on priority to restore connectivity${etr ? ` (Est. restoration: ${etr})` : ''}. Helpline: 7208749934.`,
  titleMr: (area: string) => `सेवा सूचना: ${area} भागात इंटरनेट सेवा तात्पुरती बंद`,
  messageMr: (area: string, etr: string) =>
    `${area} भागात फायबर केबल कट झाल्यामुळे इंटरनेट सेवा तात्पुरती बंद आहे. आमचे NOC अभियंते सेवा लवकरात लवकर पूर्ववत करण्यासाठी कार्यरत आहेत${etr ? ` (अंदाजे वेळ: ${etr})` : ''}. मदत संपर्क: 7208749934.`,
};

export const BILINGUAL_CATEGORY_TEMPLATES: Record<
  ServiceAlertCategory,
  {
    defaultPriority: ServiceAlertPriority;
    titleEn: (area: string) => string;
    messageEn: (area: string, etrLabel: string) => string;
    titleMr: (area: string) => string;
    messageMr: (area: string, etrLabel: string) => string;
  }
> = {
  'Fiber Cut / Outage': FIBER_CUT_TPL,
  'Fiber Cable Cut': FIBER_CUT_TPL,
  'Emergency Maintenance': {
    defaultPriority: 'Emergency',
    titleEn: (area) => `Emergency Fiber Maintenance in ${area}`,
    messageEn: (area, etr) =>
      `Urgent backbone splicing work is in progress for ${area}. Brief speed fluctuation or downtime may occur${etr ? ` until ${etr}` : ''}. Helpline: 7208749934.`,
    titleMr: (area) => `तातडीची फायबर देखभाल सूचना — ${area}`,
    messageMr: (area, etr) =>
      `${area} परिसरात तातडीचे फायबर दुरुस्ती काम सुरू आहे${etr ? ` (अंदाजे वेळ: ${etr})` : ''}. सहकार्याबद्दल धन्यवाद. संपर्क: 7208749934.`,
  },
  'Server Maintenance': {
    defaultPriority: 'Important',
    titleEn: (area) => `Scheduled NOC Server Maintenance (${area})`,
    messageEn: (area, etr) =>
      `Routine OLT/BRAS core server optimization is underway for ${area}${etr ? `. Expected completion: ${etr}` : ''}. Helpline: 7208749934.`,
    titleMr: (area) => `सर्व्हर देखभाल सूचना — ${area}`,
    messageMr: (area, etr) =>
      `${area} भागासाठी सर्व्हर व नेटवर्क अपग्रेड काम सुरू आहे${etr ? ` (पूर्ण होण्याची वेळ: ${etr})` : ''}. संपर्क: 7208749934.`,
  },
  'Planned Maintenance': {
    defaultPriority: 'Important',
    titleEn: (area) => `Planned Network Upgrade in ${area}`,
    messageEn: (area, etr) =>
      `Planned FTTH maintenance in ${area} to improve stability and speed${etr ? `. Expected resumption: ${etr}` : ''}.`,
    titleMr: (area) => `नियोजित नेटवर्क दुरुस्ती — ${area}`,
    messageMr: (area, etr) =>
      `${area} भागात नेटवर्क अधिक वेगवान करण्यासाठी नियोजित काम सुरू आहे${etr ? ` (${etr} पर्यंत)` : ''}.`,
  },
  'Service Restored': {
    defaultPriority: 'Normal',
    titleEn: (area) => `Service Restored — ${area}`,
    messageEn: (area) =>
      `Internet services in ${area} have been fully restored and are running normally. Thank you for your patience. Helpline: 7208749934.`,
    titleMr: (area) => `सेवा पुन्हा सुरू झाली — ${area}`,
    messageMr: (area) =>
      `${area} मधील इंटरनेट सेवा पूर्णपणे पूर्ववत झाली आहे. आपल्या सहकार्याबद्दल धन्यवाद. संपर्क: 7208749934.`,
  },
  'Speed / Latency Advisory': {
    defaultPriority: 'Normal',
    titleEn: (area) => `Network Speed Advisory — ${area}`,
    messageEn: (area, etr) =>
      `Upstream routing optimization is active for ${area}. Some sites may experience higher latency temporarily${etr ? ` until ${etr}` : ''}.`,
    titleMr: (area) => `इंटरनेट स्पीड सूचना — ${area}`,
    messageMr: (area) =>
      `${area} भागात अपस्ट्रीम रूटिंग सुधारणा सुरू आहे. लवकरच नेहमीचा वेग पूर्ववत होईल.`,
  },
  'Billing / UPI Notice': {
    defaultPriority: 'Normal',
    titleEn: () => `OneClick Billing & Instant Renewal Notice`,
    messageEn: () =>
      `Enjoy Zero-Fee UPI & instant plan renewal anytime via OneClick Internet Customer Portal. Support: +91 7208749934.`,
    titleMr: () => `वनक्लिक बिलिंग व रिचार्ज सूचना`,
    messageMr: () =>
      `तुमचा ब्रॉडबँड प्लॅन झटपट आणि शून्य शुल्कासह UPI द्वारे रिन्यू करा. मदत: +91 7208749934.`,
  },
  'Other Technical Issues': {
    defaultPriority: 'Important',
    titleEn: (area) => `Technical Service Update — ${area}`,
    messageEn: (area, etr) =>
      `Our technical team is inspecting a localized connectivity issue in ${area}${etr ? ` (Est. resolution: ${etr})` : ''}. Helpline: 7208749934.`,
    titleMr: (area) => `तांत्रिक सेवा सूचना — ${area}`,
    messageMr: (area) =>
      `${area} भागातील तांत्रिक अडचण आमचे अभियंते दूर करत आहेत. मदत: 7208749934.`,
  },
};

export function buildPresetBilingualTemplate(
  presetId: ServiceNotificationTypePresetId,
  areaLabel = 'Kalyan East (421306)',
  etrLabel = ''
) {
  const normalizedPreset =
    presetId === 'Fiber Cut'
      ? 'fiber_cut'
      : presetId === 'Service Restored'
        ? 'service_restored'
        : presetId;
  const preset =
    SERVICE_NOTIFICATION_TYPE_PRESETS.find((p) => p.id === normalizedPreset) ||
    SERVICE_NOTIFICATION_TYPE_PRESETS[0];
  const tpl = BILINGUAL_CATEGORY_TEMPLATES[preset.category];
  const title_en = tpl.titleEn(areaLabel);
  const message_en = tpl.messageEn(areaLabel, etrLabel);
  const title_mr = tpl.titleMr(areaLabel);
  const message_mr = tpl.messageMr(areaLabel, etrLabel);
  return {
    category: preset.category,
    priority: preset.priority,
    title_en,
    message_en,
    title_mr,
    message_mr,
    titleEn: title_en,
    messageEn: message_en,
    titleMr: title_mr,
    messageMr: message_mr,
  };
}

export function getNotificationTypeDisplayLabel(category: string): string {
  return category || 'Service Notice';
}

export function formatAlertTimestampIST(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function normalizeTargetToken(val?: string | null): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function resolveCustomerArea(customer?: { area?: string; address?: string; zone?: string } | null): string {
  if (!customer) return '';
  if (customer.area && customer.area.trim()) return customer.area.trim();
  if (customer.zone && customer.zone.trim()) return customer.zone.trim();
  const addr = String(customer.address || '').trim();
  if (!addr) return '';
  const matched = KALYAN_EAST_421306_AREAS.find((loc) =>
    addr.toLowerCase().includes(loc.area.split('&')[0].trim().toLowerCase())
  );
  return matched ? matched.area : addr.split(',').slice(-2).join(', ').trim();
}

export function resolveCustomerAreaWithPincode(
  customer?: { area?: string; address?: string; pincode?: string; zone?: string } | null
): string {
  if (!customer) return '';
  const base = resolveCustomerArea(customer);
  const pinMatch = /\b\d{6}\b/.exec(String(customer.address || customer.pincode || ''));
  const pin = customer.pincode || (pinMatch ? pinMatch[0] : '');
  if (base && pin && !base.includes(pin)) return `${base} (${pin})`;
  return base || (pin ? `PIN ${pin}` : '');
}

export function extractAvailableAreas(
  customers: Array<{ area?: string; address?: string }> = []
): Array<{ area: string; customerCount: number }> {
  const counts = new Map<string, number>();
  for (const loc of KALYAN_EAST_421306_AREAS) {
    counts.set(loc.area, 0);
  }
  for (const c of customers) {
    const area = resolveCustomerArea(c);
    if (area) {
      counts.set(area, (counts.get(area) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([area, customerCount]) => ({ area, customerCount }))
    .sort((a, b) => b.customerCount - a.customerCount || a.area.localeCompare(b.area));
}

export function extractAvailablePincodes(
  customers: Array<{ address?: string; pincode?: string }> = []
): Array<{ pincode: string; customerCount: number }> {
  const counts = new Map<string, number>([['421306', 0]]);
  for (const c of customers) {
    const text = `${c.pincode || ''} ${c.address || ''}`;
    const m = /\b(\d{6})\b/.exec(text);
    const pin = m ? m[1] : '';
    if (pin) {
      counts.set(pin, (counts.get(pin) || 0) + 1);
    }
  }
  return Array.from(counts.entries()).map(([pincode, customerCount]) => ({
    pincode,
    customerCount,
  }));
}

export function resolveTargetAudience<
  T extends { userId: string; name?: string; area?: string; address?: string; pincode?: string }
>(
  arg1:
    | T[]
    | {
        targetType: ServiceAlertTargetType;
        selectedAreas?: string[];
        targetAreas?: string[];
        selectedCustomerIds?: string[];
        targetCustomerIds?: string[];
        customers: T[];
      },
  arg2?: {
    targetType: ServiceAlertTargetType;
    selectedAreas?: string[];
    targetAreas?: string[];
    selectedCustomerIds?: string[];
    targetCustomerIds?: string[];
  }
) {
  const customers = Array.isArray(arg1) ? arg1 : arg1.customers || [];
  const opts = Array.isArray(arg1) ? arg2! : arg1;
  const targetType = opts.targetType;
  const selectedAreas = opts.selectedAreas || opts.targetAreas || [];
  const selectedCustomerIds = opts.selectedCustomerIds || opts.targetCustomerIds || [];

  if (targetType === 'all_customers') {
    return {
      targetAreas: [] as string[],
      targetCustomerIds: customers.map((c) => c.userId),
      matchedCustomers: customers,
      excludedMissingAreaCustomers: [] as T[],
      warnings: [] as string[],
      effectiveAreaLabel: 'All Service Areas (Kalyan East 421306)',
    };
  }
  if (targetType === 'selected_customers') {
    const idSet = new Set(selectedCustomerIds.map((s) => s.trim().toLowerCase()));
    const matched = customers.filter((c) => idSet.has(c.userId.trim().toLowerCase()));
    return {
      targetAreas: [] as string[],
      targetCustomerIds: selectedCustomerIds,
      matchedCustomers: matched,
      excludedMissingAreaCustomers: [] as T[],
      warnings: [] as string[],
      effectiveAreaLabel:
        matched.length > 0 ? `${matched.length} Selected Subscriber(s)` : 'Selected Subscribers',
    };
  }

  const tokens = selectedAreas.map(normalizeTargetToken).filter(Boolean);
  const excludedMissing: T[] = [];
  const matched: T[] = [];

  for (const c of customers) {
    const haystack = normalizeTargetToken(`${c.area || ''} ${c.address || ''} ${c.pincode || ''}`);
    if (!haystack) {
      excludedMissing.push(c);
      continue;
    }
    if (tokens.some((tok) => haystack.includes(tok))) {
      matched.push(c);
    }
  }

  return {
    targetAreas: selectedAreas,
    targetCustomerIds: matched.map((c) => c.userId),
    matchedCustomers: matched,
    excludedMissingAreaCustomers: excludedMissing,
    warnings:
      excludedMissing.length > 0
        ? [`${excludedMissing.length} subscriber(s) skipped due to missing area metadata.`]
        : [],
    effectiveAreaLabel:
      selectedAreas.length > 0 ? selectedAreas.join(', ') : 'Selected Areas / PINs',
  };
}

export function isNoticeActiveAt(notice: ServiceNoticeRecord, nowMs = Date.now()): boolean {
  if (notice.status !== 'active') return false;
  const startMs = Date.parse(notice.start_at);
  if (Number.isFinite(startMs) && startMs > nowMs) return false;
  if (notice.expires_at) {
    const expMs = Date.parse(notice.expires_at);
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

export function doesNoticeAffectCustomer(
  notice: ServiceNoticeRecord,
  customer?: { userId?: string; area?: string; address?: string; pincode?: string } | null
): boolean {
  if (!customer) return true;
  if (notice.target_type === 'all_customers') return true;
  if (notice.target_type === 'selected_customers') {
    const uid = String(customer.userId || '').trim().toLowerCase();
    return Boolean(
      uid &&
        Array.isArray(notice.target_customer_ids) &&
        notice.target_customer_ids.some((id) => id.trim().toLowerCase() === uid)
    );
  }
  const haystack = normalizeTargetToken(
    `${customer.area || ''} ${customer.address || ''} ${customer.pincode || ''}`
  );
  if (!haystack) return false;
  return (notice.target_areas || []).some((a) => haystack.includes(normalizeTargetToken(a)));
}

export function computeReportsSummary(
  noticesOrParams:
    | ServiceNoticeRecord[]
    | {
        notices: ServiceNoticeRecord[];
        deliveryLogs?: NotificationDeliveryLogRecord[];
        acknowledgements?: NoticeAcknowledgementRecord[];
        subscriptions?: PushSubscriptionRecord[];
      },
  deliveryLogsArg: NotificationDeliveryLogRecord[] = [],
  acknowledgementsArg: NoticeAcknowledgementRecord[] = [],
  subscriptionsArg: PushSubscriptionRecord[] = []
) {
  const notices = Array.isArray(noticesOrParams) ? noticesOrParams : noticesOrParams.notices;
  const deliveryLogs = Array.isArray(noticesOrParams)
    ? deliveryLogsArg
    : noticesOrParams.deliveryLogs || [];
  const acknowledgements = Array.isArray(noticesOrParams)
    ? acknowledgementsArg
    : noticesOrParams.acknowledgements || [];
  const subscriptions = Array.isArray(noticesOrParams)
    ? subscriptionsArg
    : noticesOrParams.subscriptions || [];
  return {
    totalPublished: notices.length,
    activeNotices: notices.filter((n) => n.status === 'active').length,
    scheduledNotices: notices.filter((n) => n.status === 'scheduled').length,
    restoredNotices: notices.filter(
      (n) => n.status === 'restored' || n.category === 'Service Restored'
    ).length,
    closedNotices: notices.filter((n) => n.status === 'closed' || n.status === 'resolved').length,
    totalTargetedCustomers: notices.reduce(
      (sum, n) => sum + (Array.isArray(n.target_customer_ids) ? n.target_customer_ids.length : 0),
      0
    ),
    notificationAttempts: deliveryLogs.length,
    successfulDeliveries: deliveryLogs.filter((l) => l.provider_status === 'sent').length,
    failedDeliveries: deliveryLogs.filter((l) => l.provider_status === 'failed').length,
    skippedNoSubscribers: deliveryLogs.filter(
      (l) => l.provider_status === 'skipped_no_subscribers'
    ).length,
    acknowledgedCount: acknowledgements.length,
    subscribedDevicesCount: subscriptions.filter(
      (s) =>
        s.active !== false &&
        (s.permission === 'granted' || s.permission_status === 'granted' || s.is_subscribed)
    ).length,
    unsubscribedOrDeniedCount: subscriptions.filter(
      (s) => s.active === false || s.permission === 'denied' || s.permission_status === 'denied'
    ).length,
  };
}

