import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Save,
  Share2,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import {
  BillRecord,
  ComplaintRecord,
  CustomerAccount,
  WebsiteSettingsConfig,
} from '../../types/isp';
import {
  fetchOperatorDatabaseBackup,
  isSafeHttpUrl,
  saveOperatorWebsiteSettings,
  triggerFileDownload,
} from '../../utils/adminApi';
import {
  changeOperatorPasswordInFirestore,
  fetchOperatorRecoveryProfileFromFirestore,
  isValidOperatorEmail,
  updateOperatorRecoverySettingsInFirestore,
} from '../../firestoreDb';
import { AdminApkVersionCard } from './AdminApkVersionCard';

interface AdminSettingsTabProps {
  operatorToken: string;
  settings: WebsiteSettingsConfig;
  customers: CustomerAccount[];
  bills: BillRecord[];
  complaints: ComplaintRecord[];
  onSettingsSaved: (next: WebsiteSettingsConfig) => void;
  onOperatorTokenUpdated?: (nextToken: string) => void;
  isOwnerAdmin?: boolean;
  onOpenOwnerVerification?: () => void;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  operatorToken,
  settings,
  customers,
  bills,
  complaints,
  onSettingsSaved,
  onOperatorTokenUpdated,
  isOwnerAdmin = false,
  onOpenOwnerVerification,
}) => {
  const [form, setForm] = useState<WebsiteSettingsConfig>(settings);
  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Update Admin Credentials form state
  const [currentPwdInput, setCurrentPwdInput] = useState('');
  const [newAdminUserId, setNewAdminUserId] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [showCurPwd, setShowCurPwd] = useState(false);
  const [showNewAdminPwd, setShowNewAdminPwd] = useState(false);
  const [showConfirmAdminPwd, setShowConfirmAdminPwd] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credStatusMsg, setCredStatusMsg] = useState<string | null>(null);
  const [credErrorMsg, setCredErrorMsg] = useState<string | null>(null);

  // Operator Security & Credential Recovery settings state
  const [recoveryEmail, setRecoveryEmail] = useState('mr.roshanupadhyay@gmail.com');
  const [newRecoveryPin, setNewRecoveryPin] = useState('');
  const [showRecoveryPin, setShowRecoveryPin] = useState(false);
  const [displayUserIdHint, setDisplayUserIdHint] = useState('');
  const [hasRecoveryPinConfigured, setHasRecoveryPinConfigured] = useState(false);
  const [maskedRecoveryEmail, setMaskedRecoveryEmail] = useState('mr***@gmail.com');
  const [secSaving, setSecSaving] = useState(false);
  const [secStatusMsg, setSecStatusMsg] = useState<string | null>(null);
  const [secErrorMsg, setSecErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!operatorToken) return;
    void fetchOperatorRecoveryProfileFromFirestore().then((res) => {
      if (res.ok) {
        if (res.email) {
          setRecoveryEmail(res.email);
          const [local, domain] = res.email.split('@');
          setMaskedRecoveryEmail(
            local && domain ? `${local.slice(0, 2)}***@${domain}` : res.email
          );
        }
        setHasRecoveryPinConfigured(Boolean(res.hasSecurityPin));
        if (res.userId) {
          setDisplayUserIdHint(res.userId);
          setNewAdminUserId((prev) => prev || res.userId || '');
        }
      }
    });
  }, [operatorToken]);

  const updateField = (key: keyof WebsiteSettingsConfig, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!form.companyName.trim()) {
      setErrorMsg('Company name is required.');
      return;
    }
    if (!form.supportPhone.trim()) {
      setErrorMsg('Support phone number is required.');
      return;
    }
    if (form.supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supportEmail.trim())) {
      setErrorMsg('Please enter a valid support email address.');
      return;
    }

    const urlChecks: Array<[keyof WebsiteSettingsConfig, string]> = [
      ['logoUrl', 'Logo URL'],
      ['websiteUrl', 'Website URL'],
      ['facebookUrl', 'Facebook URL'],
      ['instagramUrl', 'Instagram URL'],
      ['youtubeUrl', 'YouTube URL'],
      ['twitterUrl', 'X / Twitter URL'],
      ['googleReviewUrl', 'Google Review URL'],
    ];
    for (const [key, label] of urlChecks) {
      const val = String(form[key] || '');
      if (!isSafeHttpUrl(val)) {
        setErrorMsg(`${label} must start with https:// or http:// (or leave blank).`);
        return;
      }
    }

    // Optimistic UI (0ms): apply settings immediately and sync in the background
    const snapshot = { ...form };
    onSettingsSaved(snapshot);
    setStatusMsg('Website settings saved.');
    setSaving(false);

    void saveOperatorWebsiteSettings(operatorToken, snapshot).then((res) => {
      if (res.ok && res.settings) {
        onSettingsSaved(res.settings);
      } else if (!String(operatorToken || '').startsWith('firestore-op-')) {
        setErrorMsg(res.error || 'Saved locally; background server sync failed.');
      }
    });
  };

  const handleBackup = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBackupBusy(true);
    const res = await fetchOperatorDatabaseBackup(operatorToken);
    setBackupBusy(false);

    if (!res.ok || !res.backup) {
      setErrorMsg(res.error || 'Failed to export database backup.');
      return;
    }

    const combined = {
      ...res.backup,
      localPortalSnapshot: {
        customersCount: customers.length,
        billsCount: bills.length,
        complaintsCount: complaints.length,
        customers,
        bills,
        complaints,
      },
    };
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `oneclick-isp-backup-${dateTag}.json`,
      JSON.stringify(combined, null, 2),
      'application/json;charset=utf-8'
    );
    setStatusMsg('Database backup downloaded successfully.');
  };

  const safePreviewLogo = form.logoUrl.trim() && isSafeHttpUrl(form.logoUrl) ? form.logoUrl.trim() : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight">
            Website Settings
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure ISP company identity, support contact channels, social media profiles, and database backups.
          </p>
        </div>
        <button
          type="button"
          disabled={backupBusy}
          onClick={() => void handleBackup()}
          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0A1E46] hover:bg-[#132c5e] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
        >
          {backupBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Database className="w-4 h-4 text-[#F96302]" />
          )}
          {backupBusy ? 'Exporting Backup...' : 'Backup Database (JSON)'}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      <AdminApkVersionCard operatorToken={operatorToken} theme="light" />

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        {/* Company & Branding */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building2 className="w-4 h-4 text-[#F96302]" />
            <h3 className="text-sm font-bold text-[#0A1E46]">Company Identity &amp; Logo</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Company Name
              </label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => updateField('companyName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Tagline
              </label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Logo Image URL (Optional HTTPS URL)
              </label>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                <input
                  type="url"
                  placeholder="https://example.com/logo.png"
                  value={form.logoUrl}
                  onChange={(e) => updateField('logoUrl', e.target.value)}
                  className="flex-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
                />
                {safePreviewLogo ? (
                  <img
                    src={safePreviewLogo}
                    alt="Company logo preview"
                    className="h-10 w-auto max-w-[140px] object-contain rounded border border-slate-200 bg-slate-50 px-2 py-1"
                  />
                ) : (
                  <div className="h-10 px-3 rounded border border-slate-200 bg-[#0A1E46] text-white text-xs font-bold flex items-center">
                    OneClick Default Logo
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Contact & Address */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Phone className="w-4 h-4 text-[#F96302]" />
            <h3 className="text-sm font-bold text-[#0A1E46]">Contact Details &amp; Office Address</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={form.supportPhone}
                onChange={(e) => updateField('supportPhone', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] tabular-nums focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                WhatsApp Number (with country code, e.g. 917208749934)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={form.whatsappNumber}
                onChange={(e) => updateField('whatsappNumber', e.target.value.replace(/\D/g, ''))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] tabular-nums focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                Support Email
              </label>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => updateField('supportEmail', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                Website URL
              </label>
              <input
                type="url"
                value={form.websiteUrl}
                onChange={(e) => updateField('websiteUrl', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                Business Address
              </label>
              <textarea
                rows={2}
                value={form.officeAddress}
                onChange={(e) => updateField('officeAddress', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
          </div>
        </div>

        {/* Social Media Links */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Share2 className="w-4 h-4 text-[#F96302]" />
            <h3 className="text-sm font-bold text-[#0A1E46]">Social Media &amp; Review Links</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Instagram URL
              </label>
              <input
                type="url"
                placeholder="https://www.instagram.com/..."
                value={form.instagramUrl}
                onChange={(e) => updateField('instagramUrl', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Facebook URL
              </label>
              <input
                type="url"
                placeholder="https://www.facebook.com/..."
                value={form.facebookUrl}
                onChange={(e) => updateField('facebookUrl', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                YouTube URL
              </label>
              <input
                type="url"
                placeholder="https://www.youtube.com/..."
                value={form.youtubeUrl}
                onChange={(e) => updateField('youtubeUrl', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                X / Twitter URL
              </label>
              <input
                type="url"
                placeholder="https://x.com/..."
                value={form.twitterUrl}
                onChange={(e) => updateField('twitterUrl', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Google Review URL
              </label>
              <input
                type="url"
                placeholder="https://share.google/..."
                value={form.googleReviewUrl}
                onChange={(e) => updateField('googleReviewUrl', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F96302] hover:bg-[#e05800] disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saving ? 'Saving Settings...' : 'Save Website Settings'}
          </button>
        </div>
      </form>

      {/* Update Admin Credentials Form (Current Password -> New User ID & Password) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void (async () => {
            setCredErrorMsg(null);
            setCredStatusMsg(null);

            const curPwd = currentPwdInput.trim();
            const trimmedNewUid = newAdminUserId.trim().replace(/\s+/g, '');
            const newPwd = newAdminPassword.trim();
            const confirmPwd = confirmAdminPassword.trim();

            if (!curPwd) {
              setCredErrorMsg('Please enter your current password.');
              return;
            }
            if (trimmedNewUid && !/^[A-Za-z0-9._-]{3,64}$/.test(trimmedNewUid)) {
              setCredErrorMsg(
                'Operator User ID must be 3 to 64 characters (letters, numbers, _, ., -).'
              );
              return;
            }
            if (newPwd.length < 6) {
              setCredErrorMsg('New password must be at least 6 characters long.');
              return;
            }
            if (newPwd !== confirmPwd) {
              setCredErrorMsg('New Password and Confirm Password do not match.');
              return;
            }

            setCredSaving(true);
            const res = await changeOperatorPasswordInFirestore({
              currentPassword: curPwd,
              newPassword: newPwd,
              newUserId: trimmedNewUid || undefined,
            });
            setCredSaving(false);

            if (!res.ok || !res.session) {
              setCredErrorMsg(res.error || 'Could not update password in Firestore.');
              return;
            }

            if (onOperatorTokenUpdated) {
              onOperatorTokenUpdated(res.session.token);
            }
            setDisplayUserIdHint(res.session.userId);
            setNewAdminUserId(res.session.userId);
            setCurrentPwdInput('');
            setNewAdminPassword('');
            setConfirmAdminPassword('');
            setCredStatusMsg(
              `Password updated successfully for Operator ID "${res.session.userId}"!`
            );
          })();
        }}
        className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
        autoComplete="off"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <UserCog className="w-4 h-4 text-[#F96302]" />
            <div>
              <h3 className="text-sm font-bold text-[#0A1E46]">Change Password &amp; Operator Credentials</h3>
              <p className="text-xs text-slate-500">
                Verify your current password to update your Operator Password or User ID directly in Firebase Firestore.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            Protected
          </span>
        </div>

        {credStatusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{credStatusMsg}</span>
          </div>
        )}
        {credErrorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
          >
            {credErrorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="admin-cur-pwd"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Current Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="admin-cur-pwd"
                type={showCurPwd ? 'text' : 'password'}
                value={currentPwdInput}
                onChange={(e) => {
                  setCurrentPwdInput(e.target.value);
                  setCredErrorMsg(null);
                  setCredStatusMsg(null);
                }}
                placeholder="वर्तमान पासवर्ड दर्ज करें"
                autoComplete="current-password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 font-mono text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
                required
              />
              <button
                type="button"
                onClick={() => setShowCurPwd((v) => !v)}
                aria-label={showCurPwd ? 'Hide current password' : 'Show current password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showCurPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-new-uid"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              New Operator User ID
            </label>
            <input
              id="admin-new-uid"
              type="text"
              value={newAdminUserId}
              onChange={(e) => {
                setNewAdminUserId(e.target.value);
                setCredErrorMsg(null);
                setCredStatusMsg(null);
              }}
              placeholder={displayUserIdHint || 'oneclicknet'}
              autoComplete="off"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-new-pwd"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              New Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="admin-new-pwd"
                type={showNewAdminPwd ? 'text' : 'password'}
                value={newAdminPassword}
                onChange={(e) => {
                  setNewAdminPassword(e.target.value);
                  setCredErrorMsg(null);
                  setCredStatusMsg(null);
                }}
                placeholder="नया पासवर्ड (कम से कम 4 अक्षर)"
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 font-mono text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewAdminPwd((v) => !v)}
                aria-label={showNewAdminPwd ? 'Hide new password' : 'Show new password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showNewAdminPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-confirm-pwd"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Confirm New Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="admin-confirm-pwd"
                type={showConfirmAdminPwd ? 'text' : 'password'}
                value={confirmAdminPassword}
                onChange={(e) => {
                  setConfirmAdminPassword(e.target.value);
                  setCredErrorMsg(null);
                  setCredStatusMsg(null);
                }}
                placeholder="नया पासवर्ड दोबारा दर्ज करें"
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 font-mono text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmAdminPwd((v) => !v)}
                aria-label={
                  showConfirmAdminPwd ? 'Hide confirm password' : 'Show confirm password'
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showConfirmAdminPwd ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={credSaving}
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0A1E46] hover:bg-[#132c5e] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
          >
            {credSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4 text-[#F96302]" />
            )}
            {credSaving ? 'Updating Credentials...' : 'Update Admin Credentials'}
          </button>
        </div>
      </form>

      {/* Owner Verification Setup Shortcut (Main Owner/Admin Only) */}
      {isOwnerAdmin && onOpenOwnerVerification && (
        <div className="bg-gradient-to-r from-[#0A1E46] to-[#132C5E] rounded-xl border border-cyan-500/35 p-5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#F96302]" />
              <h3 className="text-sm font-bold text-white">
                Admin Security · Owner Verification Setup
              </h3>
              <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                Owner Only
              </span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed max-w-2xl">
              Configure your 6-field Owner Verification Profile (Owner Full Name, Business Name, PAN
              Number, PAN Card Name, Registered Mobile &amp; Email) with official PAN API checking,
              Mobile &amp; Email OTP verification, and Owner Smart Recovery codes.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenOwnerVerification}
            className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-[#F96302] hover:bg-[#e05800] text-white text-xs font-bold px-4 py-2.5 shadow-lg shadow-orange-500/20 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Open Owner Verification Setup</span>
          </button>
        </div>
      )}

      {/* Operator Security & Credential Recovery Settings */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#F96302]" />
            <div>
              <h3 className="text-sm font-bold text-[#0A1E46]">
                Operator Security &amp; Credential Recovery
              </h3>
              <p className="text-xs text-slate-500">
                Configure Registered Admin Recovery Email, Master Recovery Code (PIN), and User ID hint for "Forgot ID / Password?".
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
              hasRecoveryPinConfigured
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-sky-50 text-sky-800 border border-sky-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {hasRecoveryPinConfigured ? 'Email & PIN Recovery Active' : 'Email Reset Active · PIN Optional'}
          </span>
        </div>

        {secStatusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{secStatusMsg}</span>
          </div>
        )}
        {secErrorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {secErrorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Registered Admin Recovery Email (for Email OTP)
            </label>
            <input
              type="email"
              value={recoveryEmail}
              onChange={(e) => {
                setRecoveryEmail(e.target.value);
                setSecStatusMsg(null);
                setSecErrorMsg(null);
              }}
              placeholder={`Current: ${maskedRecoveryEmail}`}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Used by Email OTP on &ldquo;Forgot ID / Password?&rdquo;.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              6-Digit Master Security PIN (Backup Recovery)
            </label>
            <div className="relative">
              <input
                type={showRecoveryPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                value={newRecoveryPin}
                onChange={(e) => {
                  setNewRecoveryPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setSecStatusMsg(null);
                  setSecErrorMsg(null);
                }}
                autoComplete="new-password"
                placeholder={
                  hasRecoveryPinConfigured ? 'Leave blank to keep existing 6-digit PIN' : 'Enter 6-digit Security PIN'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 font-mono text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
              />
              <button
                type="button"
                onClick={() => setShowRecoveryPin((v) => !v)}
                aria-label={showRecoveryPin ? 'Hide Recovery PIN' : 'Show Recovery PIN'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showRecoveryPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              6-digit backup PIN saved to Firebase Firestore (<span className="font-mono">operators.securityPin</span>).
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={secSaving}
            onClick={() => {
              void (async () => {
                setSecErrorMsg(null);
                setSecStatusMsg(null);
                const cleanEmail = recoveryEmail.trim().toLowerCase();
                if (recoveryEmail.trim() && !isValidOperatorEmail(cleanEmail)) {
                  setSecErrorMsg('Please enter a valid Admin Recovery Email address.');
                  return;
                }
                const cleanPin = newRecoveryPin.replace(/\D/g, '');
                if (newRecoveryPin.trim() && !/^\d{6}$/.test(cleanPin)) {
                  setSecErrorMsg('Master Security PIN must be exactly 6 digits.');
                  return;
                }
                setSecSaving(true);
                const res = await updateOperatorRecoverySettingsInFirestore({
                  email: cleanEmail || undefined,
                  securityPin: cleanPin || undefined,
                });
                setSecSaving(false);
                if (!res.ok) {
                  setSecErrorMsg(res.error || 'Could not save Operator security settings.');
                  return;
                }
                if (res.email) {
                  setRecoveryEmail(res.email);
                  const [local, domain] = res.email.split('@');
                  setMaskedRecoveryEmail(
                    local && domain ? `${local.slice(0, 2)}***@${domain}` : res.email
                  );
                }
                setHasRecoveryPinConfigured(Boolean(res.hasSecurityPin));
                setNewRecoveryPin('');
                setSecStatusMsg('Operator Email OTP & Master Security PIN settings saved to Firebase Firestore.');
              })();
            }}
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0A1E46] hover:bg-[#132c5e] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
          >
            {secSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Lock className="w-4 h-4 text-[#F96302]" />
            )}
            {secSaving ? 'Saving Security Settings...' : 'Save Operator Recovery Settings'}
          </button>
        </div>
      </div>
    </div>
  );
};
