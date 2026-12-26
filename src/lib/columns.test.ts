import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildColumns, columnOf } from './columns.ts';
import type { Task } from '../types.ts';
import { addDays, todayKey } from './date.ts';

const task = (over: Partial<Task> & { id: string }): Task => ({
  projectId: 'inbox',
  title: '',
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
  repeatEvery: 1,
  repeatUnit: 'day',
  reminder: null,
  estimate: 0,
  ...over,
});

test('columnOf splits by due date against today', () => {
  const today = todayKey();
  assert.equal(columnOf(task({ id: 'a', due: addDays(today, -1) })), 'overdue');
  assert.equal(columnOf(task({ id: 'b', due: today })), 'later');
  assert.equal(columnOf(task({ id: 'c', due: addDays(today, 4) })), 'later');
  assert.equal(columnOf(task({ id: 'd' })), 'none');
});

test('buildColumns always returns the three columns in order', () => {
  const cols = buildColumns([], 'due');
  assert.deepEqual(
    cols.map((c) => c.id),
    ['overdue', 'later', 'none'],
  );
  assert.deepEqual(
    cols.map((c) => c.count),
    [0, 0, 0],
  );
});

test('pinned tasks come first, then by priority', () => {
  const today = todayKey();
  const later = buildColumns(
    [
      task({ id: 'low', due: today, priority: 1, title: 'low' }),
      task({ id: 'pinned', due: today, priority: 0, pinned: true, title: 'pinned' }),
      task({ id: 'high', due: today, priority: 3, title: 'high' }),
      task({ id: 'none', due: today, priority: 0, title: 'none' }),
      task({ id: 'medium', due: today, priority: 2, title: 'medium' }),
    ],
    'manual',
  )[1];
  assert.deepEqual(
    later.groups.map((g) => g.id),
    ['pinned', 'high', 'medium', 'low', 'none'],
  );
  assert.equal(later.count, 5);
});

test('empty groups are dropped and sorting applies inside a group', () => {
  const today = todayKey();
  const [overdue] = buildColumns(
    [
      task({ id: 'b', due: addDays(today, -1), priority: 2, title: 'B' }),
      task({ id: 'a', due: addDays(today, -5), priority: 2, title: 'A' }),
    ],
    'due',
  );
  assert.equal(overdue.groups.length, 1);
  assert.deepEqual(
    overdue.groups[0].tasks.map((t) => t.id),
    ['a', 'b'],
  );
});
