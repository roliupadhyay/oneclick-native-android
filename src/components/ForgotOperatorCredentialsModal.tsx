import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { logActivity } from '../utils/activityLogger';
import { sanitizeMobile10, sanitizeOtpCode } from '../utils/securitySanitizer';
import {
  getActionCooldownRemainingSec,
  OTP_SEND_COOLDOWN_SECONDS,
  startActionCooldown,
} from '../utils/rateLimiter';
import { SmartOwnerRecoveryFlow } from './SmartOwnerRecoveryFlow';

interface ForgotOperatorCredentialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCredentialsReset: (operatorUserId?: string, newPassword?: string) => void;
  onEnterAdminPortal?: (token: string) => void;
}

const OPERATOR_RECOVERY_OTP_SCOPE = 'otp_operator_recovery';
const MANUAL_RECOVERY_SUBMIT_SCOPE = 'manual_operator_recovery_submit';
const MANUAL_RECOVERY_COOLDOWN_SECONDS = 60;
const OPERATOR_NOT_FOUND_ERROR =
  'No matching operator account found. Please check your details or contact support.';
const MANUAL_RECOVERY_CONFIRMATION_MESSAGE =
  'Your recovery request has been submitted successfully. Our support team will contact you after verification.';

type ModalViewMode = 'whatsapp_otp' | 'smart_owner_recovery' | 'manual_recovery';

function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  const len = password.length;
  if (len === 0) return { score: 0, label: '', color: 'bg-slate-700' };
  if (len < 8) return { score: 1, label: 'Too Short (Min 8 chars)', color: 'bg-rose-500' };
  let variety = 0;
  if (/[a-z]/.test(password)) variety++;
  if (/[A-Z]/.test(password)) variety++;
  if (/\d/.test(password)) variety++;
  if (/[^A-Za-z0-9]/.test(password)) variety++;

  if (len >= 10 && variety >= 3) {
    return { score: 4, label: 'Strong Password', color: 'bg-emerald-500' };
  }
  if (len >= 8 && variety >= 2) {
    return { score: 3, label: 'Good Password', color: 'bg-amber-500' };
  }
  return { score: 2, label: 'Fair Password', color: 'bg-yellow-500' };
}

export const ForgotOperatorCredentialsModal: React.FC<ForgotOperatorCredentialsModalProps> = ({
  isOpen,
  onClose,
  onCredentialsReset,
}) => {
  const [viewMode, setViewMode] = useState<ModalViewMode>('whatsapp_otp');

  // WhatsApp OTP Recovery state
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeToken: string;
    maskedMobile: string;
  } | null>(null);

  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [checkingInput, setCheckingInput] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);

  const [isVerified, setIsVerified] = useState(false);
  const [recoveredUserId, setRecoveredUserId] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');

  // Create New Password state
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordUpdatedNotice, setPasswordUpdatedNotice] = useState('');

  const [copiedUserId, setCopiedUserId] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  // Manual Account Recovery state
  const [manualOperatorName, setManualOperatorName] = useState('');
  const [manualBusinessName, setManualBusinessName] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualMobile, setManualMobile] = useState('');
  const [manualOperatorId, setManualOperatorId] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualHoneypot, setManualHoneypot] = useState('');

  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaQuestion, setCaptchaQuestion] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);

  const [submittingManual, setSubmittingManual] = useState(false);
  const [manualCooldown, setManualCooldown] = useState(0);
  const [manualError, setManualError] = useState('');
  const [manualSubmittedResult, setManualSubmittedResult] = useState<{
    requestCode: string;
    message: string;
  } | null>(null);

  const loadCaptchaChallenge = useCallback(async () => {
    setLoadingCaptcha(true);
    setCaptchaAnswer('');
    try {
      const resp = await fetch('/api/auth/operator-manual-recovery-captcha', {
        method: 'GET',
        cache: 'no-store',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        captchaToken?: string;
        question?: string;
        error?: string;
      };
      if (resp.ok && data.ok && data.captchaToken && data.question) {
        setCaptchaToken(data.captchaToken);
        setCaptchaQuestion(data.question);
      } else {
        setCaptchaToken('');
        setCaptchaQuestion('');
        setManualError(data.error || 'Unable to load security CAPTCHA. Please retry.');
      }
    } catch {
      setCaptchaToken('');
      setCaptchaQuestion('');
      setManualError('Unable to load security CAPTCHA. Please check your connection.');
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setViewMode('whatsapp_otp');
      setSearchInput('');
      setSubmittedQuery('');
      setOtpChallenge(null);
      setOtpSent(false);
      setOtpInput('');
      setResendCooldown(getActionCooldownRemainingSec(OPERATOR_RECOVERY_OTP_SCOPE));
      setCheckingInput(false);
      setSendingOtp(false);
      setVerifyingOtp(false);
      setResendingOtp(false);
      setIsVerified(false);
      setRecoveredUserId('');
      setRecoveryToken('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setUpdatingPassword(false);
      setPasswordUpdatedNotice('');
      setCopiedUserId(false);
      setError('');
      setInfoNotice('');

      setManualOperatorName('');
      setManualBusinessName('');
      setManualEmail('');
      setManualMobile('');
      setManualOperatorId('');
      setManualReason('');
      setManualHoneypot('');
      setCaptchaToken('');
      setCaptchaQuestion('');
      setCaptchaAnswer('');
      setSubmittingManual(false);
      setManualCooldown(getActionCooldownRemainingSec(MANUAL_RECOVERY_SUBMIT_SCOPE));
      setManualError('');
      setManualSubmittedResult(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, resendCooldown]);

  useEffect(() => {
    if (!isOpen || manualCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setManualCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, manualCooldown]);

  useEffect(() => {
    if (isOpen && viewMode === 'manual_recovery' && !manualSubmittedResult && !captchaToken) {
      void loadCaptchaChallenge();
    }
  }, [isOpen, viewMode, manualSubmittedResult, captchaToken, loadCaptchaChallenge]);

  if (!isOpen) return null;

  const handleOpenManualRecovery = () => {
    setError('');
    setInfoNotice('');
    setManualError('');
    setViewMode('manual_recovery');
  };

  const handleBackToWhatsappOtp = () => {
    setManualError('');
    setViewMode('whatsapp_otp');
  };

  const handleCopyRecoveredUserId = async () => {
    if (!recoveredUserId) return;
    try {
      await navigator.clipboard.writeText(recoveredUserId);
      setCopiedUserId(true);
      window.setTimeout(() => setCopiedUserId(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  // Step 1 (WhatsApp OTP): Lookup operator in Firestore & dispatch OTP strictly to DB's registered mobile
  const handleFindOperatorAndSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setInfoNotice('');

    const query = searchInput.trim();
    if (!query) {
      setError('Please enter your registered Operator ID or mobile number.');
      return;
    }

    const activeCooldown = getActionCooldownRemainingSec(OPERATOR_RECOVERY_OTP_SCOPE);
    if (activeCooldown > 0) {
      setResendCooldown(activeCooldown);
      setError(`Please wait ${activeCooldown}s before requesting another OTP.`);
      return;
    }

    setCheckingInput(true);
    setSendingOtp(true);
    setInfoNotice('Verifying your operator account and sending WhatsApp OTP...');

    try {
      const resp = await fetch('/api/auth/operator-recovery-send-whatsapp-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchInput: query }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        maskedMobile?: string;
        challengeToken?: string;
        resendCooldownSeconds?: number;
        error?: string;
      };

      setCheckingInput(false);
      setSendingOtp(false);

      if (!resp.ok || !data.ok || !data.challengeToken || !data.maskedMobile) {
        setInfoNotice('');
        setError(
          resp.status === 404
            ? OPERATOR_NOT_FOUND_ERROR
            : data.error || 'Unable to send WhatsApp OTP right now. Please try again.'
        );
        return;
      }

      const cooldownSec =
        typeof data.resendCooldownSeconds === 'number' && data.resendCooldownSeconds > 0
          ? data.resendCooldownSeconds
          : OTP_SEND_COOLDOWN_SECONDS;

      setSubmittedQuery(query);
      setOtpChallenge({
        challengeToken: data.challengeToken,
        maskedMobile: data.maskedMobile,
      });
      setOtpSent(true);
      setOtpInput('');
      startActionCooldown(OPERATOR_RECOVERY_OTP_SCOPE, cooldownSec);
      setResendCooldown(cooldownSec);
      setInfoNotice(
        `A 6-digit WhatsApp OTP has been sent to your registered mobile (${data.maskedMobile}). It expires in 5 minutes.`
      );
    } catch (err) {
      setCheckingInput(false);
      setSendingOtp(false);
      setInfoNotice('');
      setError(err instanceof Error ? err.message : 'Unable to reach WhatsApp OTP service.');
    }
  };

  // Step 2 (WhatsApp OTP): Verify 6-digit OTP via Server
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');

    const cleanOtp = sanitizeOtpCode(otpInput, 6);
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit WhatsApp OTP sent to your registered mobile number.');
      return;
    }

    if (!otpChallenge?.challengeToken) {
      setError('Verification session expired. Please request a new OTP.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const resp = await fetch('/api/auth/operator-recovery-verify-whatsapp-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken: otpChallenge.challengeToken,
          otp: cleanOtp,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        recoveryToken?: string;
        operatorUserId?: string;
        error?: string;
      };

      setVerifyingOtp(false);

      if (!resp.ok || !data.ok || !data.recoveryToken || !data.operatorUserId) {
        setError(data.error || 'Invalid OTP. Please check your WhatsApp and try again.');
        return;
      }

      setRecoveredUserId(data.operatorUserId);
      setRecoveryToken(data.recoveryToken);
      setIsVerified(true);
      setInfoNotice('');
      setError('');
      onCredentialsReset(data.operatorUserId);

      logActivity({
        category: 'auth',
        level: 'success',
        eventType: 'operator_recovery_whatsapp_otp_verified',
        title: 'Operator Identity Verified via WhatsApp OTP',
        message: `Operator (${data.operatorUserId}) verified via MSG91 WhatsApp OTP successfully.`,
        userRole: 'operator',
        customerUserId: data.operatorUserId,
        page: 'Operator Recovery Modal',
      });
    } catch (err) {
      setVerifyingOtp(false);
      setError(err instanceof Error ? err.message : 'Network error while verifying OTP.');
    }
  };

  // Step 3 (WhatsApp OTP): Resend OTP
  const handleResendOtp = async () => {
    const cooldown = getActionCooldownRemainingSec(OPERATOR_RECOVERY_OTP_SCOPE);
    if (cooldown > 0 || resendCooldown > 0 || resendingOtp || verifyingOtp || !submittedQuery) return;

    setError('');
    setResendingOtp(true);
    try {
      const resp = await fetch('/api/auth/operator-recovery-send-whatsapp-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchInput: submittedQuery }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        maskedMobile?: string;
        challengeToken?: string;
        resendCooldownSeconds?: number;
        error?: string;
      };
      setResendingOtp(false);

      if (!resp.ok || !data.ok || !data.challengeToken || !data.maskedMobile) {
        setError(
          resp.status === 404
            ? OPERATOR_NOT_FOUND_ERROR
            : data.error || 'Could not resend WhatsApp OTP.'
        );
        return;
      }

      const cooldownSec =
        typeof data.resendCooldownSeconds === 'number' && data.resendCooldownSeconds > 0
          ? data.resendCooldownSeconds
          : OTP_SEND_COOLDOWN_SECONDS;

      setOtpChallenge({
        challengeToken: data.challengeToken,
        maskedMobile: data.maskedMobile,
      });
      startActionCooldown(OPERATOR_RECOVERY_OTP_SCOPE, cooldownSec);
      setResendCooldown(cooldownSec);
      setOtpInput('');
      setInfoNotice(
        `A fresh 6-digit WhatsApp OTP has been sent to ${data.maskedMobile}. It expires in 5 minutes.`
      );
    } catch {
      setResendingOtp(false);
      setError('Unable to resend WhatsApp OTP right now.');
    }
  };

  // Step 4 (WhatsApp OTP): Save New Password
  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPasswordUpdatedNotice('');

    const cleanPwd = newPasswordInput.trim();
    const confirmPwd = confirmPasswordInput.trim();

    if (cleanPwd.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (cleanPwd !== confirmPwd) {
      setError('New Password and Confirm Password do not match.');
      return;
    }
    if (!recoveryToken) {
      setError('Recovery session expired. Please verify via WhatsApp OTP again.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const resp = await fetch('/api/auth/operator-recovery-reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recoveryToken,
          newPassword: cleanPwd,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        operatorUserId?: string;
        error?: string;
      };

      setUpdatingPassword(false);

      if (!resp.ok || !data.ok) {
        setError(data.error || 'Could not update password. Please try again.');
        return;
      }

      const finalUserId = data.operatorUserId || recoveredUserId;
      setRecoveryToken('');
      setPasswordUpdatedNotice('New password saved successfully! Redirecting to Operator Login...');
      onCredentialsReset(finalUserId);

      window.setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err) {
      setUpdatingPassword(false);
      setError(err instanceof Error ? err.message : 'Could not update password.');
    }
  };

  // Manual Account Recovery submission (CAPTCHA + rate limit + duplicate protection)
  const handleSubmitManualRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError('');

    const activeCooldown = getActionCooldownRemainingSec(MANUAL_RECOVERY_SUBMIT_SCOPE);
    if (activeCooldown > 0) {
      setManualCooldown(activeCooldown);
      setManualError(`Please wait ${activeCooldown}s before submitting another request.`);
      return;
    }

    if (manualOperatorName.trim().length < 2) {
      setManualError('Please enter your Operator Name.');
      return;
    }
    if (manualBusinessName.trim().length < 2) {
      setManualError('Please enter your Business / Company Name.');
      return;
    }
    if (manualReason.trim().length < 10) {
      setManualError('Please describe your recovery reason (at least 10 characters).');
      return;
    }
    if (!captchaToken || !captchaAnswer.trim()) {
      setManualError('Please complete the security CAPTCHA verification.');
      return;
    }

    setSubmittingManual(true);
    try {
      const resp = await fetch('/api/auth/operator-manual-recovery-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operatorName: manualOperatorName.trim(),
          businessName: manualBusinessName.trim(),
          registeredEmail: manualEmail.trim(),
          registeredMobile: manualMobile.trim(),
          operatorId: manualOperatorId.trim(),
          recoveryReason: manualReason.trim(),
          captchaToken,
          captchaAnswer: captchaAnswer.trim(),
          honeypot: manualHoneypot,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        requestCode?: string;
        message?: string;
        error?: string;
      };

      setSubmittingManual(false);

      if (!resp.ok || !data.ok) {
        setManualError(data.error || 'Could not submit your recovery request. Please try again.');
        // Refresh CAPTCHA after a failed submission to ensure fresh single-use token
        void loadCaptchaChallenge();
        return;
      }

      startActionCooldown(MANUAL_RECOVERY_SUBMIT_SCOPE, MANUAL_RECOVERY_COOLDOWN_SECONDS);
      setManualCooldown(MANUAL_RECOVERY_COOLDOWN_SECONDS);
      setManualSubmittedResult({
        requestCode: data.requestCode || 'PENDING',
        message: data.message || MANUAL_RECOVERY_CONFIRMATION_MESSAGE,
      });

      logActivity({
        category: 'auth',
        level: 'info',
        eventType: 'operator_manual_recovery_requested',
        title: 'Manual Operator Account Recovery Submitted',
        message: `Manual operator recovery request (${data.requestCode || 'queued'}) submitted for admin verification.`,
        userRole: 'guest',
        page: 'Operator Recovery Modal',
      });
    } catch (err) {
      setSubmittingManual(false);
      setManualError(
        err instanceof Error ? err.message : 'Unable to reach recovery support service.'
      );
    }
  };

  const strength = evaluatePasswordStrength(newPasswordInput);

  const headerTitle =
    viewMode === 'smart_owner_recovery'
      ? 'Owner & Operator Smart Recovery'
      : viewMode === 'manual_recovery'
        ? 'Manual Account Recovery'
        : isVerified
          ? 'Recover ID & Reset Password'
          : 'Forgot Password / ID';

  const headerSubtitle =
    viewMode === 'smart_owner_recovery'
      ? 'Verify all 5 registered owner details, dual mobile & email OTPs, and your owner recovery safeguard.'
      : viewMode === 'manual_recovery'
        ? 'Submit your operator details for manual identity verification by our support team.'
        : isVerified
          ? 'Your Operator ID is confirmed below. You can also set a new secure password (minimum 8 characters).'
          : 'Enter your registered Operator ID or mobile number to receive a WhatsApp OTP on your registered mobile.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="OneClick Operator Recovery"
    >
      <div className="my-auto relative flex max-h-[92dvh] w-full max-w-md flex-col rounded-3xl bg-[#0F1C3F]/95 backdrop-blur-xl border border-slate-700/70 shadow-2xl shadow-black/70 text-white overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/70 to-cyan-400/60"
        />

        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-700/60 bg-[#0A1430]/80 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/35 bg-orange-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-orange-300">
              <ShieldCheck className="h-3 w-3 text-orange-400" />
              <span>SECURE OPERATOR RECOVERY</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
              {viewMode === 'manual_recovery' ? (
                <HelpCircle className="h-4 w-4 text-cyan-400 shrink-0" />
              ) : (
                <KeyRound className="h-4 w-4 text-cyan-400 shrink-0" />
              )}
              <span>{headerTitle}</span>
            </h2>
            <p className="text-xs text-[#94A3B8] leading-relaxed">{headerSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/60 text-slate-300 hover:bg-slate-700/80 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-4">
          {viewMode === 'smart_owner_recovery' ? (
            <SmartOwnerRecoveryFlow
              onBack={handleBackToWhatsappOtp}
              onRecovered={(uid) => onCredentialsReset(uid)}
              onClose={onClose}
            />
          ) : viewMode === 'manual_recovery' ? (
            manualSubmittedResult ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-white">Recovery Request Submitted</p>
                      <p className="text-xs text-emerald-100/90 leading-relaxed">
                        {manualSubmittedResult.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#070E24]/90 border border-slate-700/70 px-3.5 py-2.5 text-xs">
                    <span className="text-slate-400">Reference ID</span>
                    <span className="font-mono font-bold text-cyan-300">
                      {manualSubmittedResult.requestCode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#070E24]/90 border border-slate-700/70 px-3.5 py-2.5 text-xs">
                    <span className="text-slate-400">Status</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      <span>Pending Verification</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 h-12 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                  >
                    Return to Operator Login
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmitManualRecovery(e)}
                className="space-y-3.5"
                autoComplete="off"
              >
                <button
                  type="button"
                  onClick={handleBackToWhatsappOtp}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-orange-400 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to WhatsApp OTP Recovery</span>
                </button>

                {/* Honeypot anti-bot field (hidden from human users) */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="op-manual-website">Website</label>
                  <input
                    id="op-manual-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={manualHoneypot}
                    onChange={(e) => setManualHoneypot(e.target.value)}
                  />
                </div>

                {/* Operator Name */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-op-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Operator Name <span className="text-orange-400">*</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                    <input
                      id="manual-op-name"
                      type="text"
                      maxLength={100}
                      value={manualOperatorName}
                      onChange={(e) => {
                        setManualOperatorName(e.target.value);
                        setManualError('');
                      }}
                      placeholder="Enter your full name"
                      className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {/* Business / Company Name */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-business-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Business / Company Name <span className="text-orange-400">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                    <input
                      id="manual-business-name"
                      type="text"
                      maxLength={120}
                      value={manualBusinessName}
                      onChange={(e) => {
                        setManualBusinessName(e.target.value);
                        setManualError('');
                      }}
                      placeholder="Enter your business or agency name"
                      className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {/* Registered Email (optional) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-reg-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Registered Email <span className="text-slate-500 normal-case">(optional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                    <input
                      id="manual-reg-email"
                      type="email"
                      maxLength={120}
                      value={manualEmail}
                      onChange={(e) => {
                        setManualEmail(e.target.value);
                        setManualError('');
                      }}
                      placeholder="Enter registered email address"
                      className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Registered Mobile & Operator ID */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="manual-reg-mobile"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Registered Mobile{' '}
                      <span className="text-slate-500 normal-case">(if known)</span>
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                      <input
                        id="manual-reg-mobile"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={manualMobile}
                        onChange={(e) => {
                          setManualMobile(sanitizeMobile10(e.target.value));
                          setManualError('');
                        }}
                        placeholder="10-digit mobile"
                        className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="manual-op-id"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Operator ID <span className="text-slate-500 normal-case">(if known)</span>
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                      <input
                        id="manual-op-id"
                        type="text"
                        maxLength={64}
                        value={manualOperatorId}
                        onChange={(e) => {
                          setManualOperatorId(e.target.value);
                          setManualError('');
                        }}
                        placeholder="Operator ID"
                        className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Recovery Reason */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-reason"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Recovery Reason <span className="text-orange-400">*</span>
                  </label>
                  <div className="relative">
                    <FileText className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-400/80" />
                    <textarea
                      id="manual-reason"
                      rows={3}
                      maxLength={1000}
                      value={manualReason}
                      onChange={(e) => {
                        setManualReason(e.target.value);
                        setManualError('');
                      }}
                      placeholder="Explain why you need manual recovery (e.g. lost access to registered WhatsApp number, forgot Operator ID)"
                      className="w-full rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none resize-none"
                      required
                    />
                  </div>
                </div>

                {/* Security CAPTCHA */}
                <div className="rounded-2xl border border-cyan-500/30 bg-[#0A132C]/90 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Security Verification (CAPTCHA)</span>
                    </span>
                    <button
                      type="button"
                      disabled={loadingCaptcha}
                      onClick={() => void loadCaptchaChallenge()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-orange-400 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${loadingCaptcha ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 rounded-xl bg-[#070E24] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono font-bold text-orange-300 select-none">
                      {loadingCaptcha
                        ? 'Loading challenge...'
                        : captchaQuestion || 'Tap Refresh to load CAPTCHA'}
                    </div>
                    <input
                      id="manual-captcha-answer"
                      type="tel"
                      inputMode="numeric"
                      maxLength={4}
                      value={captchaAnswer}
                      onChange={(e) => {
                        setCaptchaAnswer(e.target.value.replace(/[^\d-]/g, ''));
                        setManualError('');
                      }}
                      placeholder="Answer"
                      aria-label="Security CAPTCHA answer"
                      className="w-24 h-11 rounded-xl bg-[#070E24] border border-slate-700/80 px-3 text-center font-mono text-sm font-bold text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {manualError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-200">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                    <span className="break-words">{manualError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingManual || loadingCaptcha || manualCooldown > 0}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-[0.99] disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                >
                  {submittingManual ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : manualCooldown > 0 ? (
                    <span>Wait {manualCooldown}s before next request</span>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>Submit Recovery Request</span>
                    </>
                  )}
                </button>
              </form>
            )
          ) : isVerified ? (
            <form onSubmit={handleSetNewPassword} className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-2.5 text-xs text-emerald-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    Operator ID: <strong className="font-mono text-white">{recoveredUserId}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyRecoveredUserId()}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer shrink-0"
                >
                  {copiedUserId ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>

              {/* New Password */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  New Password (Min 8 Characters)
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPasswordInput}
                    onChange={(e) => {
                      setNewPasswordInput(e.target.value);
                      setError('');
                    }}
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 pl-11 pr-11 text-[16px] text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {/* Strength indicator */}
                {newPasswordInput && (
                  <div className="space-y-1 pt-1">
                    <div className="flex gap-1.5 h-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`flex-1 rounded-full transition-all ${
                            strength.score >= step ? strength.color : 'bg-slate-700/60'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] font-medium text-slate-400 text-right">{strength.label}</p>
                  </div>
                )}
              </div>

              {/* Confirm Password */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Confirm New Password
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPasswordInput}
                    onChange={(e) => {
                      setConfirmPasswordInput(e.target.value);
                      setError('');
                    }}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 pl-11 pr-11 text-[16px] text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {passwordUpdatedNotice && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{passwordUpdatedNotice}</span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={updatingPassword || newPasswordInput.length < 8}
                  className="flex-1 h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-[0.99] disabled:opacity-50 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                >
                  {updatingPassword ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving Password...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Save New Password</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-12 inline-flex items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/60 hover:bg-slate-700/70 px-4 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                >
                  Back to Login
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={otpSent ? handleVerifyOtp : handleFindOperatorAndSendOtp}
              className="space-y-4"
              autoComplete="off"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="op-recovery-search"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Operator ID / Username or Mobile Number
                  </label>
                  {otpSent && (
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpChallenge(null);
                        setSubmittedQuery('');
                        setOtpInput('');
                        setError('');
                        setInfoNotice('');
                      }}
                      className="text-xs font-semibold text-cyan-400 hover:text-orange-400 transition-colors cursor-pointer"
                    >
                      Change
                    </button>
                  )}
                </div>
                <div className="relative group">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80"
                    aria-hidden="true"
                  />
                  <input
                    id="op-recovery-search"
                    type="text"
                    disabled={otpSent}
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setError('');
                      setInfoNotice('');
                    }}
                    placeholder="Enter your registered Operator ID or mobile number"
                    className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 disabled:opacity-70 pl-11 pr-4 text-[16px] text-white placeholder-slate-500 transition-all focus:border-orange-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {infoNotice && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-start gap-2">
                  {sendingOtp ? (
                    <Loader2 className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <span>{infoNotice}</span>
                </div>
              )}

              {otpSent && (
                <div className="rounded-2xl border border-slate-700/70 bg-[#0A132C]/90 p-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="op-recovery-otp"
                      className="block text-xs font-semibold uppercase tracking-wider text-cyan-300 mb-2"
                    >
                      Enter 6-Digit WhatsApp OTP
                    </label>
                    <input
                      id="op-recovery-otp"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoComplete="one-time-code"
                      autoFocus
                      value={otpInput}
                      onChange={(e) => {
                        setOtpInput(sanitizeOtpCode(e.target.value, 6));
                        setError('');
                      }}
                      placeholder="• • • • • •"
                      className="w-full h-13 rounded-xl bg-[#070E24] border border-slate-700/80 px-4 text-center font-mono text-xl font-bold tracking-[0.5em] text-white placeholder:tracking-[0.3em] placeholder-slate-500 transition-all focus:border-orange-500 focus:outline-none"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={verifyingOtp || otpInput.length !== 6}
                    className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-[0.99] disabled:opacity-55 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                  >
                    {verifyingOtp ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Verifying OTP...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        <span>Verify &amp; Continue</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                    <span className="text-slate-400">Didn&apos;t receive OTP?</span>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || resendingOtp || verifyingOtp}
                      onClick={() => void handleResendOtp()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 font-semibold text-cyan-400 hover:text-orange-400 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                      <span>
                        {resendingOtp
                          ? 'Resending...'
                          : resendCooldown > 0
                            ? `Resend OTP (${resendCooldown}s)`
                            : 'Resend OTP'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-200">
                  {error === OPERATOR_NOT_FOUND_ERROR ? (
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                  )}
                  <span className="break-words">{error}</span>
                </div>
              )}

              {!otpSent && (
                <div className="space-y-2.5">
                  <button
                    type="submit"
                    disabled={checkingInput || sendingOtp || resendCooldown > 0}
                    className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 active:scale-[0.99] disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
                  >
                    {checkingInput || sendingOtp ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Sending WhatsApp OTP...</span>
                      </>
                    ) : resendCooldown > 0 ? (
                      <span>Wait {resendCooldown}s before next OTP</span>
                    ) : (
                      <>
                        <MessageCircle className="h-4 w-4" />
                        <span>Send WhatsApp OTP</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoNotice('');
                      setViewMode('smart_owner_recovery');
                    }}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 px-4 text-xs sm:text-sm font-semibold text-orange-300 transition-all cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Owner / Admin Smart Recovery (PAN + Dual OTP)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenManualRecovery}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-[#0A1430]/90 hover:border-orange-400/60 hover:bg-[#122048] px-4 text-xs sm:text-sm font-semibold text-cyan-300 hover:text-orange-300 transition-all cursor-pointer"
                  >
                    <HelpCircle className="h-4 w-4" />
                    <span>Need Help? Contact Support</span>
                  </button>
                </div>
              )}

              {otpSent && (
                <div className="pt-1 border-t border-slate-700/60 text-center">
                  <button
                    type="button"
                    onClick={handleOpenManualRecovery}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-orange-400 transition-colors cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>Need Help? Contact Support</span>
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
