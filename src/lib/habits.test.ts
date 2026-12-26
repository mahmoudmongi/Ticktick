import { test } from 'node:test';
import assert from 'node:assert/strict';
import { habitLevel, habitMonth, habitMonthRate, habitStreak, habitYear } from './select.ts';
import { addDays, fromKey, todayKey } from './date.ts';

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

test('contribution levels scale with the daily target', () => {
  const h = habit({ '2026-12-18': 1, '2026-12-19': 2, '2026-12-20': 3, '2026-12-21': 4 }) as any;
  const target4 = { ...h, perDay: 4 } as any;
  assert.equal(habitLevel(target4, '2026-12-17'), 0);
  assert.equal(habitLevel(target4, '2026-12-18'), 1);
  assert.equal(habitLevel(target4, '2026-12-19'), 2);
  assert.equal(habitLevel(target4, '2026-12-20'), 3);
  assert.equal(habitLevel(target4, '2026-12-21'), 4);
  assert.equal(habitLevel(h, '2026-12-18'), 4, 'a single log meets the default target');
});

test('the year graph keeps 26 aligned weeks ending with the current one', () => {
  const cells = habitYear(habit({}), 6, 26);
  assert.equal(cells.length, 182);
  assert.equal(fromKey(cells[0].key).getDay(), 6);
  assert.equal(fromKey(cells[181].key).getDay(), 5);
  assert.ok(cells.some((c) => c.isToday));
  assert.ok(cells.every((c) => c.level >= 0 && c.level <= 4));
});

test('a skipped day does not break the streak and does not extend it', () => {
  const today = todayKey();
  const h = habit({ [today]: 1, [addDays(today, -2)]: 1, [addDays(today, -3)]: 1 }) as any;
  assert.equal(habitStreak(h), 1, 'yesterday missing breaks the run');
  h.frozen = [addDays(today, -1)];
  assert.equal(habitStreak(h), 3, 'the skipped day is walked over');
  h.frozen = [addDays(today, -1), today];
  assert.equal(habitStreak(h), 2, 'a skipped today still counts the days before it');
});

test('month cells carry the freeze flag so the grid can mark them', () => {
  const h = habit({}) as any;
  h.frozen = [addDays(todayKey(), -1)];
  const cells = habitMonth(h, 6, 5);
  assert.equal(cells.filter((c) => c.frozen).length, 1);
  assert.equal(habitYear(h, 6, 26).filter((c) => c.frozen).length, 1);
});
