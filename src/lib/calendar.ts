import type { Task } from '../types.ts';
import { addDays, monthMatrix, todayKey } from './date.ts';

/** six weeks of keys per month, trimmed to the rows the month actually needs */
export const monthWeeks = (year: number, month: number, weekStart: 0 | 6): string[][] => {
  const cells = monthMatrix(year, month, weekStart);
  const rows = Array.from({ length: 6 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const inMonth = (key: string) => Number(key.slice(5, 7)) === month + 1;
  const used = rows.filter((row) => row.some(inMonth));
  return used.length ? used : rows.slice(0, 5);
};

export const yearMonths = (year: number, weekStart: 0 | 6) =>
  Array.from({ length: 12 }, (_, m) => ({ month: m, weeks: monthWeeks(year, m, weekStart) }));

export interface AgendaDay {
  key: string;
  tasks: Task[];
}

/** the next `days` days that actually hold something, in order */
export const agendaDays = (
  byDay: Map<string, Task[]>,
  from: string,
  days: number,
  isOpen: (task: Task) => boolean,
): AgendaDay[] => {
  const out: AgendaDay[] = [];
  for (let i = 0; i < days; i++) {
    const key = addDays(from, i);
    const tasks = (byDay.get(key) ?? []).filter(isOpen);
    if (tasks.length) out.push({ key, tasks });
  }
  return out;
};

/** how many open tasks sit on a day, used for the year heat dot */
export const dayLoad = (byDay: Map<string, Task[]>, key: string, isOpen: (task: Task) => boolean) =>
  (byDay.get(key) ?? []).filter(isOpen).length;

export const agendaStart = () => todayKey();
