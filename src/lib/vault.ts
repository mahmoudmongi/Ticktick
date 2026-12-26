import type { Snapshot } from '../types.ts';

export interface VaultDoc {
  rev: number;
  updatedAt: number;
  snapshot: Snapshot;
}

export interface VaultWrite {
  rev: number;
  updatedAt: number;
  /** set when the code was written by another device since the last read */
  conflict?: VaultDoc | null;
}

const base = '/api/vault';

/** 24 url-safe characters: copyable by hand, long enough that guessing is hopeless. */
export const newSyncCode = (): string => {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export const cleanSyncCode = (raw: string): string => raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

export const pullVault = async (code: string): Promise<VaultDoc | null> => {
  const res = await fetch(`${base}/${encodeURIComponent(cleanSyncCode(code))}`, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`vault-pull:${res.status}`);
  return (await res.json()) as VaultDoc;
};

export const pushVault = async (code: string, snapshot: Snapshot, baseRev: number): Promise<VaultWrite> => {
  const res = await fetch(`${base}/${encodeURIComponent(cleanSyncCode(code))}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ baseRev, snapshot }),
  });
  const data = (await res.json().catch(() => ({}))) as VaultWrite & { error?: string; doc?: VaultDoc | null };
  if (res.status === 409) return { rev: baseRev, updatedAt: Date.now(), conflict: data.doc ?? null };
  if (!res.ok) throw new Error(`vault-push:${data.error ?? res.status}`);
  return { rev: data.rev, updatedAt: data.updatedAt };
};
