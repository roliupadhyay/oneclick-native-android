import type {
  BookingDocuments,
  BookingGpsLocation,
  BookingKycDocs,
  BookingUploadedDocument,
} from '../types/isp';

export type KycDocSlotKey =
  | 'aadhaarFront'
  | 'aadhaarBack'
  | 'panCard'
  | 'addressProof'
  | 'customerPhoto'
  | string;

export function isImageDataUrl(value?: string | null, fileType?: string | null): boolean {
  const v = String(value || '').trim();
  const ft = String(fileType || '').trim();
  if (ft && /^image\//i.test(ft)) return true;
  return (
    /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(v) ||
    /\.(?:png|jpe?g|webp)(?:\?|$)/i.test(v)
  );
}


export function isSafeMediaDataUrl(value?: string | null): boolean {
  const v = String(value || '').trim();
  if (!v) return false;
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(v)) return true;
  if (/^data:application\/pdf;base64,[a-zA-Z0-9+/=]+$/i.test(v)) return true;
  return /^https?:\/\//i.test(v);
}

export function buildGoogleMapsUrl(lat?: number | null, lng?: number | null): string {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return '';
  }
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function isSafeMapsUrl(url?: string | null): boolean {
  const u = String(url || '').trim();
  return /^https:\/\/(?:www\.google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl)/i.test(u);
}

export async function compressKycImageFile(
  file: File,
  maxDimOrOpts: number | { maxWidth?: number; quality?: number; allowPdf?: boolean } = 1280,
  qualityArg = 0.78
): Promise<{
  ok: boolean;
  doc: BookingUploadedDocument;
  rawDataUrl: string;
  rawMimeType: string;
  dataUrl: string;
  error?: string;
}> {
  const maxDim = typeof maxDimOrOpts === 'number' ? maxDimOrOpts : maxDimOrOpts?.maxWidth || 1280;
  const quality = typeof maxDimOrOpts === 'number' ? qualityArg : maxDimOrOpts?.quality || 0.78;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      const emptyDoc: BookingUploadedDocument = {
        fileName: file.name,
        fileType: file.type,
        mimeType: file.type,
        dataUrl: '',
      };
      resolve({
        ok: false,
        doc: emptyDoc,
        rawDataUrl: '',
        rawMimeType: file.type || '',
        dataUrl: '',
        error: 'Failed reading selected file.',
      });
    };
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      if (!file.type.startsWith('image/')) {
        const doc: BookingUploadedDocument = {
          fileName: file.name,
          fileType: file.type || 'application/octet-stream',
          mimeType: file.type,
          dataUrl,
          sizeBytes: file.size,
          fileSizeKb: sizeKb,
          uploadedAt: new Date().toISOString(),
        };
        resolve({
          ok: true,
          doc,
          rawDataUrl: dataUrl,
          rawMimeType: file.type || 'application/pdf',
          dataUrl,
        });
        return;
      }
      const img = new Image();
      img.onerror = () => {
        const doc: BookingUploadedDocument = {
          fileName: file.name,
          fileType: file.type || 'image/jpeg',
          mimeType: file.type,
          dataUrl,
          sizeBytes: file.size,
          fileSizeKb: sizeKb,
          uploadedAt: new Date().toISOString(),
        };
        resolve({
          ok: true,
          doc,
          rawDataUrl: dataUrl,
          rawMimeType: file.type || 'image/jpeg',
          dataUrl,
        });
      };
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0, w, h);
        const compressedUrl = ctx ? canvas.toDataURL('image/jpeg', quality) : dataUrl;
        const doc: BookingUploadedDocument = {
          fileName: file.name,
          fileType: 'image/jpeg',
          mimeType: 'image/jpeg',
          dataUrl: compressedUrl,
          sizeBytes: file.size,
          fileSizeKb: Math.max(1, Math.round((compressedUrl.length * 0.75) / 1024)),
          uploadedAt: new Date().toISOString(),
        };
        resolve({
          ok: true,
          doc,
          rawDataUrl: dataUrl,
          rawMimeType: file.type || 'image/jpeg',
          dataUrl: doc.dataUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function buildCompactKycDocsMap(docs?: BookingKycDocs | null): BookingKycDocs {
  if (!docs || typeof docs !== 'object') return {};
  const out: BookingKycDocs = {};
  for (const [key, val] of Object.entries(docs)) {
    if (!val) continue;
    if (typeof val === 'string') {
      if (isSafeMediaDataUrl(val)) out[key] = val;
    } else if (typeof val === 'object' && 'dataUrl' in val && val.dataUrl && isSafeMediaDataUrl(val.dataUrl)) {
      out[key] = val;
    }
  }
  return out;
}

export function kycDocsMapToBookingDocuments(
  docs?: BookingKycDocs | null,
  fallback?: BookingDocuments | null,
  _createdAt?: string
): BookingDocuments {
  return {
    ...(fallback || {}),
    ...buildCompactKycDocsMap(docs),
  };
}

export function extractNormalizedKycItems(
  record?: { kycDocs?: BookingKycDocs | null; documents?: BookingDocuments | null } | null
): Array<{
  key: string;
  slotKey: string;
  label: string;
  dataUrl: string;
  fileName: string;
  fileType: string;
  fileSizeKb?: number;
  uploadedAt?: string;
}> {
  const merged: BookingKycDocs = {
    ...(record?.documents || {}),
    ...(record?.kycDocs || {}),
  };
  const items: Array<{
    key: string;
    slotKey: string;
    label: string;
    dataUrl: string;
    fileName: string;
    fileType: string;
    fileSizeKb?: number;
    uploadedAt?: string;
  }> = [];
  for (const [slotKey, raw] of Object.entries(merged)) {
    if (!raw || slotKey === 'extractedDetails') continue;
    if (typeof raw === 'string' && isSafeMediaDataUrl(raw)) {
      const ft = raw.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg';
      items.push({
        key: slotKey,
        slotKey,
        label: slotKey,
        dataUrl: raw,
        fileName: `${slotKey}.${ft.includes('pdf') ? 'pdf' : 'jpg'}`,
        fileType: ft,
      });
    } else if (typeof raw === 'object' && 'dataUrl' in raw && raw.dataUrl && isSafeMediaDataUrl(raw.dataUrl)) {
      const doc = raw as BookingUploadedDocument;
      items.push({
        key: slotKey,
        slotKey,
        label: doc.label || slotKey,
        dataUrl: doc.dataUrl,
        fileName: doc.fileName || `${slotKey}.jpg`,
        fileType: doc.fileType || doc.mimeType || 'image/jpeg',
        fileSizeKb: doc.fileSizeKb,
        uploadedAt: doc.uploadedAt,
      });
    }
  }
  return items;
}

export function extractNormalizedGps(
  record?: { gpsLocation?: BookingGpsLocation | null } | null
): BookingGpsLocation & { mapsUrl: string; coordLabel: string } {
  const g = record?.gpsLocation;
  const lat = g?.latitude ?? g?.lat;
  const lng = g?.longitude ?? g?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return {
      ...(g || {}),
      coordLabel: g?.coordLabel || '',
      mapsUrl: g?.mapsUrl && isSafeMapsUrl(g.mapsUrl) ? g.mapsUrl : '',
    };
  }
  return {
    ...g,
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    coordLabel: g?.coordLabel || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    mapsUrl: g?.mapsUrl && isSafeMapsUrl(g.mapsUrl) ? g.mapsUrl : buildGoogleMapsUrl(lat, lng),
  };
}
