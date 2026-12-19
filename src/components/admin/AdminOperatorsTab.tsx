import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  UserCog,
  UserX,
  X,
} from 'lucide-react';
import {
  deleteOperatorFromFirestore,
  fetchAllOperatorsFromFirestore,
  upsertOperatorInFirestore,
} from '../../firestoreDb';
import { sanitizeUserId, sanitizeMobile10 } from '../../utils/securitySanitizer';
import { AdminRecoveryRequestsPanel } from './AdminRecoveryRequestsPanel';
import { OwnerVerificationProfilePanel } from './OwnerVerificationProfilePanel';

interface OperatorRow {
  id?: string | number;
  user_id: string;
  mobile: string;
  email?: string;
  status?: 'active' | 'inactive';
  created_at?: string;
}

interface AdminOperatorsTabProps {
  operatorToken: string;
  isOwnerAdmin?: boolean;
}

export const AdminOperatorsTab: React.FC<AdminOperatorsTabProps> = ({
  operatorToken,
  isOwnerAdmin = true,
}) => {
  const [operators, setOperators] = useState<OperatorRow[]>([
    {
      id: 1,
      user_id: 'oneclicknet',
      mobile: '7208749934',
      email: 'mr.roshanupadhyay@gmail.com',
      status: 'active',
      created_at: new Date().toISOString(),
    },
  ]);
  const [activeSubTab, setActiveSubTab] = useState<
    'accounts' | 'recovery_requests' | 'owner_profile'
  >('accounts');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create / Edit Operator Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOperatorId, setEditingOperatorId] = useState<string | number | null>(null);
  const [userIdInput, setUserIdInput] = useState('');
  const [mobileInput, setMobileInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [statusInput, setStatusInput] = useState<'active' | 'inactive'>('active');
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<OperatorRow | null>(null);

  const loadOperators = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAllOperatorsFromFirestore();
      if (Array.isArray(res.rows) && res.rows.length > 0) {
        setOperators(
          res.rows.map((op) => ({
            id: op.id,
            user_id: op.user_id,
            mobile: op.whatsapp_mobile || '',
            email: op.email || '',
            status: op.active ? 'active' : 'inactive',
            created_at: op.updated_at || op.created_at,
          }))
        );
      }
      if (res.error) {
        setErrorMsg(res.error);
      }
    } catch {
      // keep default or local state
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadOperators();
  }, []);

  const handleGenerateOperatorId = () => {
    const rand = Math.floor(100 + Math.random() * 900);
    setUserIdInput(`operator_${rand}`);
  };

  const handleOpenCreateModal = () => {
    setEditingOperatorId(null);
    setUserIdInput('');
    setMobileInput('');
    setEmailInput('');
    setPasswordInput('');
    setStatusInput('active');
    setModalError(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (op: OperatorRow) => {
    setEditingOperatorId(op.id ?? op.user_id);
    setUserIdInput(op.user_id);
    setMobileInput(op.mobile);
    setEmailInput(op.email || '');
    setPasswordInput('');
    setStatusInput(op.status || 'active');
    setModalError(null);
    setModalOpen(true);
  };

  const handleSaveOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const cleanUid = sanitizeUserId(userIdInput, 64);
    const cleanMob = sanitizeMobile10(mobileInput);

    if (!/^[A-Za-z0-9._-]{3,64}$/.test(cleanUid)) {
      setModalError('Operator ID must be 3 to 64 alphanumeric characters (., _, -).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanMob)) {
      setModalError('Please enter a valid 10-digit mobile number starting with 6-9.');
      return;
    }

    const trimmedPassword = passwordInput.trim();
    if (editingOperatorId === null && trimmedPassword.length < 6) {
      setModalError('Initial Password must be at least 6 characters.');
      return;
    }
    if (editingOperatorId !== null && trimmedPassword.length > 0 && trimmedPassword.length < 6) {
      setModalError('New Password must be at least 6 characters.');
      return;
    }

    setModalBusy(true);
    try {
      let randomSecurityPin: string | undefined;
      if (editingOperatorId === null) {
        const pinBuf = new Uint32Array(1);
        window.crypto.getRandomValues(pinBuf);
        randomSecurityPin = String(100000 + (pinBuf[0] % 900000));
      }

      const res = await upsertOperatorInFirestore({
        id: editingOperatorId !== null ? String(editingOperatorId) : undefined,
        user_id: cleanUid,
        mobile: cleanMob,
        email: emailInput.trim().toLowerCase(),
        ...(trimmedPassword ? { password: trimmedPassword } : {}),
        active: statusInput === 'active',
        ...(randomSecurityPin ? { security_pin: randomSecurityPin } : {}),
      });

      if (!res.ok) {
        setModalError(res.error || 'Failed to save operator in Firestore.');
        setModalBusy(false);
        return;
      }

      setModalOpen(false);
      setNotice(
        editingOperatorId !== null
          ? `Operator "${cleanUid}" updated successfully.`
          : `New operator "${cleanUid}" created successfully.`
      );
      void loadOperators();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Network error while saving operator.');
    }
    setModalBusy(false);
  };

  const handleToggleStatus = async (op: OperatorRow) => {
    const nextStatus = op.status === 'inactive' ? 'active' : 'inactive';
    try {
      const res = await upsertOperatorInFirestore({
        id: op.id !== undefined ? String(op.id) : op.user_id,
        user_id: op.user_id,
        mobile: op.mobile,
        email: op.email || '',
        active: nextStatus === 'active',
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not update operator status.');
        return;
      }
      setOperators((prev) =>
        prev.map((item) => (item.user_id === op.user_id ? { ...item, status: nextStatus } : item))
      );
      setNotice(`Operator "${op.user_id}" status updated to ${nextStatus}.`);
    } catch {
      setErrorMsg('Could not update operator status.');
    }
  };

  const handleDeleteOperator = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deleteOperatorFromFirestore(
        String(deleteTarget.id || deleteTarget.user_id)
      );
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not delete operator.');
        return;
      }
      setOperators((prev) => prev.filter((item) => item.user_id !== deleteTarget.user_id));
      setNotice(`Operator "${deleteTarget.user_id}" deleted successfully.`);
      setDeleteTarget(null);
    } catch {
      setErrorMsg('Could not delete operator.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight flex items-center gap-2">
            <UserCog className="w-6 h-6 text-[#F96302]" />
            <span>Operator Accounts &amp; Access Management</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Create, edit, reset passwords, and manage status for all operator admin accounts.
          </p>
        </div>
        {activeSubTab === 'accounts' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOperators()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F96302] hover:bg-[#e05801] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-orange-500/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Operator</span>
            </button>
          </div>
        )}
      </div>

      {/* Sub-tab Switcher: Operator Accounts vs Manual Recovery Requests */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('accounts')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeSubTab === 'accounts'
              ? 'bg-[#0A1E46] text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <UserCog className="w-4 h-4" />
          <span>Operator Accounts</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('recovery_requests')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeSubTab === 'recovery_requests'
              ? 'bg-[#0A1E46] text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-[#F96302]" />
          <span>Manual Recovery Requests</span>
        </button>
        {isOwnerAdmin && (
          <button
            type="button"
            onClick={() => setActiveSubTab('owner_profile')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeSubTab === 'owner_profile'
                ? 'bg-[#0A1E46] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <KeyRound className="w-4 h-4 text-cyan-600" />
            <span>Owner Verification Setup</span>
          </button>
        )}
      </div>

      {activeSubTab === 'recovery_requests' ? (
        <AdminRecoveryRequestsPanel operatorToken={operatorToken} />
      ) : activeSubTab === 'owner_profile' && isOwnerAdmin ? (
        <OwnerVerificationProfilePanel operatorToken={operatorToken} />
      ) : (
        <>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center gap-2 shadow-sm">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Operators Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 px-4">Operator ID / User</th>
                <th className="py-3.5 px-4">Registered Mobile</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {operators.map((op) => (
                <tr key={op.user_id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold text-[#0A1E46]">
                    {op.user_id}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-700 tabular-nums">
                    +91 {op.mobile}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {op.email || '—'}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        op.status === 'inactive'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          op.status === 'inactive' ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                      />
                      <span>{op.status === 'inactive' ? 'Inactive' : 'Active'}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(op)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm transition-colors cursor-pointer"
                    >
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleStatus(op)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold shadow-sm transition-colors cursor-pointer ${
                        op.status === 'inactive'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {op.status === 'inactive' ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                      <span>{op.status === 'inactive' ? 'Activate' : 'Deactivate'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(op)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 shadow-sm transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </td>
                </tr>
              ))}
              {operators.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    No operator accounts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0A1E46] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#F96302]" />
                <span>{editingOperatorId !== null ? 'Edit Operator Account' : 'Create New Operator'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveOperator(e)} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Operator ID / Username</label>
                  {editingOperatorId === null && (
                    <button
                      type="button"
                      onClick={handleGenerateOperatorId}
                      className="text-xs font-semibold text-[#F96302] hover:underline cursor-pointer"
                    >
                      Generate ID
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={userIdInput}
                  onChange={(e) => setUserIdInput(e.target.value)}
                  placeholder="e.g. operator_john"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Mobile Number</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobileInput}
                  onChange={(e) => setMobileInput(sanitizeMobile10(e.target.value))}
                  placeholder="10-digit mobile number"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] tabular-nums focus:outline-none focus:border-[#F96302]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="operator@oneclickbroadband.in"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {editingOperatorId !== null ? 'New Password (Optional)' : 'Initial Password'}
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Minimum 6 characters"
                  minLength={6}
                  required={editingOperatorId === null}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] focus:outline-none focus:border-[#F96302]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Account Status</label>
                <select
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value as 'active' | 'inactive')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1E46] bg-white focus:outline-none focus:border-[#F96302]"
                >
                  <option value="active">Active (Can Login)</option>
                  <option value="inactive">Inactive (Suspended)</option>
                </select>
              </div>

              {modalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {modalError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0A1E46] hover:bg-[#132c5e] disabled:opacity-60 text-xs font-semibold text-white shadow-sm cursor-pointer"
                >
                  {modalBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingOperatorId !== null ? 'Save Changes' : 'Create Operator'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0A1E46]">Delete Operator Account?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to delete operator <strong className="font-mono text-slate-700">{deleteTarget.user_id}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteOperator()}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white shadow-sm cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
