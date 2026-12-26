import type { TaskAttachment } from '../types.ts';
import { uid } from './utils.ts';

export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

const DB_NAME = 'maham-files';
const DB_VERSION = 1;
const STORE = 'files';

export const fileSizeText = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
};

export type AttachmentErrorKey = 'fileTooBig' | 'fileEmpty' | 'fileSaveFailed';

/** null = accepted, otherwise the i18n key explaining why not */
export const attachmentError = (file: { name?: string; size: number }): AttachmentErrorKey | null => {
  if (file.size > MAX_ATTACHMENT_BYTES) return 'fileTooBig';
  if (file.size === 0) return 'fileEmpty';
  return null;
};

/** creates the object store on first use and repairs a database that lost it */
const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (db.objectStoreNames.contains(STORE)) return resolve(db);
      const version = db.version + 1;
      db.close();
      const upgrade = indexedDB.open(DB_NAME, version);
      upgrade.onupgradeneeded = () => upgrade.result.createObjectStore(STORE);
      upgrade.onsuccess = () => resolve(upgrade.result);
      upgrade.onerror = () => reject(upgrade.error);
    };
    request.onerror = () => reject(request.error);
  });

const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
};

/** stores the bytes in IndexedDB and returns the metadata kept on the task */
export const saveAttachment = async (file: File): Promise<TaskAttachment> => {
  const meta: TaskAttachment = { id: uid(), name: file.name, type: file.type, size: file.size, addedAt: Date.now() };
  await run('readwrite', (store) => store.put(file, meta.id));
  return meta;
};

export const readAttachment = async (id: string): Promise<Blob | null> => {
  try {
    return ((await run<Blob | undefined>('readonly', (store) => store.get(id))) ?? null) as Blob | null;
  } catch {
    return null;
  }
};

export const deleteAttachmentFile = (id: string) => run('readwrite', (store) => store.delete(id)).catch(() => undefined);

export const openAttachment = async (meta: TaskAttachment) => {
  const blob = await readAttachment(meta.id);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
};

export const downloadAttachment = async (meta: TaskAttachment) => {
  const blob = await readAttachment(meta.id);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = meta.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
};
