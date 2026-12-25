import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskDays } from './date.ts';
import { withScheme } from './links.ts';

test('a task occupies its whole start..due range', () => {
  assert.deepEqual(taskDays({ due: '2026-12-25' }), ['2026-12-25']);
  assert.deepEqual(taskDays({ due: '2026-12-25', start: '2026-12-23' }), ['2026-12-23', '2026-12-24', '2026-12-25']);
  assert.deepEqual(taskDays({ due: '2026-12-25', start: '2026-12-25' }), ['2026-12-25']);
  assert.deepEqual(taskDays({ due: '2026-12-25', start: '2026-12-28' }), ['2026-12-25']);
  assert.deepEqual(taskDays({ start: '2026-12-25' }), ['2026-12-25']);
  assert.deepEqual(taskDays({}), []);
});

test('links gain a scheme only when they lack one', () => {
  assert.equal(withScheme('example.com/doc'), 'https://example.com/doc');
  assert.equal(withScheme('  https://a.b  '), 'https://a.b');
  assert.equal(withScheme('mailto:me@x.com'), 'mailto:me@x.com');
  assert.equal(withScheme(''), '');
});
