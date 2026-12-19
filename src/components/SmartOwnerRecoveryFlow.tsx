import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import { sanitizeMobile10, sanitizeOtpCode } from '../utils/securitySanitizer';

interface SmartOwnerRecoveryFlowProps {
  onBack: () => void;
  onRecovered: (operatorUserId: string) => void;
  onClose: () => void;
}

type SmartStep =
  | 'identity_5_fields'
  | 'dual_otp'
  | 'owner_safeguard'
  | 'choose_recovery_action'
  | 'completed';

export const SmartOwnerRecoveryFlow: React.FC<SmartOwnerRecoveryFlowProps> = ({
  onBack,
  onRecovered,
  onClose,
}) => {
  const [step, setStep] = useState<SmartStep>('identity_5_fields');

  // Saved identity verification fields (no PAN document upload requested)
  const [ownerFullName, setOwnerFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [panCardName, setPanCardName] = useState('');
  const [registeredMobile, setRegisteredMobile] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');

  // Server-issued recovery session state (opaque token only — zero client trust)
  const [sessionToken, setSessionToken] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [verifiedPanMasked, setVerifiedPanMasked] = useState('');
  const [requiresOwnerCode, setRequiresOwnerCode] = useState(true);

  // Dual OTP state
  const [mobileOtp, setMobileOtp] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [sendingOtps, setSendingOtps] = useState(false);

  // Owner additional safeguard state
  const [safeguardMode, setSafeguardMode] = useState<'recovery_code' | 'admin_approval'>(
    'recovery_code'
  );
  const [safeguardCode, setSafeguardCode] = useState('');

  // Final action state
  const [finalAction, setFinalAction] = useState<'recover_username' | 'reset_password'>(
    'reset_password'
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Completion state
  const [recoveredUsername, setRecoveredUsername] = useState('');
  const [completionMessage, setCompletionMessage] = useState('');
  const [sessionsRevoked, setSessionsRevoked] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const dispatchDualOtps = async (token: string) => {
    setSendingOtps(true);
    setError('');
    try {
      const resp = await fetch('/api/smart-recovery/send-otps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken: token }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        maskedMobile?: string;
        maskedEmail?: string;
        resendCooldownSeconds?: number;
        error?: string;
      };
      setSendingOtps(false);

      if (!resp.ok || !data.ok) {
        setError(data.error || 'Could not dispatch dual OTPs. Please try again.');
        return false;
      }

      if (data.maskedMobile) setMaskedMobile(data.maskedMobile);
      if (data.maskedEmail) setMaskedEmail(data.maskedEmail);
      setResendCooldown(data.resendCooldownSeconds || 30);
      setInfo(
        `6-digit WhatsApp OTP sent via MSG91 to ${data.maskedMobile || maskedMobile} and Email OTP to ${data.maskedEmail || maskedEmail}. Both expire in 5 minutes.`
      );
      return true;
    } catch {
      setSendingOtps(false);
      setError('Unable to reach OTP dispatch server.');
      return false;
    }
  };

  // Step 1: Check saved verified PAN record & registered contacts on server (no PAN upload needed)
  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (ownerFullName.trim().length < 2 || businessName.trim().length < 2 || panCardName.trim().length < 2) {
      setError('Please enter Owner Full Name, Business Name, and PAN Card Name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(registeredMobile)) {
      setError('Please enter a valid 10-digit Registered Mobile Number.');
      return;
    }

    setBusy(true);
    try {
      const resp = await fetch('/api/smart-recovery/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerFullName: ownerFullName.trim(),
          businessName: businessName.trim(),
          panCardName: panCardName.trim(),
          registeredMobile,
          registeredEmail: registeredEmail.trim().toLowerCase(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        sessionToken?: string;
        requiresOwnerCode?: boolean;
        maskedMobile?: string;
        maskedEmail?: string;
        panMasked?: string;
        error?: string;
      };

      if (!resp.ok || !data.ok || !data.sessionToken) {
        setBusy(false);
        setError(data.error || 'Identity verification failed.');
        return;
      }

      setSessionToken(data.sessionToken);
      setRequiresOwnerCode(Boolean(data.requiresOwnerCode));
      setMaskedMobile(data.maskedMobile || '');
      setMaskedEmail(data.maskedEmail || '');
      setVerifiedPanMasked(data.panMasked || '');
      setStep('dual_otp');
      setBusy(false);

      // Immediately dispatch dual OTPs (Mobile via MSG91 + Email OTP)
      await dispatchDualOtps(data.sessionToken);
    } catch {
      setBusy(false);
      setError('Unable to reach Smart Recovery verification server.');
    }
  };

  // Step 2: Verify both Mobile OTP & Email OTP on server
  const handleVerifyDualOtps = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMobOtp = sanitizeOtpCode(mobileOtp, 6);
    const cleanEmailOtp = sanitizeOtpCode(emailOtp, 6);
    if (cleanMobOtp.length !== 6 || cleanEmailOtp.length !== 6) {
      setError('Please enter both the 6-digit Mobile OTP and 6-digit Email OTP.');
      return;
    }

    setBusy(true);
    try {
      const resp = await fetch('/api/smart-recovery/verify-otps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          mobileOtp: cleanMobOtp,
          emailOtp: cleanEmailOtp,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        nextStep?: 'owner_code_required' | 'ready_for_recovery';
        error?: string;
      };
      setBusy(false);

      if (!resp.ok || !data.ok) {
        setError(data.error || 'OTP verification failed.');
        return;
      }

      setInfo('');
      if (data.nextStep === 'owner_code_required' || requiresOwnerCode) {
        setStep('owner_safeguard');
      } else {
        setStep('choose_recovery_action');
      }
    } catch {
      setBusy(false);
      setError('Network error while verifying OTPs.');
    }
  };

  // Step 3: Verify Owner One-Time Recovery Code or Independently Verified Support Approval
  const handleVerifyOwnerSafeguard = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!safeguardCode.trim()) {
      setError('Please enter your One-Time Recovery Code or Verified Approval Code.');
      return;
    }

    setBusy(true);
    try {
      const resp = await fetch('/api/smart-recovery/verify-owner-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          mode: safeguardMode,
          code: safeguardCode.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      setBusy(false);

      if (!resp.ok || !data.ok) {
        setError(data.error || 'Owner recovery safeguard verification failed.');
        return;
      }

      setSafeguardCode('');
      setStep('choose_recovery_action');
    } catch {
      setBusy(false);
      setError('Network error while verifying Owner recovery code.');
    }
  };

  // Step 4: Complete Username Recovery or Password Reset
  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (finalAction === 'reset_password') {
      if (newPassword.trim().length < 8) {
        setError('New password must be at least 8 characters long.');
        return;
      }
      if (newPassword.trim() !== confirmPassword.trim()) {
        setError('New Password and Confirm Password do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      const resp = await fetch('/api/smart-recovery/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          action: finalAction,
          newPassword: finalAction === 'reset_password' ? newPassword.trim() : undefined,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        operatorUserId?: string;
        sessionsRevoked?: boolean;
        message?: string;
        error?: string;
      };
      setBusy(false);

      if (!resp.ok || !data.ok || !data.operatorUserId) {
        setError(data.error || 'Could not complete account recovery.');
        return;
      }

      setRecoveredUsername(data.operatorUserId);
      setSessionsRevoked(Boolean(data.sessionsRevoked));
      setCompletionMessage(data.message || 'Recovery completed successfully.');
      setSessionToken('');
      setStep('completed');
      onRecovered(data.operatorUserId);
    } catch {
      setBusy(false);
      setError('Network error while completing recovery.');
    }
  };

  const handleCopyUsername = async () => {
    if (!recoveredUsername) return;
    try {
      await navigator.clipboard.writeText(recoveredUsername);
      setCopiedUsername(true);
      window.setTimeout(() => setCopiedUsername(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Step progress indicator
  const stepLabels = ['Verify Record', 'Dual OTP', 'Owner Code', 'Recover'];
  const currentStepIndex =
    step === 'identity_5_fields'
      ? 0
      : step === 'dual_otp'
        ? 1
        : step === 'owner_safeguard'
          ? 2
          : 3;

  return (
    <div className="space-y-4">
      {step !== 'completed' && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-orange-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to WhatsApp OTP</span>
          </button>
          <span className="text-[11px] font-mono text-slate-400">
            Step {currentStepIndex + 1} / 4 · {stepLabels[currentStepIndex]}
          </span>
        </div>
      )}

      {/* Progress Pills */}
      <div className="grid grid-cols-4 gap-1.5">
        {stepLabels.map((lbl, idx) => (
          <div
            key={lbl}
            className={`h-1.5 rounded-full transition-colors ${
              idx <= currentStepIndex ? 'bg-gradient-to-r from-cyan-400 to-orange-400' : 'bg-slate-700/70'
            }`}
          />
        ))}
      </div>

      {/* Step 1: Check Saved Verified PAN Record (No PAN re-upload required) */}
      {step === 'identity_5_fields' && (
        <form onSubmit={(e) => void handleInitiate(e)} className="space-y-3" autoComplete="off">
          <p className="text-xs text-slate-300 leading-relaxed">
            Checks your saved server-verified PAN record automatically —{' '}
            <span className="text-cyan-300 font-semibold">no PAN upload is required</span> when your
            stored PAN verification is valid. Both Registered WhatsApp OTP (MSG91) and Email OTP are required.
          </p>

          <div className="space-y-1">
            <label htmlFor="smart-owner-name" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              1. Owner Full Name <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
              <input
                id="smart-owner-name"
                type="text"
                value={ownerFullName}
                onChange={(e) => {
                  setOwnerFullName(e.target.value);
                  setError('');
                }}
                placeholder="Verified Owner Full Name"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="smart-business-name" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              2. Business Name <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
              <input
                id="smart-business-name"
                type="text"
                value={businessName}
                onChange={(e) => {
                  setBusinessName(e.target.value);
                  setError('');
                }}
                placeholder="Verified Business Name"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="smart-pan-name" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              3. PAN Card Name (Exact Name on PAN) <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <CreditCard className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
              <input
                id="smart-pan-name"
                type="text"
                value={panCardName}
                onChange={(e) => {
                  setPanCardName(e.target.value);
                  setError('');
                }}
                placeholder="Name as printed on verified PAN card"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="smart-mobile" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                4. Registered Mobile <span className="text-orange-400">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                <input
                  id="smart-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={registeredMobile}
                  onChange={(e) => {
                    setRegisteredMobile(sanitizeMobile10(e.target.value));
                    setError('');
                  }}
                  placeholder="10-digit mobile"
                  className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="smart-email" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                5. Registered Email <span className="text-orange-400">*</span>
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80" />
                <input
                  id="smart-email"
                  type="email"
                  value={registeredEmail}
                  onChange={(e) => {
                    setRegisteredEmail(e.target.value);
                    setError('');
                  }}
                  placeholder="Registered email"
                  className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{busy ? 'Verifying Server Records...' : 'Verify Details & Send Dual OTPs'}</span>
          </button>
        </form>
      )}

      {/* Step 2: Dual-Channel Mobile (MSG91) + Email OTP */}
      {step === 'dual_otp' && (
        <form onSubmit={(e) => void handleVerifyDualOtps(e)} className="space-y-3.5">
          {verifiedPanMasked && (
            <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-100 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>
                Saved PAN Record Verified (<span className="font-mono">{verifiedPanMasked}</span>) — no PAN upload needed.
              </span>
            </div>
          )}
          {info && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="smart-mob-otp" className="block text-xs font-semibold uppercase tracking-wider text-cyan-300">
              WhatsApp OTP (MSG91 · {maskedMobile})
            </label>
            <input
              id="smart-mob-otp"
              type="tel"
              inputMode="numeric"
              maxLength={6}
              value={mobileOtp}
              onChange={(e) => {
                setMobileOtp(sanitizeOtpCode(e.target.value, 6));
                setError('');
              }}
              placeholder="• • • • • •"
              className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 px-4 text-center font-mono text-lg font-bold tracking-[0.45em] text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="smart-email-otp" className="block text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Email OTP ({maskedEmail})
            </label>
            <input
              id="smart-email-otp"
              type="tel"
              inputMode="numeric"
              maxLength={6}
              value={emailOtp}
              onChange={(e) => {
                setEmailOtp(sanitizeOtpCode(e.target.value, 6));
                setError('');
              }}
              placeholder="• • • • • •"
              className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 px-4 text-center font-mono text-lg font-bold tracking-[0.45em] text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
              required
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || sendingOtps || mobileOtp.length !== 6 || emailOtp.length !== 6}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-55 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{busy ? 'Verifying Dual OTPs...' : 'Verify WhatsApp & Email OTPs'}</span>
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-slate-400">Need fresh OTPs?</span>
            <button
              type="button"
              disabled={sendingOtps || resendCooldown > 0}
              onClick={() => void dispatchDualOtps(sessionToken)}
              className="inline-flex items-center gap-1.5 font-semibold text-cyan-400 hover:text-orange-400 disabled:text-slate-500 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sendingOtps ? 'animate-spin' : ''}`} />
              <span>
                {sendingOtps
                  ? 'Sending...'
                  : resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend Dual OTPs'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Step 3: Additional Owner / Admin Safeguard */}
      {step === 'owner_safeguard' && (
        <form onSubmit={(e) => void handleVerifyOwnerSafeguard(e)} className="space-y-3.5">
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100 leading-relaxed">
            <strong>Owner Account Protection:</strong> Complete this final safeguard using an unused{' '}
            <strong>One-Time Recovery Code</strong> or an <strong>Independently Verified Approval Code</strong>.
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setSafeguardMode('recovery_code');
                setSafeguardCode('');
                setError('');
              }}
              className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                safeguardMode === 'recovery_code'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-[#070E24] border-slate-700 text-slate-400'
              }`}
            >
              One-Time Code
            </button>
            <button
              type="button"
              onClick={() => {
                setSafeguardMode('admin_approval');
                setSafeguardCode('');
                setError('');
              }}
              className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                safeguardMode === 'admin_approval'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-[#070E24] border-slate-700 text-slate-400'
              }`}
            >
              Verified Approval ID
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="smart-owner-code" className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              {safeguardMode === 'recovery_code'
                ? 'One-Time Owner Recovery Code'
                : 'Verified Support Approval Reference'}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-400" />
              <input
                id="smart-owner-code"
                type="text"
                value={safeguardCode}
                onChange={(e) => {
                  setSafeguardCode(e.target.value.toUpperCase());
                  setError('');
                }}
                placeholder={
                  safeguardMode === 'recovery_code' ? 'e.g. OC-XXXX-XXXX' : 'e.g. OC-REC-XXXXXX'
                }
                className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-4 font-mono text-sm uppercase text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                required
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !safeguardCode.trim()}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-55 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{busy ? 'Verifying Code...' : 'Verify & Unlock Recovery'}</span>
          </button>
        </form>
      )}

      {/* Step 4: Choose Username Recovery or Password Reset */}
      {step === 'choose_recovery_action' && (
        <form onSubmit={(e) => void handleCompleteRecovery(e)} className="space-y-4">
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>All server-side identity, OTP, and owner safeguards passed.</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFinalAction('reset_password');
                setError('');
              }}
              className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                finalAction === 'reset_password'
                  ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                  : 'bg-[#070E24] border-slate-700 text-slate-400'
              }`}
            >
              Reset Password
            </button>
            <button
              type="button"
              onClick={() => {
                setFinalAction('recover_username');
                setError('');
              }}
              className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                finalAction === 'recover_username'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-[#070E24] border-slate-700 text-slate-400'
              }`}
            >
              Recover Username
            </button>
          </div>

          {finalAction === 'reset_password' ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  New Password (Min 8 Characters)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((p) => !p)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Resetting your password immediately revokes all existing active sessions and sends a
                security alert to your registered mobile and email.
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-300 leading-relaxed">
              Click below to retrieve your verified Operator Username. A security alert will be sent
              to your registered email and mobile.
            </p>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || (finalAction === 'reset_password' && newPassword.length < 8)}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-55 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            <span>
              {busy
                ? 'Completing Recovery...'
                : finalAction === 'reset_password'
                  ? 'Reset Password & Revoke Sessions'
                  : 'Reveal Verified Username'}
            </span>
          </button>
        </form>
      )}

      {/* Step 5: Completed */}
      {step === 'completed' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Recovery Complete</p>
                <p className="text-xs text-emerald-100/90 leading-relaxed">{completionMessage}</p>
              </div>
            </div>

            <div className="rounded-xl bg-[#070E24] border border-slate-700/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400">
                Operator Username:{' '}
                <strong className="font-mono text-cyan-300">{recoveredUsername}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleCopyUsername()}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                {copiedUsername ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedUsername ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {sessionsRevoked && (
              <p className="text-[11px] text-amber-200">
                All previous active sessions have been revoked. Please sign in with your new
                password.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full h-12 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
          >
            Return to Operator Login
          </button>
        </div>
      )}
    </div>
  );
};
