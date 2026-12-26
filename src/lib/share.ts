import type { Priority, Snapshot, Task } from '../types.ts';

/** Read-only projection of a list that travels inside a share link. */
export interface ShareTask {
  t: string;
  n?: string;
  d?: string | null;
  h?: string | null;
  p?: Priority;
  g?: string[];
  s?: { t: string; d: boolean }[];
  l?: string;
}

export interface SharePayload {
  v: 1;
  name: string;
  lists: { name: string; color: string }[];
  tasks: ShareTask[];
}

export const MAX_SHARE_TASKS = 300;

const toBase64Url = (bytes: Uint8Array) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string) => {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const deflate = async (data: Uint8Array): Promise<Uint8Array<ArrayBuffer> | null> => {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
};

const inflate = async (data: Uint8Array): Promise<Uint8Array<ArrayBuffer> | null> => {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
};

/** Builds the compact payload from a snapshot, skipping deleted and trashed records. */
export const buildSharePayload = (
  snapshot: Pick<Snapshot, 'tasks' | 'projects'>,
  name: string,
): SharePayload => {
  const projects = snapshot.projects.filter((p) => !p.deletedAt);
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const tasks = snapshot.tasks
    .filter((t) => !t.deletedAt && !t.completed && !t.wontDo)
    .slice(0, MAX_SHARE_TASKS)
    .map<ShareTask>((task: Task) => ({
      t: task.title,
      ...(task.notes ? { n: task.notes } : {}),
      ...(task.due ? { d: task.due } : {}),
      ...(task.time ? { h: task.time } : {}),
      ...(task.priority ? { p: task.priority } : {}),
      ...(task.tags.length ? { g: task.tags } : {}),
      ...(task.subtasks.length ? { s: task.subtasks.map((s) => ({ t: s.title, d: s.done })) } : {}),
      ...(projectName.get(task.projectId) ? { l: projectName.get(task.projectId)! } : {}),
    }));
  const usedLists = new Set(tasks.map((t) => t.l).filter(Boolean) as string[]);
  return {
    v: 1,
    name,
    lists: projects.filter((p) => usedLists.has(p.name)).map((p) => ({ name: p.name, color: p.color })),
    tasks,
  };
};

/** Token format: `z` + deflated base64url, or `p` + plain base64url. */
export const encodeShare = async (payload: SharePayload): Promise<string> => {
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  const packed = await deflate(raw);
  return packed ? `z${toBase64Url(packed)}` : `p${toBase64Url(raw)}`;
};

export const decodeShare = async (token: string): Promise<SharePayload> => {
  const kind = token[0];
  const bytes = fromBase64Url(token.slice(1));
  const raw = kind === 'z' ? await inflate(bytes) : bytes;
  if (!raw) throw new Error('unsupported share token');
  const parsed = JSON.parse(new TextDecoder().decode(raw)) as SharePayload;
  if (parsed?.v !== 1 || !Array.isArray(parsed.tasks)) throw new Error('invalid share payload');
  return parsed;
};

export const shareUrl = (token: string) => {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#share=${token}`;
};

export const readShareToken = () => {
  const hash = window.location.hash;
  const fromHash = hash.startsWith('#share=') ? hash.slice('#share='.length) : '';
  if (fromHash) return fromHash;
  const param = new URLSearchParams(window.location.search).get('share');
  return param ?? '';
};
