import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Loader2,
  TrendingUp,
  UserPlus,
  Users,
  Clock,
} from 'lucide-react';
import {
  BillRecord,
  ComplaintRecord,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
} from '../../types/isp';
import {
  escapeCsvCell,
  fetchOperatorDatabaseBackup,
  triggerFileDownload,
} from '../../utils/adminApi';

interface AdminReportsTabProps {
  operatorToken: string;
  customers: CustomerAccount[];
  bills: BillRecord[];
  payments: CustomerPaymentRecord[];
  bookings: ConnectionRequest[];
  complaints: ComplaintRecord[];
}

function parseDateSafe(raw?: string): Date | null {
  if (!raw) return null;
  const direct = Date.parse(raw);
  if (!Number.isNaN(direct)) return new Date(direct);
  // Handle DD/MM/YYYY or DD Mon YYYY formats cleanly
  const dmyMatch = String(raw).match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (dmyMatch && dmyMatch[3]) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3]);
    const dt = new Date(year, month, day);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({
  operatorToken,
  customers: rawCustomers,
  bills: rawBills,
  payments: rawPayments,
  bookings: rawBookings,
  complaints: rawComplaints,
}) => {
  const customers = useMemo(
    () => (Array.isArray(rawCustomers) ? rawCustomers.filter(Boolean) : []),
    [rawCustomers]
  );
  const bills = useMemo(
    () => (Array.isArray(rawBills) ? rawBills.filter(Boolean) : []),
    [rawBills]
  );
  const payments = useMemo(
    () => (Array.isArray(rawPayments) ? rawPayments.filter(Boolean) : []),
    [rawPayments]
  );
  const bookings = useMemo(
    () => (Array.isArray(rawBookings) ? rawBookings.filter(Boolean) : []),
    [rawBookings]
  );
  const complaints = useMemo(
    () => (Array.isArray(rawComplaints) ? rawComplaints.filter(Boolean) : []),
    [rawComplaints]
  );
  const [backupBusy, setBackupBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reportMetrics = useMemo(() => {
    const now = new Date();
    const todayY = now.getFullYear();
    const todayM = now.getMonth();
    const todayD = now.getDate();

    const verifiedPayments = payments.filter((p) => p.status === 'success' || !p.status);
    const verifiedBillIds = new Set(
      verifiedPayments.map((p) => p.billId).filter(Boolean)
    );
    const standalonePaidBills = bills.filter(
      (b) => b.status === 'paid' && !verifiedBillIds.has(b.id)
    );

    let dailyRevenue = 0;
    let monthlyRevenue = 0;
    let totalCollections = 0;

    for (const p of verifiedPayments) {
      const amt = Number(p.amount) || 0;
      totalCollections += amt;
      const dt = parseDateSafe(p.verifiedAt || p.paidAt);
      if (dt) {
        if (dt.getFullYear() === todayY && dt.getMonth() === todayM) {
          monthlyRevenue += amt;
          if (dt.getDate() === todayD) {
            dailyRevenue += amt;
          }
        }
      }
    }

    for (const b of standalonePaidBills) {
      const amt = Number(b.totalAmount) || 0;
      totalCollections += amt;
      const dt = parseDateSafe(b.paidDate || b.issueDate);
      if (dt) {
        if (dt.getFullYear() === todayY && dt.getMonth() === todayM) {
          monthlyRevenue += amt;
          if (dt.getDate() === todayD) {
            dailyRevenue += amt;
          }
        }
      }
    }

    const pendingUtrAmount = payments
      .filter((p) => p.status === 'pending_verification')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const unpaidBillsAmount = bills
      .filter((b) => b.status === 'unpaid' || b.status === 'overdue')
      .reduce((s, b) => s + (Number(b.totalAmount) || 0), 0);

    const activeCustomers = customers.filter(
      (c) => c.connectionStatus === 'active' || c.connectionStatus === 'expiring_soon'
    ).length;

    return {
      dailyRevenue: Math.round(dailyRevenue),
      monthlyRevenue: Math.round(monthlyRevenue),
      totalCollections: Math.round(totalCollections),
      pendingPaymentsAmount: Math.round(pendingUtrAmount + unpaidBillsAmount),
      activeCustomers,
      newConnectionsCount: bookings.length,
      installedConnectionsCount: bookings.filter((b) => b.status === 'installed').length,
      verifiedPaymentsCount: verifiedPayments.length,
    };
  }, [customers, bills, payments, bookings]);

  const planWiseSales = useMemo(() => {
    const speeds = [50, 100, 200, 300, 500];
    const rows = speeds.map((speed) => {
      const subs = customers.filter((c) => c.speedMbps === speed);
      const activeSubs = subs.filter(
        (c) => c.connectionStatus === 'active' || c.connectionStatus === 'expiring_soon'
      ).length;
      const verifiedTxns = payments.filter(
        (p) =>
          (p.status === 'success' || !p.status) &&
          (p.speedMbps === speed ||
            new RegExp(`\\b${speed}\\s*mbps\\b`, 'i').test(p.planName || ''))
      );
      const revenue = verifiedTxns.reduce((s, p) => s + (Number(p.amount) || 0), 0);
      return {
        label: `${speed} Mbps Fiber`,
        speedMbps: speed,
        subscribers: subs.length,
        activeSubs,
        transactions: verifiedTxns.length,
        revenue: Math.round(revenue),
      };
    });

    // Other / Booking / Custom bill verified payments
    const matchedIds = new Set<string>();
    for (const speed of speeds) {
      for (const p of payments) {
        if (
          (p.status === 'success' || !p.status) &&
          (p.speedMbps === speed ||
            new RegExp(`\\b${speed}\\s*mbps\\b`, 'i').test(p.planName || ''))
        ) {
          matchedIds.add(p.id);
        }
      }
    }
    const otherVerified = payments.filter(
      (p) => (p.status === 'success' || !p.status) && !matchedIds.has(p.id)
    );
    if (otherVerified.length > 0) {
      rows.push({
        label: 'Booking Charges & Other Bills',
        speedMbps: 0,
        subscribers: 0,
        activeSubs: 0,
        transactions: otherVerified.length,
        revenue: Math.round(
          otherVerified.reduce((s, p) => s + (Number(p.amount) || 0), 0)
        ),
      });
    }

    return rows;
  }, [customers, payments]);

  const exportPaymentsCsv = () => {
    const headers = [
      'Transaction ID',
      'Tracking Number',
      'Customer ID',
      'Customer Name',
      'Mobile',
      'Plan',
      'Payment Type',
      'Amount (INR)',
      'Method',
      'UTR Reference',
      'Status',
      'Date',
      'Verified By',
    ];
    const rows = payments.map((p) => [
      p.transactionRef || p.id,
      p.trackingNumber,
      p.accountUserId || p.accountCustomerId,
      p.accountName,
      p.accountMobile || '',
      p.planName,
      p.paymentType,
      p.amount,
      p.paymentMethod,
      p.utrNumber || '',
      p.status || 'success',
      p.paidAt,
      p.verifiedBy || '',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`oneclick-payments-${dateTag}.csv`, csv, 'text/csv;charset=utf-8');
    setNotice(`Exported ${payments.length} payment records to CSV.`);
  };

  const exportBillsCsv = () => {
    const headers = [
      'Invoice Number',
      'Customer Name',
      'User ID',
      'Mobile',
      'Plan Name',
      'Billing Period',
      'Issue Date',
      'Due Date',
      'Total Amount (INR)',
      'Status',
      'Payment Method',
      'UTR / Ref',
    ];
    const rows = bills.map((b) => [
      b.invoiceNumber,
      b.customerName,
      b.customerUserId || b.customerId,
      b.customerMobile || '',
      b.planName,
      b.billingPeriod,
      b.issueDate,
      b.dueDate,
      b.totalAmount,
      b.status,
      b.paymentMethod || '',
      b.utrNumber || b.transactionRef || '',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`oneclick-bills-${dateTag}.csv`, csv, 'text/csv;charset=utf-8');
    setNotice(`Exported ${bills.length} bill & invoice records to CSV.`);
  };

  const exportSubscribersCsv = () => {
    const headers = [
      'Customer ID',
      'User ID',
      'Full Name',
      'Mobile',
      'Email',
      'Plan Name',
      'Speed (Mbps)',
      'Monthly Tariff (INR)',
      'Connection Status',
      'Expiry Date',
      'Zone',
      'Address',
    ];
    const rows = customers.map((c) => [
      c.id,
      c.userId,
      c.name,
      c.mobile,
      c.email,
      c.planName,
      c.speedMbps,
      c.monthlyTariff,
      c.connectionStatus,
      c.expiryDate,
      c.zone || '',
      c.address,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`oneclick-subscribers-${dateTag}.csv`, csv, 'text/csv;charset=utf-8');
    setNotice(`Exported ${customers.length} subscriber records to CSV.`);
  };

  const exportPlanSalesCsv = () => {
    const headers = [
      'Plan Tier',
      'Total Subscribers',
      'Active Subscribers',
      'Verified Payments Count',
      'Verified Revenue (INR)',
    ];
    const rows = planWiseSales.map((r) => [
      r.label,
      r.subscribers,
      r.activeSubs,
      r.transactions,
      r.revenue,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`oneclick-plan-sales-${dateTag}.csv`, csv, 'text/csv;charset=utf-8');
    setNotice('Exported plan-wise sales summary to CSV.');
  };

  const handleDownloadFullBackup = async () => {
    setErrorMsg(null);
    setNotice(null);
    setBackupBusy(true);
    const res = await fetchOperatorDatabaseBackup(operatorToken);
    setBackupBusy(false);

    if (!res.ok || !res.backup) {
      setErrorMsg(res.error || 'Could not download server database backup.');
      return;
    }

    const fullSnapshot = {
      ...res.backup,
      localPortalSnapshot: {
        customersCount: customers.length,
        billsCount: bills.length,
        complaintsCount: complaints.length,
        customers,
        bills,
        complaints,
      },
    };
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `oneclick-isp-backup-${dateTag}.json`,
      JSON.stringify(fullSnapshot, null, 2),
      'application/json;charset=utf-8'
    );
    setNotice('Full ISP database backup JSON downloaded safely.');
  };

  const summaryCards = [
    {
      label: 'Daily Revenue (Today)',
      value: `₹${reportMetrics.dailyRevenue.toLocaleString('en-IN')}`,
      icon: TrendingUp,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Monthly Revenue',
      value: `₹${reportMetrics.monthlyRevenue.toLocaleString('en-IN')}`,
      icon: IndianRupee,
      accent: 'text-[#0A1E46] bg-[#0A1E46]/8',
    },
    {
      label: 'Total Collections',
      value: `₹${reportMetrics.totalCollections.toLocaleString('en-IN')}`,
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Pending Payments',
      value: `₹${reportMetrics.pendingPaymentsAmount.toLocaleString('en-IN')}`,
      icon: Clock,
      accent: 'text-[#F96302] bg-[#F96302]/10',
    },
    {
      label: 'Active Customers',
      value: reportMetrics.activeCustomers.toLocaleString('en-IN'),
      icon: Users,
      accent: 'text-[#0A1E46] bg-[#0A1E46]/8',
    },
    {
      label: 'New Connections',
      value: `${reportMetrics.newConnectionsCount} (${reportMetrics.installedConnectionsCount} installed)`,
      icon: UserPlus,
      accent: 'text-[#F96302] bg-[#F96302]/10',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight">
            Reports &amp; CSV Export
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Real revenue figures, plan-wise sales analytics, accounting CSV exports, and database backups.
          </p>
        </div>
        <button
          type="button"
          disabled={backupBusy}
          onClick={() => void handleDownloadFullBackup()}
          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0A1E46] hover:bg-[#132c5e] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
        >
          {backupBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Database className="w-4 h-4 text-[#F96302]" />
          )}
          {backupBusy ? 'Preparing Backup...' : 'Download JSON Database Backup'}
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* 6 Real Financial & Growth Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p className="text-xl font-bold text-[#0A1E46] mt-1 tabular-nums">
                  {card.value}
                </p>
              </div>
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Plan-wise Sales Breakdown */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0A1E46]">Plan-wise Sales &amp; Subscriptions</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified Paytm payments and active subscribers grouped by speed tier
            </p>
          </div>
          <button
            type="button"
            onClick={exportPlanSalesCsv}
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0A1E46] text-xs font-semibold px-3 py-1.5 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#F96302]" />
            Export Plan Sales CSV
          </button>
        </div>
        {/* Mobile Sales Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {planWiseSales.map((row) => (
            <div key={row.label} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#0A1E46]">{row.label}</p>
                <p className="text-base font-bold text-[#0A1E46] tabular-nums">
                  ₹{row.revenue.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#F7F9FC] border border-slate-200/80 p-2.5 text-center">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Subscribers</p>
                  <p className="text-xs font-bold text-slate-800 tabular-nums mt-0.5">
                    {row.subscribers.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Active</p>
                  <p className="text-xs font-bold text-emerald-700 tabular-nums mt-0.5">
                    {row.activeSubs.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Payments</p>
                  <p className="text-xs font-bold text-slate-800 tabular-nums mt-0.5">
                    {row.transactions.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Sales Table */}
        <div className="hidden md:block overflow-x-auto scroll-touch-x">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F7F9FC] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-5">Broadband Plan</th>
                <th className="py-3 px-4 text-right">Total Subscribers</th>
                <th className="py-3 px-4 text-right">Active Connections</th>
                <th className="py-3 px-4 text-right">Verified Payments</th>
                <th className="py-3 px-5 text-right">Verified Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {planWiseSales.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50">
                  <td className="py-3.5 px-5 font-semibold text-[#0A1E46]">{row.label}</td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                    {row.subscribers.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-emerald-700 font-semibold">
                    {row.activeSubs.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                    {row.transactions.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-5 text-right tabular-nums font-bold text-[#0A1E46]">
                    ₹{row.revenue.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CSV Export Actions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-[#0A1E46] mb-3">
          Download Accounting &amp; Operations CSV Files
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={exportPaymentsCsv}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:border-[#F96302] p-3.5 text-left transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-[#F96302] shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#0A1E46]">Payment Ledger CSV</p>
              <p className="text-[11px] text-slate-500 tabular-nums">{payments.length} transactions</p>
            </div>
          </button>
          <button
            type="button"
            onClick={exportBillsCsv}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:border-[#F96302] p-3.5 text-left transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-[#0A1E46] shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#0A1E46]">Bills &amp; Invoices CSV</p>
              <p className="text-[11px] text-slate-500 tabular-nums">{bills.length} invoices</p>
            </div>
          </button>
          <button
            type="button"
            onClick={exportSubscribersCsv}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:border-[#F96302] p-3.5 text-left transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#0A1E46]">Subscribers &amp; Expiry CSV</p>
              <p className="text-[11px] text-slate-500 tabular-nums">{customers.length} accounts</p>
            </div>
          </button>
          <button
            type="button"
            onClick={exportPlanSalesCsv}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:border-[#F96302] p-3.5 text-left transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-[#F96302] shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#0A1E46]">Plan-wise Sales CSV</p>
              <p className="text-[11px] text-slate-500 tabular-nums">{planWiseSales.length} tiers</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
