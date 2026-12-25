import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSnapshot } from './merge.ts';

const task = (id: string, updatedAt: number, extra: Record<string, unknown> = {}) =>
  ({ id, updatedAt, deletedAt: null, title: id, ...extra }) as any;
const empty = { tasks: [] as any[], projects: [] as any[], habits: [] as any[], sessions: [] as any[] };

test('keeps the newest copy of a record', () => {
  const local = { tasks: [task('a', 10, { title: 'old' })], projects: [], habits: [], sessions: [] };
  const remote = { tasks: [task('a', 20, { title: 'new' })], projects: [], habits: [], sessions: [] };
  const out = mergeSnapshot(local, remote);
  assert.equal(out.tasks.length, 1);
  assert.equal(out.tasks[0].title, 'new');
});

test('local wins when it is newer', () => {
  const local = { tasks: [task('a', 30, { title: 'local' })], projects: [], habits: [], sessions: [] };
  const remote = { tasks: [task('a', 20, { title: 'remote' })], projects: [], habits: [], sessions: [] };
  assert.equal(mergeSnapshot(local, remote).tasks[0].title, 'local');
});

test('unions disjoint ids', () => {
  const local = { tasks: [task('a', 1)], projects: [], habits: [], sessions: [] };
  const remote = { tasks: [task('b', 1)], projects: [], habits: [], sessions: [] };
  assert.deepEqual(mergeSnapshot(local, remote).tasks.map((t) => t.id).sort(), ['a', 'b']);
});

test('a newer tombstone stays deleted', () => {
  const local = { tasks: [task('a', 10)], projects: [], habits: [], sessions: [] };
  const remote = { tasks: [task('a', 11, { deletedAt: 11 })], projects: [], habits: [], sessions: [] };
  const out = mergeSnapshot(local, remote);
  assert.equal(out.tasks[0].deletedAt, 11);
});

test('sessions are deduped by id and kept in time order', () => {
  const s = (id: string, start: number) => ({ id, start, minutes: 25, taskId: null }) as any;
  const local = { tasks: [], projects: [], habits: [], sessions: [s('x', 5), s('y', 9)] };
  const remote = { tasks: [], projects: [], habits: [], sessions: [s('x', 5), s('z', 1)] };
  const out = mergeSnapshot(local, remote);
  assert.deepEqual(out.sessions.map((x) => x.id), ['z', 'x', 'y']);
});

test('tolerates a partial remote snapshot', () => {
  const local = { tasks: [task('a', 1)], projects: [], habits: [], sessions: [] };
  assert.equal(mergeSnapshot(local, empty).tasks.length, 1);
});
