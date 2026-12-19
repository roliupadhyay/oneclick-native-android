import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import {
  changeOperatorPasswordInFirestore,
  readSavedOperatorSession,
} from '../firestoreDb';
import { logActivity } from '../utils/activityLogger';

interface ChangeOperatorPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTokenUpdated?: (nextToken: string) => void;
}

export const ChangeOperatorPasswordModal: React.FC<ChangeOperatorPasswordModalProps> = ({
  isOpen,
  onClose,
  onTokenUpdated,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const activeSession = isOpen ? readSavedOperatorSession() : null;

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setBusy(false);
      setError('');
      setSuccessMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cur = currentPassword.trim();
    const next = newPassword.trim();
    const confirm = confirmPassword.trim();

    if (!cur) {
      setError('Please enter your current password.');
      return;
    }
    if (next.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (next !== confirm) {
      setError('New Password and Confirm Password do not match.');
      return;
    }
    if (cur === next) {
      setError('New password must be different from your current password.');
      return;
    }

    setBusy(true);
    const res = await changeOperatorPasswordInFirestore({
      currentPassword: cur,
      newPassword: next,
    });
    setBusy(false);

    if (!res.ok || !res.session) {
      setError(res.error || 'Could not update password. Please try again.');
      return;
    }

    if (onTokenUpdated) {
      onTokenUpdated(res.session.token);
    }

    logActivity({
      category: 'auth',
      level: 'success',
      eventType: 'operator_password_changed',
      title: 'Operator Password Changed',
      message: `Operator (${res.session.userId}) updated their password from the Admin Portal.`,
      userRole: 'operator',
      customerUserId: res.session.userId,
      page: 'Operator Portal · Change Password',
    });

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSuccessMsg('Password updated successfully!');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Change Operator Password"
    >
      <div className="my-auto relative flex max-h-[90dvh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-[#0A1E46] via-[#122D73] to-[#1D4ED8] px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FF9A4D]">
              Admin Account Security
            </p>
            <h2 className="mt-1 font-display text-lg font-bold tracking-tight flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#FF9A4D] shrink-0" />
              <span>Change Password</span>
            </h2>
            {activeSession?.userId && (
              <p className="mt-1 text-xs text-blue-100">
                Operator ID: <strong className="font-mono text-white">{activeSession.userId}</strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close change password modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-blue-100 hover:bg-white/15 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4" autoComplete="off">
          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="modal-cur-pwd"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Current Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="modal-cur-pwd"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setError('');
                  setSuccessMsg('');
                }}
                placeholder="Enter current password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-new-pwd"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              New Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="modal-new-pwd"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setError('');
                  setSuccessMsg('');
                }}
                placeholder="Minimum 6 characters"
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-confirm-pwd"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Confirm New Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="modal-confirm-pwd"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError('');
                  setSuccessMsg('');
                }}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Update Password</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
