import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPushItems, inQuietHours } from './push.ts';
import { addDays, todayKey } from './date.ts';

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
    { lang: 'ar', now },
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
    { lang: 'ar', now },
  );
  assert.deepEqual(items.map((item) => item.title), ['soon']);
  assert.equal(items[0].url, '/?task=soon');
});

test('a habit with a reminder time yields one nudge per day, skipping logged days', () => {
  const today = todayKey();
  const now = new Date(`${today}T00:00:00`).getTime();
  const habit = {
    id: 'h1',
    name: 'قراءة',
    color: '#000',
    icon: 'book',
    target: 5,
    log: { [today]: 1 },
    reminderTime: '21:00',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
  };
  const items = buildPushItems([], [], { lang: 'ar', now, habits: [habit] as never });
  assert.equal(items.length, 9);
  assert.equal(items[0].title, 'قراءة');
  assert.equal(items[0].body, 'وقت عادتك — سجّلها دلوقتي');
  assert.equal(items[0].url, '/?habit=h1');
  assert.equal(items[0].id, `h1:habit:${addDays(today, 1)}`);
  assert.ok(items.every((item) => item.id.startsWith('h1:habit:')));
});

test('the morning digest counts the day it belongs to', () => {
  const today = todayKey();
  const tomorrow = addDays(today, 1);
  const now = new Date(`${today}T00:00:00`).getTime();
  const items = buildPushItems(
    [
      task('a', { due: tomorrow, priority: 3 }),
      task('b', { due: tomorrow }),
      task('c', { due: tomorrow, completed: true }),
    ],
    [] as never,
    { lang: 'ar', now, digestTime: '07:30' },
  );
  const digest = items.filter((item) => item.id.startsWith('digest:'));
  assert.equal(digest.length, 1);
  assert.equal(digest[0].title, 'مهام النهاردة');
  assert.equal(digest[0].body, '2 مهام النهاردة · 1 عاجلة');
  assert.equal(digest[0].url, '/?view=today');
  assert.equal(digest[0].id, `digest:${tomorrow}`);
});

test('quiet hours hold back reminders except ones the user snoozed', () => {
  const now = new Date('2026-12-26T08:00:00').getTime();
  const items = buildPushItems(
    [
      task('night', { due: '2026-12-26', time: '23:30' }),
      task('noon', { due: '2026-12-26', time: '12:00' }),
    ],
    [] as never,
    { lang: 'ar', now, quiet: { from: '22:00', to: '07:00' } },
  );
  assert.deepEqual(items.map((item) => item.title), ['noon']);

  const at = (hhmm: string) => new Date(`2026-12-26T${hhmm}:00`).getTime();
  const quiet = { from: '22:00', to: '07:00' };
  assert.equal(inQuietHours(at('23:30'), quiet), true);
  assert.equal(inQuietHours(at('03:00'), quiet), true);
  assert.equal(inQuietHours(at('07:00'), quiet), false);
  assert.equal(inQuietHours(at('12:00'), quiet), false);
  assert.equal(inQuietHours(at('23:30'), { from: '09:00', to: '09:00' }), false);
});

test('a constant reminder carries its repeat interval and a 24h stop', () => {
  const at = new Date(`${addDays(todayKey(), 1)}T09:00`);
  const items = buildPushItems([task('a', { due: addDays(todayKey(), 1), reminderRepeat: 30 })], [], {
    lang: 'en',
    now: at.getTime() - 3_600_000,
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].repeat, 30);
  assert.equal(items[0].until, at.getTime() + 24 * 3_600_000);
});

test("won't-do tasks are never pushed", () => {
  const items = buildPushItems([task('a', { due: addDays(todayKey(), 1), wontDo: true })], [], {
    lang: 'en',
    now: Date.now(),
  });
  assert.equal(items.length, 0);
});
