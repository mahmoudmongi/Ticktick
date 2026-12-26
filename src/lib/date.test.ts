import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMinutes, endTime } from './date.ts';


test('a task duration turns a start time into an end time', () => {
  assert.equal(addMinutes('09:00', 90), '10:30');
  assert.equal(addMinutes('23:30', 60), '00:30');
  assert.equal(endTime('09:00', 45), '09:45');
  assert.equal(endTime('09:00', undefined), null);
  assert.equal(endTime(null, 60), null);
});
