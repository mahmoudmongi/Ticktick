import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSharePayload, decodeShare, encodeShare } from './share.ts';

const snapshot = {
  projects: [
    { id: 'p1', name: 'العمل', color: '#2D50E6' },
    { id: 'p2', name: 'شخصي', color: '#12A594' },
  ],
  tasks: [
    { id: 't1', title: 'مراجعة التقرير', notes: 'الأرقام', due: '2026-12-30', time: '10:00', priority: 2, tags: ['عمل'], subtasks: [{ id: 's1', title: 'جزء', done: true }], projectId: 'p1', completed: false, deletedAt: null },
    { id: 't2', title: 'تم خلاص', projectId: 'p1', completed: true, deletedAt: null, tags: [], subtasks: [] },
    { id: 't3', title: 'محذوفة', projectId: 'p2', completed: false, deletedAt: 1, tags: [], subtasks: [] },
  ],
} as never;

test('share payload keeps open tasks and their list names', () => {
  const payload = buildSharePayload(snapshot, 'قائمتي');
  assert.equal(payload.tasks.length, 1);
  assert.equal(payload.tasks[0].t, 'مراجعة التقرير');
  assert.equal(payload.tasks[0].l, 'العمل');
  assert.deepEqual(payload.lists, [{ name: 'العمل', color: '#2D50E6' }]);
});

test('share tokens round-trip through base64 and compression', async () => {
  const payload = buildSharePayload(snapshot, 'قائمتي');
  const token = await encodeShare(payload);
  const back = await decodeShare(token);
  assert.deepEqual(back, payload);
  await assert.rejects(() => decodeShare('pnot-json'));
});
