import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Laptop,
  MapPin,
  Monitor,
  PackageCheck,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
  User,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import {
  ActivityLogCategory,
  ActivityLogLevel,
  ActivityLogRecord,
  PrePaymentLeadRecord,
} from '../types/isp';
import {
  clearOperatorActivityLogs,
  computeActivityLogStats,
  downloadActivityLogsCsv,
  downloadActivityLogsJson,
  fetchOperatorActivityLogs,
  getLocalActivityLogs,
  subscribeInstantLocalLogs,
  subscribeOperatorLogsStream,
} from '../utils/activityLogger';
import { formatINR } from '../utils/invoiceDownload';
import { formatSyncedIstDateTime } from '../utils/serverTime';
import { AdminPrePaymentLeadsTab } from './admin/AdminPrePaymentLeadsTab';
import {
  fetchOperatorPrePaymentLeads,
  getLocalCachedPrePaymentLeads,
  mergePrePaymentLeads,
  subscribeInstantLocalPrePaymentLeads,
} from '../utils/prePaymentLeads';

interface OperatorLogsTabProps {
  operatorAuthToken: string;
}

type CategoryFilter =
  | 'all'
  | 'payment'
  | 'failed_only'
  | 'visit'
  | 'navigation_action'
  | 'auth'
  | 'booking_gps';

function getRecordTimestampMs(log: ActivityLogRecord): number {
  if (typeof log.createdAtMs === 'number' && Number.isFinite(log.createdAtMs)) {
    return log.createdAtMs;
  }
  const parsed = Date.parse(log.timestampIso || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeLogsNewestFirst(
  localRows: ActivityLogRecord[],
  serverRows: ActivityLogRecord[]
): ActivityLogRecord[] {
  const safeLocalRows = Array.isArray(localRows) ? localRows.filter(Boolean) : [];
  const safeServerRows = Array.isArray(serverRows) ? serverRows.filter(Boolean) : [];
  const byId = new Map<string, ActivityLogRecord>();
  for (const row of safeLocalRows) {
    byId.set(row.id, row);
  }
  for (const row of safeServerRows) {
    const existing = byId.get(row.id);
    if (!existing) {
      byId.set(row.id, row);
    } else {
      byId.set(row.id, {
        ...existing,
        ...row,
        ipAddress: row.ipAddress || existing.ipAddress,
        cityRegion: row.cityRegion || existing.cityRegion,
        locationArea: row.locationArea || existing.locationArea,
        metadata: { ...(existing.metadata || {}), ...(row.metadata || {}) },
      });
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a)
  );
}

export const OperatorLogsTab: React.FC<OperatorLogsTabProps> = ({ operatorAuthToken }) => {
  const [localLogs, setLocalLogs] = useState<ActivityLogRecord[]>(() => {
    const initial = getLocalActivityLogs();
    return Array.isArray(initial) ? initial.filter(Boolean) : [];
  });
  const [serverLogs, setServerLogs] = useState<ActivityLogRecord[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | ActivityLogLevel>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [logsSectionTab, setLogsSectionTab] = useState<'all_logs' | 'leads_250' | 'plan_renew'>(
    'all_logs'
  );
  const [serverPreLeads, setServerPreLeads] = useState<PrePaymentLeadRecord[]>([]);

  useEffect(() => {
    const unsubLocal = subscribeInstantLocalPrePaymentLeads((lead) => {
      if (!lead) return;
      setServerPreLeads((prev) => [lead, ...(Array.isArray(prev) ? prev : []).filter((item) => item?.id !== lead.id)]);
    });
    const safeToken = String(operatorAuthToken || '');
    if (safeToken && !safeToken.startsWith('firestore-op-')) {
      void fetchOperatorPrePaymentLeads(safeToken).then((res) => {
        if (!res?.error && Array.isArray(res?.leads)) setServerPreLeads(res.leads.filter(Boolean));
      });
    }
    return () => {
      unsubLocal();
    };
  }, [operatorAuthToken]);

  const { leads300Count, planRenewCount } = useMemo(() => {
    const merged = mergePrePaymentLeads([], serverPreLeads, getLocalCachedPrePaymentLeads());
    return {
      leads300Count: merged.filter(
        (l) => l.leadType === 'booking_300' || l.leadType === 'booking_250'
      ).length,
      planRenewCount: merged.filter((l) => l.leadType === 'plan_renew').length,
    };
  }, [serverPreLeads, logsSectionTab]);

  // 1) Instant 0ms local BroadcastChannel + Real-time Server SSE Stream
  useEffect(() => {
    const upsertLocalLog = (entry: ActivityLogRecord) => {
      setLocalLogs((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 800));
      setLastUpdated(formatSyncedIstDateTime());
    };
    const upsertServerLog = (entry: ActivityLogRecord) => {
      setServerLogs((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 800));
      setLastUpdated(formatSyncedIstDateTime());
    };
    const unsubLocal = subscribeInstantLocalLogs(upsertLocalLog);
    const unsubStream = operatorAuthToken
      ? subscribeOperatorLogsStream(operatorAuthToken, upsertServerLog)
      : () => {};
    return () => {
      unsubLocal();
      unsubStream();
    };
  }, [operatorAuthToken]);

  // 2) Server log fetch (initial load + backup reconciliation)
  const loadServerLogs = useCallback(async () => {
    setLocalLogs(getLocalActivityLogs());
    if (!operatorAuthToken) return;
    setLoading(true);
    const res = await fetchOperatorActivityLogs(operatorAuthToken, 800);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setError('');
    setServerLogs(res.logs);
    setLastUpdated(formatSyncedIstDateTime());
  }, [operatorAuthToken]);

  useEffect(() => {
    void loadServerLogs();
  }, [loadServerLogs]);

  useEffect(() => {
    if (!autoRefresh || !operatorAuthToken) return;
    const id = window.setInterval(() => {
      void loadServerLogs();
    }, 30000);
    return () => window.clearInterval(id);
  }, [autoRefresh, operatorAuthToken, loadServerLogs]);

  const logs = useMemo(
    () => mergeLogsNewestFirst(localLogs, serverLogs),
    [localLogs, serverLogs]
  );

  const stats = useMemo(() => computeActivityLogStats(logs), [logs]);

  const handleClearLogs = async () => {
    setClearing(true);
    const res = await clearOperatorActivityLogs(operatorAuthToken);
    setClearing(false);
    setConfirmClear(false);
    if (res.ok) {
      setLocalLogs([]);
      setServerLogs(res.logs);
    } else if (res.error) {
      setError(res.error);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (categoryFilter === 'payment' && log.category !== 'payment') return false;
      if (
        categoryFilter === 'failed_only' &&
        !(
          log.level === 'error' ||
          log.category === 'error' ||
          log.paymentStatus === 'failed' ||
          log.paymentStatus === 'error' ||
          log.paymentStatus === 'cancelled' ||
          Boolean(log.failureReason)
        )
      ) {
        return false;
      }
      if (categoryFilter === 'visit' && log.category !== 'visit') return false;
      if (
        categoryFilter === 'navigation_action' &&
        log.category !== 'navigation' &&
        log.category !== 'action'
      ) {
        return false;
      }
      if (categoryFilter === 'auth' && log.category !== 'auth') return false;
      if (
        categoryFilter === 'booking_gps' &&
        log.category !== 'booking' &&
        log.category !== 'gps'
      ) {
        return false;
      }

      if (levelFilter !== 'all' && log.level !== levelFilter) return false;

      if (!q) return true;
      const haystack = [
        log.title,
        log.message,
        log.eventType,
        log.page,
        log.path,
        log.customerName,
        log.customerUserId,
        log.customerMobile,
        log.utrNumber,
        log.trackingNumber,
        log.planName,
        log.failureReason,
        log.errorCode,
        log.ipAddress,
        log.deviceType,
        log.os,
        log.browser,
        log.cityRegion,
        log.locationArea,
        log.pincode,
        log.locationSource,
        typeof log.latitude === 'number' ? String(log.latitude) : '',
        typeof log.longitude === 'number' ? String(log.longitude) : '',
        log.targetUrl,
        log.sessionId,
        log.referrer,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [logs, categoryFilter, levelFilter, searchQuery]);

  const getBadgeStyle = (log: ActivityLogRecord) => {
    if (log.category === 'payment') {
      if (log.paymentStatus === 'success') {
        return {
          label: 'PAYMENT SUCCESS',
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      }
      if (log.paymentStatus === 'pending_verification') {
        return {
          label: 'UTR SUBMITTED',
          cls: 'bg-amber-50 text-amber-800 border-amber-200',
        };
      }
      if (log.paymentStatus === 'cancelled') {
        return {
          label: 'PAYMENT CANCELLED',
          cls: 'bg-orange-50 text-orange-800 border-orange-200',
        };
      }
      if (log.paymentStatus === 'failed' || log.paymentStatus === 'error') {
        return {
          label: log.paymentStatus === 'error' ? 'PAYMENT ERROR' : 'PAYMENT FAILED',
          cls: 'bg-red-50 text-red-800 border-red-200',
        };
      }
      return {
        label: 'PAYMENT STARTED',
        cls: 'bg-blue-50 text-[#0D63C9] border-blue-200',
      };
    }

    if (log.eventType === 'inactivity_auto_logout') {
      return {
        label: 'AUTO-LOGOUT (4M)',
        cls: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    }

    if (log.eventType === 'payment_fill_auto_saved') {
      return {
        label: 'AUTO-COPIED (0s)',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      };
    }

    if (log.eventType === 'whatsapp_owner_shared') {
      return {
        label: 'WHATSAPP OPERATOR',
        cls: 'bg-green-50 text-green-800 border-green-300',
      };
    }

    const map: Record<ActivityLogCategory, { label: string; cls: string }> = {
      visit: { label: 'SITE VISIT', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
      navigation: { label: 'PAGE VIEW', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
      action: { label: 'USER ACTION', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
      payment: { label: 'PAYMENT', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
      auth: {
        label: log.level === 'success' ? 'LOGIN SUCCESS' : 'AUTH / LOGIN',
        cls:
          log.level === 'warning' || log.level === 'error'
            ? 'bg-red-50 text-red-800 border-red-200'
            : 'bg-purple-50 text-purple-800 border-purple-200',
      },
      booking: { label: 'BOOKING', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
      gps: {
        label:
          log.eventType === 'gps_location_activated'
            ? 'GPS LIVE'
            : log.eventType === 'gps_live_access_ping'
              ? 'GPS TRACKING'
              : log.eventType === 'gps_permission_denied' ||
                  log.eventType === 'gps_location_unavailable'
                ? 'GPS FALLBACK'
                : log.level === 'warning'
                  ? 'GPS OUTSIDE 421306'
                  : 'GPS 421306',
        cls:
          log.level === 'warning'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : log.eventType === 'gps_live_access_ping'
              ? 'bg-teal-50 text-teal-800 border-teal-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
      error: { label: 'APP ERROR', cls: 'bg-red-50 text-red-800 border-red-200' },
    };
    return map[log.category] || map.action;
  };

  const renderDeviceIcon = (deviceType?: ActivityLogRecord['deviceType']) => {
    if (deviceType === 'Mobile') return <Smartphone className="h-3.5 w-3.5 text-slate-500" />;
    if (deviceType === 'Tablet') return <Tablet className="h-3.5 w-3.5 text-slate-500" />;
    return <Laptop className="h-3.5 w-3.5 text-slate-500" />;
  };

  const categoryTabs: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: `All (${logs.length})` },
    {
      id: 'payment',
      label: `Payments (${logs.filter((l) => l.category === 'payment').length})`,
    },
    {
      id: 'failed_only',
      label: `Failed / Errors (${
        logs.filter(
          (l) =>
            l.level === 'error' ||
            l.category === 'error' ||
            l.paymentStatus === 'failed' ||
            l.paymentStatus === 'error' ||
            l.paymentStatus === 'cancelled' ||
            Boolean(l.failureReason)
        ).length
      })`,
    },
    { id: 'visit', label: `Site Visits (${logs.filter((l) => l.category === 'visit').length})` },
    {
      id: 'navigation_action',
      label: `Actions & Clicks (${
        logs.filter((l) => l.category === 'navigation' || l.category === 'action').length
      })`,
    },
    { id: 'auth', label: `Login / Auth (${logs.filter((l) => l.category === 'auth').length})` },
    {
      id: 'booking_gps',
      label: `Bookings & GPS (${
        logs.filter((l) => l.category === 'booking' || l.category === 'gps').length
      })`,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0D63C9]">
              <Activity className="h-3.5 w-3.5" />
              <span>Live Site, Visitor &amp; Payment Logs</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">
              <Flame className="h-3.5 w-3.5" />
              <span>Local Storage Live ({logs.length})</span>
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-[#0B1F51]">
            Activity &amp; Payment Logs
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Har visitor ka area/location, device/OS/browser, har Paytm link / plan click, login
            events aur payment proofs browser localStorage aur server me live record hote hain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              autoRefresh
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span>{autoRefresh ? 'Auto-Sync ON' : 'Auto-Sync OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadServerLogs()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => downloadActivityLogsCsv(filteredLogs)}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13337D] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => downloadActivityLogsJson(filteredLogs)}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs">
              <span className="font-semibold text-red-800">Clear all logs?</span>
              <button
                type="button"
                onClick={() => void handleClearLogs()}
                disabled={clearing}
                className="rounded bg-red-600 px-2 py-0.5 font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                {clearing ? '...' : 'Yes'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                No
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Sub-Tabs inside Site & Activity Logs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setLogsSectionTab('all_logs')}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            logsSectionTab === 'all_logs'
              ? 'bg-[#0B1F51] text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>All Live Logs ({logs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setLogsSectionTab('leads_250')}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            logsSectionTab === 'leads_250'
              ? 'bg-[#F96302] text-white'
              : 'border border-orange-200 bg-orange-50/70 text-[#C2410C] hover:bg-orange-100'
          }`}
        >
          <PackageCheck className="h-3.5 w-3.5" />
          <span>₹300 New Connection Leads ({leads300Count})</span>
        </button>

        <button
          type="button"
          onClick={() => setLogsSectionTab('plan_renew')}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            logsSectionTab === 'plan_renew'
              ? 'bg-[#0D63C9] text-white'
              : 'border border-blue-200 bg-blue-50/70 text-[#0B1F51] hover:bg-blue-100'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span>Plan &amp; Renewal Requests ({planRenewCount})</span>
        </button>
      </div>

      {logsSectionTab === 'leads_250' ? (
        <AdminPrePaymentLeadsTab
          mode="booking_300"
          operatorAuthToken={operatorAuthToken}
          compactEmbedded
        />
      ) : logsSectionTab === 'plan_renew' ? (
        <AdminPrePaymentLeadsTab
          mode="plan_renew"
          operatorAuthToken={operatorAuthToken}
          compactEmbedded
        />
      ) : (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500">Total Logs &amp; Visitors</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#0B1F51] tabular-nums">
            {stats.total}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {stats.uniqueSessions} sessions · {stats.uniqueIps} IPs
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold text-indigo-700">Site Visits</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-900 tabular-nums">
            {stats.visits}
          </p>
          <p className="mt-0.5 text-[11px] text-indigo-700/80">
            {lastUpdated ? `Last synced ${lastUpdated}` : 'Live visitor capture'}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold text-emerald-700">Payment Success / UTR</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-800 tabular-nums">
            {stats.paymentsSuccess + stats.paymentsPending}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700/90">
            {stats.paymentsSuccess} approved · {stats.paymentsPending} pending UTR
          </p>
        </div>

        <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold text-red-700">Payment Failed &amp; Errors</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-red-700 tabular-nums">
            {stats.paymentsFailed}
          </p>
          <p className="mt-0.5 text-[11px] text-red-700/90">
            {stats.errors} total error events tracked
          </p>
        </div>
      </div>



      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center gap-2"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filters + Search Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {categoryTabs.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? tab.id === 'failed_only'
                      ? 'bg-red-600 text-white shadow-2xs'
                      : 'bg-[#0B1F51] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-9 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user name, User ID, mobile, IP address, city/area, plan name, Paytm link, failure reason..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-8 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Filter by severity level"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as 'all' | ActivityLogLevel)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 focus:border-[#0D63C9] focus:outline-none"
            >
              <option value="all">All Levels</option>
              <option value="error">Errors &amp; Failures Only</option>
              <option value="warning">Warnings / Cancelled</option>
              <option value="success">Success Only</option>
              <option value="info">Info / Visits &amp; Clicks</option>
            </select>
          </div>
        </div>
      </div>

      {/* Log Stream List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="border-b border-slate-200 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <p className="text-xs font-bold text-[#0B1F51]">
            Showing {filteredLogs.length} of {logs.length} activity logs (Newest first)
          </p>
          <p className="text-[11px] text-slate-500">
            Click <strong className="text-[#0B1F51]">Details</strong> on any entry to inspect full
            visitor, IP, device &amp; action metadata
          </p>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Activity className="mx-auto h-9 w-9 text-slate-300" />
            <p className="text-sm font-semibold text-[#0B1F51]">
              {logs.length === 0 ? 'No activity logs recorded yet' : 'No logs match your filter'}
            </p>
            <p className="text-xs text-slate-500">
              {logs.length === 0
                ? 'As visitors browse the website, click Paytm links, check GPS, log in, or raise complaints, every event will appear here live.'
                : 'Try clearing the search box or switching to All categories.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
            {filteredLogs.map((log) => {
              const badge = getBadgeStyle(log);
              const isExpanded = expandedLogId === log.id;
              const isFailure =
                log.level === 'error' ||
                log.paymentStatus === 'failed' ||
                log.paymentStatus === 'error' ||
                Boolean(log.failureReason);
              const areaSummary = [log.cityRegion, log.locationArea, log.pincode ? `PIN ${log.pincode}` : '']
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={log.id}
                  className={`p-3.5 sm:p-4 transition-colors ${
                    isFailure ? 'bg-red-50/25 hover:bg-red-50/40' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {/* Top Badges + Time */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badge.cls}`}
                        >
                          {log.level === 'error' ? (
                            <XCircle className="h-3 w-3" />
                          ) : log.level === 'success' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : log.level === 'warning' ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          <span>{badge.label}</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {log.timestampIst}
                        </span>
                        {log.page && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {log.page}
                          </span>
                        )}
                        {log.planName && (
                          <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-[#0B1F51]">
                            {log.planName}
                          </span>
                        )}
                      </div>

                      {/* Title & Description */}
                      <div>
                        <p className="text-sm font-bold text-[#0B1F51] leading-snug">{log.title}</p>
                        {log.message && (
                          <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                            {log.message}
                          </p>
                        )}
                      </div>

                      {/* Prominent Payment / Failure Reason Callout */}
                      {(log.failureReason ||
                        log.errorCode ||
                        typeof log.paymentAmount === 'number') && (
                        <div
                          className={`rounded-lg border px-3 py-2 text-xs space-y-1 ${
                            isFailure
                              ? 'border-red-200 bg-red-50 text-red-900'
                              : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            {typeof log.paymentAmount === 'number' && (
                              <span className="inline-flex items-center gap-1 font-mono font-bold">
                                <CreditCard className="h-3.5 w-3.5" />
                                {formatINR(log.paymentAmount)}
                              </span>
                            )}
                            {log.planName && <span className="font-semibold">{log.planName}</span>}
                            {Boolean(log.utrNumber || log.metadata?.utrNumber) && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-800">
                                <strong>UTR:</strong> {log.utrNumber || String(log.metadata?.utrNumber)}
                              </span>
                            )}
                            {Boolean(log.metadata?.hasScreenshot || log.metadata?.screenshotName) && (
                              <span className="inline-flex items-center gap-1 rounded bg-sky-100 border border-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-[#002970]">
                                📸 Screenshot Attached
                              </span>
                            )}
                            {log.trackingNumber && (
                              <span className="font-mono text-[11px]">
                                Track: {log.trackingNumber}
                              </span>
                            )}
                            {log.errorCode && (
                              <span className="rounded bg-red-100 border border-red-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-800">
                                {log.errorCode}
                              </span>
                            )}
                          </div>
                          {log.failureReason && (
                            <p className="font-semibold text-red-800">
                              Reason: {log.failureReason}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Compact Visitor + User Strip */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <User className="h-3 w-3 text-[#0D63C9]" />
                          {log.customerName || log.customerUserId
                            ? `${log.customerName || 'User'}${
                                log.customerUserId ? ` (${log.customerUserId})` : ''
                              }${log.customerMobile ? ` · ${log.customerMobile}` : ''}`
                            : log.userRole === 'operator'
                              ? 'Operator Admin'
                              : 'Guest Visitor'}
                        </span>

                        {log.ipAddress && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                            <Globe className="h-3 w-3 text-slate-400" />
                            {log.ipAddress}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1">
                          {renderDeviceIcon(log.deviceType)}
                          <span>
                            {log.deviceType || 'Unknown'} · {log.os || 'Unknown OS'} ·{' '}
                            {log.browser || 'Browser'}
                          </span>
                        </span>

                        {log.networkType && (
                          <span className="inline-flex items-center gap-1">
                            <Wifi className="h-3 w-3 text-slate-400" />
                            {log.networkType}
                          </span>
                        )}

                        {areaSummary && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#0B1F51]">
                            <MapPin className="h-3 w-3 text-[#F96302]" />
                            {areaSummary}
                          </span>
                        )}

                        {typeof log.latitude === 'number' && typeof log.longitude === 'number' && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                            <span>
                              GPS: {log.latitude}, {log.longitude}
                              {typeof log.locationAccuracyMeters === 'number'
                                ? ` (±${log.locationAccuracyMeters}m)`
                                : ''}
                            </span>
                            <a
                              href={`https://maps.google.com/?q=${log.latitude},${log.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-sans text-[10px] font-bold text-[#0D63C9] hover:underline"
                            >
                              <span>Map</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      aria-expanded={isExpanded}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                        isExpanded
                          ? 'border-[#0B1F51] bg-[#0B1F51] text-white'
                          : 'border-slate-300 bg-white text-[#0B1F51] hover:bg-slate-100'
                      }`}
                    >
                      <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Expanded Full Visitor & Event Details Inspector */}
                  {isExpanded && (
                    <div className="mt-3 rounded-xl border border-blue-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/40 p-3.5 sm:p-4 text-xs space-y-3 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <p className="font-display text-xs font-bold uppercase tracking-wider text-[#0B1F51]">
                          Full Visitor &amp; Event Details
                        </p>
                        <span className="font-mono text-[10px] text-slate-500">
                          Log ID: {log.id}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Exact Action Performed
                          </span>
                          <p className="mt-0.5 font-semibold text-[#0B1F51]">{log.title}</p>
                          {log.message && (
                            <p className="mt-0.5 text-[11px] text-slate-600">{log.message}</p>
                          )}
                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                            Event: {log.eventType}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Timestamp (IST &amp; ISO)
                          </span>
                          <p className="mt-0.5 font-mono font-semibold text-slate-800">
                            {log.timestampIst}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500 break-all">
                            {log.timestampIso}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            Page: {log.page || 'Website'}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            User / Customer Identity
                          </span>
                          <p className="mt-0.5 font-semibold text-[#0B1F51]">
                            {log.customerName ||
                              (log.userRole === 'operator' ? 'Operator Admin' : 'Guest Visitor')}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-700">
                            Role: {(log.userRole || 'guest').toUpperCase()}
                            {log.customerUserId ? ` · ID: ${log.customerUserId}` : ''}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-700">
                            Mobile: {log.customerMobile || 'Not provided'}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            IP Address &amp; Network
                          </span>
                          <p className="mt-0.5 font-mono font-semibold text-slate-900">
                            {log.ipAddress || 'Client Only / Pending IP'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            Network: {log.networkType || 'Standard Broadband / Cellular'}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500 break-all">
                            Session: {log.sessionId}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            GPS &amp; Current Location Details
                          </span>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {log.cityRegion || log.locationArea || 'Not captured'}
                          </p>
                          {log.locationArea && log.cityRegion && log.locationArea !== log.cityRegion && (
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              Locality: {log.locationArea}
                            </p>
                          )}
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            PIN: {log.pincode || '—'} · Source:{' '}
                            <strong className="uppercase">{log.locationSource || 'auto'}</strong> · TZ:{' '}
                            {log.timezone || '—'}
                          </p>
                          {typeof log.latitude === 'number' && typeof log.longitude === 'number' && (
                            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-emerald-800">
                              <span>
                                {log.latitude}, {log.longitude}
                                {typeof log.locationAccuracyMeters === 'number'
                                  ? ` (±${log.locationAccuracyMeters}m)`
                                  : ''}
                              </span>
                              <a
                                href={`https://maps.google.com/?q=${log.latitude},${log.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-sans text-[11px] font-bold text-[#0D63C9] hover:underline"
                              >
                                <MapPin className="h-3 w-3" />
                                <span>Open Map</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Device, OS, Browser &amp; Screen
                          </span>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {log.deviceType || 'Unknown'} · {log.os || 'Unknown OS'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-700">
                            Browser: {log.browser || 'Unknown'}
                          </p>
                          <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                            <Monitor className="h-3 w-3 text-slate-400" />
                            <span>
                              Screen {log.screenSize || '—'} · View {log.viewportSize || '—'}
                            </span>
                          </p>
                        </div>

                        {(log.planName ||
                          typeof log.paymentAmount === 'number' ||
                          log.paymentMethod ||
                          log.targetUrl ||
                          log.utrNumber ||
                          log.trackingNumber) && (
                          <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2.5">
                            <span className="text-[10px] font-bold uppercase text-[#0D63C9]">
                              Plan, Payment &amp; Link Redirect
                            </span>
                            {log.planName && (
                              <p className="mt-0.5 font-semibold text-[#0B1F51]">
                                Plan: {log.planName}
                              </p>
                            )}
                            {typeof log.paymentAmount === 'number' && (
                              <p className="mt-0.5 font-mono text-[11px] text-slate-800">
                                Amount: {formatINR(log.paymentAmount)}
                                {log.paymentStatus ? ` (${log.paymentStatus})` : ''}
                              </p>
                            )}
                            {log.paymentMethod && (
                              <p className="mt-0.5 text-[11px] text-slate-700">
                                Method: {log.paymentMethod}
                              </p>
                            )}
                            {log.utrNumber && (
                              <p className="mt-0.5 font-mono text-[11px] text-slate-800">
                                UTR: {log.utrNumber}
                              </p>
                            )}
                            {log.trackingNumber && (
                              <p className="mt-0.5 font-mono text-[11px] text-slate-800">
                                Tracking / Ticket: {log.trackingNumber}
                              </p>
                            )}
                            {log.targetUrl && (
                              <a
                                href={log.targetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#0D63C9] hover:underline break-all"
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                <span>{log.targetUrl}</span>
                              </a>
                            )}
                          </div>
                        )}

                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Referrer &amp; Page Path
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-800 break-all">
                            Referrer: {log.referrer || 'Direct Visit'}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-600 break-all">
                            Path: {log.path || '/'}
                          </p>
                        </div>

                        {(log.failureReason || log.errorCode) && (
                          <div className="rounded-lg border border-red-200 bg-red-50 p-2.5">
                            <span className="text-[10px] font-bold uppercase text-red-700">
                              Failure Reason / Error Code
                            </span>
                            {log.errorCode && (
                              <p className="mt-0.5 font-mono text-[11px] font-bold text-red-800">
                                Code: {log.errorCode}
                              </p>
                            )}
                            {log.failureReason && (
                              <p className="mt-0.5 text-[11px] font-semibold text-red-900">
                                {log.failureReason}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {log.metadata && Object.keys(log.metadata).length > 0 && (
                        <div className="border-t border-slate-200 pt-2.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Extra Fetched Data
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {Object.entries(log.metadata).map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                              >
                                <strong className="text-[#0B1F51]">{k}:</strong>{' '}
                                {v === null ? 'null' : String(v)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};
