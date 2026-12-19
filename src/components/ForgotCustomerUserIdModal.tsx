import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { COMPANY_INFO } from '../data/ispData';
import { CustomerAccount } from '../types/isp';
import {
  CustomerRecoveryMatch,
  isValidEmailAddress,
  isValidIndianMobile10,
  lookupCustomersByEmail,
  lookupCustomersByMobileAndName,
  normalizeEmailInput,
  normalizeIndianMobile10,
  normalizePersonName,
  updateCustomerPasswordInline,
} from '../utils/accountRecovery';
import { logActivity } from '../utils/activityLogger';
import {
  sanitizeEmail,
  sanitizeMobile10,
  sanitizePersonName,
} from '../utils/securitySanitizer';

interface ForgotCustomerUserIdModalProps {
  isOpen: boolean;
  initialMobile?: string;
  customers: CustomerAccount[];
  onClose: () => void;
  onUseRecoveredUserId: (userId: string, mobile: string, newPassword?: string) => void;
}

type VerifyTab = 'email' | 'mobile_name';

export const ForgotCustomerUserIdModal: React.FC<ForgotCustomerUserIdModalProps> = ({
  isOpen,
  initialMobile = '',
  customers,
  onClose,
  onUseRecoveredUserId,
}) => {
  const [activeTab, setActiveTab] = useState<VerifyTab>('email');

  // Option A: Verify via Email
  const [emailInput, setEmailInput] = useState('');
  const [emailSearched, setEmailSearched] = useState(false);
  const [emailMatches, setEmailMatches] = useState<CustomerRecoveryMatch[]>([]);

  // Option B: Verify via Mobile Number + Registered Full Name
  const [mobileInput, setMobileInput] = useState('');
  const [fullNameInput, setFullNameInput] = useState('');
  const [mobileSearched, setMobileSearched] = useState(false);
  const [mobileMatches, setMobileMatches] = useState<CustomerRecoveryMatch[]>([]);

  // Inline Set New Password state (shown immediately after verification)
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [pwdUpdateBusy, setPwdUpdateBusy] = useState(false);
  const [pwdUpdateError, setPwdUpdateError] = useState('');
  const [pwdUpdateSuccess, setPwdUpdateSuccess] = useState<{
    userId: string;
    mobile: string;
    newPassword: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedUserId, setCopiedUserId] = useState('');

  useEffect(() => {
    if (isOpen) {
      const cleanedMob = normalizeIndianMobile10(initialMobile);
      setActiveTab(isValidIndianMobile10(cleanedMob) ? 'mobile_name' : 'email');
      setEmailInput('');
      setEmailSearched(false);
      setEmailMatches([]);
      setMobileInput(isValidIndianMobile10(cleanedMob) ? cleanedMob : '');
      setFullNameInput('');
      setMobileSearched(false);
      setMobileMatches([]);
      setSelectedUserId('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setShowNewPwd(false);
      setShowConfirmPwd(false);
      setPwdUpdateBusy(false);
      setPwdUpdateError('');
      setPwdUpdateSuccess(null);
      setBusy(false);
      setError('');
      setCopiedUserId('');
    }
  }, [isOpen, initialMobile]);

  if (!isOpen) return null;

  const resetInlinePasswordState = (firstMatchUserId = '') => {
    setSelectedUserId(firstMatchUserId);
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    setPwdUpdateError('');
    setPwdUpdateSuccess(null);
  };

  const handleLookupByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanedEmail = normalizeEmailInput(sanitizeEmail(emailInput));
    if (!isValidEmailAddress(cleanedEmail)) {
      setError('कृपया अपना सही रजिस्टर्ड ईमेल पता (Email ID) दर्ज करें।');
      return;
    }

    setBusy(true);
    try {
      const res = await lookupCustomersByEmail({
        email: cleanedEmail,
        localCustomers: customers,
      });
      setEmailMatches(res.matches);
      setEmailSearched(true);
      resetInlinePasswordState(res.matches[0]?.userId || '');
      logActivity({
        category: 'auth',
        level: res.matches.length > 0 ? 'success' : 'warning',
        eventType: 'customer_forgot_email_lookup',
        title:
          res.matches.length > 0
            ? `Email Recovery Found (${res.matches[0].userId})`
            : 'Email Recovery: No Match Found',
        message:
          res.matches.length > 0
            ? `Customer looked up account via Email and matched ${res.matches.length} account(s).`
            : 'Customer searched Email recovery with no registered match.',
        userRole: 'customer',
        customerUserId: res.matches[0]?.userId,
        customerName: res.matches[0]?.name,
        page: 'Forgot User ID / Password',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLookupByMobileAndName = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanedMob = normalizeIndianMobile10(sanitizeMobile10(mobileInput));
    const cleanedName = sanitizePersonName(fullNameInput, 100);

    if (!isValidIndianMobile10(cleanedMob)) {
      setError('कृपया अपना सही 10-अंकों का रजिस्टर्ड मोबाइल नंबर दर्ज करें।');
      return;
    }
    if (normalizePersonName(cleanedName).length < 2) {
      setError('कृपया अपना रजिस्टर्ड पूरा नाम (Full Name) दर्ज करें।');
      return;
    }

    setBusy(true);
    try {
      const res = await lookupCustomersByMobileAndName({
        mobile10: cleanedMob,
        fullName: cleanedName,
        localCustomers: customers,
      });
      setMobileMatches(res.matches);
      setMobileSearched(true);
      resetInlinePasswordState(res.matches[0]?.userId || '');

      logActivity({
        category: 'auth',
        level: res.matches.length > 0 ? 'success' : 'warning',
        eventType: 'customer_forgot_mobile_name_lookup',
        title:
          res.matches.length > 0
            ? `Mobile+Name Recovery Found (${res.matches[0].userId})`
            : `Mobile+Name Recovery No Match (+91 ******${cleanedMob.slice(-4)})`,
        message:
          res.matches.length > 0
            ? `Customer verified Mobile (+91 ******${cleanedMob.slice(-4)}) & Full Name.`
            : `Mobile (+91 ******${cleanedMob.slice(-4)}) and Name did not match customer records.`,
        userRole: 'customer',
        customerMobile: cleanedMob,
        customerUserId: res.matches[0]?.userId,
        customerName: res.matches[0]?.name,
        page: 'Forgot User ID / Password',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleInlinePasswordResetSubmit = async (
    e: React.FormEvent,
    matches: CustomerRecoveryMatch[],
    verificationMethod: 'email' | 'mobile_name'
  ) => {
    e.preventDefault();
    setPwdUpdateError('');

    const activeMatch =
      matches.find((m) => m.userId === selectedUserId) || matches[0];
    if (!activeMatch) {
      setPwdUpdateError('कृपया पहले अपनी Customer User ID चुनें।');
      return;
    }
    const cleanNewPwd = newPasswordInput.trim();
    const cleanConfirmPwd = confirmPasswordInput.trim();
    if (cleanNewPwd.length < 4) {
      setPwdUpdateError('नया पासवर्ड कम से कम 4 अक्षरों का होना चाहिए।');
      return;
    }
    if (cleanNewPwd !== cleanConfirmPwd) {
      setPwdUpdateError('दोनों पासवर्ड (New Password और Confirm New Password) मेल नहीं खा रहे हैं।');
      return;
    }

    setPwdUpdateBusy(true);
    const res = await updateCustomerPasswordInline({
      userId: activeMatch.userId,
      customerId: activeMatch.id,
      name: activeMatch.name,
      mobile: activeMatch.mobile || normalizeIndianMobile10(mobileInput),
      email:
        activeMatch.email ||
        (verificationMethod === 'email' ? normalizeEmailInput(emailInput) : undefined),
      fullName: activeMatch.name || fullNameInput.trim(),
      planName: activeMatch.planName,
      verificationMethod,
      newPassword: cleanNewPwd,
    });
    setPwdUpdateBusy(false);

    if (!res.ok) {
      setPwdUpdateError(res.error || 'पासवर्ड अपडेट करने में समस्या आई। कृपया पुनः प्रयास करें।');
      return;
    }

    const resolvedMob = activeMatch.mobile || normalizeIndianMobile10(mobileInput);
    // Immediately fill User ID & new Password into the Customer Login box
    onUseRecoveredUserId(activeMatch.userId, resolvedMob, cleanNewPwd);

    setPwdUpdateSuccess({
      userId: activeMatch.userId,
      mobile: resolvedMob,
      newPassword: cleanNewPwd,
    });

    logActivity({
      category: 'auth',
      level: 'success',
      eventType: 'customer_inline_password_updated',
      title: `Customer Password Updated (${activeMatch.userId})`,
      message: `Customer ${activeMatch.userId} set a new password directly on website.`,
      userRole: 'customer',
      customerId: activeMatch.id,
      customerUserId: activeMatch.userId,
      customerName: activeMatch.name,
      customerMobile: resolvedMob || undefined,
      page: 'Forgot User ID / Password',
    });
  };

  const handleCopyUserId = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUserId(uid);
      window.setTimeout(() => setCopiedUserId(''), 2200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const renderMatchesAndPasswordReset = (
    matches: CustomerRecoveryMatch[],
    verificationMethod: 'email' | 'mobile_name'
  ) => {
    const activeMatch =
      matches.find((m) => m.userId === selectedUserId) || matches[0];

    return (
      <div className="space-y-4">
        {/* Verified Customer User ID Cards */}
        <div className="space-y-2.5">
          {matches.map((match) => {
            const isSelected = activeMatch?.userId === match.userId;
            return (
              <div
                key={match.userId}
                onClick={() => setSelectedUserId(match.userId)}
                className={`rounded-2xl border-2 p-3.5 space-y-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#0A1E46]/35 bg-gradient-to-br from-slate-50 to-blue-50/60'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      ग्राहक का नाम (Customer Name)
                    </p>
                    <p className="mt-0.5 text-sm sm:text-base font-bold text-[#0A1E46] flex items-center gap-1.5">
                      <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{match.name}</span>
                    </p>
                  </div>
                  {match.planName && (
                    <span className="rounded-md bg-[#0A1E46] px-2 py-0.5 text-[10px] font-semibold text-white shrink-0">
                      {match.planName}
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-blue-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      आपकी Customer User ID
                    </p>
                    <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-[#0A1E46] break-all">
                      {match.userId}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyUserId(match.userId);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-xs font-semibold text-[#0A1E46] cursor-pointer"
                    >
                      {copiedUserId === match.userId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUseRecoveredUserId(match.userId, match.mobile);
                        onClose();
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#0A1E46] hover:bg-[#13337D] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                    >
                      <span>Auto-Fill</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Inline Set New Password Screen (Shown immediately after verification) */}
        {pwdUpdateSuccess ? (
          <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-extrabold text-emerald-950">
                  आपका नया पासवर्ड सफलतापूर्वक अपडेट हो गया है!
                </p>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  आपकी User ID (<strong className="font-mono">{pwdUpdateSuccess.userId}</strong>) और नया
                  पासवर्ड लॉगिन बॉक्स में अपने आप भर दिए गए हैं।
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-md bg-white border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800">
                <Check className="h-3 w-3 text-emerald-600" />
                नया पासवर्ड सुरक्षित रूप से सेव हो गया
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onUseRecoveredUserId(
                  pwdUpdateSuccess.userId,
                  pwdUpdateSuccess.mobile,
                  pwdUpdateSuccess.newPassword
                );
                onClose();
              }}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>Proceed to Login (लॉगिन करें)</span>
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleInlinePasswordResetSubmit(e, matches, verificationMethod)}
            className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#F96302]" />
                <h4 className="text-xs sm:text-sm font-bold text-[#0A1E46]">
                  नया पासवर्ड सेट करें (Reset Password)
                </h4>
              </div>
              {activeMatch && (
                <span className="font-mono text-[11px] font-bold text-[#0D63C9]">
                  {activeMatch.userId}
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="cust-set-new-pwd"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Set New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="cust-set-new-pwd"
                  type={showNewPwd ? 'text' : 'password'}
                  required
                  value={newPasswordInput}
                  onChange={(e) => {
                    setNewPasswordInput(e.target.value);
                    setPwdUpdateError('');
                  }}
                  placeholder="नया पासवर्ड (कम से कम 4 अक्षर)"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((v) => !v)}
                  aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="cust-confirm-new-pwd"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="cust-confirm-new-pwd"
                  type={showConfirmPwd ? 'text' : 'password'}
                  required
                  value={confirmPasswordInput}
                  onChange={(e) => {
                    setConfirmPasswordInput(e.target.value);
                    setPwdUpdateError('');
                  }}
                  placeholder="नया पासवर्ड दोबारा डालें"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd((v) => !v)}
                  aria-label={showConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {pwdUpdateError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{pwdUpdateError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={pwdUpdateBusy}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              {pwdUpdateBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>पासवर्ड अपडेट हो रहा है...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>Update Password &amp; Login</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Forgot Customer User ID and Password"
    >
      <div className="my-auto relative flex max-h-[90dvh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0A1E46] via-[#122D73] to-[#1D4ED8] px-4 sm:px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF9A4D]">
              OneClick Customer Account Recovery
            </p>
            <h3 className="mt-1 font-display text-lg font-bold tracking-tight flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#FF9A4D] shrink-0" />
              <span>Forgot User ID / Password?</span>
            </h3>
            <p className="mt-0.5 text-xs text-blue-100">
              Email या Mobile + Name से वेरिफाई करके सीधे वेबसाइट पर अपनी User ID देखें और नया पासवर्ड सेट करें।
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Forgot User ID dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-blue-100 hover:bg-white/15 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Dual Verification Tab Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('email');
                setError('');
                setPwdUpdateError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'email'
                  ? 'bg-[#0A1E46] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Verify via Email</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('mobile_name');
                setError('');
                setPwdUpdateError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'mobile_name'
                  ? 'bg-[#0A1E46] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Verify via Mobile Number</span>
            </button>
          </div>

          {/* TAB A: VERIFY VIA EMAIL */}
          {activeTab === 'email' && (
            <div className="space-y-4">
              {!emailSearched ? (
                <form onSubmit={handleLookupByEmail} className="space-y-4">
                  <div>
                    <label
                      htmlFor="forgot-uid-email"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      रजिस्टर्ड Email ID (Gmail / Email Address)
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F96302]" />
                      <input
                        id="forgot-uid-email"
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          setError('');
                        }}
                        placeholder="example@gmail.com"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D63C9] focus:outline-none"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      वेरिफाई होते ही आपकी User ID दिखेगी और आप यहीं नया पासवर्ड सेट कर सकेंगे।
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-60 px-4 py-2 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>खोज रहे हैं...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Verify Email &amp; Reset Password</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {emailMatches.length > 0 ? (
                    <>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          Email वेरिफाई हो गई ({normalizeEmailInput(emailInput)})! अब नीचे नया पासवर्ड सेट करें।
                        </span>
                      </div>
                      {renderMatchesAndPasswordReset(emailMatches, 'email')}
                    </>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                          <p className="text-xs sm:text-sm font-semibold text-rose-900 leading-relaxed">
                            यह ईमेल ID ({normalizeEmailInput(emailInput)}) हमारे ग्राहक रिकॉर्ड में नहीं मिली।
                            कृपया Mobile Number + Full Name विकल्प आज़माएँ।
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEmailSearched(false);
                        resetInlinePasswordState();
                      }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>दूसरा Email डालें</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('mobile_name')}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#0A1E46] hover:bg-blue-100 cursor-pointer"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Mobile से खोजें</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB B: VERIFY VIA MOBILE NUMBER + FULL NAME (NO SMS OTP / NO BILLING ERROR) */}
          {activeTab === 'mobile_name' && (
            <div className="space-y-4">
              {!mobileSearched ? (
                <form onSubmit={handleLookupByMobileAndName} className="space-y-4">
                  <div>
                    <label
                      htmlFor="forgot-uid-mobile"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      रजिस्टर्ड मोबाइल नंबर (+91)
                    </label>
                    <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden focus-within:border-[#0D63C9] focus-within:ring-2 focus-within:ring-[#0D63C9]/15">
                      <span className="inline-flex items-center gap-1 bg-slate-100 border-r border-slate-200 px-3 py-2.5 font-mono text-xs sm:text-sm font-bold text-[#0A1E46] select-none">
                        <Phone className="h-3.5 w-3.5 text-[#F96302]" />
                        +91
                      </span>
                      <input
                        id="forgot-uid-mobile"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={mobileInput}
                        onChange={(e) => {
                          setMobileInput(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setError('');
                        }}
                        placeholder="10-digit mobile number"
                        className="w-full px-3 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="forgot-uid-fullname"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      रजिस्टर्ड पूरा नाम (Full Name)
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F96302]" />
                      <input
                        id="forgot-uid-fullname"
                        type="text"
                        required
                        value={fullNameInput}
                        onChange={(e) => {
                          setFullNameInput(e.target.value);
                          setError('');
                        }}
                        placeholder="जैसा आपके अकाउंट में दर्ज है"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D63C9] focus:outline-none"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      बिना किसी SMS OTP के मोबाइल नंबर व नाम वेरिफाई करके तुरंत User ID देखें व नया पासवर्ड सेट करें।
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-60 px-4 py-2 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>वेरिफाई हो रहा है...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Verify &amp; Reset Password</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {mobileMatches.length > 0 ? (
                    <>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          सत्यापन सफल (+91 {normalizeIndianMobile10(mobileInput)})! अब नीचे नया पासवर्ड सेट करें।
                        </span>
                      </div>
                      {renderMatchesAndPasswordReset(mobileMatches, 'mobile_name')}
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                          <p className="text-sm font-semibold text-rose-900 leading-relaxed">
                            यह मोबाइल नंबर और नाम हमारे सिस्टम के रिकॉर्ड से मेल नहीं खाए, कृपया सही विवरण जांचें या सपोर्ट से संपर्क करें।
                          </p>
                        </div>
                        <p className="pl-7 text-xs text-rose-800">
                          Support Helpline:{' '}
                          <a
                            href={`tel:${COMPANY_INFO.supportPhone.replace(/\s+/g, '')}`}
                            className="font-mono font-bold underline"
                          >
                            {COMPANY_INFO.supportPhone}
                          </a>
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSearched(false);
                        setError('');
                        resetInlinePasswordState();
                      }}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>दोबारा जाँचें</span>
                    </button>
                    <a
                      href={COMPANY_INFO.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl bg-[#0A1E46] hover:bg-[#13337D] px-4 py-2 text-xs font-bold text-white"
                    >
                      Contact Support
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
