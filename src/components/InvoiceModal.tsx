import React, { useState } from 'react';
import { Check, Copy, CreditCard, Download, MessageCircle, Printer, ShieldCheck, X } from 'lucide-react';
import {
  COMPANY_INFO,
  formatPlanDurationLabel,
  getPlanMonthsFromValidity,
  INVOICE_TERMS_AND_CONDITIONS,
} from '../data/ispData';
import { BillRecord, CustomerAccount } from '../types/isp';
import {
  buildBillWhatsAppShareUrl,
  downloadRegularInvoicePdf,
  formatINR,
  formatPaymentMethodLabel,
  formatSpeedLabel,
} from '../utils/invoiceDownload';
import { OneClickLogo } from './OneClickLogo';

interface InvoiceModalProps {
  bill: BillRecord | null;
  lastPaidBill?: BillRecord | null;
  customer?: CustomerAccount;
  onClose: () => void;
  onPayNow?: (bill: BillRecord) => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  bill,
  lastPaidBill,
  customer,
  onClose,
  onPayNow,
}) => {
  const [copiedUtr, setCopiedUtr] = useState(false);

  if (!bill) return null;

  const isPaid = bill.status === 'paid';
  const userId = customer?.userId || bill.customerUserId || bill.customerId;
  const planMonths =
    bill.planMonths || getPlanMonthsFromValidity(bill.validityDays || customer?.planValidityDays);
  const validityDays = bill.validityDays || planMonths * 30;
  const planDuration = bill.planValidity || formatPlanDurationLabel(planMonths);
  const planStart = bill.planStartDate || customer?.planStartDate || bill.issueDate;
  const planExpiry = bill.planExpiryDate || customer?.expiryDate || bill.dueDate;
  const primaryUtr = bill.utrNumber || bill.transactionRef || '';
  const distinctBankRef =
    bill.bankReferenceNumber && bill.bankReferenceNumber !== primaryUtr
      ? bill.bankReferenceNumber
      : '';

  const handleCopyUtrDetails = () => {
    const parts = [
      primaryUtr ? `UTR: ${primaryUtr}` : '',
      distinctBankRef ? `Bank Ref: ${distinctBankRef}` : '',
      bill.trackingNumber ? `Tracking ID: ${bill.trackingNumber}` : '',
    ].filter(Boolean);
    if (parts.length === 0) return;
    navigator.clipboard?.writeText(parts.join(' | ')).catch(() => {});
    setCopiedUtr(true);
    window.setTimeout(() => setCopiedUtr(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
    >
      <div className="my-auto flex max-h-[90dvh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden print:max-h-none print:overflow-visible print-only-invoice">
        {/* Top Action Bar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#0B1F51] text-white px-4 sm:px-6 py-3.5 no-print shrink-0">
          <div className="min-w-0 flex-1">
            <h2 id="invoice-modal-title" className="font-display text-sm sm:text-base font-semibold truncate">
              {COMPANY_INFO.legalName} — Official Invoice
            </h2>
            <p className="font-mono text-xs text-blue-200 tabular-nums truncate">{bill.invoiceNumber}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {!isPaid && !bill.isExtraBill && onPayNow && (
              <button
                type="button"
                onClick={() => onPayNow(bill)}
                className="inline-flex min-h-[42px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#F96302] px-3 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>Pay / Renew</span>
              </button>
            )}
            {lastPaidBill && lastPaidBill.id !== bill.id && (
              <button
                type="button"
                onClick={() => downloadRegularInvoicePdf(lastPaidBill, customer)}
                className="inline-flex min-h-[42px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Last Bill</span>
              </button>
            )}
            <a
              href={buildBillWhatsAppShareUrl(bill, customer, {
                recipientPhone: bill.isExtraBill ? bill.customerMobile : undefined,
              })}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[42px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => downloadRegularInvoicePdf(bill, customer)}
              className="inline-flex min-h-[42px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[42px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-200 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
              aria-label="Close invoice"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Document */}
        <div className="overflow-y-auto p-4 sm:p-8 pb-safe space-y-6 print:overflow-visible print:p-0">
          {/* Corporate Orange & Navy Accent Strip */}
          <div className="-mx-4 -mt-4 sm:-mx-8 sm:-mt-8 print:mx-0 print:mt-0">
            <div className="h-1.5 bg-[#0B1F51]" />
            <div className="h-1 bg-[#F96302]" />
          </div>

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <OneClickLogo variant="light" compact showSubtext />
              <h3 className="mt-2.5 font-display text-base font-extrabold tracking-tight text-[#0B1F51]">
                {COMPANY_INFO.legalName}
              </h3>
              <p className="mt-1 text-xs text-slate-600 max-w-md">{COMPANY_INFO.officeAddress}</p>
              <p className="mt-1 text-xs text-slate-600">
                24x7 Helpline:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {COMPANY_INFO.supportPhone}
                </span>
                {' · '}
                <span>{COMPANY_INFO.supportEmail}</span>
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-display text-xs font-extrabold text-[#F96302] uppercase tracking-widest">
                Official Tax Invoice
              </p>
              <p className="mt-1 font-mono text-base font-extrabold text-[#0B1F51] tabular-nums">
                {bill.invoiceNumber}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Invoice Date: <span className="font-mono font-semibold text-slate-800">{bill.issueDate}</span>
              </p>
              <div className="mt-2 sm:flex sm:justify-end">
                <span
                  className={`inline-flex items-center rounded-md border px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase ${
                    isPaid
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : bill.status === 'pending_verification'
                        ? 'border-orange-300 bg-orange-50 text-orange-800'
                        : 'border-rose-300 bg-rose-50 text-rose-800'
                  }`}
                >
                  {isPaid
                    ? 'Paid'
                    : bill.status === 'pending_verification'
                      ? 'Pending Verification'
                      : 'Payment Due'}
                </span>
              </div>
            </div>
          </div>

          {/* Customer Details + Plan & Validity Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1">
              <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#0B1F51] border-b border-slate-200 pb-1.5 mb-2">
                Customer Details
              </p>
              <p className="text-sm font-bold text-slate-900">{bill.customerName}</p>
              <p className="text-slate-600">
                User ID:{' '}
                <span className="font-mono font-semibold text-slate-900">{userId}</span>
                {customer?.accountNumber && (
                  <>
                    {' '}
                    · Acc No:{' '}
                    <span className="font-mono text-slate-800">{customer.accountNumber}</span>
                  </>
                )}
              </p>
              <p className="text-slate-600">
                Mobile:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {customer?.mobile || bill.customerMobile || 'N/A'}
                </span>
              </p>
              <p className="text-slate-600 leading-relaxed">
                Address:{' '}
                <span className="text-slate-800">
                  {customer
                    ? `${customer.address}, ${customer.city}`
                    : bill.customerAddress || 'Kalyan East 421306'}
                </span>
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1">
              <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#0B1F51] border-b border-slate-200 pb-1.5 mb-2">
                Plan, Activation &amp; Expiry Details
              </p>
              <p className="text-sm font-bold text-slate-900">{bill.planName}</p>
              <p className="text-slate-600">
                Speed:{' '}
                <span className="font-mono font-semibold text-[#1D4ED8]">
                  {bill.speedMbps > 0 ? `${formatSpeedLabel(bill.speedMbps)} Unlimited` : 'Custom Plan'}
                </span>{' '}
                {bill.speedMbps > 0 ? `(${customer?.connectionType || 'FTTH'})` : ''}
              </p>
              <p className="text-slate-600">
                Plan Validity:{' '}
                <span className="font-semibold text-slate-900">{planDuration}</span>
              </p>
              <p className="text-slate-600">
                Activation Date:{' '}
                <span className="font-mono font-semibold text-slate-900">{planStart}</span> ·{' '}
                {bill.isExtraBill ? 'Expiry Date:' : `Expiry (${validityDays} Days):`}{' '}
                <span className="font-mono font-bold text-emerald-700">{planExpiry}</span>
              </p>
            </div>
          </div>

          {/* Line Items Table (No Billing Cycle — Mbps, Months Duration & Expiry Date) */}
          <div className="overflow-x-auto scroll-touch-x rounded-lg border border-slate-200">
            <table className="w-full min-w-[460px] text-left border-collapse">
              <thead>
                <tr className="bg-[#0B1F51] text-xs font-semibold text-white">
                  <th className="py-3 px-3">Broadband Plan</th>
                  <th className="py-3 px-3">Speed (Mbps)</th>
                  <th className="py-3 px-3">Validity</th>
                  <th className="py-3 px-3">Expiry Date</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="text-sm text-slate-800">
                <tr>
                  <td className="py-4 px-3">
                    <p className="font-semibold text-slate-900">{bill.planName}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      100% Fiber Broadband · Recharge Date: {planStart}
                    </p>
                  </td>
                  <td className="py-4 px-3 font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums whitespace-nowrap">
                    {bill.speedMbps > 0 ? formatSpeedLabel(bill.speedMbps) : 'Custom'}
                  </td>
                  <td className="py-4 px-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                    {planDuration}
                  </td>
                  <td className="py-4 px-3 font-mono text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {planExpiry}
                  </td>
                  <td className="py-4 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatINR(bill.totalAmount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Payment Details + Totals (No Billing Cycle, No Paid/Unpaid Stamps) */}
          <div className="flex flex-col sm:flex-row justify-between gap-5 items-start">
            <div className="flex-1 w-full text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 text-slate-800 space-y-1.5">
                <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#0B1F51]">
                  Payment &amp; Plan Validity Details
                </p>
                <p>
                  Payment Mode / Bank:{' '}
                  <strong className="text-slate-900">
                    {bill.bankOrGatewayName ||
                      (bill.paymentMethod
                        ? formatPaymentMethodLabel(bill.paymentMethod)
                        : 'PhonePe Online Payment (UPI / Cards / NetBanking)')}
                  </strong>
                </p>
                {bill.paidDate && (
                  <p>
                    Payment Date: <span className="font-mono font-semibold">{bill.paidDate}</span>
                  </p>
                )}
                {(primaryUtr || distinctBankRef) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="space-y-0.5">
                      {primaryUtr && (
                        <p>
                          Real UPI UTR No.:{' '}
                          <span className="font-mono font-bold text-emerald-800">{primaryUtr}</span>
                        </p>
                      )}
                      {distinctBankRef && (
                        <p>
                          Bank / Payment Ref No.:{' '}
                          <span className="font-mono font-bold text-[#0B1F51]">
                            {distinctBankRef}
                          </span>
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUtrDetails}
                      className="no-print inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-[#0B1F51] hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedUtr ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy UTR / Ref</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
                {bill.trackingNumber && (
                  <p>
                    14-Digit Unique Tracking ID:{' '}
                    <span className="font-mono font-bold text-[#0B1F51]">{bill.trackingNumber}</span>
                  </p>
                )}
                <p className="text-slate-600">
                  {bill.speedMbps > 0 ? 'Speed & Validity:' : 'Plan Validity:'}{' '}
                  <span className="font-medium text-slate-800">
                    {bill.speedMbps > 0 ? `${formatSpeedLabel(bill.speedMbps)} · ` : ''}
                    {planDuration} · Expires {planExpiry}
                  </span>
                </p>
              </div>
            </div>

            <div className="w-full sm:w-72 rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Plan Amount</span>
                <span className="font-mono tabular-nums">{formatINR(bill.baseAmount || bill.totalAmount)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono tabular-nums">
                  - {formatINR(Math.max(0, (bill.baseAmount || bill.totalAmount) - bill.totalAmount))}
                </span>
              </div>
              <div className="flex items-center justify-between border-t-2 border-[#0B1F51] pt-2.5 font-bold text-base text-[#0B1F51]">
                <span>Final Payable</span>
                <span className="font-mono tabular-nums">{formatINR(bill.totalAmount)}</span>
              </div>
              <p className="text-[11px] font-medium text-emerald-700 pt-0.5">
                All-Inclusive Price (No Hidden Charges)
              </p>
            </div>
          </div>

          {/* Payment Receipt Confirmation Box */}
          <div
            className={`rounded-lg border p-3.5 text-xs ${
              isPaid
                ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
                : bill.status === 'pending_verification'
                  ? 'border-orange-200 bg-orange-50/90 text-orange-900'
                  : 'border-rose-200 bg-rose-50/90 text-rose-900'
            }`}
          >
            <p className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {isPaid
                ? 'Payment Receipt Confirmed'
                : bill.status === 'pending_verification'
                  ? 'Payment Verification In Progress'
                  : 'Payment Due Notice'}
            </p>
            <p className="mt-1 leading-relaxed">
              {isPaid
                ? `Received ${formatINR(bill.totalAmount)} in full via ${bill.bankOrGatewayName || formatPaymentMethodLabel(bill.paymentMethod)}${primaryUtr ? ` (UTR / Ref: ${primaryUtr})` : ''}. Broadband service valid till ${planExpiry}.`
                : bill.status === 'pending_verification'
                  ? `Payment reference ${primaryUtr || 'submitted'} has been logged and is pending operator verification.`
                  : `Total payable amount is ${formatINR(bill.totalAmount)}. Please quote Invoice No. ${bill.invoiceNumber} during payment.`}
            </p>
          </div>

          {/* Short & Compact Terms & Conditions */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F51]">
              Terms &amp; Conditions
            </p>
            <ul className="mt-1.5 space-y-1 text-[11px] text-slate-700 leading-snug list-disc pl-4">
              {INVOICE_TERMS_AND_CONDITIONS.map((term, idx) => (
                <li key={idx}>{term}</li>
              ))}
            </ul>
          </div>

          {/* Official Company Stamp & Authorized Signature */}
          <div className="border-t border-slate-200 pt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="text-xs text-slate-500 space-y-1 max-w-sm">
              <p className="font-semibold text-[#0B1F51]">{COMPANY_INFO.legalName}</p>
              <p>Computer-generated Official Broadband Receipt (Sole Proprietorship · All-Inclusive Price).</p>
              <p>
                Helpline / WhatsApp:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {COMPANY_INFO.supportPhone}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-4 self-end sm:self-auto">
              {/* Circular Company Stamp Seal */}
              <svg
                viewBox="0 0 120 120"
                className="h-24 w-24 shrink-0 select-none -rotate-12 opacity-90"
                aria-label="Official OneClick Internet Broadband Services Company Stamp"
              >
                <defs>
                  <path
                    id="stampTopArc"
                    d="M 18,60 A 42,42 0 1,1 102,60"
                    fill="none"
                  />
                  <path
                    id="stampBottomArc"
                    d="M 102,60 A 42,42 0 1,1 18,60"
                    fill="none"
                  />
                </defs>
                <circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="rgba(11, 31, 81, 0.04)"
                  stroke="#0B1F51"
                  strokeWidth="2.5"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#0D63C9"
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="31"
                  fill="none"
                  stroke="#0B1F51"
                  strokeWidth="1.2"
                />
                <text
                  fill="#0B1F51"
                  fontSize="7.4"
                  fontWeight="800"
                  letterSpacing="1.2"
                >
                  <textPath href="#stampTopArc" startOffset="50%" textAnchor="middle">
                    ONECLICK BROADBAND
                  </textPath>
                </text>
                <text
                  fill="#0D63C9"
                  fontSize="6.8"
                  fontWeight="700"
                  letterSpacing="1.1"
                >
                  <textPath href="#stampBottomArc" startOffset="50%" textAnchor="middle">
                    KALYAN EAST · 421306
                  </textPath>
                </text>
                <text
                  x="60"
                  y="53"
                  textAnchor="middle"
                  fill="#F96302"
                  fontSize="8"
                  fontWeight="900"
                  letterSpacing="1"
                >
                  OFFICIAL
                </text>
                <text
                  x="60"
                  y="64"
                  textAnchor="middle"
                  fill="#0B1F51"
                  fontSize="8.5"
                  fontWeight="900"
                  letterSpacing="0.8"
                >
                  VERIFIED
                </text>
                <text
                  x="60"
                  y="74"
                  textAnchor="middle"
                  fill="#0D63C9"
                  fontSize="6"
                  fontWeight="700"
                >
                  BILLING DESK
                </text>
              </svg>

              {/* Digital Signature & Authorized Signatory */}
              <div className="text-right">
                <svg
                  viewBox="0 0 180 54"
                  className="ml-auto h-11 w-36 text-[#0B1F51]"
                  aria-hidden="true"
                >
                  <path
                    d="M12 38 C 22 14, 38 12, 34 32 C 30 46, 48 16, 58 26 C 64 32, 70 18, 82 24 C 92 30, 102 14, 112 28 C 118 35, 134 22, 146 25 C 154 27, 162 20, 170 22"
                    fill="none"
                    stroke="#0B1F51"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M24 44 C 66 39, 118 39, 166 42"
                    fill="none"
                    stroke="#F96302"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                </svg>
                <div className="border-t border-slate-300 pt-1">
                  <p className="text-xs font-bold text-[#0B1F51]">Authorized Signatory</p>
                  <p className="text-[11px] font-medium text-slate-600">
                    {COMPANY_INFO.legalName}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
