import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseTickTickCsv } from './importCsv.ts';

test('quoted fields may contain commas, quotes and newlines', () => {
  const rows = parseCsv('a,"b,1","say ""hi""",\r\n"multi\nline",e,f\n');
  assert.deepEqual(rows, [
    ['a', 'b,1', 'say "hi"', ''],
    ['multi\nline', 'e', 'f'],
  ]);
});

test('a TickTick export becomes tasks with list, tags, due time and priority', () => {
  const csv = [
    'Folder,List,Title,Tags,Content,Start Date,Due Date,Priority,Status,Completed Time',
    'Work,العمل,"مراجعة التقرير","عرض,تقارير",ملاحظات,,2026-12-27T14:30:00,5,0,',
    'Home,شخصي,شراء خضار,,,,2026-12-28,1,Completed,2026-12-28T09:15:00',
    'Work,العمل,,,,,,,,,',
  ].join('\n');

  const tasks = parseTickTickCsv(csv);
  assert.equal(tasks.length, 2);

  assert.deepEqual(tasks[0], {
    title: 'مراجعة التقرير',
    list: 'العمل',
    tags: ['عرض', 'تقارير'],
    notes: 'ملاحظات',
    due: '2026-12-27',
    time: '14:30',
    priority: 3,
    completed: false,
    completedAt: null,
  });

  assert.equal(tasks[1].due, '2026-12-28');
  assert.equal(tasks[1].time, null);
  assert.equal(tasks[1].priority, 1);
  assert.equal(tasks[1].completed, true);
  assert.equal(tasks[1].completedAt, new Date('2026-12-28T09:15:00').getTime());
});

test('a repeat rule is folded into the notes and unknown lists fall back to the inbox', () => {
  const csv = [
    'List,Title,Repeat,Due Date',
    ',تمرين,RRULE:FREQ=DAILY;INTERVAL=1,2026-12-27',
  ].join('\n');
  const [task] = parseTickTickCsv(csv);
  assert.equal(task.list, 'الوارد');
  assert.equal(task.notes, 'يتكرر: يوميًا');
});
