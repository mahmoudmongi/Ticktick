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

test('any-match lets one rule through and created/repeat/attachment rules work', () => {
  const now = Date.now();
  const base = { ...task('a'), createdAt: now, recurrence: 'none' as const } as any;
  const withDue = { ...base, due: '2026-12-20', priority: 3 as const };
  const recent = applyFilter([withDue], { match: 'any', priority: [1], due: 'overdue' }, '2026-12-25');
  assert.equal(recent.length, 1);
  const strict = applyFilter([withDue], { match: 'all', priority: [1], due: 'overdue' }, '2026-12-25');
  assert.equal(strict.length, 0);
  assert.equal(applyFilter([base], { createdWithin: 1 }).length, 1);
  assert.equal(applyFilter([base], { repeating: true }).length, 0);
  assert.equal(applyFilter([base], { repeating: false }).length, 1);
  assert.equal(applyFilter([base], { hasAttachments: true }).length, 0);
});
