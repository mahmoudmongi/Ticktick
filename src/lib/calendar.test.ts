import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agendaDays, dayLoad, monthWeeks, yearMonths } from './calendar.ts';
import type { Task } from '../types.ts';
import { addDays, todayKey } from './date.ts';

const isOpen = (task: Task) => !task.completed && !task.wontDo;
const task = (over: Partial<Task>): Task =>
  ({ id: 'x', completed: false, wontDo: false, ...over }) as Task;

test('monthWeeks keeps only rows that touch the month', () => {
  const weeks = monthWeeks(2026, 1, 0);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.ok(weeks.some((w) => w.some((k) => k.startsWith('2026-02'))));
  assert.ok(!weeks[0].every((k) => k.startsWith('2026-01')));
});

test('monthWeeks respects a saturday week start', () => {
  const sun = monthWeeks(2026, 5, 0);
  const sat = monthWeeks(2026, 5, 6);
  assert.notDeepEqual(sun[0], sat[0]);
  assert.equal(new Date(sat[0][0]).getDay(), 6);
});

test('yearMonths returns january through december', () => {
  const months = yearMonths(2026, 6);
  assert.equal(months.length, 12);
  assert.equal(months[0].month, 0);
  assert.equal(months[11].month, 11);
  assert.ok(months[11].weeks.flat().includes('2026-12-31'));
});

test('agendaDays lists only busy days inside the window', () => {
  const today = todayKey();
  const byDay = new Map<string, Task[]>([
    [today, [task({}), task({ completed: true })]],
    [addDays(today, 3), [task({})]],
    [addDays(today, 40), [task({})]],
  ]);
  const days = agendaDays(byDay, today, 30, isOpen);
  assert.deepEqual(days.map((d) => d.key), [today, addDays(today, 3)]);
  assert.equal(days[0].tasks.length, 1);
});

test('dayLoad ignores finished and abandoned work', () => {
  const byDay = new Map<string, Task[]>([
    ['2026-02-03', [task({}), task({ wontDo: true }), task({ completed: true })]],
  ]);
  assert.equal(dayLoad(byDay, '2026-02-03', isOpen), 1);
  assert.equal(dayLoad(byDay, '2026-02-04', isOpen), 0);
});

test('feed events fan out across every covered day', async () => {
  const { eventsByDay } = await import('./feed.ts');
  const map = eventsByDay([
    { uid: 'x', title: 'Trip', start: '2026-12-20', end: '2026-12-22', time: null, allDay: true, location: null },
  ]);
  assert.deepEqual([...map.keys()], ['2026-12-20', '2026-12-21', '2026-12-22']);
  assert.equal(map.get('2026-12-21')?.length, 1);
});

test('mini months start on the configured week day and cover whole weeks', () => {
  const months = yearMonths(2026, 6);
  assert.equal(months.length, 12);
  for (const { weeks } of months) {
    for (const week of weeks) {
      assert.equal(week.length, 7);
      assert.equal(new Date(`${week[0]}T00:00:00`).getDay(), 6);
      assert.equal(new Date(`${week[6]}T00:00:00`).getDay(), 5);
    }
  }
  assert.equal(months[11].weeks[0][0], '2026-11-28');
});
