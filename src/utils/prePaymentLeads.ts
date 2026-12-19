import { BookingKycDocs, BookingGpsLocation, PrePaymentLeadRecord, PrePaymentLeadStatus } from '../types/isp';
import { writeFirestoreDocumentViaRest } from './firestoreRest';
import { sanitizeMobile10, sanitizePersonName } from './securitySanitizer';

export const OWNER_WHATSAPP_NUMBER = '917208749934';

const PRE_PAYMENT_LEADS_KEY = 'oneclick_pre_payment_leads_v1';
const leadSubscribers = new Set<(lead: PrePaymentLeadRecord) => void>();

export function getLocalCachedPrePaymentLeads(): PrePaymentLeadRecord[] {
  try {
    const raw = localStorage.getItem(PRE_PAYMENT_LEADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PrePaymentLeadRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalPrePaymentLeads(leads: PrePaymentLeadRecord[]): void {
  try {
    localStorage.setItem(PRE_PAYMENT_LEADS_KEY, JSON.stringify(leads.slice(0, 200)));
  } catch {}
}

export function subscribeInstantLocalPrePaymentLeads(
  cb: (lead: PrePaymentLeadRecord) => void
): () => void {
  leadSubscribers.add(cb);
  return () => {
    leadSubscribers.delete(cb);
  };
}

export function mergePrePaymentLeads(
  ...lists: Array<PrePaymentLeadRecord[] | undefined | null>
): PrePaymentLeadRecord[] {
  const map = new Map<string, PrePaymentLeadRecord>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.id) continue;
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) =>
      (Date.parse(b.createdAt || b.timestampIso || '') || 0) -
      (Date.parse(a.createdAt || a.timestampIso || '') || 0)
  );
}

export async function fetchOperatorPrePaymentLeads(
  _operatorToken?: string
): Promise<{ ok: boolean; leads: PrePaymentLeadRecord[]; error?: string }> {
  return {
    ok: true,
    leads: getLocalCachedPrePaymentLeads(),
  };
}

export async function submitPrePaymentLead(payload: {
  leadType?: string;
  customerName?: string;
  fullName?: string;
  mobile: string;
  email?: string;
  userId?: string;
  address?: string;
  areaOrLandmark?: string;
  pincode?: string;
  planId?: string;
  planName: string;
  speedMbps?: number;
  durationLabel?: string;
  amount: number;
  paytmUrl?: string;
  sourceLabel?: string;
  utrNumber?: string;
  screenshotDataUrl?: string;
  kycDocs?: BookingKycDocs | null;
  gpsLocation?: BookingGpsLocation | null;
  latitude?: number;
  longitude?: number;
  mapsUrl?: string;
  status?: PrePaymentLeadStatus;
  source?: string;
  notes?: string;
}): Promise<PrePaymentLeadRecord> {
  const nowIso = new Date().toISOString();
  const displayName = sanitizePersonName(payload.fullName || payload.customerName, 100) || 'Customer';
  const record: PrePaymentLeadRecord = {
    id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    leadType: payload.leadType || 'new_connection',
    customerName: displayName,
    fullName: displayName,
    mobile: sanitizeMobile10(payload.mobile),
    email: payload.email,
    userId: payload.userId,
    address: payload.address || payload.areaOrLandmark,
    areaOrLandmark: payload.areaOrLandmark || payload.address,
    pincode: payload.pincode,
    planName: payload.planName || 'OneClick Fiber Plan',
    speedMbps: payload.speedMbps,
    durationLabel: payload.durationLabel,
    amount: Number(payload.amount) || 0,
    status: payload.status || 'Filled - Payment Pending',
    utrNumber: payload.utrNumber,
    screenshotDataUrl: payload.screenshotDataUrl,
    sourceLabel: payload.sourceLabel || payload.source || 'Website',
    source: payload.source || payload.sourceLabel || 'Website',
    timestampIst: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    kycDocs: payload.kycDocs,
    gpsLocation: payload.gpsLocation,
    latitude: payload.latitude,
    longitude: payload.longitude,
    mapsUrl: payload.mapsUrl,
    createdAt: nowIso,
    updatedAt: nowIso,
    notes: payload.notes,
  };

  const merged = mergePrePaymentLeads([record], getLocalCachedPrePaymentLeads());
  saveLocalPrePaymentLeads(merged);
  for (const cb of leadSubscribers) {
    try {
      cb(record);
    } catch {}
  }

  void writeFirestoreDocumentViaRest('pre_payment_leads', record.id, {
    ...record,
    created_at: nowIso,
  }).catch(() => {});

  return record;
}

export async function updatePrePaymentLeadStatus(
  tokenOrLeadId: string,
  leadIdOrStatus: string,
  statusOrToken: PrePaymentLeadStatus | string,
  notesOrUtr?: string
): Promise<{ ok: boolean; lead?: PrePaymentLeadRecord; error?: string }> {
  const isFirstLeadId =
    tokenOrLeadId.startsWith('lead-') ||
    tokenOrLeadId.startsWith('fs-') ||
    !statusOrToken ||
    statusOrToken.startsWith('firestore-op-') ||
    statusOrToken.length > 24;
  const leadId = isFirstLeadId ? tokenOrLeadId : leadIdOrStatus;
  const status = (isFirstLeadId ? leadIdOrStatus : statusOrToken) as PrePaymentLeadStatus;
  let updatedLead: PrePaymentLeadRecord | undefined;
  const updated = getLocalCachedPrePaymentLeads().map((l) => {
    if (l.id === leadId) {
      updatedLead = {
        ...l,
        status,
        utrNumber: notesOrUtr ?? l.utrNumber,
        notes: notesOrUtr ?? l.notes,
        updatedAt: new Date().toISOString(),
      };
      return updatedLead;
    }
    return l;
  });
  saveLocalPrePaymentLeads(updated);
  return { ok: true, lead: updatedLead };
}

export function buildOwnerDirectWhatsAppUrl(params: {
  flowTitle?: string;
  fullName?: string;
  mobile?: string;
  userId?: string;
  planName?: string;
  durationLabel?: string;
  amount?: number | string;
  address?: string;
  areaOrAddress?: string;
  pincode?: string;
  sourceLabel?: string;
  referenceId?: string;
  notes?: string;
  utrNumber?: string;
  trackingId?: string;
}): string {
  const addr = [params.areaOrAddress || params.address, params.pincode].filter(Boolean).join(' - ');
  const lines = [
    `*${params.flowTitle || 'OneClick Internet Support'}*`,
    params.fullName ? `Name: ${params.fullName}` : '',
    params.mobile ? `Mobile: ${params.mobile}` : '',
    params.userId ? `User ID: ${params.userId}` : '',
    params.planName ? `Plan: ${params.planName}` : '',
    params.durationLabel ? `Duration: ${params.durationLabel}` : '',
    params.amount !== undefined ? `Amount: Rs. ${params.amount}` : '',
    params.trackingId ? `Tracking ID: ${params.trackingId}` : '',
    params.referenceId ? `Ref ID: ${params.referenceId}` : '',
    params.utrNumber ? `UTR Ref: ${params.utrNumber}` : '',
    addr ? `Address: ${addr}` : '',
    params.notes ? `Notes: ${params.notes}` : '',
  ].filter(Boolean);
  return `https://wa.me/${OWNER_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildPrePaymentCopyText(lead: PrePaymentLeadRecord): string {
  return [
    `Name: ${lead.fullName || lead.customerName}`,
    `Mobile: ${lead.mobile}`,
    lead.userId ? `User ID: ${lead.userId}` : '',
    `Plan: ${lead.planName}`,
    `Amount: Rs. ${lead.amount}`,
    `Status: ${lead.status}`,
    lead.areaOrLandmark || lead.address ? `Address: ${lead.areaOrLandmark || lead.address}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
}

export function buildPrePaymentWhatsAppUrl(lead: PrePaymentLeadRecord): string {
  const mob = sanitizeMobile10(lead.mobile);
  const name = lead.fullName || lead.customerName;
  const msg = `Hello ${name}, regarding your OneClick Internet ${lead.planName} (Rs. ${lead.amount}) request, please reply or call +91 7208749934.`;
  return mob.length === 10
    ? `https://wa.me/91${mob}?text=${encodeURIComponent(msg)}`
    : buildOwnerDirectWhatsAppUrl({
        fullName: name,
        mobile: lead.mobile,
        planName: lead.planName,
        amount: lead.amount,
      });
}

export async function autoCopyAndLogPaymentFill(params: {
  flowTitle: string;
  fullName: string;
  mobile: string;
  userId?: string;
  planName: string;
  durationLabel?: string;
  amount: number;
  address?: string;
  areaOrAddress?: string;
  sourceLabel?: string;
  referenceId?: string;
  eventSource?: string;
}): Promise<PrePaymentLeadRecord> {
  return submitPrePaymentLead({
    leadType: params.flowTitle,
    fullName: params.fullName,
    mobile: params.mobile,
    userId: params.userId,
    planName: params.planName,
    durationLabel: params.durationLabel,
    amount: params.amount,
    address: params.areaOrAddress || params.address,
    sourceLabel: params.sourceLabel || params.eventSource,
    notes: params.referenceId ? `Ref: ${params.referenceId}` : undefined,
    status: 'Filled - Payment Pending',
  });
}
