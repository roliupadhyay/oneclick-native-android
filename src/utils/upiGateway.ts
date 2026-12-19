import { COMPANY_INFO } from '../data/ispData';
import {
  fetchAllFirestorePayments,
  fetchFirestoreBankSmsLogs,
  fetchFirestorePaymentsForUser,
  FirestoreBankSmsLogRow,
  FirestorePaymentRow,
  getCachedFirestorePayments,
  normalizePaymentStatus,
  submitCustomUpiPaymentToFirestore,
  subscribeToFirestorePaymentChanges,
  updateFirestorePaymentDecision,
} from '../firestoreDb';

export const ZERO_FEE_UPI_ID = '7208749934@ptsbi';
export const ZERO_FEE_UPI_PAYEE = COMPANY_INFO.merchantName || 'ONECLICK INTERNET';

export type ZeroFeeUpiStatus = 'pending' | 'completed' | 'rejected';

export interface ZeroFeeUpiPaymentRecord {
  id: string;
  orderId: string;
  trackingId?: string;
  userId?: string;
  userEmail: string;
  customerName?: string;
  mobile?: string;
  customerMobile?: string;
  address?: string;
  planName: string;
  amount: number;
  utrNumber: string;
  paymentMethod?: string;
  status: ZeroFeeUpiStatus;
  adminRemark?: string;
  rejectionReason?: string;
  planActivated?: boolean;
  verifiedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export type BankSmsLogRecord = FirestoreBankSmsLogRow;

function mapRow(row: FirestorePaymentRow): ZeroFeeUpiPaymentRecord {
  const status = normalizePaymentStatus(row.status);
  return {
    id: String(row.id || row.order_id),
    orderId: row.order_id,
    trackingId: row.tracking_id,
    userId: row.user_id,
    userEmail: row.user_email,
    customerName: row.customer_name,
    mobile: row.mobile,
    customerMobile: row.mobile,
    address: row.address,
    planName: row.plan_name,
    amount: row.amount,
    utrNumber: row.utr_number,
    paymentMethod: row.payment_method,
    status,
    adminRemark: row.admin_remark,
    rejectionReason: status === 'rejected' ? row.admin_remark : undefined,
    planActivated: status === 'completed',
    verifiedBy: (row as { verified_by?: string }).verified_by,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at,
  };
}

export function buildUpiQrPayload(amount: number, note = 'OneClick Internet'): string {
  const cleanAmt = Math.max(1, Number(amount) || 1).toFixed(2);
  return `upi://pay?pa=${encodeURIComponent(ZERO_FEE_UPI_ID)}&pn=${encodeURIComponent(ZERO_FEE_UPI_PAYEE)}&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(note)}`;
}

export async function submitZeroFeeUpiPayment(payload: {
  orderId?: string;
  trackingId?: string;
  orderType?: 'new_connection' | 'plan_renewal' | string;
  userId?: string;
  userEmail: string;
  customerName?: string;
  customerMobile?: string;
  address?: string;
  planName: string;
  amount: number;
  utrNumber: string;
}): Promise<{
  ok: boolean;
  autoApproved: boolean;
  record?: ZeroFeeUpiPaymentRecord;
  payment?: ZeroFeeUpiPaymentRecord;
  error?: string;
}> {
  const normalizedOrderType: 'new_connection' | 'plan_renewal' =
    payload.orderType === 'new_connection' ? 'new_connection' : 'plan_renewal';
  const res = await submitCustomUpiPaymentToFirestore({
    ...payload,
    orderType: normalizedOrderType,
  });
  const mapped = res.payment ? mapRow(res.payment) : undefined;
  return {
    ok: res.ok,
    autoApproved: res.autoApproved,
    record: mapped,
    payment: mapped,
    error: res.error,
  };
}

export async function fetchZeroFeeUpiPaymentsForCustomer(params: {
  orderId?: string;
  utrNumber?: string;
  userEmail?: string;
  userId?: string;
  mobile?: string;
}): Promise<ZeroFeeUpiPaymentRecord[]> {
  const rows = await fetchFirestorePaymentsForUser(params);
  return rows.map(mapRow);
}

export function getCachedAdminZeroFeeUpiQueue(): ZeroFeeUpiPaymentRecord[] {
  return getCachedFirestorePayments().map(mapRow);
}

export async function fetchAdminZeroFeeUpiQueue(): Promise<{
  payments: ZeroFeeUpiPaymentRecord[];
  smsLogs: BankSmsLogRecord[];
}> {
  const [payments, smsLogs] = await Promise.all([
    fetchAllFirestorePayments(150),
    fetchFirestoreBankSmsLogs(50),
  ]);
  return {
    payments: payments.map(mapRow),
    smsLogs,
  };
}

export async function decideAdminZeroFeeUpiPayment(
  row: ZeroFeeUpiPaymentRecord,
  decision: 'approve' | 'pending' | 'reject' | 'completed' | 'rejected'
): Promise<{ ok: boolean; error?: string }> {
  const mappedDecision: 'approve' | 'reject' =
    decision === 'reject' || decision === 'rejected' ? 'reject' : 'approve';
  return updateFirestorePaymentDecision(
    {
      id: row.id,
      order_id: row.orderId,
      tracking_id: row.trackingId,
      utr_number: row.utrNumber,
      admin_remark: row.adminRemark,
    },
    mappedDecision
  );
}

export function subscribeToUpiPaymentUpdates(options: {
  orderId?: string;
  userEmail?: string;
  onPaymentChange: (payment: ZeroFeeUpiPaymentRecord) => void;
}): () => void {
  return subscribeToFirestorePaymentChanges({
    orderId: options.orderId,
    userEmail: options.userEmail,
    onEvent: (row: FirestorePaymentRow) => {
      const mapped = mapRow(row);
      if (!options.orderId || mapped.orderId === options.orderId) {
        options.onPaymentChange(mapped);
      }
    },
  });
}
