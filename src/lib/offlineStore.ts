import { KhataBackup } from '../types/khata';

const DB_NAME = 'khata_offline_db_v1';
const STORE_NAME = 'backups';
const CURRENT_KEY = 'current_backup';
const META_KEY = 'khata_meta_cache_v1';
const SYNC_CHANNEL_NAME = 'khata_live_sync_v1';

export type LiveSyncEvent =
  | { type: 'backup_updated'; backup: KhataBackup; meta: OfflineBackupMeta; senderId: string }
  | { type: 'meta_updated'; meta: OfflineBackupMeta; senderId: string }
  | { type: 'backup_cleared'; senderId: string };

const TAB_SENDER_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2)}`;

function postLiveSync(event: LiveSyncEvent): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage(event);
      ch.close();
    }
  } catch {
    // ignore unsupported environments
  }
}

export function subscribeLiveSync(onEvent: (event: LiveSyncEvent) => void): () => void {
  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.onmessage = (e: MessageEvent<LiveSyncEvent>) => {
        if (e.data && e.data.senderId !== TAB_SENDER_ID) {
          onEvent(e.data);
        }
      };
    }
  } catch {
    ch = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === META_KEY && e.newValue) {
      try {
        const meta = JSON.parse(e.newValue) as OfflineBackupMeta;
        onEvent({ type: 'meta_updated', meta, senderId: 'storage' });
      } catch {
        // ignore malformed JSON
      }
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      ch?.close();
    } catch {
      // ignore
    }
  };
}

export interface OfflineBackupMeta {
  savedAt: string;
  lastDriveBackupAt?: string;
  lastDriveFileName?: string;
  sourceLabel: string;
  bytes: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBackupLocally(backup: KhataBackup, sourceLabel = 'Saved offline'): Promise<OfflineBackupMeta> {
  const jsonStr = JSON.stringify(backup);
  const bytes = new Blob([jsonStr]).size;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(backup, CURRENT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();

  const existing = getOfflineMeta();
  const meta: OfflineBackupMeta = {
    savedAt: new Date().toISOString(),
    lastDriveBackupAt: existing?.lastDriveBackupAt,
    lastDriveFileName: existing?.lastDriveFileName,
    sourceLabel,
    bytes,
  };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota errors on metadata
  }
  postLiveSync({ type: 'backup_updated', backup, meta, senderId: TAB_SENDER_ID });
  return meta;
}

export async function loadBackupLocally(): Promise<KhataBackup | null> {
  try {
    const db = await openDb();
    const result = await new Promise<KhataBackup | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(CURRENT_KEY);
      req.onsuccess = () => resolve(req.result as KhataBackup | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result || null;
  } catch {
    return null;
  }
}

export function getOfflineMeta(): OfflineBackupMeta | null {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineBackupMeta;
  } catch {
    return null;
  }
}

export function recordDriveBackupMeta(fileName: string): OfflineBackupMeta | null {
  const existing = getOfflineMeta();
  if (!existing) return null;
  const updated: OfflineBackupMeta = {
    ...existing,
    lastDriveBackupAt: new Date().toISOString(),
    lastDriveFileName: fileName,
  };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  postLiveSync({ type: 'meta_updated', meta: updated, senderId: TAB_SENDER_ID });
  return updated;
}

export async function clearLocalBackup(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(CURRENT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  localStorage.removeItem(META_KEY);
  postLiveSync({ type: 'backup_cleared', senderId: TAB_SENDER_ID });
}
