import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildKarma } from './karma.ts';
import { addDays, todayKey } from './date.ts';

const at = (key: string) => new Date(`${key}T10:00:00`).getTime();

test('finished tasks, focus minutes and habit days all earn points', () => {
  const today = todayKey();
  const tasks = [
    { completed: true, completedAt: at(today), priority: 3, deletedAt: null },
    { completed: true, completedAt: at(addDays(today, -2)), priority: 0, deletedAt: null },
    { completed: false, priority: 3, deletedAt: null },
  ] as never;
  const sessions = [{ start: at(today), minutes: 50 }] as never;
  const habits = [{ deletedAt: null, perDay: 1, log: { [today]: 1 } }] as never;

  const karma = buildKarma(tasks, habits, sessions, today);
  assert.equal(karma.fromTasks, 25);
  assert.equal(karma.fromFocus, 10);
  assert.equal(karma.fromHabits, 5);
  assert.equal(karma.total, 40);
  assert.equal(karma.today, 15 + 10 + 5);
  assert.equal(karma.week, 40);
  assert.equal(karma.level.en, 'Beginner');
  assert.equal(karma.next?.en, 'Active');
  assert.equal(karma.progress, 80);
});

test('only days that reached the habit target earn habit points', () => {
  const today = todayKey();
  const habits = [{ deletedAt: null, perDay: 4, log: { [today]: 2 } }] as never;
  const karma = buildKarma([], habits, [], today);
  assert.equal(karma.fromHabits, 0);
  assert.equal(karma.total, 0);
});

test('a long habit streak pays a little more per day', () => {
  const today = todayKey();
  const log: Record<string, number> = {};
  for (let i = 0; i < 10; i++) log[addDays(today, -i)] = 1;
  const karma = buildKarma([], [{ deletedAt: null, perDay: 1, log }] as never, [], today);
  assert.ok(karma.fromHabits > 10 * 5, `expected streak bonus, got ${karma.fromHabits}`);
});
