import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextOccurrence } from './recurrence.ts';
import { addDays, todayKey } from './date.ts';

const task = (extra: Record<string, unknown>) => ({ due: '2026-12-25', recurrence: 'none', ...extra }) as any;

test('simple recurrences advance from the due day', () => {
  assert.equal(nextOccurrence(task({ recurrence: 'daily' })), '2026-12-26');
  assert.equal(nextOccurrence(task({ recurrence: 'weekly' })), '2027-01-01');
  assert.equal(nextOccurrence(task({ recurrence: 'monthly' })), '2027-01-25');
  assert.equal(nextOccurrence(task({ recurrence: 'yearly' })), '2027-12-25');
});

test('weekdays skips the weekend', () => {
  // 2026-12-25 is a Friday; the helper treats Sunday as a weekend day too
  assert.equal(nextOccurrence(task({ recurrence: 'weekdays' })), '2026-12-28');
});

test('custom intervals respect the unit and clamp to at least one', () => {
  assert.equal(nextOccurrence(task({ recurrence: 'custom', repeatEvery: 3, repeatUnit: 'day' })), '2026-12-28');
  assert.equal(nextOccurrence(task({ recurrence: 'custom', repeatEvery: 2, repeatUnit: 'week' })), '2027-01-08');
  assert.equal(nextOccurrence(task({ recurrence: 'custom', repeatEvery: 2, repeatUnit: 'month' })), '2027-02-25');
  assert.equal(nextOccurrence(task({ recurrence: 'custom', repeatEvery: 0, repeatUnit: 'day' })), '2026-12-26');
});

test('none keeps the same day', () => {
  assert.equal(nextOccurrence(task({ recurrence: 'none' })), '2026-12-25');
});

test('weekly can target chosen weekdays', () => {
  // 2026-12-25 is a Friday; Monday (1) and Wednesday (3) are next
  assert.equal(nextOccurrence(task({ recurrence: 'weekly', repeatOn: [1, 3] })), '2026-12-28');
  assert.equal(
    nextOccurrence(task({ due: '2026-12-28', recurrence: 'weekly', repeatOn: [1, 3] })),
    '2026-12-30',
  );
  // an empty list keeps the plain seven-day step
  assert.equal(nextOccurrence(task({ recurrence: 'weekly', repeatOn: [] })), '2027-01-01');
});

test('monthly repeats on the chosen day of the month', () => {
  // due 2026-12-25, but the repeat is pinned to the 1st
  assert.equal(nextOccurrence(task({ recurrence: 'monthly', repeatDay: 1 })), '2027-01-01');
  assert.equal(
    nextOccurrence(task({ due: '2027-01-31', recurrence: 'monthly', repeatDay: 31 })),
    '2027-02-28',
  );
  // no repeatDay keeps the due date's day
  assert.equal(nextOccurrence(task({ recurrence: 'monthly' })), '2027-01-25');
});

test('repeat after completion counts from the day the task was finished', () => {
  const today = todayKey();
  const late = { recurrence: 'daily', due: addDays(today, -3), repeatFromCompletion: true } as never;
  assert.equal(nextOccurrence(late), addDays(today, 1));

  const onTime = { recurrence: 'daily', due: addDays(today, 2), repeatFromCompletion: true } as never;
  assert.equal(nextOccurrence(onTime), addDays(today, 3));

  const plain = { recurrence: 'daily', due: addDays(today, -3) } as never;
  assert.equal(nextOccurrence(plain), addDays(today, -2));
});
