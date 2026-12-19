import { COMPANY_INFO } from '../data/ispData';

export type PhonePeOrderType = 'new_connection' | 'plan_renewal' | 'iptv' | string;
export type PhonePeOrderState =
  | 'COMPLETED'
  | 'PENDING'
  | 'FAILED'
  | 'INITIATED'
  | 'UNCONFIGURED';

export interface PhonePeOrderRecord {
  merchantOrderId: string;
  orderType: PhonePeOrderType;
  planId: string;
  planName: string;
  speedMbps: number;
  validityLabel: string;
  validityDays: number;
  amountInr: number;
  fullName: string;
  mobile: string;
  userId?: string;
  address: string;
  pincode: string;
  state: PhonePeOrderState;
  transactionId?: string;
  paymentMode?: string;
  createdAt?: string;
  createdAtIso?: string;
  updatedAt?: string;
  updatedAtIso?: string;
  verifiedAtIso?: string;
  synced?: boolean;
  syncedToStore?: boolean;
}

const PHONEPE_ORDERS_KEY = 'oneclick_phonepe_orders_v1';

export function getSavedPhonePeOrders(): PhonePeOrderRecord[] {
  try {
    const raw = localStorage.getItem(PHONEPE_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PhonePeOrderRecord[]) : [];
  } catch {
    return [];
  }
}

export function savePhonePeOrder(order: PhonePeOrderRecord): PhonePeOrderRecord {
  const existing = getSavedPhonePeOrders().filter(
    (o) => o.merchantOrderId !== order.merchantOrderId
  );
  const next = [order, ...existing].slice(0, 100);
  try {
    localStorage.setItem(PHONEPE_ORDERS_KEY, JSON.stringify(next));
  } catch {}
  return order;
}

export function findPhonePeOrder(orderIdOrMobile: string): PhonePeOrderRecord | undefined {
  const clean = orderIdOrMobile.trim().toLowerCase();
  return getSavedPhonePeOrders().find(
    (o) =>
      o.merchantOrderId.toLowerCase() === clean ||
      (o.transactionId || '').toLowerCase() === clean ||
      o.mobile.endsWith(clean)
  );
}

export function markPhonePeOrderSynced(merchantOrderId: string): void {
  const next = getSavedPhonePeOrders().map((o) =>
    o.merchantOrderId === merchantOrderId
      ? { ...o, synced: true, syncedToStore: true }
      : o
  );
  try {
    localStorage.setItem(PHONEPE_ORDERS_KEY, JSON.stringify(next));
  } catch {}
}

export function isValidPhonePeRedirectUrl(url?: string | null): boolean {
  const val = String(url || '').trim();
  return /^https:\/\/([a-z0-9-]+\.)?phonepe\.com\//i.test(val);
}

export async function initiatePhonePeCheckout(payload: {
  orderType: PhonePeOrderType;
  planId: string;
  planName: string;
  speedMbps: number;
  validityLabel?: string;
  validityDays?: number;
  amountInr: number;
  fullName: string;
  mobile: string;
  userId?: string;
  address: string;
  pincode?: string;
}): Promise<{
  ok: boolean;
  configured?: boolean;
  redirectUrl?: string;
  order?: PhonePeOrderRecord;
  error?: string;
}> {
  const merchantOrderId = `OCPP-${Date.now().toString().slice(-8)}`;
  const order: PhonePeOrderRecord = {
    merchantOrderId,
    orderType: payload.orderType,
    planId: payload.planId,
    planName: payload.planName,
    speedMbps: payload.speedMbps,
    validityLabel: payload.validityLabel || '30 Days',
    validityDays: payload.validityDays || 30,
    amountInr: payload.amountInr,
    fullName: payload.fullName,
    mobile: payload.mobile,
    userId: payload.userId,
    address: payload.address,
    pincode: payload.pincode || '421306',
    state: 'INITIATED',
    createdAt: new Date().toISOString(),
  };
  savePhonePeOrder(order);

  try {
    const resp = await fetch('/api/phonepe/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, merchantOrderId }),
    });
    if (resp.ok) {
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        redirectUrl?: string;
        error?: string;
      };
      if (data.ok && data.redirectUrl && isValidPhonePeRedirectUrl(data.redirectUrl)) {
        return { ok: true, configured: true, redirectUrl: data.redirectUrl, order };
      }
    }
  } catch {}

  return {
    ok: false,
    configured: false,
    order,
    error:
      'PhonePe automated checkout gateway is offline. Use Zero-Fee UPI QR / Direct UPI App below.',
  };
}

export async function verifyPhonePeOrderStatus(merchantOrderId: string): Promise<{
  ok: boolean;
  configured?: boolean;
  state: PhonePeOrderState;
  order?: PhonePeOrderRecord;
  error?: string;
}> {
  const existing = findPhonePeOrder(merchantOrderId);
  try {
    const resp = await fetch(
      `/api/phonepe/status?merchantOrderId=${encodeURIComponent(merchantOrderId)}`
    );
    if (resp.ok) {
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        configured?: boolean;
        state?: PhonePeOrderState;
        order?: PhonePeOrderRecord;
      };
      if (data.order) {
        savePhonePeOrder(data.order);
        return {
          ok: Boolean(data.ok),
          configured: data.configured ?? true,
          state: data.order.state,
          order: data.order,
        };
      }
    }
  } catch {}
  return {
    ok: Boolean(existing),
    configured: false,
    state: existing?.state || 'PENDING',
    order: existing,
  };
}

export function downloadPhonePeReceiptHtml(order: PhonePeOrderRecord): void {
  const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Receipt ${order.merchantOrderId}</title></head><body style="font-family:Arial,sans-serif;background:#fff;color:#0f172a;padding:24px;"><h2>${COMPANY_INFO.legalName}</h2><p>Order: ${order.merchantOrderId}</p><p>Customer: ${order.fullName} (${order.mobile})</p><p>Plan: ${order.planName}</p><p>Amount: Rs. ${order.amountInr}</p><p>Status: ${order.state}</p></body></html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `OneClick-Receipt-${order.merchantOrderId}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
