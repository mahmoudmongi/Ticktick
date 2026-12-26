import type { Project, Task } from '../types';

const quote = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

const isoDate = (day: string | null, time: string | null) =>
  day ? `${day}T${time && time !== '00:00' ? time : '00:00'}:00` : '';

const isoStamp = (value: number | null) =>
  value ? new Date(value).toISOString().slice(0, 19) : '';

/** TickTick exports 0/1/3/5; this app stores 0-3 */
const tickTickPriority = (priority: number) => (priority >= 3 ? 5 : priority === 2 ? 3 : priority === 1 ? 1 : 0);

const rrule = (task: Task): string => {
  const every = task.repeatEvery && task.repeatEvery > 1 ? `;INTERVAL=${task.repeatEvery}` : '';
  switch (task.recurrence) {
    case 'daily':
      return `RRULE:FREQ=DAILY${every}`;
    case 'weekdays':
      return 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
    case 'weekly': {
      const days = task.repeatOn?.length ? task.repeatOn : task.due ? [new Date(`${task.due}T00:00`).getDay()] : [];
      const byDay = days.length ? `;BYDAY=${days.map((day) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][day]).join(',')}` : '';
      return `RRULE:FREQ=WEEKLY${every}${byDay}`;
    }
    case 'monthly': {
      const day = task.repeatDay ?? (task.due ? Number(task.due.slice(8, 10)) : 0);
      return `RRULE:FREQ=MONTHLY${every}${day ? `;BYMONTHDAY=${day}` : ''}`;
    }
    case 'yearly':
      return 'RRULE:FREQ=YEARLY';
    case 'custom':
      return task.repeatUnit === 'day'
        ? `RRULE:FREQ=DAILY;INTERVAL=${task.repeatEvery || 1}`
        : task.repeatUnit === 'month'
          ? `RRULE:FREQ=MONTHLY;INTERVAL=${task.repeatEvery || 1}`
          : `RRULE:FREQ=WEEKLY;INTERVAL=${task.repeatEvery || 1}`;
    default:
      return '';
  }
};

const reminder = (task: Task): string => {
  const minutes = task.reminders?.[0] ?? task.reminder ?? null;
  if (minutes === null) return '';
  if (minutes === 0) return 'TRIGGER:PT0M';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return `TRIGGER:-P${days ? `${days}D` : ''}${hours || mins ? 'T' : ''}${hours ? `${hours}H` : ''}${mins ? `${mins}M` : ''}`;
};

const COLUMNS = [
  'Folder Name',
  'List Name',
  'Title',
  'Kind',
  'Tags',
  'Content',
  'Is Check list',
  'Start Date',
  'Due Date',
  'Reminder',
  'Repeat',
  'Priority',
  'Status',
  'Created Time',
  'Completed Time',
  'Order',
  'Timezone',
  'All Day',
];

/**
 * Writes a TickTick-shaped CSV so an export from this app can be imported back
 * into TickTick (or into this app again) without losing structure.
 */
export const toTickTickCsv = (tasks: Task[], projects: Project[], timezone = 'UTC'): string => {
  const nameOf = new Map(projects.map((project) => [project.id, project.name]));
  const rows = tasks
    .filter((task) => !task.deletedAt)
    .map((task, index) => {
      const checklist = (task.subtasks ?? []).filter((item) => item.title.trim());
      const content = checklist.length
        ? checklist.map((item) => item.title).join('\n')
        : task.notes ?? '';
      return [
        nameOf.get(task.projectId) ?? 'Inbox',
        nameOf.get(task.projectId) ?? 'Inbox',
        task.title,
        checklist.length ? 'CHECKLIST' : 'TEXT',
        (task.tags ?? []).join(','),
        content,
        checklist.length ? 'true' : 'false',
        '',
        isoDate(task.due, task.time),
        reminder(task),
        rrule(task),
        String(tickTickPriority(task.priority)),
        task.completed ? '2' : '0',
        isoStamp(task.createdAt),
        isoStamp(task.completedAt),
        String(index),
        timezone,
        'false',
      ].map(quote);
    });

  return [COLUMNS.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
};
