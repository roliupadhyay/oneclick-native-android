import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  Loader2,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  User,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { COMPANY_INFO, formatPlanDurationLabel } from '../../data/ispData';
import {
  CustomerAccount,
  ExtraBillPaymentMode,
  ExtraBillPaymentStatus,
  ExtraChargeItem,
  ExtraCustomerBillPayload,
  ExtraCustomerBillRecord,
} from '../../types/isp';
import {
  buildExtraBillWhatsAppShareUrl,
  calculatePlanExpiryYmd,
  cancelOperatorExtraBill,
  computeExtraBillAmounts,
  createOperatorExtraBill,
  downloadExtraCustomerBillPdf,
  EXTRA_BILL_PAYMENT_MODES,
  EXTRA_CHARGE_CATEGORIES,
  ExtraBillPrintableInput,
  fetchOperatorExtraBills,
  findManualBillPlanPreset,
  formatExtraBillDate,
  generateNextExtraBillNumberClient,
  MANUAL_BILL_PLAN_PRESET_GROUPS,
  numberToIndianWords,
  printExtraCustomerBill,
  shareExtraCustomerBill,
  updateOperatorExtraBill,
} from '../../utils/extraBillsApi';
import { formatINR, formatSpeedLabel } from '../../utils/invoiceDownload';
import { OneClickLogo } from '../OneClickLogo';

interface AdminExtraBillTabProps {
  operatorToken: string;
  /** Strictly read-only subscriber list for optional quick-fill reference. Never mutated. */
  customers: CustomerAccount[];
  onCountChange?: (activeCount: number) => void;
}

interface ExtraBillFormState {
  billNumber: string;
  billDate: string;
  activationDate: string;
  customerName: string;
  customerRefId: string;
  mobileNumber: string;
  fullAddress: string;
  selectedPlanOption: string;
  planNameRef: string;
  internetSpeedRef: string;
  planDurationRef: string;
  planExpiryDate: string;
  items: ExtraChargeItem[];
  discount: string;
  paymentStatus: ExtraBillPaymentStatus;
  paymentMode: ExtraBillPaymentMode;
  amountPaid: string;
  paymentRefNumber: string;
  adminNotes: string;
}

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeDefaultChargeItem(seed?: number): ExtraChargeItem {
  return {
    id: `item-${Date.now()}-${seed ?? Math.floor(Math.random() * 10000)}`,
    category: EXTRA_CHARGE_CATEGORIES[1] || EXTRA_CHARGE_CATEGORIES[0],
    description: '',
    quantity: 1,
    rate: 0,
    amount: 0,
  };
}

function buildEmptyForm(suggestedBillNumber: string): ExtraBillFormState {
  const today = getTodayYmd();
  return {
    billNumber: suggestedBillNumber || '',
    billDate: today,
    activationDate: today,
    customerName: '',
    customerRefId: '',
    mobileNumber: '',
    fullAddress: '',
    selectedPlanOption: 'custom',
    planNameRef: '',
    internetSpeedRef: '',
    planDurationRef: '',
    planExpiryDate: '',
    items: [makeDefaultChargeItem(1)],
    discount: '0',
    paymentStatus: 'unpaid',
    paymentMode: 'Cash',
    amountPaid: '0',
    paymentRefNumber: '',
    adminNotes: '',
  };
}

function renderStatusBadge(status: ExtraBillPaymentStatus, recordStatus?: 'active' | 'cancelled') {
  if (recordStatus === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
        <Ban className="h-3.5 w-3.5 text-slate-500" />
        Cancelled
      </span>
    );
  }
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        Paid
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-800">
        <CreditCard className="h-3.5 w-3.5 text-[#F96302]" />
        Partial
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">
      <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
      Unpaid
    </span>
  );
}

export const AdminExtraBillTab: React.FC<AdminExtraBillTabProps> = ({
  operatorToken,
  customers,
  onCountChange,
}) => {
  const [bills, setBills] = useState<ExtraCustomerBillRecord[]>([]);
  const [nextBillNumber, setNextBillNumber] = useState<string>('');
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [form, setForm] = useState<ExtraBillFormState>(() => buildEmptyForm(''));
  const [selectedCustomerLookupId, setSelectedCustomerLookupId] = useState<string>('');

  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // History filter states
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    'all' | 'paid' | 'partial' | 'unpaid' | 'cancelled'
  >('all');
  const [historyFromDate, setHistoryFromDate] = useState<string>('');
  const [historyToDate, setHistoryToDate] = useState<string>('');

  // Preview modal & Cancel confirmation dialog states
  const [previewStatement, setPreviewStatement] = useState<ExtraBillPrintableInput | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ExtraCustomerBillRecord | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelling, setCancelling] = useState<boolean>(false);

  const formTopRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
  }, []);

  const loadBills = useCallback(
    async (options?: { preserveBillNumber?: boolean }) => {
      if (!operatorToken) {
        setLoadingList(false);
        return;
      }
      setLoadingList(true);
      const res = await fetchOperatorExtraBills(operatorToken);
      setLoadingList(false);
      if (!res.ok) {
        showToast('error', res.error || 'Could not load extra customer bills.');
        return;
      }
      setBills(res.bills);
      setNextBillNumber(res.nextBillNumber);
      const activeCount = res.bills.filter((b) => b.recordStatus !== 'cancelled').length;
      onCountChange?.(activeCount);
      if (!options?.preserveBillNumber) {
        setForm((prev) =>
          prev.billNumber ? prev : { ...prev, billNumber: res.nextBillNumber || prev.billNumber }
        );
      }
    },
    [operatorToken, onCountChange, showToast]
  );

  useEffect(() => {
    void loadBills();
  }, [loadBills]);

  // Derived real-time bill amounts for form & live preview
  const computed = useMemo(() => {
    const discountNum = parseFloat(form.discount) || 0;
    const paidNum = parseFloat(form.amountPaid) || 0;
    return computeExtraBillAmounts(form.items, discountNum, form.paymentStatus, paidNum);
  }, [form.items, form.discount, form.paymentStatus, form.amountPaid]);

  // Live preview object built directly from current form
  const livePreviewBill = useMemo<ExtraBillPrintableInput>(
    () => ({
      billNumber: form.billNumber || nextBillNumber || 'INV-OC-DRAFT',
      billDate: form.billDate || getTodayYmd(),
      activationDate: form.activationDate || form.billDate || getTodayYmd(),
      customerName: form.customerName.trim(),
      customerRefId: form.customerRefId.trim(),
      mobileNumber: form.mobileNumber.trim(),
      fullAddress: form.fullAddress.trim(),
      selectedPlanOption: form.selectedPlanOption || 'custom',
      planNameRef: form.planNameRef.trim(),
      internetSpeedRef: form.internetSpeedRef.trim(),
      planDurationRef: form.planDurationRef.trim(),
      planExpiryDate: form.planExpiryDate.trim(),
      items: computed.normalizedItems,
      subtotal: computed.subtotal,
      discount: computed.discount,
      finalAmount: computed.finalAmount,
      paymentStatus: form.paymentStatus,
      paymentMode: form.paymentMode,
      amountPaid: computed.amountPaid,
      remainingBalance: computed.remainingBalance,
      paymentRefNumber: form.paymentRefNumber.trim(),
      adminNotes: form.adminNotes.trim(),
      recordStatus: 'active',
    }),
    [form, nextBillNumber, computed]
  );

  const handleShareBill = useCallback(
    async (bill: ExtraBillPrintableInput) => {
      const result = await shareExtraCustomerBill(bill);
      if (result.ok && result.method === 'clipboard') {
        showToast('success', `Invoice ${bill.billNumber} summary copied to clipboard for sharing.`);
      } else if (result.ok && result.method === 'native') {
        showToast('success', `Invoice ${bill.billNumber} shared successfully.`);
      }
    },
    [showToast]
  );

  // Top 4 KPI Summary Cards (strictly calculated from active non-cancelled records in extra_customer_bills)
  const summaryStats = useMemo(() => {
    const activeBills = bills.filter((b) => b.recordStatus !== 'cancelled');
    const totalBills = activeBills.length;
    const totalBillAmount = activeBills.reduce((sum, b) => sum + (Number(b.finalAmount) || 0), 0);
    const amountCollected = activeBills.reduce((sum, b) => sum + (Number(b.amountPaid) || 0), 0);
    const outstandingAmount = activeBills.reduce(
      (sum, b) => sum + (Number(b.remainingBalance) || 0),
      0
    );
    return {
      totalBills,
      totalBillAmount,
      amountCollected,
      outstandingAmount,
    };
  }, [bills]);

  // Filtered Extra Bill History
  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return bills.filter((bill) => {
      if (historyStatusFilter === 'cancelled') {
        if (bill.recordStatus !== 'cancelled') return false;
      } else if (historyStatusFilter !== 'all') {
        if (bill.recordStatus === 'cancelled') return false;
        if (bill.paymentStatus !== historyStatusFilter) return false;
      }

      if (historyFromDate && bill.billDate < historyFromDate) return false;
      if (historyToDate && bill.billDate > historyToDate) return false;

      if (!q) return true;
      return (
        bill.customerName.toLowerCase().includes(q) ||
        bill.billNumber.toLowerCase().includes(q) ||
        bill.mobileNumber.toLowerCase().includes(q) ||
        bill.customerRefId.toLowerCase().includes(q) ||
        bill.paymentRefNumber.toLowerCase().includes(q)
      );
    });
  }, [bills, historySearch, historyStatusFilter, historyFromDate, historyToDate]);

  // Read-only quick-fill from existing subscriber list (never modifies subscriber)
  const handleQuickFillCustomer = (customerId: string) => {
    setSelectedCustomerLookupId(customerId);
    if (!customerId) return;
    const found = customers.find((c) => c.id === customerId);
    if (!found) return;
    const planMonths =
      found.planValidityDays && found.planValidityDays >= 700
        ? 24
        : found.planValidityDays && found.planValidityDays >= 350
          ? 12
          : found.planValidityDays && found.planValidityDays >= 170
            ? 6
            : 1;
    setForm((prev) => ({
      ...prev,
      customerName: found.name,
      customerRefId: found.userId || found.accountNumber || found.id,
      mobileNumber: found.mobile.replace(/\D/g, '').slice(-10),
      fullAddress: [found.address, found.city].filter(Boolean).join(', '),
      planNameRef: found.planName || '',
      internetSpeedRef: found.speedMbps ? formatSpeedLabel(found.speedMbps) : '',
      planDurationRef: formatPlanDurationLabel(planMonths),
      planExpiryDate:
        prev.selectedPlanOption !== 'custom'
          ? prev.planExpiryDate
          : calculatePlanExpiryYmd(prev.activationDate || prev.billDate || getTodayYmd(), planMonths),
    }));
  };

  const syncPresetExpiryAndDesc = (
    prev: ExtraBillFormState,
    nextBillDate: string,
    nextActivationDate: string
  ): ExtraBillFormState => {
    const preset = findManualBillPlanPreset(prev.selectedPlanOption);
    if (!preset) {
      return { ...prev, billDate: nextBillDate, activationDate: nextActivationDate };
    }
    const baseForExpiry = nextActivationDate || nextBillDate || getTodayYmd();
    const nextExpiry = calculatePlanExpiryYmd(baseForExpiry, preset.months);
    const nextDesc = `${preset.tierPlanLabel} — ${preset.durationLabel}${
      nextExpiry ? ` (Valid till ${formatExtraBillDate(nextExpiry)})` : ''
    }`;
    const nextItems = prev.items.map((it, idx) =>
      idx === 0 && it.category === 'Broadband Plan / Renewal' ? { ...it, description: nextDesc } : it
    );
    return {
      ...prev,
      billDate: nextBillDate,
      activationDate: nextActivationDate,
      planExpiryDate: nextExpiry,
      items: nextItems,
    };
  };

  const handleBillDateChange = (nextBillDate: string) => {
    setForm((prev) => {
      const nextActivation =
        !prev.activationDate || prev.activationDate === prev.billDate
          ? nextBillDate
          : prev.activationDate;
      return syncPresetExpiryAndDesc(prev, nextBillDate, nextActivation);
    });
  };

  const handleActivationDateChange = (nextActivationDate: string) => {
    setForm((prev) => syncPresetExpiryAndDesc(prev, prev.billDate, nextActivationDate));
  };

  const handleSelectBroadbandPlan = (optionId: string) => {
    if (!optionId || optionId === 'custom') {
      setForm((prev) => {
        const wasPreset = prev.selectedPlanOption && prev.selectedPlanOption !== 'custom';
        const firstItem = prev.items[0];
        const nextItems =
          wasPreset && firstItem && firstItem.category === 'Broadband Plan / Renewal'
            ? [makeDefaultChargeItem(1), ...prev.items.slice(1)]
            : prev.items;
        return {
          ...prev,
          selectedPlanOption: 'custom',
          planNameRef: wasPreset ? '' : prev.planNameRef,
          internetSpeedRef: wasPreset ? '' : prev.internetSpeedRef,
          planDurationRef: wasPreset ? '' : prev.planDurationRef,
          planExpiryDate: '',
          items: nextItems,
        };
      });
      return;
    }

    const preset = findManualBillPlanPreset(optionId);
    if (!preset) return;

    setForm((prev) => {
      const baseDate = prev.activationDate || prev.billDate || getTodayYmd();
      const nextExpiry = calculatePlanExpiryYmd(baseDate, preset.months);
      const planDesc = `${preset.tierPlanLabel} — ${preset.durationLabel}${
        nextExpiry ? ` (Valid till ${formatExtraBillDate(nextExpiry)})` : ''
      }`;
      const firstId = prev.items[0]?.id || `item-${Date.now()}-1`;
      const planLineItem: ExtraChargeItem = {
        id: firstId,
        category: 'Broadband Plan / Renewal',
        description: planDesc,
        quantity: 1,
        rate: preset.amount,
        amount: preset.amount,
      };
      const remainingItems = prev.items.slice(1);
      const nextItems = [planLineItem, ...remainingItems];

      const nextSubtotal = nextItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
      const nextDiscount = Math.min(nextSubtotal, Math.max(0, parseFloat(prev.discount) || 0));
      const nextFinal = Math.max(0, nextSubtotal - nextDiscount);

      return {
        ...prev,
        selectedPlanOption: preset.id,
        planNameRef: preset.tierPlanLabel,
        internetSpeedRef: preset.speedLabel,
        planDurationRef: preset.durationLabel,
        planExpiryDate: nextExpiry,
        items: nextItems,
        amountPaid:
          prev.paymentStatus === 'paid'
            ? String(nextFinal)
            : prev.paymentStatus === 'unpaid'
              ? '0'
              : prev.amountPaid,
      };
    });
  };

  const handleAddChargeItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, makeDefaultChargeItem(prev.items.length + 1)],
    }));
  };

  const handleRemoveChargeItem = (itemId: string) => {
    setForm((prev) => {
      if (prev.items.length <= 1) {
        return {
          ...prev,
          items: [makeDefaultChargeItem(1)],
        };
      }
      return {
        ...prev,
        items: prev.items.filter((item) => item.id !== itemId),
      };
    });
  };

  const handleUpdateChargeItem = (
    itemId: string,
    field: 'category' | 'description' | 'quantity' | 'rate',
    rawValue: string
  ) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        if (field === 'category') return { ...item, category: rawValue };
        if (field === 'description') return { ...item, description: rawValue };
        const numeric = rawValue === '' ? 0 : Math.max(0, parseFloat(rawValue) || 0);
        const nextQty = field === 'quantity' ? numeric : item.quantity;
        const nextRate = field === 'rate' ? numeric : item.rate;
        return {
          ...item,
          quantity: nextQty,
          rate: nextRate,
          amount: Math.round(nextQty * nextRate * 100) / 100,
        };
      }),
    }));
  };

  const handleStatusChange = (status: ExtraBillPaymentStatus) => {
    setForm((prev) => ({
      ...prev,
      paymentStatus: status,
      amountPaid:
        status === 'paid'
          ? String(computed.finalAmount)
          : status === 'unpaid'
            ? '0'
            : prev.amountPaid,
    }));
  };

  const handleResetForm = () => {
    setEditingBillId(null);
    setSelectedCustomerLookupId('');
    setForm(buildEmptyForm(nextBillNumber));
  };

  const handleStartEdit = (bill: ExtraCustomerBillRecord) => {
    if (bill.recordStatus === 'cancelled') {
      showToast('error', 'Cancelled bills cannot be edited.');
      return;
    }
    setEditingBillId(bill.id);
    setSelectedCustomerLookupId('');
    setForm({
      billNumber: bill.billNumber,
      billDate: bill.billDate,
      activationDate: bill.activationDate || bill.billDate,
      customerName: bill.customerName,
      customerRefId: bill.customerRefId,
      mobileNumber: bill.mobileNumber,
      fullAddress: bill.fullAddress,
      selectedPlanOption: bill.selectedPlanOption || 'custom',
      planNameRef: bill.planNameRef,
      internetSpeedRef: bill.internetSpeedRef,
      planDurationRef: bill.planDurationRef,
      planExpiryDate: bill.planExpiryDate || '',
      items:
        bill.items.length > 0
          ? bill.items.map((i) => ({ ...i }))
          : [makeDefaultChargeItem(1)],
      discount: String(bill.discount ?? 0),
      paymentStatus: bill.paymentStatus,
      paymentMode: bill.paymentMode,
      amountPaid: String(bill.amountPaid ?? 0),
      paymentRefNumber: bill.paymentRefNumber,
      adminNotes: bill.adminNotes,
    });
    setNotification(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotification(null);

    const customerName = form.customerName.trim();
    if (customerName.length < 2) {
      showToast('error', 'Please enter a valid Customer Name (minimum 2 characters).');
      return;
    }

    const cleanMobile = form.mobileNumber.replace(/\D/g, '');
    if (cleanMobile && !/^[6-9]\d{9}$/.test(cleanMobile.slice(-10))) {
      showToast('error', 'Mobile Number must be a valid 10-digit Indian mobile number (or leave blank).');
      return;
    }

    const validItems = computed.normalizedItems
      .filter((item) => item.quantity > 0 && item.rate > 0)
      .map((item) => ({
        ...item,
        description: item.description.trim() || item.category,
      }));
    if (validItems.length === 0) {
      showToast('error', 'Please add at least one extra charge item with Quantity > 0 and Rate > 0.');
      return;
    }

    if (form.paymentStatus === 'partial') {
      if (computed.amountPaid <= 0 || computed.amountPaid >= computed.finalAmount) {
        showToast(
          'error',
          'For Partial payment, Amount Paid must be greater than ₹0 and less than the Final Payable Amount.'
        );
        return;
      }
    }

    const payload: ExtraCustomerBillPayload = {
      billNumber: (form.billNumber || nextBillNumber || generateNextExtraBillNumberClient(bills)).trim(),
      billDate: form.billDate || getTodayYmd(),
      activationDate: form.activationDate || form.billDate || getTodayYmd(),
      customerName,
      customerRefId: form.customerRefId.trim(),
      mobileNumber: cleanMobile ? cleanMobile.slice(-10) : '',
      fullAddress: form.fullAddress.trim(),
      selectedPlanOption: form.selectedPlanOption || 'custom',
      planNameRef: form.planNameRef.trim(),
      internetSpeedRef: form.internetSpeedRef.trim(),
      planDurationRef: form.planDurationRef.trim(),
      planExpiryDate: form.planExpiryDate.trim(),
      items: validItems,
      discount: computed.discount,
      paymentStatus: form.paymentStatus,
      paymentMode: form.paymentMode,
      amountPaid: computed.amountPaid,
      paymentRefNumber: form.paymentRefNumber.trim(),
      adminNotes: form.adminNotes.trim(),
    };

    setSubmitting(true);
    if (editingBillId) {
      const res = await updateOperatorExtraBill(operatorToken, editingBillId, payload);
      setSubmitting(false);
      if (!res.ok || !res.bill) {
        showToast('error', res.error || 'Could not update extra customer bill.');
        return;
      }
      const updatedBill = res.bill;
      setBills((prev) => {
        const next = prev.map((b) => (b.id === updatedBill.id ? updatedBill : b));
        onCountChange?.(next.filter((b) => b.recordStatus !== 'cancelled').length);
        return next;
      });
      setEditingBillId(null);
      setSelectedCustomerLookupId('');
      setForm(buildEmptyForm(nextBillNumber));
      showToast(
        'success',
        `Extra Bill ${updatedBill.billNumber} for ${updatedBill.customerName} updated successfully.`
      );
      return;
    }

    const res = await createOperatorExtraBill(operatorToken, payload);
    setSubmitting(false);
    if (!res.ok || !res.bill) {
      showToast('error', res.error || 'Could not generate extra customer bill.');
      return;
    }
    const createdBill = res.bill;
    const suggestedNext = res.nextBillNumber || nextBillNumber;
    setBills((prev) => {
      const next = [createdBill, ...prev];
      onCountChange?.(next.filter((b) => b.recordStatus !== 'cancelled').length);
      return next;
    });
    setNextBillNumber(suggestedNext);
    setSelectedCustomerLookupId('');
    setForm(buildEmptyForm(suggestedNext));
    showToast(
      'success',
      `Extra Bill ${createdBill.billNumber} generated for ${createdBill.customerName} (${formatINR(createdBill.finalAmount)}).`
    );
  };

  const handleConfirmCancelBill = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    const res = await cancelOperatorExtraBill(operatorToken, cancelTarget.id, cancelReason.trim());
    setCancelling(false);
    if (!res.ok || !res.bill) {
      showToast('error', res.error || 'Could not cancel extra customer bill.');
      return;
    }
    const cancelledRecord = res.bill;
    setBills((prev) => {
      const next = prev.map((b) => (b.id === cancelledRecord.id ? cancelledRecord : b));
      onCountChange?.(next.filter((b) => b.recordStatus !== 'cancelled').length);
      return next;
    });
    if (editingBillId === cancelledRecord.id) {
      handleResetForm();
    }
    setCancelTarget(null);
    setCancelReason('');
    showToast('success', `Extra Bill ${cancelledRecord.billNumber} has been cancelled.`);
  };

  return (
    <div ref={formTopRef} className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0A1E46] sm:text-2xl">
            Generate Extra Customer Bill
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Create, manage and track additional customer charges.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadBills({ preserveBillNumber: true })}
            disabled={loadingList}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            Refresh Records
          </button>
          <button
            type="button"
            onClick={() => setPreviewStatement(livePreviewBill)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A1E46] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#102B63]"
          >
            <Eye className="h-3.5 w-3.5" />
            Full Statement Preview
          </button>
        </div>
      </div>

      {/* Feedback Notification Banner */}
      {notification && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            notification.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notification.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span className="font-medium">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Dismiss message"
            className="rounded-md p-1 text-slate-500 hover:bg-black/5 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Extra Bills
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A1E46]/8 text-[#0A1E46]">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-[#0A1E46] tabular-nums">
            {loadingList ? '—' : summaryStats.totalBills}
          </div>
          <p className="mt-1 text-xs text-slate-500">Active extra charge bills</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Bill Amount
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-[#0A1E46] tabular-nums">
            {loadingList ? '—' : formatINR(summaryStats.totalBillAmount)}
          </div>
          <p className="mt-1 text-xs text-slate-500">Net billed across active records</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Amount Collected
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {loadingList ? '—' : formatINR(summaryStats.amountCollected)}
          </div>
          <p className="mt-1 text-xs text-slate-500">Paid &amp; partial collections</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Outstanding Amount
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-50 text-[#F96302]">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-[#F96302] tabular-nums">
            {loadingList ? '—' : formatINR(summaryStats.outstandingAmount)}
          </div>
          <p className="mt-1 text-xs text-slate-500">Pending balance to collect</p>
        </div>
      </div>

      {/* Main Two-Column Workspace: Left Form + Right Live Preview */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* LEFT SECTION – CREATE / EDIT EXTRA BILL FORM */}
        <form
          onSubmit={handleSubmitBill}
          className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-[#0A1E46]">
                {editingBillId ? `Edit Extra Bill (${form.billNumber})` : 'Create New Extra Bill'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Saved exclusively in the isolated extra customer bills ledger.
              </p>
            </div>
            {editingBillId && (
              <button
                type="button"
                onClick={handleResetForm}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          {/* 1. Bill & Invoice Information */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0A1E46] text-xs font-bold text-white">
                1
              </span>
              <h4 className="text-sm font-bold text-[#0A1E46]">Invoice &amp; Service Dates</h4>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Invoice Number (Auto-generated Unique)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={form.billNumber}
                    onChange={(e) => setForm((p) => ({ ...p, billNumber: e.target.value }))}
                    placeholder="INV-OC-202604-0001"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-semibold text-[#0A1E46] focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                  />
                  {!editingBillId && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          billNumber: generateNextExtraBillNumberClient(bills),
                        }))
                      }
                      title="Generate next unique invoice number"
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-[#0A1E46] hover:bg-slate-100 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#F96302]" />
                      <span>New</span>
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Invoice Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    value={form.billDate}
                    onChange={(e) => handleBillDateChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-slate-800 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Activation Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    value={form.activationDate}
                    onChange={(e) => handleActivationDateChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-slate-800 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 2. Customer Information */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0A1E46] text-xs font-bold text-white">
                  2
                </span>
                <h4 className="text-sm font-bold text-[#0A1E46]">Customer Information</h4>
              </div>
              {customers.length > 0 && (
                <div className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                  <select
                    aria-label="Quick-fill from existing subscriber"
                    value={selectedCustomerLookupId}
                    onChange={(e) => handleQuickFillCustomer(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0A1E46] focus:outline-none"
                  >
                    <option value="">Quick-fill from subscriber (optional)...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.userId || c.mobile})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Customer Name <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={form.customerName}
                    onChange={(e) => setForm((p) => ({ ...p, customerName: e.target.value }))}
                    placeholder="e.g. Rajesh Patil"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Customer ID <span className="font-normal text-slate-400">(optional reference)</span>
                </label>
                <input
                  type="text"
                  value={form.customerRefId}
                  onChange={(e) => setForm((p) => ({ ...p, customerRefId: e.target.value }))}
                  placeholder="e.g. OC-1042 or PPPoE User ID"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.mobileNumber}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      mobileNumber: e.target.value.replace(/\D/g, '').slice(0, 10),
                    }))
                  }
                  placeholder="10-digit mobile number"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Full Address
                </label>
                <input
                  type="text"
                  value={form.fullAddress}
                  onChange={(e) => setForm((p) => ({ ...p, fullAddress: e.target.value }))}
                  placeholder="Flat / Wing, Building, Area, Kalyan East"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>
            </div>
          </section>

          {/* 3. Broadband Plan Selection & Auto-Expiry */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0A1E46] text-xs font-bold text-white">
                  3
                </span>
                <h4 className="text-sm font-bold text-[#0A1E46]">Broadband Plan &amp; Expiry Calculation</h4>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                <Wifi className="h-3 w-3" />
                {form.selectedPlanOption !== 'custom'
                  ? 'Fixed Rate + Auto Expiry Active'
                  : 'Custom / Manual Charge Mode'}
              </span>
            </div>

            {/* Select Broadband Plan Dropdown */}
            <div className="mb-4 rounded-xl border border-blue-200/80 bg-white p-3.5 shadow-2xs">
              <label
                htmlFor="manual-bill-plan-select"
                className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0A1E46]"
              >
                <span>Select Broadband Plan</span>
                <span className="font-normal text-slate-500">
                  Auto-fills plan rate &amp; next renewal date
                </span>
              </label>
              <select
                id="manual-bill-plan-select"
                value={form.selectedPlanOption}
                onChange={(e) => handleSelectBroadbandPlan(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0A1E46] focus:border-[#F96302] focus:outline-none focus:ring-2 focus:ring-[#F96302]/20"
              >
                <option value="custom">Custom Extra Charge (Manual Amount &amp; Category)</option>
                {MANUAL_BILL_PLAN_PRESET_GROUPS.map((group) => (
                  <optgroup key={group.groupLabel} label={group.groupLabel}>
                    {group.options.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.tierPlanLabel} — {opt.durationShort} · ₹{opt.amount.toLocaleString('en-IN')}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              {form.planExpiryDate && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs">
                  <span className="font-semibold text-emerald-900">
                    Calculated Plan Expiry / Next Renewal Date:
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatExtraBillDate(form.planExpiryDate)}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Plan Name
                </label>
                <input
                  type="text"
                  value={form.planNameRef}
                  onChange={(e) => setForm((p) => ({ ...p, planNameRef: e.target.value }))}
                  placeholder="e.g. Standard (100 Mbps)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Internet Speed
                </label>
                <input
                  type="text"
                  value={form.internetSpeedRef}
                  onChange={(e) => setForm((p) => ({ ...p, internetSpeedRef: e.target.value }))}
                  placeholder="e.g. 100 Mbps"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Plan Duration
                </label>
                <input
                  type="text"
                  value={form.planDurationRef}
                  onChange={(e) => setForm((p) => ({ ...p, planDurationRef: e.target.value }))}
                  placeholder="e.g. 6 Months (180 Days)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Plan Expiry / Renewal Date
                </label>
                <input
                  type="date"
                  value={form.planExpiryDate}
                  onChange={(e) => setForm((p) => ({ ...p, planExpiryDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-emerald-800 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>
            </div>
          </section>

          {/* 4. Extra Charges Details */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#F96302] text-xs font-bold text-white">
                  4
                </span>
                <h4 className="text-sm font-bold text-[#0A1E46]">Extra Charges Details</h4>
              </div>
              <button
                type="button"
                onClick={handleAddChargeItem}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1E46] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#102B63]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Charge Item
              </button>
            </div>

            <div className="space-y-3">
              {form.items.map((item, idx) => {
                const lineAmount = Math.round(item.quantity * item.rate * 100) / 100;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500">Item #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChargeItem(item.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Charge Category
                        </label>
                        <select
                          value={item.category}
                          onChange={(e) =>
                            handleUpdateChargeItem(item.id, 'category', e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                        >
                          {EXTRA_CHARGE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-7">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Description
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            handleUpdateChargeItem(item.id, 'description', e.target.value)
                          }
                          placeholder="e.g. Dual-Band ONT Router / 30m Fiber Patch"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Quantity
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.quantity === 0 ? '' : item.quantity}
                          onChange={(e) =>
                            handleUpdateChargeItem(item.id, 'quantity', e.target.value)
                          }
                          placeholder="1"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Rate (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.rate === 0 ? '' : item.rate}
                          onChange={(e) => handleUpdateChargeItem(item.id, 'rate', e.target.value)}
                          placeholder="0.00"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Line Total
                        </label>
                        <div className="flex h-[38px] items-center justify-end rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-[#0A1E46] tabular-nums">
                          {formatINR(lineAmount)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Subtotal, Discount, Highlighted Final Payable */}
            <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
              <div>
                <span className="block text-xs font-semibold text-slate-500">Automatic Subtotal</span>
                <div className="mt-1.5 text-lg font-bold text-[#0A1E46] tabular-nums">
                  {formatINR(computed.subtotal)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Discount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.discount}
                  onChange={(e) => setForm((p) => ({ ...p, discount: e.target.value }))}
                  placeholder="0"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                />
              </div>

              <div className="rounded-xl bg-[#0A1E46] p-3.5 text-white">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-orange-200">
                  Final Payable Amount
                </span>
                <div className="mt-1 text-xl font-extrabold tracking-tight text-white tabular-nums">
                  {formatINR(computed.finalAmount)}
                </div>
              </div>
            </div>
          </section>

          {/* 5. Payment Information */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0A1E46] text-xs font-bold text-white">
                5
              </span>
              <h4 className="text-sm font-bold text-[#0A1E46]">Payment Information</h4>
            </div>

            <div className="space-y-4">
              {/* Payment Status selector */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Payment Status
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        value: 'paid',
                        label: 'Paid',
                        activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-xs',
                        idleClass:
                          'border-slate-200 bg-white text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50',
                      },
                      {
                        value: 'partial',
                        label: 'Partial',
                        activeClass: 'border-[#F96302] bg-[#F96302] text-white shadow-xs',
                        idleClass:
                          'border-slate-200 bg-white text-orange-700 hover:border-orange-300 hover:bg-orange-50',
                      },
                      {
                        value: 'unpaid',
                        label: 'Unpaid',
                        activeClass: 'border-rose-600 bg-rose-600 text-white shadow-xs',
                        idleClass:
                          'border-slate-200 bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleStatusChange(opt.value)}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                        form.paymentStatus === opt.value ? opt.activeClass : opt.idleClass
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Payment Mode
                  </label>
                  <select
                    value={form.paymentMode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        paymentMode: e.target.value as ExtraBillPaymentMode,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                  >
                    {EXTRA_BILL_PAYMENT_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Payment Reference Number
                  </label>
                  <input
                    type="text"
                    value={form.paymentRefNumber}
                    onChange={(e) => setForm((p) => ({ ...p, paymentRefNumber: e.target.value }))}
                    placeholder="UTR / Cash Receipt / Ref No."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Amount Paid (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={form.paymentStatus !== 'partial'}
                    value={
                      form.paymentStatus === 'partial'
                        ? form.amountPaid
                        : String(computed.amountPaid)
                    }
                    onChange={(e) => setForm((p) => ({ ...p, amountPaid: e.target.value }))}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-emerald-700 tabular-nums focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Remaining Balance (₹)
                  </label>
                  <div
                    className={`flex h-[42px] items-center rounded-lg border px-3.5 text-sm font-bold tabular-nums ${
                      computed.remainingBalance > 0
                        ? 'border-rose-200 bg-rose-50/70 text-rose-700'
                        : 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                    }`}
                  >
                    {formatINR(computed.remainingBalance)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 6. Admin Notes */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="mb-2.5 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0A1E46] text-xs font-bold text-white">
                6
              </span>
              <h4 className="text-sm font-bold text-[#0A1E46]">Admin Notes</h4>
              <StickyNote className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <textarea
              rows={3}
              value={form.adminNotes}
              onChange={(e) => setForm((p) => ({ ...p, adminNotes: e.target.value }))}
              placeholder="Optional internal or billing remarks (e.g. hardware serial number, technician visit notes, agreed due date)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
            />
          </section>

          {/* Bottom Action Buttons */}
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F96302] px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#E05600] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Receipt className="h-4 w-4" />
              )}
              {submitting
                ? editingBillId
                  ? 'Updating Extra Bill...'
                  : 'Generating Extra Bill...'
                : editingBillId
                  ? 'Update Extra Bill'
                  : 'Generate Extra Bill'}
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewStatement(livePreviewBill)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#0A1E46]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#0A1E46] transition hover:bg-slate-50 sm:flex-initial"
              >
                <Eye className="h-4 w-4" />
                Preview Bill
              </button>
              <button
                type="button"
                onClick={handleResetForm}
                disabled={submitting}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:flex-initial"
              >
                <RotateCcw className="h-4 w-4" />
                Reset Form
              </button>
            </div>
          </div>
        </form>

        {/* RIGHT SECTION – LIVE BILL PREVIEW (Sticky on Desktop, Corporate White/Navy/Orange A4) */}
        <aside className="xl:sticky xl:top-20 xl:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Top Navy + Orange Corporate Accent Strip */}
            <div className="h-1.5 bg-[#0B1F51]" />
            <div className="h-1 bg-[#F96302]" />

            {/* White Corporate Letterhead */}
            <div className="border-b border-slate-200 bg-white px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <OneClickLogo variant="light" compact />
                  <p className="text-[11px] font-medium text-slate-600 leading-snug max-w-[230px]">
                    {COMPANY_INFO.officeAddress}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                    {COMPANY_INFO.supportPhone} · {COMPANY_INFO.supportEmail}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#F96302]">
                    Official Invoice
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#0B1F51] tabular-nums">
                    {livePreviewBill.billNumber}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Date:{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatExtraBillDate(livePreviewBill.billDate)}
                    </span>
                  </p>
                  <div className="mt-1.5 flex justify-end">
                    {renderStatusBadge(livePreviewBill.paymentStatus, livePreviewBill.recordStatus)}
                  </div>
                </div>
              </div>
            </div>

            {/* Statement Body */}
            <div className="space-y-4 p-5">
              {/* Customer & Plan Reference */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B1F51] border-b border-slate-200 pb-1">
                    Billed To
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {livePreviewBill.customerName || 'Customer Name'}
                  </p>
                  {livePreviewBill.customerRefId && (
                    <p className="mt-0.5 font-mono text-xs text-slate-700 tabular-nums">
                      ID: {livePreviewBill.customerRefId}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-xs text-slate-700 tabular-nums">
                    {livePreviewBill.mobileNumber || 'Mobile not provided'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {livePreviewBill.fullAddress || 'Address not provided'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B1F51] border-b border-slate-200 pb-1">
                    Plan &amp; Validity
                  </p>
                  <dl className="mt-1.5 space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Plan:</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {livePreviewBill.planNameRef || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Speed:</dt>
                      <dd className="font-mono font-semibold text-[#0B1F51] tabular-nums">
                        {livePreviewBill.internetSpeedRef || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Validity:</dt>
                      <dd className="font-semibold text-slate-800">
                        {livePreviewBill.planDurationRef || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Activation:</dt>
                      <dd className="font-mono font-semibold text-slate-800 tabular-nums">
                        {formatExtraBillDate(
                          livePreviewBill.activationDate || livePreviewBill.billDate
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Expiry:</dt>
                      <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                        {livePreviewBill.planExpiryDate
                          ? formatExtraBillDate(livePreviewBill.planExpiryDate)
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Itemized Charges Table */}
              <div className="overflow-x-auto scroll-touch-x rounded-xl border border-slate-200">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead className="bg-[#0B1F51] text-[10px] font-bold uppercase tracking-wider text-white">
                    <tr>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-2 py-2 text-right">Qty</th>
                      <th className="px-2 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {livePreviewBill.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-semibold text-slate-900">{item.category}</div>
                          {item.description && item.description !== item.category && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right align-top font-mono text-slate-700 tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="px-2 py-2.5 text-right align-top font-mono text-slate-700 tabular-nums">
                          {formatINR(item.rate)}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top font-mono font-semibold text-[#0B1F51] tabular-nums">
                          {formatINR(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex items-center justify-between py-1 text-slate-600">
                  <span>Plan / Subtotal</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {formatINR(livePreviewBill.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 text-slate-600">
                  <span>Discount</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    - {formatINR(livePreviewBill.discount)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t-2 border-[#0B1F51] pt-2.5 text-sm font-extrabold text-[#0B1F51]">
                  <span>Final Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(livePreviewBill.finalAmount)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between py-0.5 text-emerald-700">
                  <span className="font-semibold">Amount Paid ({livePreviewBill.paymentMode})</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatINR(livePreviewBill.amountPaid)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between border-t border-dashed border-slate-300 pt-2">
                  <span className="font-semibold text-slate-700">Remaining Balance</span>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      livePreviewBill.remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(livePreviewBill.remainingBalance)}
                  </span>
                </div>
                <p className="mt-2 border-t border-dashed border-slate-200 pt-2 text-[11px] text-slate-600">
                  <strong>In Words:</strong> {numberToIndianWords(livePreviewBill.finalAmount)}
                </p>
              </div>

              {/* Payment & UTR Ref + Receipt Confirmation */}
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  livePreviewBill.paymentStatus === 'paid'
                    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                    : livePreviewBill.paymentStatus === 'partial'
                      ? 'border-orange-200 bg-orange-50/80 text-orange-900'
                      : 'border-rose-200 bg-rose-50/80 text-rose-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    {livePreviewBill.paymentStatus === 'paid'
                      ? 'Payment Receipt Confirmed'
                      : livePreviewBill.paymentStatus === 'partial'
                        ? 'Partial Receipt Confirmed'
                        : 'Payment Pending'}
                  </span>
                  {livePreviewBill.paymentRefNumber && (
                    <span className="font-mono text-[11px]">
                      UTR: {livePreviewBill.paymentRefNumber}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed">
                  {livePreviewBill.paymentStatus === 'paid'
                    ? `Received ${formatINR(livePreviewBill.amountPaid)} via ${livePreviewBill.paymentMode}.`
                    : livePreviewBill.paymentStatus === 'partial'
                      ? `Received ${formatINR(livePreviewBill.amountPaid)} via ${livePreviewBill.paymentMode}. Balance due: ${formatINR(livePreviewBill.remainingBalance)}.`
                      : `Total payable: ${formatINR(livePreviewBill.finalAmount)} via ${livePreviewBill.paymentMode}.`}
                </p>
              </div>

              {livePreviewBill.adminNotes && (
                <div className="rounded-xl border border-orange-200/80 bg-orange-50/50 px-3.5 py-2.5 text-xs text-slate-700">
                  <span className="font-bold text-[#0B1F51]">Notes: </span>
                  {livePreviewBill.adminNotes}
                </div>
              )}

              {/* Compact Authorized Signature & Company Seal Preview */}
              <div className="flex items-end justify-between gap-3 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
                <div>
                  <p className="font-semibold text-[#0B1F51]">{COMPANY_INFO.legalName}</p>
                  <p>Official Digital Invoice</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <svg viewBox="0 0 120 120" className="h-12 w-12 -rotate-12 opacity-85" aria-hidden="true">
                    <circle cx="60" cy="60" r="52" fill="rgba(11,31,81,0.04)" stroke="#0B1F51" strokeWidth="3" />
                    <circle cx="60" cy="60" r="34" fill="none" stroke="#0B1F51" strokeWidth="1.5" />
                    <text x="60" y="56" textAnchor="middle" fill="#F96302" fontSize="11" fontWeight="900">OFFICIAL</text>
                    <text x="60" y="71" textAnchor="middle" fill="#0B1F51" fontSize="11" fontWeight="900">VERIFIED</text>
                  </svg>
                  <div className="text-right">
                    <div className="border-t border-slate-300 pt-1 font-semibold text-[#0B1F51]">
                      Authorized Signatory
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview Action Buttons: Print, Download PDF, WhatsApp, Share */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => printExtraCustomerBill(livePreviewBill)}
                  className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#0B1F51] bg-white px-3 py-2 text-xs font-bold text-[#0B1F51] transition hover:bg-[#0B1F51]/5 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => downloadExtraCustomerBillPdf(livePreviewBill)}
                  className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#0B1F51] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#102B63] cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Download PDF
                </button>
                <a
                  href={buildExtraBillWhatsAppShareUrl(livePreviewBill)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => void handleShareBill(livePreviewBill)}
                  className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* BELOW THE FORM – EXTRA BILL HISTORY */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0A1E46]">Extra Bill History</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Showing {filteredHistory.length} of {bills.length} isolated extra customer bill record
              {bills.length === 1 ? '' : 's'}.
            </p>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-0 w-full flex-1 sm:w-auto sm:min-w-[220px] sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search customer, bill no, mobile..."
                className="w-full min-h-[42px] sm:min-h-[36px] rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0A1E46] focus:outline-none focus:ring-2 focus:ring-[#0A1E46]/15"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="date"
                aria-label="Filter from date"
                value={historyFromDate}
                onChange={(e) => setHistoryFromDate(e.target.value)}
                className="min-w-0 flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-[#0A1E46] focus:outline-none"
              />
              <span className="text-xs text-slate-400 shrink-0">to</span>
              <input
                type="date"
                aria-label="Filter to date"
                value={historyToDate}
                onChange={(e) => setHistoryToDate(e.target.value)}
                className="min-w-0 flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-[#0A1E46] focus:outline-none"
              />
            </div>

            {(historySearch || historyFromDate || historyToDate || historyStatusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setHistorySearch('');
                  setHistoryFromDate('');
                  setHistoryToDate('');
                  setHistoryStatusFilter('all');
                }}
                className="min-h-[42px] sm:min-h-[36px] rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'All Bills' },
              { id: 'paid', label: 'Paid' },
              { id: 'partial', label: 'Partial' },
              { id: 'unpaid', label: 'Unpaid' },
              { id: 'cancelled', label: 'Cancelled' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setHistoryStatusFilter(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                historyStatusFilter === tab.id
                  ? 'border-[#0A1E46] bg-[#0A1E46] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Loading State */}
        {loadingList ? (
          <div className="mt-6 flex items-center justify-center gap-2.5 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#0A1E46]" />
            Loading extra customer bills...
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
            <Receipt className="mx-auto h-9 w-9 text-slate-400" />
            <h4 className="mt-3 text-sm font-bold text-[#0A1E46]">
              {bills.length === 0
                ? 'No extra customer bills generated yet'
                : 'No bills match your current search or filters'}
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              {bills.length === 0
                ? 'Fill out the form above and click Generate Extra Bill to create your first isolated statement.'
                : 'Adjust your search term, date range, or payment status filter to view matching records.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="mt-5 hidden overflow-x-auto scroll-touch-x lg:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Bill Number &amp; Date</th>
                    <th className="px-4 py-3">Customer Name</th>
                    <th className="px-4 py-3 text-right">Bill Amount</th>
                    <th className="px-4 py-3 text-right">Paid / Balance</th>
                    <th className="px-4 py-3">Payment Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.map((bill) => {
                    const isCancelled = bill.recordStatus === 'cancelled';
                    return (
                      <tr
                        key={bill.id}
                        className={`transition hover:bg-slate-50/80 ${isCancelled ? 'opacity-65' : ''}`}
                      >
                        <td className="px-4 py-3.5 align-middle">
                          <div className="font-mono text-xs font-bold text-[#0A1E46]">
                            {bill.billNumber}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {formatExtraBillDate(bill.billDate)}
                            {bill.planExpiryDate ? (
                              <span className="ml-1.5 font-mono font-semibold text-emerald-700">
                                · Exp {formatExtraBillDate(bill.planExpiryDate)}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          <div className="font-semibold text-slate-900">{bill.customerName}</div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {[bill.customerRefId, bill.mobileNumber, bill.planNameRef]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right align-middle font-mono text-sm font-bold text-[#0A1E46] tabular-nums">
                          {formatINR(bill.finalAmount)}
                        </td>
                        <td className="px-4 py-3.5 text-right align-middle text-xs tabular-nums">
                          <div className="font-mono font-semibold text-emerald-700">
                            Paid: {formatINR(bill.amountPaid)}
                          </div>
                          <div
                            className={`mt-0.5 font-mono ${
                              bill.remainingBalance > 0 ? 'text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            Bal: {formatINR(bill.remainingBalance)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          {renderStatusBadge(bill.paymentStatus, bill.recordStatus)}
                        </td>
                        <td className="px-4 py-3.5 text-right align-middle">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewStatement(bill)}
                              title="View Invoice"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </button>
                            <button
                              type="button"
                              disabled={isCancelled}
                              onClick={() => handleStartEdit(bill)}
                              title="Edit Invoice"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A1E46] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => printExtraCustomerBill(bill)}
                              title="Print Invoice"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadExtraCustomerBillPdf(bill)}
                              title="Download PDF"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#0A1E46]/20 bg-[#0A1E46]/5 px-2.5 py-1.5 text-xs font-semibold text-[#0A1E46] hover:bg-[#0A1E46]/10 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF
                            </button>
                            <a
                              href={buildExtraBillWhatsAppShareUrl(bill)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Share on WhatsApp"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Share
                            </a>
                            <button
                              type="button"
                              disabled={isCancelled}
                              onClick={() => {
                                setCancelTarget(bill);
                                setCancelReason('');
                              }}
                              title="Cancel Bill"
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Cards */}
            <div className="mt-5 grid grid-cols-1 gap-3.5 lg:hidden">
              {filteredHistory.map((bill) => {
                const isCancelled = bill.recordStatus === 'cancelled';
                return (
                  <div
                    key={bill.id}
                    className={`rounded-xl border border-slate-200 bg-white p-4 ${isCancelled ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-[#0A1E46]">
                          {bill.billNumber}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {bill.customerName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatExtraBillDate(bill.billDate)}
                          {bill.mobileNumber ? ` · ${bill.mobileNumber}` : ''}
                          {bill.planExpiryDate
                            ? ` · Exp ${formatExtraBillDate(bill.planExpiryDate)}`
                            : ''}
                        </p>
                      </div>
                      {renderStatusBadge(bill.paymentStatus, bill.recordStatus)}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs tabular-nums">
                      <div>
                        <span className="block text-[10px] font-semibold text-slate-500">
                          Bill Total
                        </span>
                        <span className="font-mono font-bold text-[#0A1E46]">
                          {formatINR(bill.finalAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-slate-500">Paid</span>
                        <span className="font-mono font-bold text-emerald-700">
                          {formatINR(bill.amountPaid)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-slate-500">
                          Balance
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            bill.remainingBalance > 0 ? 'text-rose-700' : 'text-slate-600'
                          }`}
                        >
                          {formatINR(bill.remainingBalance)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewStatement(bill)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      <button
                        type="button"
                        disabled={isCancelled}
                        onClick={() => handleStartEdit(bill)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-[#0A1E46] disabled:opacity-40 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => printExtraCustomerBill(bill)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadExtraCustomerBillPdf(bill)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#0A1E46] px-2.5 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </button>
                      <a
                        href={buildExtraBillWhatsAppShareUrl(bill)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-2 text-xs font-semibold text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleShareBill(bill)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share
                      </button>
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(bill);
                            setCancelReason('');
                          }}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" /> Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Full Statement Preview Modal (Corporate White / Navy / Orange A4 Ready) */}
      {previewStatement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Official Invoice Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2.5 sm:p-4 backdrop-blur-xs"
        >
          <div className="my-auto flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#0B1F51] px-4 sm:px-5 py-3 text-white shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold truncate">
                  Official Invoice &amp; Payment Receipt
                </h3>
                <p className="font-mono text-xs text-orange-200 truncate tabular-nums">
                  {previewStatement.billNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewStatement(null)}
                aria-label="Close preview"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-3 sm:p-6">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="h-1.5 bg-[#0B1F51]" />
                <div className="h-1 bg-[#F96302]" />
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 py-4 sm:py-5">
                  <div>
                    <OneClickLogo variant="light" compact />
                    <p className="mt-2 text-xs text-slate-600 max-w-md">
                      {COMPANY_INFO.officeAddress}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                      Helpline / WhatsApp: {COMPANY_INFO.supportPhone} · {COMPANY_INFO.supportEmail}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-xs font-extrabold uppercase tracking-widest text-[#F96302]">
                      TAX INVOICE &amp; PAYMENT RECEIPT
                    </p>
                    <p className="mt-1 font-mono text-lg font-extrabold text-[#0B1F51] tabular-nums">
                      {previewStatement.billNumber}
                    </p>
                    <p className="text-xs text-slate-600">
                      Invoice Date:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatExtraBillDate(previewStatement.billDate)}
                      </span>
                    </p>
                    <div className="mt-2 sm:flex sm:justify-end">
                      {renderStatusBadge(
                        previewStatement.paymentStatus,
                        previewStatement.recordStatus
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-5 p-4 sm:p-6">
                  {previewStatement.recordStatus === 'cancelled' && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
                      This invoice has been cancelled.
                      {previewStatement.cancelReason
                        ? ` Reason: ${previewStatement.cancelReason}`
                        : ''}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                      <p className="font-bold uppercase tracking-wider text-[#0B1F51] border-b border-slate-200 pb-1.5">
                        Billed To / Customer Information
                      </p>
                      <p className="mt-2 text-sm font-bold text-slate-900">
                        {previewStatement.customerName || 'Customer Name'}
                      </p>
                      {previewStatement.customerRefId && (
                        <p className="mt-0.5 font-mono text-slate-700 tabular-nums">
                          Customer ID: {previewStatement.customerRefId}
                        </p>
                      )}
                      <p className="mt-0.5 font-mono text-slate-700 tabular-nums">
                        Mobile: {previewStatement.mobileNumber || 'Not Provided'}
                      </p>
                      <p className="mt-1 text-slate-600">
                        Address: {previewStatement.fullAddress || 'Not Provided'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                      <p className="font-bold uppercase tracking-wider text-[#0B1F51] border-b border-slate-200 pb-1.5">
                        Internet Plan, Activation &amp; Validity
                      </p>
                      <p className="mt-2 text-slate-700">
                        Plan:{' '}
                        <strong className="text-slate-900">
                          {previewStatement.planNameRef || 'Custom Broadband Service'}
                        </strong>
                      </p>
                      <p className="mt-1 text-slate-700">
                        Speed:{' '}
                        <strong className="font-mono text-[#0B1F51] tabular-nums">
                          {previewStatement.internetSpeedRef || 'Standard Fiber'}
                        </strong>{' '}
                        · Validity:{' '}
                        <strong className="text-slate-900">
                          {previewStatement.planDurationRef || 'Standard'}
                        </strong>
                      </p>
                      <p className="mt-1 text-slate-700">
                        Activation Date:{' '}
                        <strong className="font-mono text-slate-900 tabular-nums">
                          {formatExtraBillDate(
                            previewStatement.activationDate || previewStatement.billDate
                          )}
                        </strong>
                      </p>
                      <p className="mt-1 text-slate-700">
                        Expiry Date:{' '}
                        <strong className="font-mono text-emerald-700 tabular-nums">
                          {previewStatement.planExpiryDate
                            ? formatExtraBillDate(previewStatement.planExpiryDate)
                            : 'As per service schedule'}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto scroll-touch-x rounded-lg border border-slate-200">
                    <table className="w-full min-w-[440px] text-left text-xs">
                      <thead className="bg-[#0B1F51] font-bold uppercase text-white">
                        <tr>
                          <th className="px-3 py-2.5">#</th>
                          <th className="px-3 py-2.5">Service / Charge Description</th>
                          <th className="px-3 py-2.5 text-right">Qty</th>
                          <th className="px-3 py-2.5 text-right">Rate</th>
                          <th className="px-3 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewStatement.items.map((item, idx) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2.5 font-mono text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-900">{item.category}</div>
                              {item.description && item.description !== item.category && (
                                <div className="text-slate-500">{item.description}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {item.quantity}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {formatINR(item.rate)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-[#0B1F51] tabular-nums">
                              {formatINR(item.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F51] mb-2">
                        Payment &amp; Transaction Reference
                      </p>
                      <p className="text-slate-700">
                        Payment Method: <strong>{previewStatement.paymentMode}</strong>
                      </p>
                      <p className="mt-1 text-slate-700">
                        Payment Status:{' '}
                        <strong>
                          {previewStatement.recordStatus === 'cancelled'
                            ? 'CANCELLED'
                            : previewStatement.paymentStatus.toUpperCase()}
                        </strong>
                      </p>
                      <p className="mt-1 font-mono text-slate-700">
                        UTR / Ref No.:{' '}
                        <strong>{previewStatement.paymentRefNumber || 'Not Provided'}</strong>
                      </p>
                      {previewStatement.adminNotes && (
                        <p className="mt-2 border-t border-slate-200 pt-2 text-slate-600">
                          <strong>Notes:</strong> {previewStatement.adminNotes}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                      <div className="flex justify-between py-1 text-slate-600">
                        <span>Plan / Subtotal</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatINR(previewStatement.subtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 text-slate-600">
                        <span>Discount</span>
                        <span className="font-mono font-semibold tabular-nums">
                          - {formatINR(previewStatement.discount)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex justify-between border-t-2 border-[#0B1F51] pt-2 text-sm font-extrabold text-[#0B1F51]">
                        <span>Final Payable</span>
                        <span className="font-mono tabular-nums">
                          {formatINR(previewStatement.finalAmount)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex justify-between text-emerald-700">
                        <span className="font-semibold">Amount Paid</span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatINR(previewStatement.amountPaid)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex justify-between border-t border-dashed border-slate-300 pt-2 font-bold">
                        <span>Remaining Balance</span>
                        <span
                          className={`font-mono tabular-nums ${
                            previewStatement.remainingBalance > 0
                              ? 'text-rose-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatINR(previewStatement.remainingBalance)}
                        </span>
                      </div>
                      <p className="mt-2 border-t border-dashed border-slate-200 pt-2 text-[11px] text-slate-600">
                        <strong>Amount in Words:</strong>{' '}
                        {numberToIndianWords(previewStatement.finalAmount)}
                      </p>
                    </div>
                  </div>

                  {/* Payment Receipt Confirmation Callout */}
                  <div
                    className={`rounded-xl border p-3.5 text-xs ${
                      previewStatement.recordStatus === 'cancelled'
                        ? 'border-rose-200 bg-rose-50 text-rose-900'
                        : previewStatement.paymentStatus === 'paid'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : previewStatement.paymentStatus === 'partial'
                            ? 'border-orange-200 bg-orange-50 text-orange-900'
                            : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    <p className="font-bold uppercase tracking-wider text-[11px]">
                      {previewStatement.recordStatus === 'cancelled'
                        ? 'Invoice Cancelled'
                        : previewStatement.paymentStatus === 'paid'
                          ? 'Payment Receipt Confirmed'
                          : previewStatement.paymentStatus === 'partial'
                            ? 'Partial Payment Receipt Confirmed'
                            : 'Payment Pending / Due Notice'}
                    </p>
                    <p className="mt-1">
                      {previewStatement.recordStatus === 'cancelled'
                        ? `This invoice was cancelled${previewStatement.cancelReason ? ` (${previewStatement.cancelReason})` : ''}.`
                        : previewStatement.paymentStatus === 'paid'
                          ? `Received ${formatINR(previewStatement.amountPaid)} in full via ${previewStatement.paymentMode}${previewStatement.paymentRefNumber ? ` (UTR / Ref: ${previewStatement.paymentRefNumber})` : ''}. Balance due: ₹0.00.`
                          : previewStatement.paymentStatus === 'partial'
                            ? `Received ${formatINR(previewStatement.amountPaid)} via ${previewStatement.paymentMode}${previewStatement.paymentRefNumber ? ` (UTR / Ref: ${previewStatement.paymentRefNumber})` : ''}. Remaining balance: ${formatINR(previewStatement.remainingBalance)}.`
                            : `Total payable amount is ${formatINR(previewStatement.finalAmount)}. Quote Invoice No. ${previewStatement.billNumber} during payment.`}
                    </p>
                  </div>

                  {/* Official Company Stamp & Authorized Signature */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-slate-200 pt-4 text-xs text-slate-500">
                    <div>
                      <p className="font-semibold text-[#0B1F51]">{COMPANY_INFO.legalName}</p>
                      <p>Computer-generated Official Broadband Invoice &amp; Receipt.</p>
                    </div>
                    <div className="flex items-center gap-4 self-end sm:self-auto">
                      <svg
                        viewBox="0 0 120 120"
                        className="h-20 w-20 shrink-0 -rotate-12 opacity-90"
                        aria-label="Official OneClick Stamp"
                      >
                        <defs>
                          <path id="modalStampTop" d="M 18,60 A 42,42 0 1,1 102,60" fill="none" />
                          <path id="modalStampBot" d="M 102,60 A 42,42 0 1,1 18,60" fill="none" />
                        </defs>
                        <circle cx="60" cy="60" r="54" fill="rgba(11,31,81,0.04)" stroke="#0B1F51" strokeWidth="2.5" />
                        <circle cx="60" cy="60" r="48" fill="none" stroke="#2563EB" strokeWidth="1" strokeDasharray="3 2" />
                        <circle cx="60" cy="60" r="31" fill="none" stroke="#0B1F51" strokeWidth="1.2" />
                        <text fill="#0B1F51" fontSize="7.4" fontWeight="800" letterSpacing="1.2">
                          <textPath href="#modalStampTop" startOffset="50%" textAnchor="middle">
                            ONECLICK BROADBAND
                          </textPath>
                        </text>
                        <text fill="#2563EB" fontSize="6.8" fontWeight="700" letterSpacing="1.1">
                          <textPath href="#modalStampBot" startOffset="50%" textAnchor="middle">
                            KALYAN EAST · 421306
                          </textPath>
                        </text>
                        <text x="60" y="53" textAnchor="middle" fill="#F96302" fontSize="8" fontWeight="900">
                          OFFICIAL
                        </text>
                        <text x="60" y="64" textAnchor="middle" fill="#0B1F51" fontSize="8.5" fontWeight="900">
                          VERIFIED
                        </text>
                        <text x="60" y="74" textAnchor="middle" fill="#2563EB" fontSize="6" fontWeight="700">
                          BILLING DESK
                        </text>
                      </svg>
                      <div className="text-right">
                        <svg viewBox="0 0 180 54" className="ml-auto h-10 w-32" aria-hidden="true">
                          <path
                            d="M12 38 C 22 14, 38 12, 34 32 C 30 46, 48 16, 58 26 C 64 32, 70 18, 82 24 C 92 30, 102 14, 112 28 C 118 35, 134 22, 146 25 C 154 27, 162 20, 170 22"
                            fill="none"
                            stroke="#0B1F51"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M24 44 C 66 39, 118 39, 166 42"
                            fill="none"
                            stroke="#F96302"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            opacity="0.85"
                          />
                        </svg>
                        <div className="border-t border-slate-300 pt-1">
                          <p className="text-xs font-bold text-[#0B1F51]">Authorized Signatory</p>
                          <p className="text-[11px] text-slate-500">{COMPANY_INFO.legalName}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 sm:px-5 py-3 pb-safe shrink-0">
              <a
                href={buildExtraBillWhatsAppShareUrl(previewStatement)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void handleShareBill(previewStatement)}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                Share
              </button>
              <button
                type="button"
                onClick={() => printExtraCustomerBill(previewStatement)}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-2 rounded-lg border border-[#0B1F51] bg-white px-4 py-2 text-xs font-bold text-[#0B1F51] hover:bg-slate-100 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Print
              </button>
              <button
                type="button"
                onClick={() => downloadExtraCustomerBillPdf(previewStatement)}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-2 rounded-lg bg-[#F96302] px-4 py-2 text-xs font-bold text-white hover:bg-[#E05600] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => setPreviewStatement(null)}
                className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Bill Confirmation Dialog */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Extra Bill Cancellation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs"
        >
          <div className="my-auto flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-slate-200 bg-rose-50 px-4 sm:px-5 py-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-100 text-rose-700 shrink-0">
                  <Ban className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-rose-950 truncate">Cancel Extra Customer Bill?</h3>
                  <p className="font-mono text-xs text-rose-700 truncate">{cancelTarget.billNumber}</p>
                </div>
              </div>
            </div>

            <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
              <p className="text-sm text-slate-600">
                Are you sure you want to cancel extra bill{' '}
                <strong className="font-mono text-[#0A1E46]">{cancelTarget.billNumber}</strong> for{' '}
                <strong className="text-slate-900">{cancelTarget.customerName}</strong> (
                <strong className="font-mono">{formatINR(cancelTarget.finalAmount)}</strong>)?
                Cancelled bills are excluded from active totals and cannot be edited.
              </p>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Cancellation Reason (optional)
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Duplicate entry, waived by admin..."
                  className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/15"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 sm:px-5 py-3 pb-safe shrink-0">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => {
                  setCancelTarget(null);
                  setCancelReason('');
                }}
                className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
              >
                Keep Bill
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleConfirmCancelBill()}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {cancelling ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Ban className="h-3.5 w-3.5" />
                )}
                {cancelling ? 'Cancelling...' : 'Confirm Cancel Bill'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
