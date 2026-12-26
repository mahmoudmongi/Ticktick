import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Countdown,
  Note,
  NoteFolder, FocusSession, Habit, Project, SavedFilter, Settings, Snapshot, Task, TaskTemplate, Toast, View } from './types';
import { addDays, todayKey } from './lib/date';
import { tr, type Key } from './i18n';
import { mergeSnapshot } from './lib/merge';
import { eventsForPatch, pushEvents } from './lib/history';
import { parseTickTickCsv } from './lib/importCsv';
import type { ImportedNote } from './lib/importNotes';
import type { ImportedTask } from './lib/importCsv';
import { parseTickTickApi, type TickTickApiPayload } from './lib/importTickTickApi';
import { PROJECT_COLORS, uid } from './lib/utils';
import { attachmentError, deleteAttachmentFile, saveAttachment, type AttachmentErrorKey } from './lib/attachments';
import { forgetAttachment } from './lib/attachmentSync';
import { activeClientId, buildClientId } from './lib/config';

export { INBOX } from './lib/constants';
export { nextOccurrence } from './lib/recurrence';
import { nextOccurrence } from './lib/recurrence';
import { INBOX } from './lib/constants';

const now = () => Date.now();

const defaultSettings: Settings = {
  lang: 'ar',
  theme: 'light',
  weekStart: 6,
  workMinutes: 25,
  shortBreak: 5,
  longBreak: 15,
  rounds: 4,
  sound: true,
  sort: 'manual',
  group: 'none',
  layout: 'columns',
  accent: 'indigo',
  boardGroup: 'priority',
  feeds: [],
};

const seedProjects: Project[] = [
  { id: 'p_work', name: 'العمل', color: '#2D50E6', icon: 'briefcase', order: 0, updatedAt: 1, deletedAt: null },
  { id: 'p_personal', name: 'شخصي', color: '#12A594', icon: 'home', order: 1, updatedAt: 1, deletedAt: null },
  { id: 'p_study', name: 'دراسة', color: '#8E4EC6', icon: 'book', order: 2, updatedAt: 1, deletedAt: null },
  { id: 'p_shop', name: 'مشتريات', color: '#E9A23B', icon: 'cart', order: 3, updatedAt: 1, deletedAt: null },
];

const seedTasks = (): Task[] => {
  const t = todayKey();
  const base = now();
  // Deterministic ids: two devices that both start from the sample data merge into one
  // set instead of showing every sample task twice after a sync.
  let seq = 0;
  let subSeq = 0;
  const sub = (title: string, done = false) => ({ id: `seed-sub-${++subSeq}`, title, done });
  const mk = (partial: Partial<Task> & { title: string; projectId: string }): Task => ({
    id: `seed-task-${++seq}`,
    updatedAt: base,
    deletedAt: null,
    notes: '',
    createdAt: base,
    due: null,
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
    reminders: [],
    estimate: 0,
    ...partial,
  });
  return [
    mk({
      title: 'تجهيز عرض العميل النهائي',
      projectId: 'p_work',
      due: t,
      time: '14:00',
      priority: 3,
      tags: ['عمل', 'عرض'],
      notes: 'نراجع الأرقام قبل الاجتماع، ونضيف شريحة الخطة القادمة.',
      subtasks: [sub('تحديث أرقام الربع', true), sub('تصميم الشرائح', true), sub('تجهيز نسخة PDF')],
      estimate: 2,
      duration: 90,
      reminder: 30,
    }),
    mk({ title: 'مكالمة مع فريق التصميم', projectId: 'p_work', due: t, time: '11:30', priority: 2, tags: ['عمل'], duration: 30 }),
    mk({ title: 'مراجعة تقرير المبيعات الشهري', projectId: 'p_work', due: addDays(t, 1), priority: 2, tags: ['تقارير'] }),
    mk({
      title: 'قراءة 20 صفحة',
      projectId: 'p_study',
      due: t,
      time: '21:00',
      priority: 1,
      tags: ['قراءة'],
      recurrence: 'daily',
      estimate: 1,
    }),
    mk({ title: 'تمرين رياضي', projectId: 'p_personal', due: t, time: '07:00', priority: 2, tags: ['صحة'], recurrence: 'weekdays' }),
    mk({
      title: 'شراء مستلزمات البيت',
      projectId: 'p_shop',
      due: addDays(t, 2),
      priority: 1,
      subtasks: [sub('لبن وزبادي'), sub('خضار'), sub('قهوة')],
    }),
    mk({ title: 'تسليم واجب الإحصاء', projectId: 'p_study', due: addDays(t, 3), priority: 3, tags: ['جامعة'] }),
    mk({ title: 'تحديث السيرة الذاتية', projectId: 'p_personal', due: addDays(t, -2), priority: 2 }),
    mk({ title: 'ترتيب مكتب العمل', projectId: 'p_work' }),
    mk({ title: 'خطة الربع القادم', projectId: 'p_work', due: addDays(t, 5), priority: 1, notes: 'مراجعة الأهداف، توزيع الميزانية، مؤشرات الأداء.' }),
    mk({ title: 'حجز تذاكر القطار', projectId: 'p_personal', completed: true, completedAt: base - 86_400_000 * 2, due: addDays(t, -3) }),
    mk({ title: 'إرسال الفاتورة رقم 204', projectId: 'p_work', completed: true, completedAt: base - 86_400_000, due: addDays(t, -1) }),
  ];
};

const seedHabits = (): Habit[] => {
  const colors = ['#2D50E6', '#12A594', '#E9A23B', '#8E4EC6'];
  const defs = [
    { name: 'قراءة', icon: 'book-open', target: 6 },
    { name: 'رياضة', icon: 'dumbbell', target: 4 },
    { name: 'ماء 8 أكواب', icon: 'droplets', target: 7, perDay: 8 },
    { name: 'تأمل', icon: 'brain', target: 5 },
  ];
  const t = todayKey();
  return defs.map((d, i) => {
    const log: Record<string, number> = {};
    for (let back = 1; back < 12; back++) {
      if ((back * (i + 2)) % 5 !== 0) log[addDays(t, -back)] = d.perDay ?? 1;
    }
    if (i !== 3) log[t] = d.perDay ?? 1;
    return {
      id: `seed-habit-${i + 1}`,
      name: d.name,
      color: colors[i],
      icon: d.icon,
      target: d.target,
      perDay: d.perDay ?? 1,
      log,
      createdAt: now() - 86_400_000 * 30,
      updatedAt: now(),
      deletedAt: null,
    };
  });
};

interface State {
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  sessions: FocusSession[];
  filters: SavedFilter[];
  countdowns: Countdown[];
  notes: Note[];
  noteFolders: NoteFolder[];
  templates: TaskTemplate[];
  settings: Settings;
  view: View;
  selectedTaskId: string | null;
  toasts: Toast[];
  deviceId: string;
  googleClientId: string;
  /** OAuth client shipped with the deployment; visitors never configure it */
  builtinClientId: string;
  googleEmail: string | null;
  autoSync: boolean;
  lastBackupAt: number | null;
  /** last successful account-free sync */
  codeSyncAt: number | null;
  syncState: 'idle' | 'syncing' | 'error' | 'ok';
  syncError: string | null;

  addTask: (input: Partial<Task> & { title: string }) => string;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (id: string) => void;
  togglePin: (id: string) => void;
  toggleWontDo: (id: string) => void;
  addFeed: (name: string, url: string) => void;
  removeFeed: (id: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  deleteTask: (id: string) => void;
  restoreTask: (id: string) => void;
  destroyTask: (id: string) => void;
  moveTaskToProject: (id: string, projectId: string) => void;
  duplicateTask: (id: string) => string | null;
  bulkComplete: (ids: string[], done: boolean) => void;
  bulkDelete: (ids: string[]) => void;
  bulkUpdate: (ids: string[], patch: Partial<Task>) => void;
  reorderTasks: (sourceId: string, targetId: string, before: boolean) => void;
  clearCompleted: () => void;
  emptyTrash: () => void;

  addProject: (name: string, color: string, icon: string) => string;
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  duplicateProject: (id: string) => string | null;

  addFilter: (input: Omit<SavedFilter, 'id' | 'updatedAt' | 'deletedAt' | 'createdAt'>) => string;
  updateFilter: (id: string, patch: Partial<SavedFilter>) => void;
  deleteFilter: (id: string) => void;
  addCountdown: (input: Omit<Countdown, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>) => string;
  updateCountdown: (id: string, patch: Partial<Countdown>) => void;
  deleteCountdown: (id: string) => void;
  addNote: (input: Partial<Note> & { title: string }) => string;
  updateNote: (id: string, patch: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  addNoteFolder: (name: string, color: string) => string;
  updateNoteFolder: (id: string, patch: Partial<NoteFolder>) => void;
  deleteNoteFolder: (id: string) => void;
  addComment: (taskId: string, body: string) => void;
  deleteComment: (taskId: string, commentId: string) => void;
  attachFile: (taskId: string, file: File) => Promise<AttachmentErrorKey | null>;
  detachFile: (taskId: string, attachmentId: string) => void;
  markAttachmentSynced: (taskId: string, attachmentId: string, driveId: string) => void;

  addTemplate: (input: Omit<TaskTemplate, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>) => string;
  deleteTemplate: (id: string) => void;

  addHabit: (
    name: string,
    color: string,
    icon: string,
    target: number,
    reminderTime?: string | null,
    perDay?: number,
  ) => string;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  toggleHabitDay: (id: string, dateKey: string) => void;
  bumpHabit: (id: string, dateKey: string, delta: number) => void;
  toggleHabitFreeze: (id: string, dateKey: string) => void;

  logSession: (minutes: number, taskId: string | null) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setView: (view: View) => void;
  selectTask: (id: string | null) => void;
  toast: (message: string, opts?: Omit<Toast, 'id' | 'message'>) => void;
  dismissToast: (id: string) => void;

  setSyncMeta: (
    patch: Partial<
      Pick<State, 'googleClientId' | 'googleEmail' | 'autoSync' | 'lastBackupAt' | 'codeSyncAt' | 'syncState' | 'syncError'>
    >,
  ) => void;
  setSyncCode: (code: string | null) => void;
  setBuiltinClientId: (id: string) => void;
  /** imports a TickTick CSV export; returns how many tasks landed */
  importTickTickCsv: (text: string) => number;
  /** imports notes from any supported export; returns how many notes landed */
  importNotes: (notes: ImportedNote[]) => number;
  /** creates the lists and tasks of an imported file; returns how many tasks landed */
  importTasks: (rows: ImportedTask[]) => number;
  /** pulls a whole TickTick account through the Worker and stores it */
  importTickTickApi: (payload: TickTickApiPayload) => { tasks: number; notes: number };
  applySnapshot: (snap: Snapshot) => void;
  snapshot: () => Snapshot;
  resetAll: () => void;
}

const seedCountdowns = (t: string): Countdown[] => {
  const ts = Date.now();
  const mk = (id: string, title: string, date: string, color: string, yearly: boolean): Countdown => ({
    id, title, date, color, yearly, createdAt: ts, updatedAt: ts, deletedAt: null,
  });
  return [
    mk('cd_launch', 'إطلاق النسخة الجديدة', addDays(t, 12), '#2D50E6', false),
    mk('cd_birthday', 'عيد ميلاد ماما', addDays(t, 26), '#8E4EC6', true),
    mk('cd_trip', 'رحلة الساحل', addDays(t, 48), '#12A594', false),
  ];
};

const NOTE_FOLDER = 'nf_general';

const seedNoteFolders: NoteFolder[] = [
  { id: NOTE_FOLDER, name: 'عام', color: '#64748B', createdAt: 0, updatedAt: 0, deletedAt: null },
  { id: 'nf_work', name: 'العمل', color: '#2D50E6', createdAt: 0, updatedAt: 0, deletedAt: null },
  { id: 'nf_ideas', name: 'أفكار', color: '#8E4EC6', createdAt: 0, updatedAt: 0, deletedAt: null },
];

const seedNotes = (): Note[] => {
  const ts = Date.now();
  const mk = (id: string, title: string, body: string, folderId: string, color: string, pinned = false): Note => ({
    id, title, body, folderId, tags: [], color, pinned, createdAt: ts, updatedAt: ts, deletedAt: null,
  });
  return [
    mk(
      'note_welcome',
      'إزاي تستخدم الملاحظات',
      `# أهلاً بيك في الملاحظات

الملاحظات هنا مكتوبة بماركداون بسيط:

- **عريض**: نص بين نجمتين
- *مايل*: نص بين نجمة واحدة
- عنوان: سطر يبدأ بـ #
- قائمة مهام: شرطة وبعدها مربع فاضي
- لينك زي [ده](https://example.com)

> اقتباس بيتكتب بعلامة أكبر من.

جرب تعدّل الملاحظة دي، واضغط **معاينة** تشوف الشكل النهائي.`,
      NOTE_FOLDER,
      '#2D50E6',
      true,
    ),
    mk(
      'note_meeting',
      'ملاحظات اجتماع الأسبوع',
      `## قرارات
- [x] نأجل إطلاق النسخة للشهر الجاي
- [ ] نراجع أرقام الربع قبل الجمعة
- [ ] نجهز نسخة عرض للعميل

**المسؤول:** فريق المنتج`,
      'nf_work',
      '#12A594',
    ),
    mk(
      'note_ideas',
      'أفكار تطوير التطبيق',
      `- ودجت على الشاشة الرئيسية
- مشاركة القوائم مع الفريق
- تصدير PDF للتقرير الشهري`,
      'nf_ideas',
      '#8E4EC6',
    ),
  ];
};

const initial = () => ({
  tasks: seedTasks(),
  projects: seedProjects,
  habits: seedHabits(),
  sessions: [] as FocusSession[],
  filters: [] as SavedFilter[],
  countdowns: seedCountdowns(todayKey()),
  notes: seedNotes(),
  noteFolders: seedNoteFolders,
  templates: [] as TaskTemplate[],
  settings: defaultSettings,
  view: { type: 'smart', id: 'today' } as View,
  selectedTaskId: null,
  toasts: [],
  deviceId: uid(),
  googleClientId: '',
  builtinClientId: buildClientId(),
  googleEmail: null,
  autoSync: true,
  lastBackupAt: null,
  codeSyncAt: null,
  syncState: 'idle' as const,
  syncError: null,
});

import { sanitizeSaved } from './lib/rehydrate';
import { STORE_KEY } from './lib/rescue';

export { STORE_KEY };

/** Declared before the store: rehydration calls the merge during module evaluation. */
const LIST_KEYS = [
  'tasks',
  'projects',
  'habits',
  'sessions',
  'filters',
  'countdowns',
  'notes',
  'noteFolders',
  'templates',
];

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),

      addTask: (input) => {
        const id = uid();
        const ts = now();
        const task: Task = {
          id,
          updatedAt: ts,
          deletedAt: null,
          projectId: input.projectId ?? INBOX,
          title: input.title.trim(),
          notes: input.notes ?? '',
          createdAt: ts,
          history: [{ at: ts, kind: 'created' }],
          due: input.due ?? null,
          time: input.time ?? null,
          priority: input.priority ?? 0,
          tags: input.tags ?? [],
          subtasks: input.subtasks ?? [],
          completed: input.completed ?? false,
          completedAt: input.completedAt ?? null,
          recurrence: input.recurrence ?? 'none',
          repeatEvery: input.repeatEvery ?? 1,
          repeatUnit: input.repeatUnit ?? 'day',
          repeatOn: input.repeatOn,
          repeatDay: input.repeatDay,
          repeatFromCompletion: input.repeatFromCompletion,
          reminder: input.reminder ?? null,
          reminders: input.reminders,
          reminderRepeat: input.reminderRepeat,
          estimate: input.estimate ?? 0,
          duration: input.duration,
        };
        set((s) => ({ tasks: [task, ...s.tasks] }));
        return id;
      },

      updateTask: (id, patch) =>
        set((s) => {
          const at = now();
          return {
            tasks: s.tasks.map((t) =>
              t.id === id
                ? { ...t, ...patch, updatedAt: at, history: pushEvents(t, eventsForPatch(patch, at)) }
                : t,
            ),
          };
        }),

      togglePin: (id) => {
        const task = get().tasks.find((x) => x.id === id);
        if (task) get().updateTask(id, { pinned: !task.pinned });
      },

      addFeed: (name, url) =>
        set((s) => ({
          settings: { ...s.settings, feeds: [...(s.settings.feeds ?? []), { id: uid(), name, url }] },
        })),

      removeFeed: (id) =>
        set((s) => ({ settings: { ...s.settings, feeds: (s.settings.feeds ?? []).filter((f) => f.id !== id) } })),

      toggleWontDo: (id) => {
        const task = get().tasks.find((x) => x.id === id);
        if (!task) return;
        const wontDo = !task.wontDo;
        get().updateTask(id, wontDo ? { wontDo, completed: false, completedAt: null } : { wontDo });
      },

      toggleSubtask: (taskId, subtaskId) => {
        const task = get().tasks.find((x) => x.id === taskId);
        if (!task) return;
        get().updateTask(taskId, {
          subtasks: task.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done } : st)),
        });
      },

      toggleTask: (id) => {
        const task = get().tasks.find((t) => t.id === id);
        if (!task) return;
        const ts = now();
        const completing = !task.completed;
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? { ...t, completed: completing, completedAt: completing ? ts : null, updatedAt: ts }
              : t,
          ),
        }));
        if (completing && task.recurrence !== 'none') {
          const nextDue = nextOccurrence(task);
          const ts2 = now();
          const clone: Task = {
            ...task,
            id: uid(),
            due: nextDue,
            completed: false,
            completedAt: null,
            createdAt: ts2,
            updatedAt: ts2,
            subtasks: task.subtasks.map((st) => ({ ...st, done: false })),
          };
          set((s) => ({ tasks: [clone, ...s.tasks] }));
        }
      },

      deleteTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, deletedAt: now(), updatedAt: now() } : t)),
          selectedTaskId: s.selectedTaskId === id ? null : s.selectedTaskId,
        })),

      restoreTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, deletedAt: null, updatedAt: now() } : t)),
        })),

      destroyTask: (id) => {
        const task = get().tasks.find((t) => t.id === id);
        task?.attachments?.forEach((file) => {
          void forgetAttachment(file.driveId, activeClientId(get()));
          void deleteAttachmentFile(file.id);
        });
        set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id), selectedTaskId: s.selectedTaskId === id ? null : s.selectedTaskId }));
      },

      moveTaskToProject: (id, projectId) => get().updateTask(id, { projectId }),

      duplicateTask: (id) => {
        const source = get().tasks.find((t) => t.id === id);
        if (!source) return null;
        const ts = now();
        const copy: Task = {
          ...source,
          id: uid(),
          title: source.title,
          completed: false,
          completedAt: null,
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
          subtasks: source.subtasks.map((st) => ({ ...st, id: uid(), done: false })),
        };
        set((s) => ({ tasks: [copy, ...s.tasks] }));
        return copy.id;
      },

      bulkComplete: (ids, done) => {
        const ts = now();
        const idSet = new Set(ids);
        const spawn: Task[] = [];
        if (done) {
          for (const task of get().tasks) {
            if (!idSet.has(task.id) || task.completed || task.recurrence === 'none') continue;
            spawn.push({
              ...task,
              id: uid(),
              due: nextOccurrence(task),
              completed: false,
              completedAt: null,
              createdAt: ts,
              updatedAt: ts,
              subtasks: task.subtasks.map((st) => ({ ...st, done: false })),
            });
          }
        }
        set((s) => ({
          tasks: [
            ...spawn,
            ...s.tasks.map((t) =>
              idSet.has(t.id) ? { ...t, completed: done, completedAt: done ? ts : null, updatedAt: ts } : t,
            ),
          ],
        }));
      },

      bulkDelete: (ids) => {
        const ts = now();
        const idSet = new Set(ids);
        set((s) => ({
          tasks: s.tasks.map((t) => (idSet.has(t.id) ? { ...t, deletedAt: ts, updatedAt: ts } : t)),
          selectedTaskId: s.selectedTaskId && idSet.has(s.selectedTaskId) ? null : s.selectedTaskId,
        }));
      },

      bulkUpdate: (ids, patch) => {
        const ts = now();
        const idSet = new Set(ids);
        set((s) => ({
          tasks: s.tasks.map((t) => (idSet.has(t.id) ? { ...t, ...patch, updatedAt: ts } : t)),
        }));
      },

      reorderTasks: (sourceId, targetId, before) =>
        set((s) => {
          if (sourceId === targetId) return s;
          const arr = [...s.tasks];
          const from = arr.findIndex((t) => t.id === sourceId);
          if (from < 0) return s;
          const [item] = arr.splice(from, 1);
          let to = arr.findIndex((t) => t.id === targetId);
          if (to < 0) to = arr.length;
          else if (!before) to += 1;
          arr.splice(to, 0, item);
          return { tasks: arr };
        }),

      clearCompleted: () =>
        set((s) => {
          const ts = now();
          return {
            tasks: s.tasks.map((t) => (t.completed && !t.deletedAt ? { ...t, deletedAt: ts, updatedAt: ts } : t)),
          };
        }),

      emptyTrash: () => {
        for (const task of get().tasks) {
          if (!task.deletedAt) continue;
          task.attachments?.forEach((file) => {
            void forgetAttachment(file.driveId, activeClientId(get()));
            void deleteAttachmentFile(file.id);
          });
        }
        set((s) => ({ tasks: s.tasks.filter((t) => !t.deletedAt) }));
      },

      addProject: (name, color, icon) => {
        const id = uid();
        set((s) => ({
          projects: [
            ...s.projects,
            {
              id,
              name: name.trim(),
              color,
              icon,
              order: s.projects.length,
              updatedAt: now(),
              deletedAt: null,
            },
          ],
        }));
        return id;
      },

      updateProject: (id, patch) =>
        set((s) => ({
          projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now() } : p)),
        })),

      deleteProject: (id) =>
        set((s) => {
          const ts = now();
          return {
            projects: s.projects.map((p) => (p.id === id ? { ...p, deletedAt: ts, updatedAt: ts } : p)),
            tasks: s.tasks.map((t) => (t.projectId === id ? { ...t, projectId: INBOX, updatedAt: ts } : t)),
            view: s.view.type === 'project' && s.view.id === id ? { type: 'smart', id: 'inbox' } : s.view,
          };
        }),

      duplicateProject: (id) => {
        const source = get().projects.find((p) => p.id === id && !p.deletedAt);
        if (!source) return null;
        const projectId = uid();
        const ts = now();
        const tasks = get()
          .tasks.filter((t) => t.projectId === id && !t.deletedAt)
          .map<Task>((task) => ({
            ...task,
            id: uid(),
            projectId,
            createdAt: ts,
            updatedAt: ts,
            deletedAt: null,
            attachments: [],
          }));
        set((s) => ({
          projects: [
            ...s.projects,
            {
              ...source,
              id: projectId,
              name: `${source.name} (${tr(s.settings.lang, 'copySuffix')})`,
              order: s.projects.length,
              updatedAt: ts,
              deletedAt: null,
            },
          ],
          tasks: [...tasks, ...s.tasks],
        }));
        return projectId;
      },

      addTemplate: (input) => {
        const ts = now();
        const id = uid();
        set((s) => ({
          templates: [...s.templates, { ...input, id, createdAt: ts, updatedAt: ts, deletedAt: null }],
        }));
        return id;
      },

      deleteTemplate: (id) => {
        const ts = now();
        set((s) => ({
          templates: s.templates.map((x) => (x.id === id ? { ...x, deletedAt: ts, updatedAt: ts } : x)),
        }));
      },

      addFilter: (input) => {
        const ts = now();
        const id = uid();
        set((s) => ({
          filters: [...s.filters, { ...input, id, createdAt: ts, updatedAt: ts, deletedAt: null }],
        }));
        return id;
      },

      updateFilter: (id, patch) =>
        set((s) => ({
          filters: s.filters.map((f) => (f.id === id ? { ...f, ...patch, updatedAt: now() } : f)),
        })),

      deleteFilter: (id) => {
        const ts = now();
        set((s) => ({
          filters: s.filters.map((f) => (f.id === id ? { ...f, deletedAt: ts, updatedAt: ts } : f)),
          view: s.view.type === 'filter' && s.view.id === id ? { type: 'smart', id: 'all' } : s.view,
        }));
      },

      addCountdown: (input) => {
        const ts = now();
        const id = uid();
        set((s) => ({ countdowns: [...s.countdowns, { ...input, id, createdAt: ts, updatedAt: ts, deletedAt: null }] }));
        return id;
      },

      updateCountdown: (id, patch) =>
        set((s) => ({
          countdowns: s.countdowns.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now() } : c)),
        })),

      deleteCountdown: (id) => {
        const ts = now();
        set((s) => ({
          countdowns: s.countdowns.map((c) => (c.id === id ? { ...c, deletedAt: ts, updatedAt: ts } : c)),
        }));
      },

      addNote: (input) => {
        const ts = now();
        const id = uid();
        set((s) => ({
          notes: [
            {
              id,
              title: input.title.trim(),
              body: input.body ?? '',
              folderId: input.folderId ?? s.noteFolders[0]?.id ?? NOTE_FOLDER,
              tags: input.tags ?? [],
              color: input.color ?? '#2D50E6',
              pinned: input.pinned ?? false,
              createdAt: ts,
              updatedAt: ts,
              deletedAt: null,
            },
            ...s.notes,
          ],
        }));
        return id;
      },

      updateNote: (id, patch) =>
        set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: now() } : n)) })),

      deleteNote: (id) => {
        const ts = now();
        set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, deletedAt: ts, updatedAt: ts } : n)) }));
      },

      addNoteFolder: (name, color) => {
        const ts = now();
        const id = uid();
        set((s) => ({ noteFolders: [...s.noteFolders, { id, name, color, createdAt: ts, updatedAt: ts, deletedAt: null }] }));
        return id;
      },

      updateNoteFolder: (id, patch) =>
        set((s) => ({
          noteFolders: s.noteFolders.map((f) => (f.id === id ? { ...f, ...patch, updatedAt: now() } : f)),
        })),

      deleteNoteFolder: (id) => {
        const ts = now();
        set((s) => ({
          noteFolders: s.noteFolders.map((f) => (f.id === id ? { ...f, deletedAt: ts, updatedAt: ts } : f)),
          notes: s.notes.map((n) => (n.folderId === id ? { ...n, folderId: NOTE_FOLDER, updatedAt: ts } : n)),
        }));
      },

      addComment: (taskId, body) => {
        const text = body.trim();
        if (!text) return;
        set((s) => ({
          tasks: s.tasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  comments: [...(task.comments ?? []), { id: uid(), body: text, createdAt: now() }],
                  updatedAt: now(),
                }
              : task,
          ),
        }));
      },

      deleteComment: (taskId, commentId) =>
        set((s) => ({
          tasks: s.tasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  comments: (task.comments ?? []).filter((c) => c.id !== commentId),
                  updatedAt: now(),
                }
              : task,
          ),
        })),

      attachFile: async (taskId, file) => {
        const error = attachmentError(file);
        if (error) return error;
        const meta = await saveAttachment(file).catch(() => null);
        if (!meta) return 'fileSaveFailed';
        set((s) => ({
          tasks: s.tasks.map((task) =>
            task.id === taskId
              ? { ...task, attachments: [...(task.attachments ?? []), meta], updatedAt: now() }
              : task,
          ),
        }));
        return null;
      },

      markAttachmentSynced: (taskId, attachmentId, driveId) =>
        set((s) => ({
          tasks: s.tasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  attachments: (task.attachments ?? []).map((file) =>
                    file.id === attachmentId ? { ...file, driveId, uploadedAt: Date.now() } : file,
                  ),
                }
              : task,
          ),
        })),

      detachFile: (taskId, attachmentId) => {
        const file = get().tasks.find((task) => task.id === taskId)?.attachments?.find((a) => a.id === attachmentId);
        void forgetAttachment(file?.driveId, activeClientId(get()));
        void deleteAttachmentFile(attachmentId);
        set((s) => ({
          tasks: s.tasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  attachments: (task.attachments ?? []).filter((a) => a.id !== attachmentId),
                  updatedAt: now(),
                }
              : task,
          ),
        }));
      },

      addHabit: (name, color, icon, target, reminderTime = null, perDay = 1) => {
        const id = uid();
        set((s) => ({
          habits: [
            ...s.habits,
            {
              id,
              name: name.trim(),
              color,
              icon,
              target,
              reminderTime,
              perDay,
              log: {},
              createdAt: now(),
              updatedAt: now(),
              deletedAt: null,
            },
          ],
        }));
        return id;
      },

      updateHabit: (id, patch) =>
        set((s) => ({
          habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch, updatedAt: now() } : h)),
        })),

      deleteHabit: (id) =>
        set((s) => ({
          habits: s.habits.map((h) => (h.id === id ? { ...h, deletedAt: now(), updatedAt: now() } : h)),
        })),

      toggleHabitDay: (id, dateKey) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const log = { ...h.log };
            const target = Math.max(1, h.perDay ?? 1);
            if ((log[dateKey] ?? 0) >= target) delete log[dateKey];
            else log[dateKey] = target;
            return { ...h, log, updatedAt: now() };
          }),
        })),

      toggleHabitFreeze: (id, dateKey) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const frozen = h.frozen ?? [];
            return {
              ...h,
              frozen: frozen.includes(dateKey) ? frozen.filter((d) => d !== dateKey) : [...frozen, dateKey],
              updatedAt: now(),
            };
          }),
        })),

      bumpHabit: (id, dateKey, delta) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const log = { ...h.log };
            const target = Math.max(1, h.perDay ?? 1);
            const next = Math.min(target, Math.max(0, (log[dateKey] ?? 0) + delta));
            if (next <= 0) delete log[dateKey];
            else log[dateKey] = next;
            return { ...h, log, updatedAt: now() };
          }),
        })),

      logSession: (minutes, taskId) =>
        set((s) => ({
          sessions: [...s.sessions, { id: uid(), start: now(), minutes, taskId }],
        })),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      setView: (view) => set({ view, selectedTaskId: null }),

      selectTask: (id) => set({ selectedTaskId: id }),

      toast: (message, opts) => {
        const id = uid();
        set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, ...opts }] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, opts?.onAction ? 7000 : 3800);
      },

      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      setSyncMeta: (patch) => set(patch),
      setSyncCode: (code) =>
        set((s) => ({ settings: { ...s.settings, syncCode: code ?? undefined }, codeSyncAt: code ? s.codeSyncAt : null })),
      setBuiltinClientId: (id) => set({ builtinClientId: id }),

      importTickTickCsv: (text) => get().importTasks(parseTickTickCsv(text)),

      importTasks: (rows) => {
        if (!rows.length) return 0;
        const state = get();
        const byName = new Map(state.projects.filter((p) => !p.deletedAt).map((p) => [p.name.trim(), p.id]));
        for (const row of rows) {
          let projectId = byName.get(row.list);
          if (!projectId) {
            projectId = get().addProject(row.list, PROJECT_COLORS[byName.size % PROJECT_COLORS.length], 'list');
            byName.set(row.list, projectId);
          }
          get().addTask({
            title: row.title,
            projectId,
            tags: row.tags,
            notes: row.notes,
            due: row.due,
            time: row.time,
            priority: row.priority,
            completed: row.completed,
            completedAt: row.completedAt,
            subtasks: row.subtasks?.map((item) => ({ id: uid(), ...item })),
            recurrence: row.recurrence,
            repeatEvery: row.repeatEvery,
            repeatUnit: row.repeatUnit,
            repeatOn: row.repeatOn,
            repeatDay: row.repeatDay,
            reminders: row.reminders,
          });
        }
        return rows.length;
      },

      importNotes: (incoming) => {
        const kept = incoming.filter((note) => note.title.trim() || note.body.trim());
        if (!kept.length) return 0;
        const ts = now();
        const folders = [...get().noteFolders];
        const folderId = (name?: string) => {
          const wanted = name?.trim();
          if (!wanted) return folders[0]?.id ?? NOTE_FOLDER;
          const found = folders.find((folder) => !folder.deletedAt && folder.name.trim() === wanted);
          if (found) return found.id;
          const id = uid();
          folders.push({ id, name: wanted, color: '#64748B', createdAt: ts, updatedAt: ts, deletedAt: null });
          return id;
        };
        const notes = kept.map((note) => ({
          id: uid(),
          title: note.title.trim() || note.body.split('\n')[0].slice(0, 120),
          body: note.body,
          folderId: folderId(note.folder),
          tags: note.tags ?? [],
          color: '#2D50E6',
          pinned: note.pinned ?? false,
          createdAt: note.createdAt ?? ts,
          updatedAt: ts,
          deletedAt: null,
        }));
        set((s) => ({ notes: [...notes, ...s.notes], noteFolders: folders }));
        return notes.length;
      },

      importTickTickApi: (payload) => {
        const parsed = parseTickTickApi(payload);
        return { tasks: get().importTasks(parsed.tasks), notes: get().importNotes(parsed.notes) };
      },

      applySnapshot: (snap) =>
        set((s) => mergeSnapshot(s, snap)),

      snapshot: () => {
        const s = get();
        return {
          app: 'maham',
          version: 1,
          savedAt: now(),
          deviceId: s.deviceId,
          tasks: s.tasks,
          projects: s.projects,
          habits: s.habits,
          sessions: s.sessions.slice(-2000),
          filters: s.filters,
          countdowns: s.countdowns,
          notes: s.notes,
          noteFolders: s.noteFolders,
          templates: s.templates,
        };
      },

      resetAll: () => {
        set({
          tasks: [],
          projects: [],
          habits: [],
          sessions: [],
          filters: [],
          countdowns: [],
          notes: [],
          noteFolders: [],
          templates: [],
          view: { type: 'smart', id: 'inbox' },
          selectedTaskId: null,
        });
      },
    }),
    {
      name: STORE_KEY,
      version: 1,
      partialize: (s) => ({
        tasks: s.tasks,
        projects: s.projects,
        habits: s.habits,
        sessions: s.sessions,
        filters: s.filters,
        countdowns: s.countdowns,
        notes: s.notes,
        noteFolders: s.noteFolders,
        templates: s.templates,
        settings: s.settings,
        view: s.view,
        deviceId: s.deviceId,
        googleClientId: s.googleClientId,
        googleEmail: s.googleEmail,
        autoSync: s.autoSync,
        lastBackupAt: s.lastBackupAt,
        codeSyncAt: s.codeSyncAt,
      }),
      // A partially written or hand-edited store used to take the whole app down with it,
      // so anything shaped wrongly falls back to the defaults instead of reaching a view.
      merge: (persisted, current) =>
        sanitizeSaved(
          persisted as Record<string, unknown>,
          current as unknown as Record<string, unknown>,
          LIST_KEYS,
        ) as unknown as State,
    },
  ),
);

export const useSettings = () => useStore((s) => s.settings);
export const useT = () => {
  const lang = useStore((s) => s.settings.lang);
  return (key: Key, vars?: Record<string, string | number>) => tr(lang, key, vars);
};
