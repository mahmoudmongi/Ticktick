import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeSaved } from './rehydrate.ts';

const current = {
  tasks: [] as unknown[],
  projects: [] as unknown[],
  view: { type: 'smart', id: 'today' },
  settings: { lang: 'ar', theme: 'light' },
  deviceId: 'dev-1',
};

test('missing or malformed lists fall back to the defaults', () => {
  const merged = sanitizeSaved({ tasks: null, projects: 'oops' } as never, current, ['tasks', 'projects']);
  assert.deepEqual(merged.tasks, []);
  assert.deepEqual(merged.projects, []);
});

test('a real list is kept as-is', () => {
  const tasks = [{ id: 'a' }];
  const merged = sanitizeSaved({ tasks } as never, current, ['tasks', 'projects']);
  assert.equal(merged.tasks, tasks);
});

test('an unusable view falls back, a valid one survives', () => {
  assert.deepEqual(sanitizeSaved({ view: { type: 42 } } as never, current, []).view, current.view);
  assert.deepEqual(sanitizeSaved({ view: { type: 'project' } } as never, current, []).view, current.view);
  const good = { type: 'project', id: 'p1' };
  assert.deepEqual(sanitizeSaved({ view: good } as never, current, []).view, good);
});

test('settings merge over the defaults and other keys pass through', () => {
  const merged = sanitizeSaved({ settings: { theme: 'dark' }, deviceId: 'dev-2' } as never, current, []);
  assert.deepEqual(merged.settings, { lang: 'ar', theme: 'dark' });
  assert.equal(merged.deviceId, 'dev-2');
});

test('non-object settings keep the defaults', () => {
  assert.deepEqual(sanitizeSaved({ settings: 'x' } as never, current, []).settings, current.settings);
});
