import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextOccurrence } from './recurrence.ts';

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
