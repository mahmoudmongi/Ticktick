export type Priority = 0 | 1 | 2 | 3;

export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type RepeatUnit = 'day' | 'week' | 'month';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Syncable {
  id: string;
  updatedAt: number;
  /** soft delete marker so deletions survive a merge */
  deletedAt: number | null;
}

export interface Task extends Syncable {
  projectId: string;
  title: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
  /** local calendar day, YYYY-MM-DD */
  due: string | null;
  /** HH:mm */
  time: string | null;
  priority: Priority;
  tags: string[];
  subtasks: Subtask[];
  completed: boolean;
  completedAt: number | null;
  recurrence: Recurrence;
  /** interval for recurrence 'custom' */
  repeatEvery: number;
  repeatUnit: RepeatUnit;
  /** weekly recurrence on these weekdays (0 = Sunday) */
  repeatOn?: number[];
  /** minutes before due time; 0 = at the time, null = no reminder (legacy single value) */
  reminder: number | null;
  /** several reminders, minutes before due time */
  reminders?: number[];
  estimate: number;
}

export interface Project extends Syncable {
  id: string;
  name: string;
  color: string;
  icon: string;
  order: number;
}

export interface Habit extends Syncable {
  id: string;
  name: string;
  color: string;
  icon: string;
  /** times per week */
  target: number;
  /** dateKey (YYYY-MM-DD) -> count */
  log: Record<string, number>;
  createdAt: number;
}

export interface FocusSession {
  id: string;
  start: number;
  minutes: number;
  taskId: string | null;
}

export interface Settings {
  lang: 'ar' | 'en';
  theme: 'light' | 'dark';
  weekStart: 0 | 6;
  workMinutes: number;
  shortBreak: number;
  longBreak: number;
  rounds: number;
  sound: boolean;
  sort: 'manual' | 'due' | 'priority' | 'created';
  group: 'none' | 'priority' | 'project' | 'due';
  accent: 'indigo' | 'blue' | 'teal' | 'rose' | 'amber';
  boardGroup: 'priority' | 'project';
}

export interface FilterCond {
  query?: string;
  priority?: Priority[];
  due?: 'any' | 'overdue' | 'today' | 'week' | 'month' | 'none';
  projectId?: string;
  tags?: string[];
  status?: 'open' | 'done' | 'all';
}

export interface SavedFilter extends Syncable {
  id: string;
  name: string;
  color: string;
  icon: string;
  cond: FilterCond;
  createdAt: number;
}

export type SmartId =
  | 'inbox'
  | 'today'
  | 'next7'
  | 'all'
  | 'completed'
  | 'trash'
  | 'calendar'
  | 'board'
  | 'matrix'
  | 'focus'
  | 'habits'
  | 'stats';

export type View =
  | { type: 'smart'; id: SmartId }
  | { type: 'project'; id: string }
  | { type: 'tag'; id: string }
  | { type: 'filter'; id: string };

export interface Snapshot {
  app: 'maham';
  version: number;
  savedAt: number;
  deviceId: string;
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  sessions: FocusSession[];
  filters?: SavedFilter[];
}

export interface Toast {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'info' | 'success' | 'danger';
}
