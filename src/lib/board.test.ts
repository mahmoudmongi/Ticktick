import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBoardColumns } from './board.ts';
import type { Project, Task } from '../types.ts';
import { addDays, todayKey } from './date.ts';

const t = (key: string) => key;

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

const project = (id: string, name: string, order = 0): Project => ({
  id,
  name,
  color: '#123',
  icon: 'list',
  order,
  updatedAt: 0,
  deletedAt: null,
});

test('priority grouping keeps four columns and drops finished or abandoned tasks', () => {
  const tasks = [
    task({ id: 'a', priority: 3 }),
    task({ id: 'b', priority: 0 }),
    task({ id: 'done', priority: 3, completed: true }),
    task({ id: 'wont', priority: 3, wontDo: true }),
  ];
  const cols = buildBoardColumns({ tasks, projects: [], group: 'priority', t });
  assert.deepEqual(cols.map((c) => c.id), ['p3', 'p2', 'p1', 'p0']);
  assert.deepEqual(cols[0].tasks.map((x) => x.id), ['a']);
  assert.deepEqual(cols[3].patch, { priority: 0 });
});

test('project grouping lists projects in order then the inbox', () => {
  const tasks = [task({ id: 'a', projectId: 'x' }), task({ id: 'b' })];
  const cols = buildBoardColumns({
    tasks,
    projects: [project('y', 'Y', 2), project('x', 'X', 1)],
    group: 'project',
    t,
  });
  assert.deepEqual(cols.map((c) => c.id), ['x', 'y', 'inbox']);
  assert.deepEqual(cols[0].tasks.map((x) => x.id), ['a']);
  assert.deepEqual(cols[2].patch, { projectId: 'inbox' });
});

test('tag grouping builds one column per tag plus a no-tag column', () => {
  const tasks = [task({ id: 'a', tags: ['work'] }), task({ id: 'b', tags: ['home', 'work'] }), task({ id: 'c' })];
  const cols = buildBoardColumns({ tasks, projects: [], group: 'tag', t });
  assert.deepEqual(cols.map((c) => c.id), ['tag:home', 'tag:work', 'tag:']);
  assert.deepEqual(cols[1].tasks.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(cols[2].patch, { tags: [] });
});

test('due grouping buckets tasks and drops them into the right day', () => {
  const today = todayKey();
  const tasks = [
    task({ id: 'late', due: addDays(today, -2) }),
    task({ id: 'now', due: today }),
    task({ id: 'tom', due: addDays(today, 1) }),
    task({ id: 'week', due: addDays(today, 5) }),
    task({ id: 'later', due: addDays(today, 20) }),
    task({ id: 'none' }),
  ];
  const cols = buildBoardColumns({ tasks, projects: [], group: 'due', t });
  assert.deepEqual(cols.map((c) => c.id), ['due:today', 'due:tomorrow', 'due:week', 'due:later', 'due:none']);
  assert.deepEqual(cols[0].tasks.map((x) => x.id), ['late', 'now']);
  assert.deepEqual(cols[1].tasks.map((x) => x.id), ['tom']);
  assert.deepEqual(cols[2].tasks.map((x) => x.id), ['week']);
  assert.deepEqual(cols[3].tasks.map((x) => x.id), ['later']);
  assert.deepEqual(cols[4].tasks.map((x) => x.id), ['none']);
  assert.equal(cols[1].patch.due, addDays(today, 1));
  assert.equal(cols[4].patch.due, null);
});

test('soft-deleted projects never get a column', () => {
  const cols = buildBoardColumns({
    tasks: [],
    projects: [project('gone', 'Gone')],
    group: 'project',
    t,
  });
  assert.deepEqual(cols.map((c) => c.id), ['gone', 'inbox']);
  const hidden = buildBoardColumns({
    tasks: [],
    projects: [{ ...project('gone', 'Gone'), deletedAt: 5 }],
    group: 'project',
    t,
  });
  assert.deepEqual(hidden.map((c) => c.id), ['inbox']);
});
