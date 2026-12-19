import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react';
import type {
  OwnerVerificationProfileSummary,
  RecoveryAuditLogEntry,
  SmartRecoveryConfigStatus,
} from '../../../shared/smartOwnerRecoveryCore';
import { sanitizeMobile10, sanitizeOtpCode } from '../../utils/securitySanitizer';

interface OwnerVerificationProfilePanelProps {
  operatorToken: string;
}

export const OwnerVerificationProfilePanel: React.FC<OwnerVerificationProfilePanelProps> = ({
  operatorToken,
}) => {
  const initialSignedToken =
    operatorToken && !operatorToken.startsWith('firestore-op-') ? operatorToken : '';
  const [adminBearerToken, setAdminBearerToken] = useState(initialSignedToken);
  const [needsAdminUnlock, setNeedsAdminUnlock] = useState(!initialSignedToken);
  const [forbiddenMessage, setForbiddenMessage] = useState('');

  // Admin unlock state
  const [unlockUserId, setUnlockUserId] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  // Profile, config readiness & audit state
  const [profile, setProfile] = useState<OwnerVerificationProfileSummary | null>(null);
  const [configStatus, setConfigStatus] = useState<SmartRecoveryConfigStatus | null>(null);
  const [auditLogs, setAuditLogs] = useState<RecoveryAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // 6 Required Setup Fields:
  // Owner Full Name, Business Name, PAN Number, PAN Card Name, Registered Mobile, Registered Email
  const [accountRole, setAccountRole] = useState<'owner' | 'operator'>('owner');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [businessName, setBusinessName] = useState('OneClick Internet Broadband Services');
  const [panNumber, setPanNumber] = useState('');
  const [panCardName, setPanCardName] = useState('');
  const [registeredMobile, setRegisteredMobile] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Setup WhatsApp OTP (MSG91) & Email OTP Verification state
  const [setupMobOtp, setSetupMobOtp] = useState('');
  const [setupEmailOtp, setSetupEmailOtp] = useState('');
  const [sendingSetupOtps, setSendingSetupOtps] = useState<'both' | 'mobile' | 'email' | null>(null);
  const [verifyingSetupOtps, setVerifyingSetupOtps] = useState<'both' | 'mobile' | 'email' | null>(null);
  const [setupOtpCooldown, setSetupOtpCooldown] = useState(0);
  const [setupOtpInfo, setSetupOtpInfo] = useState('');
  const [setupOtpError, setSetupOtpError] = useState('');

  // Private KYC Document upload state (strictly optional, stored in private bucket only)
  const [uploadingPanDoc, setUploadingPanDoc] = useState(false);
  const [panDocInfo, setPanDocInfo] = useState('');
  const [panDocError, setPanDocError] = useState('');

  // One-time recovery codes state (shown ONCE upon generation)
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [freshRecoveryCodes, setFreshRecoveryCodes] = useState<string[]>([]);
  const [copiedAllCodes, setCopiedAllCodes] = useState(false);

  useEffect(() => {
    if (setupOtpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setSetupOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [setupOtpCooldown]);

  const loadData = useCallback(
    async (tokenOverride?: string) => {
      const tokenToUse = tokenOverride ?? adminBearerToken;
      if (!tokenToUse) {
        setNeedsAdminUnlock(true);
        return;
      }

      setLoading(true);
      setErrorMsg('');
      setForbiddenMessage('');
      try {
        const [profResp, logsResp, cfgResp] = await Promise.all([
          fetch('/api/smart-recovery/profile-get', {
            method: 'GET',
            headers: { Authorization: `Bearer ${tokenToUse}` },
            cache: 'no-store',
          }),
          fetch('/api/smart-recovery/audit-logs', {
            method: 'GET',
            headers: { Authorization: `Bearer ${tokenToUse}` },
            cache: 'no-store',
          }),
          fetch('/api/smart-recovery/config-status', {
            method: 'GET',
            headers: { Authorization: `Bearer ${tokenToUse}` },
            cache: 'no-store',
          }),
        ]);

        if (profResp.status === 401 || logsResp.status === 401 || cfgResp.status === 401) {
          setAdminBearerToken('');
          setNeedsAdminUnlock(true);
          setLoading(false);
          return;
        }

        const profData = (await profResp.json().catch(() => ({}))) as {
          ok?: boolean;
          profile?: OwnerVerificationProfileSummary | null;
          error?: string;
        };
        const logsData = (await logsResp.json().catch(() => ({}))) as {
          ok?: boolean;
          logs?: RecoveryAuditLogEntry[];
        };
        const cfgData = (await cfgResp.json().catch(() => ({}))) as {
          ok?: boolean;
          config?: SmartRecoveryConfigStatus;
        };

        if (cfgResp.ok && cfgData.ok && cfgData.config) {
          setConfigStatus(cfgData.config);
        }

        if (profResp.status === 403) {
          setNeedsAdminUnlock(false);
          setForbiddenMessage(
            profData.error ||
              'Restricted: Owner Verification Setup is accessible only to the main Owner/Admin account.'
          );
          setLoading(false);
          return;
        }

        if (!profResp.ok || !profData.ok) {
          setErrorMsg(profData.error || 'Could not load Owner Verification Profile.');
        } else {
          setNeedsAdminUnlock(false);
          const p = profData.profile || null;
          setProfile(p);
          if (p) {
            setAccountRole(p.accountRole);
            setOwnerFullName(p.ownerFullName);
            setBusinessName(p.businessName || 'OneClick Internet Broadband Services');
            setPanCardName(p.panCardName || p.panVerifiedName || '');
          }
        }

        if (logsResp.ok && logsData.ok && Array.isArray(logsData.logs)) {
          setAuditLogs(logsData.logs);
        }
      } catch {
        setErrorMsg('Unable to reach Smart Recovery server endpoints.');
      } finally {
        setLoading(false);
      }
    },
    [adminBearerToken]
  );

  useEffect(() => {
    if (adminBearerToken) {
      void loadData(adminBearerToken);
    }
  }, [adminBearerToken, loadData]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    if (!unlockUserId.trim() || !unlockPassword.trim()) {
      setUnlockError('Please enter your Main Owner / Admin Operator ID and Password.');
      return;
    }

    setUnlockBusy(true);
    try {
      const resp = await fetch('/api/admin/recovery-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: unlockUserId.trim(),
          password: unlockPassword,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        adminToken?: string;
        error?: string;
      };
      setUnlockBusy(false);

      if (!resp.ok || !data.ok || !data.adminToken) {
        setUnlockError(data.error || 'Invalid Admin credentials.');
        return;
      }

      setUnlockPassword('');
      setAdminBearerToken(data.adminToken);
      setNeedsAdminUnlock(false);
      void loadData(data.adminToken);
    } catch {
      setUnlockBusy(false);
      setUnlockError('Unable to verify Admin session right now.');
    }
  };

  const handleSaveAndVerifyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminBearerToken) return;
    setErrorMsg('');
    setNoticeMsg('');
    setSetupOtpInfo('');
    setSetupOtpError('');

    const cleanPan = panNumber.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (ownerFullName.trim().length < 2) {
      setErrorMsg('Owner Full Name is required.');
      return;
    }
    if (businessName.trim().length < 2) {
      setErrorMsg('Business Name is required.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setErrorMsg('Please enter a valid 10-character PAN number (e.g. ABCDE1234F).');
      return;
    }
    if (panCardName.trim().length < 2) {
      setErrorMsg('PAN Card Name (exact name as printed on PAN) is required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(registeredMobile)) {
      setErrorMsg('Please enter a valid 10-digit Registered Mobile Number.');
      return;
    }

    setSavingProfile(true);
    try {
      const resp = await fetch('/api/smart-recovery/profile-setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({
          accountRole,
          ownerFullName: ownerFullName.trim(),
          businessName: businessName.trim(),
          panNumber: cleanPan,
          panCardName: panCardName.trim(),
          registeredMobile,
          registeredEmail: registeredEmail.trim().toLowerCase(),
          runPanApiNow: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        panVerified?: boolean;
        mobileVerified?: boolean;
        emailVerified?: boolean;
        pendingVerification?: boolean;
        profile?: OwnerVerificationProfileSummary;
        panVerificationMessage?: string;
        error?: string;
      };
      setSavingProfile(false);

      if (resp.status === 401) {
        setAdminBearerToken('');
        setNeedsAdminUnlock(true);
        return;
      }
      if (resp.status === 403) {
        setForbiddenMessage(
          data.error ||
            'Restricted: Owner Verification Setup is accessible only to the main Owner/Admin account.'
        );
        return;
      }

      if (!resp.ok || !data.ok || !data.profile) {
        setErrorMsg(data.error || 'PAN verification or profile setup failed.');
        return;
      }

      setProfile(data.profile);
      setPanNumber('');
      if (data.profile.panVerified) {
        setNoticeMsg(
          data.profile.mobileVerified && data.profile.emailVerified
            ? data.panVerificationMessage ||
                'Owner Verification Profile saved and verified via official PAN API.'
            : `${data.panVerificationMessage || 'PAN verified via official PAN API.'} Complete Mobile OTP & Email OTP verification below to activate Owner Smart Recovery.`
        );
      } else {
        setErrorMsg(
          data.panVerificationMessage ||
            'Pending Verification: PAN API verification did not succeed. PAN remains unverified.'
        );
      }
      void loadData(adminBearerToken);
    } catch {
      setSavingProfile(false);
      setErrorMsg('Network error while verifying Owner Profile.');
    }
  };

  const handleSendSetupOtps = async (channel: 'both' | 'mobile' | 'email' = 'both') => {
    if (!adminBearerToken) return;
    setSetupOtpError('');
    setSetupOtpInfo('');
    setSendingSetupOtps(channel);

    try {
      const resp = await fetch('/api/smart-recovery/setup-send-otps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({ channel }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        maskedMobile?: string;
        maskedEmail?: string;
        mobileSent?: boolean;
        emailSent?: boolean;
        mobileError?: string;
        emailError?: string;
        mobileChannel?: 'whatsapp' | 'sms_otp';
        resendCooldownSeconds?: number;
        retryAfterSeconds?: number;
        error?: string;
      };
      setSendingSetupOtps(null);

      if (resp.status === 401) {
        setAdminBearerToken('');
        setNeedsAdminUnlock(true);
        return;
      }

      if (!resp.ok || !data.ok) {
        if (data.retryAfterSeconds) {
          setSetupOtpCooldown(data.retryAfterSeconds);
        }
        setSetupOtpError(data.error || 'Could not dispatch setup OTPs.');
        return;
      }

      setSetupOtpCooldown(data.resendCooldownSeconds || 30);
      const sentNotes: string[] = [];
      if (data.mobileSent) {
        sentNotes.push(
          `WhatsApp OTP sent via MSG91 to ${data.maskedMobile || profile?.maskedMobile}`
        );
      }
      if (data.emailSent) {
        sentNotes.push(`Email OTP sent to ${data.maskedEmail || profile?.maskedEmail}`);
      }
      if (sentNotes.length > 0) {
        setSetupOtpInfo(`${sentNotes.join(' · ')}. Expires in 5 minutes.`);
      }
      const warnNotes = [data.mobileError, data.emailError].filter(Boolean);
      if (warnNotes.length > 0) {
        setSetupOtpError(warnNotes.join(' | '));
      }
    } catch {
      setSendingSetupOtps(null);
      setSetupOtpError('Network error while dispatching setup OTPs.');
    }
  };

  const handleVerifySetupOtps = async (
    channel: 'both' | 'mobile' | 'email',
    e?: React.FormEvent
  ) => {
    if (e) e.preventDefault();
    if (!adminBearerToken) return;
    setSetupOtpError('');
    setSetupOtpInfo('');

    const cleanMob = sanitizeOtpCode(setupMobOtp, 6);
    const cleanEmail = sanitizeOtpCode(setupEmailOtp, 6);
    if ((channel === 'both' || channel === 'mobile') && cleanMob.length !== 6) {
      setSetupOtpError('Please enter the 6-digit WhatsApp OTP.');
      return;
    }
    if ((channel === 'both' || channel === 'email') && cleanEmail.length !== 6) {
      setSetupOtpError('Please enter the 6-digit Email OTP.');
      return;
    }

    setVerifyingSetupOtps(channel);
    try {
      const resp = await fetch('/api/smart-recovery/setup-verify-otps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({
          channel,
          mobileOtp: channel === 'email' ? '' : cleanMob,
          emailOtp: channel === 'mobile' ? '' : cleanEmail,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        mobileVerified?: boolean;
        emailVerified?: boolean;
        panVerified?: boolean;
        profileStatus?: 'pending_verification' | 'verified' | 'suspended';
        profile?: OwnerVerificationProfileSummary;
        error?: string;
      };
      setVerifyingSetupOtps(null);

      if (resp.status === 401) {
        setAdminBearerToken('');
        setNeedsAdminUnlock(true);
        return;
      }

      if (!resp.ok || !data.ok || !data.profile) {
        setSetupOtpError(data.error || 'Could not verify setup OTPs.');
        return;
      }

      setProfile(data.profile);
      if (channel === 'both' || channel === 'mobile') setSetupMobOtp('');
      if (channel === 'both' || channel === 'email') setSetupEmailOtp('');

      if (data.profile.profileStatus === 'verified') {
        setSetupOtpInfo(
          'WhatsApp OTP, Email OTP, and PAN API are all verified! Owner Verification Profile is active.'
        );
      } else {
        const doneLabel =
          channel === 'mobile'
            ? 'Registered WhatsApp OTP verified!'
            : channel === 'email'
              ? 'Registered Email OTP verified!'
              : 'Registered WhatsApp & Email OTPs verified!';
        setSetupOtpInfo(
          `${doneLabel} Complete remaining checks (PAN API / other OTP) to activate Smart Recovery.`
        );
      }
      void loadData(adminBearerToken);
    } catch {
      setVerifyingSetupOtps(null);
      setSetupOtpError('Network error while verifying setup OTPs.');
    }
  };

  const handleUploadPrivatePanDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !adminBearerToken) return;
    setPanDocError('');
    setPanDocInfo('');

    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setPanDocError('Only JPEG, PNG, or PDF files are permitted in private storage.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPanDocError('File size must not exceed 5 MB.');
      return;
    }

    setUploadingPanDoc(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/smart-recovery/upload-pan-doc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          fileBase64: dataUrl,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        storedPathHint?: string;
        error?: string;
      };
      setUploadingPanDoc(false);
      if (!resp.ok || !data.ok) {
        setPanDocError(data.error || 'Could not upload document to private vault.');
        return;
      }
      setPanDocInfo(
        `Stored securely in private bucket (${data.storedPathHint || 'owner-kyc-private'}). Note: Document upload is for private recordkeeping only and never marks PAN verified.`
      );
      void loadData(adminBearerToken);
    } catch {
      setUploadingPanDoc(false);
      setPanDocError('Failed to upload document to private KYC vault.');
    }
  };

  const handleGenerateCodes = async () => {
    if (!adminBearerToken) return;
    setErrorMsg('');
    setNoticeMsg('');
    setGeneratingCodes(true);

    try {
      const resp = await fetch('/api/smart-recovery/generate-codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        codes?: string[];
        error?: string;
      };
      setGeneratingCodes(false);

      if (!resp.ok || !data.ok || !Array.isArray(data.codes)) {
        setErrorMsg(data.error || 'Could not generate Owner Recovery Codes.');
        return;
      }

      setFreshRecoveryCodes(data.codes);
      setNoticeMsg(
        '8 single-use Owner Recovery Codes generated. Copy or download them now — they will never be shown again.'
      );
      void loadData(adminBearerToken);
    } catch {
      setGeneratingCodes(false);
      setErrorMsg('Network error generating recovery codes.');
    }
  };

  const handleCopyAllCodes = async () => {
    if (freshRecoveryCodes.length === 0) return;
    try {
      await navigator.clipboard.writeText(freshRecoveryCodes.join('\n'));
      setCopiedAllCodes(true);
      window.setTimeout(() => setCopiedAllCodes(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadCodes = () => {
    if (freshRecoveryCodes.length === 0) return;
    const text = [
      'OneClick Internet — Owner Single-Use Recovery Codes',
      `Generated: ${new Date().toISOString()}`,
      'Keep these codes in a secure offline location. Each code can be used ONCE.',
      '',
      ...freshRecoveryCodes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'oneclick-owner-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (forbiddenMessage) {
    return (
      <div className="rounded-2xl border border-rose-500/35 bg-[#0A1430] p-6 text-white max-w-xl mx-auto space-y-2.5">
        <div className="flex items-center gap-2.5 text-rose-300 font-bold text-base">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>Restricted · Main Owner / Admin Account Only</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{forbiddenMessage}</p>
      </div>
    );
  }

  if (needsAdminUnlock) {
    return (
      <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-6 text-white shadow-xl max-w-lg mx-auto space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 border border-orange-500/35 text-orange-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Verify Main Owner / Admin Session</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Owner Verification Setup is restricted to the main Owner/Admin account. Confirm your
              credentials to configure verified PAN, Mobile/Email OTP verification, recovery codes,
              and audit logs.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleUnlock(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="owner-prof-uid"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Owner / Admin Operator ID
            </label>
            <input
              id="owner-prof-uid"
              type="text"
              value={unlockUserId}
              onChange={(e) => {
                setUnlockUserId(e.target.value);
                setUnlockError('');
              }}
              placeholder="Enter your Owner Operator ID"
              className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 px-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="owner-prof-pwd"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Owner / Admin Password
            </label>
            <div className="relative">
              <input
                id="owner-prof-pwd"
                type={showUnlockPassword ? 'text' : 'password'}
                value={unlockPassword}
                onChange={(e) => {
                  setUnlockPassword(e.target.value);
                  setUnlockError('');
                }}
                placeholder="Enter your password"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-3.5 pr-10 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowUnlockPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                aria-label={showUnlockPassword ? 'Hide password' : 'Show password'}
              >
                {showUnlockPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {unlockError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{unlockError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={unlockBusy}
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 cursor-pointer"
          >
            {unlockBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            <span>{unlockBusy ? 'Verifying...' : 'Unlock Owner Verification Setup'}</span>
          </button>
        </form>
      </div>
    );
  }

  const isFullyVerified =
    Boolean(profile?.panVerified) &&
    Boolean(profile?.mobileVerified) &&
    Boolean(profile?.emailVerified) &&
    profile?.profileStatus === 'verified';

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-5 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-cyan-400" />
              <span>Owner Verification Setup &amp; Smart Recovery</span>
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                isFullyVerified
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              {isFullyVerified ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <ShieldAlert className="h-3 w-3" />
              )}
              <span>{isFullyVerified ? 'Verified' : 'Pending Verification'}</span>
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Verify Owner identity with an authorized PAN API provider plus Registered WhatsApp OTP
            (MSG91) and Email OTP. Only verified status, reference ID, verified name, and masked
            PAN are saved in Cloud Database.
          </p>
          {profile && (
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-300">
              <span>
                Business: <strong className="text-white">{profile.businessName}</strong>
              </span>
              <span>
                Masked PAN: <strong className="font-mono text-cyan-300">{profile.panMasked}</strong>
              </span>
              <span>
                PAN API:{' '}
                <strong className={profile.panVerified ? 'text-emerald-300' : 'text-amber-300'}>
                  {profile.panVerified ? 'Verified' : 'Pending Verification'}
                </strong>
              </span>
              <span>
                WhatsApp OTP:{' '}
                <strong className={profile.mobileVerified ? 'text-emerald-300' : 'text-amber-300'}>
                  {profile.mobileVerified ? `Verified (${profile.maskedMobile})` : `Pending (${profile.maskedMobile})`}
                </strong>
              </span>
              <span>
                Email OTP:{' '}
                <strong className={profile.emailVerified ? 'text-emerald-300' : 'text-amber-300'}>
                  {profile.emailVerified ? `Verified (${profile.maskedEmail})` : `Pending (${profile.maskedEmail})`}
                </strong>
              </span>
              <span>
                Active Recovery Codes:{' '}
                <strong className="font-mono text-orange-300">
                  {profile.activeRecoveryCodeCount}
                </strong>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-[#070E24] hover:border-orange-400/60 px-3.5 text-xs font-semibold text-cyan-300 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Server Integration Readiness */}
      {configStatus && (
        <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-4 text-xs text-slate-300 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold text-white uppercase tracking-wider text-[11px]">
              Server Environment Readiness
            </span>
            <span className="text-[11px] text-slate-400">
              Booleans only — credentials stay strictly server-side
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-700/80 bg-[#070E24] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-slate-400">Cloud Database</span>
              <span className="text-emerald-300 font-semibold">
                Firebase Firestore Active
              </span>
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-[#070E24] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-slate-400">PAN API Provider</span>
              <span className={configStatus.panApiConfigured ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                {configStatus.panApiConfigured
                  ? `${configStatus.panProvider?.toUpperCase()} Ready`
                  : 'Pending Keys'}
              </span>
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-[#070E24] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-slate-400">MSG91 WhatsApp</span>
              <span className={configStatus.msg91Configured ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                {configStatus.msg91WhatsappIntegrated
                  ? 'WhatsApp Ready'
                  : configStatus.msg91Configured
                    ? 'OTP Template Ready'
                    : 'Pending Keys'}
              </span>
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-[#070E24] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-slate-400">Email OTP</span>
              <span className={configStatus.emailOtpConfigured ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                {configStatus.emailOtpConfigured
                  ? `${configStatus.emailProvider === 'resend' ? 'Resend' : 'MSG91'} Ready`
                  : 'Pending Keys'}
              </span>
            </div>
          </div>
        </div>
      )}

      {noticeMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{noticeMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-950/50 px-4 py-3 text-xs text-amber-100 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Grid: 6-Field Setup + OTP & Recovery Codes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. 6-Field Owner Verification Setup Form */}
        <form
          onSubmit={(e) => void handleSaveAndVerifyProfile(e)}
          className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-5 text-white space-y-4"
        >
          <div>
            <h4 className="text-sm font-bold text-white">
              1. Owner Verification Setup (6 Required Fields)
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              PAN Number and PAN Card Name are checked live against your authorized PAN verification
              API provider. Status never shows Verified without API confirmation.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">Account Role</label>
            <select
              value={accountRole}
              onChange={(e) => setAccountRole(e.target.value as 'owner' | 'operator')}
              className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 px-3.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="owner">Owner / Admin (Requires One-Time Recovery Code)</option>
              <option value="operator">Operator (Dual Mobile &amp; Email OTP)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setup-owner-name"
              className="block text-xs font-semibold text-slate-300"
            >
              1. Owner Full Name <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                id="setup-owner-name"
                type="text"
                value={ownerFullName}
                onChange={(e) => setOwnerFullName(e.target.value)}
                placeholder="Enter Owner Full Name"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setup-business-name"
              className="block text-xs font-semibold text-slate-300"
            >
              2. Business Name <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                id="setup-business-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="OneClick Internet Broadband Services"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="setup-pan" className="block text-xs font-semibold text-slate-300">
              3. PAN Number (10-Character PAN) <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <CreditCard className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                id="setup-pan"
                type="text"
                maxLength={10}
                value={panNumber}
                onChange={(e) =>
                  setPanNumber(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                }
                placeholder="10-character PAN (only masked PAN is saved)"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 font-mono text-sm uppercase text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setup-pan-card-name"
              className="block text-xs font-semibold text-slate-300"
            >
              4. PAN Card Name (Exact Name Printed on PAN) <span className="text-orange-400">*</span>
            </label>
            <div className="relative">
              <FileCheck2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                id="setup-pan-card-name"
                type="text"
                value={panCardName}
                onChange={(e) => setPanCardName(e.target.value)}
                placeholder="Exact name printed on PAN card"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="setup-mobile"
                className="block text-xs font-semibold text-slate-300"
              >
                5. Registered Mobile <span className="text-orange-400">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                <input
                  id="setup-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={registeredMobile}
                  onChange={(e) => setRegisteredMobile(sanitizeMobile10(e.target.value))}
                  placeholder="10-digit mobile"
                  className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setup-email" className="block text-xs font-semibold text-slate-300">
                6. Registered Email <span className="text-orange-400">*</span>
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                <input
                  id="setup-email"
                  type="email"
                  value={registeredEmail}
                  onChange={(e) => setRegisteredEmail(e.target.value)}
                  placeholder="owner@company.com"
                  className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 cursor-pointer"
          >
            {savingProfile ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            <span>
              {savingProfile ? 'Verifying via PAN Provider API...' : 'Verify PAN & Save Setup'}
            </span>
          </button>
        </form>

        {/* Right Column: Mobile & Email OTP Verification + Saved PAN Record + Recovery Codes */}
        <div className="space-y-6">
          {/* 2. WhatsApp OTP (MSG91) & Email OTP Verification */}
          <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-5 text-white space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Send className="h-4 w-4 text-cyan-400" />
                  <span>2. Verify Registered WhatsApp &amp; Email (OTP)</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Send and verify 6-digit OTPs to your saved Registered Mobile (MSG91 WhatsApp) and
                  Registered Email to activate Owner Smart Recovery.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                  profile?.mobileVerified && profile?.emailVerified
                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                }`}
              >
                <span>
                  {profile?.mobileVerified && profile?.emailVerified
                    ? 'Contacts Verified'
                    : 'OTP Pending'}
                </span>
              </span>
            </div>

            {!profile ? (
              <div className="rounded-xl border border-slate-700/70 bg-[#070E24] p-4 text-xs text-slate-400">
                Save the 6 setup fields on the left first to enable WhatsApp &amp; Email OTP
                verification.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-[#070E24] px-3.5 py-2.5 text-xs">
                  <div className="space-y-0.5">
                    <div>
                      WhatsApp:{' '}
                      <strong className="font-mono text-white">{profile.maskedMobile}</strong>{' '}
                      <span
                        className={
                          profile.mobileVerified ? 'text-emerald-300 font-semibold' : 'text-amber-300'
                        }
                      >
                        ({profile.mobileVerified ? 'Verified' : 'Pending'})
                      </span>
                    </div>
                    <div>
                      Email:{' '}
                      <strong className="font-mono text-white">{profile.maskedEmail}</strong>{' '}
                      <span
                        className={
                          profile.emailVerified ? 'text-emerald-300 font-semibold' : 'text-amber-300'
                        }
                      >
                        ({profile.emailVerified ? 'Verified' : 'Pending'})
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(sendingSetupOtps) || setupOtpCooldown > 0}
                      onClick={() => void handleSendSetupOtps('mobile')}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-600 bg-[#0A1430] hover:border-cyan-400/60 disabled:opacity-50 px-2.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      {sendingSetupOtps === 'mobile' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Phone className="h-3 w-3 text-cyan-400" />
                      )}
                      <span>WhatsApp OTP</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(sendingSetupOtps) || setupOtpCooldown > 0}
                      onClick={() => void handleSendSetupOtps('email')}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-600 bg-[#0A1430] hover:border-cyan-400/60 disabled:opacity-50 px-2.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      {sendingSetupOtps === 'email' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Mail className="h-3 w-3 text-cyan-400" />
                      )}
                      <span>Email OTP</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(sendingSetupOtps) || setupOtpCooldown > 0}
                      onClick={() => void handleSendSetupOtps('both')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-50 px-3 text-[11px] font-semibold text-cyan-200 cursor-pointer shrink-0"
                    >
                      {sendingSetupOtps === 'both' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      <span>
                        {setupOtpCooldown > 0 ? `Wait ${setupOtpCooldown}s` : 'Send Both'}
                      </span>
                    </button>
                  </div>
                </div>

                {setupOtpInfo && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
                    {setupOtpInfo}
                  </div>
                )}
                {setupOtpError && (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                    {setupOtpError}
                  </div>
                )}

                <form onSubmit={(e) => void handleVerifySetupOtps('both', e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="setup-mob-otp"
                        className="block text-[11px] font-semibold text-slate-300"
                      >
                        WhatsApp OTP (MSG91)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="setup-mob-otp"
                          type="tel"
                          inputMode="numeric"
                          maxLength={6}
                          value={setupMobOtp}
                          onChange={(e) => {
                            setSetupMobOtp(sanitizeOtpCode(e.target.value, 6));
                            setSetupOtpError('');
                          }}
                          placeholder="6-digit OTP"
                          className="w-full h-10 rounded-xl bg-[#070E24] border border-slate-700/80 px-2.5 text-center font-mono text-sm font-bold tracking-[0.2em] text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={Boolean(verifyingSetupOtps) || setupMobOtp.length !== 6}
                          onClick={() => void handleVerifySetupOtps('mobile')}
                          className="h-10 shrink-0 rounded-xl border border-cyan-500/40 bg-[#0F1C3F] hover:bg-cyan-500/20 disabled:opacity-45 px-2.5 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                        >
                          {verifyingSetupOtps === 'mobile' ? '...' : 'Verify'}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="setup-email-otp"
                        className="block text-[11px] font-semibold text-slate-300"
                      >
                        Email OTP
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="setup-email-otp"
                          type="tel"
                          inputMode="numeric"
                          maxLength={6}
                          value={setupEmailOtp}
                          onChange={(e) => {
                            setSetupEmailOtp(sanitizeOtpCode(e.target.value, 6));
                            setSetupOtpError('');
                          }}
                          placeholder="6-digit OTP"
                          className="w-full h-10 rounded-xl bg-[#070E24] border border-slate-700/80 px-2.5 text-center font-mono text-sm font-bold tracking-[0.2em] text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={Boolean(verifyingSetupOtps) || setupEmailOtp.length !== 6}
                          onClick={() => void handleVerifySetupOtps('email')}
                          className="h-10 shrink-0 rounded-xl border border-cyan-500/40 bg-[#0F1C3F] hover:bg-cyan-500/20 disabled:opacity-45 px-2.5 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                        >
                          {verifyingSetupOtps === 'email' ? '...' : 'Verify'}
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={
                      Boolean(verifyingSetupOtps) ||
                      setupMobOtp.length !== 6 ||
                      setupEmailOtp.length !== 6
                    }
                    className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F1C3F] border border-cyan-500/40 hover:bg-cyan-500/20 disabled:opacity-50 px-4 text-xs font-semibold text-cyan-200 cursor-pointer"
                  >
                    {verifyingSetupOtps === 'both' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {verifyingSetupOtps === 'both'
                        ? 'Verifying Both OTPs...'
                        : 'Verify Both WhatsApp & Email OTPs'}
                    </span>
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* 3. Saved PAN Verification Summary */}
          <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-5 text-white space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-cyan-400" />
                  <span>3. Saved PAN Verification Record</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Future Owner Smart Recovery automatically checks this verified server record
                  without requiring PAN upload again.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                  profile?.panVerified
                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                }`}
              >
                <Lock className="h-3 w-3" />
                <span>{profile?.panVerified ? 'Verified' : 'Pending Verification'}</span>
              </span>
            </div>

            {profile ? (
              <div className="rounded-xl border border-slate-700/80 bg-[#070E24] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">PAN API Status</span>
                  <span
                    className={
                      profile.panVerified ? 'font-semibold text-emerald-300' : 'font-semibold text-amber-300'
                    }
                  >
                    {profile.panVerified ? 'Verified' : 'Pending Verification'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Business Name</span>
                  <span className="text-white">{profile.businessName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Masked PAN</span>
                  <span className="font-mono text-cyan-300">{profile.panMasked}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Verified Name</span>
                  <span className="text-white">{profile.panVerifiedName || 'Not yet verified'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Verification Reference ID</span>
                  <span className="font-mono text-slate-200">{profile.panProviderRef || 'Pending'}</span>
                </div>
                {!profile.panVerified && profile.panFailureReason && (
                  <p className="pt-1 text-[11px] text-amber-200 border-t border-slate-800">
                    {profile.panFailureReason}
                  </p>
                )}

                {/* Optional Private KYC Document Storage (never exposes public link or verifies PAN alone) */}
                <div className="pt-2.5 mt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-400">
                    Private KYC Bucket:{' '}
                    <span className={profile.hasPrivatePanDocument ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                      {profile.hasPrivatePanDocument ? 'Stored in owner-kyc-private' : 'Optional (JPEG/PNG/PDF <= 5 MB)'}
                    </span>
                  </div>
                  <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-600 bg-[#0A1430] hover:border-cyan-400/60 px-2.5 text-[11px] font-semibold text-slate-200 cursor-pointer">
                    {uploadingPanDoc ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Upload className="h-3 w-3 text-cyan-400" />
                    )}
                    <span>{uploadingPanDoc ? 'Uploading...' : 'Store Private Copy'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,application/pdf"
                      className="hidden"
                      disabled={uploadingPanDoc}
                      onChange={(e) => void handleUploadPrivatePanDoc(e)}
                    />
                  </label>
                </div>
                {panDocInfo && (
                  <p className="text-[11px] text-emerald-300">{panDocInfo}</p>
                )}
                {panDocError && (
                  <p className="text-[11px] text-rose-300">{panDocError}</p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-700/70 bg-[#070E24] p-4 text-xs text-slate-400">
                No Owner Verification Profile saved yet. Submit all 6 setup fields to verify PAN
                with your configured PAN API provider.
              </div>
            )}
          </div>

          {/* 4. One-Time Owner Recovery Codes */}
          <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-5 text-white space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-orange-400" />
                  <span>4. Owner One-Time Recovery Codes</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Unlocked after PAN API, Mobile OTP, and Email OTP are all verified. Required as
                  an additional safeguard during Owner Smart Recovery.
                </p>
              </div>
            </div>

            {freshRecoveryCodes.length > 0 ? (
              <div className="rounded-xl border border-orange-500/40 bg-[#070E24] p-4 space-y-3">
                <p className="text-xs font-semibold text-orange-300">
                  Save these 8 single-use codes now. They are hashed on the server and cannot be
                  viewed again:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {freshRecoveryCodes.map((code) => (
                    <div
                      key={code}
                      className="rounded-lg border border-slate-700 bg-[#0A1430] px-3 py-1.5 text-center font-mono text-xs font-bold text-cyan-300"
                    >
                      {code}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyAllCodes()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 text-xs font-semibold text-cyan-300 cursor-pointer"
                  >
                    {copiedAllCodes ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedAllCodes ? 'Copied All' : 'Copy All Codes'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCodes}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 px-3 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .TXT</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-700/70 bg-[#070E24] p-3.5 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-300">
                  Unused recovery codes:{' '}
                  <strong className="font-mono text-cyan-300">
                    {profile?.activeRecoveryCodeCount || 0}
                  </strong>
                </div>
                <button
                  type="button"
                  disabled={generatingCodes || !isFullyVerified}
                  onClick={() => void handleGenerateCodes()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-45 px-3.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {generatingCodes ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {profile?.activeRecoveryCodeCount ? 'Regenerate Codes' : 'Generate 8 Codes'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recovery Audit Logs */}
      <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] text-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-700/70 flex items-center justify-between">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-cyan-400" />
            <span>Recovery Security Audit Logs</span>
          </h4>
          <span className="text-[11px] text-slate-400">Latest {auditLogs.length} events</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-700/70 bg-[#070E24] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Event</th>
                <th className="py-2.5 px-4">Operator</th>
                <th className="py-2.5 px-4">Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">
                    No recovery security audit events recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-[#0F1C3F]/60">
                    <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-cyan-300">{log.event_type}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-200">
                      {log.operator_user_id || '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          log.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-300'
                            : log.severity === 'warning'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-cyan-500/15 text-cyan-300'
                        }`}
                      >
                        {log.severity}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
