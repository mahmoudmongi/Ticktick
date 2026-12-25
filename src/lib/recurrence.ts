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
  const base = task.due ?? todayKey();
  switch (task.recurrence) {
    case 'daily':
      return addDays(base, 1);
    case 'weekdays':
      return nextWeekdayOnly(base);
    case 'weekly':
      return addDays(base, 7);
    case 'monthly':
      return addMonths(base, 1);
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
