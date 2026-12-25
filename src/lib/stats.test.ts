import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStats } from './stats.ts';
import { addDays } from './date.ts';

const today = '2026-12-25';
const at = (key: string) => new Date(`${key}T12:00:00`).getTime();

const task = (id: string, extra: Record<string, unknown>) =>
  ({
    id,
    projectId: 'p1',
    title: id,
    notes: '',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    due: null,
    time: null,
    priority: 0,
    tags: [],
    subtasks: [],
    completed: false,
    completedAt: null,
    recurrence: 'none',
    reminder: null,
    estimate: 0,
    ...extra,
  }) as any;

const project = { id: 'p1', name: 'Work', color: '#000', icon: 'x', order: 0, updatedAt: 0, deletedAt: null } as any;

test('counts completions per day and ignores trashed tasks', () => {
  const tasks = [
    task('a', { completed: true, completedAt: at(today) }),
    task('b', { completed: true, completedAt: at(addDays(today, -2)) }),
    task('c', { completed: true, completedAt: at(today), deletedAt: 5 }),
    task('d', {}),
  ];
  const s = buildStats(tasks, [project], [], [], today);
  assert.equal(s.keys.length, 30);
  assert.equal(s.doneByDay.get(today), 1);
  assert.equal(s.doneByDay.get(addDays(today, -2)), 1);
  assert.equal(s.completed, 2);
  assert.equal(s.open, 1);
  assert.equal(s.weekDone, 2);
});

test('adds focus minutes inside the window only', () => {
  const sessions = [
    { id: 's1', start: at(today), minutes: 25, taskId: null },
    { id: 's2', start: at(addDays(today, -1)), minutes: 50, taskId: null },
    { id: 's3', start: at(addDays(today, -40)), minutes: 90, taskId: null },
  ];
  const s = buildStats([], [], [], sessions, today);
  assert.equal(s.focusByDay.get(today), 25);
  assert.equal(s.weekFocus, 75);
  assert.equal(s.maxFocus, 50);
});

test('reports habit adherence over the window', () => {
  const habits = [
    { id: 'h1', name: 'Read', color: '#000', icon: 'x', target: 7, log: { [today]: 1, [addDays(today, -1)]: 1 }, createdAt: 0, updatedAt: 0, deletedAt: null },
  ] as any;
  const s = buildStats([], [], habits, [], today);
  assert.equal(s.habitRate, Math.round((2 / 30) * 100));
});

test('splits projects into open and finished', () => {
  const tasks = [task('a', { completed: true, completedAt: at(today) }), task('b', {})];
  const s = buildStats(tasks, [project], [], [], today);
  assert.deepEqual(s.perProject, [{ id: 'p1', name: 'Work', color: '#000', open: 1, finished: 1 }]);
});
