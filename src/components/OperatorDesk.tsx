import React, { useState } from 'react';
import { CheckCircle2, FilePlus2, UserPlus } from 'lucide-react';
import {
  computeBillTotals,
  formatPlanDurationLabel,
} from '../data/ispData';
import { useLiveBroadbandPlans } from '../utils/adminApi';
import {
  BillRecord,
  ComplaintRecord,
  ComplaintStatus,
  ConnectionRequest,
  CustomerAccount,
} from '../types/isp';
import { formatINR } from '../utils/invoiceDownload';

interface OperatorDeskProps {
  customers: CustomerAccount[];
  bills: BillRecord[];
  complaints: ComplaintRecord[];
  connectionRequests: ConnectionRequest[];
  onCreateBill: (payload: {
    customerId: string;
    billingPeriod: string;
    dueDate: string;
    baseAmount: number;
    planMonths?: number;
  }) => BillRecord | null;
  onUpdateComplaint: (
    complaintId: string,
    status: ComplaintStatus,
    note: string,
    author?: string,
    assignedEngineer?: string
  ) => void;
  onUpdateConnectionStatus: (reqId: string, status: ConnectionRequest['status']) => void;
  onRegisterSubscriber: (payload: {
    name: string;
    mobile: string;
    email: string;
    address: string;
    city: string;
    planId: string;
  }) => CustomerAccount;
  onViewInvoice: (bill: BillRecord) => void;
}

export const OperatorDesk: React.FC<OperatorDeskProps> = ({
  customers,
  bills,
  complaints,
  connectionRequests,
  onCreateBill,
  onUpdateComplaint,
  onUpdateConnectionStatus,
  onRegisterSubscriber,
  onViewInvoice,
}) => {
  const [section, setSection] = useState<'billing' | 'complaints' | 'leads' | 'subscribers'>('billing');

  // Generate Bill state
  const [custSearch, setCustSearch] = useState('');
  const [billCustomerId, setBillCustomerId] = useState(customers[0]?.id || '');
  const [planMonths, setPlanMonths] = useState<number>(1);
  const [baseAmount, setBaseAmount] = useState(String(customers[0]?.monthlyTariff || 650));
  const [billCreatedMsg, setBillCreatedMsg] = useState('');

  // Complaint resolution notes map
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  const { broadbandPlans: livePlans } = useLiveBroadbandPlans(true);

  // Add Subscriber state
  const [subName, setSubName] = useState('');
  const [subMobile, setSubMobile] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subAddress, setSubAddress] = useState('');
  const [subCity, setSubCity] = useState('');
  const [subPlanId, setSubPlanId] = useState(livePlans[1]?.id || livePlans[0]?.id || 'plan-100');
  const [subSuccess, setSubSuccess] = useState('');

  const collectedRevenue = bills
    .filter((b) => b.status === 'paid')
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const pendingDues = bills
    .filter((b) => b.status !== 'paid')
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const openComplaintsCount = complaints.filter((c) => c.status !== 'resolved').length;

  const parsedBase = Number(baseAmount) || 0;
  const billPreview = computeBillTotals(parsedBase);

  const resolveTariffForCustomerMonths = (custId: string, months: number) => {
    const cust = customers.find((c) => c.id === custId);
    if (!cust) return;
    const plan = livePlans.find((p) => p.id === cust.planId);
    if (plan) {
      const rate = plan.tenureRates.find((r) => r.months === months);
      setBaseAmount(String(rate ? rate.totalPrice : plan.monthlyPrice * months));
    }
  };

  const handleBillCustomerChange = (id: string) => {
    setBillCustomerId(id);
    resolveTariffForCustomerMonths(id, planMonths);
  };

  const handlePlanMonthsChange = (months: number) => {
    setPlanMonths(months);
    resolveTariffForCustomerMonths(billCustomerId, months);
  };

  const handleCreateBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!billCustomerId || parsedBase <= 0) return;
    const cust = customers.find((c) => c.id === billCustomerId);
    const durationLabel = formatPlanDurationLabel(planMonths);
    const created = onCreateBill({
      customerId: billCustomerId,
      billingPeriod: `${cust?.speedMbps || 100} Mbps · ${durationLabel}`,
      dueDate: '',
      baseAmount: parsedBase,
      planMonths,
    });
    if (created) {
      setBillCreatedMsg(
        `Generated invoice ${created.invoiceNumber} (${created.speedMbps} Mbps · ${created.planValidity}, Exp: ${created.planExpiryDate}) for ${created.customerName}.`
      );
    }
  };

  const handleAddSubscriber = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || !/^[6-9]\d{9}$/.test(subMobile)) return;
    const created = onRegisterSubscriber({
      name: subName,
      mobile: subMobile,
      email: subEmail || 'customer@oneclickbroadband.in',
      address: subAddress,
      city: subCity,
      planId: subPlanId,
    });
    setSubSuccess(`Activated subscriber ${created.name} with Customer ID ${created.id} and generated initial bill.`);
    setSubName('');
    setSubMobile('');
    setSubEmail('');
    setSubAddress('');
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden shadow-xs">
        <div className="p-5">
          <p className="text-xs font-medium text-[#0D63C9]">Active Subscribers</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0B1F51] tabular-nums">
            {customers.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-emerald-700">Collected Revenue</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {formatINR(collectedRevenue)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#F96302]">Pending Dues</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#EA580C] tabular-nums">
            {formatINR(pendingDues)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#7C3AED]">Active Complaints</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0B1F51] tabular-nums">
            {openComplaintsCount}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {(
          [
            { id: 'billing', label: 'Generate Bills & Ledger' },
            { id: 'complaints', label: `Complaints (${openComplaintsCount})` },
            { id: 'leads', label: `New Connection Leads (${connectionRequests.length})` },
            { id: 'subscribers', label: 'Add Subscriber' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {section === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-[#1D4ED8]" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Generate Monthly Bill
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              New bills appear immediately in the customer&apos;s app for UPI/Card payment and PDF download.
            </p>

            <form onSubmit={handleCreateBill} className="mt-5 space-y-4">
              <div>
                <label htmlFor="op-cust-search" className="block text-xs font-medium text-slate-700 mb-1">
                  Search &amp; Select Subscriber ({customers.length} total)
                </label>
                <input
                  id="op-cust-search"
                  type="text"
                  value={custSearch}
                  onChange={(e) => {
                    const q = e.target.value;
                    setCustSearch(q);
                    const filtered = customers.filter(
                      (c) =>
                        c.userId.toLowerCase().includes(q.toLowerCase()) ||
                        c.name.toLowerCase().includes(q.toLowerCase()) ||
                        c.mobile.includes(q.replace(/\D/g, ''))
                    );
                    if (filtered[0]) handleBillCustomerChange(filtered[0].id);
                  }}
                  placeholder="Type User ID, name, or mobile..."
                  className="mb-2 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
                <select
                  id="op-cust"
                  value={billCustomerId}
                  onChange={(e) => handleBillCustomerChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                >
                  {customers
                    .filter((c) => {
                      if (!custSearch.trim()) return true;
                      const q = custSearch.toLowerCase();
                      return (
                        c.userId.toLowerCase().includes(q) ||
                        c.name.toLowerCase().includes(q) ||
                        c.mobile.includes(custSearch.replace(/\D/g, ''))
                      );
                    })
                    .slice(0, 60)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.userId} — {c.name} ({c.speedMbps} Mbps)
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="op-months" className="block text-xs font-medium text-slate-700 mb-1">
                    Plan Duration (30 Days/Month)
                  </label>
                  <select
                    id="op-months"
                    value={planMonths}
                    onChange={(e) => handlePlanMonthsChange(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value={1}>1 Month (30 Days)</option>
                    <option value={3}>3 Months (90 Days)</option>
                    <option value={6}>6 Months (180 Days)</option>
                    <option value={12}>12 Months (360 Days)</option>
                    <option value={24}>24 Months (720 Days)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="op-base" className="block text-xs font-medium text-slate-700 mb-1">
                    Plan Amount (₹)
                  </label>
                  <input
                    id="op-base"
                    type="number"
                    min={100}
                    step="1"
                    value={baseAmount}
                    onChange={(e) => setBaseAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 font-mono tabular-nums text-slate-600">
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Invoice Total</span>
                  <span>{formatINR(billPreview.totalAmount)}</span>
                </div>
              </div>

              {billCreatedMsg && (
                <p className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{billCreatedMsg}</span>
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
              >
                Issue Invoice
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                All Subscriber Invoices
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-slate-900 tabular-nums">
                        {bill.invoiceNumber}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{bill.customerName}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono">{bill.customerId}</span> · {bill.speedMbps} Mbps ·{' '}
                          {bill.planValidity || '1 Month (30 Days)'} · Exp:{' '}
                          <span className="font-mono">{bill.planExpiryDate || bill.dueDate}</span>
                        </p>
                        {(bill.utrNumber || bill.bankReferenceNumber || bill.transactionRef) && (
                          <p className="text-[11px] font-mono font-semibold text-emerald-800 mt-0.5">
                            UTR/Ref: {bill.utrNumber || bill.bankReferenceNumber || bill.transactionRef}
                            {bill.bankOrGatewayName ? ` · ${bill.bankOrGatewayName}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatINR(bill.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            bill.status === 'paid'
                              ? 'text-emerald-700'
                              : bill.status === 'overdue'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {bill.status === 'paid'
                            ? 'Paid'
                            : bill.status === 'overdue'
                              ? 'Overdue'
                              : 'Unpaid'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(bill)}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          View PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {section === 'complaints' && (
        <div className="space-y-4">
          {complaints.map((cmp) => (
            <div key={cmp.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-900">{cmp.ticketNumber}</span> ·{' '}
                    {cmp.customerName} (<span className="font-mono">{cmp.customerId}</span>) ·{' '}
                    <span className="font-mono">{cmp.customerMobile}</span>
                  </p>
                  <h4 className="mt-1 font-display text-base font-semibold text-slate-900">
                    {cmp.category}
                  </h4>
                  <p className="mt-1 text-sm text-slate-600">{cmp.description}</p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Address: {cmp.customerAddress} · Assigned: {cmp.assignedEngineer}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-xs font-semibold ${
                      cmp.status === 'resolved'
                        ? 'text-emerald-700'
                        : cmp.status === 'in_progress'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {cmp.status === 'resolved'
                      ? 'Resolved'
                      : cmp.status === 'in_progress'
                        ? 'In Progress'
                        : 'Open'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Priority: {cmp.priority === 'urgent' ? 'Urgent' : 'Normal'}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <input
                  type="text"
                  value={resolutionNotes[cmp.id] || ''}
                  onChange={(e) =>
                    setResolutionNotes((prev) => ({ ...prev, [cmp.id]: e.target.value }))
                  }
                  placeholder="Add technician remark or optical power reading..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateComplaint(
                        cmp.id,
                        'in_progress',
                        resolutionNotes[cmp.id] || 'Field technician dispatched to customer premises.'
                      );
                      setResolutionNotes((prev) => ({ ...prev, [cmp.id]: '' }));
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateComplaint(
                        cmp.id,
                        'resolved',
                        resolutionNotes[cmp.id] || 'Fiber line verified and speed restored.'
                      );
                      setResolutionNotes((prev) => ({ ...prev, [cmp.id]: '' }));
                    }}
                    className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Resolve Ticket
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'leads' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Website Connection Bookings (₹300 Confirmation)
            </h3>
          </div>
          {connectionRequests.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No connection bookings submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {connectionRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {req.fullName} · <span className="font-mono text-xs">{req.mobile}</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {req.planName} · {req.address} (PIN {req.pincode})
                    </p>
                    <p className="text-xs text-emerald-700 font-medium mt-1">
                      14-Digit Tracking No:{' '}
                      <span className="font-mono font-bold text-[#0B1F51]">
                        {req.trackingNumber || req.transactionRef}
                      </span>{' '}
                      · Bank / UPI UTR / Ref:{' '}
                      <span className="font-mono font-bold text-emerald-800">
                        {req.utrNumber || req.bankReferenceNumber || req.transactionRef}
                      </span>{' '}
                      · Ref <span className="font-mono">{req.bookingRef}</span> · ₹
                      {req.bookingFeeAmount} Confirmed (
                      {req.bankOrGatewayName || req.paymentMethod || 'UPI'})
                    </p>
                    <p className="text-[11px] text-blue-700 font-medium mt-0.5">
                      Auto-Notified Owner (7208749934) &amp; Customer ({req.mobile}) · Booked{' '}
                      {req.createdAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Status for ${req.fullName}`}
                      value={req.status}
                      onChange={(e) =>
                        onUpdateConnectionStatus(
                          req.id,
                          e.target.value as ConnectionRequest['status']
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                    >
                      <option value="new">Order Received</option>
                      <option value="scheduled">Technician Assigned</option>
                      <option value="in_progress">Installation in Progress</option>
                      <option value="installed">Installed &amp; Active</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'subscribers' && (
        <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#1D4ED8]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Activate New Broadband Subscriber
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Creates a Customer ID and generates their first monthly bill immediately.
          </p>

          <form onSubmit={handleAddSubscriber} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sub-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Name
                </label>
                <input
                  id="sub-name"
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
              <div>
                <label htmlFor="sub-mob" className="block text-xs font-medium text-slate-700 mb-1">
                  10-Digit Mobile
                </label>
                <input
                  id="sub-mob"
                  type="tel"
                  maxLength={10}
                  value={subMobile}
                  onChange={(e) => setSubMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="98XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sub-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  id="sub-email"
                  type="email"
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  placeholder="Enter Email Address"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="sub-plan" className="block text-xs font-medium text-slate-700 mb-1">
                  Fiber Plan
                </label>
                <select
                  id="sub-plan"
                  value={subPlanId}
                  onChange={(e) => setSubPlanId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {livePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.speedMbps} Mbps · ₹{p.monthlyPrice})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="sub-addr" className="block text-xs font-medium text-slate-700 mb-1">
                  Premises Address
                </label>
                <input
                  id="sub-addr"
                  type="text"
                  value={subAddress}
                  onChange={(e) => setSubAddress(e.target.value)}
                  placeholder="House / Flat & Society"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
              <div>
                <label htmlFor="sub-city" className="block text-xs font-medium text-slate-700 mb-1">
                  City
                </label>
                <input
                  id="sub-city"
                  type="text"
                  value={subCity}
                  onChange={(e) => setSubCity(e.target.value)}
                  placeholder="Kalyan East 421306"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
            </div>

            {subSuccess && (
              <p className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                {subSuccess}
              </p>
            )}

            <button
              type="submit"
              className="rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
            >
              Create Subscriber &amp; Issue First Bill
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
