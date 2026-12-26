import type { Priority } from '../types';

export interface ImportedTask {
  title: string;
  list: string;
  tags: string[];
  notes: string;
  due: string | null;
  time: string | null;
  priority: Priority;
  completed: boolean;
  completedAt: number | null;
}

/** Splits a CSV document into rows, honouring quotes and CRLF line endings. */
export const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  return rows;
};

const dateKey = (value: string): string | null => {
  const match = value.match(/(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

const timeOf = (value: string): string | null => {
  const match = value.match(/[T ](\d{2}):(\d{2})/);
  if (!match) return null;
  return match[1] === '00' && match[2] === '00' ? null : `${match[1]}:${match[2]}`;
};

const toPriority = (value: string): Priority => {
  const numeric = Number(value);
  if (numeric >= 5) return 3;
  if (numeric >= 3) return 2;
  if (numeric >= 1) return 1;
  return 0;
};

const toTimestamp = (value: string): number | null => {
  const key = dateKey(value);
  if (!key) return null;
  const time = timeOf(value) ?? '00:00';
  const parsed = new Date(`${key}T${time}`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
};

const REPEAT_LABELS: Record<string, string> = {
  DAILY: 'يوميًا',
  WEEKLY: 'أسبوعيًا',
  MONTHLY: 'شهريًا',
  YEARLY: 'سنويًا',
};

/**
 * Reads a TickTick CSV export (Folder, List, Title, Tags, Content, Due Date,
 * Priority, Status, Completed Time …) into tasks this app can store.
 */
export const parseTickTickCsv = (text: string): ImportedTask[] => {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const column = (...names: string[]) => {
    for (const name of names) {
      const index = header.indexOf(name.toLowerCase());
      if (index >= 0) return index;
    }
    return -1;
  };

  const title = column('Title', 'Task Name', 'Name');
  if (title < 0) return [];
  const list = column('List', 'Folder', 'Project');
  const tags = column('Tags', 'Tag');
  const content = column('Content', 'Notes', 'Description');
  const due = column('Due Date', 'Due', 'End Date');
  const start = column('Start Date');
  const repeat = column('Repeat');
  const priority = column('Priority');
  const status = column('Status');
  const completedTime = column('Completed Time');

  const pick = (row: string[], index: number) => (index >= 0 ? (row[index] ?? '').trim() : '');

  const tasks: ImportedTask[] = [];
  for (const row of rows.slice(1)) {
    const name = pick(row, title);
    if (!name) continue;

    const dueValue = pick(row, due) || pick(row, start);
    const repeatValue = pick(row, repeat);
    const notes = [pick(row, content), repeatValue && /FREQ=(\w+)/.test(repeatValue)
      ? `يتكرر: ${REPEAT_LABELS[repeatValue.match(/FREQ=(\w+)/)![1].toUpperCase()] ?? repeatValue}`
      : '']
      .filter(Boolean)
      .join('\n');

    tasks.push({
      title: name,
      list: pick(row, list) || 'الوارد',
      tags: pick(row, tags)
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes,
      due: dueValue ? dateKey(dueValue) : null,
      time: dueValue ? timeOf(dueValue) : null,
      priority: toPriority(pick(row, priority)),
      completed: /completed|done|مكتمل/i.test(pick(row, status)),
      completedAt: toTimestamp(pick(row, completedTime)),
    });
  }
  return tasks;
};
