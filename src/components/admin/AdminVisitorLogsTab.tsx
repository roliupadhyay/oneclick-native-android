import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Globe,
  Laptop,
  MapPin,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Users,
} from 'lucide-react';
import {
  fetchFirestoreVisitorLogs,
  FirestoreVisitorLogRow,
  getCachedFirestoreVisitorLogs,
  subscribeToFirestoreVisitorLogs,
} from '../../firestoreDb';

function formatIstDateTime(iso?: string): string {
  if (!iso) return 'Just now';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(parsed)) + ' IST'
    );
  } catch {
    return new Date(parsed).toLocaleString('en-IN');
  }
}

function isMobileVisitor(row: FirestoreVisitorLogRow): boolean {
  const combined = `${row.device_type || ''} ${row.device_os || ''}`.toLowerCase();
  return (
    combined.includes('mobile') ||
    combined.includes('android') ||
    combined.includes('iphone')
  );
}

function isMacBookVisitor(row: FirestoreVisitorLogRow): boolean {
  const combined = `${row.device_type || ''} ${row.device_os || ''}`.toLowerCase();
  return combined.includes('macbook') || combined.includes('mac');
}

export const AdminVisitorLogsTab: React.FC = () => {
  const [rows, setRows] = useState<FirestoreVisitorLogRow[]>(() => getCachedFirestoreVisitorLogs());
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'mobile' | 'desktop'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadVisitorLogs = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    const res = await fetchFirestoreVisitorLogs(300);
    setRows(Array.isArray(res?.rows) ? res.rows.filter(Boolean) : []);
    setNotice(res?.error || '');
    setLoading(false);
  }, []);

  useEffect(() => {
    // Silent background refresh if cached rows already render at 0ms
    void loadVisitorLogs(getCachedFirestoreVisitorLogs().length > 0);
  }, [loadVisitorLogs]);

  // Real-time Firestore subscription on `visitor_logs` collection
  useEffect(() => {
    const unsubscribe = subscribeToFirestoreVisitorLogs((incoming) => {
      setRows((prev) => {
        const idx = prev.findIndex(
          (item) => item.id !== undefined && String(item.id) === String(incoming.id)
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = incoming;
          return next;
        }
        return [incoming, ...prev];
      });
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const stats = useMemo(() => {
    let mobileCount = 0;
    let pcMacCount = 0;
    for (const row of rows) {
      if (isMobileVisitor(row)) {
        mobileCount += 1;
      } else {
        pcMacCount += 1;
      }
    }
    return {
      total: rows.length,
      mobile: mobileCount,
      pcMac: pcMacCount,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (deviceFilter === 'mobile' && !isMobileVisitor(row)) return false;
      if (deviceFilter === 'desktop' && isMobileVisitor(row)) return false;
      if (!q) return true;
      return [
        row.device_type,
        row.device_os,
        row.browser,
        row.detected_location,
        row.page_visited,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [rows, deviceFilter, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight">
            Visitor Logs
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Live website visitor tracking, device &amp; browser breakdown, and exact GPS-detected
            buildings from Firebase Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadVisitorLogs()}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-[#0A1E46] cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Visitors'}</span>
        </button>
      </div>

      {/* 3 KPI Cards: Total Visits, Mobile Users, PC / MacBook Users */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Visits
            </p>
            <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-[#0A1E46] tabular-nums">
              {stats.total}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">All recorded visitor sessions</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#0D63C9] border border-blue-100 shrink-0">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mobile Users
            </p>
            <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">
              {stats.mobile}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Android Phone &amp; iPhone visitors</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 shrink-0">
            <Smartphone className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              PC / MacBook Users
            </p>
            <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-[#F96302] tabular-nums">
              {stats.pcMac}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Windows PC &amp; MacBook visitors</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#F96302] border border-orange-100 shrink-0">
            <Laptop className="h-5 w-5" />
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
          {notice}
        </div>
      )}

      {/* Filters & Live Visitor Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search building, area, device, browser, or page..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 shrink-0">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'mobile', label: `Mobile (${stats.mobile})` },
                { id: 'desktop', label: `PC / Mac (${stats.pcMac})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeviceFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  deviceFilter === tab.id
                    ? 'bg-white text-[#0A1E46] shadow-2xs'
                    : 'text-slate-600 hover:text-[#0A1E46]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading live visitor logs from Firebase Firestore...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No visitor sessions match your current filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Device</th>
                  <th className="py-3 px-4">Browser</th>
                  <th className="py-3 px-4">Building / Location</th>
                  <th className="py-3 px-4">Page Visited</th>
                  <th className="py-3 px-4 whitespace-nowrap">Date &amp; Time (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row, index) => {
                  const mobile = isMobileVisitor(row);
                  const mac = !mobile && isMacBookVisitor(row);
                  const isExactDetected =
                    Boolean(row.detected_location) &&
                    row.detected_location.toLowerCase() !== 'kalyan east, maharashtra';

                  return (
                    <tr
                      key={String(row.id ?? `vis-row-${index}`)}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${
                            mobile
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : mac
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : 'bg-blue-50 text-[#0A1E46] border-blue-200'
                          }`}
                        >
                          {mobile ? (
                            <Smartphone className="h-3.5 w-3.5 shrink-0" />
                          ) : mac ? (
                            <Laptop className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Monitor className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{row.device_os || row.device_type || 'Device'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <Globe className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{row.browser || 'Chrome'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-start gap-1.5">
                          <MapPin
                            className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                              isExactDetected ? 'text-emerald-600' : 'text-slate-400'
                            }`}
                          />
                          <span
                            className={
                              isExactDetected
                                ? 'font-semibold text-[#0A1E46]'
                                : 'text-slate-600'
                            }
                          >
                            {row.detected_location || 'Kalyan East, Maharashtra'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {row.page_visited || '/'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] sm:text-xs text-slate-500 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>{formatIstDateTime(row.created_at)}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
