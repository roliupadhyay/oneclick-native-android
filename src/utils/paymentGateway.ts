import { BROADBAND_PLANS, COMPANY_INFO, ONE_IPTV_PACKS } from '../data/ispData';
import { PAYTM_LINK_CATALOG } from '../data/paytmCatalog';
import {
  BillRecord,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
} from '../types/isp';
import {
  fetchAllFirestorePayments,
  updateFirestorePaymentDecision,
} from '../firestoreDb';
import { launchExternalUrl } from './nativeAppBridge';

const DEFAULT_UPI_ID = '7208749934@ptsbi';
const DEFAULT_PAYEE_NAME = COMPANY_INFO.merchantName || 'OneClick Internet Broadband Services';

const DEFAULT_PAYTM_LINKS_MAP: Record<string, string> = Object.fromEntries(
  PAYTM_LINK_CATALOG.map((item) => [item.key, ''])
);

export interface GoogleAccountProfile {
  email: string;
  name: string;
  picture?: string;
  uid?: string;
}

export interface PaytmSessionInfo {
  orderId: string;
  trackingNumber?: string;
  paytmLinkUrl: string;
  amount: number;
  planName: string;
  linkMode?:
    | 'api_created'
    | 'plan_exact'
    | 'booking_exact'
    | 'amount_exact'
    | 'variable_fallback'
    | 'unconfigured'
    | string;
  configured?: boolean;
  paytmTxnId?: string;
  paytmOrderId?: string;
  bankTxnId?: string;
  paymentMode?: string;
  verifiedBy?: string;
  failureReason?: string;
  status:
    | 'INITIATED'
    | 'PENDING'
    | 'COMPLETED'
    | 'FAILED'
    | 'CANCELLED'
    | 'initiated'
    | 'pending'
    | 'pending_verification'
    | 'success'
    | 'failed'
    | 'cancelled';
  createdAt: string;
}

export interface PaytmVerificationProof {
  verified?: boolean;
  orderId?: string;
  utrNumber?: string;
  utrAvailable?: boolean;
  paytmTxnId?: string;
  paytmOrderId?: string;
  bankTxnId?: string;
  txnDate?: string;
  paymentMode?: string;
  planActivated?: boolean;
  activatedStartDate?: string;
  activatedExpiryDate?: string;
  verifiedBy?: string;
  paytmReference?: string;
  bankReferenceNumber?: string;
  verifiedVia?: string;
}

export function extractUtrAndRefFromText(raw: string): {
  utrNumber: string;
  bankReferenceNumber: string;
  cleanedRef: string;
} {
  const cleaned = String(raw || '').trim();
  const utrMatch = cleaned.match(/\b(\d{12})\b/);
  return {
    utrNumber: utrMatch ? utrMatch[1] : '',
    bankReferenceNumber: cleaned,
    cleanedRef: cleaned,
  };
}

export function resolvePaytmUrlForPlan(planName: string, amount: number): string {
  const lower = String(planName || '').toLowerCase();
  for (const plan of BROADBAND_PLANS) {
    for (const rate of plan.tenureRates) {
      if (rate.totalPrice === amount || lower.includes(`${plan.speedMbps}`)) {
        const key = `fiber_${plan.speedMbps}_${rate.months}m`;
        if (DEFAULT_PAYTM_LINKS_MAP[key]) return DEFAULT_PAYTM_LINKS_MAP[key];
      }
    }
  }
  for (const pack of ONE_IPTV_PACKS) {
    if (lower.includes(pack.name.toLowerCase()) || pack.price === amount) {
      if (DEFAULT_PAYTM_LINKS_MAP[pack.id]) return DEFAULT_PAYTM_LINKS_MAP[pack.id];
    }
  }
  return `upi://pay?pa=${encodeURIComponent(DEFAULT_UPI_ID)}&pn=${encodeURIComponent(DEFAULT_PAYEE_NAME)}&am=${Number(amount || 300).toFixed(2)}&cu=INR`;
}

export async function createPaytmPaymentSession(
  payload: {
    paymentType: string;
    billId?: string;
    planName: string;
    amount: number;
    customerMobile?: string;
    customerName?: string;
    customerId?: string;
    customerUserId?: string;
    userId?: string;
    speedMbps?: number;
    planValidityMonths?: number;
    months?: number;
    planValidity?: string;
    planExpiryDate?: string;
    trackingNumber?: string;
    source?: string;
  },
  _authToken?: string
): Promise<{
  ok: boolean;
  session?: PaytmSessionInfo;
  error?: string;
  errorCode?: string;
  existingPayment?: CustomerPaymentRecord;
}> {
  const orderId = `OCPTM-${Date.now().toString().slice(-8)}`;
  const url = resolvePaytmUrlForPlan(payload.planName, Number(payload.amount) || 300);
  const trackingNumber = payload.trackingNumber || orderId;
  return {
    ok: true,
    session: {
      orderId,
      trackingNumber,
      paytmLinkUrl: url,
      amount: Number(payload.amount) || 0,
      planName: payload.planName,
      linkMode: payload.paymentType === 'new_connection' ? 'booking_exact' : 'variable_fallback',
      configured: true,
      status: 'INITIATED',
      createdAt: new Date().toISOString(),
    },
  };
}

export async function verifyPaytmPaymentSession(
  payload: {
    orderId: string;
    paytmReference: string;
    customerMobile?: string;
    customerId?: string;
    customerUserId?: string;
    userId?: string;
  },
  _authToken?: string
): Promise<{
  ok: boolean;
  verified: boolean;
  status: 'pending' | 'pending_verification' | 'success' | 'failed' | 'cancelled';
  message?: string;
  payment?: CustomerPaymentRecord;
  session?: PaytmSessionInfo;
  proof?: PaytmVerificationProof;
  error?: string;
}> {
  const { utrNumber, cleanedRef } = extractUtrAndRefFromText(payload.paytmReference);
  if (!utrNumber && cleanedRef.length < 6) {
    return {
      ok: false,
      verified: false,
      status: 'failed',
      error: 'Please enter a valid 12-digit UTR or Paytm Transaction Ref.',
    };
  }
  return {
    ok: true,
    verified: false,
    status: 'pending_verification',
    message: 'Payment reference submitted for Billing Desk / Paytm confirmation.',
    proof: {
      verified: false,
      orderId: payload.orderId,
      utrNumber: utrNumber || cleanedRef,
      utrAvailable: Boolean(utrNumber),
      paytmOrderId: payload.orderId,
      paytmTxnId: !utrNumber ? cleanedRef : undefined,
      paytmReference: cleanedRef,
      verifiedVia: 'customer_utr_submitted',
    },
  };
}

export async function fetchPaytmSessionStatus(
  orderId: string,
  _authToken?: string,
  _meta?: Record<string, unknown>
): Promise<{
  ok: boolean;
  verified?: boolean;
  status: 'pending' | 'pending_verification' | 'success' | 'failed' | 'cancelled';
  message?: string;
  payment?: CustomerPaymentRecord;
  session?: PaytmSessionInfo;
  error?: string;
}> {
  return {
    ok: true,
    verified: false,
    status: 'pending',
    session: {
      orderId,
      paytmLinkUrl: resolvePaytmUrlForPlan('Fiber Plan', 500),
      amount: 0,
      planName: 'OneClick Fiber',
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
  };
}

export async function cancelPaytmPaymentSession(
  orderId: string,
  _authToken?: string,
  _meta?: Record<string, unknown>,
  reason?: string
): Promise<{ ok: boolean; session?: PaytmSessionInfo; error?: string }> {
  return {
    ok: true,
    session: {
      orderId,
      paytmLinkUrl: '',
      amount: 0,
      planName: 'Cancelled',
      status: 'cancelled',
      failureReason: reason || 'Cancelled by customer',
      createdAt: new Date().toISOString(),
    },
  };
}

export function launchExternalPaytmUrl(url: string): boolean {
  if (!url || (!url.startsWith('https://') && !url.startsWith('upi://'))) return false;
  launchExternalUrl(url);
  return true;
}

export function launchWhatsappUrl(url: string): void {
  if (url) launchExternalUrl(url);
}

export async function requestCustomerSessionToken(params: {
  mobile?: string;
  customerId: string;
  userId: string;
}): Promise<string> {
  return `cust-${params.userId || params.customerId}-${Date.now()}`;
}

export async function fetchServerPaymentsForAccount(
  _customerId: string,
  _token?: string
): Promise<CustomerPaymentRecord[]> {
  return [];
}

export async function signOutGoogleUser(): Promise<void> {}

export async function fetchOperatorAllPayments(
  _token?: string
): Promise<CustomerPaymentRecord[]> {
  const rows = await fetchAllFirestorePayments(150);
  return rows.map((r) => ({
    id: String(r.id || r.order_id),
    trackingId: r.tracking_id,
    trackingNumber: r.tracking_id,
    orderId: r.order_id,
    userId: r.user_id,
    customerName: r.customer_name || 'Subscriber',
    mobile: r.mobile || '',
    email: r.user_email,
    address: r.address,
    planName: r.plan_name,
    amount: r.amount,
    paymentMethod: r.payment_method,
    utrNumber: r.utr_number,
    status:
      r.status === 'completed'
        ? 'completed'
        : r.status === 'rejected'
          ? 'rejected'
          : 'pending',
    adminRemark: r.admin_remark,
    createdAt: r.created_at || new Date().toISOString(),
  }));
}

export async function fetchPaytmLinksConfig(
  _token?: string
): Promise<{
  ok: boolean;
  links: Record<string, string>;
  configuredCount: number;
  totalSlots: number;
  merchantApiConfigured: boolean;
  error?: string;
}> {
  return {
    ok: true,
    links: { ...DEFAULT_PAYTM_LINKS_MAP },
    configuredCount: 0,
    totalSlots: PAYTM_LINK_CATALOG.length,
    merchantApiConfigured: false,
  };
}

export async function saveOperatorPaytmLinks(
  _token: string,
  links: Record<string, string>
): Promise<{
  ok: boolean;
  links?: Record<string, string>;
  configuredCount?: number;
  error?: string;
}> {
  const cleanCount = Object.values(links || {}).filter((v) => String(v || '').trim()).length;
  return { ok: true, links, configuredCount: cleanCount };
}

export async function verifyOperatorPaymentStatus(
  _token: string,
  paymentId: string,
  status: 'completed' | 'rejected' | 'success' | 'failed',
  adminRemark?: string,
  realRefs?: {
    utrNumber?: string;
    bankReferenceNumber?: string;
    transactionRef?: string;
  }
): Promise<{ ok: boolean; payment?: CustomerPaymentRecord; error?: string }> {
  const decision = status === 'completed' || status === 'success' ? 'approve' : 'reject';
  const res = await updateFirestorePaymentDecision(
    {
      id: paymentId,
      order_id: paymentId,
      utr_number: realRefs?.utrNumber,
      admin_remark: adminRemark,
    },
    decision
  );
  return {
    ok: res.ok,
    error: res.error,
  };
}

export function buildBookingDispatchLinks(booking: ConnectionRequest): {
  ownerWhatsappUrl: string;
  customerWhatsappUrl: string;
  ownerPhone: string;
  customerPhone: string;
  trackingNumber: string;
  ownerSmsUrl: string;
  customerSmsUrl: string;
  ownerMailtoUrl: string;
} {
  const tracking = booking.trackingId || booking.trackingNumber || booking.bookingRef || booking.id;
  const ownerPhone = COMPANY_INFO.supportPhone;
  const ownerMsg = `*New Fiber Connection Booking*\nTracking ID: ${tracking}\nName: ${booking.fullName}\nMobile: ${booking.mobile}\nPlan: ${booking.planName}\nAddress: ${booking.address} (${booking.pincode})`;
  const custMsg = `Hello ${booking.fullName}, your OneClick Internet booking (${tracking}) for ${booking.planName} is received! For updates call +91 7208749934.`;
  const cleanCustMob = (booking.mobile || '').replace(/\D/g, '').slice(-10);
  const custDisplayPhone = cleanCustMob.length === 10 ? `+91 ${cleanCustMob}` : booking.mobile;
  return {
    ownerWhatsappUrl: `https://wa.me/917208749934?text=${encodeURIComponent(ownerMsg)}`,
    customerWhatsappUrl:
      cleanCustMob.length === 10
        ? `https://wa.me/91${cleanCustMob}?text=${encodeURIComponent(custMsg)}`
        : `https://wa.me/917208749934?text=${encodeURIComponent(custMsg)}`,
    ownerPhone,
    customerPhone: custDisplayPhone,
    trackingNumber: tracking,
    ownerSmsUrl: `sms:+917208749934?body=${encodeURIComponent(ownerMsg)}`,
    customerSmsUrl: cleanCustMob
      ? `sms:+91${cleanCustMob}?body=${encodeURIComponent(custMsg)}`
      : `sms:?body=${encodeURIComponent(custMsg)}`,
    ownerMailtoUrl: `mailto:${COMPANY_INFO.supportEmail}?subject=${encodeURIComponent(`New Connection Booking ${tracking}`)}&body=${encodeURIComponent(ownerMsg)}`,
  };
}

export function buildBillDispatchLinks(
  bill: BillRecord,
  customer?: CustomerAccount
): {
  ownerWhatsappUrl: string;
  customerWhatsappUrl: string;
  trackingNumber: string;
  ownerPhone: string;
  customerPhone: string;
} {
  const tracking = bill.trackingNumber || bill.invoiceNumber;
  const custName = customer?.name || bill.customerName;
  const custMob = (customer?.mobile || bill.customerMobile || '').replace(/\D/g, '').slice(-10);
  const msg = `*${COMPANY_INFO.legalName}*\nInvoice: ${bill.invoiceNumber}\nCustomer: ${custName}\nPlan: ${bill.planName}\nAmount: Rs. ${bill.totalAmount}\nStatus: ${String(bill.status).toUpperCase()}`;
  return {
    ownerWhatsappUrl: `https://wa.me/917208749934?text=${encodeURIComponent(msg)}`,
    customerWhatsappUrl:
      custMob.length === 10
        ? `https://wa.me/91${custMob}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/917208749934?text=${encodeURIComponent(msg)}`,
    trackingNumber: tracking,
    ownerPhone: COMPANY_INFO.supportPhone,
    customerPhone: custMob.length === 10 ? `+91 ${custMob}` : COMPANY_INFO.supportPhone,
  };
}
