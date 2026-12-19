import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  Wifi,
  X,
} from 'lucide-react';
import { CustomerAccount } from '../types/isp';
import { GoogleAccountProfile } from '../utils/paymentGateway';
import { logActivity } from '../utils/activityLogger';
import { LiveClockBadge } from './LiveClockBadge';
import { OneClickLogo } from './OneClickLogo';
import { BetweenInputsLottieBadge } from './BetweenInputsLottieBadge';
import {
  DEFAULT_ACTION_COOLDOWN_SEC,
  getActionCooldownRemainingSec,
  startActionCooldown,
} from '../utils/rateLimiter';
import { sanitizeMobile10, sanitizeOtpCode } from '../utils/securitySanitizer';
import {
  clearPhoneRecaptchaVerifier,
  PhoneOtpConfirmation,
} from '../utils/firebasePhoneOtp';
import {
  CustomerOtpChannel,
  dispatchDualCustomerOtp,
  verifyDualCustomerOtp,
} from '../utils/dualCustomerOtp';

export interface PaymentAuthPrefill {
  name?: string;
  mobile?: string;
  area?: string;
  address?: string;
  planId?: string;
}

interface PaymentAuthModalProps {
  isOpen: boolean;
  paymentTitle?: string;
  paymentSubtitle?: string;
  prefill?: PaymentAuthPrefill;
  customers?: CustomerAccount[];
  findCustomerByCredentials: (
    userIdInput: string,
    mobileInput: string,
    requireBoth?: boolean
  ) => { customer?: CustomerAccount; error?: string };
  lookupCustomerWithFirestore?: (
    userIdInput: string,
    mobileInput: string
  ) => Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }>;
  lookupCustomerBySmartInput?: (
    rawInput: string
  ) => Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }>;
  onSignInWithGoogle: (
    profile: GoogleAccountProfile,
    prefill?: PaymentAuthPrefill
  ) => CustomerAccount;
  onAuthenticated: (customer: CustomerAccount, authToken?: string) => void;
  onClose: () => void;
}

const RECAPTCHA_CONTAINER_ID = 'customer-login-recaptcha-modal';

const CHANNEL_TABS: Array<{
  id: CustomerOtpChannel;
  label: string;
  sublabel: string;
  icon: 'both' | 'whatsapp' | 'mobile' | 'email';
  iconBg: string;
}> = [
  {
    id: 'whatsapp',
    label: 'WhatsApp OTP',
    sublabel: 'Recommended, instant on WhatsApp',
    icon: 'whatsapp',
    iconBg: 'bg-emerald-500 text-white',
  },
  {
    id: 'mobile',
    label: 'Mobile SMS',
    sublabel: '6-digit SMS OTP',
    icon: 'mobile',
    iconBg: 'bg-blue-500 text-white',
  },
  {
    id: 'email',
    label: 'Email OTP',
    sublabel: 'OTP on registered Email',
    icon: 'email',
    iconBg: 'bg-purple-500 text-white',
  },
  {
    id: 'both',
    label: 'All Channels (User ID)',
    sublabel: 'WhatsApp + SMS + Email together',
    icon: 'both',
    iconBg: 'bg-orange-500 text-white',
  },
];

export const PaymentAuthModal: React.FC<PaymentAuthModalProps> = ({
  isOpen,
  paymentTitle,
  paymentSubtitle,
  prefill,
  findCustomerByCredentials,
  lookupCustomerBySmartInput,
  onAuthenticated,
  onClose,
}) => {
  const [otpChannel, setOtpChannel] = useState<CustomerOtpChannel>('both');
  const [smartInput, setSmartInput] = useState('');
  const [inlineEmailInput, setInlineEmailInput] = useState('');
  const [needsInlineEmail, setNeedsInlineEmail] = useState(false);

  const [otpBusy, setOtpBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [customerVerifying, setCustomerVerifying] = useState(false);
  const [customerVerifySecondsRemaining, setCustomerVerifySecondsRemaining] = useState(10);
  const [customerVerifyStatusText, setCustomerVerifyStatusText] = useState('');
  const [resendingOtp, setResendingOtp] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [error, setError] = useState('');
  const [otpNotice, setOtpNotice] = useState('');

  const [matchedAccount, setMatchedAccount] = useState<CustomerAccount | null>(null);
  const [smsConfirmation, setSmsConfirmation] = useState<PhoneOtpConfirmation | null>(null);
  const [whatsappMobile, setWhatsappMobile] = useState<string | undefined>(undefined);
  const [maskedMobile, setMaskedMobile] = useState<string | undefined>(undefined);
  const [emailChallengeToken, setEmailChallengeToken] = useState<string | undefined>(undefined);
  const [maskedEmail, setMaskedEmail] = useState<string | undefined>(undefined);
  const [pendingInlineEmail, setPendingInlineEmail] = useState<string | undefined>(undefined);

  const [verifiedCustomer, setVerifiedCustomer] = useState<CustomerAccount | null>(null);
  const [verifiedToken, setVerifiedToken] = useState<string | undefined>(undefined);
  const [verifiedViaLabel, setVerifiedViaLabel] = useState<string>('OTP');

  const [customerLockState, setCustomerLockState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [isInputFocused, setIsInputFocused] = useState(false);

  useEffect(() => {
    if (error && !verifiedCustomer && customerLockState !== 'success') {
      setCustomerLockState('error');
    }
  }, [error, verifiedCustomer, customerLockState]);

  useEffect(() => {
    if (verifiedCustomer) setCustomerLockState('success');
  }, [verifiedCustomer]);

  const resetOtpProgress = () => {
    setOtpSent(false);
    setOtpCode('');
    setMatchedAccount(null);
    setSmsConfirmation(null);
    setWhatsappMobile(undefined);
    setMaskedMobile(undefined);
    setEmailChallengeToken(undefined);
    setMaskedEmail(undefined);
    setPendingInlineEmail(undefined);
    setNeedsInlineEmail(false);
    setInlineEmailInput('');
    setOtpNotice('');
    setError('');
    clearPhoneRecaptchaVerifier();
  };

  useEffect(() => {
    if (isOpen) {
      setOtpChannel('both');
      setOtpBusy(false);
      setOtpSent(false);
      setOtpCode('');
      setVerifyingOtp(false);
      setResendingOtp(false);
      setResendCooldownSec(getActionCooldownRemainingSec('otp_customer'));
      setError('');
      setOtpNotice('');
      setMatchedAccount(null);
      setSmsConfirmation(null);
      setWhatsappMobile(undefined);
      setMaskedMobile(undefined);
      setEmailChallengeToken(undefined);
      setMaskedEmail(undefined);
      setPendingInlineEmail(undefined);
      setNeedsInlineEmail(false);
      setInlineEmailInput('');
      setSmartInput(prefill?.mobile ? sanitizeMobile10(prefill.mobile) : '');
      setVerifiedCustomer(null);
      setVerifiedToken(undefined);
      setVerifiedViaLabel('OTP');
    } else {
      clearPhoneRecaptchaVerifier();
    }
  }, [isOpen, prefill?.mobile]);

  useEffect(() => {
    return () => {
      clearPhoneRecaptchaVerifier();
    };
  }, []);

  useEffect(() => {
    if (!isOpen || resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, resendCooldownSec]);

  if (!isOpen) return null;

  const finalizeOrShowDetails = (customer: CustomerAccount, token?: string) => {
    if (paymentTitle) {
      setVerifiedCustomer(customer);
      setVerifiedToken(token);
      return;
    }
    onAuthenticated(customer, token);
  };

  const resolveCustomerRecord = async (
    trimmedRaw: string
  ): Promise<{ customer?: CustomerAccount; blockedError?: string }> => {
    if (lookupCustomerBySmartInput) {
      const lookupRes = await lookupCustomerBySmartInput(trimmedRaw);
      if (lookupRes.customer) {
        return { customer: lookupRes.customer };
      }
      if (lookupRes.fromFirestore) {
        return {
          blockedError:
            lookupRes.error ||
            'This User ID, Mobile Number, or Email is not registered with OneClick Internet. Please book a new connection or contact 7208749934.',
        };
      }
    }

    const digits = sanitizeMobile10(trimmedRaw);
    const localRes = findCustomerByCredentials(digits ? '' : trimmedRaw, digits, false);
    if (localRes.customer) {
      return { customer: localRes.customer };
    }
    return {};
  };

  // Step 1: Lookup customer in Firestore (`customers` & `bookings`) -> Dispatch Mobile SMS OTP and/or Email OTP
  const handleSendOtp = async (
    e?: React.FormEvent,
    overrideChannel?: CustomerOtpChannel,
    overrideInlineEmail?: string
  ) => {
    if (e) e.preventDefault();
    setError('');
    setOtpNotice('');

    const activeChannel = overrideChannel || otpChannel;
    const cooldownLeft = getActionCooldownRemainingSec('otp_customer');
    if (cooldownLeft > 0) {
      setResendCooldownSec(cooldownLeft);
      setError(`Please wait ${cooldownLeft} seconds before requesting another OTP.`);
      return;
    }

    const trimmedRaw = smartInput.trim();
    if (!trimmedRaw) {
      setCustomerLockState('error');
      setError(
        activeChannel === 'mobile'
          ? 'Please enter your 10-digit Mobile Number or Customer User ID.'
          : activeChannel === 'email'
            ? 'Please enter your Customer User ID, Mobile Number, or Email.'
            : 'Please enter your Customer User ID, 10-digit Mobile Number, or Email.'
      );
      return;
    }

    const emailToRegister =
      overrideInlineEmail !== undefined
        ? overrideInlineEmail.trim()
        : needsInlineEmail
          ? inlineEmailInput.trim()
          : '';

    if (needsInlineEmail && !overrideChannel && !emailToRegister) {
      setError('Please enter your email address below to receive a 6-digit OTP.');
      return;
    }

    setOtpBusy(true);

    try {
      let lookedUpCustomer = matchedAccount || undefined;
      if (!lookedUpCustomer) {
        const lookup = await resolveCustomerRecord(trimmedRaw);
        if (lookup.blockedError) {
          setOtpBusy(false);
          setError(lookup.blockedError);
          logActivity({
            category: 'auth',
            level: 'warning',
            eventType: 'customer_modal_otp_blocked_unregistered',
            title: `Customer Login Lookup Failed (${trimmedRaw})`,
            message: `Blocked OTP request for unregistered input "${trimmedRaw}": ${lookup.blockedError}`,
            failureReason: lookup.blockedError,
            errorCode: 'CUSTOMER_NOT_REGISTERED',
            page: 'Customer Login Modal',
          });
          return;
        }
        lookedUpCustomer = lookup.customer;
      }

      const dispatchRes = await dispatchDualCustomerOtp({
        channel: activeChannel,
        rawInput: trimmedRaw,
        lookedUpCustomer,
        inlineRegisterEmail: emailToRegister || undefined,
        recaptchaContainerId: RECAPTCHA_CONTAINER_ID,
      });

      setOtpBusy(false);

      if (!dispatchRes.ok) {
        if (typeof dispatchRes.retryAfterSeconds === 'number') {
          setResendCooldownSec(dispatchRes.retryAfterSeconds);
        }
        if (dispatchRes.account) {
          setMatchedAccount(dispatchRes.account);
        }
        if (dispatchRes.needsInlineEmail) {
          setNeedsInlineEmail(true);
          if (dispatchRes.notice) setOtpNotice(dispatchRes.notice);
          if (dispatchRes.error) setError(dispatchRes.error);
          return;
        }
        const errMsg = dispatchRes.error || 'Unable to send OTP right now.';
        setError(errMsg);
        logActivity({
          category: 'auth',
          level: 'warning',
          eventType: 'customer_modal_otp_send_failed',
          title: `Customer OTP Failed (${trimmedRaw})`,
          message: `OTP dispatch failed via ${activeChannel} for "${trimmedRaw}": ${errMsg}`,
          failureReason: errMsg,
          page: 'Customer Login Modal',
        });
        return;
      }

      const cooldownSec = startActionCooldown('otp_customer', DEFAULT_ACTION_COOLDOWN_SEC);
      if (dispatchRes.account) setMatchedAccount(dispatchRes.account);
      setSmsConfirmation(dispatchRes.smsConfirmation || null);
      setWhatsappMobile(dispatchRes.whatsappMobile);
      setMaskedMobile(dispatchRes.maskedMobile);
      setEmailChallengeToken(dispatchRes.emailChallengeToken);
      setMaskedEmail(dispatchRes.maskedEmail);
      setPendingInlineEmail(dispatchRes.pendingInlineEmail);
      setNeedsInlineEmail(false);
      setOtpSent(true);
      setOtpCode('');
      setResendCooldownSec(cooldownSec);
      setOtpNotice(dispatchRes.notice || 'An OTP has been sent.');
    } catch (err) {
      setOtpBusy(false);
      setError(err instanceof Error ? err.message : 'Network error while sending OTP.');
    }
  };

  // Step 2: Verify 4 or 6-digit OTP (works for WhatsApp OTP, Mobile SMS OTP, or Email OTP)
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!matchedAccount || (!smsConfirmation && !emailChallengeToken && !whatsappMobile)) return;

    setError('');
    const cleanOtp = sanitizeOtpCode(otpCode, 6);
    if (cleanOtp.length < 4 || cleanOtp.length > 6) {
      setError('Please enter a valid 4 or 6-digit OTP code.');
      setCustomerLockState('error');
      return;
    }

    setCustomerLockState('default');
    setVerifyingOtp(true);
    setCustomerVerifying(true);
    let sec = 10;
    setCustomerVerifySecondsRemaining(sec);
    setCustomerVerifyStatusText(`Verifying Security Credentials... (${sec}s)`);

    const intervalId = window.setInterval(async () => {
      sec -= 1;
      if (sec > 0) {
        setCustomerVerifySecondsRemaining(sec);
        setCustomerVerifyStatusText(`Verifying Security Credentials... (${sec}s)`);
      } else {
        window.clearInterval(intervalId);
        setCustomerVerifying(false);
        try {
          const verifyRes = await verifyDualCustomerOtp({
            otpInput: cleanOtp,
            account: matchedAccount,
            smsConfirmation,
            emailChallengeToken,
            whatsappMobile,
            pendingInlineEmail,
          });

          setVerifyingOtp(false);

          if (!verifyRes.ok) {
            setCustomerLockState('error');
            setError(verifyRes.error || 'Invalid OTP code. Please try again.');
            setCustomerVerifyStatusText('');
            return;
          }

          setError('');
          setCustomerLockState('success');
          setCustomerVerifyStatusText('Verified! Ready...');

          const viaText =
            verifyRes.verifiedVia === 'whatsapp_otp'
              ? 'WhatsApp OTP'
              : verifyRes.verifiedVia === 'mobile_sms'
                ? 'Mobile SMS OTP'
                : 'Email OTP';
          setVerifiedViaLabel(viaText);

          const finalCustomer: CustomerAccount = verifyRes.verifiedEmail
            ? { ...matchedAccount, email: verifyRes.verifiedEmail }
            : matchedAccount;

          logActivity({
            category: 'auth',
            level: 'success',
            eventType:
              verifyRes.verifiedVia === 'whatsapp_otp'
                ? 'customer_modal_whatsapp_otp_verified'
                : verifyRes.verifiedVia === 'mobile_sms'
                  ? 'customer_modal_sms_otp_verified'
                  : 'customer_modal_email_otp_verified',
            title: `${viaText} Verified: ${finalCustomer.name}`,
            message: `${finalCustomer.name} (${finalCustomer.userId}) verified login via ${viaText}.`,
            userRole: 'customer',
            customerId: finalCustomer.id,
            customerUserId: finalCustomer.userId,
            page: `Customer Login Modal (${viaText})`,
          });

          setTimeout(() => {
            finalizeOrShowDetails(finalCustomer, verifyRes.authToken);
          }, 1500);
        } catch (err) {
          setVerifyingOtp(false);
          setCustomerLockState('error');
          setError(err instanceof Error ? err.message : 'Network error during OTP verification.');
          setCustomerVerifyStatusText('');
        }
      }
    }, 1000);
  };

  // Step 3: Resend OTP on active channel(s)
  const handleResendOtp = async () => {
    const cooldownLeft = getActionCooldownRemainingSec('otp_customer');
    if (cooldownLeft > 0) {
      setResendCooldownSec(cooldownLeft);
      return;
    }
    if (!smartInput.trim() || resendCooldownSec > 0 || resendingOtp) return;

    setError('');
    setResendingOtp(true);
    clearPhoneRecaptchaVerifier();

    try {
      const dispatchRes = await dispatchDualCustomerOtp({
        channel: otpChannel,
        rawInput: smartInput.trim(),
        lookedUpCustomer: matchedAccount || undefined,
        inlineRegisterEmail: pendingInlineEmail || undefined,
        recaptchaContainerId: RECAPTCHA_CONTAINER_ID,
      });

      setResendingOtp(false);

      if (!dispatchRes.ok) {
        if (typeof dispatchRes.retryAfterSeconds === 'number') {
          setResendCooldownSec(dispatchRes.retryAfterSeconds);
        }
        setError(dispatchRes.error || 'Could not resend OTP right now.');
        return;
      }

      const sec = startActionCooldown('otp_customer', DEFAULT_ACTION_COOLDOWN_SEC);
      setResendCooldownSec(sec);
      setSmsConfirmation(dispatchRes.smsConfirmation || null);
      setWhatsappMobile(dispatchRes.whatsappMobile);
      setMaskedMobile(dispatchRes.maskedMobile);
      setEmailChallengeToken(dispatchRes.emailChallengeToken);
      setMaskedEmail(dispatchRes.maskedEmail);
      setOtpCode('');
      setOtpNotice(
        dispatchRes.maskedMobile && dispatchRes.maskedEmail
          ? `Fresh OTP resent to Mobile (${dispatchRes.maskedMobile}) and Email (${dispatchRes.maskedEmail}).`
          : dispatchRes.maskedMobile
            ? `Fresh SMS OTP resent to ${dispatchRes.maskedMobile}.`
            : dispatchRes.whatsappMobile
              ? `Fresh WhatsApp OTP resent to ${dispatchRes.maskedMobile || 'registered mobile'}.`
              : `Fresh Email OTP resent to ${dispatchRes.maskedEmail}.`
      );
    } catch (err) {
      setResendingOtp(false);
      setError(err instanceof Error ? err.message : 'Network error while resending OTP.');
    }
  };

  const inputLabel =
    otpChannel === 'mobile'
      ? 'Mobile Number or Customer User ID'
      : otpChannel === 'email'
        ? 'Customer User ID, Mobile, or Email'
        : 'Customer User ID, Mobile, or Email';

  const inputPlaceholder =
    otpChannel === 'mobile'
      ? 'Enter 10-digit Mobile (e.g. 7208749934) or User ID'
      : otpChannel === 'email'
        ? 'Enter User ID (e.g. roshandemo) or Email'
        : 'Enter User ID (e.g. roshandemo) or Mobile';

  const submitLabel = needsInlineEmail
    ? 'Send Email OTP & Link Account'
    : otpChannel === 'whatsapp'
      ? 'Send WhatsApp OTP'
      : otpChannel === 'mobile'
        ? 'Send SMS OTP'
        : otpChannel === 'email'
          ? 'Send Email OTP'
          : 'Send OTP to All';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-login-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center pt-4 pb-8 px-4 overflow-y-auto bg-black/75 backdrop-blur-sm animate-fade-in"
    >
      {/* Hidden container for Firebase Phone Auth invisible reCAPTCHA */}
      <div id={RECAPTCHA_CONTAINER_ID} className="hidden" />

      <div className="relative w-full max-w-lg rounded-3xl border border-slate-700 bg-[#0B132B] shadow-2xl overflow-hidden text-slate-100 my-auto">
        {/* Sticky Top Header Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-800 px-4 sm:px-6 py-3.5 bg-slate-900/95 backdrop-blur-md">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <span className="text-xs sm:text-sm font-bold text-white tracking-wide">OneClick Login</span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close login modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Header */}
        <div className="border-b border-slate-800 p-4 sm:p-6 bg-gradient-to-r from-slate-900 to-[#0B132B] flex flex-col sm:flex-row items-center sm:items-start justify-between gap-3">
          <div className="flex flex-col items-center sm:items-start text-center sm:text-left flex-1">
            <OneClickLogo variant="dark" compact showSubtext />
            <h2
              id="customer-login-modal-title"
              className="mt-2.5 font-display text-lg sm:text-xl font-bold tracking-tight text-white"
            >
              {verifiedCustomer ? 'Confirm Customer Details' : 'Customer Login'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {verifiedCustomer
                ? 'Verify your account details below and proceed directly to Final Payment.'
                : 'Sign in instantly via WhatsApp OTP, Mobile SMS, or Email OTP using your registered User ID, Mobile, or Email.'}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                Live Server Time (IST)
              </span>
              <LiveClockBadge variant="dark-header" />
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="relative max-h-[80vh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-5">
          {paymentTitle && (
            <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-orange-200">{paymentTitle}</p>
              {paymentSubtitle && !verifiedCustomer && (
                <p className="text-xs text-slate-300 leading-relaxed">{paymentSubtitle}</p>
              )}
            </div>
          )}

          {verifiedCustomer ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  {verifiedViaLabel} verified for{' '}
                  <strong className="font-mono text-white">{verifiedCustomer.userId}</strong>. All
                  transaction details will automatically be saved to your Payment History.
                </span>
              </div>

              <div className="rounded-2xl border border-slate-700/70 bg-[#070E24] p-4 space-y-3.5 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <p className="text-[11px] text-slate-400">Customer Name</p>
                    <p className="font-display text-base font-bold text-white">
                      {verifiedCustomer.name}
                    </p>
                  </div>
                  <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
                    {verifiedCustomer.userId}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <p className="text-[11px] text-slate-400">Verified Contact</p>
                    <p className="font-mono font-semibold text-white truncate">
                      {maskedMobile ||
                        verifiedCustomer.mobile ||
                        maskedEmail ||
                        verifiedCustomer.email ||
                        'Verified Subscriber'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Account Status</p>
                    <p className="font-semibold text-emerald-400 uppercase">
                      {verifiedCustomer.connectionStatus.replace('_', ' ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Wifi className="h-3 w-3 text-cyan-400" />
                      <span>Current Plan &amp; Expiry</span>
                    </p>
                    <p className="font-semibold text-white">
                      {verifiedCustomer.planName} ({verifiedCustomer.speedMbps} Mbps)
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Expiry: {verifiedCustomer.expiryDate}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-orange-400" />
                      <span>Installation Address</span>
                    </p>
                    <p className="font-medium text-slate-200 leading-snug">
                      {verifiedCustomer.address
                        ? `${verifiedCustomer.address}, ${verifiedCustomer.city}`
                        : verifiedCustomer.city}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedCustomer(null);
                    setVerifiedToken(undefined);
                    resetOtpProgress();
                    setResendCooldownSec(0);
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Change Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => finalizeOrShowDetails(verifiedCustomer, verifiedToken)}
                  className="inline-flex min-h-[48px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                >
                  <span>Proceed to Final Payment</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Clean 2x2 Grid Selector Cards */}
              <div className="space-y-2">
                <p className="text-xs sm:text-sm font-semibold text-slate-200">
                  Choose where you want to receive OTP:
                </p>
                <div
                  role="tablist"
                  aria-label="Customer OTP Verification Channel"
                  className="grid grid-cols-2 gap-2"
                >
                  {CHANNEL_TABS.map((tab) => {
                    const active = otpChannel === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={otpBusy || verifyingOtp}
                        onClick={() => {
                          if (otpChannel === tab.id) return;
                          setOtpChannel(tab.id);
                          resetOtpProgress();
                        }}
                        className={`relative text-left flex items-start gap-2.5 rounded-2xl border p-2.5 sm:p-3 transition-all cursor-pointer ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15 ring-2 ring-cyan-500/30 shadow-lg shadow-cyan-500/10'
                            : 'border-slate-700/80 bg-[#070E24] hover:border-slate-600 hover:bg-slate-800/60'
                        }`}
                      >
                        <div className={`mt-0.5 inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl shadow-md ${tab.iconBg}`}>
                          {tab.icon === 'whatsapp' ? (
                            <span className="font-bold text-xs sm:text-sm tracking-tight">W</span>
                          ) : tab.icon === 'mobile' ? (
                            <Smartphone className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          ) : tab.icon === 'email' ? (
                            <Mail className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white truncate">{tab.label}</p>
                          <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 leading-snug line-clamp-2">{tab.sublabel}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={otpSent ? handleVerifyOtp : (e) => handleSendOtp(e)} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="auth-smart-identifier"
                      className="block text-xs sm:text-sm font-semibold text-slate-200"
                    >
                      {inputLabel}
                    </label>
                    {(otpSent || needsInlineEmail) && (
                      <button
                        type="button"
                        onClick={() => {
                          resetOtpProgress();
                          setResendCooldownSec(0);
                        }}
                        className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:underline cursor-pointer shrink-0"
                      >
                        Change
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    {otpChannel === 'mobile' ? (
                      <Smartphone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    ) : otpChannel === 'email' ? (
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    ) : (
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    )}
                    <input
                      id="auth-smart-identifier"
                      type="text"
                      value={smartInput}
                      disabled={otpSent}
                      onFocus={() => setIsInputFocused(true)}
                      onBlur={() => setIsInputFocused(false)}
                      onChange={(e) => {
                        setSmartInput(e.target.value);
                        setError('');
                        setCustomerLockState('default');
                        setOtpNotice('');
                        setMatchedAccount(null);
                        setNeedsInlineEmail(false);
                        setInlineEmailInput('');
                        setOtpSent(false);
                        setOtpCode('');
                      }}
                      placeholder={inputPlaceholder}
                      autoComplete="username"
                      className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070E24] disabled:opacity-70 pl-10 pr-3.5 font-mono text-[16px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none transition-all"
                    />
                  </div>
                  <BetweenInputsLottieBadge
                    state={
                      customerLockState === 'success'
                        ? 'success'
                        : customerLockState === 'error' || Boolean(error)
                          ? 'error'
                          : customerVerifying || isInputFocused || smartInput.length > 0 || inlineEmailInput.length > 0 || otpCode.length > 0
                            ? 'scan'
                            : 'default'
                    }
                    statusText={
                      customerVerifying || customerLockState === 'success'
                        ? customerVerifyStatusText
                        : undefined
                    }
                    progressPercent={
                      customerVerifying
                        ? ((10 - customerVerifySecondsRemaining + 1) / 10) * 100
                        : undefined
                    }
                  />
                  {!otpSent && !needsInlineEmail && (
                    <p className="mt-1.5 text-xs text-slate-400">
                      Example: <span className="font-mono text-slate-200">roshandemo</span>,{' '}
                      <span className="font-mono text-slate-200">7208749934</span>, or{' '}
                      <span className="font-mono text-slate-200">tracking ID</span>
                    </p>
                  )}
                </div>

                {/* Inline Email Registration Box (when Email OTP is selected for an account with no email stored yet) */}
                {needsInlineEmail && !otpSent && (
                  <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-4 space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-cyan-200 flex items-center gap-2">
                        <Mail className="h-4 w-4 text-cyan-400 shrink-0" />
                        <span>Add &amp; Verify Email for {matchedAccount?.userId || smartInput}</span>
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        No email is stored on your account yet. Enter your email below — we&apos;ll send a
                        6-digit OTP and save it to your profile once verified.
                      </p>
                    </div>
                    <input
                      id="modal-inline-register-email"
                      type="email"
                      value={inlineEmailInput}
                      autoFocus
                      onFocus={() => setIsInputFocused(true)}
                      onBlur={() => setIsInputFocused(false)}
                      onChange={(e) => {
                        setInlineEmailInput(e.target.value);
                        setError('');
                        setCustomerLockState('default');
                      }}
                      placeholder="Enter your email (e.g. name@gmail.com)"
                      autoComplete="email"
                      className="w-full h-11 rounded-xl border border-cyan-500/40 bg-[#070E24] px-3.5 text-[15px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none"
                    />
                    {matchedAccount?.mobile && sanitizeMobile10(matchedAccount.mobile).length === 10 && (
                      <button
                        type="button"
                        disabled={otpBusy}
                        onClick={() => {
                          setOtpChannel('mobile');
                          setNeedsInlineEmail(false);
                          void handleSendOtp(undefined, 'mobile', '');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300 hover:text-orange-200 hover:underline cursor-pointer"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        <span>Or verify instantly via Mobile SMS OTP instead →</span>
                      </button>
                    )}
                  </div>
                )}

                {matchedAccount && otpNotice && !needsInlineEmail && (
                  <div
                    role="status"
                    className="rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs sm:text-sm text-emerald-200 space-y-1.5"
                  >
                    <div className="flex items-start gap-2 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                      <span>{otpNotice}</span>
                    </div>
                    <div className="pl-6 flex flex-wrap items-center gap-2 text-[11px]">
                      {maskedMobile && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-white">
                          <Smartphone className="h-3 w-3 text-emerald-300" />
                          <span>SMS: {maskedMobile}</span>
                        </span>
                      )}
                      {maskedEmail && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 font-mono text-white">
                          <Mail className="h-3 w-3 text-cyan-300" />
                          <span>Email: {maskedEmail}</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* INLINE 6-DIGIT OTP VERIFICATION BOX */}
                {otpSent && matchedAccount && (
                  <div className="rounded-2xl border border-cyan-500/30 bg-[#070E24]/90 p-4 space-y-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <label
                          htmlFor="modal-inline-dual-otp"
                          className="block text-xs sm:text-sm font-semibold text-white"
                        >
                          Enter 4 or 6-Digit WhatsApp, SMS or Email OTP
                        </label>
                      </div>
                      <input
                        id="modal-inline-dual-otp"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        autoComplete="one-time-code"
                        autoFocus
                        value={otpCode}
                        onFocus={() => setIsInputFocused(true)}
                        onBlur={() => setIsInputFocused(false)}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                          setOtpCode(digits);
                          setError('');
                          setCustomerLockState('default');
                          setCustomerVerifyStatusText('');
                        }}
                        placeholder="• • • • • •"
                        className="w-full min-h-[54px] rounded-xl border-2 border-slate-700 bg-[#0B1736] px-4 py-2.5 text-center font-mono text-2xl font-bold tracking-[0.45em] text-white placeholder:tracking-[0.25em] placeholder:text-slate-600 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none tabular-nums transition-all"
                      />
                      <p className="mt-2 text-center text-xs text-slate-400">
                        {whatsappMobile ? (
                          <>
                            Enter the 4 or 6-digit OTP code received on WhatsApp (
                            <span className="font-mono font-semibold text-emerald-300">
                              {maskedMobile || 'registered mobile'}
                            </span>
                            ).
                          </>
                        ) : maskedMobile && maskedEmail ? (
                          <>
                            Enter the 4 or 6-digit code from either SMS (
                            <span className="font-mono font-semibold text-emerald-300">{maskedMobile}</span>
                            ) or Email (
                            <span className="font-mono font-semibold text-cyan-300">{maskedEmail}</span>).
                          </>
                        ) : maskedMobile ? (
                          <>
                            Check your SMS inbox on{' '}
                            <span className="font-mono font-semibold text-emerald-300">{maskedMobile}</span>{' '}
                            for your OTP.
                          </>
                        ) : (
                          <>
                            Check your email on{' '}
                            <span className="font-mono font-semibold text-cyan-300">
                              {maskedEmail || 'registered email'}
                            </span>{' '}
                            for your OTP.
                          </>
                        )}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={verifyingOtp || otpCode.length < 4 || otpCode.length > 6}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.99] disabled:opacity-50 px-4 py-3 text-sm sm:text-base font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                    >
                      {verifyingOtp ? (
                        <>
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Verify &amp; Login</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                      <span className="text-slate-400">Didn&apos;t receive OTP?</span>
                      <button
                        type="button"
                        disabled={resendCooldownSec > 0 || resendingOtp}
                        onClick={handleResendOtp}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-2 font-semibold text-cyan-400 hover:text-cyan-300 hover:underline disabled:text-slate-500 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                        <span>
                          {resendingOtp
                            ? 'Resending...'
                            : resendCooldownSec > 0
                              ? `Resend OTP (${resendCooldownSec}s)`
                              : 'Resend OTP'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs sm:text-sm text-rose-200 space-y-2"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                      <span className="break-words">{error}</span>
                    </div>
                    {error.includes('7208749934') && (
                      <div className="pl-6 flex flex-wrap items-center gap-3 pt-0.5">
                        <a
                          href="tel:7208749934"
                          className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-cyan-300 hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>Call 7208749934</span>
                        </a>
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[44px] inline-flex items-center font-semibold text-orange-400 hover:underline cursor-pointer"
                        >
                          Book a New Connection →
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {!otpSent && (
                  <button
                    type="submit"
                    disabled={otpBusy || resendCooldownSec > 0}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.99] disabled:opacity-60 px-4 py-3 text-sm sm:text-base font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer whitespace-nowrap"
                  >
                    {otpBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                        <span>Sending OTP...</span>
                      </>
                    ) : resendCooldownSec > 0 ? (
                      <>
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Wait {resendCooldownSec}s before next OTP</span>
                      </>
                    ) : (
                      <>
                        {otpChannel === 'mobile' ? (
                          <Smartphone className="h-4 w-4 shrink-0" />
                        ) : otpChannel === 'email' || needsInlineEmail ? (
                          <Mail className="h-4 w-4 shrink-0" />
                        ) : (
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                        )}
                        <span>{submitLabel}</span>
                      </>
                    )}
                  </button>
                )}
              </form>

              <div className="rounded-2xl border border-slate-800 bg-[#070E24]/80 px-4 py-3 space-y-1 text-[11px] text-slate-400">
                <p className="flex items-center gap-2 font-semibold text-slate-200 text-xs">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Verified Registered Customer Access</span>
                </p>
                <p className="pl-6 leading-relaxed">
                  Verify using Mobile SMS OTP (+91) or Email OTP. If your account does not have an
                  email saved yet, you can verify via Mobile SMS or link your email right here.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
