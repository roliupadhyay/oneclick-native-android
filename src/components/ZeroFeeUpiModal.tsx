import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  buildUpiQrPayload,
  fetchZeroFeeUpiPaymentsForCustomer,
  submitZeroFeeUpiPayment,
  subscribeToUpiPaymentUpdates,
  ZERO_FEE_UPI_ID,
  ZERO_FEE_UPI_PAYEE,
  ZeroFeeUpiPaymentRecord,
} from '../utils/upiGateway';
import {
  buildDirectUpiIntentUri,
  detectIsAppMode,
  getNativeExternalLinkProps,
  launchDirectUpiApp,
} from '../utils/nativeAppBridge';
import { downloadZeroFeeUpiReceiptPdf } from '../utils/invoiceDownload';
import {
  DEFAULT_ACTION_COOLDOWN_SEC,
  getActionCooldownRemainingSec,
  startActionCooldown,
} from '../utils/rateLimiter';
import {
  isValidIndianMobile10,
  isValidUtr12,
  sanitizeAddress,
  sanitizeEmail,
  sanitizeFreeText,
  sanitizeMobile10,
  sanitizePersonName,
  sanitizeUserId,
  sanitizeUtr12,
} from '../utils/securitySanitizer';

export interface ZeroFeeUpiModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderType?: 'new_connection' | 'plan_renewal';
  planName: string;
  amount: number;
  userId?: string;
  userEmail?: string;
  customerName?: string;
  customerMobile?: string;
  address?: string;
  trackingId?: string;
  onPaymentSubmitted?: (record: ZeroFeeUpiPaymentRecord) => void;
}

export const ZeroFeeUpiModal: React.FC<ZeroFeeUpiModalProps> = ({
  isOpen,
  onClose,
  orderType = 'plan_renewal',
  planName,
  amount,
  userId = '',
  userEmail = '',
  customerName = '',
  customerMobile = '',
  address = '',
  trackingId = '',
  onPaymentSubmitted,
}) => {
  const isAppMode = detectIsAppMode();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

  const [utrInput, setUtrInput] = useState('');
  const [guestEmail, setGuestEmail] = useState(userEmail);
  const [guestName, setGuestName] = useState(customerName);
  const [guestMobile, setGuestMobile] = useState(customerMobile);
  const [paymentScreenshot, setPaymentScreenshot] = useState<{
    fileName: string;
    previewUrl: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [checkingLive, setCheckingLive] = useState(false);
  const [error, setError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<ZeroFeeUpiPaymentRecord | null>(null);
  const [submitCooldownSec, setSubmitCooldownSec] = useState<number>(() =>
    getActionCooldownRemainingSec('upi_utr_submit')
  );

  const [previewRefCode] = useState<string>(() => {
    const random6 = String(Math.floor(100000 + Math.random() * 900000));
    return orderType === 'new_connection' ? `NEWBOOK300/${random6}` : `RENEW/${random6}`;
  });
  const effectiveTrackingNote = (trackingId || previewRefCode).trim();

  const qrPayload = buildUpiQrPayload(amount);
  const directUpiUri = buildDirectUpiIntentUri({
    amount,
    trackingId: effectiveTrackingNote,
    note: effectiveTrackingNote,
  });

  useEffect(() => {
    if (!isOpen) return;
    setUtrInput('');
    setGuestName(customerName || '');
    setGuestMobile((customerMobile || '').replace(/\D/g, '').slice(-10));
    setGuestEmail(userEmail || '');
    setPaymentScreenshot(null);
    setError('');
    setSubmittedRecord(null);
    setCopiedTracking(false);
    setSubmitting(false);

    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0B1F51',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, qrPayload, customerName, customerMobile, userEmail]);

  useEffect(() => {
    if (!isOpen) return;
    setSubmitCooldownSec(getActionCooldownRemainingSec('upi_utr_submit'));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || submitCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setSubmitCooldownSec(getActionCooldownRemainingSec('upi_utr_submit'));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, submitCooldownSec]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Firestore Realtime subscription on `payments` collection so UI auto-updates to "Payment Successful!"
  useEffect(() => {
    if (!isOpen || !submittedRecord || submittedRecord.status !== 'pending') return;

    const unsubscribe = subscribeToUpiPaymentUpdates({
      orderId: submittedRecord.orderId,
      onPaymentChange: (updated) => {
        if (
          updated.orderId === submittedRecord.orderId ||
          updated.utrNumber === submittedRecord.utrNumber
        ) {
          setSubmittedRecord((prev) => (prev ? { ...prev, status: updated.status, planActivated: updated.status === 'completed' } : updated));
          if (onPaymentSubmitted) {
            onPaymentSubmitted(updated);
          }
        }
      },
    });

    // Lightweight safety sync fallback in case Realtime socket is briefly paused
    const timer = window.setInterval(async () => {
      const list = await fetchZeroFeeUpiPaymentsForCustomer({
        orderId: submittedRecord.orderId,
        utrNumber: submittedRecord.utrNumber,
      });
      const latest = list.find(
        (p) => p.orderId === submittedRecord.orderId || p.utrNumber === submittedRecord.utrNumber
      );
      if (latest && latest.status !== submittedRecord.status) {
        setSubmittedRecord(latest);
        if (onPaymentSubmitted) {
          onPaymentSubmitted(latest);
        }
      }
    }, 6000);

    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [isOpen, submittedRecord, onPaymentSubmitted]);

  if (!isOpen) return null;

  const handleCopyVpa = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(ZERO_FEE_UPI_ID);
      setCopiedVpa(true);
      window.setTimeout(() => setCopiedVpa(false), 2000);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const activeCooldown = getActionCooldownRemainingSec('upi_utr_submit');
    if (activeCooldown > 0) {
      setSubmitCooldownSec(activeCooldown);
      setError(`Please wait ${activeCooldown} seconds before submitting another payment verification.`);
      return;
    }

    const cleanUtr = sanitizeUtr12(utrInput);
    if (!isValidUtr12(cleanUtr)) {
      setError('Please enter the exact 12-digit UPI Reference / UTR Number from your payment app.');
      return;
    }

    const cleanMob = sanitizeMobile10(guestMobile || customerMobile || '');
    if (!userId && cleanMob.length > 0 && !isValidIndianMobile10(cleanMob)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    const cleanUid = sanitizeUserId(userId || '', 64);
    const cleanEmail = sanitizeEmail(guestEmail || userEmail || '', 160);
    const cleanName = sanitizePersonName(guestName || customerName || '', 100) || 'Subscriber';
    const cleanAddress = sanitizeAddress(address || '', 240);
    const cleanPlan = sanitizeFreeText(planName || '', 160);

    setSubmitCooldownSec(startActionCooldown('upi_utr_submit', DEFAULT_ACTION_COOLDOWN_SEC));
    setSubmitting(true);
    const result = await submitZeroFeeUpiPayment({
      orderType,
      userId: cleanUid || (cleanMob ? `MOB-${cleanMob}` : ''),
      userEmail: cleanEmail,
      customerName: cleanName,
      customerMobile: cleanMob,
      address: cleanAddress,
      planName: cleanPlan,
      amount,
      utrNumber: cleanUtr,
    });
    setSubmitting(false);

    if (!result.ok || !result.payment) {
      setError(result.error || 'Could not submit payment UTR right now. Please try again.');
      return;
    }

    setSubmittedRecord(result.payment);
    if (onPaymentSubmitted) {
      onPaymentSubmitted(result.payment);
    }
  };

  const handleManualRefreshStatus = async () => {
    if (!submittedRecord) return;
    setCheckingLive(true);
    const list = await fetchZeroFeeUpiPaymentsForCustomer({
      orderId: submittedRecord.orderId,
      utrNumber: submittedRecord.utrNumber,
    });
    const latest = list.find(
      (p) => p.orderId === submittedRecord.orderId || p.utrNumber === submittedRecord.utrNumber
    );
    setCheckingLive(false);
    if (latest) {
      setSubmittedRecord(latest);
      if (latest.status !== submittedRecord.status && onPaymentSubmitted) {
        onPaymentSubmitted(latest);
      }
    }
  };

  const cleanUtrCount = utrInput.replace(/\D/g, '').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zero-fee-upi-modal-title"
      onClick={onClose}
    >
      <div
        className="my-auto flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1F51] px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#FF9A4D]">
              Zero-Fee Custom UPI · PhonePe / GPay / Paytm
            </p>
            <h2
              id="zero-fee-upi-modal-title"
              className="mt-0.5 font-display text-lg font-bold tracking-tight text-white"
            >
              Pay via UPI ({ZERO_FEE_UPI_PAYEE})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI payment modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-blue-100 hover:bg-white/15 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-5 space-y-4">
          {/* Amount & Plan Banner */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Selected Plan / Bill
              </p>
              <p className="font-semibold text-sm text-[#0B1F51] truncate">{planName}</p>
              <p className="text-[11px] font-medium text-emerald-700">
                All-Inclusive Price · ₹0 Gateway Fee
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold text-slate-500">Exact Amount</p>
              <p className="font-mono text-2xl font-extrabold text-[#0B1F51] tabular-nums">
                ₹{amount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {submittedRecord ? (() => {
            const displayTrackingId = submittedRecord.trackingId || submittedRecord.orderId;
            const whatsappShareText = [
              '*OneClick Internet Broadband — Payment & Tracking Confirmation*',
              `Tracking ID: *${displayTrackingId}*`,
              `Plan: ${submittedRecord.planName}`,
              `Amount: ₹${submittedRecord.amount.toLocaleString('en-IN')}`,
              `12-Digit UTR: ${submittedRecord.utrNumber}`,
              ...(submittedRecord.customerName ? [`Customer: ${submittedRecord.customerName}`] : []),
              ...(submittedRecord.customerMobile ? [`Mobile: +91 ${submittedRecord.customerMobile}`] : []),
              `Status: ${submittedRecord.status === 'completed' ? 'Payment Verified & Plan Renewed' : submittedRecord.status === 'rejected' ? 'Rejected' : 'Pending Verification'}`,
            ].join('\n');
            const whatsappShareUrl = `https://wa.me/917208749934?text=${encodeURIComponent(whatsappShareText)}`;

            return (
              <div className="rounded-2xl bg-[#060D1F] border border-slate-700/80 p-4 sm:p-5 text-white space-y-4 shadow-xl">
                {/* Status Banner */}
                {submittedRecord.status === 'completed' ? (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-center space-y-2">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                    <h3 className="font-display text-lg font-bold text-white">
                      Payment Verified &amp; Plan Renewed!
                    </h3>
                    <p className="text-xs sm:text-sm text-emerald-100">
                      ₹{submittedRecord.amount.toLocaleString('en-IN')} (UTR{' '}
                      <span className="font-mono font-bold text-white">{submittedRecord.utrNumber}</span>) is
                      verified and your connection validity has been extended.
                    </p>
                  </div>
                ) : submittedRecord.status === 'rejected' ? (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/15 p-4 text-center space-y-2">
                    <AlertCircle className="mx-auto h-10 w-10 text-red-400" />
                    <h3 className="font-display text-lg font-bold text-white">
                      Payment Verification Rejected
                    </h3>
                    <p className="text-xs sm:text-sm text-red-100">
                      Could not match UTR <span className="font-mono font-bold">{submittedRecord.utrNumber}</span>.
                      {submittedRecord.adminRemark ? ` Remark: ${submittedRecord.adminRemark}` : ''}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center space-y-2">
                    <Clock className="mx-auto h-10 w-10 text-amber-400" />
                    <h3 className="font-display text-lg font-bold text-white">
                      Submitted — Pending Verification
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300">
                      UTR <span className="font-mono font-bold text-cyan-300">{submittedRecord.utrNumber}</span>{' '}
                      for <strong className="text-white">₹{submittedRecord.amount.toLocaleString('en-IN')}</strong> is
                      saved permanently. Use your Tracking ID below to check live status anytime.
                    </p>
                  </div>
                )}

                {/* Highlighted Tracking ID Card */}
                <div className="rounded-xl bg-[#0F1C3F]/95 border border-cyan-500/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                        Your Official Tracking ID
                      </p>
                      <p className="mt-0.5 font-mono text-xl sm:text-2xl font-extrabold tracking-wide text-white select-all">
                        {displayTrackingId}
                      </p>
                    </div>
                    <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200">
                      {submittedRecord.status === 'completed'
                        ? 'Verified & Active'
                        : submittedRecord.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending Verification'}
                    </span>
                  </div>

                  {/* 1-Tap Copy & Share on WhatsApp */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(displayTrackingId);
                        setCopiedTracking(true);
                        window.setTimeout(() => setCopiedTracking(false), 2000);
                      }}
                      className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        copiedTracking
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#070E24] border border-slate-600 hover:border-cyan-400 text-white'
                      }`}
                    >
                      {copiedTracking ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-300" />
                          <span>Tracking ID Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 text-cyan-300" />
                          <span>Copy Tracking ID</span>
                        </>
                      )}
                    </button>

                    <a
                      href={whatsappShareUrl}
                      {...getNativeExternalLinkProps(isAppMode)}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span>Share on WhatsApp</span>
                    </a>
                  </div>
                </div>

                {/* Details */}
                <div className="rounded-xl bg-[#0F1C3F]/80 border border-slate-700/60 p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">12-Digit UTR / Ref</span>
                    <span className="font-mono font-bold text-white">
                      {submittedRecord.utrNumber}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Plan</span>
                    <span className="font-semibold text-white text-right">
                      {submittedRecord.planName}
                    </span>
                  </div>
                  {submittedRecord.adminRemark && (
                    <div className="flex justify-between gap-2 pt-1 border-t border-slate-700/60">
                      <span className="text-slate-400">Operator Remark</span>
                      <span className="font-medium text-cyan-200 text-right">
                        {submittedRecord.adminRemark}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      downloadZeroFeeUpiReceiptPdf({
                        trackingId: displayTrackingId,
                        customerName: submittedRecord.customerName || guestName || customerName,
                        mobile: submittedRecord.customerMobile || guestMobile || customerMobile,
                        address,
                        planName: submittedRecord.planName,
                        amount: submittedRecord.amount,
                        utrNumber: submittedRecord.utrNumber,
                        status: submittedRecord.status,
                        createdAt: submittedRecord.createdAt,
                        userId: userId || submittedRecord.userId,
                      })
                    }
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-2 text-xs font-bold text-emerald-200 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Receipt</span>
                  </button>
                  {submittedRecord.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => void handleManualRefreshStatus()}
                      disabled={checkingLive}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-[#070E24] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingLive ? 'animate-spin' : ''}`} />
                      <span>{checkingLive ? 'Checking...' : 'Check Status'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[42px] rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            );
          })() : (
            <>
              {/* Scannable QR Code + Prominent Copy UPI ID Button (No upi:// intent links) */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`UPI QR Code for ${ZERO_FEE_UPI_PAYEE} ₹${amount}`}
                      className="h-48 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs"
                    />
                  ) : (
                    <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  )}
                  <p className="text-xs font-semibold text-[#0B1F51] text-center">
                    Scan QR in PhonePe, GPay, or Paytm — or copy UPI ID below
                  </p>
                </div>

                {/* Prominent 1-Tap UPI App Launcher + Copy UPI ID Card */}
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-2.5">
                  {/* 1-Tap Direct Native UPI App Payment Intent (GPay / PhonePe / Paytm) */}
                  <a
                    href={directUpiUri}
                    onClick={(e) => {
                      e.preventDefault();
                      launchDirectUpiApp({
                        amount,
                        trackingId: effectiveTrackingNote,
                        note: effectiveTrackingNote,
                      });
                    }}
                    className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] via-[#059669] to-[#2563EB] hover:brightness-110 px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Zap className="h-4 w-4 shrink-0 fill-amber-300 text-amber-300" />
                    <span>Pay Instantly via GPay / PhonePe / Paytm · ₹{amount.toLocaleString('en-IN')}</span>
                  </a>
                  <p className="text-[11px] font-medium text-slate-600 text-center">
                    Opens your UPI app directly with ₹{amount.toLocaleString('en-IN')} &amp; Ref{' '}
                    <span className="font-mono font-bold text-[#0B1F51]">{effectiveTrackingNote}</span>{' '}
                    pre-filled — no second phone needed!
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D63C9]">
                        Official UPI ID
                      </p>
                      <p className="font-mono text-base font-extrabold text-[#0B1F51] select-all">
                        {ZERO_FEE_UPI_ID}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyVpa}
                      className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer ${
                        copiedVpa
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0B1F51] hover:bg-[#13337D] text-white'
                      }`}
                    >
                      {copiedVpa ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>UPI ID Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Clear 4-Step Payment Instructions */}
                  <ol className="text-xs text-slate-700 space-y-1 pt-1 border-t border-blue-200/70">
                    <li>
                      <strong>1.</strong> Copy UPI ID (<span className="font-mono font-semibold text-[#0B1F51]">{ZERO_FEE_UPI_ID}</span>)
                    </li>
                    <li>
                      <strong>2.</strong> Open PhonePe / GPay / Paytm
                    </li>
                    <li>
                      <strong>3.</strong> Pay exact amount{' '}
                      <strong className="font-mono text-[#0B1F51]">
                        ₹{amount.toLocaleString('en-IN')}
                      </strong>
                    </li>
                    <li>
                      <strong>4.</strong> Enter 12-digit UTR below &amp; click Verify Payment
                    </li>
                  </ol>
                </div>
              </div>

              {/* 12-Digit UTR Submission Form */}
              <form onSubmit={handleVerifySubmit} className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="zero-fee-utr-input"
                      className="text-xs font-bold text-[#0B1F51]"
                    >
                      Enter 12-Digit UTR Number <span className="text-red-600">*</span>
                    </label>
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        cleanUtrCount === 12 ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {cleanUtrCount}/12 digits
                    </span>
                  </div>

                  <input
                    id="zero-fee-utr-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    required
                    value={utrInput}
                    onChange={(e) => {
                      setUtrInput(e.target.value.replace(/\D/g, '').slice(0, 12));
                      if (error) setError('');
                    }}
                    placeholder="e.g. 434512345678"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-bold tracking-wider text-slate-900 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#0D63C9] focus:outline-none"
                  />

                  {/* Native Gallery / Camera Payment Screenshot Upload (Optional) */}
                  <div className="pt-1">
                    {paymentScreenshot ? (
                      <div className="flex items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={paymentScreenshot.previewUrl}
                            alt="UPI payment screenshot preview"
                            className="h-10 w-10 rounded-lg border border-emerald-300 object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-emerald-900 truncate">
                              {paymentScreenshot.fileName}
                            </p>
                            <p className="text-[11px] text-emerald-700">
                              Payment screenshot attached
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPaymentScreenshot(null)}
                          aria-label="Remove payment screenshot"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-white text-slate-600 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white hover:border-[#0D63C9] hover:bg-blue-50/40 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors cursor-pointer">
                        <ImagePlus className="h-4 w-4 text-[#0D63C9] shrink-0" />
                        <span>Attach UPI Payment Screenshot (Optional)</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setPaymentScreenshot({
                                  fileName: file.name,
                                  previewUrl: reader.result,
                                });
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {!userEmail && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label
                          htmlFor="zero-fee-guest-email"
                          className="block text-[11px] font-semibold text-slate-700 mb-1"
                        >
                          Email Address (for Receipt)
                        </label>
                        <input
                          id="zero-fee-guest-email"
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="zero-fee-guest-mobile"
                          className="block text-[11px] font-semibold text-slate-700 mb-1"
                        >
                          Mobile Number
                        </label>
                        <input
                          id="zero-fee-guest-mobile"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={guestMobile}
                          onChange={(e) =>
                            setGuestMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                          }
                          placeholder="10-digit Mobile"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 flex items-start gap-2"
                  >
                    <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || cleanUtrCount !== 12 || submitCooldownSec > 0}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#E05600] disabled:opacity-50 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying Payment...</span>
                    </>
                  ) : submitCooldownSec > 0 ? (
                    <>
                      <Clock className="h-4 w-4" />
                      <span>Wait {submitCooldownSec}s before next verify</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>Verify Payment</span>
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
