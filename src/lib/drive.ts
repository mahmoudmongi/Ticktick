import type { Snapshot } from '../types';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const MAIN_NAME = 'maham-backup.json';
const HISTORY_PREFIX = 'maham-history-';
const HISTORY_KEEP = 14;

export class AuthError extends Error {}

/** The account signed in but never granted the Drive scope (granular consent). */
export class ScopeError extends Error {
  constructor() {
    super('scope');
  }
}

export class DriveDisabledError extends Error {
  readonly project?: string;

  constructor(project?: string) {
    super('drive-api-disabled');
    this.project = project;
  }
}

const DISABLED = /accessNotConfigured|SERVICE_DISABLED/;
const SCOPE_MISSING = /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|Insufficient Permission/;

export const driveErrorFrom = (status: number, body: string): Error => {
  if (status === 403 && DISABLED.test(body)) {
    return new DriveDisabledError(body.match(/"containerInfo"\s*:\s*"(\d+)"/)?.[1]);
  }
  if (status === 403 && SCOPE_MISSING.test(body)) return new ScopeError();
  return new Error(`Drive error ${status}: ${body}`);
};

const headers = (token: string) => ({ Authorization: `Bearer ${token}` });

const check = async (res: Response) => {
  if (res.status === 401) throw new AuthError('expired');
  if (!res.ok) throw driveErrorFrom(res.status, await res.text().catch(() => ''));
  return res;
};

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export const listFiles = async (token: string, query: string): Promise<DriveFile[]> => {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: query,
    fields: 'files(id,name,modifiedTime,size)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
  });
  const res = await check(await fetch(`${API}?${params}`, { headers: headers(token) }));
  const data = (await res.json()) as { files?: DriveFile[] };
  return data.files ?? [];
};

const createFile = async (token: string, name: string, content: string): Promise<DriveFile> => {
  const boundary = `maham${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
  const res = await check(
    await fetch(`${UPLOAD}?uploadType=multipart&fields=id,name,modifiedTime`, {
      method: 'POST',
      headers: { ...headers(token), 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }),
  );
  return (await res.json()) as DriveFile;
};

const updateFile = async (token: string, fileId: string, content: string): Promise<DriveFile> => {
  const res = await check(
    await fetch(`${UPLOAD}/${fileId}?uploadType=media&fields=id,name,modifiedTime`, {
      method: 'PATCH',
      headers: { ...headers(token), 'Content-Type': 'application/json' },
      body: content,
    }),
  );
  return (await res.json()) as DriveFile;
};

export const downloadFile = async (token: string, fileId: string): Promise<string> => {
  const res = await check(await fetch(`${API}/${fileId}?alt=media`, { headers: headers(token) }));
  return res.text();
};

export const deleteFile = async (token: string, fileId: string) => {
  await check(await fetch(`${API}/${fileId}`, { method: 'DELETE', headers: headers(token) }));
};

/** multipart/related body for a binary upload: metadata part then the raw bytes */
export const attachmentUploadBody = (name: string, blob: Blob, mimeType: string) => {
  const boundary = `mahamfile${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({ name, parents: ['appDataFolder'] });
  return {
    boundary,
    body: new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: ${mimeType || 'application/octet-stream'}\r\n\r\n`,
      blob,
      `\r\n--${boundary}--`,
    ]),
  };
};

export const uploadBinary = async (token: string, name: string, blob: Blob, mimeType: string): Promise<DriveFile> => {
  const { boundary, body } = attachmentUploadBody(name, blob, mimeType);
  const res = await check(
    await fetch(`${UPLOAD}?uploadType=multipart&fields=id,name,size,modifiedTime`, {
      method: 'POST',
      headers: { ...headers(token), 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }),
  );
  return (await res.json()) as DriveFile;
};

export const downloadBinary = async (token: string, fileId: string): Promise<Blob> => {
  const res = await check(await fetch(`${API}/${fileId}?alt=media`, { headers: headers(token) }));
  return res.blob();
};

export const findMain = async (token: string) => {
  const files = await listFiles(token, `name = '${MAIN_NAME}' and trashed = false`);
  return files[0] ?? null;
};

export const readMain = async (token: string): Promise<{ snapshot: Snapshot; file: DriveFile } | null> => {
  const file = await findMain(token);
  if (!file) return null;
  const raw = await downloadFile(token, file.id);
  try {
    const parsed = JSON.parse(raw) as Snapshot;
    if (parsed?.app !== 'maham') return null;
    return { snapshot: parsed, file };
  } catch {
    return null;
  }
};

export const writeMain = async (token: string, snapshot: Snapshot): Promise<DriveFile> => {
  const content = JSON.stringify(snapshot);
  const file = await findMain(token);
  return file ? updateFile(token, file.id, content) : createFile(token, MAIN_NAME, content);
};

export const listBackups = async (token: string) => {
  const files = await listFiles(token, `name contains '${HISTORY_PREFIX}' and trashed = false`);
  return files.sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));
};

export const writeDailyBackup = async (token: string, snapshot: Snapshot) => {
  const day = new Date().toISOString().slice(0, 10);
  const name = `${HISTORY_PREFIX}${day}.json`;
  const existing = await listFiles(token, `name = '${name}' and trashed = false`);
  if (existing.length) return existing[0];
  const created = await createFile(token, name, JSON.stringify(snapshot));
  const all = await listBackups(token);
  const stale = all.slice(HISTORY_KEEP);
  for (const file of stale) {
    await deleteFile(token, file.id).catch(() => undefined);
  }
  return created;
};

export const restoreBackup = async (token: string, fileId: string): Promise<Snapshot | null> => {
  const raw = await downloadFile(token, fileId);
  try {
    const parsed = JSON.parse(raw) as Snapshot;
    return parsed?.app === 'maham' ? parsed : null;
  } catch {
    return null;
  }
};
