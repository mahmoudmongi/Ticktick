import type { Project, Task } from '../types.ts';
import { addDays, pad2 } from './date.ts';

const escapeText = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

/** RFC 5545 folds at 75 octets, so measure bytes and never split a character */
const fold = (line: string) => {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 73) {
      out.push(current);
      current = ' ' + char;
      bytes = 1 + size;
      continue;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n');
};

const stamp = (date: Date) =>
  `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(
    date.getUTCMinutes(),
  )}${pad2(date.getUTCSeconds())}Z`;

const dayStamp = (key: string) => key.replace(/-/g, '');

const minuteStamp = (key: string, time: string) => `${dayStamp(key)}T${time.replace(':', '')}00`;

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export const recurrenceRule = (task: Task): string | null => {
  const interval = Math.max(1, task.repeatEvery || 1);
  switch (task.recurrence) {
    case 'daily':
      return 'FREQ=DAILY';
    case 'weekdays':
      return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
    case 'weekly': {
      const days = (task.repeatOn ?? []).filter((d) => d >= 0 && d <= 6).map((d) => BYDAY[d]);
      return days.length ? `FREQ=WEEKLY;BYDAY=${days.join(',')}` : 'FREQ=WEEKLY';
    }
    case 'monthly':
      return task.repeatDay ? `FREQ=MONTHLY;BYMONTHDAY=${task.repeatDay}` : 'FREQ=MONTHLY';
    case 'yearly':
      return 'FREQ=YEARLY';
    case 'custom':
      if (task.repeatUnit === 'week') return `FREQ=WEEKLY;INTERVAL=${interval}`;
      if (task.repeatUnit === 'month') return `FREQ=MONTHLY;INTERVAL=${interval}`;
      return `FREQ=DAILY;INTERVAL=${interval}`;
    default:
      return null;
  }
};

const priorityCode = (task: Task) => (task.priority === 3 ? 1 : task.priority === 2 ? 5 : task.priority === 1 ? 9 : 0);

export interface IcsExportOptions {
  calendarName?: string;
  /** reference "now" for DTSTAMP, injectable for tests */
  now?: Date;
}

export const buildIcs = (tasks: Task[], projects: Project[] = [], options: IcsExportOptions = {}): string => {
  const now = options.now ?? new Date();
  const projectName = new Map(projects.filter((p) => !p.deletedAt).map((p) => [p.id, p.name]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//maham//calendar export//AR',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(options.calendarName ?? 'My ToDo List')}`,
  ];

  for (const task of tasks) {
    if (!task.due || task.deletedAt) continue;
    const allDay = !task.time;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${task.id}@maham`);
    lines.push(`DTSTAMP:${stamp(now)}`);
    if (allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dayStamp(task.due)}`);
      lines.push(`DTEND;VALUE=DATE:${dayStamp(addDays(task.due, 1))}`);
    } else {
      lines.push(`DTSTART:${minuteStamp(task.due, task.time!)}`);
      const minutes = task.duration && task.duration > 0 ? task.duration : 30;
      const [h, m] = task.time!.split(':').map(Number);
      const endMinutes = h * 60 + m + minutes;
      const endDay = addDays(task.due, Math.floor(endMinutes / 1440));
      lines.push(`DTEND:${minuteStamp(endDay, `${pad2(Math.floor((endMinutes % 1440) / 60))}:${pad2(endMinutes % 60)}`)}`);
    }
    lines.push(`SUMMARY:${escapeText(task.title || '(بدون عنوان)')}`);
    const details: string[] = [];
    if (task.notes.trim()) details.push(task.notes.trim());
    const open = (task.subtasks ?? []).filter((s) => !s.done);
    if (open.length) details.push(open.map((s) => `- ${s.title}`).join('\n'));
    const related = projectName.get(task.projectId);
    if (related) details.push(related);
    if (details.length) lines.push(`DESCRIPTION:${escapeText(details.join('\n\n'))}`);
    if (task.tags.length) lines.push(`CATEGORIES:${task.tags.map(escapeText).join(',')}`);
    if (task.priority) lines.push(`PRIORITY:${priorityCode(task)}`);
    const rule = recurrenceRule(task);
    if (rule) lines.push(`RRULE:${rule}`);
    if (task.completed) {
      lines.push('STATUS:CONFIRMED');
      lines.push(`COMPLETED:${stamp(new Date(task.completedAt ?? now.getTime()))}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
};
