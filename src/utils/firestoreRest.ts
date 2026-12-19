import { firebaseConfig, getFirestoreRestDocumentUrl } from '../firebase';

export type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values: FirestoreRestValue[] } }
  | { mapValue: { fields: Record<string, FirestoreRestValue> } };

export function toFirestoreRestValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map((v) => toFirestoreRestValue(v)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreRestValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreRestValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return null;
  const v = val as Record<string, unknown>;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('stringValue' in v) return String(v.stringValue);
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] } | undefined)?.values;
    return Array.isArray(arr) ? arr.map(fromFirestoreRestValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFirestoreRestValue(fv);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreRestDoc(docJson: {
  name?: string;
  fields?: Record<string, unknown>;
}): { id: string; data: Record<string, unknown> } {
  const fullName = String(docJson.name || '');
  const id = fullName.split('/').pop() || '';
  const data: Record<string, unknown> = {};
  if (docJson.fields && typeof docJson.fields === 'object') {
    for (const [k, fv] of Object.entries(docJson.fields)) {
      data[k] = fromFirestoreRestValue(fv);
    }
  }
  return { id, data };
}

export function getFirestoreRestCollectionUrl(collectionName: string): string {
  const projectId = firebaseConfig.projectId || 'oneclick-internet';
  const rawDbId = (firebaseConfig.firestoreDatabaseId || '(default)').trim() || '(default)';
  const dbSegment = rawDbId === '(default)' ? '(default)' : encodeURIComponent(rawDbId);
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbSegment}/documents/${encodeURIComponent(collectionName.trim())}`;
}

export async function writeFirestoreDocumentViaRest(
  collectionName: string,
  docId: string | undefined,
  data: Record<string, unknown>
): Promise<{ ok: boolean; docId?: string; status?: number; error?: string }> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreRestValue(v);
    }
  }

  try {
    let url: string;
    let method: 'POST' | 'PATCH';
    if (docId && docId.trim()) {
      const cleanId = docId.trim();
      const baseUrl = getFirestoreRestDocumentUrl(collectionName, cleanId);
      const maskParams = Object.keys(fields)
        .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
        .join('&');
      url = maskParams ? `${baseUrl}?${maskParams}` : baseUrl;
      method = 'PATCH';
    } else {
      url = getFirestoreRestCollectionUrl(collectionName);
      method = 'POST';
    }

    const resp = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ok: false,
        status: resp.status,
        error: errText || `Firestore REST HTTP ${resp.status}`,
      };
    }

    const json = (await resp.json().catch(() => ({}))) as { name?: string };
    const savedId = String(json.name || '').split('/').pop() || docId || '';
    return { ok: true, docId: savedId, status: resp.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling Firestore REST API',
    };
  }
}

export async function listFirestoreCollectionViaRest(
  collectionName: string,
  pageSize = 200
): Promise<{
  ok: boolean;
  docs: Array<{ id: string; data: Record<string, unknown> }>;
  error?: string;
}> {
  try {
    const url = `${getFirestoreRestCollectionUrl(collectionName)}?pageSize=${pageSize}&t=${Date.now()}`;
    const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return { ok: false, docs: [], error: errText || `HTTP ${resp.status}` };
    }
    const json = (await resp.json().catch(() => ({}))) as {
      documents?: Array<{ name?: string; fields?: Record<string, unknown> }>;
    };
    const docs = Array.isArray(json.documents) ? json.documents.map(decodeFirestoreRestDoc) : [];
    return { ok: true, docs };
  } catch (err) {
    return {
      ok: false,
      docs: [],
      error: err instanceof Error ? err.message : 'Network error reading Firestore REST API',
    };
  }
}
