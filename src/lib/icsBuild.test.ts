import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs, recurrenceRule } from './icsBuild.ts';
import type { Task } from '../types.ts';

const base = (patch: Partial<Task> = {}): Task => ({
  id: 't1',
  projectId: 'p1',
  title: 'مراجعة التقرير',
  notes: '',
  createdAt: 0,
  updatedAt: 0,
  due: '2026-12-26',
  time: null,
  priority: 0,
  tags: [],
  subtasks: [],
  completed: false,
  completedAt: null,
  recurrence: 'none',
  repeatEvery: 1,
  repeatUnit: 'day',
  reminder: null,
  estimate: 0,
  deletedAt: null,
  ...patch,
});

const now = new Date(Date.UTC(2026, 11, 25, 9, 30, 0));

test('all-day tasks export as VALUE=DATE with an exclusive end', () => {
  const ics = buildIcs([base()], [], { now });
  assert.match(ics, /DTSTART;VALUE=DATE:20261226/);
  assert.match(ics, /DTEND;VALUE=DATE:20261227/);
  assert.match(ics, /DTSTAMP:20261225T093000Z/);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
});

test('timed tasks use local floating time and honour the duration', () => {
  const ics = buildIcs([base({ time: '23:40', duration: 45 })], [], { now });
  assert.match(ics, /DTSTART:20261226T234000/);
  assert.match(ics, /DTEND:20261227T002500/);
});

test('text values are escaped and long lines folded at 75 octets', () => {
  const long = 'ملاحظة طويلة جدًا '.repeat(8);
  const ics = buildIcs([base({ title: 'تقرير, مهم; جدًا', notes: `${long}\nسطر ثانٍ` })], [], { now });
  assert.match(ics, /SUMMARY:تقرير\\, مهم\\; جدًا/);
  assert.match(ics, /\\n/);
  for (const line of ics.split('\r\n')) {
    assert.ok(new TextEncoder().encode(line).length <= 75, `line too long: ${line}`);
  }
});

test('soft-deleted and undated tasks are skipped', () => {
  const ics = buildIcs([base({ deletedAt: 5 }), base({ id: 't2', due: null })], [], { now });
  assert.equal(ics.match(/BEGIN:VEVENT/g), null);
});

test('recurrence rules map to RFC 5545 values', () => {
  assert.equal(recurrenceRule(base({ recurrence: 'weekdays' })), 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  assert.equal(recurrenceRule(base({ recurrence: 'weekly', repeatOn: [6, 1] })), 'FREQ=WEEKLY;BYDAY=SA,MO');
  assert.equal(recurrenceRule(base({ recurrence: 'monthly', repeatDay: 15 })), 'FREQ=MONTHLY;BYMONTHDAY=15');
  assert.equal(
    recurrenceRule(base({ recurrence: 'custom', repeatUnit: 'week', repeatEvery: 3 })),
    'FREQ=WEEKLY;INTERVAL=3',
  );
  assert.equal(recurrenceRule(base({ recurrence: 'none' })), null);
});

test('projects and subtasks land in the description, completed tasks are flagged', () => {
  const ics = buildIcs(
    [
      base({
        completed: true,
        completedAt: Date.UTC(2026, 11, 24),
        subtasks: [
          { id: 's1', title: 'جزء مفتوح', done: false },
          { id: 's2', title: 'جزء مقفول', done: true },
        ],
      }),
    ],
    [{ id: 'p1', name: 'العمل', color: '#000', icon: 'briefcase', order: 0, updatedAt: 0, deletedAt: null }],
    { now },
  );
  assert.match(ics, /DESCRIPTION:/);
  assert.match(ics, /جزء مفتوح/);
  assert.ok(!ics.includes('جزء مقفول'));
  assert.match(ics, /العمل/);
  assert.match(ics, /COMPLETED:20261224T000000Z/);
});
