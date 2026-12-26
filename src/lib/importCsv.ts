import type { Priority, Recurrence, RepeatUnit } from '../types';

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
  recurrence?: Recurrence;
  repeatEvery?: number;
  repeatUnit?: RepeatUnit;
  repeatOn?: number[];
  repeatDay?: number;
  /** checklist items; the task keeps its own title */
  subtasks?: { title: string; done: boolean }[];
  /** minutes before the due time */
  reminders?: number[];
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

const REPEAT_LABELS: Partial<Record<Recurrence, string>> = {
  daily: 'يوميًا',
  weekdays: 'أيام العمل',
  weekly: 'أسبوعيًا',
  monthly: 'شهريًا',
  yearly: 'سنويًا',
  custom: 'كل فترة',
};

const WEEKDAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** TickTick writes either an RRULE ("RRULE:FREQ=WEEKLY;BYDAY=MO,WE") or plain words */
export const parseRepeat = (value: string): { recurrence: Recurrence; every: number; unit: RepeatUnit; on?: number[]; day?: number } | null => {
  const raw = value.trim();
  if (!raw) return null;
  const freq = raw.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/i)?.[1]?.toUpperCase();
  const interval = Number(raw.match(/INTERVAL=(\d+)/i)?.[1] ?? 1) || 1;
  const byDay = raw
    .match(/BYDAY=([A-Z,]+)/i)?.[1]
    ?.split(',')
    .map((token) => WEEKDAYS[token.trim().slice(-2).toUpperCase()])
    .filter((day): day is number => day !== undefined);
  const byMonthDay = Number(raw.match(/BYMONTHDAY=(\d+)/i)?.[1] ?? 0) || undefined;

  if (byDay?.length) {
    const sorted = [...new Set(byDay)].sort((a, b) => a - b);
    return { recurrence: sorted.length === 5 && [1, 2, 3, 4, 5].every((d) => sorted.includes(d)) ? 'weekdays' : 'weekly', every: interval, unit: 'week', on: sorted };
  }
  switch (freq) {
    case 'DAILY':
      return { recurrence: interval === 1 ? 'daily' : 'custom', every: interval, unit: 'day' };
    case 'WEEKLY':
      return { recurrence: interval === 1 ? 'weekly' : 'custom', every: interval, unit: 'week' };
    case 'MONTHLY':
      return { recurrence: interval === 1 ? 'monthly' : 'custom', every: interval, unit: 'month', day: byMonthDay };
    case 'YEARLY':
      return { recurrence: 'yearly', every: 1, unit: 'month' };
    default:
      break;
  }
  const words = raw.toLowerCase();
  if (/weekday|أيام العمل/.test(words)) return { recurrence: 'weekdays', every: 1, unit: 'week' };
  if (/daily|every day|يومي/.test(words)) return { recurrence: 'daily', every: 1, unit: 'day' };
  if (/week|أسبوع/.test(words)) return { recurrence: 'weekly', every: 1, unit: 'week' };
  if (/month|شهر/.test(words)) return { recurrence: 'monthly', every: 1, unit: 'month' };
  if (/year|سنو/.test(words)) return { recurrence: 'yearly', every: 1, unit: 'month' };
  return null;
};

/** "TRIGGER:-PT30M" (calendar style) or "30 minutes before" → minutes before due */
export const parseReminderMinutes = (value: string): number | null => {
  const raw = value.trim();
  if (!raw) return null;
  const iso = raw.match(/-?P(?:(\d+)W)?(?:(\d+)D)?(?:T?(?:(\d+)H)?(?:(\d+)M)?)?/i);
  if (iso && /P/i.test(raw)) {
    const minutes =
      Number(iso[1] ?? 0) * 10080 + Number(iso[2] ?? 0) * 1440 + Number(iso[3] ?? 0) * 60 + Number(iso[4] ?? 0);
    if (minutes > 0) return minutes;
  }
  const arabic = raw.match(/(\d+)\s*(دقيقة|دقائق|ساعة|ساعات|يوم|أيام)/);
  if (arabic) {
    const amount = Number(arabic[1]);
    const factor = /ساع/.test(arabic[2]) ? 60 : /يوم|أيام/.test(arabic[2]) ? 1440 : 1;
    return amount * factor;
  }
  const english = raw.match(/(\d+)\s*(minute|min|hour|day)/i);
  if (english) {
    const amount = Number(english[1]);
    const factor = /hour/i.test(english[2]) ? 60 : /day/i.test(english[2]) ? 1440 : 1;
    return amount * factor;
  }
  if (/on time|عند الموعد|at time/i.test(raw)) return 0;
  return null;
};

/** TickTick keeps checklist items in Content, one per line */
export const parseChecklist = (content: string) =>
  content
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
    .map((title) => ({ title, done: false }));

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
  const repeat = column('Repeat', 'Repeat Task', 'Recurrence');
  const reminder = column('Reminder', 'Reminders');
  const checklist = column('Is Check list', 'Kind');
  const priority = column('Priority');
  const status = column('Status');
  const completedTime = column('Completed Time');

  const pick = (row: string[], index: number) => (index >= 0 ? (row[index] ?? '').trim() : '');

  const tasks: ImportedTask[] = [];
  for (const row of rows.slice(1)) {
    const name = pick(row, title);
    if (!name) continue;

    const dueValue = pick(row, due) || pick(row, start);
    const repeatRule = parseRepeat(pick(row, repeat));
    const contentValue = pick(row, content);
    const isChecklist = /^(true|yes|1)|checklist|check list/i.test(pick(row, checklist));
    const checklistItems = isChecklist ? parseChecklist(contentValue) : [];
    const notes = [isChecklist ? '' : contentValue, repeatRule ? `يتكرر: ${REPEAT_LABELS[repeatRule.recurrence] ?? ''}` : '']
      .filter(Boolean)
      .join('\n');
    const reminderMinutes = parseReminderMinutes(pick(row, reminder));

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
      ...(repeatRule
        ? {
            recurrence: repeatRule.recurrence,
            repeatEvery: repeatRule.every,
            repeatUnit: repeatRule.unit,
            ...(repeatRule.on ? { repeatOn: repeatRule.on } : {}),
            ...(repeatRule.day ? { repeatDay: repeatRule.day } : {}),
          }
        : {}),
      ...(checklistItems.length ? { subtasks: checklistItems } : {}),
      ...(reminderMinutes !== null ? { reminders: [reminderMinutes] } : {}),
    });
  }
  return tasks;
};
