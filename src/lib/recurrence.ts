import type { Task } from '../types';
import { addDays, addMonths, fromKey, todayKey } from './date.ts';

const nextWeekdayOnly = (base: string) => {
  let key = addDays(base, 1);
  for (let i = 0; i < 7; i++) {
    const day = fromKey(key).getDay();
    if (day !== 0 && day !== 6) return key;
    key = addDays(key, 1);
  }
  return key;
};

export const nextOccurrence = (task: Task): string => {
  const today = todayKey();
  const due = task.due ?? today;
  // "after completion" keeps the gap between finishing and the next round, and never
  // lands in the past when the task was completed late
  const base = task.repeatFromCompletion ? (due < today ? today : due) : due;
  switch (task.recurrence) {
    case 'daily':
      return addDays(base, 1);
    case 'weekdays':
      return nextWeekdayOnly(base);
    case 'weekly': {
      const days = task.repeatOn?.length ? [...new Set(task.repeatOn)].sort() : [];
      if (!days.length) return addDays(base, 7);
      let key = addDays(base, 1);
      for (let i = 0; i < 7; i++) {
        if (days.includes(fromKey(key).getDay())) return key;
        key = addDays(key, 1);
      }
      return addDays(base, 7);
    }
    case 'monthly': {
      const wanted = task.repeatDay && task.repeatDay > 0 ? task.repeatDay : fromKey(base).getDate();
      const shifted = addMonths(base, 1);
      const target = fromKey(shifted);
      const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      target.setDate(Math.min(wanted, last));
      return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
    }
    case 'yearly':
      return addMonths(base, 12);
    case 'custom': {
      const every = Math.max(1, task.repeatEvery || 1);
      if (task.repeatUnit === 'week') return addDays(base, every * 7);
      if (task.repeatUnit === 'month') return addMonths(base, every);
      return addDays(base, every);
    }
    default:
      return base;
  }
};
