import { collection, doc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import { getFirestoreDb } from '../firebase';
import { BROADBAND_PLANS, COMPANY_INFO, ONE_IPTV_PACKS } from '../data/ispData';
import type {
  ExtraBillPaymentMode,
  ExtraChargeItem,
  ExtraCustomerBillPayload,
  ExtraCustomerBillRecord,
} from '../types/isp';
import { listFirestoreCollectionViaRest, writeFirestoreDocumentViaRest } from './firestoreRest';
import {
  buildCleanLightPdfBase64,
  formatINR,
  triggerPdfBase64Download,
} from './invoiceDownload';

export const EXTRA_BILL_PAYMENT_MODES: ExtraBillPaymentMode[] = [
  'Cash',
  'UPI',
  'PhonePe',
  'Paytm',
  'Bank Transfer',
];

export const EXTRA_CHARGE_CATEGORIES: string[] = [
  'Broadband Plan / Renewal',
  'Router / ONT Hardware',
  'New Connection / Installation',
  'Fiber Cable / Splicing Charge',
  'Shifting / Relocation Charge',
  'One IPTV + OTT Subscription',
  'Static IP / Add-on Charge',
  'Other Misc. Service Charge',
];

export interface ManualBillPlanPreset {
  id: string;
  tierPlanLabel: string;
  durationShort: string;
  durationLabel: string;
  speedLabel: string;
  months: number;
  amount: number;
}

export interface ManualBillPlanPresetGroup {
  groupLabel: string;
  options: ManualBillPlanPreset[];
}

export const MANUAL_BILL_PLAN_PRESET_GROUPS: ManualBillPlanPresetGroup[] = [
  {
    groupLabel: 'New Connection Booking',
    options: [
      {
        id: 'booking-300',
        tierPlanLabel: 'New Fiber Connection Booking',
        durationShort: '1 Month',
        durationLabel: '1 Month (30 Days)',
        speedLabel: 'FTTH Booking',
        months: 1,
        amount: 300,
      },
    ],
  },
  ...BROADBAND_PLANS.map((plan) => ({
    groupLabel: `${plan.speedMbps} Mbps Fiber Plans`,
    options: plan.tenureRates.map((rate) => ({
      id: `${plan.id}-${rate.cycle}`,
      tierPlanLabel: plan.name,
      durationShort: rate.label,
      durationLabel: `${rate.label} (${rate.months * 30} Days)`,
      speedLabel: `${plan.speedMbps} Mbps`,
      months: rate.months,
      amount: rate.totalPrice,
    })),
  })),
  {
    groupLabel: 'One IPTV + Live TV Packs',
    options: ONE_IPTV_PACKS.map((pack) => ({
      id: pack.id,
      tierPlanLabel: pack.name,
      durationShort: pack.durationLabel,
      durationLabel: `${pack.durationLabel} (${pack.months * 30} Days)`,
      speedLabel: pack.quality,
      months: pack.months,
      amount: pack.price,
    })),
  },
];

export function findManualBillPlanPreset(optionId?: string): ManualBillPlanPreset | null {
  if (!optionId || optionId === 'custom') return null;
  for (const grp of MANUAL_BILL_PLAN_PRESET_GROUPS) {
    const found = grp.options.find((o) => o.id === optionId);
    if (found) return found;
  }
  return null;
}

const LOCAL_EXTRA_BILLS_KEY = 'oneclick_extra_customer_bills_v1';

function readLocalExtraBills(): ExtraCustomerBillRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_EXTRA_BILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalExtraBills(bills: ExtraCustomerBillRecord[]): void {
  try {
    localStorage.setItem(LOCAL_EXTRA_BILLS_KEY, JSON.stringify(bills.slice(0, 300)));
  } catch {}
}

export function generateNextExtraBillNumberClient(
  existingBills: ExtraCustomerBillRecord[] = []
): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `INV-OC-${ym}-`;
  let maxSeq = 0;
  for (const b of existingBills) {
    if (b.billNumber?.startsWith(prefix)) {
      const n = Number(b.billNumber.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function formatExtraBillDate(ymdOrIso?: string | null): string {
  if (!ymdOrIso) return '—';
  const dt = new Date(ymdOrIso);
  if (Number.isNaN(dt.getTime())) return String(ymdOrIso);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function calculatePlanExpiryYmd(activationYmd: string, months: number): string {
  const base = activationYmd ? new Date(activationYmd) : new Date();
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const days = Math.max(1, Math.round(months)) * 30;
  safeBase.setDate(safeBase.getDate() + days);
  const y = safeBase.getFullYear();
  const m = String(safeBase.getMonth() + 1).padStart(2, '0');
  const d = String(safeBase.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeExtraBillAmounts(
  itemsOrParams:
    | ExtraChargeItem[]
    | {
        items: ExtraChargeItem[];
        discount: number;
        paymentStatus: 'paid' | 'partial' | 'unpaid';
        amountPaid: number;
      },
  discountArg = 0,
  paymentStatusArg: 'paid' | 'partial' | 'unpaid' = 'paid',
  amountPaidArg = 0
) {
  const rawItems = Array.isArray(itemsOrParams) ? itemsOrParams : itemsOrParams.items;
  const rawDiscount = Array.isArray(itemsOrParams) ? discountArg : itemsOrParams.discount;
  const paymentStatus = Array.isArray(itemsOrParams)
    ? paymentStatusArg
    : itemsOrParams.paymentStatus;
  const rawPaid = Array.isArray(itemsOrParams) ? amountPaidArg : itemsOrParams.amountPaid;

  const normalizedItems: ExtraChargeItem[] = (rawItems || []).map((it, idx) => {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const rate = Math.max(0, Number(it.rate) || 0);
    const amount = Number(it.amount) > 0 ? Number(it.amount) : Math.round(qty * rate * 100) / 100;
    return {
      ...it,
      id: it.id || `item-${idx}`,
      quantity: qty,
      rate,
      amount,
    };
  });

  const subtotal =
    Math.round(normalizedItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0) * 100) / 100;
  const discount = Math.min(subtotal, Math.max(0, Number(rawDiscount) || 0));
  const finalAmount = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
  const amountPaid =
    paymentStatus === 'paid'
      ? finalAmount
      : paymentStatus === 'unpaid'
        ? 0
        : Math.min(finalAmount, Math.max(0, Number(rawPaid) || 0));
  const remainingBalance = Math.max(0, Math.round((finalAmount - amountPaid) * 100) / 100);
  return { normalizedItems, subtotal, discount, finalAmount, amountPaid, remainingBalance };
}

export function numberToIndianWords(amount: number): string {
  const num = Math.round(Math.max(0, Number(amount) || 0));
  if (num === 0) return 'Rupees Zero Only';
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (n: number): string =>
    n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
  const threeDigits = (n: number): string =>
    n >= 100
      ? `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${twoDigits(n % 100)}` : ''}`
      : twoDigits(n);

  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `Rupees ${parts.join(' ').trim()} Only`;
}

function mapDocToExtraBill(id: string, d: Record<string, unknown>): ExtraCustomerBillRecord {
  const itemsRaw = Array.isArray(d.items) ? d.items : [];
  const items: ExtraChargeItem[] = itemsRaw.map((raw, idx) => {
    const it = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const qty = Number(it.quantity) || 1;
    const rate = Number(it.rate) || 0;
    return {
      id: String(it.id || `item-${idx}`),
      category: String(it.category || 'Broadband Service'),
      description: String(it.description || ''),
      quantity: qty,
      rate,
      amount: Number(it.amount) || qty * rate,
    };
  });
  return {
    id,
    billNumber: String(d.billNumber || d.bill_number || id),
    billDate: String(d.billDate || d.bill_date || new Date().toISOString().slice(0, 10)),
    activationDate: typeof d.activationDate === 'string' ? d.activationDate : undefined,
    customerName: String(d.customerName || d.customer_name || ''),
    customerRefId: String(d.customerRefId || d.customer_id || ''),
    mobileNumber: String(d.mobileNumber || d.mobile || ''),
    fullAddress: String(d.fullAddress || d.address || ''),
    selectedPlanOption: typeof d.selectedPlanOption === 'string' ? d.selectedPlanOption : 'custom',
    planNameRef: String(d.planNameRef || d.plan_name || ''),
    internetSpeedRef: String(d.internetSpeedRef || ''),
    planDurationRef: String(d.planDurationRef || ''),
    planExpiryDate: typeof d.planExpiryDate === 'string' ? d.planExpiryDate : undefined,
    items,
    discount: Number(d.discount) || 0,
    paymentStatus: (d.paymentStatus as 'paid' | 'partial' | 'unpaid') || 'paid',
    paymentMode: (d.paymentMode as ExtraBillPaymentMode) || 'Cash',
    amountPaid: Number(d.amountPaid) || 0,
    paymentRefNumber: String(d.paymentRefNumber || d.utr_number || ''),
    adminNotes: String(d.adminNotes || ''),
    subtotal: Number(d.subtotal) || 0,
    finalAmount: Number(d.finalAmount || d.amount) || 0,
    remainingBalance: Number(d.remainingBalance) || 0,
    recordStatus: d.recordStatus === 'cancelled' ? 'cancelled' : 'active',
    cancelReason: typeof d.cancelReason === 'string' ? d.cancelReason : undefined,
    createdAt: String(d.createdAt || d.created_at || new Date().toISOString()),
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
  };
}

export async function fetchOperatorExtraBills(
  _operatorToken?: string
): Promise<{
  ok: boolean;
  bills: ExtraCustomerBillRecord[];
  nextBillNumber: string;
  error?: string;
}> {
  const local = readLocalExtraBills();
  const db = getFirestoreDb();

  if (db) {
    try {
      const snap = await getDocs(query(collection(db, 'extra_customer_bills'), limit(200)));
      if (!snap.empty) {
        const list = snap.docs
          .map((d) => mapDocToExtraBill(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
        writeLocalExtraBills(list);
        return {
          ok: true,
          bills: list,
          nextBillNumber: generateNextExtraBillNumberClient(list),
        };
      }
    } catch {
      // Fall through to REST
    }
  }

  const restRes = await listFirestoreCollectionViaRest('extra_customer_bills', 200);
  if (restRes.ok) {
    const list = restRes.docs
      .map((d) => mapDocToExtraBill(d.id, d.data))
      .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
    if (list.length > 0) writeLocalExtraBills(list);
    const resolved = list.length ? list : local;
    return {
      ok: true,
      bills: resolved,
      nextBillNumber: generateNextExtraBillNumberClient(resolved),
    };
  }

  return {
    ok: true,
    bills: local,
    nextBillNumber: generateNextExtraBillNumberClient(local),
  };
}

async function persistExtraBillDual(
  record: ExtraCustomerBillRecord
): Promise<{ ok: boolean; error?: string }> {
  const db = getFirestoreDb();
  let sdkOk = false;
  let sdkErr = '';

  if (db) {
    try {
      await setDoc(doc(db, 'extra_customer_bills', record.id), record, { merge: true });
      sdkOk = true;
    } catch (e) {
      sdkErr = e instanceof Error ? e.message : 'Firestore SDK write error';
    }
  }

  const restExtra = await writeFirestoreDocumentViaRest(
    'extra_customer_bills',
    record.id,
    record as unknown as Record<string, unknown>
  );

  const paymentPayload: Record<string, unknown> = {
    id: `pay_${record.id}`,
    billNumber: record.billNumber,
    order_id: record.billNumber,
    tracking_id: record.billNumber,
    customer_id: record.customerRefId,
    user_id: record.customerRefId,
    customer_name: record.customerName,
    customerName: record.customerName,
    mobile: record.mobileNumber,
    address: record.fullAddress,
    plan_name: record.planNameRef || record.items[0]?.category || 'Manual Bill',
    amount: record.finalAmount,
    amount_paid: record.amountPaid,
    payment_method: record.paymentMode,
    paymentMethod: record.paymentMode,
    utr_number: record.paymentRefNumber || record.billNumber,
    status: record.paymentStatus === 'paid' ? 'completed' : 'pending',
    source: 'Manual Bill Generator',
    notes: record.adminNotes || '',
    created_at: record.createdAt,
    created_at_ms: Date.now(),
    updated_at: new Date().toISOString(),
  };

  if (db) {
    try {
      await setDoc(doc(db, 'payments', `pay_${record.id}`), paymentPayload, { merge: true });
    } catch {}
  }
  const restPay = await writeFirestoreDocumentViaRest(
    'payments',
    `pay_${record.id}`,
    paymentPayload
  );

  if (sdkOk || restExtra.ok || restPay.ok) {
    return { ok: true };
  }
  return {
    ok: false,
    error: restExtra.error || sdkErr || 'Unable to save manual bill to Firestore.',
  };
}

export async function createOperatorExtraBill(
  _operatorToken: string,
  payload: ExtraCustomerBillPayload
): Promise<{
  ok: boolean;
  bill?: ExtraCustomerBillRecord;
  nextBillNumber?: string;
  error?: string;
}> {
  const existing = readLocalExtraBills();
  const billNumber =
    (payload.billNumber || '').trim() || generateNextExtraBillNumberClient(existing);
  const calc = computeExtraBillAmounts({
    items: payload.items,
    discount: payload.discount,
    paymentStatus: payload.paymentStatus,
    amountPaid: payload.amountPaid,
  });
  const nowIso = new Date().toISOString();
  const record: ExtraCustomerBillRecord = {
    ...payload,
    items: calc.normalizedItems,
    id: billNumber.replace(/[^A-Za-z0-9_-]/g, '_'),
    billNumber,
    subtotal: calc.subtotal,
    discount: calc.discount,
    finalAmount: calc.finalAmount,
    amountPaid: calc.amountPaid,
    remainingBalance: calc.remainingBalance,
    recordStatus: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const res = await persistExtraBillDual(record);
  const updatedList = [record, ...existing.filter((b) => b.id !== record.id)];
  writeLocalExtraBills(updatedList);
  const nextBillNumber = generateNextExtraBillNumberClient(updatedList);

  if (!res.ok) {
    return { ok: false, bill: record, nextBillNumber, error: res.error };
  }
  return { ok: true, bill: record, nextBillNumber };
}

export async function updateOperatorExtraBill(
  _operatorToken: string,
  billId: string,
  payload: ExtraCustomerBillPayload
): Promise<{ ok: boolean; bill?: ExtraCustomerBillRecord; error?: string }> {
  const existing = readLocalExtraBills();
  const prev = existing.find((b) => b.id === billId);
  const calc = computeExtraBillAmounts({
    items: payload.items,
    discount: payload.discount,
    paymentStatus: payload.paymentStatus,
    amountPaid: payload.amountPaid,
  });
  const nowIso = new Date().toISOString();
  const record: ExtraCustomerBillRecord = {
    ...payload,
    items: calc.normalizedItems,
    id: billId,
    billNumber: (payload.billNumber || prev?.billNumber || billId).trim(),
    subtotal: calc.subtotal,
    discount: calc.discount,
    finalAmount: calc.finalAmount,
    amountPaid: calc.amountPaid,
    remainingBalance: calc.remainingBalance,
    recordStatus: prev?.recordStatus || 'active',
    createdAt: prev?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const res = await persistExtraBillDual(record);
  writeLocalExtraBills([record, ...existing.filter((b) => b.id !== billId)]);
  return res.ok ? { ok: true, bill: record } : { ok: false, bill: record, error: res.error };
}

export async function cancelOperatorExtraBill(
  _operatorToken: string,
  billId: string,
  reason?: string
): Promise<{ ok: boolean; bill?: ExtraCustomerBillRecord; error?: string }> {
  const existing = readLocalExtraBills();
  const target = existing.find((b) => b.id === billId);
  const updated: ExtraCustomerBillRecord | null = target
    ? {
        ...target,
        recordStatus: 'cancelled',
        cancelReason: reason || '',
        updatedAt: new Date().toISOString(),
      }
    : null;

  if (updated) {
    writeLocalExtraBills(existing.map((b) => (b.id === billId ? updated : b)));
  }

  const patch = {
    recordStatus: 'cancelled',
    cancelReason: reason || '',
    updatedAt: new Date().toISOString(),
  };
  const db = getFirestoreDb();
  let sdkOk = false;
  if (db) {
    try {
      await setDoc(doc(db, 'extra_customer_bills', billId), patch, { merge: true });
      sdkOk = true;
    } catch {}
  }
  const rest = await writeFirestoreDocumentViaRest('extra_customer_bills', billId, patch);
  const cancelledBill: ExtraCustomerBillRecord =
    updated ||
    ({
      id: billId,
      billNumber: billId,
      billDate: new Date().toISOString().slice(0, 10),
      customerName: 'Subscriber',
      customerRefId: '',
      mobileNumber: '',
      fullAddress: '',
      planNameRef: '',
      internetSpeedRef: '',
      planDurationRef: '',
      items: [],
      discount: 0,
      paymentStatus: 'unpaid',
      paymentMode: 'Cash',
      amountPaid: 0,
      paymentRefNumber: '',
      adminNotes: '',
      subtotal: 0,
      finalAmount: 0,
      remainingBalance: 0,
      recordStatus: 'cancelled',
      cancelReason: reason || '',
      createdAt: new Date().toISOString(),
    } as ExtraCustomerBillRecord);
  return sdkOk || rest.ok
    ? { ok: true, bill: cancelledBill }
    : { ok: false, bill: cancelledBill, error: rest.error };
}

export type ExtraBillPrintableInput = Omit<ExtraCustomerBillRecord, 'id' | 'createdAt'> & {
  id?: string;
  createdAt?: string;
};

export function downloadExtraCustomerBillPdf(bill: ExtraBillPrintableInput): void {
  const safeNum = (bill.billNumber || 'INV-OC').replace(/[^A-Za-z0-9_-]/g, '_');
  const statusUpper =
    bill.recordStatus === 'cancelled' ? 'CANCELLED' : bill.paymentStatus.toUpperCase();
  const base64 = buildCleanLightPdfBase64({
    fileName: `OneClick-Invoice-${safeNum}.pdf`,
    invoiceNumber: bill.billNumber,
    invoiceDate: formatExtraBillDate(bill.billDate),
    statusText: statusUpper,
    customerName: bill.customerName || 'Customer Name',
    customerId: bill.customerRefId || '—',
    mobile: bill.mobileNumber || 'Not Provided',
    address: bill.fullAddress || 'Not Provided',
    planName: bill.planNameRef || 'Custom Broadband Service',
    speedLabel: bill.internetSpeedRef || 'Standard Fiber',
    validityLabel: bill.planDurationRef || 'Standard',
    activationDate: formatExtraBillDate(bill.activationDate || bill.billDate),
    expiryDate: bill.planExpiryDate ? formatExtraBillDate(bill.planExpiryDate) : 'As per schedule',
    items: bill.items.map((it, i) => ({
      index: i + 1,
      description: it.description ? `${it.category} - ${it.description}` : it.category,
      qty: it.quantity,
      rate: it.rate,
      amount: it.amount,
    })),
    paymentMethod: bill.paymentMode,
    paymentStatus: statusUpper,
    utrRef: bill.paymentRefNumber || 'Not Provided',
    subtotal: bill.subtotal,
    discount: bill.discount,
    finalAmount: bill.finalAmount,
    amountPaid: bill.amountPaid,
    remainingBalance: bill.remainingBalance,
    amountInWords: numberToIndianWords(bill.finalAmount),
    confirmationHeading:
      bill.paymentStatus === 'paid'
        ? 'Payment Receipt Confirmed'
        : bill.paymentStatus === 'partial'
          ? 'Partial Payment Receipt Confirmed'
          : 'Payment Pending / Due Notice',
    confirmationBody:
      bill.paymentStatus === 'paid'
        ? `Received Rs. ${bill.amountPaid.toFixed(2)} in full via ${bill.paymentMode}. Balance due: Rs. 0.00.`
        : `Received Rs. ${bill.amountPaid.toFixed(2)} via ${bill.paymentMode}. Remaining balance: Rs. ${bill.remainingBalance.toFixed(2)}.`,
    adminNotes: bill.adminNotes,
  });
  triggerPdfBase64Download(`OneClick-Invoice-${safeNum}.pdf`, base64);
}

export function printExtraCustomerBill(bill: ExtraBillPrintableInput): void {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
    return;
  }
  downloadExtraCustomerBillPdf(bill);
}

export function buildExtraBillWhatsAppShareUrl(bill: ExtraBillPrintableInput): string {
  const digits = String(bill.mobileNumber || '').replace(/\D/g, '').slice(-10);
  const phonePrefix = digits.length === 10 ? `91${digits}` : '917208749934';
  const msg = [
    `*${COMPANY_INFO.legalName}*`,
    `Official Invoice: ${bill.billNumber}`,
    `Customer: ${bill.customerName}`,
    bill.planNameRef ? `Plan: ${bill.planNameRef}` : '',
    `Total Amount: ${formatINR(bill.finalAmount)} (All-Inclusive, No Extra GST)`,
    `Paid: ${formatINR(bill.amountPaid)} · Balance: ${formatINR(bill.remainingBalance)}`,
    `Status: ${bill.paymentStatus.toUpperCase()} (${bill.paymentMode})`,
    `Helpline: ${COMPANY_INFO.supportPhone}`,
  ]
    .filter(Boolean)
    .join('\n');
  return `https://wa.me/${phonePrefix}?text=${encodeURIComponent(msg)}`;
}

export async function shareExtraCustomerBill(
  bill: ExtraBillPrintableInput
): Promise<{ ok: boolean; method?: 'native' | 'clipboard' | 'whatsapp'; error?: string }> {
  const text = `${COMPANY_INFO.legalName} — Invoice ${bill.billNumber} for ${bill.customerName}: ${formatINR(bill.finalAmount)} (${bill.paymentStatus.toUpperCase()})`;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: `Invoice ${bill.billNumber}`, text });
      return { ok: true, method: 'native' };
    } catch {
      // Fallback to clipboard or WhatsApp
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    } catch {}
  }
  window.open(buildExtraBillWhatsAppShareUrl(bill), '_blank', 'noopener,noreferrer');
  return { ok: true, method: 'whatsapp' };
}
