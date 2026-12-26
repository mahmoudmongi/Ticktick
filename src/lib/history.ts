import type { Task, TaskEvent, TaskEventKind } from '../types.ts';

export const MAX_EVENTS = 25;

const FIELD_KIND: Array<[keyof Task, TaskEventKind]> = [
  ['due', 'due'],
  ['priority', 'priority'],
  ['title', 'title'],
  ['notes', 'notes'],
  ['tags', 'tags'],
  ['projectId', 'moved'],
  ['pinned', 'pinned'],
  ['wontDo', 'wontdo'],
  ['recurrence', 'repeat'],
  ['completed', 'done'],
];

const describe = (patch: Partial<Task>, kind: TaskEventKind): string | undefined => {
  switch (kind) {
    case 'due':
      return patch.due ?? undefined;
    case 'priority':
      return String(patch.priority);
    case 'moved':
      return patch.projectId ?? undefined;
    case 'tags':
      return patch.tags?.join(', ');
    case 'repeat':
      return patch.recurrence === 'none' ? undefined : patch.recurrence;
    default:
      return undefined;
  }
};

/** Turn a patch into the events worth showing in the task history. */
export const eventsForPatch = (patch: Partial<Task>, at: number): TaskEvent[] => {
  const events: TaskEvent[] = [];
  for (const [field, kind] of FIELD_KIND) {
    if (!(field in patch)) continue;
    if (field === 'due' && patch.due === null) {
      events.push({ at, kind: 'clearDue' });
      continue;
    }
    if (field === 'pinned') {
      events.push({ at, kind: patch.pinned ? 'pinned' : 'unpinned' });
      continue;
    }
    if (field === 'wontDo') {
      events.push({ at, kind: patch.wontDo ? 'wontdo' : 'restored' });
      continue;
    }
    if (field === 'completed') {
      events.push({ at, kind: patch.completed ? 'done' : 'reopened' });
      continue;
    }
    if (field === 'projectId' && !patch.projectId) continue;
    events.push({ at, kind, value: describe(patch, kind) });
  }
  return events;
};

export const pushEvents = (task: Task, events: TaskEvent[]): TaskEvent[] | undefined => {
  if (!events.length) return task.history;
  return [...(task.history ?? []), ...events].slice(-MAX_EVENTS);
};
