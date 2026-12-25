import type { Task } from '../types';

/** Multiple reminders per task, falling back to the legacy single value. */
export const taskReminders = (task: Task): number[] => {
  const list = task.reminders?.length ? task.reminders : task.reminder === null ? [] : [task.reminder];
  return [...new Set(list)].sort((a, b) => b - a);
};

export const reminderLabel = (minutes: number, lang: 'ar' | 'en'): string => {
  const ar = lang === 'ar';
  if (minutes === 0) return ar ? 'في الموعد' : 'On time';
  if (minutes === 1440) return ar ? 'قبل يوم' : '1 day before';
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return ar ? `قبل ${hours} ساعة` : `${hours}h before`;
  }
  return ar ? `قبل ${minutes} دقيقة` : `${minutes}m before`;
};

export const REMINDER_CHOICES = [0, 5, 15, 30, 60, 120, 1440];
