import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseReminderMinutes, parseTickTickCsv } from './importCsv.ts';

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

test('a daily repeat becomes a real recurrence and unknown lists fall back to the inbox', () => {
  const csv = [
    'List,Title,Repeat,Due Date',
    ',تمرين,RRULE:FREQ=DAILY;INTERVAL=1,2026-12-27',
  ].join('\n');
  const [task] = parseTickTickCsv(csv);
  assert.equal(task.list, 'الوارد');
  assert.equal(task.recurrence, 'daily');
  assert.equal(task.repeatEvery, 1);
  assert.equal(task.notes, '');
});

test('TickTick repeat rules become the app recurrence shapes', () => {
  const csv = [
    'Title,Repeat',
    'تقرير يومي,RRULE:FREQ=DAILY',
    'كل أسبوعين,RRULE:FREQ=WEEKLY;INTERVAL=2',
    'اثنين وأربع,"RRULE:FREQ=WEEKLY;BYDAY=MO,TH"',
    'أيام العمل,"RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"',
    'شهري,RRULE:FREQ=MONTHLY;BYMONTHDAY=15',
    'سنوي,RRULE:FREQ=YEARLY',
    'بدون,',
  ].join('\n');
  const [daily, biweekly, twoDays, workdays, monthly, yearly, none] = parseTickTickCsv(csv);
  assert.equal(daily.recurrence, 'daily');
  assert.equal(biweekly.recurrence, 'custom');
  assert.equal(biweekly.repeatEvery, 2);
  assert.equal(biweekly.repeatUnit, 'week');
  assert.deepEqual(twoDays.repeatOn, [1, 4]);
  assert.equal(twoDays.recurrence, 'weekly');
  assert.equal(workdays.recurrence, 'weekdays');
  assert.equal(monthly.recurrence, 'monthly');
  assert.equal(monthly.repeatDay, 15);
  assert.equal(yearly.recurrence, 'yearly');
  assert.equal(none.recurrence, undefined);
  assert.equal(daily.notes, '');
});

test('reminders arrive as minutes before the due time', () => {
  assert.equal(parseReminderMinutes('TRIGGER:-PT30M'), 30);
  assert.equal(parseReminderMinutes('TRIGGER:-PT1H30M'), 90);
  assert.equal(parseReminderMinutes('TRIGGER:-P1D'), 1440);
  assert.equal(parseReminderMinutes('10 دقائق قبل'), 10);
  assert.equal(parseReminderMinutes('2 ساعة قبل'), 120);
  assert.equal(parseReminderMinutes('15 minutes before'), 15);
  assert.equal(parseReminderMinutes('عند الموعد'), 0);
  assert.equal(parseReminderMinutes(''), null);

  const csv = ['Title,Reminder', 'اجتماع,TRIGGER:-PT15M'].join('\n');
  assert.deepEqual(parseTickTickCsv(csv)[0].reminders, [15]);
});

test('checklist tasks keep their items as subtasks, not as notes', () => {
  const csv = [
    'Title,Is Check list,Content',
    'سفر,true,"جواز\nتذاكر\n- شاحن"',
    'عادي,false,ملاحظة عادية',
  ].join('\n');
  const [trip, plain] = parseTickTickCsv(csv);
  assert.deepEqual(trip.subtasks?.map((item) => item.title), ['جواز', 'تذاكر', 'شاحن']);
  assert.equal(trip.notes, '');
  assert.equal(plain.subtasks, undefined);
  assert.equal(plain.notes, 'ملاحظة عادية');
});
