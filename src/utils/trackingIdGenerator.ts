export function extractMobile10(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function getBaseTrackingId(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function generateNewBookTrackingId(
  mobile?: string,
  _existingIds?: string[]
): string {
  const suffix =
    extractMobile10(mobile).slice(-4) ||
    String(Math.floor(1000 + Math.random() * 9000));
  const stamp = String(Date.now()).slice(-6);
  return `NEWBOOK-${stamp}-${suffix}`;
}

export function generateRenewTrackingId(
  mobile?: string,
  _existingIds?: string[],
  _userId?: string
): string {
  const suffix =
    extractMobile10(mobile).slice(-4) ||
    String(Math.floor(1000 + Math.random() * 9000));
  const stamp = String(Date.now()).slice(-6);
  return `RENEW-${stamp}-${suffix}`;
}

export type TrackingMatchRecord = {
  trackingId?: string;
  tracking_id?: string;
  trackingNumber?: string;
  bookingRef?: string;
  orderId?: string;
  order_id?: string;
  transactionId?: string;
  utrNumber?: string;
  mobile?: string;
  userId?: string;
  customerId?: string;
  id?: string;
};

export function matchesTrackingQuery(
  arg1: string | TrackingMatchRecord,
  arg2: TrackingMatchRecord | string
): boolean {
  const query = typeof arg1 === 'string' ? arg1 : typeof arg2 === 'string' ? arg2 : '';
  const record =
    typeof arg1 === 'object' && arg1 !== null
      ? arg1
      : typeof arg2 === 'object' && arg2 !== null
        ? arg2
        : {};
  const q = String(query || '').trim().toLowerCase();
  if (!q) return false;
  const qDigits = extractMobile10(q);
  const candidates = [
    record.trackingId,
    record.tracking_id,
    record.trackingNumber,
    record.bookingRef,
    record.orderId,
    record.order_id,
    record.transactionId,
    record.utrNumber,
    record.userId,
    record.customerId,
    record.id,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  if (candidates.some((c) => c === q || c.includes(q))) return true;
  if (qDigits.length >= 6 && extractMobile10(record.mobile) === qDigits) return true;
  return false;
}

export function normalizeBookingWorkflowStatus(status?: string): string {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'approved' || s === 'confirmed') return 'Approved';
  if (s === 'installed' || s === 'active' || s === 'completed') return 'Installed';
  if (s === 'scheduled') return 'Scheduled';
  if (s === 'rejected' || s === 'cancelled') return 'Rejected';
  return 'Pending';
}

export function normalizeRenewalWorkflowStatus(status?: string): string {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'completed' || s === 'verified' || s === 'approved' || s === 'paid') return 'Completed';
  if (s === 'rejected' || s === 'failed') return 'Failed';
  return 'Pending';
}
