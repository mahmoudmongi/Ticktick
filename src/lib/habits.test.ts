import { test } from 'node:test';
import assert from 'node:assert/strict';
import { habitMonth, habitMonthRate, habitStreak } from './select.ts';
import { fromKey, todayKey } from './date.ts';

const habit = (log: Record<string, number>) => ({ log }) as any;

test('the heatmap covers five weeks aligned to the week start', () => {
  const cells = habitMonth(habit({}), 0);
  assert.equal(cells.length, 35);
  assert.equal(fromKey(cells[0].key).getDay(), 0);
  assert.equal(fromKey(cells[6].key).getDay(), 6);
  const todayIdx = cells.findIndex((c) => c.isToday);
  assert.ok(todayIdx >= 0);
  assert.equal(cells.filter((c) => c.isFuture).length, 34 - todayIdx);
});

test('a saturday week start shifts the first column', () => {
  const cells = habitMonth(habit({}), 6);
  assert.equal(fromKey(cells[0].key).getDay(), 6);
});

test('the rate ignores future days and counts check-ins', () => {
  assert.equal(habitMonthRate(habit({}), 0), 0);
  const rate = habitMonthRate(habit({ [todayKey()]: 1 }), 0);
  assert.ok(rate > 0 && rate < 100, `rate was ${rate}`);
});

test('a habit with a per-day target only counts as done when the count is reached', () => {
  const today = todayKey();
  const target = { log: { [today]: 2 }, perDay: 4 } as any;
  assert.equal(habitStreak(target), 0);
  assert.equal(habitMonth(target, 0).find((c) => c.isToday)!.done, false);

  const full = { log: { [today]: 4 }, perDay: 4 } as any;
  assert.equal(habitStreak(full), 1);
  assert.equal(habitMonth(full, 0).find((c) => c.isToday)!.done, true);
});
