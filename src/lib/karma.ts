import type { FocusSession, Habit, Task } from '../types';
import { toKey, todayKey } from './date.ts';
import { habitDayDone } from './select.ts';

export interface KarmaLevel {
  min: number;
  ar: string;
  en: string;
}

export const KARMA_LEVELS: KarmaLevel[] = [
  { min: 0, ar: 'مبتدئ', en: 'Beginner' },
  { min: 50, ar: 'نشيط', en: 'Active' },
  { min: 150, ar: 'منظّم', en: 'Organized' },
  { min: 350, ar: 'منتِج', en: 'Productive' },
  { min: 700, ar: 'محترف', en: 'Professional' },
  { min: 1200, ar: 'سيد الوقت', en: 'Time Master' },
  { min: 2000, ar: 'أسطورة', en: 'Legend' },
];

const TASK_POINTS = 10;
const PRIORITY_BONUS: Record<number, number> = { 3: 5, 2: 3, 1: 1, 0: 0 };
const HABIT_POINTS = 5;
const STREAK_BONUS_CAP = 15;

export interface Karma {
  total: number;
  today: number;
  week: number;
  level: KarmaLevel;
  next: KarmaLevel | null;
  /** 0-100 progress towards the next level */
  progress: number;
  fromTasks: number;
  fromFocus: number;
  fromHabits: number;
}

const taskPoints = (task: Task) => TASK_POINTS + (PRIORITY_BONUS[task.priority] ?? 0);

/** Habit points scale a little with the streak so consistency pays off. */
const habitPoints = (streak: number) => HABIT_POINTS + Math.min(STREAK_BONUS_CAP, Math.max(0, streak - 1) * 2);

export const buildKarma = (
  tasks: Task[],
  habits: Habit[],
  sessions: FocusSession[],
  today = todayKey(),
): Karma => {
  const weekStart = toKey(new Date(new Date(`${today}T00:00:00`).getTime() - 6 * 86_400_000));

  let fromTasks = 0;
  let todayPoints = 0;
  let weekPoints = 0;

  for (const task of tasks) {
    if (!task.completed || !task.completedAt || task.deletedAt) continue;
    const points = taskPoints(task);
    fromTasks += points;
    const key = toKey(new Date(task.completedAt));
    if (key === today) todayPoints += points;
    if (key >= weekStart) weekPoints += points;
  }

  let fromFocus = 0;
  for (const session of sessions) {
    const points = Math.round(session.minutes / 5);
    fromFocus += points;
    const key = toKey(new Date(session.start));
    if (key === today) todayPoints += points;
    if (key >= weekStart) weekPoints += points;
  }

  let fromHabits = 0;
  for (const habit of habits) {
    if (habit.deletedAt) continue;
    for (const key of Object.keys(habit.log)) {
      if (!habitDayDone(habit, key)) continue;
      // the streak length on that day, capped, so a long run keeps paying a little more
      let streak = 0;
      for (let i = 1; i <= 30; i++) {
        const back = toKey(new Date(new Date(`${key}T00:00:00`).getTime() - i * 86_400_000));
        if (!habitDayDone(habit, back)) break;
        streak++;
      }
      const points = habitPoints(streak + 1);
      fromHabits += points;
      if (key === today) todayPoints += points;
      if (key >= weekStart) weekPoints += points;
    }
  }

  const total = fromTasks + fromFocus + fromHabits;
  let level = KARMA_LEVELS[0];
  for (const candidate of KARMA_LEVELS) if (total >= candidate.min) level = candidate;
  const next = KARMA_LEVELS.find((l) => l.min > total) ?? null;
  const progress = next ? Math.min(100, Math.round(((total - level.min) / (next.min - level.min)) * 100)) : 100;

  return { total, today: todayPoints, week: weekPoints, level, next, progress, fromTasks, fromFocus, fromHabits };
};
