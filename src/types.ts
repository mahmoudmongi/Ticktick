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

export type TaskEventKind =
  | 'created'
  | 'done'
  | 'reopened'
  | 'due'
  | 'clearDue'
  | 'priority'
  | 'title'
  | 'notes'
  | 'tags'
  | 'moved'
  | 'pinned'
  | 'unpinned'
  | 'wontdo'
  | 'restored'
  | 'subtask'
  | 'comment'
  | 'attachment'
  | 'repeat';

export interface TaskEvent {
  at: number;
  kind: TaskEventKind;
  /** free-form detail: new date, list name, priority, tag … */
  value?: string;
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
  /** schedule the next occurrence from the completion day, not from the due date */
  repeatFromCompletion?: boolean;
  repeatUnit: RepeatUnit;
  /** weekly recurrence on these weekdays (0 = Sunday) */
  repeatOn?: number[];
  /** monthly recurrence on this day of month (1-31, clamped to the month length) */
  repeatDay?: number;
  /** minutes before due time; 0 = at the time, null = no reminder (legacy single value) */
  reminder: number | null;
  /** several reminders, minutes before due time */
  reminders?: number[];
  /** links and attachments */
  links?: TaskLink[];
  /** discussion thread on the task */
  comments?: TaskComment[];
  /** files kept in IndexedDB (metadata only, bytes stay on this device) */
  attachments?: TaskAttachment[];
  /** pinned tasks float to the top of their column */
  pinned?: boolean;
  /** consciously abandoned: kept for the record, hidden from the open lists */
  wontDo?: boolean;
  /** re-notify every N minutes until the task is completed (constant reminder) */
  reminderRepeat?: number;
  /** optional start of a multi-day task (dateKey) */
  start?: string | null;
  /** planned length in minutes, used by the calendar */
  duration?: number;
  /** short trail of what happened to the task, newest last, capped in the store */
  history?: TaskEvent[];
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
  /** times the habit must be logged per day to count as done */
  perDay?: number;
  /** dateKey (YYYY-MM-DD) -> count */
  log: Record<string, number>;
  /** dateKey -> short daily note */
  notes?: Record<string, string>;
  /** dateKeys skipped on purpose: they neither break nor extend the streak */
  frozen?: string[];
  /** HH:MM daily nudge; empty means no reminder */
  reminderTime?: string | null;
  createdAt: number;
}

export interface TaskTemplate extends Syncable {
  id: string;
  name: string;
  title: string;
  notes: string;
  priority: Priority;
  tags: string[];
  subtasks: string[];
  estimate: number;
  projectId: string;
  recurrence: Recurrence;
  links: { title: string; url: string }[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface TaskLink {
  id: string;
  title: string;
  url: string;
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
  sort: 'manual' | 'due' | 'priority' | 'created' | 'title';
  group: 'none' | 'priority' | 'project' | 'due' | 'tag';
  /** list page shape: stacked rows or three due-date columns */
  layout: 'rows' | 'columns';
  /** keep finished tasks visible inside their list */
  showCompleted?: boolean;
  accent: 'indigo' | 'blue' | 'teal' | 'rose' | 'amber';
  /** 0 = صغير، 1 = عادي، 2 = كبير — scales the whole workspace like TickTick's font size */
  scale?: 0 | 1 | 2;
  /** tight paddings and smaller cards, like TickTick's compact density */
  compact?: boolean;
  boardGroup: 'priority' | 'project' | 'tag' | 'due';
  pushEnabled?: boolean;
  /** HH:MM morning digest of the day's tasks; empty means off */
  digestTime?: string | null;
  /** HH:MM window where pushes are suppressed; both empty means off */
  quietFrom?: string | null;
  quietTo?: string | null;
  /** external read-only calendars (public .ics URLs) */
  feeds?: CalendarFeed[];
  /** the wide sidebar starts folded back to the icon rail */
  sidebar?: 'collapsed' | 'open';
  /** the welcome screen was answered once */
  onboarded?: boolean;
  /** account-free sync: the code is the key to a copy stored by the Worker */
  syncCode?: string;
  /** sidebar blocks the user folded away: projects, tags, filters */
  collapsedSections?: string[];
}

export interface CalendarFeed {
  id: string;
  name: string;
  url: string;
}

export interface FilterCond {
  query?: string;
  priority?: Priority[];
  due?: 'any' | 'overdue' | 'today' | 'week' | 'month' | 'none';
  projectId?: string;
  tags?: string[];
  status?: 'open' | 'done' | 'all';
  /** 'all' = every listed rule must hold, 'any' = one is enough */
  match?: 'all' | 'any';
  /** only tasks created in the last N days */
  createdWithin?: number;
  /** tasks that repeat, or tasks with no repeat rule */
  repeating?: boolean;
  /** tasks carrying at least one attachment */
  hasAttachments?: boolean;
}

export interface SavedFilter extends Syncable {
  id: string;
  name: string;
  color: string;
  icon: string;
  cond: FilterCond;
  createdAt: number;
}

export interface NoteFolder extends Syncable {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface Note extends Syncable {
  id: string;
  title: string;
  /** markdown-ish body */
  body: string;
  folderId: string;
  tags: string[];
  color: string;
  pinned: boolean;
  createdAt: number;
}

export interface TaskAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  addedAt: number;
  /** Drive file id once the bytes are uploaded; other devices fetch them on demand */
  driveId?: string;
  uploadedAt?: number;
}

export interface TaskComment {
  id: string;
  body: string;
  createdAt: number;
}

export interface Countdown extends Syncable {
  id: string;
  title: string;
  /** dateKey of the event */
  date: string;
  color: string;
  /** repeat the event every year (birthdays, anniversaries) */
  yearly: boolean;
  createdAt: number;
}

export type SmartId =
  | 'inbox'
  | 'today'
  | 'next7'
  | 'all'
  | 'completed'
  | 'wontdo'
  | 'trash'
  | 'calendar'
  | 'board'
  | 'matrix'
  | 'focus'
  | 'habits'
  | 'stats'
  | 'timeline'
  | 'countdown'
  | 'notes'
  | 'tags';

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
  countdowns?: Countdown[];
  notes?: Note[];
  noteFolders?: NoteFolder[];
}

export interface Toast {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'info' | 'success' | 'danger';
}
