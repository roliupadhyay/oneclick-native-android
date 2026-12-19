import {
  ActivityLogCategory,
  ActivityLogLevel,
  ActivityLogRecord,
} from '../types/isp';
import { writeFirestoreDocumentViaRest } from './firestoreRest';

const LOGS_STORAGE_KEY = 'oneclick_activity_logs_v1';
const localLogSubscribers = new Set<(entry: ActivityLogRecord) => void>();

interface ActorState {
  userRole: string;
  customerId?: string;
  customerUserId?: string;
  customerName?: string;
  customerMobile?: string;
}

let currentActor: ActorState = { userRole: 'guest' };
let currentPage = 'Website Home';
let currentGpsLocation = '';

export function setActivityLoggerActor(actor: ActorState): void {
  currentActor = { ...actor };
}

export function setActivityLoggerPage(page: string): void {
  currentPage = page;
}

export function setActivityLoggerGpsLocation(
  loc:
    | string
    | {
        latitude?: number;
        longitude?: number;
        source?: string;
        area?: string;
        city?: string;
        pincode?: string;
        formattedAddress?: string;
      }
): void {
  if (typeof loc === 'string') {
    currentGpsLocation = loc;
    return;
  }
  currentGpsLocation =
    loc.formattedAddress ||
    [loc.area, loc.city, loc.pincode].filter(Boolean).join(', ') ||
    (loc.latitude !== undefined && loc.longitude !== undefined
      ? `${loc.latitude}, ${loc.longitude}`
      : '');
}

export function getLocalActivityLogs(): ActivityLogRecord[] {
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ActivityLogRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalActivityLogs(logs: ActivityLogRecord[]): void {
  try {
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, 250)));
  } catch {}
}

export interface LogActivityInput {
  category?: ActivityLogCategory;
  level?: ActivityLogLevel;
  eventType?: string;
  title?: string;
  action?: string;
  message?: string;
  details?: string;
  userRole?: string;
  customerId?: string;
  customerUserId?: string;
  customerName?: string;
  customerMobile?: string;
  locationArea?: string;
  cityRegion?: string;
  pincode?: string;
  planName?: string;
  paymentAmount?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  utrNumber?: string;
  trackingNumber?: string;
  failureReason?: string;
  errorCode?: string;
  page?: string;
  targetUrl?: string;
  latitude?: number;
  longitude?: number;
  locationAccuracyMeters?: number;
  locationSource?: string;
  metadata?: Record<string, unknown>;
}

export function logActivity(input: LogActivityInput): ActivityLogRecord {
  const nowMs = Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const ist = new Date(nowMs).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const record: ActivityLogRecord = {
    id: `act-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    action: input.title || input.action || input.eventType || 'Activity',
    title: input.title || input.action || input.eventType || 'Activity',
    message: input.message || input.details || input.failureReason || '',
    eventType: input.eventType || input.action || 'activity',
    category: input.category || 'system',
    level: input.level || 'info',
    userRole: input.userRole || currentActor.userRole || 'guest',
    actor:
      input.customerUserId ||
      input.customerName ||
      currentActor.customerUserId ||
      currentActor.customerName ||
      input.userRole ||
      currentActor.userRole ||
      'guest',
    page: input.page || currentPage,
    path: input.page || currentPage,
    details: input.message || input.details || input.failureReason || '',
    customerId: input.customerId || currentActor.customerId,
    customerUserId: input.customerUserId || currentActor.customerUserId,
    customerName: input.customerName || currentActor.customerName,
    customerMobile: input.customerMobile || currentActor.customerMobile,
    planName: input.planName,
    paymentAmount: input.paymentAmount,
    paymentStatus: input.paymentStatus,
    paymentMethod: input.paymentMethod,
    utrNumber: input.utrNumber,
    trackingNumber: input.trackingNumber,
    failureReason: input.failureReason,
    errorCode: input.errorCode,
    cityRegion: input.cityRegion || 'Kalyan East',
    locationArea: input.locationArea || currentGpsLocation || undefined,
    pincode: input.pincode,
    gpsLocation: input.locationArea || currentGpsLocation || undefined,
    latitude: input.latitude,
    longitude: input.longitude,
    locationAccuracyMeters: input.locationAccuracyMeters,
    locationSource: input.locationSource,
    targetUrl: input.targetUrl,
    deviceType:
      typeof navigator !== 'undefined' && /Android|Mobile/i.test(navigator.userAgent)
        ? 'Mobile'
        : 'Web',
    metadata: input.metadata,
    createdAt,
    createdAtMs: nowMs,
    timestampIso: createdAt,
    timestampIst: ist,
    timestampMs: nowMs,
  };

  const next = [record, ...getLocalActivityLogs()].slice(0, 250);
  saveLocalActivityLogs(next);
  for (const sub of localLogSubscribers) {
    try {
      sub(record);
    } catch {}
  }

  if (input.level === 'error' || input.category === 'payment' || input.category === 'auth') {
    void writeFirestoreDocumentViaRest('activity_logs', record.id, {
      ...record,
    }).catch(() => {});
  }

  return record;
}

export function subscribeInstantLocalLogs(
  cb: (entry: ActivityLogRecord) => void
): () => void {
  localLogSubscribers.add(cb);
  return () => {
    localLogSubscribers.delete(cb);
  };
}

export function subscribeOperatorLogsStream(
  _operatorToken: string,
  cb: (entry: ActivityLogRecord) => void,
  _onError?: (err: unknown) => void
): () => void {
  return subscribeInstantLocalLogs(cb);
}

export async function fetchOperatorActivityLogs(
  _operatorToken?: string,
  limitCount = 800
): Promise<{ ok: boolean; logs: ActivityLogRecord[]; error?: string }> {
  return {
    ok: true,
    logs: getLocalActivityLogs().slice(0, limitCount),
  };
}

export async function clearOperatorActivityLogs(
  _operatorToken?: string
): Promise<{ ok: boolean; logs: ActivityLogRecord[]; error?: string }> {
  saveLocalActivityLogs([]);
  return { ok: true, logs: [] };
}

export function computeActivityLogStats(logs: ActivityLogRecord[]) {
  const sessions = new Set<string>();
  const ips = new Set<string>();
  let errors = 0;
  let payments = 0;
  let paymentsSuccess = 0;
  let paymentsPending = 0;
  let paymentsFailed = 0;
  let auth = 0;
  let visits = 0;

  for (const l of logs) {
    if (l.sessionId) sessions.add(l.sessionId);
    if (l.ipAddress) ips.add(l.ipAddress);
    if (l.level === 'error' || l.category === 'error') errors++;
    if (l.category === 'auth') auth++;
    if (l.category === 'visit') visits++;
    if (l.category === 'payment') {
      payments++;
      if (l.paymentStatus === 'success' || l.paymentStatus === 'completed') paymentsSuccess++;
      else if (l.paymentStatus === 'failed' || l.paymentStatus === 'error' || l.paymentStatus === 'cancelled') {
        paymentsFailed++;
      } else {
        paymentsPending++;
      }
    }
  }

  return {
    total: logs.length,
    errors,
    payments,
    auth,
    visits,
    paymentsSuccess,
    paymentsPending,
    paymentsFailed,
    uniqueSessions: sessions.size || (logs.length > 0 ? 1 : 0),
    uniqueIps: ips.size,
  };
}

export function downloadActivityLogsCsv(
  logs: ActivityLogRecord[],
  filename?: string,
  _extra?: unknown
): void {
  const headers = ['Timestamp', 'Level', 'Category', 'Actor', 'Action', 'Details', 'Page'];
  const rows = logs.map((l) =>
    [
      l.createdAt,
      l.level,
      l.category,
      l.actor || '',
      l.title || l.action,
      l.message || l.details || '',
      l.page || '',
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  const csv = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `oneclick-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadActivityLogsJson(
  logs: ActivityLogRecord[],
  filename?: string,
  _extra?: unknown
): void {
  const blob = new Blob([JSON.stringify(logs, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `oneclick-activity-logs-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
