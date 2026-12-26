import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupTasks, isOverdue, selectViewTasks } from './select.ts';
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

test("won't-do tasks leave the open lists but get their own view", () => {
  const tasks = [task('open'), task('nope', { wontDo: true }), task('done', { completed: true })];
  assert.deepEqual(
    selectViewTasks(tasks, view).map((x) => x.id),
    ['open'],
  );
  assert.deepEqual(
    selectViewTasks(tasks, { type: 'smart', id: 'wontdo' }).map((x) => x.id),
    ['nope'],
  );
});

test("won't-do tasks are not counted as overdue", () => {
  const yesterday = addDays(todayKey(), -1);
  assert.equal(isOverdue(task('a', { due: yesterday })), true);
  assert.equal(isOverdue(task('b', { due: yesterday, wontDo: true })), false);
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

test('tasks can be sorted by title and grouped by tag', () => {
  const projects = [{ id: 'p1', name: 'العمل' }] as never;
  const tasks = [
    { id: '1', title: 'ب', projectId: 'p1', tags: ['عمل'], due: null, time: null, priority: 0, createdAt: 1 },
    { id: '2', title: 'أ', projectId: 'p1', tags: [], due: null, time: null, priority: 0, createdAt: 2 },
  ] as never;
  const view = { type: 'smart', id: 'all' } as never;

  const sorted = groupTasks(tasks, view, 'ar', 'title', 'none', projects);
  assert.deepEqual(sorted.flatMap((g) => g.tasks.map((x) => x.title)), ['أ', 'ب']);

  const grouped = groupTasks(tasks, view, 'ar', 'manual', 'tag', projects);
  assert.deepEqual(grouped.map((g) => g.label), ['#عمل', 'بلا وسم']);
});

test('grouping by list shows project names, not ids', () => {
  const projects = [{ id: 'p1', name: 'العمل' }] as never;
  const tasks = [{ id: '1', title: 'أ', projectId: 'p1', tags: [], due: null, time: null, priority: 0, createdAt: 1 }] as never;
  const grouped = groupTasks(tasks, { type: 'smart', id: 'all' } as never, 'ar', 'manual', 'project', projects);
  assert.deepEqual(grouped.map((g) => g.label), ['العمل']);
});
