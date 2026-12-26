import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSyncCode, newSyncCode, pullVault, pushVault } from './vault.ts';

test('a generated sync code is long, url-safe and different every time', () => {
  const a = newSyncCode();
  const b = newSyncCode();
  assert.equal(a.length, 24);
  assert.match(a, /^[a-z0-9]{24}$/);
  assert.notEqual(a, b);
});

test('a pasted code is normalised: spaced, upper case and dashes still work', () => {
  assert.equal(cleanSyncCode('  A1B2-C3D4 E5F6  '), 'a1b2c3d4e5f6');
});

test('pulling an unused code resolves to null instead of throwing', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"error":"empty"}', { status: 404 })) as typeof fetch;
  try {
    assert.equal(await pullVault('a'.repeat(24)), null);
  } finally {
    globalThis.fetch = original;
  }
});

test('a conflicting write comes back as the other device copy, not as an error', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: 'conflict', doc: { rev: 7, updatedAt: 5, snapshot: { tasks: [] } } }), {
      status: 409,
    })) as typeof fetch;
  try {
    const write = await pushVault('a'.repeat(24), { tasks: [], projects: [], habits: [], sessions: [] } as never, 3);
    assert.equal(write.conflict?.rev, 7);
  } finally {
    globalThis.fetch = original;
  }
});
