import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPushItems } from './push.ts';

const project = (id: string, name: string) => ({ id, name, color: '#000', createdAt: 0, updatedAt: 0, deletedAt: null });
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
    ...extra,
  }) as never;

test('each reminder becomes one notification titled with the task name', () => {
  const now = new Date('2026-12-26T08:00:00').getTime();
  const items = buildPushItems(
    [task('تقرير المبيعات', { due: '2026-12-26', time: '10:00', reminders: [30, 0] })],
    [project('p1', 'العمل')] as never,
    'ar',
    now,
  );
  assert.equal(items.length, 2);
  assert.deepEqual(items.map((item) => item.title), ['تقرير المبيعات', 'تقرير المبيعات']);
  assert.equal(items[0].body, 'العمل · 10:00 ص');
  const due = new Date('2026-12-26T10:00:00').getTime();
  assert.equal(items[0].at, due - 30 * 60_000);
  assert.equal(items[1].at, due);
});

test('past, completed and far-future reminders are dropped', () => {
  const now = new Date('2026-12-26T08:00:00').getTime();
  const items = buildPushItems(
    [
      task('past', { due: '2026-12-26', time: '07:00' }),
      task('done', { due: '2026-12-26', time: '12:00', completed: true }),
      task('far', { due: '2027-06-01', time: '12:00' }),
      task('soon', { due: '2026-12-26', time: '12:00' }),
    ],
    [] as never,
    'ar',
    now,
  );
  assert.deepEqual(items.map((item) => item.title), ['soon']);
  assert.equal(items[0].url, '/?task=soon');
});
