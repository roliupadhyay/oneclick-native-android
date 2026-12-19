import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  User,
  Wifi,
  X,
} from 'lucide-react';
import { PrePaymentLeadRecord, PrePaymentLeadStatus } from '../../types/isp';
import {
  buildPrePaymentCopyText,
  buildPrePaymentWhatsAppUrl,
  fetchOperatorPrePaymentLeads,
  getLocalCachedPrePaymentLeads,
  mergePrePaymentLeads,
  subscribeInstantLocalPrePaymentLeads,
  updatePrePaymentLeadStatus,
} from '../../utils/prePaymentLeads';
import {
  fetchAllFirestoreBookings,
  FirestoreBookingRecord,
  subscribeToFirestoreBookings,
} from '../../firestoreDb';
import {
  extractNormalizedGps,
  extractNormalizedKycItems,
  isImageDataUrl,
} from '../../utils/kycMediaUtils';
import {
  KycDocumentLightboxModal,
  KycLightboxDocument,
} from './KycDocumentLightboxModal';

interface AdminPrePaymentLeadsTabProps {
  mode: 'booking_300' | 'booking_250' | 'plan_renew';
  operatorAuthToken: string;
  compactEmbedded?: boolean;
}

function escapeCsvCell(val: string | number | undefined): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadPrePaymentCsv(
  rows: PrePaymentLeadRecord[],
  mode: 'booking_300' | 'booking_250' | 'plan_renew'
) {
  const isBooking = mode === 'booking_300' || mode === 'booking_250';
  const headers = isBooking
    ? [
          'Lead ID',
          'Full Name',
          'Mobile',
          'Area / Landmark',
          'Amount (INR)',
          'UTR Number',
          'Screenshot Uploaded',
          'Status',
          'Date & Time (IST)',
          'Source',
          'IP / City',
        ]
      : [
          'Request ID',
          'Full Name',
          'Mobile',
          'User ID',
          'Selected Plan',
          'Speed (Mbps)',
          'Duration',
          'Rate (INR)',
          'UTR Number',
          'Screenshot Uploaded',
          'Status',
          'Date & Time (IST)',
          'Source',
        ];

  const csvRows = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      (isBooking
        ? [
            r.id,
            r.fullName,
            r.mobile,
            r.areaOrLandmark || '',
            r.amount,
            r.utrNumber || 'N/A',
            r.screenshotDataUrl ? 'Yes' : 'No',
            r.status === 'paid' ? 'Paid / Done' : 'Pending',
            r.timestampIst,
            r.sourceLabel || '',
            [r.ipAddress, r.cityRegion].filter(Boolean).join(' · '),
          ]
        : [
            r.id,
            r.fullName,
            r.mobile,
            r.userId || 'Not Provided',
            r.planName || '',
            r.speedMbps ?? '',
            r.durationLabel || '',
            r.amount,
            r.utrNumber || 'N/A',
            r.screenshotDataUrl ? 'Yes' : 'No',
            r.status === 'paid' ? 'Paid / Done' : 'Pending',
            r.timestampIst,
            r.sourceLabel || '',
          ]
      )
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob(['\uFEFF' + csvRows.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = isBooking
    ? `oneclick-300-booking-leads-${new Date().toISOString().slice(0, 10)}.csv`
    : `oneclick-plan-renewal-requests-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminPrePaymentLeadsTab: React.FC<AdminPrePaymentLeadsTabProps> = ({
  mode,
  operatorAuthToken,
  compactEmbedded = false,
}) => {
  const isBookingMode = mode === 'booking_300' || mode === 'booking_250';
  const [serverRows, setServerRows] = useState<PrePaymentLeadRecord[]>([]);
  const [firestoreBookings, setFirestoreBookings] = useState<FirestoreBookingRecord[]>([]);
  const [localRows, setLocalRows] = useState<PrePaymentLeadRecord[]>(() =>
    getLocalCachedPrePaymentLeads()
  );
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PrePaymentLeadStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<KycLightboxDocument | null>(null);

  const loadServerLeads = useCallback(async () => {
    setLocalRows(getLocalCachedPrePaymentLeads());
    setLoading(true);
    try {
      const tasks: Promise<void>[] = [];
      if (operatorAuthToken) {
        tasks.push(
          fetchOperatorPrePaymentLeads(operatorAuthToken).then((res) => {
            if (!res.error) {
              setServerRows(res.leads);
            }
          })
        );
      }
      if (isBookingMode) {
        tasks.push(
          fetchAllFirestoreBookings(150).then((res) => {
            if (Array.isArray(res.records)) {
              setFirestoreBookings(res.records.filter(Boolean));
            }
          })
        );
      }
      await Promise.allSettled(tasks);
    } finally {
      setLoading(false);
    }
  }, [operatorAuthToken, isBookingMode]);

  useEffect(() => {
    const unsubLocal = subscribeInstantLocalPrePaymentLeads((lead) => {
      setLocalRows((prev) => [lead, ...prev.filter((item) => item.id !== lead.id)]);
    });
    const unsubFirestore = isBookingMode
      ? subscribeToFirestoreBookings((records) => {
          if (Array.isArray(records)) {
            setFirestoreBookings(records.filter(Boolean));
          }
        }, 150)
      : undefined;
    return () => {
      unsubLocal();
      if (unsubFirestore) unsubFirestore();
    };
  }, [isBookingMode]);

  useEffect(() => {
    void loadServerLeads();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadServerLeads();
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [loadServerLeads]);

  const allLeadsForMode = useMemo(() => {
    const merged = mergePrePaymentLeads([], serverRows, localRows);
    if (!isBookingMode) {
      return merged.filter((item) => item.leadType === mode);
    }

    const baseBookingLeads = merged.filter(
      (item) => item.leadType === 'booking_300' || item.leadType === 'booking_250'
    );

    const fsNewConnections = firestoreBookings.filter((row) => {
      const trackKey = (row.tracking_id || row.transaction_id || '').trim();
      return row.booking_type === 'new_connection' || /^NEWBOOK/i.test(trackKey);
    });

    // Enrich matching baseBookingLeads with Firestore GPS / KYC docs and append new Android/cross-device Firestore bookings
    const matchedFsIds = new Set<string>();
    const enrichedLeads = baseBookingLeads.map((lead) => {
      const leadMob = (lead.mobile || '').replace(/\D/g, '').slice(-10);
      const match = fsNewConnections.find((row) => {
        const fsKey = String(row.id ?? row.tracking_id ?? row.transaction_id ?? '');
        if (fsKey && matchedFsIds.has(fsKey)) return false;
        const rowMob = (row.mobile || '').replace(/\D/g, '').slice(-10);
        if (lead.utrNumber && row.utr_number && lead.utrNumber === row.utr_number) return true;
        return Boolean(
          leadMob &&
            rowMob === leadMob &&
            (row.customer_name || '').trim().toLowerCase() ===
              (lead.fullName || '').trim().toLowerCase()
        );
      });
      if (!match) return lead;
      const fsKey = String(match.id ?? match.tracking_id ?? match.transaction_id ?? '');
      if (fsKey) matchedFsIds.add(fsKey);
      const mergedKycDocs = {
        ...(match.kycDocs || {}),
        ...(lead.kycDocs || {}),
      };
      return {
        ...lead,
        latitude: lead.latitude ?? match.latitude ?? match.gpsLocation?.lat,
        longitude: lead.longitude ?? match.longitude ?? match.gpsLocation?.lng,
        gpsLocation: lead.gpsLocation || match.gpsLocation,
        mapsUrl: lead.mapsUrl || match.mapsUrl,
        kycDocs: Object.keys(mergedKycDocs).length > 0 ? mergedKycDocs : lead.kycDocs,
      };
    });

    const extraFirestoreLeads: PrePaymentLeadRecord[] = [];
    for (const row of fsNewConnections) {
      const fsKey = String(row.id ?? row.tracking_id ?? row.transaction_id ?? '');
      if (fsKey && matchedFsIds.has(fsKey)) continue;
      const createdMs = row.created_at ? Date.parse(row.created_at) : Date.now();
      const safeMs = Number.isFinite(createdMs) ? createdMs : Date.now();
      const istTime = new Date(safeMs).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const isPaid =
        (row.payment_status || '').toUpperCase() === 'COMPLETED' ||
        (row.status || '').toLowerCase().includes('installed');

      extraFirestoreLeads.push({
        id: `fs-lead-${fsKey || Math.random().toString(36).slice(2)}`,
        leadType: 'booking_300',
        fullName: row.customer_name || 'Customer',
        mobile: row.mobile || '',
        areaOrLandmark: [row.address, row.pincode].filter(Boolean).join(' · ') || 'Kalyan East',
        planName: row.plan_name || 'New Fiber Connection @ ₹300',
        amount: Number(row.amount || 300),
        status: isPaid ? 'paid' : 'pending',
        createdAtMs: safeMs,
        timestampIso: row.created_at || new Date(safeMs).toISOString(),
        timestampIst: istTime,
        paytmUrl: '',
        sourceLabel:
          row.source === 'android_app' || (row.source || '').toLowerCase().includes('android')
            ? 'Official Android App (Firestore)'
            : 'Firestore Live Booking',
        utrNumber: row.utr_number,
        latitude: row.latitude ?? row.gpsLocation?.lat,
        longitude: row.longitude ?? row.gpsLocation?.lng,
        gpsLocation: row.gpsLocation,
        mapsUrl: row.mapsUrl,
        kycDocs: row.kycDocs,
      });
    }

    return [...enrichedLeads, ...extraFirestoreLeads].sort((a, b) => {
      const ta = Date.parse(a.timestampIso || '') || 0;
      const tb = Date.parse(b.timestampIso || '') || 0;
      return tb - ta;
    });
  }, [serverRows, localRows, firestoreBookings, isBookingMode, mode]);

  const counts = useMemo(() => {
    const pending = allLeadsForMode.filter((l) => l.status !== 'paid').length;
    const paid = allLeadsForMode.filter((l) => l.status === 'paid').length;
    return {
      total: allLeadsForMode.length,
      pending,
      paid,
    };
  }, [allLeadsForMode]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLeadsForMode.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (!q) return true;
      return (
        lead.fullName.toLowerCase().includes(q) ||
        lead.mobile.toLowerCase().includes(q) ||
        (lead.areaOrLandmark || '').toLowerCase().includes(q) ||
        (lead.userId || '').toLowerCase().includes(q) ||
        (lead.planName || '').toLowerCase().includes(q) ||
        (lead.sourceLabel || '').toLowerCase().includes(q)
      );
    });
  }, [allLeadsForMode, statusFilter, searchQuery]);

  const handleCopyDetails = async (lead: PrePaymentLeadRecord) => {
    const text = buildPrePaymentCopyText(lead);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore clipboard fallback error
      }
      document.body.removeChild(ta);
    }
    setCopiedId(lead.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === lead.id ? null : prev));
    }, 2000);
  };

  const [editingUtrLead, setEditingUtrLead] = useState<PrePaymentLeadRecord | null>(null);
  const [editingUtrValue, setEditingUtrValue] = useState<string>('');
  const [editingStatusValue, setEditingStatusValue] = useState<PrePaymentLeadStatus>('pending');
  const [savingUtr, setSavingUtr] = useState<boolean>(false);
  const [viewingScreenshot, setViewingScreenshot] = useState<{ url: string; name?: string } | null>(null);

  const handleOpenEditUtrModal = (lead: PrePaymentLeadRecord) => {
    setEditingUtrLead(lead);
    setEditingUtrValue(lead.utrNumber || '');
    setEditingStatusValue(lead.status);
  };

  const handleSaveUtrModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUtrLead) return;
    setSavingUtr(true);
    const cleanUtr = editingUtrValue.trim();
    const nextStatus = editingStatusValue;
    await updatePrePaymentLeadStatus(editingUtrLead.id, nextStatus, operatorAuthToken, cleanUtr || undefined);
    setLocalRows(getLocalCachedPrePaymentLeads());
    setServerRows((prev) =>
      prev.map((row) =>
        row.id === editingUtrLead.id ? { ...row, status: nextStatus, utrNumber: cleanUtr || undefined } : row
      )
    );
    setSavingUtr(false);
    setEditingUtrLead(null);
  };

  const handleToggleStatus = async (lead: PrePaymentLeadRecord) => {
    const nextStatus: PrePaymentLeadStatus = lead.status === 'paid' ? 'pending' : 'paid';
    setUpdatingId(lead.id);
    await updatePrePaymentLeadStatus(lead.id, nextStatus, operatorAuthToken);
    setLocalRows(getLocalCachedPrePaymentLeads());
    setServerRows((prev) =>
      prev.map((row) => (row.id === lead.id ? { ...row, status: nextStatus } : row))
    );
    setUpdatingId(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      {!compactEmbedded && (
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0D63C9]">
                {isBookingMode ? (
                  <PackageCheck className="h-3.5 w-3.5" />
                ) : (
                  <Wifi className="h-3.5 w-3.5" />
                )}
                <span>
                  {isBookingMode ? '₹300 Pre-Payment Leads' : 'Plan & Renewal Requests'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">
                <Flame className="h-3.5 w-3.5" />
                <span>Local Storage Live</span>
              </span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#0B1F51]">
              {isBookingMode ? '₹300 New Connection Leads' : 'Plan & Renewal Requests'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              {isBookingMode
                ? 'Har visitor jo "Book Connection @ ₹300" popup submit karta hai, uska Naam, Mobile Number aur Area turant yahan save hota hai.'
                : 'Har subscriber jo Plan / Renewal popup submit karta hai, uska Selected Plan, Rate, Mobile Number aur Optional User ID yahan dikhta hai.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadServerLeads()}
              disabled={loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => downloadPrePaymentCsv(filteredLeads, mode)}
              disabled={filteredLeads.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13337D] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            {isBookingMode ? 'Total ₹300 Booking Leads' : 'Total Plan & Renewal Requests'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0B1F51] tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <p className="text-xs font-medium text-amber-800">Pending Follow-up</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-900 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <p className="text-xs font-medium text-emerald-800">Paid / Done</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-900 tabular-nums">
            {counts.paid}
          </p>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'paid', label: `Paid / Done (${counts.paid})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#0B1F51] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 md:max-w-md justify-end">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBookingMode
                  ? 'Search Name, Mobile or Area...'
                  : 'Search Name, Mobile, User ID or Plan...'
              }
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D63C9] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {compactEmbedded && (
            <>
              <button
                type="button"
                onClick={() => void loadServerLeads()}
                disabled={loading}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => downloadPrePaymentCsv(filteredLeads, mode)}
                disabled={filteredLeads.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13337D] disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredLeads.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            {isBookingMode ? (
              <PackageCheck className="h-6 w-6" />
            ) : (
              <Wifi className="h-6 w-6" />
            )}
          </div>
          <h3 className="mt-3 font-display text-base font-bold text-[#0B1F51]">
            {allLeadsForMode.length === 0
              ? isBookingMode
                ? 'Abhi tak koi ₹300 Connection Lead nahi aayi'
                : 'Abhi tak koi Plan / Renewal Request nahi aayi'
              : 'No matching entries for current filter'}
          </h3>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            {isBookingMode
              ? 'Jab bhi koi customer website par "Book Connection @ ₹300" popup bharega, uski details turant yahan dikhengi.'
              : 'Jab bhi koi subscriber "Pay / Renew Now" ya "Renew Plan" popup bharega, uski details turant yahan dikhengi.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Mobile Number</th>
                  {isBookingMode ? (
                    <>
                      <th className="py-3 px-4">Area &amp; GPS Location</th>
                      <th className="py-3 px-4">KYC Documents</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4">User ID</th>
                      <th className="py-3 px-4">Selected Plan &amp; Rate</th>
                    </>
                  )}
                  <th className="py-3 px-4">Proof (UTR / Screenshot)</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLeads.map((lead) => {
                  const isPaid = lead.status === 'paid';
                  const isCopied = copiedId === lead.id;
                  const isBusy = updatingId === lead.id;
                  const leadGps = extractNormalizedGps(lead);
                  const leadKycItems = extractNormalizedKycItems(lead);

                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B1F51]/10 text-[#0B1F51]">
                            <User className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{lead.fullName}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate max-w-[210px]">
                              {lead.sourceLabel ||
                                (isBookingMode ? '₹300 Quick Booking' : 'Plan Renewal Popup')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <a
                          href={`tel:${lead.mobile}`}
                          className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#0D63C9] hover:underline tabular-nums whitespace-nowrap"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span>{lead.mobile}</span>
                        </a>
                      </td>

                      {isBookingMode ? (
                        <>
                          <td className="py-3.5 px-4 align-top space-y-1.5 min-w-[210px]">
                            <div className="flex items-start gap-1.5 text-slate-700">
                              <MapPin className="h-3.5 w-3.5 text-[#F96302] shrink-0 mt-0.5" />
                              <span className="text-xs sm:text-sm font-medium">
                                {lead.areaOrLandmark || 'Kalyan East'}
                              </span>
                            </div>
                            {leadGps.mapsUrl && (
                              <div className="space-y-0.5">
                                <a
                                  href={leadGps.mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition-colors"
                                >
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  <span>Open Customer GPS Location on Map</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                                {leadGps.coordLabel && (
                                  <p className="font-mono text-[10px] text-slate-500">
                                    GPS: {leadGps.coordLabel}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-top min-w-[180px]">
                            {leadKycItems.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {leadKycItems.map((item) => (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() =>
                                      setPreviewDoc({
                                        customerName: lead.fullName,
                                        label: item.label,
                                        dataUrl: item.dataUrl,
                                        fileName: item.fileName,
                                        fileType: item.fileType,
                                        fileSizeKb: item.fileSizeKb,
                                        uploadedAt: item.uploadedAt,
                                      })
                                    }
                                    className="flex flex-col items-center rounded-md border border-slate-200 bg-slate-50 p-1 hover:border-[#0D63C9] hover:bg-blue-50/50 transition-colors cursor-pointer"
                                    title={`Zoom / Download ${item.label}`}
                                  >
                                    {isImageDataUrl(item.dataUrl, item.fileType) ? (
                                      <img
                                        src={item.dataUrl}
                                        alt={`${lead.fullName} ${item.label}`}
                                        className="h-10 w-14 rounded object-cover border border-slate-200 bg-white"
                                      />
                                    ) : (
                                      <div className="h-10 w-14 rounded border border-dashed border-slate-300 bg-white flex items-center justify-center text-[#0D63C9]">
                                        <FileText className="h-4 w-4" />
                                      </div>
                                    )}
                                    <span className="mt-0.5 text-[9px] font-bold text-[#0B1F51] max-w-[60px] truncate">
                                      {item.label.replace(' (Electricity Bill)', '')}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">No KYC photos</span>
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3.5 px-4 align-top">
                            {lead.userId ? (
                              <span className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-[#0B1F51]">
                                {lead.userId}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">Not Provided</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-top">
                            <p className="font-semibold text-[#0B1F51] text-xs sm:text-sm">
                              {lead.planName || `${lead.speedMbps || 100} Mbps Fiber`}
                            </p>
                            <p className="mt-0.5 font-mono text-xs font-bold text-[#F96302] tabular-nums">
                              {lead.durationLabel ? `${lead.durationLabel} · ` : ''}₹
                              {lead.amount.toLocaleString('en-IN')}
                            </p>
                          </td>
                        </>
                      )}

                      {/* Proof (UTR / Screenshot) Column */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1.5 min-w-[150px]">
                          {lead.screenshotDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewingScreenshot({
                                  url: lead.screenshotDataUrl!,
                                  name: lead.screenshotName,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-xs font-semibold text-[#002970] hover:bg-sky-100 cursor-pointer"
                            >
                              <Camera className="h-3.5 w-3.5 text-[#00BAF2]" />
                              <span>Screenshot</span>
                              <Eye className="h-3 w-3 text-sky-600" />
                            </button>
                          )}

                          {lead.utrNumber ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-[#0B1F51] bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">
                                UTR: {lead.utrNumber}
                              </span>
                              <button
                                type="button"
                                title="Copy UTR"
                                onClick={() => {
                                  navigator.clipboard?.writeText(lead.utrNumber || '');
                                  setCopiedId(`utr-${lead.id}`);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                className="text-slate-500 hover:text-slate-800 cursor-pointer p-0.5"
                              >
                                {copiedId === `utr-${lead.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          ) : !lead.screenshotDataUrl ? (
                            <span className="text-[11px] text-slate-400 italic">No proof yet</span>
                          ) : null}

                          <div>
                            <button
                              type="button"
                              onClick={() => handleOpenEditUtrModal(lead)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D63C9] hover:underline cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>{lead.utrNumber ? 'Edit UTR' : '+ Enter UTR'}</span>
                            </button>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {lead.timestampIst}
                        </p>
                        {(lead.cityRegion || lead.deviceType) && (
                          <p className="mt-0.5 text-[11px] text-slate-400 truncate max-w-[160px]">
                            {[lead.cityRegion, lead.deviceType].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                            isPaid
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          )}
                          <span>{isPaid ? 'Paid / Done' : 'Pending'}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyDetails(lead)}
                            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              isCopied
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                : 'border-slate-300 bg-white text-[#0B1F51] hover:bg-slate-50'
                            }`}
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{isCopied ? 'Copied!' : 'Copy Details'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(lead)}
                            disabled={isBusy}
                            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                              isPaid
                                ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                : 'bg-[#0B1F51] text-white hover:bg-[#13337D]'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isPaid ? 'Mark Pending' : 'Paid / Done'}</span>
                          </button>

                          <a
                            href={buildPrePaymentWhatsAppUrl(lead)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredLeads.map((lead) => {
              const isPaid = lead.status === 'paid';
              const isCopied = copiedId === lead.id;
              const isBusy = updatingId === lead.id;
              const leadGps = extractNormalizedGps(lead);
              const leadKycItems = extractNormalizedKycItems(lead);

              return (
                <div
                  key={lead.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-base font-bold text-[#0B1F51] truncate">
                        {lead.fullName}
                      </p>
                      <a
                        href={`tel:${lead.mobile}`}
                        className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#0D63C9] tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>{lead.mobile}</span>
                      </a>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold shrink-0 ${
                        isPaid
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {isPaid ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-amber-600" />
                      )}
                      <span>{isPaid ? 'Paid / Done' : 'Pending'}</span>
                    </span>
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-xs">
                    {isBookingMode ? (
                      <div className="space-y-2">
                        <div className="flex items-start gap-1.5 text-slate-700">
                          <MapPin className="h-3.5 w-3.5 text-[#F96302] shrink-0 mt-0.5" />
                          <span>
                            <strong>Area:</strong> {lead.areaOrLandmark || 'Kalyan East'}
                          </span>
                        </div>
                        {leadGps.mapsUrl && (
                          <div className="space-y-1">
                            <a
                              href={leadGps.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
                            >
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              <span>Open Customer GPS Location on Map</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            </a>
                            {leadGps.coordLabel && (
                              <p className="font-mono text-[10px] text-slate-500 text-center">
                                GPS: {leadGps.coordLabel}
                              </p>
                            )}
                          </div>
                        )}
                        {leadKycItems.length > 0 && (
                          <div className="pt-1.5 border-t border-slate-200/80 space-y-1.5">
                            <p className="text-[11px] font-bold text-[#0B1F51]">
                              Uploaded KYC Documents ({leadKycItems.length})
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              {leadKycItems.map((item) => (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      customerName: lead.fullName,
                                      label: item.label,
                                      dataUrl: item.dataUrl,
                                      fileName: item.fileName,
                                      fileType: item.fileType,
                                      fileSizeKb: item.fileSizeKb,
                                      uploadedAt: item.uploadedAt,
                                    })
                                  }
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-left hover:border-[#0D63C9] cursor-pointer space-y-1"
                                >
                                  {isImageDataUrl(item.dataUrl, item.fileType) ? (
                                    <img
                                      src={item.dataUrl}
                                      alt={`${lead.fullName} ${item.label}`}
                                      className="h-16 w-full rounded object-cover bg-slate-50"
                                    />
                                  ) : (
                                    <div className="h-16 w-full rounded border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-[#0D63C9]">
                                      <FileText className="h-5 w-5" />
                                    </div>
                                  )}
                                  <p className="text-[10px] font-bold text-[#0B1F51] truncate">
                                    {item.label}
                                  </p>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">User ID:</span>
                          <span className="font-mono font-semibold text-[#0B1F51]">
                            {lead.userId || 'Not Provided'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Selected Plan:</span>
                          <span className="font-semibold text-[#0B1F51] text-right">
                            {lead.planName || `${lead.speedMbps || 100} Mbps`}{' '}
                            {lead.durationLabel ? `(${lead.durationLabel})` : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Rate:</span>
                          <span className="font-mono font-bold text-[#F96302] tabular-nums">
                            ₹{lead.amount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </>
                    )}

                    {/* Proof Section in Mobile Card */}
                    <div className="pt-1.5 border-t border-slate-200/80 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 font-semibold">Payment Proof:</span>
                        <div className="flex items-center gap-1.5">
                          {lead.screenshotDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewingScreenshot({
                                  url: lead.screenshotDataUrl!,
                                  name: lead.screenshotName,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#002970] cursor-pointer"
                            >
                              <Camera className="h-3 w-3 text-[#00BAF2]" />
                              <span>Screenshot</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEditUtrModal(lead)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D63C9] hover:underline cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>{lead.utrNumber ? 'Edit UTR' : '+ Enter UTR'}</span>
                          </button>
                        </div>
                      </div>
                      {lead.utrNumber && (
                        <div className="flex items-center justify-between gap-2 bg-white rounded p-1.5 border border-slate-200 font-mono text-[11px]">
                          <span className="text-slate-600">UTR Number:</span>
                          <span className="font-bold text-[#0B1F51]">{lead.utrNumber}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                      <span>Time:</span>
                      <span className="font-mono tabular-nums">{lead.timestampIst}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyDetails(lead)}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold cursor-pointer ${
                        isCopied
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-white text-[#0B1F51]'
                      }`}
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate">{isCopied ? 'Copied!' : 'Copy'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleStatus(lead)}
                      disabled={isBusy}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                        isPaid
                          ? 'border border-amber-300 bg-amber-50 text-amber-900'
                          : 'bg-[#0B1F51] text-white'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{isPaid ? 'Pending' : 'Paid'}</span>
                    </button>

                    <a
                      href={buildPrePaymentWhatsAppUrl(lead)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#16A34A] px-2 py-2 text-xs font-semibold text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">WhatsApp</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Operator UTR & Status Edit Modal */}
      {editingUtrLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={() => setEditingUtrLead(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1F51]">
                  Update UTR &amp; Payment Status
                </h3>
                <p className="text-xs text-slate-500">
                  {editingUtrLead.fullName} · {editingUtrLead.mobile}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUtrLead(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUtrModal} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-operator-utr"
                  className="block text-xs font-bold text-[#0B1F51] mb-1"
                >
                  12-digit UTR / UPI Reference Number:
                </label>
                <input
                  id="edit-operator-utr"
                  type="text"
                  value={editingUtrValue}
                  onChange={(e) => setEditingUtrValue(e.target.value)}
                  placeholder="Enter 12-digit UTR (e.g. 432109876543)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B1F51] mb-1.5">
                  Payment Status:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingStatusValue('paid')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      editingStatusValue === 'paid'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Paid / Done</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStatusValue('pending')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      editingStatusValue === 'pending'
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span>Pending</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUtrLead(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUtr}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F51] hover:bg-[#13337D] px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {savingUtr ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save UTR &amp; Status</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full-Screen Zoom & Download Modal for KYC Documents */}
      <KycDocumentLightboxModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      {/* Lightbox for Screenshot Preview */}
      {viewingScreenshot && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setViewingScreenshot(null)}
        >
          <div
            className="relative max-w-2xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden p-3 border border-slate-700 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 text-white">
              <span className="text-xs font-semibold truncate max-w-[80%]">
                {viewingScreenshot.name || 'Payment Screenshot'}
              </span>
              <button
                type="button"
                onClick={() => setViewingScreenshot(null)}
                className="rounded-full bg-white/20 p-1 hover:bg-white/30 text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={viewingScreenshot.url}
              alt="Payment Screenshot Preview"
              className="max-h-[80vh] w-auto max-w-full rounded-xl object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
};
