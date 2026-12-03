import type { SapRow, SnapshotMeta } from '../types/logistics';

const DB_NAME = 'ocasa_rc60_cache_v1';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_ROWS = 'snapshot_rows';

interface SnapshotRowRecord {
  snapshotId: string;
  rows: SapRow[];
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_ROWS)) {
          db.createObjectStore(STORE_ROWS, { keyPath: 'snapshotId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadCachedSession(): Promise<{
  snapshots: SnapshotMeta[];
  rows: SapRow[];
}> {
  const db = await openCacheDb();
  if (!db) return { snapshots: [], rows: [] };

  try {
    return await new Promise((resolve) => {
      const tx = db.transaction([STORE_SNAPSHOTS, STORE_ROWS], 'readonly');
      const snapReq = tx.objectStore(STORE_SNAPSHOTS).getAll();
      const rowsReq = tx.objectStore(STORE_ROWS).getAll();

      let snapshots: SnapshotMeta[] = [];
      let rowRecords: SnapshotRowRecord[] = [];

      snapReq.onsuccess = () => {
        snapshots = (snapReq.result as SnapshotMeta[]) || [];
      };
      rowsReq.onsuccess = () => {
        rowRecords = (rowsReq.result as SnapshotRowRecord[]) || [];
      };

      tx.oncomplete = () => {
        db.close();
        const validSnapIds = new Set(snapshots.map((s) => s.id));
        const allRows: SapRow[] = [];
        for (const rec of rowRecords) {
          if (validSnapIds.has(rec.snapshotId) && Array.isArray(rec.rows)) {
            for (const row of rec.rows) {
              allRows.push(row);
            }
          }
        }
        snapshots.sort((a, b) => b.timestampMs - a.timestampMs);
        resolve({ snapshots, rows: allRows });
      };

      tx.onerror = () => {
        db.close();
        resolve({ snapshots: [], rows: [] });
      };
      tx.onabort = () => {
        db.close();
        resolve({ snapshots: [], rows: [] });
      };
    });
  } catch {
    db.close();
    return { snapshots: [], rows: [] };
  }
}

export async function saveSnapshotsToCache(
  snapshots: SnapshotMeta[],
  rows: SapRow[]
): Promise<void> {
  if (snapshots.length === 0) return;
  const db = await openCacheDb();
  if (!db) return;

  const rowsBySnap = new Map<string, SapRow[]>();
  for (const s of snapshots) {
    rowsBySnap.set(s.id, []);
  }
  for (const r of rows) {
    const bucket = rowsBySnap.get(r.snapshotId);
    if (bucket) bucket.push(r);
  }

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_SNAPSHOTS, STORE_ROWS], 'readwrite');
      const snapStore = tx.objectStore(STORE_SNAPSHOTS);
      const rowStore = tx.objectStore(STORE_ROWS);

      for (const snap of snapshots) {
        snapStore.put(snap);
        rowStore.put({
          snapshotId: snap.id,
          rows: rowsBySnap.get(snap.id) || [],
        });
      }

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    db.close();
  }
}

export async function clearCachedSession(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_SNAPSHOTS, STORE_ROWS], 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).clear();
      tx.objectStore(STORE_ROWS).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    db.close();
  }
}
