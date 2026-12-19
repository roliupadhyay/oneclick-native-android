import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  LifeBuoy,
  Megaphone,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import {
  BillRecord,
  ComplaintRecord,
  ComplaintStatus,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
} from '../../types/isp';

export interface OverviewNavigateOptions {
  dirStatusFilter?: 'all' | CustomerAccount['connectionStatus'];
  dirSpeedFilter?: 'all' | number;
  payStatusFilter?: 'all' | 'pending_verification' | 'success' | 'failed' | 'cancelled' | 'error';
  zeroFeeUpiFilter?: 'all' | 'pending' | 'completed' | 'rejected';
  complaintStatusFilter?: 'all' | ComplaintStatus;
  bookingLeadStatusFilter?: 'all' | 'today_new' | 'pending' | 'scheduled' | 'installed';
  searchQuery?: string;
}

export interface AdminOverviewStats {
  totalSubscribers: number;
  activeConnections: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
  verifiedPaymentsCount: number;
  failedPaymentsCount: number;
  totalRevenue: number;
  newBookingLeadsCount: number;
  openComplaintsCount: number;
}

interface AdminOverviewTabProps {
  operatorToken?: string;
  customers: CustomerAccount[];
  bills: BillRecord[];
  payments: CustomerPaymentRecord[];
  bookings: ConnectionRequest[];
  complaints: ComplaintRecord[];
  onNavigate: (tab: string, options?: OverviewNavigateOptions) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  operatorToken,
  customers: rawCustomers,
  bills: rawBills,
  payments: rawPayments,
  bookings: rawBookings,
  complaints: rawComplaints,
  onNavigate,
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

  const stats = useMemo<
    AdminOverviewStats & {
      expiringSoonCount: number;
      expiredCount: number;
      pendingUtrOnlyCount: number;
      resolvedComplaintsCount: number;
    }
  >(() => {
    const activeConnections = customers.filter(
      (c) => c.connectionStatus === 'active' || c.connectionStatus === 'expiring_soon'
    ).length;

    const expiringSoonCount = customers.filter(
      (c) => c.connectionStatus === 'expiring_soon'
    ).length;

    const expiredCount = customers.filter(
      (c) => c.connectionStatus === 'expired' || c.connectionStatus === 'suspended'
    ).length;

    const pendingUtrPayments = payments.filter((p) => p.status === 'pending_verification');
    const verifiedPayments = payments.filter((p) => p.status === 'success' || !p.status);
    const failedPayments = payments.filter(
      (p) => p.status === 'failed' || p.status === 'error'
    );

    const unpaidBills = bills.filter(
      (b) => !b.isExtraBill && b.billType !== 'extra' && (b.status === 'unpaid' || b.status === 'overdue')
    );

    const verifiedPaymentRevenue = verifiedPayments.reduce(
      (sum, p) => sum + (Number(p.amount) || 0),
      0
    );
    const paidManualBillRefs = new Set(
      verifiedPayments.map((p) => p.billId).filter(Boolean)
    );
    const manualPaidBillsRevenue = bills
      .filter((b) => !b.isExtraBill && b.billType !== 'extra' && b.status === 'paid' && !paidManualBillRefs.has(b.id))
      .reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);

    const pendingAmount =
      pendingUtrPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) +
      unpaidBills.reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);

    const newBookingLeadsCount = bookings.filter((b) => b.status !== 'installed').length;
    const openComplaintsCount = complaints.filter((c) => c.status !== 'resolved').length;
    const resolvedComplaintsCount = complaints.filter((c) => c.status === 'resolved').length;
    const pendingPaymentsCount = pendingUtrPayments.length + unpaidBills.length;

    return {
      totalSubscribers: customers.length,
      activeConnections,
      expiringSoonCount,
      expiredCount,
      pendingPaymentsCount,
      pendingUtrOnlyCount: pendingUtrPayments.length,
      pendingPaymentsAmount: Math.round(pendingAmount),
      verifiedPaymentsCount: verifiedPayments.length,
      failedPaymentsCount: failedPayments.length,
      totalRevenue: Math.round(verifiedPaymentRevenue + manualPaidBillsRevenue),
      newBookingLeadsCount,
      openComplaintsCount,
      resolvedComplaintsCount,
    };
  }, [customers, bills, payments, bookings, complaints]);

  const pendingUtrList = useMemo(
    () => payments.filter((p) => p.status === 'pending_verification').slice(0, 5),
    [payments]
  );

  const recentLeads = useMemo(
    () => bookings.filter((b) => b.status !== 'installed').slice(0, 4),
    [bookings]
  );

  const openComplaintList = useMemo(
    () => complaints.filter((c) => c.status !== 'resolved').slice(0, 4),
    [complaints]
  );

  const speedDistribution = useMemo(() => {
    const tiers = [50, 100, 200, 300, 500];
    return tiers.map((speed) => {
      const count = customers.filter((c) => c.speedMbps === speed).length;
      const active = customers.filter(
        (c) =>
          c.speedMbps === speed &&
          (c.connectionStatus === 'active' || c.connectionStatus === 'expiring_soon')
      ).length;
      return { speed, count, active };
    });
  }, [customers]);

  const primaryKpiCards: {
    label: string;
    value: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    cardClass: string;
    iconClass: string;
    valueClass: string;
    target: string;
    options?: OverviewNavigateOptions;
  }[] = [
    {
      label: 'Total',
      value: stats.totalSubscribers.toLocaleString('en-IN'),
      sub: 'All registered customers',
      icon: Users,
      cardClass: 'border-cyan-500/30 bg-[#0F1C3F] hover:border-cyan-400/60',
      iconClass: 'border border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
      valueClass: 'text-white',
      target: 'customers',
      options: { dirStatusFilter: 'all', dirSpeedFilter: 'all', searchQuery: '' },
    },
    {
      label: 'Active',
      value: stats.activeConnections.toLocaleString('en-IN'),
      sub: 'Live fiber connections',
      icon: Wifi,
      cardClass: 'border-emerald-500/30 bg-[#0F1C3F] hover:border-emerald-400/60',
      iconClass: 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
      valueClass: 'text-emerald-300',
      target: 'customers',
      options: { dirStatusFilter: 'active', dirSpeedFilter: 'all', searchQuery: '' },
    },
    {
      label: 'Expiring Soon',
      value: stats.expiringSoonCount.toLocaleString('en-IN'),
      sub: 'Follow-up priority',
      icon: Clock,
      cardClass: 'border-amber-500/30 bg-[#0F1C3F] hover:border-amber-400/60',
      iconClass: 'border border-amber-500/35 bg-amber-500/15 text-amber-300',
      valueClass: 'text-amber-300',
      target: 'expiry',
    },
    {
      label: 'Expired',
      value: stats.expiredCount.toLocaleString('en-IN'),
      sub: 'Renewal due / suspended',
      icon: AlertTriangle,
      cardClass: 'border-rose-500/30 bg-[#0F1C3F] hover:border-rose-400/60',
      iconClass: 'border border-rose-500/35 bg-rose-500/15 text-rose-300',
      valueClass: 'text-rose-300',
      target: 'customers',
      options: { dirStatusFilter: 'expired', dirSpeedFilter: 'all', searchQuery: '' },
    },
  ];

  const secondaryKpiCards: {
    label: string;
    value: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    target: string;
    options?: OverviewNavigateOptions;
  }[] = [
    {
      label: 'Total Revenue',
      value: `₹${stats.totalRevenue.toLocaleString('en-IN')}`,
      sub: 'Verified collections + paid bills',
      icon: IndianRupee,
      accent: 'border border-cyan-500/30 bg-cyan-500/12 text-cyan-300',
      target: 'reports',
    },
    {
      label: 'Pending Dues / UTR',
      value: stats.pendingPaymentsCount.toLocaleString('en-IN'),
      sub: `₹${stats.pendingPaymentsAmount.toLocaleString('en-IN')} · ${stats.newBookingLeadsCount} leads`,
      icon: Clock,
      accent: 'border border-orange-500/30 bg-orange-500/12 text-orange-300',
      target: 'pending_utr',
      options: { zeroFeeUpiFilter: 'pending', searchQuery: '' },
    },
    {
      label: 'Verified Payments',
      value: stats.verifiedPaymentsCount.toLocaleString('en-IN'),
      sub: `${stats.failedPaymentsCount} failed`,
      icon: CheckCircle2,
      accent: 'border border-emerald-500/30 bg-emerald-500/12 text-emerald-300',
      target: 'payments',
      options: { payStatusFilter: 'success', searchQuery: '' },
    },
    {
      label: 'Open Complaints',
      value: stats.openComplaintsCount.toLocaleString('en-IN'),
      sub: `${stats.resolvedComplaintsCount} resolved tickets`,
      icon: LifeBuoy,
      accent: 'border border-amber-500/30 bg-amber-500/12 text-amber-300',
      target: 'complaints',
      options: { complaintStatusFilter: 'open' },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Compact NOC Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
            NOC Overview
          </p>
          <h2 className="mt-0.5 font-display text-lg sm:text-xl font-bold text-white tracking-tight">
            Dashboard Overview
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Live subscriber status, billing queues, and network operations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('network_alerts')}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs sm:text-sm font-bold px-3.5 transition-colors cursor-pointer"
          >
            <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Push Alert</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate('pending_utr', { zeroFeeUpiFilter: 'pending', searchQuery: '' })
            }
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white text-xs sm:text-sm font-bold px-3.5 shadow-md shadow-orange-500/20 transition-all cursor-pointer"
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>Verify UTRs</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate('customers', { dirStatusFilter: 'all', dirSpeedFilter: 'all', searchQuery: '' })
            }
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs sm:text-sm font-semibold px-3.5 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Customers</span>
          </button>
        </div>
      </div>

      {/* COMPACT 4 SUMMARY CARDS: Total | Active | Expiring Soon | Expired */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {primaryKpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target, card.options)}
              className={`group text-left rounded-2xl border p-3.5 sm:p-4 transition-colors cursor-pointer shadow-md min-h-[104px] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${card.cardClass}`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-300 truncate">
                    {card.label}
                  </p>
                  <p
                    className={`text-xl sm:text-2xl font-bold mt-1.5 font-mono tabular-nums tracking-tight truncate ${card.valueClass}`}
                  >
                    {card.value}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 truncate">{card.sub}</p>
                </div>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${card.iconClass}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Secondary Operational Metrics */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {secondaryKpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target, card.options)}
              className="group text-left rounded-2xl border border-slate-700/70 bg-[#0F1C3F] hover:border-slate-500 p-3.5 sm:p-4 transition-colors cursor-pointer min-h-[96px] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-300 truncate">
                    {card.label}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-white mt-1 font-mono tabular-nums tracking-tight truncate">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 truncate">{card.sub}</p>
                </div>
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${card.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Plan Speed Breakdown */}
      <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/90 p-4 sm:p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white">
              Subscribers by Fiber Speed Tier
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Distribution across active OneClick broadband speed plans — tap a tier to filter customers
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plans')}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-orange-400 hover:bg-orange-500/10 hover:text-orange-300 transition-colors cursor-pointer shrink-0"
          >
            <span>Manage Plans</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {speedDistribution.map((tier) => {
            const pct =
              customers.length > 0 ? Math.round((tier.count / customers.length) * 100) : 0;
            return (
              <button
                key={tier.speed}
                type="button"
                onClick={() =>
                  onNavigate('customers', {
                    dirStatusFilter: 'all',
                    dirSpeedFilter: tier.speed,
                    searchQuery: '',
                  })
                }
                className="group text-left rounded-xl border border-slate-800 bg-[#070E24] hover:border-cyan-500/50 hover:bg-[#0A1433] p-3.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-cyan-300 font-mono tabular-nums">
                    {tier.speed} Mbps
                  </span>
                  <span className="text-xs font-bold text-orange-400 font-mono tabular-nums">
                    {pct}%
                  </span>
                </div>
                <p className="text-2xl font-bold text-white mt-1.5 font-mono tabular-nums">
                  {tier.count.toLocaleString('en-IN')}
                </p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all"
                    style={{ width: `${Math.min(100, Math.max(pct, tier.count > 0 ? 4 : 0))}%` }}
                  />
                </div>
                <p className="text-[11px] text-emerald-400/95 mt-1.5 font-mono tabular-nums">
                  {tier.active.toLocaleString('en-IN')} active
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pending UTR Verification Queue */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/90 overflow-hidden shadow-xl flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-[#09132E] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
              <h3 className="text-sm font-bold text-white truncate">
                Pending UTR Verification
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate('pending_utr', { zeroFeeUpiFilter: 'pending', searchQuery: '' })
              }
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-orange-400 hover:bg-orange-500/10 hover:text-orange-300 cursor-pointer shrink-0 tabular-nums"
            >
              <span>Open Queue ({stats.pendingUtrOnlyCount})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {pendingUtrList.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400 my-auto">
              All submitted Paytm / UPI UTR references are verified. No pending items.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {pendingUtrList.map((p) => {
                const lookupSeed = p.utrNumber || p.trackingNumber || p.accountMobile || p.accountName;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onNavigate('pending_utr', {
                        zeroFeeUpiFilter: 'pending',
                        searchQuery: lookupSeed,
                      })
                    }
                    className="w-full text-left px-4 sm:px-5 py-3.5 min-h-[56px] flex items-center justify-between gap-3 hover:bg-slate-800/45 transition-colors cursor-pointer focus:outline-none focus-visible:bg-slate-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">
                        {p.accountName}
                      </p>
                      <p className="text-xs text-slate-400 truncate font-mono tabular-nums mt-0.5">
                        UTR: {p.utrNumber || 'Not entered'} · {p.planName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-white font-mono tabular-nums">
                        ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                      </p>
                      <span className="inline-block text-[11px] font-semibold text-amber-300 mt-0.5">
                        Pending UTR
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* New Booking Leads & Open Complaints */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/90 overflow-hidden shadow-xl flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-[#09132E] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              Pending Installations &amp; Support Tickets
            </h3>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() =>
                  onNavigate('bookings', { bookingLeadStatusFilter: 'pending', searchQuery: '' })
                }
                className="min-h-[36px] rounded-lg px-2 py-1 text-cyan-300 hover:bg-cyan-500/10 hover:text-cyan-200 cursor-pointer tabular-nums"
              >
                Bookings ({stats.newBookingLeadsCount})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('complaints', { complaintStatusFilter: 'open' })}
                className="min-h-[36px] rounded-lg px-2 py-1 text-orange-400 hover:bg-orange-500/10 hover:text-orange-300 cursor-pointer tabular-nums"
              >
                Complaints ({stats.openComplaintsCount})
              </button>
            </div>
          </div>
          {recentLeads.length === 0 && openComplaintList.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400 my-auto">
              No pending installation leads or open support complaints right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {recentLeads.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() =>
                    onNavigate('bookings', {
                      bookingLeadStatusFilter: 'all',
                      searchQuery: b.trackingNumber || b.bookingRef || b.mobile || b.fullName,
                    })
                  }
                  className="w-full text-left px-4 sm:px-5 py-3.5 min-h-[56px] flex items-center justify-between gap-3 hover:bg-slate-800/45 transition-colors cursor-pointer focus:outline-none focus-visible:bg-slate-800/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">
                      <span className="text-cyan-300 font-mono text-xs mr-1.5">[Lead]</span>
                      {b.fullName}
                    </p>
                    <p className="text-xs text-slate-400 truncate mt-0.5 tabular-nums">
                      {b.planName} · {b.mobile}
                      {b.pincode ? ` · ${b.pincode}` : ''}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-md border border-orange-500/40 bg-orange-500/15 text-orange-300 uppercase shrink-0">
                    {(b.status || 'pending').replace(/_/g, ' ')}
                  </span>
                </button>
              ))}
              {openComplaintList.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onNavigate('complaints', {
                      complaintStatusFilter: c.status,
                    })
                  }
                  className="w-full text-left px-4 sm:px-5 py-3.5 min-h-[56px] flex items-center justify-between gap-3 hover:bg-slate-800/45 transition-colors cursor-pointer focus:outline-none focus-visible:bg-slate-800/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">
                      <span className="text-amber-300 font-mono text-xs mr-1.5">
                        [{c.ticketNumber || 'TKT'}]
                      </span>
                      {c.customerName || 'Customer'}
                    </p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {c.category || 'Support'} · {c.assignedEngineer || 'Unassigned'}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-md border border-amber-500/40 bg-amber-500/15 text-amber-300 uppercase shrink-0">
                    {(c.status || 'open').replace(/_/g, ' ')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
