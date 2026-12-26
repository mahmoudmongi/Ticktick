import type { Habit, Project, Settings, Task, View } from '../types';
import { addDays, fromKey, relativeDay, startOfWeek, todayKey } from './date.ts';
import { INBOX } from './constants.ts';

export type Group = { id: string; label: string; tone?: 'danger' | 'muted'; tasks: Task[] };

export const live = <T extends { deletedAt: number | null }>(arr: T[]) => arr.filter((x) => !x.deletedAt);

export const isOverdue = (task: Task) =>
  !task.completed && !task.wontDo && !!task.due && task.due < todayKey();

/** open = live, unfinished and not abandoned */
export const isOpen = (task: Task) => !task.completed && !task.wontDo;

export const compareTasks = (sort: Settings['sort']) => (a: Task, b: Task) => {
  if (sort === 'priority') {
    if (a.priority !== b.priority) return b.priority - a.priority;
  }
  if (sort === 'created') return b.createdAt - a.createdAt;
  if (sort === 'title') return a.title.localeCompare(b.title, 'ar');
  if (sort === 'due' || sort === 'priority') {
    if (a.due !== b.due) return (a.due ?? '9999-12-31').localeCompare(b.due ?? '9999-12-31');
    if (a.time !== b.time) return (a.time ?? '99:99').localeCompare(b.time ?? '99:99');
  }
  return 0;
};

export const selectViewTasks = (tasks: Task[], view: View): Task[] => {
  const t = todayKey();
  const alive = live(tasks);
  if (view.type === 'project') return alive.filter((x) => isOpen(x) && x.projectId === view.id);
  if (view.type === 'tag') return alive.filter((x) => isOpen(x) && x.tags.includes(view.id));
  switch (view.id) {
    case 'inbox':
      return alive.filter((x) => isOpen(x) && x.projectId === INBOX);
    case 'today':
      return alive.filter((x) => isOpen(x) && !!x.due && x.due <= t);
    case 'next7':
      return alive.filter((x) => isOpen(x) && !!x.due && x.due >= t && x.due <= addDays(t, 6));
    case 'all':
      return alive.filter(isOpen);
    case 'completed':
    case 'wontdo':
      return alive.filter((x) => (view.id === 'wontdo' ? x.wontDo : x.completed));
    case 'trash':
      return tasks.filter((x) => !!x.deletedAt);
    default:
      return [];
  }
};

/** completed tasks that belong to the same list scope, for the "show completed" toggle */
export const selectViewCompleted = (tasks: Task[], view: View): Task[] => {
  const t = todayKey();
  const done = live(tasks).filter((x) => x.completed);
  if (view.type === 'project') return done.filter((x) => x.projectId === view.id);
  if (view.type === 'tag') return done.filter((x) => x.tags.includes(view.id));
  switch (view.id) {
    case 'inbox':
      return done.filter((x) => x.projectId === INBOX);
    case 'today':
      return done.filter((x) => !!x.due && x.due <= t);
    case 'next7':
      return done.filter((x) => !!x.due && x.due >= t && x.due <= addDays(t, 6));
    case 'all':
      return done;
    default:
      return [];
  }
};

export const groupTasks = (
  tasks: Task[],
  view: View,
  lang: 'ar' | 'en',
  sort: Settings['sort'],
  group: Settings['group'] = 'none',
  projects: Project[] = [],
): Group[] => {
  const cmp = compareTasks(sort);
  const byId = (id: string, label: string, tone?: Group['tone']): Group => ({ id, label, tone, tasks: [] });
  const groups: Group[] = [];

  if (view.type === 'smart' && view.id === 'completed') {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      const key = t.completedAt ? new Date(t.completedAt).toISOString().slice(0, 10) : 'unknown';
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, items]) => ({
        id: key,
        label: key === 'unknown' ? (lang === 'ar' ? 'أخرى' : 'Other') : relativeDay(key, lang),
        tasks: items.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
      }));
  }

  if (view.type === 'smart' && (view.id === 'inbox' || view.id === 'all' || view.id === 'today' || view.id === 'next7') ||
      view.type === 'project' || view.type === 'tag') {
    // the whole point of "next 7 days" is seeing one section per day
    if (group === 'none' && view.type === 'smart' && view.id === 'next7') {
      const map = new Map<string, Task[]>();
      for (const task of tasks) {
        const key = task.due ?? 'none';
        map.set(key, [...(map.get(key) ?? []), task]);
      }
      return [...map.entries()]
        .sort((a, b) => (a[0] === 'none' ? 1 : b[0] === 'none' ? -1 : a[0].localeCompare(b[0])))
        .map(([key, items]) => ({
          id: `day:${key}`,
          label: key === 'none' ? (lang === 'ar' ? 'بلا تاريخ' : 'No date') : relativeDay(key, lang),
          tone: key === todayKey() ? undefined : ('muted' as const),
          tasks: items.sort(cmp),
        }));
    }
    if (group === 'priority') {
      const labels = lang === 'ar'
        ? ['بلا أولوية', 'منخفضة', 'متوسطة', 'عالية']
        : ['No priority', 'Low', 'Medium', 'High'];
      return [3, 2, 1, 0]
        .map((p) => ({ id: `p${p}`, label: labels[p], tone: p === 3 ? ('danger' as const) : undefined, tasks: tasks.filter((x) => x.priority === p).sort(cmp) }))
        .filter((g) => g.tasks.length > 0);
    }
    if (group === 'project') {
      const names = new Map(projects.map((p) => [p.id, p.name]));
      const map = new Map<string, Task[]>();
      for (const task of tasks) map.set(task.projectId, [...(map.get(task.projectId) ?? []), task]);
      return [...map.entries()]
        .map(([id, items]) => ({
          id,
          label: id === INBOX ? (lang === 'ar' ? 'الوارد' : 'Inbox') : names.get(id) ?? id,
          tasks: items.sort(cmp),
        }))
        .sort((a, b) => b.tasks.length - a.tasks.length);
    }
    if (group === 'tag') {
      const tags = [...new Set(tasks.flatMap((task) => task.tags))].sort((a, b) => a.localeCompare(b, 'ar'));
      const none = lang === 'ar' ? 'بلا وسم' : 'No tag';
      return [
        ...tags.map((tag) => ({ id: `tag:${tag}`, label: `#${tag}`, tasks: tasks.filter((x) => x.tags.includes(tag)).sort(cmp) })),
        { id: 'tag:none', label: none, tone: 'muted' as const, tasks: tasks.filter((x) => !x.tags.length).sort(cmp) },
      ].filter((g) => g.tasks.length > 0);
    }
    if (group === 'due') {
      const t0 = todayKey();
      const buckets: Group[] = [
        byId('overdue', lang === 'ar' ? 'متأخرة' : 'Overdue', 'danger'),
        byId('today', lang === 'ar' ? 'اليوم' : 'Today'),
        byId('week', lang === 'ar' ? 'هذا الأسبوع' : 'This week'),
        byId('later', lang === 'ar' ? 'لاحقًا' : 'Later'),
        byId('none', lang === 'ar' ? 'بلا تاريخ' : 'No date', 'muted'),
      ];
      for (const task of tasks) {
        if (!task.due) buckets[4].tasks.push(task);
        else if (task.due < t0) buckets[0].tasks.push(task);
        else if (task.due === t0) buckets[1].tasks.push(task);
        else if (task.due <= addDays(t0, 6)) buckets[2].tasks.push(task);
        else buckets[3].tasks.push(task);
      }
      for (const g of buckets) g.tasks.sort(cmp);
      return buckets.filter((g) => g.tasks.length > 0);
    }

    const t = todayKey();
    const overdue = byId('overdue', lang === 'ar' ? 'متأخرة' : 'Overdue', 'danger');
    const today = byId('today', lang === 'ar' ? 'اليوم' : 'Today');
    const tomorrow = byId('tomorrow', lang === 'ar' ? 'غدًا' : 'Tomorrow');
    const upcoming = byId('upcoming', lang === 'ar' ? 'قادم' : 'Upcoming');
    const none = byId('none', lang === 'ar' ? 'بلا تاريخ' : 'No date', 'muted');

    for (const task of tasks) {
      if (!task.due) none.tasks.push(task);
      else if (task.due < t) overdue.tasks.push(task);
      else if (task.due === t) today.tasks.push(task);
      else if (task.due === addDays(t, 1)) tomorrow.tasks.push(task);
      else upcoming.tasks.push(task);
    }

    for (const g of [overdue, today, tomorrow, upcoming, none]) {
      if (!g.tasks.length) continue;
      g.tasks.sort(cmp);
      groups.push(g);
    }
    // keep a stable "today first" order with overdue on top
    return groups;
  }

  const all: Group = { id: 'all', label: '', tasks: [...tasks].sort(cmp) };
  return tasks.length ? [all] : [];
};

export const tagCounts = (tasks: Task[]) => {
  const map = new Map<string, number>();
  for (const task of live(tasks)) {
    if (task.completed || task.wontDo) continue;
    for (const tag of task.tags) map.set(tag, (map.get(tag) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
};

export const habitTarget = (habit: Habit) => Math.max(1, habit.perDay ?? 1);

export const habitDayDone = (habit: Habit, key: string) => (habit.log[key] ?? 0) >= habitTarget(habit);

export const habitFrozen = (habit: Habit, key: string) => (habit.frozen ?? []).includes(key);

export const habitStreak = (habit: Habit) => {
  let key = todayKey();
  if (!habitDayDone(habit, key)) key = addDays(key, -1);
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    if (habitFrozen(habit, key)) {
      key = addDays(key, -1);
      continue;
    }
    if (habitDayDone(habit, key)) {
      streak++;
      key = addDays(key, -1);
    } else break;
  }
  return streak;
};

export const habitWeek = (habit: Habit, weekStart: 0 | 6) => {
  const start = startOfWeek(todayKey(), weekStart);
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(start, i);
    return {
      key,
      done: habitDayDone(habit, key),
      frozen: habitFrozen(habit, key),
      isToday: key === todayKey(),
      isFuture: key > todayKey(),
    };
  });
};

export const habitMonth = (habit: Habit, weekStart: 0 | 6, weeks = 5) => {
  const start = addDays(startOfWeek(todayKey(), weekStart), -7 * (weeks - 1));
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const key = addDays(start, i);
    return {
      key,
      done: habitDayDone(habit, key),
      frozen: habitFrozen(habit, key),
      isToday: key === todayKey(),
      isFuture: key > todayKey(),
    };
  });
};

/** intensity 0-4 for contribution graphs: 0 = nothing, 4 = target met */
export const habitLevel = (habit: Habit, key: string) => {
  const count = habit.log[key] ?? 0;
  if (count <= 0) return 0;
  const target = habitTarget(habit);
  if (count >= target) return 4;
  return Math.min(3, Math.max(1, Math.ceil((count / target) * 3)));
};

export const habitYear = (habit: Habit, weekStart: 0 | 6, weeks = 26) =>
  habitMonth(habit, weekStart, weeks).map((cell) => ({ ...cell, level: habitLevel(habit, cell.key) }));

export const habitMonthRate = (habit: Habit, weekStart: 0 | 6, weeks = 5) => {
  const cells = habitMonth(habit, weekStart, weeks).filter((c) => !c.isFuture);
  const done = cells.filter((c) => c.done).length;
  return cells.length ? Math.round((done / cells.length) * 100) : 0;
};

export const habitWeekCount = (habit: Habit, weekStart: 0 | 6) =>
  habitWeek(habit, weekStart).filter((d) => d.done).length;

export const focusStats = (sessions: { start: number; minutes: number }[]) => {
  const t = todayKey();
  let todayMin = 0;
  let todayCount = 0;
  const days = new Map<string, number>();
  for (let i = 6; i >= 0; i--) days.set(addDays(t, -i), 0);
  for (const s of sessions) {
    const key = new Date(s.start).toISOString().slice(0, 10);
    if (key === t) {
      todayMin += s.minutes;
      todayCount++;
    }
    if (days.has(key)) days.set(key, (days.get(key) ?? 0) + s.minutes);
  }
  const weekMin = [...days.values()].reduce((a, b) => a + b, 0);
  return { todayMin, todayCount, weekMin, days: [...days.entries()].map(([key, minutes]) => ({ key, minutes })) };
};

export const dayOfYear = () => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86_400_000);

export const weekdayOfKey = (key: string) => fromKey(key).getDay();
