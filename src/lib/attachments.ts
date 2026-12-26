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

export const hasLocalBytes = async (id: string) => !!(await readAttachment(id));

export const cacheAttachmentBytes = async (id: string, blob: Blob) => {
  await run('readwrite', (store) => store.put(blob, id)).catch(() => undefined);
};

/** keeps the object key readable in Drive while staying unique per attachment */
export const attachmentDriveName = (meta: TaskAttachment) => {
  const safe = meta.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(-80);
  return `${ATTACHMENT_PREFIX}${meta.id}-${safe || 'file'}`;
};

/** attachments whose bytes are still only on this device */
export const attachmentsPendingUpload = (tasks: { id: string; attachments?: TaskAttachment[] }[]) =>
  tasks.flatMap((task) =>
    (task.attachments ?? []).filter((meta) => !meta.driveId).map((meta) => ({ taskId: task.id, meta })),
  );

export const ATTACHMENT_PREFIX = 'maham-file-';

/** Drive objects nobody references any more; old enough that a slow sync cannot be to blame */
export const orphanAttachmentFiles = (
  files: { id: string; name: string; modifiedTime?: string }[],
  tasks: { attachments?: TaskAttachment[] }[],
  now = Date.now(),
  minAgeMs = 24 * 3600_000,
) => {
  const used = new Set(
    tasks.flatMap((task) => (task.attachments ?? []).map((file) => file.driveId).filter(Boolean) as string[]),
  );
  return files.filter((file) => {
    if (!file.name.startsWith(ATTACHMENT_PREFIX) || used.has(file.id)) return false;
    const stamp = file.modifiedTime ? Date.parse(file.modifiedTime) : NaN;
    return Number.isFinite(stamp) && now - stamp > minAgeMs;
  });
};

let remoteLoader: ((meta: TaskAttachment) => Promise<Blob | null>) | null = null;

/** wired by the sync layer: fetches the bytes from Drive when this device never had them */
export const setAttachmentRemoteLoader = (loader: typeof remoteLoader) => {
  remoteLoader = loader;
};

const resolveBytes = async (meta: TaskAttachment): Promise<Blob | null> => {
  const local = await readAttachment(meta.id);
  if (local) return local;
  if (!remoteLoader) return null;
  const remote = await remoteLoader(meta).catch(() => null);
  if (remote) await cacheAttachmentBytes(meta.id, remote);
  return remote;
};

export const openAttachment = async (meta: TaskAttachment) => {
  const blob = await resolveBytes(meta);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
};

export const downloadAttachment = async (meta: TaskAttachment) => {
  const blob = await resolveBytes(meta);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = meta.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
};
