import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commentStamp } from './relative.ts';

test('comment stamps read as relative time', () => {
  const now = Date.now();
  assert.equal(commentStamp(now - 5_000, 'ar'), 'الآن');
  assert.equal(commentStamp(now - 5 * 60_000, 'ar'), 'قبل 5 د');
  assert.equal(commentStamp(now - 3 * 3_600_000, 'en'), '3h ago');
  assert.equal(commentStamp(now - 26 * 3_600_000, 'en'), 'yesterday');
  assert.equal(commentStamp(now - 3 * 86_400_000, 'en'), '3d ago');
});
