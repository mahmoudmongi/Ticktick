import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdownTone, daysUntil, sortCountdowns } from './countdown.ts';

test('countdowns count the days left, and yearly ones roll to next year', () => {
  assert.equal(daysUntil({ date: '2027-01-10', yearly: false }, '2026-12-25'), 16);
  assert.equal(daysUntil({ date: '2026-12-20', yearly: false }, '2026-12-25'), -5);
  assert.equal(daysUntil({ date: '2024-03-01', yearly: true }, '2026-12-25'), 66);
  assert.equal(daysUntil({ date: '2020-12-25', yearly: true }, '2026-12-25'), 0);
  assert.equal(daysUntil({ date: '2020-12-26', yearly: true }, '2026-12-25'), 1);
});

test('yearly 29 February lands on 1 March in common years', () => {
  assert.equal(daysUntil({ date: '2024-02-29', yearly: true }, '2026-02-27'), 2);
});

test('countdowns sort by nearest and get a tone', () => {
  const list = [
    { date: '2027-03-01', yearly: false },
    { date: '2026-12-25', yearly: false },
    { date: '2027-01-01', yearly: false },
  ] as never[];
  assert.deepEqual(
    sortCountdowns(list, '2026-12-25').map((c) => c.date),
    ['2026-12-25', '2027-01-01', '2027-03-01'],
  );
  assert.equal(countdownTone(0), 'today');
  assert.equal(countdownTone(3), 'soon');
  assert.equal(countdownTone(30), 'later');
  assert.equal(countdownTone(-1), 'past');
});
