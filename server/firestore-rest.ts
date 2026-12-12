import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from './firebase-admin.ts';

const DOCS_ROOT = `projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents`;
const REST_BASE = `https://firestore.googleapis.com/v1/${DOCS_ROOT}`;

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocumentRaw {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function fromFirestoreDoc<T = Record<string, unknown>>(doc: FirestoreDocumentRaw): (T & { id: string }) | null {
  if (!doc.name) return null;
  const parts = doc.name.split('/');
  const id = parts[parts.length - 1];
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out as T & { id: string };
}

function buildHeaders(idToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (idToken) {
    headers['Authorization'] = `Bearer ${idToken}`;
  }
  return headers;
}

export async function getFirestoreDoc<T = Record<string, unknown>>(
  collection: string,
  docId: string,
  idToken?: string
): Promise<(T & { id: string }) | null> {
  const url = `${REST_BASE}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, { headers: buildHeaders(idToken) });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore GET ${collection}/${docId} failed (${res.status}): ${text}`);
  }
  const raw = (await res.json()) as FirestoreDocumentRaw;
  return fromFirestoreDoc<T>(raw);
}

export async function listFirestoreDocs<T = Record<string, unknown>>(
  collection: string,
  options: {
    where?: { field: string; op?: 'EQUAL'; value: unknown };
    limit?: number;
  } = {},
  idToken?: string
): Promise<(T & { id: string })[]> {
  const limitNum = options.limit ?? 200;

  if (options.where) {
    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId: collection }],
      where: {
        fieldFilter: {
          field: { fieldPath: options.where.field },
          op: options.where.op || 'EQUAL',
          value: toFirestoreValue(options.where.value),
        },
      },
      limit: limitNum,
    };

    const res = await fetch(`${REST_BASE}:runQuery`, {
      method: 'POST',
      headers: buildHeaders(idToken),
      body: JSON.stringify({ structuredQuery }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore runQuery ${collection} failed (${res.status}): ${text}`);
    }
    const rows = (await res.json()) as Array<{ document?: FirestoreDocumentRaw }>;
    return rows
      .map((r) => (r.document ? fromFirestoreDoc<T>(r.document) : null))
      .filter((d): d is T & { id: string } => d !== null);
  }

  const url = `${REST_BASE}/${encodeURIComponent(collection)}?pageSize=${limitNum}`;
  const res = await fetch(url, { headers: buildHeaders(idToken) });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore LIST ${collection} failed (${res.status}): ${text}`);
  }
  const data = (await res.json()) as { documents?: FirestoreDocumentRaw[] };
  return (data.documents || [])
    .map((d) => fromFirestoreDoc<T>(d))
    .filter((d): d is T & { id: string } => d !== null);
}

export interface CommitWriteOperation {
  type: 'create' | 'update' | 'upsert';
  collection: string;
  docId: string;
  data: Record<string, unknown>;
  serverTimestampFields?: string[];
  updateMaskFields?: string[];
}

export async function commitFirestoreWrites(
  operations: CommitWriteOperation[],
  idToken?: string
): Promise<void> {
  if (operations.length === 0) return;

  const writes = operations.map((op) => {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(op.data)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }

    const write: Record<string, unknown> = {
      update: {
        name: `${DOCS_ROOT}/${op.collection}/${op.docId}`,
        fields,
      },
    };

    if (op.type === 'create') {
      write.currentDocument = { exists: false };
    } else if (op.type === 'update') {
      write.currentDocument = { exists: true };
      if (op.updateMaskFields && op.updateMaskFields.length > 0) {
        write.updateMask = { fieldPaths: op.updateMaskFields };
      }
    }

    if (op.serverTimestampFields && op.serverTimestampFields.length > 0) {
      write.updateTransforms = op.serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }

    return write;
  });

  const res = await fetch(`${REST_BASE}:commit`, {
    method: 'POST',
    headers: buildHeaders(idToken),
    body: JSON.stringify({ writes }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore commit failed (${res.status}): ${text}`);
  }
}
