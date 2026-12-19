import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Database,
  ExternalLink,
  KeyRound,
  Link2,
  Lock,
  PlusCircle,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Webhook,
  Wrench,
} from 'lucide-react';
import {
  CustomerAccount,
  CustomerPaymentRecord,
  PaytmIntegrationSettingsStatus,
} from '../../types/isp';
import { PAYTM_LINK_CATALOG } from '../../data/paytmCatalog';
import {
  createOperatorPaytmLink,
  fetchOperatorPaytmSettings,
  fetchPaytmLinkTransactionsViaApi,
  PaytmCreateOfficialLinkResponse,
  reconcilePaytmManualEntry,
  reconcilePaytmOrderViaApi,
  saveOperatorPaytmSettings,
  testOperatorPaytmConnection,
  PaytmTestConnectionResponse,
} from '../../utils/paytmAdminApi';

interface AdminPaytmSettingsTabProps {
  operatorAuthToken: string | null;
  customers: CustomerAccount[];
  onOpenPaytmLinks: () => void;
  onReconciled: () => void;
  onNotify: (msg: string) => void;
}

type ReconcileSubTab = 'manual' | 'create_link' | 'fetch_link' | 'order_status';

export const AdminPaytmSettingsTab: React.FC<AdminPaytmSettingsTabProps> = ({
  operatorAuthToken,
  customers,
  onOpenPaytmLinks,
  onReconciled,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<PaytmIntegrationSettingsStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Connectivity probe & env snippet copy
  const [testingApi, setTestingApi] = useState(false);
  const [testResult, setTestResult] = useState<PaytmTestConnectionResponse | null>(null);
  const [copiedEnvSnippet, setCopiedEnvSnippet] = useState(false);

  // Optional Paytm Link ID mappings (non-sensitive)
  const [showLinkIdMapper, setShowLinkIdMapper] = useState(false);
  const [linkIdDrafts, setLinkIdDrafts] = useState<Record<string, string>>({});
  const [savingLinkIds, setSavingLinkIds] = useState(false);

  // Webhook URL copy
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Reconciliation & API Operations Hub tabs
  const [reconcileTab, setReconcileTab] = useState<ReconcileSubTab>('manual');

  // Official Paytm Link Creation API state
  const [createCustomerId, setCreateCustomerId] = useState('');
  const [createCustomerName, setCreateCustomerName] = useState('');
  const [createCustomerMobile, setCreateCustomerMobile] = useState('');
  const [createSlotKey, setCreateSlotKey] = useState('');
  const [createPlanName, setCreatePlanName] = useState('');
  const [createAmount, setCreateAmount] = useState('');
  const [createExpiryHours, setCreateExpiryHours] = useState('24');
  const [creatingLink, setCreatingLink] = useState(false);
  const [createdLinkRes, setCreatedLinkRes] = useState<PaytmCreateOfficialLinkResponse | null>(null);
  const [copiedGeneratedLink, setCopiedGeneratedLink] = useState(false);

  // Manual Reconciliation state (always available)
  const [manualCustomerId, setManualCustomerId] = useState('');
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualCustomerMobile, setManualCustomerMobile] = useState('');
  const [manualSlotKey, setManualSlotKey] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualStatus, setManualStatus] = useState<
    'TXN_SUCCESS' | 'PENDING' | 'TXN_FAILURE' | 'TXN_CANCELLED'
  >('TXN_SUCCESS');
  const [manualOrderId, setManualOrderId] = useState('');
  const [manualTxnId, setManualTxnId] = useState('');
  const [manualBankTxnId, setManualBankTxnId] = useState('');
  const [manualUtr, setManualUtr] = useState('');
  const [manualUtrUnavailable, setManualUtrUnavailable] = useState(false);
  const [manualLinkId, setManualLinkId] = useState('');
  const [manualPayMode, setManualPayMode] = useState('UPI');
  const [manualBankName, setManualBankName] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [manualVerifiedChecked, setManualVerifiedChecked] = useState(false);
  const [submittingManual, setSubmittingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch Link Transactions API state
  const [fetchLinkId, setFetchLinkId] = useState('');
  const [fetchSlotHint, setFetchSlotHint] = useState('');
  const [fetchingLinkTxns, setFetchingLinkTxns] = useState(false);
  const [fetchResult, setFetchResult] = useState<{
    ok: boolean;
    message: string;
    fetchedCount?: number;
    createdCount?: number;
    updatedCount?: number;
    duplicateSkippedCount?: number;
    records?: CustomerPaymentRecord[];
  } | null>(null);

  // Order Status API state
  const [orderStatusId, setOrderStatusId] = useState('');
  const [orderStatusCustomerId, setOrderStatusCustomerId] = useState('');
  const [orderStatusSlotHint, setOrderStatusSlotHint] = useState('');
  const [orderStatusAmount, setOrderStatusAmount] = useState('');
  const [checkingOrder, setCheckingOrder] = useState(false);
  const [orderStatusResult, setOrderStatusResult] = useState<{
    ok: boolean;
    message: string;
    record?: CustomerPaymentRecord;
  } | null>(null);

  const loadSettings = useCallback(async () => {
    if (!operatorAuthToken) {
      setLoading(false);
      setLoadError('Operator authentication token is required.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    const res = await fetchOperatorPaytmSettings(operatorAuthToken);
    if (res.ok && res.settings) {
      setSettings(res.settings);
      setLinkIdDrafts(res.settings.linkIds || {});
    } else {
      setLoadError(res.error || 'Could not load Paytm integration settings.');
    }
    setLoading(false);
  }, [operatorAuthToken]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const mappedLinkIdEntries = useMemo(() => {
    if (!settings?.linkIds) return [];
    return Object.entries(settings.linkIds).filter(([, val]) => Boolean(val && val.trim()));
  }, [settings?.linkIds]);

  const handleCopyWebhookUrl = async () => {
    if (!settings?.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(settings.webhookUrl);
      setCopiedWebhook(true);
      onNotify('Paytm Webhook URL copied to clipboard.');
      setTimeout(() => setCopiedWebhook(false), 2200);
    } catch {
      onNotify('Select and copy the Webhook URL manually.');
    }
  };

  const handleCopyEnvSnippet = async () => {
    const webhookVal = settings?.webhookUrl || 'https://your-domain.com/api/paytm/webhook';
    const snippet = [
      'PAYTM_ENV=staging',
      'PAYTM_WEBSITE=WEBSTAGING',
      'PAYTM_MID=<YOUR_STAGING_MERCHANT_ID>',
      'PAYTM_MERCHANT_KEY=<YOUR_16_24_OR_32_CHAR_STAGING_MERCHANT_KEY>',
      `PAYTM_WEBHOOK_URL=${webhookVal}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedEnvSnippet(true);
      onNotify('Staging .env template copied to clipboard.');
      setTimeout(() => setCopiedEnvSnippet(false), 2200);
    } catch {
      onNotify('Copy the environment variables template manually.');
    }
  };

  const handleTestConnection = async () => {
    if (!operatorAuthToken) return;
    setTestingApi(true);
    setTestResult(null);
    const res = await testOperatorPaytmConnection(operatorAuthToken);
    setTestingApi(false);
    setTestResult(res);
    if (res.ok) {
      void loadSettings();
    }
  };

  const handleSelectCreateCustomer = (custId: string) => {
    setCreateCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setCreateCustomerName(found.name);
      setCreateCustomerMobile(found.mobile);
    }
  };

  const handleSelectCreateSlot = (slotKey: string) => {
    setCreateSlotKey(slotKey);
    const item = PAYTM_LINK_CATALOG.find((c) => c.key === slotKey);
    if (item) {
      setCreatePlanName(item.label);
      if (item.amount !== null) {
        setCreateAmount(String(item.amount));
      }
    }
  };

  const handleCreateOfficialLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorAuthToken) return;
    const amt = Number(createAmount);
    if (!Number.isFinite(amt) || amt < 1) {
      setCreatedLinkRes({ ok: false, error: 'Enter a valid amount in ₹.' });
      return;
    }
    const cust = customers.find((c) => c.id === createCustomerId);
    setCreatingLink(true);
    setCreatedLinkRes(null);
    const res = await createOperatorPaytmLink(operatorAuthToken, {
      amount: amt,
      planName: createPlanName.trim() || undefined,
      linkSlotHint: createSlotKey || undefined,
      customerId: cust?.id,
      customerUserId: cust?.userId,
      customerName: createCustomerName.trim() || cust?.name || undefined,
      customerMobile: createCustomerMobile.trim() || cust?.mobile || undefined,
      expiryHours: Number(createExpiryHours) || 24,
    });
    setCreatingLink(false);
    setCreatedLinkRes(res);
    if (res.ok) {
      onNotify('Official Paytm Payment Link created via server API.');
    }
  };

  const handleSaveLinkIdMappings = async () => {
    if (!operatorAuthToken) return;
    setSavingLinkIds(true);
    const res = await saveOperatorPaytmSettings(operatorAuthToken, { linkIds: linkIdDrafts });
    setSavingLinkIds(false);
    if (res.ok && res.settings) {
      setSettings(res.settings);
      setLinkIdDrafts(res.settings.linkIds || {});
      onNotify('Paytm Link ID mappings saved.');
    } else {
      onNotify(res.error || 'Failed to save Link ID mappings.');
    }
  };

  const handleSelectManualCustomer = (custId: string) => {
    setManualCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setManualCustomerName(found.name);
      setManualCustomerMobile(found.mobile);
    }
  };

  const handleSelectManualSlot = (slotKey: string) => {
    setManualSlotKey(slotKey);
    const item = PAYTM_LINK_CATALOG.find((c) => c.key === slotKey);
    if (item && item.amount !== null) {
      setManualAmount(String(item.amount));
    }
    if (settings?.linkIds?.[slotKey]) {
      setManualLinkId(settings.linkIds[slotKey]);
    }
  };

  const handleManualReconcileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorAuthToken) return;
    setManualFeedback(null);

    if (!manualVerifiedChecked) {
      setManualFeedback({
        type: 'error',
        text: 'Please tick the verification confirmation box after verifying in Paytm Business Dashboard.',
      });
      return;
    }

    const amt = Number(manualAmount);
    if (!Number.isFinite(amt) || amt < 1) {
      setManualFeedback({ type: 'error', text: 'Enter a valid payment amount in ₹.' });
      return;
    }

    const selectedCustomer = customers.find((c) => c.id === manualCustomerId);
    setSubmittingManual(true);
    const res = await reconcilePaytmManualEntry(operatorAuthToken, {
      verifiedInPaytmDashboard: manualVerifiedChecked,
      amount: amt,
      paytmStatus: manualStatus,
      orderId: manualOrderId.trim() || undefined,
      txnId: manualTxnId.trim() || undefined,
      bankTxnId: manualBankTxnId.trim() || undefined,
      utrNumber: manualUtrUnavailable ? undefined : manualUtr.trim() || undefined,
      utrNotAvailable: manualUtrUnavailable,
      linkId: manualLinkId.trim() || undefined,
      linkSlotHint: manualSlotKey || undefined,
      paymentMode: manualPayMode,
      bankName: manualBankName.trim() || undefined,
      customerId: selectedCustomer?.id || undefined,
      customerUserId: selectedCustomer?.userId || undefined,
      customerName: manualCustomerName.trim() || selectedCustomer?.name || undefined,
      customerMobile: manualCustomerMobile.trim() || selectedCustomer?.mobile || undefined,
      notes: manualNotes.trim() || undefined,
    });
    setSubmittingManual(false);

    if (res.ok) {
      setManualFeedback({
        type: 'success',
        text: res.message || 'Transaction reconciled into Live Payment History.',
      });
      setManualOrderId('');
      setManualTxnId('');
      setManualBankTxnId('');
      setManualUtr('');
      setManualNotes('');
      setManualVerifiedChecked(false);
      onReconciled();
      onNotify(
        res.action === 'duplicate_skipped'
          ? 'Duplicate Paytm transaction blocked (already verified).'
          : 'Paytm transaction reconciled into Payment History.'
      );
    } else {
      setManualFeedback({
        type: 'error',
        text: res.error || 'Could not save manual reconciliation.',
      });
    }
  };

  const handleFetchLinkTxns = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorAuthToken || !fetchLinkId.trim()) return;
    setFetchingLinkTxns(true);
    setFetchResult(null);
    const res = await fetchPaytmLinkTransactionsViaApi(operatorAuthToken, {
      linkId: fetchLinkId.trim(),
      linkSlotHint: fetchSlotHint || undefined,
    });
    setFetchingLinkTxns(false);
    setFetchResult({
      ok: res.ok,
      message: res.message || res.error || 'Sync completed.',
      fetchedCount: res.fetchedCount,
      createdCount: res.createdCount,
      updatedCount: res.updatedCount,
      duplicateSkippedCount: res.duplicateSkippedCount,
      records: res.records,
    });
    if (res.ok) {
      onReconciled();
      void loadSettings();
      onNotify(res.message || 'Paytm Link transactions synced.');
    }
  };

  const handleCheckOrderStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorAuthToken || !orderStatusId.trim()) return;
    setCheckingOrder(true);
    setOrderStatusResult(null);
    const cust = customers.find((c) => c.id === orderStatusCustomerId);
    const res = await reconcilePaytmOrderViaApi(operatorAuthToken, {
      orderId: orderStatusId.trim(),
      expectedAmount: orderStatusAmount ? Number(orderStatusAmount) : undefined,
      linkSlotHint: orderStatusSlotHint || undefined,
      customerId: cust?.id,
      customerUserId: cust?.userId,
      customerName: cust?.name,
      customerMobile: cust?.mobile,
    });
    setCheckingOrder(false);
    setOrderStatusResult({
      ok: res.ok,
      message: res.message || res.error || 'Order status checked.',
      record: res.record,
    });
    if (res.ok) {
      onReconciled();
      void loadSettings();
      onNotify(res.message || 'Paytm order reconciled.');
    }
  };

  if (loading && !settings) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <RefreshCw className="w-6 h-6 text-[#F96302] animate-spin mx-auto mb-2" />
        <p className="text-sm font-semibold text-[#0A1E46]">Loading Paytm Payment Integration Settings...</p>
      </div>
    );
  }

  const apiReady = Boolean(settings?.capabilities?.serverChecksumReady);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="bg-gradient-to-r from-[#0A1E46] to-[#13326E] rounded-2xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300 mb-1.5">
              <ShieldCheck className="w-4 h-4" />
              OneClick Internet — Existing Paytm Links Integration
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Paytm Payment Integration Settings
            </h2>
            <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
              Preserves your existing Paytm Detailed Payment Links while adding encrypted server-side API
              configuration, signed Payment Link Status Webhooks, Fetch Transaction API reconciliation, and
              separate TXNID / BANKTXNID / UTR tracking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenPaytmLinks}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F96302] hover:bg-orange-600 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              Manage Existing Paytm Links
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void loadSettings()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold border border-white/15 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-rose-800 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Could not load integration status</p>
            <p className="text-xs mt-0.5">{loadError}</p>
          </div>
        </div>
      )}

      {/* 4 Top Capability Cards */}
      {settings && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Existing Payment Links</span>
              <Link2 className="w-4 h-4 text-[#F96302]" />
            </div>
            <p className="text-2xl font-extrabold text-[#0A1E46]">
              {settings.configuredLinksCount} / {settings.totalLinkSlots}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              {settings.configuredLinksCount > 0
                ? 'Active on Plans, Renew & Booking'
                : 'Map your existing Paytm link URLs'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Merchant API Keys</span>
              <KeyRound className={`w-4 h-4 ${apiReady ? 'text-emerald-600' : 'text-amber-600'}`} />
            </div>
            <p className={`text-lg font-extrabold ${apiReady ? 'text-emerald-700' : 'text-amber-700'}`}>
              {apiReady ? `Configured (${settings.env.toUpperCase()})` : 'Not Configured Yet'}
            </p>
            <p className="text-xs text-slate-600 mt-1 truncate">
              {apiReady
                ? `MID: ${settings.midMasked} • Key: ${settings.merchantKeyLast4}`
                : 'Manual UTR & Reconcile remain active'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Webhooks & Fetch API</span>
              <Webhook className={`w-4 h-4 ${apiReady ? 'text-emerald-600' : 'text-slate-400'}`} />
            </div>
            <p className={`text-lg font-extrabold ${apiReady ? 'text-[#0A1E46]' : 'text-slate-600'}`}>
              {apiReady ? 'Signature Ready' : 'Waiting for API Keys'}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              {settings.recentWebhookEvents.length} webhook event(s) logged
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Manual Reconciliation</span>
              <Wrench className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-lg font-extrabold text-emerald-700">Always Active</p>
            <p className="text-xs text-slate-600 mt-1">
              Separate TXNID, BANKTXNID &amp; UTR
            </p>
          </div>
        </div>
      )}

      {/* Admin Setup Checklist */}
      {settings && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-extrabold text-[#0A1E46]">Admin Setup Checklist &amp; Account Readiness</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live status of what is ready now versus what requires Paytm Business Dashboard Developer credentials.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold w-fit ${
                apiReady
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {apiReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Server API Verification Ready
                </>
              ) : (
                <>
                  <AlertCircle className="w-3.5 h-3.5" /> Manual Mode Active (No API Credentials Yet)
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {settings.checklist.map((item) => {
              const badgeStyles =
                item.status === 'ready'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : item.status === 'action_required'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200';
              const badgeText =
                item.status === 'ready'
                  ? 'Ready'
                  : item.status === 'action_required'
                    ? 'Needs Paytm Setup'
                    : 'Optional';
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#0A1E46] leading-snug">{item.title}</p>
                    <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyles}`}>
                      {badgeText}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Strict Server Environment Variables & Staging-First Readiness */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0A1E46] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#F96302]" />
                  Server Environment Configuration (Env-Only)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Paytm Merchant ID &amp; Merchant Key are read strictly from server environment variables (
                  <code className="font-mono">process.env</code>) and are never entered, returned, or stored in the
                  browser.
                </p>
              </div>
              {settings && (
                <span
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                    settings.env === 'production'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}
                >
                  {settings.env}
                </span>
              )}
            </div>

            {/* Staging-First Guidance Banner */}
            {settings && (
              <div
                className={`rounded-xl p-3.5 text-xs border ${
                  settings.env === 'staging'
                    ? 'bg-blue-50 border-blue-200 text-blue-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                <p className="font-extrabold flex items-center justify-between gap-2">
                  <span>
                    {settings.env === 'staging'
                      ? 'Staging Mode Active (Test Before Production)'
                      : 'Production Mode Active'}
                  </span>
                  <span className="font-mono text-[10px] opacity-80">{settings.apiBaseUrl}</span>
                </p>
                <p className="mt-1 leading-relaxed">
                  {settings.env === 'staging'
                    ? settings.stagingTestedAtIso
                      ? `Staging API connectivity verified (${new Date(settings.stagingTestedAtIso).toLocaleString('en-IN')}). Complete end-to-end Staging link creation, webhook & plan activation tests before switching PAYTM_ENV=production.`
                      : 'Recommended: Configure Paytm Staging MID & Key first, run Test API Readiness, and verify Staging webhook + plan activation before setting PAYTM_ENV=production.'
                    : 'Live Paytm Production gateway is active. Incoming webhooks verify signature AND double-confirm final status via Paytm Verification API before activating plans.'}
                </p>
              </div>
            )}

            {/* Required Server Environment Variables Table */}
            {settings?.requiredEnvVars && (
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                {settings.requiredEnvVars.map((envVar) => (
                  <div
                    key={envVar.name}
                    className="px-3.5 py-2.5 bg-slate-50/60 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#0A1E46] truncate">{envVar.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{envVar.purpose}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          envVar.configured
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : envVar.required
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {envVar.configured ? envVar.currentDisplay || 'Configured' : envVar.required ? 'Missing' : envVar.currentDisplay || 'Default'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Missing Requirements Exact Callout */}
            {settings && settings.missingRequirements && settings.missingRequirements.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 space-y-2 text-xs text-amber-950">
                <p className="font-extrabold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  Exact Missing Server Configuration
                </p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                  {settings.missingRequirements.map((reqText, idx) => (
                    <li key={idx}>{reqText}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Staging .env Copy Block + Test Readiness */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={testingApi}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A1E46] hover:bg-[#13326E] text-white text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60"
              >
                <Server className={`w-4 h-4 ${testingApi ? 'animate-pulse' : ''}`} />
                {testingApi ? 'Testing Paytm API...' : 'Test Paytm API Readiness'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyEnvSnippet()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#F96302] border border-orange-200 text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                <Terminal className="w-4 h-4" />
                {copiedEnvSnippet ? 'Copied .env Template!' : 'Copy Staging .env Vars'}
              </button>
            </div>

            {testResult && (
              <div
                className={`rounded-xl p-3.5 text-xs border ${
                  testResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  )}
                  {testResult.ok
                    ? `Paytm ${testResult.env.toUpperCase()} API Reachable & Signature Valid`
                    : 'API Readiness Check'}
                </p>
                <p className="mt-1 leading-relaxed">{testResult.message}</p>
              </div>
            )}
          </div>

          {/* Webhook Endpoint Info Card */}
          {settings && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0A1E46] flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-[#F96302]" />
                  Paytm Payment Link Status Webhook URL
                </h3>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  POST Only
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Paste this URL in <strong>Paytm Business Dashboard &rarr; Developer Settings &rarr; Webhook URL</strong>{' '}
                (Payment Link / Transaction Status). Supports both JSON Payment Link Webhooks (<code className="font-mono">head.signature</code>)
                and form callbacks (<code className="font-mono">CHECKSUMHASH</code>).
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-mono text-[#0A1E46] break-all">
                  {settings.webhookUrl}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyWebhookUrl()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0A1E46] hover:bg-[#13326E] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  {copiedWebhook ? 'Copied!' : 'Copy URL'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Incoming webhooks with invalid signatures or mismatched MIDs are automatically rejected and logged
                below. Verified webhooks update Live Payment History automatically without duplicating entries.
              </p>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Payment Reconciliation Hub */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#0A1E46] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#F96302]" />
                Payment Reconciliation Hub
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sync missing webhook transactions via Paytm API or record verified Paytm Dashboard payments manually.
              </p>
            </div>
          </div>

          {/* 4 Sub-Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-100 p-1.5 rounded-xl">
            <button
              type="button"
              onClick={() => setReconcileTab('manual')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                reconcileTab === 'manual'
                  ? 'bg-[#0A1E46] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0A1E46]'
              }`}
            >
              Manual Reconcile
            </button>
            <button
              type="button"
              onClick={() => setReconcileTab('create_link')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                reconcileTab === 'create_link'
                  ? 'bg-[#0A1E46] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0A1E46]'
              }`}
            >
              Create Link (API)
            </button>
            <button
              type="button"
              onClick={() => setReconcileTab('fetch_link')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                reconcileTab === 'fetch_link'
                  ? 'bg-[#0A1E46] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0A1E46]'
              }`}
            >
              Fetch Link Txns
            </button>
            <button
              type="button"
              onClick={() => setReconcileTab('order_status')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                reconcileTab === 'order_status'
                  ? 'bg-[#0A1E46] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0A1E46]'
              }`}
            >
              Order Status API
            </button>
          </div>

          {/* TAB: OFFICIAL PAYTM LINK CREATION API */}
          {reconcileTab === 'create_link' && (
            <div className="space-y-4">
              {!apiReady && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    Server Environment Variables Required (PAYTM_MID &amp; PAYTM_MERCHANT_KEY)
                  </p>
                  <p className="leading-relaxed">
                    Configure <code className="font-mono">PAYTM_MID</code> and{' '}
                    <code className="font-mono">PAYTM_MERCHANT_KEY</code> on the server (test in Staging first) to
                    generate official fixed-amount Paytm Payment Links via <code className="font-mono">/link/create</code>.
                  </p>
                </div>
              )}

              <form onSubmit={(e) => void handleCreateOfficialLink(e)} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Select Customer (Optional)
                    </label>
                    <select
                      value={createCustomerId}
                      onChange={(e) => handleSelectCreateCustomer(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900"
                    >
                      <option value="">-- Select Subscriber --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.userId} • {c.mobile})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Plan Preset (Optional)
                    </label>
                    <select
                      value={createSlotKey}
                      onChange={(e) => handleSelectCreateSlot(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900"
                    >
                      <option value="">-- Choose Plan or Enter Custom Amount --</option>
                      {PAYTM_LINK_CATALOG.map((slot) => (
                        <option key={slot.key} value={slot.key}>
                          {slot.label}{' '}
                          {slot.amount ? `(₹${slot.amount.toLocaleString('en-IN')})` : '(Variable)'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name</label>
                    <input
                      type="text"
                      value={createCustomerName}
                      onChange={(e) => setCreateCustomerName(e.target.value)}
                      placeholder="Subscriber full name"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Customer Mobile</label>
                    <input
                      type="tel"
                      value={createCustomerMobile}
                      onChange={(e) => setCreateCustomerMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Amount (₹) *</label>
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      required
                      value={createAmount}
                      onChange={(e) => setCreateAmount(e.target.value)}
                      placeholder="e.g. 650"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Link Expiry (Hours)
                    </label>
                    <select
                      value={createExpiryHours}
                      onChange={(e) => setCreateExpiryHours(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="24">24 Hours</option>
                      <option value="48">48 Hours</option>
                      <option value="72">3 Days (72 Hours)</option>
                      <option value="168">7 Days</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!apiReady || creatingLink}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F96302] hover:bg-orange-600 text-white text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <PlusCircle className="w-4 h-4" />
                  {creatingLink ? 'Creating Official Paytm Link...' : 'Generate Official Paytm Payment Link'}
                </button>
              </form>

              {createdLinkRes && (
                <div
                  className={`rounded-xl p-4 text-xs border space-y-2.5 ${
                    createdLinkRes.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <p className="font-bold">{createdLinkRes.message || createdLinkRes.error}</p>
                  {createdLinkRes.ok && createdLinkRes.shortUrl && (
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="flex-1 bg-white border border-emerald-200 rounded-lg px-3 py-2 font-mono text-xs break-all text-[#0A1E46]">
                          {createdLinkRes.shortUrl}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(createdLinkRes.shortUrl || '').catch(() => {});
                            setCopiedGeneratedLink(true);
                            setTimeout(() => setCopiedGeneratedLink(false), 1800);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A1E46] text-white font-bold cursor-pointer shrink-0"
                        >
                          <ClipboardCopy className="w-3.5 h-3.5" />
                          {copiedGeneratedLink ? 'Copied!' : 'Copy Link'}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                        <div>Link ID: {createdLinkRes.linkId || '—'}</div>
                        <div>Order ID: {createdLinkRes.orderId || '—'}</div>
                        <div>Mode: {(createdLinkRes.env || 'staging').toUpperCase()}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: MANUAL RECONCILIATION */}
          {reconcileTab === 'manual' && (
            <form onSubmit={handleManualReconcileSubmit} className="space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                Use this whenever a webhook event was missed or your Paytm account does not have Developer API
                keys enabled yet. Saves <strong>TXNID</strong>, <strong>BANKTXNID</strong>, and{' '}
                <strong>UTR</strong> in separate fields and blocks duplicate records automatically.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Match Customer Account (Optional Quick-Pick)
                  </label>
                  <select
                    value={manualCustomerId}
                    onChange={(e) => handleSelectManualCustomer(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  >
                    <option value="">-- Select Existing Subscriber or Enter Below --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.userId} • {c.mobile})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Plan / Paytm Payment Link Slot
                  </label>
                  <select
                    value={manualSlotKey}
                    onChange={(e) => handleSelectManualSlot(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  >
                    <option value="">-- Auto-match by Amount / Link ID --</option>
                    {PAYTM_LINK_CATALOG.map((slot) => (
                      <option key={slot.key} value={slot.key}>
                        {slot.label} {slot.amount ? `(₹${slot.amount.toLocaleString('en-IN')})` : '(Variable)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={manualCustomerName}
                    onChange={(e) => setManualCustomerName(e.target.value)}
                    placeholder="Subscriber full name"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Customer Mobile</label>
                  <input
                    type="tel"
                    value={manualCustomerMobile}
                    onChange={(e) => setManualCustomerMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Amount Paid (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    placeholder="e.g. 650"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Paytm Status *</label>
                  <select
                    value={manualStatus}
                    onChange={(e) =>
                      setManualStatus(
                        e.target.value as 'TXN_SUCCESS' | 'PENDING' | 'TXN_FAILURE' | 'TXN_CANCELLED'
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  >
                    <option value="TXN_SUCCESS">TXN_SUCCESS (Verified Paid)</option>
                    <option value="PENDING">PENDING (Awaiting Confirmation)</option>
                    <option value="TXN_FAILURE">TXN_FAILURE (Failed)</option>
                    <option value="TXN_CANCELLED">TXN_CANCELLED (Cancelled)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={manualPayMode}
                    onChange={(e) => setManualPayMode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Paytm Wallet">Paytm Wallet</option>
                    <option value="Debit Card">Debit Card</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Net Banking">Net Banking</option>
                    <option value="Paytm Link">Paytm Link</option>
                  </select>
                </div>
              </div>

              {/* Separate Paytm Reference Fields */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <p className="text-xs font-extrabold text-[#0A1E46] uppercase tracking-wide">
                  Separate Paytm Transaction Identifiers
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Paytm TXNID</label>
                    <input
                      type="text"
                      value={manualTxnId}
                      onChange={(e) => setManualTxnId(e.target.value)}
                      placeholder="e.g. 20261210111212800110168..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Bank TXNID (BANKTXNID)</label>
                    <input
                      type="text"
                      value={manualBankTxnId}
                      onChange={(e) => setManualBankTxnId(e.target.value)}
                      placeholder="Bank transaction reference from Paytm"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Paytm Order ID (ORDERID)</label>
                    <input
                      type="text"
                      value={manualOrderId}
                      onChange={(e) => setManualOrderId(e.target.value)}
                      placeholder="Order ID from Paytm or OneClick"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-bold text-slate-700">UTR / RRN Number</label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={manualUtrUnavailable}
                          onChange={(e) => {
                            setManualUtrUnavailable(e.target.checked);
                            if (e.target.checked) setManualUtr('');
                          }}
                          className="rounded border-slate-300 text-[#F96302] focus:ring-[#F96302]"
                        />
                        UTR Not Available
                      </label>
                    </div>
                    <input
                      type="text"
                      disabled={manualUtrUnavailable}
                      value={manualUtrUnavailable ? '' : manualUtr}
                      onChange={(e) => setManualUtr(e.target.value)}
                      placeholder={
                        manualUtrUnavailable
                          ? 'Will save cleanly as "UTR Not Available"'
                          : '12-digit UPI UTR (leave blank if unavailable)'
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Paytm Link ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={manualLinkId}
                      onChange={(e) => setManualLinkId(e.target.value)}
                      placeholder="Link ID from Paytm Payment Links"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Bank Name / Admin Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={manualBankName || manualNotes}
                      onChange={(e) => {
                        setManualBankName(e.target.value);
                        setManualNotes(e.target.value);
                      }}
                      placeholder="e.g. SBI / HDFC or verification note"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Mandatory Dashboard Verification Confirmation */}
              <label className="flex items-start gap-2.5 rounded-xl border border-orange-200 bg-orange-50/70 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualVerifiedChecked}
                  onChange={(e) => setManualVerifiedChecked(e.target.checked)}
                  className="mt-0.5 rounded border-orange-300 text-[#F96302] focus:ring-[#F96302]"
                />
                <span className="text-xs font-semibold text-[#0A1E46] leading-relaxed">
                  I have verified this exact transaction status, amount, and reference ID directly inside my
                  Paytm Business Dashboard before reconciling it into Admin Payment History.
                </span>
              </label>

              {manualFeedback && (
                <div
                  className={`rounded-xl p-3 text-xs font-medium flex items-start gap-2 ${
                    manualFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {manualFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{manualFeedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submittingManual}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F96302] hover:bg-orange-600 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submittingManual ? 'Reconciling Transaction...' : 'Reconcile & Save to Payment History'}
              </button>
            </form>
          )}

          {/* TAB 2: FETCH TRANSACTION API */}
          {reconcileTab === 'fetch_link' && (
            <div className="space-y-4">
              {!apiReady && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    Paytm API Credentials Required for Fetch Transaction API
                  </p>
                  <p className="leading-relaxed">
                    Set server environment variables <code className="font-mono">PAYTM_MID</code> and{' '}
                    <code className="font-mono">PAYTM_MERCHANT_KEY</code> (starting in Staging) to fetch Payment Link
                    transactions directly from Paytm. Until then, use the{' '}
                    <button
                      type="button"
                      onClick={() => setReconcileTab('manual')}
                      className="underline font-bold text-[#0A1E46] cursor-pointer"
                    >
                      Manual Reconcile
                    </button>{' '}
                    tab.
                  </p>
                </div>
              )}

              <form onSubmit={handleFetchLinkTxns} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Paytm Payment Link ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={fetchLinkId}
                      onChange={(e) => setFetchLinkId(e.target.value)}
                      placeholder="Paste Paytm Link ID (from Paytm Business)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F96302]/30 focus:border-[#F96302]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Link Plan Mapping Hint (Optional)
                    </label>
                    <select
                      value={fetchSlotHint}
                      onChange={(e) => {
                        setFetchSlotHint(e.target.value);
                        const mapped = settings?.linkIds?.[e.target.value];
                        if (mapped) setFetchLinkId(mapped);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900"
                    >
                      <option value="">-- Auto-detect by Link ID / Amount --</option>
                      {PAYTM_LINK_CATALOG.map((slot) => (
                        <option key={slot.key} value={slot.key}>
                          {slot.label}
                          {settings?.linkIds?.[slot.key] ? ` [ID: ${settings.linkIds[slot.key]}]` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {mappedLinkIdEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {mappedLinkIdEntries.map(([slotKey, mappedId]) => {
                      const slot = PAYTM_LINK_CATALOG.find((c) => c.key === slotKey);
                      return (
                        <button
                          key={slotKey}
                          type="button"
                          onClick={() => {
                            setFetchLinkId(mappedId);
                            setFetchSlotHint(slotKey);
                          }}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-[#0A1E46] border border-slate-200 cursor-pointer"
                        >
                          {slot?.label || slotKey}: <span className="font-mono">{mappedId}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!apiReady || fetchingLinkTxns}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1E46] hover:bg-[#13326E] text-white text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${fetchingLinkTxns ? 'animate-spin' : ''}`} />
                  {fetchingLinkTxns ? 'Fetching from Paytm API...' : 'Fetch & Reconcile Link Transactions'}
                </button>
              </form>

              {fetchResult && (
                <div
                  className={`rounded-xl p-4 text-xs border space-y-2 ${
                    fetchResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <p className="font-bold">{fetchResult.message}</p>
                  {fetchResult.ok && (
                    <div className="flex flex-wrap gap-3 text-[11px] font-semibold">
                      <span>Fetched: {fetchResult.fetchedCount ?? 0}</span>
                      <span>New Added: {fetchResult.createdCount ?? 0}</span>
                      <span>Updated: {fetchResult.updatedCount ?? 0}</span>
                      <span>Duplicates Skipped: {fetchResult.duplicateSkippedCount ?? 0}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CHECK ORDER STATUS API */}
          {reconcileTab === 'order_status' && (
            <div className="space-y-4">
              {!apiReady && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                  <p className="font-bold">Paytm API Credentials Required</p>
                  <p className="mt-1">
                    Configure server environment variables <code className="font-mono">PAYTM_MID</code> &amp;{' '}
                    <code className="font-mono">PAYTM_MERCHANT_KEY</code> to query Paytm&apos;s{' '}
                    <code className="font-mono">/v3/order/status</code> API directly.
                  </p>
                </div>
              )}

              <form onSubmit={handleCheckOrderStatus} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Paytm Order ID *</label>
                    <input
                      type="text"
                      required
                      value={orderStatusId}
                      onChange={(e) => setOrderStatusId(e.target.value)}
                      placeholder="e.g. OCPTM-XXXX or Paytm Order ID"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Expected Amount ₹ (Optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      value={orderStatusAmount}
                      onChange={(e) => setOrderStatusAmount(e.target.value)}
                      placeholder="Optional exact amount check"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Customer Match Hint (Optional)
                    </label>
                    <select
                      value={orderStatusCustomerId}
                      onChange={(e) => setOrderStatusCustomerId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900"
                    >
                      <option value="">-- Auto-match from Session / Mobile --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.userId} • {c.mobile})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Plan Slot Hint (Optional)
                    </label>
                    <select
                      value={orderStatusSlotHint}
                      onChange={(e) => setOrderStatusSlotHint(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900"
                    >
                      <option value="">-- Auto-match by Amount --</option>
                      {PAYTM_LINK_CATALOG.map((slot) => (
                        <option key={slot.key} value={slot.key}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!apiReady || checkingOrder}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1E46] hover:bg-[#13326E] text-white text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <Search className="w-4 h-4" />
                  {checkingOrder ? 'Verifying with Paytm...' : 'Verify & Reconcile Order'}
                </button>
              </form>

              {orderStatusResult && (
                <div
                  className={`rounded-xl p-4 text-xs border space-y-2 ${
                    orderStatusResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <p className="font-bold">{orderStatusResult.message}</p>
                  {orderStatusResult.record && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                      <div>TXNID: {orderStatusResult.record.paytmTxnId || '—'}</div>
                      <div>BANKTXNID: {orderStatusResult.record.bankTxnId || '—'}</div>
                      <div>
                        UTR:{' '}
                        {orderStatusResult.record.utrAvailable && orderStatusResult.record.utrNumber
                          ? orderStatusResult.record.utrNumber
                          : 'UTR Not Available'}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Optional Paytm Link ID Mapping (Preserves Existing Payment URLs) */}
      {settings && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowLinkIdMapper((prev) => !prev)}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
          >
            <div>
              <h3 className="text-sm font-extrabold text-[#0A1E46]">
                Optional: Map Paytm Link IDs for Automatic Plan Matching ({mappedLinkIdEntries.length} mapped)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Does NOT replace your existing Paytm Payment Link URLs. Adding each link&apos;s Paytm Link ID lets
                Webhooks and Fetch Transaction API match plans automatically.
              </p>
            </div>
            {showLinkIdMapper ? (
              <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
            )}
          </button>

          {showLinkIdMapper && (
            <div className="border-t border-slate-200 p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {PAYTM_LINK_CATALOG.map((slot) => {
                  const hasUrl = Boolean(settings.links?.[slot.key]);
                  return (
                    <div key={slot.key} className="rounded-xl border border-slate-200 p-3 bg-slate-50/50 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0A1E46]">{slot.label}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            hasUrl ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {hasUrl ? 'URL Set' : 'No URL'}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={linkIdDrafts[slot.key] || ''}
                        onChange={(e) =>
                          setLinkIdDrafts((prev) => ({ ...prev, [slot.key]: e.target.value }))
                        }
                        placeholder="Optional Paytm Link ID"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenPaytmLinks}
                  className="text-xs font-bold text-[#F96302] hover:underline cursor-pointer"
                >
                  Edit Existing Paytm Detailed Payment Link URLs &rarr;
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveLinkIdMappings()}
                  disabled={savingLinkIds}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A1E46] hover:bg-[#13326E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingLinkIds ? 'Saving...' : 'Save Paytm Link ID Mappings'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Paytm Webhook Events Audit Table */}
      {settings && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#0A1E46]">Recent Paytm Webhook Events</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live server-side audit of incoming Paytm Payment Link webhooks, signature verification, and separate
                TXNID / BANKTXNID / UTR capture.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500">
              {settings.recentWebhookEvents.length} recent event(s)
            </span>
          </div>

          {settings.recentWebhookEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              No Paytm webhook events received yet. Once your Webhook URL is configured in Paytm Business Dashboard,
              every incoming callback will appear here automatically.
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {settings.recentWebhookEvents.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0A1E46]">{ev.receivedAtIst}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ev.signatureVerified
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {ev.signatureVerified ? 'Signature Verified' : 'Rejected'}
                      </span>
                    </div>
                    <p className="text-slate-700 font-semibold">{ev.message}</p>
                    <div className="grid grid-cols-1 gap-1 font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2">
                      <div>ORDERID: {ev.orderId || '—'}</div>
                      <div>TXNID: {ev.txnId || '—'}</div>
                      <div>BANKTXNID: {ev.bankTxnId || '—'}</div>
                      <div>
                        UTR:{' '}
                        {ev.utrAvailable && ev.utrNumber ? (
                          <span className="text-emerald-700 font-bold">{ev.utrNumber}</span>
                        ) : (
                          <span className="text-amber-700 font-semibold">UTR Not Available</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 pr-3">Time (IST)</th>
                      <th className="py-2.5 pr-3">Signature &amp; Outcome</th>
                      <th className="py-2.5 pr-3">TXNID / BANKTXNID / UTR</th>
                      <th className="py-2.5 pr-3">Customer &amp; Plan</th>
                      <th className="py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {settings.recentWebhookEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-3 whitespace-nowrap text-slate-600">
                          <div className="font-semibold text-[#0A1E46]">{ev.receivedAtIst}</div>
                          <div className="text-[10px] uppercase text-slate-400">{ev.format}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ev.signatureVerified
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {ev.signatureVerified ? 'Sig OK' : 'Sig Invalid'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              {ev.outcome}
                            </span>
                            {ev.apiDoubleVerified && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                API Double-Verified
                              </span>
                            )}
                            {ev.planActivated && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Plan Activated
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1 max-w-xs">{ev.message}</p>
                        </td>
                        <td className="py-3 pr-3 font-mono text-[11px] space-y-0.5">
                          <div>
                            <span className="text-slate-400">TXNID:</span> {ev.txnId || '—'}
                          </div>
                          <div>
                            <span className="text-slate-400">BANK:</span> {ev.bankTxnId || '—'}
                          </div>
                          <div>
                            <span className="text-slate-400">UTR:</span>{' '}
                            {ev.utrAvailable && ev.utrNumber ? (
                              <span className="text-emerald-700 font-bold">{ev.utrNumber}</span>
                            ) : (
                              <span className="text-amber-700 font-semibold">UTR Not Available</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-[#0A1E46]">
                            {ev.matchedCustomerName || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500">{ev.planName || '—'}</div>
                        </td>
                        <td className="py-3 text-right font-extrabold text-[#0A1E46] whitespace-nowrap">
                          {ev.amount ? `₹${ev.amount.toLocaleString('en-IN')}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
