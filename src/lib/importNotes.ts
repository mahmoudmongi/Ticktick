import { parseCsv } from './importCsv.ts';

export interface ImportedNote {
  title: string;
  body: string;
  folder?: string;
  tags?: string[];
  pinned?: boolean;
  createdAt?: number;
}

const NOTE_EXTENSIONS = /\.(md|markdown|txt|html?|json|csv)$/i;

const decodeEntities = (text: string) =>
  text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');

/** Turns a notes export page (TickTick, Notion, EverNote HTML) into the markdown this app renders. */
export const htmlToMarkdown = (html: string) =>
  decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/\r/g, '')
      .replace(/<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
      .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
      .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
      .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
      .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, text: string) => `\n${'#'.repeat(Number(level))} ${text}\n`)
      .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, text: string) => `- ${text.trim()}\n`)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|blockquote|ul|ol|table|tr)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const looksLikeHtml = (value: string) => /<\/?[a-z][\s\S]*>/i.test(value);

const titleFromBody = (body: string) => {
  const heading = body.match(/^#{1,6}\s+(.+)$/m)?.[1]?.trim();
  if (heading && heading.length <= 120) return heading;
  const firstLine = body.split('\n').find((line) => line.trim());
  return firstLine ? firstLine.trim().slice(0, 120) : '';
};

const titleFromName = (name: string) =>
  name
    .split('/')
    .pop()!
    .replace(NOTE_EXTENSIONS, '')
    .replace(/[_-]+/g, ' ')
    .trim();

const noteFolderOf = (name: string) => {
  const parts = name.split('/').filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join(' / ') : undefined;
};

/** One markdown/plain/HTML file becomes one note; an empty title falls back to the first line. */
export const parseNoteFile = (name: string, text: string): ImportedNote => {
  const body = /\.html?$/i.test(name) ? htmlToMarkdown(text) : text.replace(/\r\n/g, '\n').trim();
  const fromName = titleFromName(name);
  return { title: fromName || titleFromBody(body) || 'ملاحظة', body, folder: noteFolderOf(name) };
};

const pick = (item: Record<string, unknown>, ...names: string[]) => {
  for (const name of names) {
    const value = item[name];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

const toTimestamp = (value: unknown): number | undefined => {
  if (typeof value === 'number') return value > 1e12 ? value : value > 1e9 ? value * 1000 : value;
  if (typeof value === 'string' && value.trim()) {
    const asNumber = Number(value);
    if (Number.isFinite(asNumber) && asNumber > 1e9) return toTimestamp(asNumber);
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const toTags = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map((tag) => String(tag).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,;]/).map((tag) => tag.trim()).filter(Boolean);
  return [];
};

const noteFromObject = (item: Record<string, unknown>): ImportedNote | null => {
  const rawBody = pick(item, 'body', 'content', 'text', 'markdown', 'htmlContent', 'html', 'description', 'note');
  const rawTitle = pick(item, 'title', 'name', 'heading', 'subject');
  const body = typeof rawBody === 'string' ? (looksLikeHtml(rawBody) ? htmlToMarkdown(rawBody) : rawBody) : '';
  const title = String(rawTitle ?? '').trim() || titleFromBody(body);
  if (!title && !body.trim()) return null;
  const folder = pick(item, 'folder', 'folderName', 'notebook', 'notebookName', 'category', 'list');
  const created = toTimestamp(pick(item, 'createdAt', 'created', 'createdTime', 'createTime', 'date', 'modified'));
  return {
    title: title || 'ملاحظة',
    body,
    ...(typeof folder === 'string' && folder.trim() ? { folder: folder.trim() } : {}),
    ...(toTags(pick(item, 'tags', 'tag', 'labels')).length ? { tags: toTags(pick(item, 'tags', 'tag', 'labels')) } : {}),
    ...(pick(item, 'pinned') === true || pick(item, 'pinned') === 'true' ? { pinned: true } : {}),
    ...(created ? { createdAt: created } : {}),
  };
};

const collectObjects = (value: unknown, folder?: string, depth = 0): ImportedNote[] => {
  if (depth > 6 || value === null) return [];
  if (Array.isArray(value)) return value.flatMap((entry) => collectObjects(entry, folder, depth + 1));
  if (typeof value !== 'object') return [];
  const item = value as Record<string, unknown>;
  const nested = pick(item, 'notes', 'items', 'children', 'pages', 'docs', 'documents');
  if (Array.isArray(nested)) {
    const inner = String(pick(item, 'name', 'title', 'notebook', 'folder') ?? folder ?? '');
    const fromNested = collectObjects(nested, inner || folder, depth + 1);
    if (fromNested.length) return fromNested;
  }
  const note = noteFromObject(item);
  return note ? [{ ...note, ...(note.folder ? {} : folder ? { folder } : {}) }] : [];
};

/** Reads a JSON notes export: a plain array, `{notes:[…]}`, or notebooks holding notes. */
export const parseNotesJson = (text: string): ImportedNote[] => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const root = parsed as Record<string, unknown>;
    for (const key of ['notes', 'data', 'items', 'notebooks', 'folders', 'backup']) {
      const value = root[key];
      if (value) {
        const found = collectObjects(value);
        if (found.length) return found;
      }
    }
  }
  return collectObjects(parsed);
};

/** TickTick's CSV has one row per item; rows carrying Content without a due date read as notes. */
export const parseNotesCsv = (text: string): ImportedNote[] => {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const index = (...names: string[]) => {
    for (const name of names) {
      const at = header.indexOf(name.toLowerCase());
      if (at >= 0) return at;
    }
    return -1;
  };
  const title = index('title', 'name', 'heading', 'subject', 'note');
  const body = index('content', 'body', 'text', 'notes', 'description', 'markdown');
  if (title < 0) return [];
  const folder = index('folder name', 'folder', 'notebook', 'list name', 'list', 'category');
  const tags = index('tags', 'tag', 'labels');
  const created = index('created time', 'created', 'createdat', 'date');
  const cell = (row: string[], at: number) => (at >= 0 ? (row[at] ?? '').trim() : '');
  const notes: ImportedNote[] = [];
  for (const row of rows.slice(1)) {
    const name = cell(row, title);
    const content = cell(row, body);
    if (!name && !content) continue;
    notes.push({
      title: name || titleFromBody(content) || 'ملاحظة',
      body: content,
      ...(cell(row, folder) ? { folder: cell(row, folder) } : {}),
      ...(cell(row, tags) ? { tags: cell(row, tags).split(',').map((tag) => tag.trim()).filter(Boolean) } : {}),
      ...(toTimestamp(cell(row, created)) ? { createdAt: toTimestamp(cell(row, created)) } : {}),
    });
  }
  return notes;
};

/** Minimal ZIP reader: stored and deflated entries, which is what TickTick and desktop note apps emit. */
export const readZipEntries = async (buffer: ArrayBuffer): Promise<{ name: string; text: string }[]> => {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 70_000; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not-a-zip');
  const count = view.getUint16(end + 10, true);
  let pointer = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries: { name: string; text: string }[] = [];
  for (let n = 0; n < count; n++) {
    if (view.getUint32(pointer, true) !== 0x02014b50) break;
    const method = view.getUint16(pointer + 10, true);
    const compressed = view.getUint32(pointer + 20, true);
    const nameLength = view.getUint16(pointer + 28, true);
    const extraLength = view.getUint16(pointer + 30, true);
    const commentLength = view.getUint16(pointer + 32, true);
    const localOffset = view.getUint32(pointer + 42, true);
    const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength));
    pointer += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/') || !NOTE_EXTENSIONS.test(name)) continue;
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const data = bytes.subarray(start, start + compressed);
    if (method === 0) entries.push({ name, text: decoder.decode(data) });
    else if (method === 8) {
      const raw = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      entries.push({ name, text: decoder.decode(raw) });
    }
  }
  return entries;
};

/** Archives usually wrap everything in one folder (TickTick/, Export-2026/); it is not a notes folder. */
const stripCommonRoot = (files: { name: string; text: string }[]) => {
  const parts = (name: string) => name.split('/').filter(Boolean);
  if (files.length === 1) {
    const segments = parts(files[0].name);
    return segments.length < 3 ? files : [{ ...files[0], name: segments.slice(1).join('/') }];
  }
  if (!files.every((file) => parts(file.name).length >= 2)) return files;
  const root = parts(files[0].name)[0];
  if (!files.every((file) => parts(file.name)[0] === root)) return files;
  return files.map((file) => ({ ...file, name: parts(file.name).slice(1).join('/') }));
};

/** Routes every file in a dropped archive to the matching parser. */
export const parseNoteFiles = (input: { name: string; text: string }[]): ImportedNote[] =>
  stripCommonRoot(input).flatMap((file) => {
    if (/\.json$/i.test(file.name) || /\.csv$/i.test(file.name)) {
      const parsed = /\.json$/i.test(file.name) ? parseNotesJson(file.text) : parseNotesCsv(file.text);
      const folder = noteFolderOf(file.name);
      return parsed.map((note) => ({ ...note, ...(note.folder || !folder ? {} : { folder }) }));
    }
    if (!NOTE_EXTENSIONS.test(file.name)) return [];
    const note = parseNoteFile(file.name, file.text);
    return note.title || note.body ? [note] : [];
  });

/** Single entry point used by the import button: decides by file extension, zips included. */
export const importNotesFromFile = async (file: File): Promise<ImportedNote[]> => {
  if (/\.zip$/i.test(file.name)) return parseNoteFiles(await readZipEntries(await file.arrayBuffer()));
  return parseNoteFiles([{ name: file.name, text: await file.text() }]);
};
