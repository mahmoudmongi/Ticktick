import type { ImportedTask } from './importCsv.ts';
import { parseReminderMinutes, parseRepeat } from './importCsv.ts';
import type { ImportedNote } from './importNotes.ts';
import type { Priority } from '../types';

export interface TickTickProject {
  id: string;
  name?: string;
  color?: string;
  /** NOTE projects hold TickTick's Notes; TASK projects hold the task lists */
  kind?: 'TASK' | 'NOTE' | string;
  closed?: boolean;
}

export interface TickTickItem {
  id?: string;
  title?: string;
  status?: number;
}

export interface TickTickTask {
  id?: string;
  projectId?: string;
  title?: string;
  content?: string;
  desc?: string;
  dueDate?: string;
  startDate?: string;
  isAllDay?: boolean;
  reminders?: string[];
  tags?: string[];
  priority?: number;
  status?: number;
  completedTime?: string;
  createdTime?: string;
  repeatFlag?: string;
  sortOrder?: number;
  parentId?: string;
  items?: TickTickItem[];
}

export interface TickTickProjectData {
  project?: TickTickProject;
  tasks?: TickTickTask[];
}

export interface TickTickApiPayload {
  projects?: TickTickProjectData[];
  /** the inbox comes back as its own project */
  inbox?: TickTickProjectData | null;
  error?: string;
}

export interface TickTickImport {
  tasks: ImportedTask[];
  notes: ImportedNote[];
}

/**
 * TickTick sends every date as the wall clock of the task's own time zone with a
 * literal +0000 offset, so the offset must be ignored or a Cairo 9am task lands at 11am.
 */
const wallClock = (value?: string) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!match) return { date: null as string | null, time: null as string | null };
  const time = match[4] && match[5] ? `${match[4]}:${match[5]}` : null;
  return { date: `${match[1]}-${match[2]}-${match[3]}`, time };
};

const stamp = (value?: string) => {
  const { date, time } = wallClock(value);
  if (!date) return null;
  const parsed = new Date(`${date}T${time ?? '00:00'}`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
};

/** TickTick: 0 none, 1 low, 3 medium, 5 high */
const priority = (value?: number): Priority => {
  const numeric = Number(value ?? 0);
  if (numeric >= 5) return 3;
  if (numeric >= 3) return 2;
  if (numeric >= 1) return 1;
  return 0;
};

const remindersOf = (task: TickTickTask) =>
  (task.reminders ?? [])
    .map((reminder) => parseReminderMinutes(reminder))
    .filter((minutes): minutes is number => minutes !== null);

const bodyOf = (task: TickTickTask) => [task.content?.trim(), task.desc?.trim()].filter(Boolean).join('\n\n');

const toTask = (task: TickTickTask, list: string): ImportedTask | null => {
  const title = task.title?.trim();
  if (!title) return null;
  const due = wallClock(task.dueDate || task.startDate);
  const repeat = parseRepeat(task.repeatFlag ?? '');
  const items = (task.items ?? [])
    .map((item) => ({ title: item.title?.trim() ?? '', done: Number(item.status ?? 0) === 1 }))
    .filter((item) => item.title);
  const completed = Number(task.status ?? 0) === 2;
  const reminders = remindersOf(task);
  return {
    title,
    list,
    tags: (task.tags ?? []).map((tag) => tag.trim()).filter(Boolean),
    notes: bodyOf(task),
    due: due.date,
    time: task.isAllDay ? null : due.time === '00:00' ? null : due.time,
    priority: priority(task.priority),
    completed,
    completedAt: completed ? stamp(task.completedTime) : null,
    ...(repeat
      ? {
          recurrence: repeat.recurrence,
          repeatEvery: repeat.every,
          repeatUnit: repeat.unit,
          ...(repeat.on ? { repeatOn: repeat.on } : {}),
          ...(repeat.day ? { repeatDay: repeat.day } : {}),
        }
      : {}),
    ...(items.length ? { subtasks: items } : {}),
    ...(reminders.length ? { reminders } : {}),
  };
};

const toNote = (task: TickTickTask, folder: string): ImportedNote | null => {
  const title = task.title?.trim();
  const body = bodyOf(task);
  if (!title && !body) return null;
  return {
    title: title || body.split('\n')[0].slice(0, 120),
    body,
    folder,
    ...(task.tags?.length ? { tags: task.tags.filter(Boolean) } : {}),
    ...(stamp(task.createdTime ?? task.completedTime) ? { createdAt: stamp(task.createdTime ?? task.completedTime)! } : {}),
  };
};

/**
 * Reads the JSON our Worker returns from TickTick's Open API: one block per project,
 * NOTE projects turned into notes and TASK projects into lists.
 */
export const parseTickTickApi = (payload: TickTickApiPayload): TickTickImport => {
  const blocks = [...(payload.projects ?? []), ...(payload.inbox ? [payload.inbox] : [])];
  const tasks: ImportedTask[] = [];
  const notes: ImportedNote[] = [];
  for (const block of blocks) {
    const project: TickTickProject = block.project ?? { id: '' };
    const name = project.name?.trim() || 'الوارد';
    const isNotes = (project.kind ?? '').toUpperCase() === 'NOTE';
    const listed = block.tasks ?? [];
    // a subtask can arrive both as its own task and inside items; the items copy wins
    const nested = new Set(listed.flatMap((task) => (task.items ?? []).map((item) => item.id)).filter(Boolean));
    for (const task of listed) {
      if (task.id && nested.has(task.id)) continue;
      if (task.parentId && listed.some((other) => other.id === task.parentId && (other.items ?? []).length)) continue;
      if (isNotes) {
        const note = toNote(task, name);
        if (note) notes.push(note);
        continue;
      }
      const mapped = toTask(task, name);
      if (mapped) tasks.push(mapped);
    }
  }
  return { tasks, notes };
};
