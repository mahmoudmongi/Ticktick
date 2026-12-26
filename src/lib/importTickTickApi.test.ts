import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTickTickApi, type TickTickApiPayload } from './importTickTickApi.ts';

const payload: TickTickApiPayload = {
  inbox: {
    project: { id: 'inbox', name: 'Inbox' },
    tasks: [{ id: 'i1', title: 'اتصل بالبنك', priority: 5, dueDate: '2026-12-26T09:30:00.000+0000' }],
  },
  projects: [
    {
      project: { id: 'p1', name: 'كازيون', kind: 'TASK' },
      tasks: [
        {
          id: 't1',
          projectId: 'p1',
          title: 'تقديم مشروع',
          content: 'الملف كامل',
          desc: 'ملاحظة',
          dueDate: '2019-11-14T03:00:00+0000',
          tags: ['عروض', 'كازيون'],
          priority: 3,
          status: 2,
          completedTime: '2019-11-14T05:00:00+0000',
          repeatFlag: 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE',
          reminders: ['TRIGGER:P0DT9H0M0S'],
          items: [
            { id: 's1', title: 'نسخة PDF', status: 1 },
            { id: 's2', title: 'ختم', status: 0 },
          ],
        },
        { id: 't2', projectId: 'p1', title: 'مكالمة', isAllDay: true, dueDate: '2026-01-02T00:00:00.000+0000' },
      ],
    },
    {
      project: { id: 'n1', name: 'خطة 2026', kind: 'NOTE' },
      tasks: [
        { id: 'note1', title: 'خطة القراءة', content: '- 20 صفحة يوميًا\n- كتاب كل شهر', tags: ['قراءة'] },
        { id: 'note2', title: 'اجتماع', content: 'اتفقنا على التسليم' },
      ],
    },
  ],
};

test('tasks keep their list, tags, priority, subtasks, repeat and reminder', () => {
  const { tasks } = parseTickTickApi(payload);
  const submit = tasks.find((task) => task.title === 'تقديم مشروع')!;
  assert.equal(submit.list, 'كازيون');
  assert.deepEqual(submit.tags, ['عروض', 'كازيون']);
  assert.equal(submit.priority, 2);
  assert.equal(submit.notes, 'الملف كامل\n\nملاحظة');
  assert.equal(submit.completed, true);
  assert.equal(submit.due, '2019-11-14');
  assert.deepEqual(submit.subtasks, [
    { title: 'نسخة PDF', done: true },
    { title: 'ختم', done: false },
  ]);
  assert.equal(submit.recurrence, 'weekly');
  assert.deepEqual(submit.repeatOn, [1, 3]);
  assert.deepEqual(submit.reminders, [540]);
});

test('TickTick wall clocks are kept as written, not shifted by the +0000 offset', () => {
  const { tasks } = parseTickTickApi(payload);
  const call = tasks.find((task) => task.title === 'اتصل بالبنك')!;
  assert.equal(call.due, '2026-12-26');
  assert.equal(call.time, '09:30');
  assert.equal(call.priority, 3);
  assert.equal(call.list, 'Inbox');
  const allDay = tasks.find((task) => task.title === 'مكالمة')!;
  assert.equal(allDay.time, null);
  assert.equal(allDay.due, '2026-01-02');
});

test('NOTE projects become notes under their own folder', () => {
  const { notes, tasks } = parseTickTickApi(payload);
  assert.deepEqual(
    notes.map((note) => [note.title, note.folder, note.tags?.join(',') ?? '']),
    [
      ['خطة القراءة', 'خطة 2026', 'قراءة'],
      ['اجتماع', 'خطة 2026', ''],
    ],
  );
  assert.equal(notes[0].body, '- 20 صفحة يوميًا\n- كتاب كل شهر');
  assert.equal(tasks.some((task) => task.list === 'خطة 2026'), false);
});

test('a subtask that also arrives as its own task is imported once', () => {
  const { tasks } = parseTickTickApi({
    projects: [
      {
        project: { id: 'p1', name: 'ل', kind: 'TASK' },
        tasks: [
          { id: 'a', title: 'أب', items: [{ id: 'b', title: 'ابن' }] },
          { id: 'b', title: 'ابن', parentId: 'a' },
        ],
      },
    ],
  });
  assert.deepEqual(tasks.map((task) => task.title), ['أب']);
});

test('an empty or failed payload yields nothing instead of throwing', () => {
  assert.deepEqual(parseTickTickApi({}), { tasks: [], notes: [] });
  assert.deepEqual(parseTickTickApi({ error: 'unauthorized' }), { tasks: [], notes: [] });
});
