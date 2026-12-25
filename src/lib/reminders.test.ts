import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminderLabel, taskReminders } from './reminders.ts';

const task = (extra: Record<string, unknown>) => ({ reminder: null, ...extra }) as any;

test('falls back to the legacy single reminder', () => {
  assert.deepEqual(taskReminders(task({ reminder: 15 })), [15]);
  assert.deepEqual(taskReminders(task({})), []);
});

test('prefers the list, de-duplicates it, and sorts the longest lead first', () => {
  assert.deepEqual(taskReminders(task({ reminders: [5, 60, 5, 0], reminder: 30 })), [60, 5, 0]);
});

test('labels read naturally in both languages', () => {
  assert.equal(reminderLabel(0, 'ar'), 'في الموعد');
  assert.equal(reminderLabel(15, 'ar'), 'قبل 15 دقيقة');
  assert.equal(reminderLabel(120, 'en'), '2h before');
  assert.equal(reminderLabel(1440, 'en'), '1 day before');
});
