import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventDays, parseIcs, parseIcsDate } from './ics.ts';

const feed = (...lines: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR'].join('\r\n');

test('parses a floating date-time event', () => {
  const ics = feed(
    'BEGIN:VEVENT',
    'UID:a1',
    'SUMMARY:Standup',
    'DTSTART:20261226T093000',
    'DTEND:20261226T094500',
    'END:VEVENT',
  );
  const [event] = parseIcs(ics);
  assert.equal(event.uid, 'a1');
  assert.equal(event.title, 'Standup');
  assert.equal(event.start, '2026-12-26');
  assert.equal(event.time, '09:30');
  assert.equal(event.allDay, false);
});

test('converts UTC stamps to the local clock', () => {
  const parsed = parseIcsDate('20261226T230000Z')!;
  const utc = new Date(Date.UTC(2026, 11, 26, 23, 0));
  assert.equal(parsed.time, `${String(utc.getHours()).padStart(2, '0')}:00`);
  assert.equal(parsed.date, `${utc.getFullYear()}-${String(utc.getMonth() + 1).padStart(2, '0')}-${String(utc.getDate()).padStart(2, '0')}`);
});

test('whole-day events use an exclusive DTEND', () => {
  const ics = feed('BEGIN:VEVENT', 'SUMMARY:Trip', 'DTSTART;VALUE=DATE:20261220', 'DTEND;VALUE=DATE:20261224', 'END:VEVENT');
  const [event] = parseIcs(ics);
  assert.equal(event.allDay, true);
  assert.equal(event.time, null);
  assert.equal(event.start, '2026-12-20');
  assert.equal(event.end, '2026-12-23');
  assert.deepEqual(eventDays(event), ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']);
});

test('unfolds wrapped lines and unescapes punctuation', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'SUMMARY:خطة\\, الربع',
    '  القادم',
    'DTSTART:20261231T100000',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const [event] = parseIcs(ics);
  assert.equal(event.title, 'خطة, الربع القادم');
  assert.equal(event.start, '2026-12-31');
});

test('events come back sorted and events without a start are dropped', () => {
  const ics = feed(
    'BEGIN:VEVENT',
    'SUMMARY:Second',
    'DTSTART:20270105T080000',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:First',
    'DTSTART:20270101',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:Broken',
    'END:VEVENT',
  );
  const events = parseIcs(ics);
  assert.deepEqual(
    events.map((e) => e.title),
    ['First', 'Second'],
  );
});

test('a broken feed yields an empty list instead of throwing', () => {
  assert.deepEqual(parseIcs('not a calendar at all'), []);
  assert.deepEqual(parseIcs(''), []);
});
