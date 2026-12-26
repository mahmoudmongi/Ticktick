import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesQuery, parseQuery, queryChips } from './search.ts';
import type { Task } from '../types.ts';

const task = (patch: Partial<Task> = {}): Task => ({
  id: 't1',
  projectId: 'p1',
  title: 'مراجعة عقد',
  notes: '',
  createdAt: 1,
  updatedAt: 1,
  due: '2026-12-25',
  time: null,
  priority: 2,
  tags: ['عمل'],
  subtasks: [],
  completed: false,
  completedAt: null,
  recurrence: 'none',
  repeatEvery: 1,
  repeatUnit: 'day',
  reminder: null,
  estimate: 0,
  deletedAt: null,
  ...patch,
});

const today = '2026-12-25';

test('plain words stay plain', () => {
  const parsed = parseQuery('عقد');
  assert.equal(parsed.text, 'عقد');
  assert.equal(parsed.advanced, false);
});

test('tags, priorities and lists are read as filters', () => {
  const parsed = parseQuery('#عمل !3 list:دراسة مراجعة');
  assert.deepEqual(parsed.tags, ['عمل']);
  assert.deepEqual(parsed.priorities, [3]);
  assert.equal(parsed.list, 'دراسة');
  assert.equal(parsed.text, 'مراجعة');
  assert.equal(parsed.advanced, true);
});

test('is: operators switch status, due window and flags', () => {
  assert.equal(parseQuery('is:done').status, 'done');
  assert.equal(parseQuery('is:overdue').due, 'overdue');
  assert.equal(parseQuery('is:week').due, 'week');
  assert.equal(parseQuery('is:pinned').only, 'pinned');
  assert.equal(parseQuery('is:wontdo').only, 'wontdo');
});

test('every tag must match, not any', () => {
  const parsed = parseQuery('#عمل #دراسة');
  assert.equal(matchesQuery(task({ tags: ['عمل'] }), parsed, { today }), false);
  assert.equal(matchesQuery(task({ tags: ['عمل', 'دراسة'] }), parsed, { today }), true);
});

test('filtered search respects priority, list name and completed state', () => {
  assert.equal(matchesQuery(task(), parseQuery('!3'), { today }), false);
  assert.equal(matchesQuery(task(), parseQuery('!2'), { today }), true);
  assert.equal(matchesQuery(task(), parseQuery('list:دراسة'), { today, projectName: 'دراسة' }), true);
  assert.equal(matchesQuery(task({ completed: true }), parseQuery(''), { today }), false);
  assert.equal(matchesQuery(task({ completed: true }), parseQuery('is:done'), { today }), true);
});

test('overdue and week windows use the given day', () => {
  assert.equal(matchesQuery(task({ due: '2026-12-20' }), parseQuery('is:overdue'), { today }), true);
  assert.equal(matchesQuery(task({ due: '2026-12-22' }), parseQuery('is:week'), { today }), false);
  assert.equal(matchesQuery(task({ due: '2026-12-28' }), parseQuery('is:week'), { today }), true);
});

test('chips describe the parsed query', () => {
  assert.deepEqual(queryChips(parseQuery('#عمل !1 is:today')), ['#عمل', '!1', 'is:today']);
});
