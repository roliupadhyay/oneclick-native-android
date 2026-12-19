import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { COMPANY_INFO } from '../data/ispData';
import {
  fetchFirestoreBookingsByQuery,
  FirestoreBookingRecord,
} from '../firestoreDb';
import {
  downloadPhonePeReceiptHtml,
  findPhonePeOrder,
  getSavedPhonePeOrders,
  markPhonePeOrderSynced,
  PhonePeOrderRecord,
  PhonePeOrderState,
  savePhonePeOrder,
  verifyPhonePeOrderStatus,
} from '../utils/phonepeCheckout';

interface PhonePePaymentStatusModalProps {
  isOpen: boolean;
  initialOrderId?: string;
  onClose: () => void;
  onPaymentVerified?: (order: PhonePeOrderRecord) => void;
}

function mapFirestoreStatusToOrderState(rawStatus?: string): PhonePeOrderState {
  const upper = (rawStatus || '').trim().toUpperCase();
  if (upper === 'COMPLETED' || upper === 'PAID' || upper === 'SUCCESS') return 'COMPLETED';
  if (upper === 'FAILED' || upper === 'CANCELLED' || upper === 'ERROR') return 'FAILED';
  if (upper === 'UNCONFIGURED') return 'UNCONFIGURED';
  if (upper === 'INITIATED') return 'INITIATED';
  return 'PENDING';
}

function firestoreBookingToOrderRecord(row: FirestoreBookingRecord): PhonePeOrderRecord {
  const speedMatch = row.plan_name.match(/(\d+)\s*Mbps/i);
  const speedMbps = speedMatch ? Number(speedMatch[1]) : 100;
  const nowIso = row.created_at || new Date().toISOString();
  const state = mapFirestoreStatusToOrderState(row.payment_status);

  return {
    merchantOrderId: row.transaction_id || `OC-${row.id || Date.now()}`,
    orderType: row.booking_type === 'new_connection' ? 'new_connection' : 'plan_renewal',
    planId: 'broadband-online',
    planName: row.plan_name || 'OneClick Fiber Broadband Plan',
    speedMbps,
    validityLabel: 'Prepaid Broadband Plan',
    validityDays: 30,
    amountInr: Number(row.amount) || 0,
    fullName: row.customer_name || 'Customer',
    mobile: row.mobile || '',
    address: row.address || COMPANY_INFO.serviceRegion,
    pincode: row.pincode || '421306',
    state,
    transactionId: row.transaction_id || '',
    paymentMode: 'PhonePe Standard Checkout',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    verifiedAtIso: state === 'COMPLETED' ? nowIso : undefined,
  };
}

export const PhonePePaymentStatusModal: React.FC<PhonePePaymentStatusModalProps> = ({
  isOpen,
  initialOrderId = '',
  onClose,
  onPaymentVerified,
}) => {
  const [lookupInput, setLookupInput] = useState(initialOrderId);
  const [activeOrder, setActiveOrder] = useState<PhonePeOrderRecord | null>(null);
  const [savedOrders, setSavedOrders] = useState<PhonePeOrderRecord[]>([]);
  const [matchedRecords, setMatchedRecords] = useState<FirestoreBookingRecord[]>([]);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const runVerification = useCallback(
    async (queryInput: string) => {
      const cleanQuery = queryInput.trim();
      if (!cleanQuery) return;
      setChecking(true);
      setErrorMessage('');
      setStatusMessage('');

      const digitsOnly = cleanQuery.replace(/\D/g, '');
      const isPureMobileLookup = /^\d{10}$/.test(cleanQuery) || (digitsOnly.length === 10 && !/[A-Za-z]/.test(cleanQuery));

      // Always check Firestore bookings collection first so cross-device lookup works seamlessly
      const dbLookup = await fetchFirestoreBookingsByQuery(cleanQuery);
      setMatchedRecords(dbLookup.records);

      if (isPureMobileLookup) {
        const localByMob = getSavedPhonePeOrders().filter(
          (o) => (o.mobile || '').replace(/\D/g, '').slice(-10) === digitsOnly
        );

        if (dbLookup.records.length > 0) {
          const topOrder = firestoreBookingToOrderRecord(dbLookup.records[0]);
          setActiveOrder(topOrder);
          setStatusMessage(
            `Found ${dbLookup.records.length} booking/payment record${dbLookup.records.length > 1 ? 's' : ''} for mobile ${digitsOnly}.`
          );
          setChecking(false);
          return;
        }

        if (localByMob.length > 0) {
          setActiveOrder(localByMob[0]);
          setStatusMessage(
            `Found ${localByMob.length} saved order${localByMob.length > 1 ? 's' : ''} for mobile ${digitsOnly}.`
          );
          setChecking(false);
          return;
        }

        setActiveOrder(null);
        setErrorMessage(`No booking or payment receipts found for mobile number ${digitsOnly}.`);
        setChecking(false);
        return;
      }

      // Transaction ID / Merchant Order ID flow
      let localExisting = findPhonePeOrder(cleanQuery);
      if (!localExisting && dbLookup.records.length > 0) {
        const hydrated = firestoreBookingToOrderRecord(dbLookup.records[0]);
        localExisting = savePhonePeOrder(hydrated);
      }

      if (localExisting) {
        setActiveOrder(localExisting);
      }

      // If this is a non-PhonePe booking/complaint ID found in Firestore, show it immediately without calling PhonePe API
      if (!cleanQuery.toUpperCase().startsWith('OCPP') && localExisting) {
        setSavedOrders(getSavedPhonePeOrders());
        setStatusMessage('Booking and payment receipt loaded from saved records.');
        setChecking(false);
        return;
      }

      const result = await verifyPhonePeOrderStatus(cleanQuery);
      setChecking(false);
      setSavedOrders(getSavedPhonePeOrders());

      if (result.order) {
        setActiveOrder(result.order);
      } else if (localExisting) {
        setActiveOrder(localExisting);
      }

      if (result.ok && result.state === 'COMPLETED' && result.order) {
        setStatusMessage(
          'Payment verified successfully via PhonePe Standard Checkout. Your broadband order receipt has been saved.'
        );
        if (!result.order.syncedToStore && onPaymentVerified) {
          onPaymentVerified(result.order);
          markPhonePeOrderSynced(result.order.merchantOrderId);
          setSavedOrders(getSavedPhonePeOrders());
        }
      } else if (result.ok && result.state === 'PENDING') {
        setStatusMessage(
          'Your payment is currently pending confirmation from your bank / PhonePe. Click "Refresh Status" in a few seconds.'
        );
      } else if (result.ok && result.state === 'FAILED') {
        setErrorMessage(
          'This payment did not complete. If any amount was debited due to a technical error, a 100% refund is automatically processed within 5–7 working days to your original payment method.'
        );
      } else if (!result.configured) {
        setErrorMessage(
          result.error ||
            'PhonePe live verification will activate once gateway credentials are configured in Cloudflare Pages.'
        );
      } else if (!localExisting) {
        setErrorMessage(result.error || 'Could not find or verify this Order ID / Transaction ID.');
      }
    },
    [onPaymentVerified]
  );

  useEffect(() => {
    if (!isOpen) return;
    const allOrders = getSavedPhonePeOrders();
    setSavedOrders(allOrders);
    setMatchedRecords([]);
    setErrorMessage('');
    setStatusMessage('');

    if (initialOrderId) {
      setLookupInput(initialOrderId);
      void runVerification(initialOrderId);
    } else if (allOrders.length > 0) {
      setActiveOrder(allOrders[0]);
      setLookupInput(allOrders[0].merchantOrderId);
    } else {
      setActiveOrder(null);
      setLookupInput('');
    }
  }, [isOpen, initialOrderId, runVerification]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (cleaned.length < 4) {
      setErrorMessage('Please enter a valid 10-digit Mobile Number or Transaction / Order ID.');
      return;
    }
    void runVerification(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phonepe-receipt-title"
      onClick={onClose}
    >
      <div
        className="my-auto flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1F51] px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0 no-print">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#FF9A4D]">
              {COMPANY_INFO.legalName} · Payment Receipt &amp; Live Lookup
            </p>
            <h2
              id="phonepe-receipt-title"
              className="mt-0.5 font-display text-lg font-bold tracking-tight text-white"
            >
              Payment Receipt &amp; Order Status
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment receipt dialog"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-100 hover:bg-white/15 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Mobile Number / Transaction ID Lookup Bar */}
          <form onSubmit={handleManualLookup} className="flex flex-col sm:flex-row gap-2 no-print">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Enter 10-digit Mobile Number or Transaction ID (e.g. OCPP...)"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={checking}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F51] hover:bg-[#13337D] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              {checking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  <span>Lookup Receipt</span>
                </>
              )}
            </button>
          </form>

          {statusMessage && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs sm:text-sm text-emerald-950 flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5"
            >
              <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Multiple live records found for Mobile Number */}
          {matchedRecords.length > 1 && (
            <div className="space-y-2 no-print">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Matching Booking &amp; Payment Records ({matchedRecords.length})
              </p>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {matchedRecords.slice(0, 8).map((rec, idx) => (
                  <button
                    key={`${rec.transaction_id}-${idx}`}
                    type="button"
                    onClick={() => {
                      setActiveOrder(firestoreBookingToOrderRecord(rec));
                      setLookupInput(rec.transaction_id || rec.mobile);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#0B1F51] truncate">
                        {rec.transaction_id}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {rec.plan_name} · {rec.customer_name}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xs font-bold text-slate-900">
                        ₹{Number(rec.amount || 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        {rec.payment_status}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Active Receipt Card */}
          {activeOrder ? (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Merchant Order / Transaction ID
                  </p>
                  <p className="font-mono text-sm font-bold text-[#0B1F51]">
                    {activeOrder.merchantOrderId}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold ${
                    activeOrder.state === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : activeOrder.state === 'FAILED'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {activeOrder.state === 'COMPLETED' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : activeOrder.state === 'FAILED' ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {activeOrder.state === 'COMPLETED'
                      ? 'Payment Verified'
                      : activeOrder.state === 'FAILED'
                        ? 'Payment Failed'
                        : activeOrder.state === 'UNCONFIGURED'
                          ? 'Saved Order (Gateway Pending Setup)'
                          : 'Pending Verification'}
                  </span>
                </span>
              </div>

              <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F51]">
                      Customer &amp; Installation Details
                    </p>
                    <p className="font-bold text-slate-900">{activeOrder.fullName}</p>
                    {activeOrder.mobile && (
                      <p className="text-slate-600">
                        Mobile: <span className="font-mono font-semibold text-slate-900">{activeOrder.mobile}</span>
                      </p>
                    )}
                    <p className="text-slate-600">
                      Address:{' '}
                      <span className="text-slate-900">
                        {activeOrder.address} — {activeOrder.pincode}
                      </span>
                    </p>
                    {activeOrder.userId && (
                      <p className="text-slate-600">
                        User ID: <span className="font-mono font-semibold text-slate-900">{activeOrder.userId}</span>
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F51]">
                      Plan &amp; Transaction Summary
                    </p>
                    <p className="font-bold text-slate-900">
                      {activeOrder.orderType === 'new_connection'
                        ? 'New Fiber Connection'
                        : 'Broadband Plan Renewal'}
                    </p>
                    <p className="text-slate-700">
                      {activeOrder.planName}
                      {activeOrder.speedMbps > 0 ? ` · ${activeOrder.speedMbps} Mbps` : ''}
                    </p>
                    <p className="text-slate-600">
                      Validity:{' '}
                      <span className="font-semibold text-slate-900">
                        {activeOrder.validityLabel} ({activeOrder.validityDays} Days)
                      </span>
                    </p>
                    {activeOrder.transactionId && (
                      <p className="text-slate-600">
                        Transaction Ref:{' '}
                        <span className="font-mono font-bold text-emerald-800">
                          {activeOrder.transactionId}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-blue-50/50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#0B1F51]">Final Net Price</p>
                    <p className="text-[11px] font-medium text-emerald-700">
                      All-Inclusive Price (No Hidden Charges)
                    </p>
                  </div>
                  <p className="font-mono text-xl font-extrabold text-[#0B1F51] tabular-nums">
                    ₹{activeOrder.amountInr.toLocaleString('en-IN')}.00
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 no-print">
                  <button
                    type="button"
                    onClick={() => downloadPhonePeReceiptHtml(activeOrder)}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1F51] hover:bg-[#13337D] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print / Save PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void runVerification(activeOrder.merchantOrderId)}
                    disabled={checking}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                    <span>Refresh Status</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-2">
              <ShieldCheck className="mx-auto h-8 w-8 text-[#0D63C9]" />
              <p className="font-display text-sm font-bold text-[#0B1F51]">
                Search Your Payment Receipt or Order Status
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Enter your 10-digit Mobile Number or Merchant Order / Transaction ID above to fetch
                your live receipt, or select any broadband plan to book or renew online.
              </p>
            </div>
          )}

          {/* Recent Saved Orders in localStorage */}
          {savedOrders.length > 1 && (
            <div className="space-y-2 no-print">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Recent Orders Saved on This Browser
              </p>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {savedOrders.slice(0, 5).map((ord) => (
                  <button
                    key={ord.merchantOrderId}
                    type="button"
                    onClick={() => {
                      setActiveOrder(ord);
                      setLookupInput(ord.merchantOrderId);
                      setErrorMessage('');
                      setStatusMessage('');
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#0B1F51] truncate">
                        {ord.merchantOrderId}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {ord.planName} · {ord.fullName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xs font-bold text-slate-900">
                        ₹{ord.amountInr.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">{ord.state}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 border-t border-slate-200 pt-3">
            {COMPANY_INFO.legalName} · {COMPANY_INFO.officeAddress} · Support:{' '}
            <span className="font-mono font-semibold text-slate-700">
              {COMPANY_INFO.supportPhone}
            </span>{' '}
            ({COMPANY_INFO.workingHours})
          </p>
        </div>
      </div>
    </div>
  );
};
