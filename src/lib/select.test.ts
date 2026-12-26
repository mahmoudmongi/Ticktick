import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupTasks, selectViewTasks } from './select.ts';
import { addDays, todayKey } from './date.ts';

// computed per run: the buckets are relative to the real current day
const today = () => todayKey();
const task = (id: string, extra: Record<string, unknown> = {}) =>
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

const view = { type: 'smart', id: 'all' } as any;

test('selectViewTasks keeps only open tasks for the all view', () => {
  const tasks = [task('a'), task('b', { completed: true }), task('c', { deletedAt: 1 })];
  assert.deepEqual(
    selectViewTasks(tasks, view).map((x) => x.id),
    ['a'],
  );
});

test('groups by priority with the highest bucket first', () => {
  const tasks = [task('a', { priority: 0 }), task('b', { priority: 3 }), task('c', { priority: 3 })];
  const groups = groupTasks(tasks, view, 'en', 'manual', 'priority');
  assert.deepEqual(
    groups.map((g) => [g.id, g.tasks.length]),
    [
      ['p3', 2],
      ['p0', 1],
    ],
  );
});

test('groups by due date buckets', () => {
  const tasks = [
    task('late', { due: addDays(today(), -2) }),
    task('now', { due: today() }),
    task('soon', { due: addDays(today(), 3) }),
    task('far', { due: addDays(today(), 20) }),
    task('none'),
  ];
  const groups = groupTasks(tasks, view, 'en', 'manual', 'due');
  assert.deepEqual(
    groups.map((g) => g.id),
    ['overdue', 'today', 'week', 'later', 'none'],
  );
});

test('groups by project and sorts the biggest list first', () => {
  const tasks = [task('a', { projectId: 'p1' }), task('b', { projectId: 'p2' }), task('c', { projectId: 'p2' })];
  const groups = groupTasks(tasks, view, 'en', 'manual', 'project');
  assert.deepEqual(
    groups.map((g) => [g.id, g.tasks.length]),
    [
      ['p2', 2],
      ['p1', 1],
    ],
  );
});
