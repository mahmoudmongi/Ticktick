import type { FocusSession, Habit, Project, Task } from '../types';
import { addDays, toKey } from './date.ts';

export const STAT_DAYS = 30;

export interface Stats {
  keys: string[];
  doneByDay: Map<string, number>;
  focusByDay: Map<string, number>;
  completed: number;
  open: number;
  weekDone: number;
  weekFocus: number;
  habitRate: number;
  maxDone: number;
  maxFocus: number;
  perProject: { id: string; name: string; color: string; open: number; finished: number }[];
  /** projectId -> focused minutes */
  focusMinutes: Record<string, number>;
  focusTotal: number;
}

export const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

export const buildStats = (
  tasks: Task[],
  projects: Project[],
  habits: Habit[],
  sessions: FocusSession[],
  today: string,
): Stats => {
  const keys = Array.from({ length: STAT_DAYS }, (_, i) => addDays(today, i - STAT_DAYS + 1));
  const doneByDay = new Map<string, number>(keys.map((k) => [k, 0]));
  const focusByDay = new Map<string, number>(keys.map((k) => [k, 0]));

  for (const task of tasks) {
    if (!task.completedAt || task.deletedAt) continue;
    const key = toKey(new Date(task.completedAt));
    if (doneByDay.has(key)) doneByDay.set(key, (doneByDay.get(key) ?? 0) + 1);
  }
  for (const session of sessions) {
    const key = toKey(new Date(session.start));
    if (focusByDay.has(key)) focusByDay.set(key, (focusByDay.get(key) ?? 0) + session.minutes);
  }

  const alive = tasks.filter((x) => !x.deletedAt);
  const done = alive.filter((x) => x.completed);
  const week = keys.slice(-7);

  const perProject = projects
    .map((p) => {
      const mine = alive.filter((x) => x.projectId === p.id);
      const finished = mine.filter((x) => x.completed).length;
      return { id: p.id, name: p.name, color: p.color, open: mine.length - finished, finished };
    })
    .filter((p) => p.open + p.finished > 0)
    .sort((a, b) => b.finished + b.open - (a.finished + a.open))
    .slice(0, 6);

  const focusMinutes: Record<string, number> = {};
  for (const session of sessions) {
    if (!session.taskId) continue;
    const task = alive.find((x) => x.id === session.taskId);
    if (!task) continue;
    focusMinutes[task.projectId] = (focusMinutes[task.projectId] ?? 0) + session.minutes;
  }
  const focusTotal = Object.values(focusMinutes).reduce((sum, m) => sum + m, 0);

  return {
    keys,
    doneByDay,
    focusByDay,
    completed: done.length,
    open: alive.length - done.length,
    weekDone: done.filter((x) => x.completedAt && week.includes(toKey(new Date(x.completedAt)))).length,
    weekFocus: week.reduce((sum, k) => sum + (focusByDay.get(k) ?? 0), 0),
    habitRate: pct(
      habits.reduce((sum, h) => sum + keys.filter((k) => (h.log[k] ?? 0) > 0).length, 0),
      habits.length * STAT_DAYS,
    ),
    maxDone: Math.max(1, ...doneByDay.values()),
    maxFocus: Math.max(1, ...focusByDay.values()),
    perProject,
    focusMinutes,
    focusTotal,
  };
};
