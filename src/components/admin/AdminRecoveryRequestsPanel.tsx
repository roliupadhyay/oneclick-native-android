import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  RecoveryRequestRecord,
  RecoveryRequestStatus,
  SafeOperatorSummary,
} from '../../../shared/manualRecoveryCore';

interface AdminRecoveryRequestsPanelProps {
  operatorToken: string;
}

const STATUS_OPTIONS: readonly RecoveryRequestStatus[] = [
  'Pending',
  'Under Review',
  'Verified',
  'Rejected',
];

function getStatusBadgeClasses(status: RecoveryRequestStatus): string {
  switch (status) {
    case 'Pending':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'Under Review':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35';
    case 'Verified':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'Rejected':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
  }
}

export const AdminRecoveryRequestsPanel: React.FC<AdminRecoveryRequestsPanelProps> = ({
  operatorToken,
}) => {
  // Server-signed admin session token held strictly in memory (never localStorage)
  const initialSignedToken =
    operatorToken && !operatorToken.startsWith('firestore-op-') ? operatorToken : '';
  const [adminBearerToken, setAdminBearerToken] = useState(initialSignedToken);
  const [needsAdminUnlock, setNeedsAdminUnlock] = useState(!initialSignedToken);

  // Admin unlock form state
  const [unlockUserId, setUnlockUserId] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  // Recovery requests state
  const [requests, setRequests] = useState<RecoveryRequestRecord[]>([]);
  const [operators, setOperators] = useState<SafeOperatorSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | RecoveryRequestStatus>('All');

  // Review modal state
  const [selectedRequest, setSelectedRequest] = useState<RecoveryRequestRecord | null>(null);
  const [draftStatus, setDraftStatus] = useState<RecoveryRequestStatus>('Pending');
  const [draftMatchedOperatorId, setDraftMatchedOperatorId] = useState('');
  const [draftAdminNotes, setDraftAdminNotes] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');

  // Post-verification secure recovery actions state
  const [recoveredIdResult, setRecoveredIdResult] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [completingAction, setCompletingAction] = useState(false);

  const loadRequests = useCallback(
    async (tokenOverride?: string) => {
      const tokenToUse = tokenOverride ?? adminBearerToken;
      if (!tokenToUse) {
        setNeedsAdminUnlock(true);
        return;
      }

      setLoading(true);
      setLoadError('');
      try {
        const resp = await fetch('/api/admin/recovery-requests', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${tokenToUse}`,
          },
          cache: 'no-store',
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          requests?: RecoveryRequestRecord[];
          operators?: SafeOperatorSummary[];
          error?: string;
        };

        if (resp.status === 401) {
          setAdminBearerToken('');
          setNeedsAdminUnlock(true);
          setLoading(false);
          return;
        }

        if (!resp.ok || !data.ok) {
          setLoadError(data.error || 'Could not load manual recovery requests.');
          setLoading(false);
          return;
        }

        setNeedsAdminUnlock(false);
        setRequests(Array.isArray(data.requests) ? data.requests : []);
        setOperators(Array.isArray(data.operators) ? data.operators : []);
      } catch {
        setLoadError('Unable to reach recovery administration service.');
      } finally {
        setLoading(false);
      }
    },
    [adminBearerToken]
  );

  useEffect(() => {
    if (adminBearerToken) {
      void loadRequests(adminBearerToken);
    }
  }, [adminBearerToken, loadRequests]);

  const handleUnlockAdminDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    if (!unlockUserId.trim() || !unlockPassword.trim()) {
      setUnlockError('Please enter your Admin Operator ID and Password.');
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
      void loadRequests(data.adminToken);
    } catch {
      setUnlockBusy(false);
      setUnlockError('Unable to verify Admin session right now.');
    }
  };

  const openReviewModal = (req: RecoveryRequestRecord) => {
    setSelectedRequest(req);
    setDraftStatus(req.status);
    setDraftMatchedOperatorId(req.matched_operator_id || req.operator_id_submitted || '');
    setDraftAdminNotes(req.admin_notes || '');
    setReviewError('');
    setReviewNotice('');
    setRecoveredIdResult('');
    setCopiedId(false);
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSaveStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !adminBearerToken) return;
    setReviewError('');
    setReviewNotice('');

    if (draftStatus === 'Verified' && !draftMatchedOperatorId.trim()) {
      setReviewError(
        'Please select the matching Operator ID from the verified operators list before marking as Verified.'
      );
      return;
    }

    setSavingStatus(true);
    try {
      const resp = await fetch('/api/admin/recovery-requests-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({
          requestId: selectedRequest.id,
          status: draftStatus,
          matchedOperatorId: draftMatchedOperatorId.trim(),
          adminNotes: draftAdminNotes.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        request?: RecoveryRequestRecord;
        error?: string;
      };
      setSavingStatus(false);

      if (resp.status === 401) {
        setSelectedRequest(null);
        setAdminBearerToken('');
        setNeedsAdminUnlock(true);
        return;
      }

      if (!resp.ok || !data.ok || !data.request) {
        setReviewError(data.error || 'Failed to update recovery request status.');
        return;
      }

      setSelectedRequest(data.request);
      setRequests((prev) =>
        prev.map((item) => (item.id === data.request!.id ? data.request! : item))
      );
      setReviewNotice(`Request ${data.request.request_code} updated to "${data.request.status}".`);
    } catch {
      setSavingStatus(false);
      setReviewError('Network error while updating status.');
    }
  };

  const handleRecoverOperatorId = async () => {
    if (!selectedRequest || !adminBearerToken) return;
    setReviewError('');
    setReviewNotice('');
    setCompletingAction(true);

    try {
      const resp = await fetch('/api/admin/recovery-requests-complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({
          requestId: selectedRequest.id,
          action: 'recover_operator_id',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        operatorUserId?: string;
        request?: RecoveryRequestRecord;
        error?: string;
      };
      setCompletingAction(false);

      if (!resp.ok || !data.ok || !data.operatorUserId) {
        setReviewError(data.error || 'Could not complete Operator ID recovery.');
        return;
      }

      setRecoveredIdResult(data.operatorUserId);
      if (data.request) {
        setSelectedRequest(data.request);
        setRequests((prev) =>
          prev.map((item) => (item.id === data.request!.id ? data.request! : item))
        );
      }
      setReviewNotice('Verified Operator ID retrieved and logged.');
    } catch {
      setCompletingAction(false);
      setReviewError('Network error while recovering Operator ID.');
    }
  };

  const handleResetVerifiedOperatorPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !adminBearerToken) return;
    setReviewError('');
    setReviewNotice('');

    const cleanPwd = newPassword.trim();
    if (cleanPwd.length < 8) {
      setReviewError('New password must be at least 8 characters long.');
      return;
    }
    if (cleanPwd !== confirmNewPassword.trim()) {
      setReviewError('New Password and Confirm Password do not match.');
      return;
    }

    setCompletingAction(true);
    try {
      const resp = await fetch('/api/admin/recovery-requests-complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({
          requestId: selectedRequest.id,
          action: 'reset_password',
          newPassword: cleanPwd,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        operatorUserId?: string;
        request?: RecoveryRequestRecord;
        error?: string;
      };
      setCompletingAction(false);

      if (!resp.ok || !data.ok) {
        setReviewError(data.error || 'Failed to reset operator password.');
        return;
      }

      setNewPassword('');
      setConfirmNewPassword('');
      if (data.request) {
        setSelectedRequest(data.request);
        setRequests((prev) =>
          prev.map((item) => (item.id === data.request!.id ? data.request! : item))
        );
      }
      setReviewNotice(
        `New password set securely for verified operator "${data.operatorUserId || selectedRequest.matched_operator_id}".`
      );
    } catch {
      setCompletingAction(false);
      setReviewError('Network error while resetting operator password.');
    }
  };

  const handleCopyRecoveredId = async () => {
    const val = recoveredIdResult || selectedRequest?.matched_operator_id || '';
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const statusCounts = useMemo(() => {
    const counts: Record<'All' | RecoveryRequestStatus, number> = {
      All: requests.length,
      Pending: 0,
      'Under Review': 0,
      Verified: 0,
      Rejected: 0,
    };
    for (const r of requests) {
      if (r.status in counts) counts[r.status] += 1;
    }
    return counts;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'All') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  if (needsAdminUnlock) {
    return (
      <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-6 text-white shadow-xl max-w-lg mx-auto space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 border border-orange-500/35 text-orange-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Verify Admin Session</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Confirm your Admin Operator credentials to access the Manual Recovery review queue and
              perform verified account recovery actions.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleUnlockAdminDesk(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-recovery-uid"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Admin Operator ID
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                id="admin-recovery-uid"
                type="text"
                value={unlockUserId}
                onChange={(e) => {
                  setUnlockUserId(e.target.value);
                  setUnlockError('');
                }}
                placeholder="Enter your Operator ID"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-recovery-pwd"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Admin Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                id="admin-recovery-pwd"
                type={showUnlockPassword ? 'text' : 'password'}
                value={unlockPassword}
                onChange={(e) => {
                  setUnlockPassword(e.target.value);
                  setUnlockError('');
                }}
                placeholder="Enter your password"
                className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowUnlockPassword((prev) => !prev)}
                aria-label={showUnlockPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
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
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition-all cursor-pointer"
          >
            {unlockBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying Admin...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                <span>Unlock Recovery Review Desk</span>
              </>
            )}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter Bar & Refresh */}
      <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] p-4 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['All', ...STATUS_OPTIONS] as const).map((statusKey) => {
            const active = statusFilter === statusKey;
            return (
              <button
                key={statusKey}
                type="button"
                onClick={() => setStatusFilter(statusKey)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-orange-500 text-white border-orange-400 shadow-md shadow-orange-500/20'
                    : 'bg-[#070E24] text-slate-300 border-slate-700/80 hover:border-cyan-400/60 hover:text-cyan-300'
                }`}
              >
                <span>{statusKey}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                    active ? 'bg-black/20 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {statusCounts[statusKey]}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadRequests()}
          disabled={loading}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-[#070E24] hover:border-orange-400/60 px-3.5 text-xs font-semibold text-cyan-300 hover:text-orange-300 transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Requests Table */}
      <div className="rounded-2xl border border-slate-700/70 bg-[#0A1430] text-white shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-700/70 bg-[#070E24] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-4">Ref / Submitted</th>
                <th className="py-3.5 px-4">Operator &amp; Business</th>
                <th className="py-3.5 px-4">Submitted Details</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading && requests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-cyan-400" />
                    Loading manual recovery requests...
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                    No manual recovery requests match this filter.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-[#0F1C3F]/70 transition-colors">
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-bold text-cyan-300 text-xs">
                        {req.request_code}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>{new Date(req.created_at).toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-semibold text-white">{req.operator_name}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                        <Building2 className="h-3 w-3 text-cyan-400 shrink-0" />
                        <span>{req.business_name}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs text-slate-300 space-y-1">
                      {req.operator_id_submitted && (
                        <div>
                          <span className="text-slate-400">ID:</span>{' '}
                          <span className="font-mono text-white">{req.operator_id_submitted}</span>
                        </div>
                      )}
                      {req.registered_mobile && (
                        <div>
                          <span className="text-slate-400">Mobile:</span>{' '}
                          <span className="font-mono">+91 {req.registered_mobile}</span>
                        </div>
                      )}
                      {req.registered_email && (
                        <div className="truncate max-w-[200px]">
                          <span className="text-slate-400">Email:</span> {req.registered_email}
                        </div>
                      )}
                      <p className="text-[11px] text-slate-400 line-clamp-2 max-w-xs">
                        {req.recovery_reason}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getStatusBadgeClasses(req.status)}`}
                      >
                        {req.status === 'Verified' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : req.status === 'Rejected' ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        <span>{req.status}</span>
                      </span>
                      {req.matched_operator_id && (
                        <div className="text-[11px] text-emerald-300 font-mono mt-1">
                          Linked: {req.matched_operator_id}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openReviewModal(req)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Review &amp; Verify</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review & Manual Verification Modal */}
      {selectedRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Review Manual Recovery Request"
        >
          <div className="my-auto relative flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-3xl bg-[#0F1C3F] border border-slate-700/80 shadow-2xl text-white overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 pt-5 pb-4 border-b border-slate-700/70 bg-[#0A1430] flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-cyan-300">
                    {selectedRequest.request_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(selectedRequest.status)}`}
                  >
                    {selectedRequest.status}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white">
                  Manual Operator Identity Verification
                </h3>
                <p className="text-xs text-slate-400">
                  Verify operator identity offline before marking as Verified. Existing passwords are
                  never displayed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close review modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-6 space-y-5">
              {/* Submitted Details Card */}
              <div className="rounded-2xl border border-slate-700/70 bg-[#070E24] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="text-slate-400 flex items-center gap-1">
                    <User className="h-3 w-3 text-cyan-400" /> Operator Name
                  </span>
                  <p className="font-semibold text-white">{selectedRequest.operator_name}</p>
                </div>
                <div className="space-y-0.5">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Building2 className="h-3 w-3 text-cyan-400" /> Business / Company
                  </span>
                  <p className="font-semibold text-white">{selectedRequest.business_name}</p>
                </div>
                <div className="space-y-0.5">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Mail className="h-3 w-3 text-cyan-400" /> Registered Email
                  </span>
                  <p className="text-slate-200">{selectedRequest.registered_email || 'Not provided'}</p>
                </div>
                <div className="space-y-0.5">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Phone className="h-3 w-3 text-cyan-400" /> Registered Mobile
                  </span>
                  <p className="font-mono text-slate-200">
                    {selectedRequest.registered_mobile
                      ? `+91 ${selectedRequest.registered_mobile}`
                      : 'Not provided'}
                  </p>
                </div>
                <div className="space-y-0.5 sm:col-span-2">
                  <span className="text-slate-400 flex items-center gap-1">
                    <KeyRound className="h-3 w-3 text-cyan-400" /> Operator ID Submitted
                  </span>
                  <p className="font-mono text-white">
                    {selectedRequest.operator_id_submitted || 'Not provided'}
                  </p>
                </div>
                <div className="space-y-1 sm:col-span-2 pt-1 border-t border-slate-800">
                  <span className="text-slate-400 flex items-center gap-1">
                    <FileText className="h-3 w-3 text-cyan-400" /> Recovery Reason
                  </span>
                  <p className="text-slate-200 leading-relaxed">{selectedRequest.recovery_reason}</p>
                </div>
              </div>

              {/* Step 1: Status & Verification Controls */}
              <form onSubmit={(e) => void handleSaveStatusUpdate(e)} className="space-y-3.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  1. Admin Verification &amp; Status
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="review-status-select"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Request Status
                    </label>
                    <select
                      id="review-status-select"
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value as RecoveryRequestStatus)}
                      className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="review-matched-operator"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Verified Operator Account
                    </label>
                    <select
                      id="review-matched-operator"
                      value={draftMatchedOperatorId}
                      onChange={(e) => setDraftMatchedOperatorId(e.target.value)}
                      className="w-full h-11 rounded-xl bg-[#070E24] border border-slate-700/80 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    >
                      <option value="">-- Select verified operator --</option>
                      {operators.map((op) => (
                        <option key={op.userId} value={op.userId}>
                          {op.userId} ({op.maskedMobile} · {op.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="review-admin-notes"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Admin Verification Notes
                  </label>
                  <textarea
                    id="review-admin-notes"
                    rows={2}
                    maxLength={500}
                    value={draftAdminNotes}
                    onChange={(e) => setDraftAdminNotes(e.target.value)}
                    placeholder="Record how identity was verified (e.g. callback confirmed, KYC/business check passed)"
                    className="w-full rounded-xl bg-[#070E24] border border-slate-700/80 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingStatus}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 disabled:opacity-60 px-4 text-xs font-semibold text-[#070E24] transition-colors cursor-pointer"
                >
                  {savingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Save Verification Status</span>
                </button>
              </form>

              {reviewNotice && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{reviewNotice}</span>
                </div>
              )}

              {reviewError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{reviewError}</span>
                </div>
              )}

              {/* Step 2: Secure Post-Verification Recovery Actions */}
              <div className="rounded-2xl border border-slate-700/80 bg-[#0A1430] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-orange-300 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-orange-400" />
                    <span>2. Post-Verification Account Recovery</span>
                  </h4>
                  {selectedRequest.recovery_action_completed && (
                    <span className="text-[11px] text-emerald-300 font-medium">
                      {selectedRequest.recovery_action_completed}
                    </span>
                  )}
                </div>

                {selectedRequest.status !== 'Verified' ? (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-200 flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Operator ID recovery and password reset are locked until Admin identity
                      verification is completed and status is saved as <strong>Verified</strong>.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Option A: Operator ID Recovery */}
                    <div className="rounded-xl border border-slate-700/70 bg-[#070E24] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-white">
                          Secure Operator ID Recovery
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Confirm and log the verified Operator ID to share with the operator.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {recoveredIdResult ? (
                          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs">
                            <span className="font-mono font-bold text-white">
                              {recoveredIdResult}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyRecoveredId()}
                              className="text-emerald-300 hover:text-white cursor-pointer"
                              aria-label="Copy Operator ID"
                            >
                              {copiedId ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={completingAction}
                            onClick={() => void handleRecoverOperatorId()}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 text-xs font-semibold text-cyan-300 cursor-pointer"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Confirm Operator ID</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Option B: Secure Password Reset */}
                    <form
                      onSubmit={(e) => void handleResetVerifiedOperatorPassword(e)}
                      className="rounded-xl border border-slate-700/70 bg-[#070E24] p-3.5 space-y-3"
                    >
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Set New Password for{' '}
                          <span className="font-mono text-cyan-300">
                            {selectedRequest.matched_operator_id}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Existing passwords are never shown. Set a new temporary password (minimum 8
                          characters).
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="relative">
                          <input
                            type={showNewPassword ? 'text' : 'password'}
                            value={newPassword}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              setReviewError('');
                            }}
                            placeholder="New password (min 8 chars)"
                            autoComplete="new-password"
                            className="w-full h-10 rounded-lg bg-[#0A1430] border border-slate-700/80 pl-3 pr-9 text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((p) => !p)}
                            aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                          >
                            {showNewPassword ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="relative">
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            value={confirmNewPassword}
                            onChange={(e) => {
                              setConfirmNewPassword(e.target.value);
                              setReviewError('');
                            }}
                            placeholder="Confirm new password"
                            autoComplete="new-password"
                            className="w-full h-10 rounded-lg bg-[#0A1430] border border-slate-700/80 pl-3 pr-9 text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((p) => !p)}
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={completingAction || newPassword.length < 8}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 px-4 text-xs font-semibold text-white shadow-md shadow-orange-500/20 cursor-pointer"
                      >
                        {completingAction ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        <span>Reset Verified Operator Password</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
