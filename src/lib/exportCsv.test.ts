import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toTickTickCsv } from './exportCsv.ts';
import { parseTickTickCsv } from './importCsv.ts';
import type { Project, Task } from '../types.ts';

const project = (id: string, name: string): Project => ({
  id, name, color: '#2d50e6', icon: 'list', order: 0, updatedAt: 1, deletedAt: null,
});

const task = (over: Partial<Task>): Task => ({
  id: over.id ?? 't1', updatedAt: 1, deletedAt: null, projectId: 'p1', title: 'مهمة', notes: '',
  createdAt: 1_700_000_000_000, due: null, time: null, priority: 0, tags: [], subtasks: [],
  completed: false, completedAt: null, recurrence: 'none', repeatEvery: 1, repeatUnit: 'day',
  reminder: null, estimate: 0, ...over,
});

test('an export re-imports with the same lists, dates, repeats and checklists', () => {
  const projects = [project('p1', 'العمل'), project('p2', 'بيت')];
  const tasks = [
    task({ id: 'a', title: 'تقرير أسبوعي', projectId: 'p1', tags: ['عمل'], due: '2026-12-27', time: '10:00', priority: 3, reminders: [30], recurrence: 'weekly', repeatOn: [0, 1] }),
    task({ id: 'b', title: 'صيانة', projectId: 'p2', subtasks: [{ id: 's1', title: 'فلتر', done: false }, { id: 's2', title: 'زيت', done: false }], recurrence: 'monthly', repeatDay: 15, due: '2026-12-15' }),
    task({ id: 'c', title: 'قديمة', completed: true, completedAt: 1_700_000_100_000, priority: 1 }),
  ];
  const rows = parseTickTickCsv(toTickTickCsv(tasks, projects, 'Africa/Cairo'));
  assert.equal(rows.length, 3);
  const byTitle = new Map(rows.map((row) => [row.title, row]));

  const weekly = byTitle.get('تقرير أسبوعي')!;
  assert.equal(weekly.list, 'العمل');
  assert.deepEqual(weekly.tags, ['عمل']);
  assert.equal(weekly.due, '2026-12-27');
  assert.equal(weekly.time, '10:00');
  assert.equal(weekly.priority, 3);
  assert.deepEqual(weekly.reminders, [30]);
  assert.equal(weekly.recurrence, 'weekly');
  assert.deepEqual(weekly.repeatOn, [0, 1]);

  const monthly = byTitle.get('صيانة')!;
  assert.equal(monthly.list, 'بيت');
  assert.deepEqual(monthly.subtasks?.map((item) => item.title), ['فلتر', 'زيت']);
  assert.equal(monthly.notes, '');
  assert.equal(monthly.recurrence, 'monthly');
  assert.equal(monthly.repeatDay, 15);

  const done = byTitle.get('قديمة')!;
  assert.equal(done.completed, true);
  assert.equal(done.priority, 1);
});

test('trashed tasks stay out of the export', () => {
  const csv = toTickTickCsv([task({ id: 'x', title: 'محذوفة', deletedAt: 5 })], [project('p1', 'العمل')]);
  assert.equal(parseTickTickCsv(csv).length, 0);
  assert.match(csv, /Folder Name,List Name,Title,Kind/);
});
