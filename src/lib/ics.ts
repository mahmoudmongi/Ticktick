export interface IcsEvent {
  uid: string;
  title: string;
  /** first calendar day, YYYY-MM-DD */
  start: string;
  /** last calendar day, inclusive — equals start for single-day events */
  end: string;
  /** HH:MM in the feed's own clock; null for whole-day events */
  time: string | null;
  allDay: boolean;
  location: string | null;
}

const unfold = (text: string) => text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');

const unescapeText = (value: string) =>
  value.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');

/** "20261226T090000Z" | "20261226T090000" | "20261226" → { date, time, utc } */
export const parseIcsDate = (raw: string): { date: string; time: string | null; utc: boolean } | null => {
  const value = raw.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly) return { date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`, time: null, utc: false };
  const full = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(value);
  if (!full) return null;
  const utc = full[7] === 'Z';
  const date = `${full[1]}-${full[2]}-${full[3]}`;
  const time = `${full[4]}:${full[5]}`;
  if (!utc) return { date, time, utc };
  const shift = new Date(Date.UTC(Number(full[1]), Number(full[2]) - 1, Number(full[3]), Number(full[4]), Number(full[5])));
  const local = `${shift.getFullYear()}-${String(shift.getMonth() + 1).padStart(2, '0')}-${String(shift.getDate()).padStart(2, '0')}`;
  const localTime = `${String(shift.getHours()).padStart(2, '0')}:${String(shift.getMinutes()).padStart(2, '0')}`;
  return { date: local, time: localTime, utc };
};

const addDays = (key: string, days: number) => {
  const d = new Date(`${key}T00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const readProp = (block: string, name: string) => {
  const match = new RegExp(`(?:^|\\n)${name}(?:;[^:\\n]*)?:([^\\n]*)`).exec(block);
  return match ? match[1] : null;
};

/** pull the VEVENTs out of an .ics feed, ignoring timezones beyond UTC conversion */
export const parseIcs = (text: string, limit = 400): IcsEvent[] => {
  const body = unfold(text);
  const blocks = body.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) ?? [];
  const events: IcsEvent[] = [];

  for (const block of blocks) {
    const startRaw = readProp(block, 'DTSTART');
    const start = startRaw ? parseIcsDate(startRaw) : null;
    if (!start) continue;

    const endRaw = readProp(block, 'DTEND') ?? readProp(block, 'DUE');
    const end = endRaw ? parseIcsDate(endRaw) : null;
    const allDay = start.time === null;
    let endDay = start.date;
    if (end) {
      // DTEND is exclusive for whole-day events
      endDay = allDay ? addDays(end.date, end.date === start.date ? 0 : -1) : end.date;
      if (endDay < start.date) endDay = start.date;
    }

    events.push({
      uid: readProp(block, 'UID') ?? `${start.date}-${events.length}`,
      title: unescapeText(readProp(block, 'SUMMARY') ?? '(بدون عنوان)'),
      start: start.date,
      end: endDay,
      time: start.time,
      allDay,
      location: readProp(block, 'LOCATION') ? unescapeText(readProp(block, 'LOCATION')!) : null,
    });
    if (events.length >= limit) break;
  }

  return events.sort((a, b) => `${a.start}${a.time ?? ''}`.localeCompare(`${b.start}${b.time ?? ''}`));
};

/** every calendar day an event covers */
export const eventDays = (event: IcsEvent): string[] => {
  const days = [event.start];
  let cursor = event.start;
  while (cursor < event.end && days.length < 90) {
    cursor = addDays(cursor, 1);
    days.push(cursor);
  }
  return days;
};
