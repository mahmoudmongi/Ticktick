import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFilter, filterSummary } from './filters.ts';
import { addDays } from './date.ts';

const today = '2026-12-25';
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

const ids = (tasks: any[]) => tasks.map((x) => x.id);

test('open is the default status and hides completed and trashed tasks', () => {
  const tasks = [task('a'), task('b', { completed: true }), task('c', { deletedAt: 1 })];
  assert.deepEqual(ids(applyFilter(tasks, {}, today)), ['a']);
  assert.deepEqual(ids(applyFilter(tasks, { status: 'done' }, today)), ['b']);
  assert.deepEqual(ids(applyFilter(tasks, { status: 'all' }, today)), ['a', 'b']);
});

test('filters by any of the selected priorities', () => {
  const tasks = [task('high', { priority: 3 }), task('mid', { priority: 2 }), task('none')];
  assert.deepEqual(ids(applyFilter(tasks, { priority: [3, 2] }, today)), ['high', 'mid']);
});

test('due buckets respect the reference day', () => {
  const tasks = [
    task('late', { due: addDays(today, -1) }),
    task('now', { due: today }),
    task('soon', { due: addDays(today, 4) }),
    task('later', { due: addDays(today, 40) }),
    task('none'),
  ];
  assert.deepEqual(ids(applyFilter(tasks, { due: 'overdue' }, today)), ['late']);
  assert.deepEqual(ids(applyFilter(tasks, { due: 'today' }, today)), ['now']);
  assert.deepEqual(ids(applyFilter(tasks, { due: 'week' }, today)), ['now', 'soon']);
  assert.deepEqual(ids(applyFilter(tasks, { due: 'month' }, today)), ['now', 'soon']);
  assert.deepEqual(ids(applyFilter(tasks, { due: 'none' }, today)), ['none']);
});

test('matches tags, project and free text together', () => {
  const tasks = [
    task('a', { tags: ['work'], projectId: 'p2', notes: 'report draft' }),
    task('b', { tags: ['home'], projectId: 'p2' }),
    task('c', { tags: ['work'], projectId: 'p1' }),
  ];
  assert.deepEqual(ids(applyFilter(tasks, { tags: ['work'], projectId: 'p2' }, today)), ['a']);
  assert.deepEqual(ids(applyFilter(tasks, { query: 'draft' }, today)), ['a']);
});

test('summarises the conditions for the header', () => {
  const summary = filterSummary({ priority: [3], due: 'today', tags: ['work'] }, 'en', []);
  assert.equal(summary, 'High · Today · #work');
});
