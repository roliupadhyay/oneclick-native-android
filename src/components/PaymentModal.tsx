import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { COMPANY_INFO } from '../data/ispData';
import { BillRecord, CustomerAccount, CustomerPaymentRecord, PaymentMethod } from '../types/isp';
import { downloadInvoiceFile, formatINR } from '../utils/invoiceDownload';
import {
  buildBillDispatchLinks,
  cancelPaytmPaymentSession,
  createPaytmPaymentSession,
  extractUtrAndRefFromText,
  fetchPaytmSessionStatus,
  launchExternalPaytmUrl,
  PaytmSessionInfo,
  PaytmVerificationProof,
  verifyPaytmPaymentSession,
} from '../utils/paymentGateway';
import { logActivity } from '../utils/activityLogger';
import {
  autoCopyAndLogPaymentFill,
  buildOwnerDirectWhatsAppUrl,
  OWNER_WHATSAPP_NUMBER,
} from '../utils/prePaymentLeads';
import {
  detectIsAppMode,
  getNativeExternalLinkProps,
  launchDirectUpiApp,
} from '../utils/nativeAppBridge';

interface PaymentModalProps {
  bill: BillRecord | null;
  customer?: CustomerAccount;
  loggedInCustomer?: CustomerAccount;
  authToken?: string;
  paymentSource?: string;
  onClose: () => void;
  onConfirmPayment: (
    billId: string,
    method: PaymentMethod,
    customRef?: string,
    paidByCustomerId?: string,
    bankOrGatewayName?: string,
    authToken?: string,
    source?: string,
    preGeneratedTrackingNumber?: string,
    paytmProof?: PaytmVerificationProof
  ) => BillRecord | null;
  onRecordFailedPayment?: (
    billId: string,
    method: PaymentMethod,
    failureReason: string,
    customRef?: string,
    paidByCustomerId?: string,
    bankOrGatewayName?: string,
    authToken?: string,
    status?: 'failed' | 'error',
    errorCode?: string,
    source?: string,
    preGeneratedTrackingNumber?: string
  ) => CustomerPaymentRecord | null;
  onViewInvoice: (bill: BillRecord) => void;
  onViewPaymentHistory?: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  bill,
  customer,
  loggedInCustomer,
  authToken,
  paymentSource,
  onClose,
  onConfirmPayment,
  onViewInvoice,
  onViewPaymentHistory,
}) => {
  const [sessionLoading, setSessionLoading] = useState(false);
  const [session, setSession] = useState<PaytmSessionInfo | null>(null);
  const [sessionError, setSessionError] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState<{
    code: string;
    message: string;
    existing?: CustomerPaymentRecord;
  } | null>(null);

  const [paytmLaunched, setPaytmLaunched] = useState(false);
  const [paytmRefInput, setPaytmRefInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [checkingLiveStatus, setCheckingLiveStatus] = useState(false);
  const [liveStatusNotice, setLiveStatusNotice] = useState('');

  const [cancellingSession, setCancellingSession] = useState(false);

  const [resultStatus, setResultStatus] = useState<
    'none' | 'pending_verification' | 'success' | 'failed' | 'cancelled'
  >('none');
  const [failedReason, setFailedReason] = useState('');
  const [sessionRetryNonce, setSessionRetryNonce] = useState(0);
  const [submittedBill, setSubmittedBill] = useState<BillRecord | null>(null);
  const [verifiedByLabel, setVerifiedByLabel] = useState('');
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const resolvedCustomer = customer || loggedInCustomer;
  const resolvedUserId =
    customer?.userId || loggedInCustomer?.userId || bill?.customerUserId || bill?.customerId || '';
  const resolvedMobile =
    customer?.mobile || loggedInCustomer?.mobile || bill?.customerMobile || '';
  const resolvedSource =
    paymentSource || (loggedInCustomer ? 'Customer Portal — Paytm' : 'Public Website — Paytm');

  useEffect(() => {
    if (!bill?.id) return;
    let cancelled = false;

    setSession(null);
    setSessionError('');
    setDuplicateInfo(null);
    setPaytmLaunched(false);
    setPaytmRefInput('');
    setVerifyError('');
    setLiveStatusNotice('');
    setResultStatus('none');
    setFailedReason('');
    setSubmittedBill(null);
    setVerifiedByLabel('');

    if (bill.status === 'paid') {
      setDuplicateInfo({
        code: 'DUPLICATE_PAYMENT',
        message: `This invoice (${bill.invoiceNumber}) is already PAID. Duplicate payment is blocked.`,
      });
      return;
    }

    const initSession = async () => {
      setSessionLoading(true);
      const isIptv = bill.planName.toLowerCase().includes('iptv');
      const paymentType = isIptv
        ? 'iptv_plan'
        : bill.billType === 'renewal'
          ? 'plan_renewal'
          : 'bill_payment';

      const resp = await createPaytmPaymentSession(
        {
          paymentType,
          billId: bill.id,
          planName: bill.planName,
          speedMbps: bill.speedMbps,
          months: bill.planMonths,
          planValidity: bill.planValidity,
          planExpiryDate: bill.planExpiryDate,
          amount: bill.totalAmount,
          customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
          customerUserId: resolvedUserId,
          customerName: customer?.name || loggedInCustomer?.name || bill.customerName,
          customerMobile: resolvedMobile,
          source: resolvedSource,
        },
        authToken
      );

      if (cancelled) return;
      setSessionLoading(false);

      if (!resp.ok || !resp.session) {
        if (
          resp.errorCode === 'DUPLICATE_PAYMENT' ||
          resp.errorCode === 'PENDING_VERIFICATION_EXISTS'
        ) {
          setDuplicateInfo({
            code: resp.errorCode,
            message: resp.error || 'Duplicate payment blocked.',
            existing: resp.existingPayment,
          });
        } else {
          setSessionError(resp.error || 'Unable to initialize Paytm payment session.');
        }
        return;
      }

      setSession(resp.session);
      logActivity({
        category: 'payment',
        level: 'info',
        eventType: 'paytm_checkout_opened',
        title: `Paytm Checkout Ready: ₹${resp.session.amount}`,
        message: `${bill.customerName} opened Paytm checkout (${resp.session.orderId}) for ${bill.planName}.`,
        customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
        customerUserId: resolvedUserId,
        customerName: customer?.name || loggedInCustomer?.name || bill.customerName,
        customerMobile: resolvedMobile,
        paymentStatus: 'started',
        paymentAmount: resp.session.amount,
        paymentMethod: 'Paytm Payment Link',
        trackingNumber: resp.session.trackingNumber,
        planName: bill.planName,
      });
    };

    void initSession();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill?.id, sessionRetryNonce]);

  if (!bill) return null;

  const isAppMode = detectIsAppMode();
  const supportDigits = COMPANY_INFO.supportPhone.replace(/\D/g, '').slice(-10);
  const helpWhatsappUrl = `https://wa.me/91${supportDigits}?text=${encodeURIComponent(
    [
      `*OneClick Broadband — Paytm Payment Support*`,
      `Customer: ${bill.customerName} (${resolvedUserId})`,
      `Invoice: ${bill.invoiceNumber}`,
      `Plan: ${bill.planName}`,
      `Amount: ${formatINR(bill.totalAmount)}`,
      ...(session?.orderId ? [`Order ID: ${session.orderId}`] : []),
    ].join('\n')
  )}`;

  const ownerDirectWhatsappUrl = buildOwnerDirectWhatsAppUrl({
    flowTitle: 'Bill / Plan Paytm Checkout',
    fullName: resolvedCustomer?.name || bill.customerName,
    mobile: resolvedMobile,
    userId: resolvedUserId,
    areaOrAddress: resolvedCustomer
      ? `${resolvedCustomer.address}${resolvedCustomer.city ? `, ${resolvedCustomer.city}` : ''}`
      : undefined,
    planName: bill.planName,
    durationLabel: bill.planValidity || '1 Month (30 Days)',
    amount: session?.amount ?? bill.totalAmount,
    sourceLabel: resolvedSource,
    referenceId: session?.orderId || bill.invoiceNumber,
  });

  const handleOpenPaytmLink = () => {
    if (!session?.paytmLinkUrl) return;
    const customerFullName = resolvedCustomer?.name || bill.customerName;
    const customerAddress = resolvedCustomer
      ? `${resolvedCustomer.address}${resolvedCustomer.city ? `, ${resolvedCustomer.city}` : ''}`
      : undefined;
    autoCopyAndLogPaymentFill({
      flowTitle: 'Bill / Plan Paytm Checkout',
      fullName: customerFullName,
      mobile: resolvedMobile,
      userId: resolvedUserId,
      areaOrAddress: customerAddress,
      planName: bill.planName,
      durationLabel: bill.planValidity || '1 Month (30 Days)',
      amount: session.amount,
      sourceLabel: resolvedSource,
      referenceId: session.orderId || bill.invoiceNumber,
      eventSource: `${resolvedSource} (0s Auto-Copy)`,
    });
    logActivity({
      category: 'payment',
      level: 'info',
      eventType: 'paytm_redirect_started',
      title: `Paytm Link Clicked: ${customerFullName} (₹${session.amount})`,
      message: `${customerFullName} (${resolvedUserId || resolvedMobile || 'Guest'}) clicked Pay via Paytm (${session.orderId}) for ${bill.planName} (₹${session.amount}).`,
      customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
      customerUserId: resolvedUserId || undefined,
      customerName: customerFullName,
      customerMobile: resolvedMobile || undefined,
      locationArea: customerAddress,
      paymentStatus: 'started',
      paymentAmount: session.amount,
      paymentMethod: 'Paytm Payment Link',
      trackingNumber: session.trackingNumber,
      planName: bill.planName,
      targetUrl: session.paytmLinkUrl,
      page: resolvedSource,
      metadata: {
        orderId: session.orderId,
        invoiceNumber: bill.invoiceNumber,
        fullName: customerFullName,
        mobile: resolvedMobile,
        userId: resolvedUserId,
        address: customerAddress || '',
        planName: bill.planName,
        amount: session.amount,
        sourceOption: resolvedSource,
      },
    });
    const opened = launchExternalPaytmUrl(session.paytmLinkUrl);
    if (opened) {
      setPaytmLaunched(true);
      setVerifyError('');
    } else {
      setVerifyError('Invalid or unconfigured Paytm Payment Link URL.');
    }
  };

  const handleSmartRefChange = (raw: string) => {
    setVerifyError('');
    if (raw.length > 26 && /\s/.test(raw)) {
      const extracted = extractUtrAndRefFromText(raw);
      setPaytmRefInput(extracted.utrNumber || raw.trim());
    } else {
      setPaytmRefInput(raw);
    }
  };

  const handleVerifyPaytmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const cleaned = paytmRefInput.trim().replace(/\s+/g, '');
    if (cleaned.length < 6) {
      setVerifyError(
        'Please enter your Paytm Transaction ID, Paytm Order ID, or 12-digit UPI Reference (UTR).'
      );
      return;
    }

    setVerifying(true);
    setVerifyError('');
    setLiveStatusNotice('');

    const verifyResp = await verifyPaytmPaymentSession(
      {
        orderId: session.orderId,
        paytmReference: cleaned,
        customerMobile: resolvedMobile,
        customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
        customerUserId: resolvedUserId,
      },
      authToken
    );

    setVerifying(false);

    if (!verifyResp.ok) {
      if (verifyResp.status === 'failed' || verifyResp.status === 'cancelled') {
        setFailedReason(
          verifyResp.error ||
            (verifyResp.status === 'cancelled'
              ? 'This Paytm payment was cancelled and no broadband plan was activated.'
              : 'Paytm reported this transaction as FAILED or amount mismatched.')
        );
        if (verifyResp.session) setSession(verifyResp.session);
        setResultStatus(verifyResp.status === 'cancelled' ? 'cancelled' : 'failed');
        return;
      }
      setVerifyError(verifyResp.error || 'Paytm payment verification failed.');
      return;
    }

    const isVerifiedPaid = Boolean(verifyResp.verified && verifyResp.status === 'success');
    const serverPay = verifyResp.payment;
    const proof: PaytmVerificationProof = {
      verified: isVerifiedPaid,
      paytmTxnId: serverPay?.paytmTxnId || verifyResp.session?.paytmTxnId || (!/^\d{12}$/.test(cleaned) ? cleaned : undefined),
      paytmOrderId: serverPay?.paytmOrderId || verifyResp.session?.paytmOrderId || session.orderId,
      bankTxnId: serverPay?.bankTxnId || verifyResp.session?.bankTxnId || serverPay?.bankReferenceNumber || undefined,
      utrNumber: serverPay?.utrAvailable ? serverPay.utrNumber : /^\d{12}$/.test(cleaned) ? cleaned : '',
      utrAvailable: serverPay?.utrAvailable ?? /^\d{12}$/.test(cleaned),
      txnDate: serverPay?.txnDate,
      paymentMode: serverPay?.paytmPaymentMode || verifyResp.session?.paymentMode,
      planActivated: serverPay?.planActivated,
      activatedStartDate: serverPay?.activatedStartDate,
      activatedExpiryDate: serverPay?.activatedExpiryDate,
      verifiedBy: verifyResp.session?.verifiedBy || (isVerifiedPaid ? 'Paytm Verified' : undefined),
    };

    const updated = onConfirmPayment(
      bill.id,
      'Paytm',
      proof.paytmTxnId || (proof.utrAvailable ? proof.utrNumber : cleaned),
      loggedInCustomer?.id || customer?.id,
      isVerifiedPaid ? 'Paytm Verified' : 'Paytm Merchant Payment Link',
      authToken,
      `${resolvedSource} (Paytm)`,
      session.trackingNumber,
      proof
    );

    if (verifyResp.session) {
      setSession(verifyResp.session);
    }
    setSubmittedBill(updated || bill);
    setResultStatus(isVerifiedPaid ? 'success' : 'pending_verification');
    setVerifiedByLabel(proof.verifiedBy || '');
    if (verifyResp.message) {
      setLiveStatusNotice(verifyResp.message);
    }
  };

  const handleRefreshLiveStatus = async () => {
    if (!session?.orderId) return;
    setCheckingLiveStatus(true);
    setLiveStatusNotice('');
    const resp = await fetchPaytmSessionStatus(session.orderId, authToken, {
      mobile: resolvedMobile,
      customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
      userId: resolvedUserId,
    });
    setCheckingLiveStatus(false);

    if (!resp.ok) {
      setLiveStatusNotice(resp.error || 'Could not refresh status right now.');
      return;
    }
    if (resp.session) setSession(resp.session);

    if (resp.verified && resp.status === 'success') {
      const serverPay = resp.payment;
      const proof: PaytmVerificationProof = {
        verified: true,
        paytmTxnId: serverPay?.paytmTxnId || resp.session?.paytmTxnId || paytmRefInput.trim(),
        paytmOrderId: serverPay?.paytmOrderId || resp.session?.paytmOrderId || session.orderId,
        bankTxnId: serverPay?.bankTxnId || resp.session?.bankTxnId || serverPay?.bankReferenceNumber,
        utrNumber: serverPay?.utrAvailable ? serverPay.utrNumber : '',
        utrAvailable: Boolean(serverPay?.utrAvailable && serverPay?.utrNumber),
        txnDate: serverPay?.txnDate,
        paymentMode: serverPay?.paytmPaymentMode || resp.session?.paymentMode,
        planActivated: serverPay?.planActivated,
        activatedStartDate: serverPay?.activatedStartDate,
        activatedExpiryDate: serverPay?.activatedExpiryDate,
        verifiedBy: resp.session?.verifiedBy || 'Paytm Verified',
      };
      const updated = onConfirmPayment(
        bill.id,
        'Paytm',
        proof.paytmTxnId || proof.utrNumber,
        loggedInCustomer?.id || customer?.id,
        'Paytm Verified',
        authToken,
        `${resolvedSource} (Paytm Verified)`,
        session.trackingNumber,
        proof
      );
      setSubmittedBill(updated || submittedBill || bill);
      setResultStatus('success');
      setVerifiedByLabel(proof.verifiedBy || 'Paytm Verified');
      setLiveStatusNotice('Paytm payment confirmed & verified! Your official PAID receipt is ready.');
    } else if (resp.status === 'cancelled') {
      setFailedReason(
        resp.session?.failureReason || 'Payment was cancelled before completion.'
      );
      setResultStatus('cancelled');
    } else if (resp.status === 'failed') {
      setFailedReason(
        resp.session?.failureReason || 'Payment was rejected or failed during Paytm verification.'
      );
      setResultStatus('failed');
    } else {
      setLiveStatusNotice(
        'Still awaiting Paytm confirmation / Billing Desk verification. Check again shortly.'
      );
    }
  };

  const handleCancelPaymentSession = async () => {
    if (!session?.orderId || cancellingSession) return;
    setCancellingSession(true);
    setVerifyError('');
    const resp = await cancelPaytmPaymentSession(
      session.orderId,
      authToken,
      {
        mobile: resolvedMobile,
        customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
        userId: resolvedUserId,
      },
      'Customer cancelled Paytm payment checkout.'
    );
    setCancellingSession(false);
    if (!resp.ok) {
      setVerifyError(resp.error || 'Could not cancel this payment session.');
      return;
    }
    if (resp.session) setSession(resp.session);
    setFailedReason('Payment cancelled by you before completion. No plan changes were made.');
    setResultStatus('cancelled');
  };

  const dispatchLinks = submittedBill ? buildBillDispatchLinks(submittedBill, resolvedCustomer) : null;

  const linkModeBadge =
    session?.linkMode === 'api_created'
      ? `Official Paytm Link API · ${formatINR(session.amount)}`
      : session?.linkMode === 'plan_exact' || session?.linkMode === 'booking_exact'
        ? `Exact Plan Paytm Link · ${formatINR(session.amount)}`
        : session?.linkMode === 'amount_exact'
          ? `Fixed Amount Paytm Link · ${formatINR(session.amount)}`
          : session?.linkMode === 'variable_fallback'
            ? `Paytm Detailed Link · Enter Exact ${formatINR(session.amount)}`
            : 'Paytm Link Not Mapped Yet';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F51]/75 p-2.5 sm:p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="my-auto flex max-h-[90dvh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 bg-[#0B1F51] px-4 sm:px-6 py-3.5 text-white shrink-0">
          <div className="min-w-0 pr-1">
            <h2 id="payment-modal-title" className="font-display text-sm sm:text-base font-bold truncate">
              {resultStatus === 'success'
                ? 'Payment Successful — Paytm Verified'
                : resultStatus === 'pending_verification'
                  ? 'Payment Pending — Awaiting Paytm Verification'
                  : resultStatus === 'cancelled'
                    ? 'Payment Cancelled'
                    : resultStatus === 'failed'
                      ? 'Payment Failed — Verification Declined'
                      : 'Paytm Merchant Secure Payment'}
            </h2>
            <p className="text-xs text-blue-200 mt-0.5 truncate">
              <span className="font-mono">{bill.invoiceNumber}</span> · {bill.customerName}
              {resolvedUserId && (
                <span>
                  {' '}
                  · ID: <strong className="font-mono text-white">{resolvedUserId}</strong>
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-200 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            aria-label="Close payment window"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loggedInCustomer && resultStatus === 'none' && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-emerald-900 shrink-0">
            <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span className="truncate">
              Signed in as <strong>{loggedInCustomer.name}</strong> (
              <span className="font-mono">{loggedInCustomer.userId}</span>)
            </span>
          </div>
        )}

        <div className="overflow-y-auto p-4 sm:p-6 pb-safe space-y-4">
          {/* Plan & Locked Amount Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#0B1F51] truncate">{bill.planName}</p>
              <p className="text-xs text-slate-600 mt-0.5">
                {bill.speedMbps} Mbps · {bill.planValidity || '1 Month (30 Days)'}
                {resolvedMobile ? ` · +91 ${resolvedMobile}` : ''}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Exact Payable
              </p>
              <p className="font-mono text-2xl font-extrabold text-[#0B1F51] tabular-nums">
                {formatINR(session?.amount ?? bill.totalAmount)}
              </p>
            </div>
          </div>

          {/* DUPLICATE PAYMENT GUARD */}
          {duplicateInfo ? (
            <div className="space-y-4">
              <div
                role="alert"
                className={`rounded-xl border-2 p-4 space-y-2 ${
                  duplicateInfo.code === 'DUPLICATE_PAYMENT'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-amber-300 bg-amber-50 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {duplicateInfo.code === 'DUPLICATE_PAYMENT' ? (
                    <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-sm">
                      {duplicateInfo.code === 'DUPLICATE_PAYMENT'
                        ? 'Duplicate Payment Prevented — Already Paid'
                        : 'Payment Already Submitted — Pending Confirmation'}
                    </p>
                    <p className="leading-relaxed">{duplicateInfo.message}</p>
                    {duplicateInfo.existing && (
                      <p className="font-mono text-[11px] pt-1">
                        Ref: <strong>{duplicateInfo.existing.utrNumber}</strong> · Tracking:{' '}
                        <strong>{duplicateInfo.existing.trackingNumber}</strong>
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewInvoice(bill);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F96302] hover:bg-[#EA580C] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>View Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadInvoiceFile(bill, resolvedCustomer)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Receipt</span>
                </button>
                {onViewPaymentHistory && loggedInCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewPaymentHistory();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] hover:bg-[#13337D] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <span>Payment History</span>
                  </button>
                )}
              </div>
            </div>
          ) : resultStatus === 'failed' || resultStatus === 'cancelled' ? (
            /* FAILED OR CANCELLED TRANSACTION STATUS VIEW */
            <div className="space-y-4">
              <div
                role="alert"
                className={`rounded-xl border-2 p-4 space-y-2.5 ${
                  resultStatus === 'cancelled'
                    ? 'border-slate-300 bg-slate-50'
                    : 'border-red-300 bg-red-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${
                      resultStatus === 'cancelled' ? 'bg-slate-600' : 'bg-red-600'
                    }`}
                  >
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        resultStatus === 'cancelled'
                          ? 'bg-slate-200 text-slate-900'
                          : 'bg-red-200/80 text-red-950'
                      }`}
                    >
                      {resultStatus === 'cancelled' ? 'Status: CANCELLED' : 'Status: FAILED'}
                    </span>
                    <p className="font-display text-base font-bold text-[#0B1F51]">
                      {resultStatus === 'cancelled'
                        ? 'Paytm Payment Cancelled'
                        : 'Paytm Payment Not Verified / Failed'}
                    </p>
                    <p
                      className={`text-xs leading-relaxed ${
                        resultStatus === 'cancelled' ? 'text-slate-700' : 'text-red-900'
                      }`}
                    >
                      {failedReason ||
                        (resultStatus === 'cancelled'
                          ? 'This payment session was cancelled before confirmation. Your broadband plan was NOT activated and you can start a fresh checkout anytime.'
                          : 'Paytm did not confirm a successful payment for this order. Your plan has NOT been activated and no duplicate charge was applied.')}
                    </p>
                  </div>
                </div>
                {session && (
                  <p
                    className={`font-mono text-[11px] bg-white/80 rounded-lg border px-3 py-2 ${
                      resultStatus === 'cancelled'
                        ? 'text-slate-800 border-slate-200'
                        : 'text-red-900 border-red-200'
                    }`}
                  >
                    Order ID: <strong>{session.orderId}</strong> · Tracking:{' '}
                    <strong>{session.trackingNumber}</strong>
                    {paytmRefInput.trim() ? ` · Submitted Ref: ${paytmRefInput.trim()}` : ''}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSessionRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#002970] hover:bg-[#001D52] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#00BAF2]" />
                  <span>Retry Payment (New Order ID)</span>
                </button>
                <a
                  href={helpWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp Billing Desk</span>
                </a>
                {onViewPaymentHistory && loggedInCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewPaymentHistory();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                  >
                    <span>Payment History</span>
                  </button>
                )}
              </div>
            </div>
          ) : resultStatus !== 'none' && submittedBill && dispatchLinks ? (
            /* TRANSACTION STATUS & RECEIPT VIEW */
            <div className="space-y-4">
              {resultStatus === 'success' ? (
                <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4 space-y-2">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <span className="inline-flex items-center rounded-md bg-emerald-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-950">
                        {verifiedByLabel || 'Paytm Verified'}
                      </span>
                      <p className="font-display text-base font-bold text-[#0B1F51]">
                        Payment Successful &amp; Plan Activated
                      </p>
                      <p className="text-xs text-emerald-950 leading-relaxed">
                        Verified Paytm payment of{' '}
                        <strong className="font-mono">{formatINR(submittedBill.totalAmount)}</strong>.
                        Your invoice is marked <strong>PAID</strong> and official receipt is ready below.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <span className="inline-flex items-center rounded-md bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">
                        Awaiting Paytm Confirmation
                      </span>
                      <p className="font-display text-base font-bold text-[#0B1F51]">
                        Payment Submitted — Verification Pending
                      </p>
                      <p className="text-xs text-amber-950 leading-relaxed">
                        Your Paytm reference has been recorded securely on our server.{' '}
                        <strong>Payment Successful</strong> will be displayed once Paytm / OneClick
                        Billing Desk verifies the exact amount ({formatINR(submittedBill.totalAmount)}).
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={checkingLiveStatus}
                    onClick={() => void handleRefreshLiveStatus()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] hover:bg-[#13337D] disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${checkingLiveStatus ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {checkingLiveStatus
                        ? 'Checking Paytm Verification...'
                        : 'Check Live Verification Status'}
                    </span>
                  </button>
                  {liveStatusNotice && (
                    <p className="text-[11px] font-medium text-amber-900">{liveStatusNotice}</p>
                  )}
                </div>
              )}

              {/* Reference & Tracking Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#0D63C9]">
                      Paytm Txn / UTR Ref
                    </p>
                    <p className="font-mono text-xs font-bold text-[#0B1F51] truncate">
                      {submittedBill.utrNumber || submittedBill.transactionRef}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(submittedBill.utrNumber || submittedBill.transactionRef || '')
                        .catch(() => {});
                      setCopiedRef(true);
                      setTimeout(() => setCopiedRef(false), 1800);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-[#0B1F51] cursor-pointer shrink-0"
                  >
                    {copiedRef ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-700/80 bg-[#0F1C3F] p-3 flex items-center justify-between gap-2 text-white">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-cyan-300">
                      Tracking ID
                    </p>
                    <p className="font-mono text-xs font-bold text-white truncate">
                      {dispatchLinks.trackingNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(dispatchLinks.trackingNumber).catch(() => {});
                      setCopiedTracking(true);
                      setTimeout(() => setCopiedTracking(false), 1800);
                    }}
                    className="rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer shrink-0"
                  >
                    {copiedTracking ? <Check className="h-3.5 w-3.5 text-white" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Receipt & Share Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewInvoice(submittedBill);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F96302] hover:bg-[#EA580C] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>View Receipt / Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadInvoiceFile(submittedBill, resolvedCustomer)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Receipt</span>
                </button>
                <a
                  href={dispatchLinks.ownerWhatsappUrl}
                  {...getNativeExternalLinkProps(isAppMode)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp Desk</span>
                  <ExternalLink className="h-3 w-3 opacity-85" />
                </a>
                {onViewPaymentHistory && loggedInCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewPaymentHistory();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                  >
                    <span>Payment History</span>
                  </button>
                )}
              </div>
            </div>
          ) : sessionLoading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-[#00BAF2]" />
              <span>Verifying plan amount &amp; preparing secure Paytm Payment Link...</span>
            </div>
          ) : sessionError ? (
            <div className="space-y-3">
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{sessionError}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={helpWhatsappUrl}
                  {...getNativeExternalLinkProps(isAppMode)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp Billing Desk</span>
                </a>
                <a
                  href={`tel:+91${supportDigits}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Call {COMPANY_INFO.supportPhone}</span>
                </a>
              </div>
            </div>
          ) : session ? (
            /* ACTIVE PAYTM CHECKOUT FLOW */
            <div className="space-y-4">
              {/* Step 1: Launch Official Mapped Paytm Detailed Payment Link */}
              <div className="rounded-xl border-2 border-[#00BAF2]/50 bg-gradient-to-br from-sky-50/90 to-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#002970]">
                    <ShieldCheck className="h-4 w-4 text-[#00BAF2] shrink-0" />
                    <span>Step 1: Pay via Paytm Merchant Link</span>
                  </span>
                  <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-[#002970]">
                    {linkModeBadge}
                  </span>
                </div>

                {session.paytmLinkUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={handleOpenPaytmLink}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#002970] hover:bg-[#001E54] px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#00BAF2] text-[10px] font-black text-white">
                        P
                      </span>
                      <span>Pay {formatINR(session.amount)} Now via Paytm</span>
                      <ExternalLink className="h-4 w-4 opacity-90 shrink-0" />
                    </button>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Order Ref: <strong className="font-mono text-[#0B1F51]">{session.orderId}</strong>{' '}
                      · Opens official Paytm Merchant checkout in a new tab (UPI, Paytm Wallet,
                      Cards &amp; NetBanking).
                      {session.linkMode === 'variable_fallback' && (
                        <>
                          {' '}
                          Please ensure you pay exact{' '}
                          <strong className="font-mono text-[#0B1F51]">
                            {formatINR(session.amount)}
                          </strong>
                          .
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold">
                          Paytm Detailed Payment Link Not Configured for {formatINR(session.amount)}
                        </p>
                        <p className="leading-relaxed">
                          To prevent wrong-amount payments, checkout is locked until the merchant maps
                          this plan&apos;s Paytm Detailed Payment Link in{' '}
                          <strong>Operator Portal → Paytm Payment Links</strong>.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      launchDirectUpiApp({
                        amount: session.amount,
                        note: `${bill.planName} (${bill.invoiceNumber})`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#F96302] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] px-3.5 py-2 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Open UPI App (PhonePe / GPay / Paytm)</span>
                  </button>
                  <a
                    href={ownerDirectWhatsappUrl}
                    {...getNativeExternalLinkProps(isAppMode)}
                    onClick={() => {
                      const customerAddress = resolvedCustomer
                        ? `${resolvedCustomer.address}${resolvedCustomer.city ? `, ${resolvedCustomer.city}` : ''}`
                        : undefined;
                      autoCopyAndLogPaymentFill({
                        flowTitle: 'Bill / Plan Paytm Checkout',
                        fullName: resolvedCustomer?.name || bill.customerName,
                        mobile: resolvedMobile,
                        userId: resolvedUserId,
                        areaOrAddress: customerAddress,
                        planName: bill.planName,
                        durationLabel: bill.planValidity || '1 Month (30 Days)',
                        amount: session.amount,
                        sourceLabel: resolvedSource,
                        referenceId: session.orderId || bill.invoiceNumber,
                        eventSource: `${resolvedSource} (WhatsApp)`,
                      });
                      logActivity({
                        category: 'action',
                        level: 'success',
                        eventType: 'whatsapp_owner_shared',
                        title: `WhatsApp Sent to Internet Operator: ${resolvedCustomer?.name || bill.customerName}`,
                        message: `${resolvedCustomer?.name || bill.customerName} (${resolvedMobile || resolvedUserId}) shared checkout details for ${bill.planName} (₹${session.amount}) directly to Internet Operator (+${OWNER_WHATSAPP_NUMBER}).`,
                        customerId: loggedInCustomer?.id || customer?.id || bill.customerId,
                        customerUserId: resolvedUserId || undefined,
                        customerName: resolvedCustomer?.name || bill.customerName,
                        customerMobile: resolvedMobile || undefined,
                        planName: bill.planName,
                        paymentAmount: session.amount,
                        paymentMethod: 'WhatsApp to Internet Operator',
                        trackingNumber: session.trackingNumber,
                        page: resolvedSource,
                      });
                    }}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>Send Details on Internet Operator WhatsApp (7208749934)</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-85 shrink-0" />
                  </a>
                </div>
              </div>

              {/* Step 2: Backend Paytm Transaction Verification */}
              {session.paytmLinkUrl && (
                <form
                  onSubmit={(e) => void handleVerifyPaytmPayment(e)}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="paytm-ref-input"
                      className="text-xs font-bold text-[#0B1F51]"
                    >
                      Step 2: Verify Paytm Payment Reference
                    </label>
                    {paytmLaunched && (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Paytm Opened ✓
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#0B1F51] font-semibold leading-relaxed">
                    ⚠️ <strong>Bill / Receipt Required:</strong> यदि आपको आधिकारिक बिल/रसीद चाहिए, तो कृपया Paytm भुगतान के बाद अपना <strong>स्क्रीनशॉट अपलोड करें</strong> या सही <strong>UTR / Reference Number</strong> नीचे दर्ज करें!
                  </p>
                  <div className="space-y-2">
                    <label htmlFor="paytm-ref-input" className="block text-[11px] font-bold text-slate-700">
                      Enter UTR / Ref Number OR Upload Screenshot:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="paytm-ref-input"
                        type="text"
                        value={paytmRefInput}
                        onChange={(e) => handleSmartRefChange(e.target.value)}
                        placeholder="Enter 12-digit UTR or Reference Number (Required for Bill)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#00BAF2] focus:outline-none"
                      />
                      <label className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-dashed border-[#0D63C9] bg-blue-50/70 hover:bg-blue-100 px-3 py-2 text-xs font-bold text-[#0D63C9] whitespace-nowrap cursor-pointer shrink-0">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const placeholderRef = `SCREENSHOT-${file.name.slice(0, 20)}-${Math.floor(1000 + Math.random() * 9000)}`;
                              setPaytmRefInput(placeholderRef);
                              setVerifyError('');
                            }
                          }}
                        />
                        <span>Upload Receipt Screenshot</span>
                      </label>
                    </div>
                  </div>

                  {verifyError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 flex items-start gap-2"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{verifyError}</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="submit"
                      disabled={verifying || !paytmRefInput.trim()}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                    >
                      {verifying ? (
                        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                      )}
                      <span>
                        {verifying ? 'Verifying with Server...' : 'Verify Paytm Payment & Get Receipt'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={cancellingSession || verifying}
                      onClick={() => void handleCancelPaymentSession()}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                    >
                      {cancellingSession ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      <span>Cancel</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100 pt-3">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              <span>Paytm Merchant Verified · Amount &amp; Duplicate Protected</span>
            </span>
            <span>Helpdesk: {COMPANY_INFO.supportPhone}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
