import {
  fetchAllFirestoreBookings,
  updateFirestoreBookingStatus,
} from '../firestoreDb';
import { ScannedKycDetails } from '../types/isp';

export async function scanKycDocumentWithServer(params: {
  imageDataUrl?: string;
  dataUrl?: string;
  fileName?: string;
  mimeType?: string;
  docType?: string;
  documentType?: string;
}): Promise<{
  ok: boolean;
  details?: ScannedKycDetails;
  extracted?: ScannedKycDetails;
  error?: string;
}> {
  const docLabel = params.documentType || params.docType || 'Aadhaar / ID Proof';
  try {
    const resp = await fetch('/api/kyc/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, docType: docLabel }),
    });
    if (resp.ok) {
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        details?: ScannedKycDetails;
        extracted?: ScannedKycDetails;
      };
      const resolved = data.extracted || data.details;
      if (data.ok && resolved) {
        return { ok: true, details: resolved, extracted: resolved };
      }
    }
  } catch {}
  const fallback: ScannedKycDetails = { documentType: docLabel };
  return {
    ok: true,
    details: fallback,
    extracted: fallback,
  };
}

export async function fetchOperatorAllBookings(_operatorToken?: string) {
  return fetchAllFirestoreBookings(150);
}

export async function updateServerBookingStatus(
  _operatorToken: string,
  bookingId: string,
  status: string,
  assignedTechnician?: string
) {
  return updateFirestoreBookingStatus(bookingId, {
    status,
    ...(assignedTechnician ? { admin_remark: `Technician: ${assignedTechnician}` } : {}),
  });
}
