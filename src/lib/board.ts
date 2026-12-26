import type { Priority, Project, Task } from '../types.ts';
import { addDays, todayKey } from './date.ts';
import { INBOX } from './constants.ts';
import { PRIORITY_META } from './utils.ts';

export type BoardGroup = 'priority' | 'project' | 'tag' | 'due';

export type BoardColumn = {
  id: string;
  label: string;
  color: string;
  /** patch applied to a task dropped into this column */
  patch: Partial<Task>;
  tasks: Task[];
};

const PRIORITIES: Priority[] = [3, 2, 1, 0];

const byDue = (a: Task, b: Task) => (a.due ?? '9999').localeCompare(b.due ?? '9999');

/** due buckets, in display order */
export const DUE_BUCKETS = [
  { id: 'today', label: 'colToday', offset: 0 },
  { id: 'tomorrow', label: 'dueTomorrow', offset: 1 },
  { id: 'week', label: 'dueWeek', offset: 3 },
  { id: 'later', label: 'dueLater', offset: 14 },
  { id: 'none', label: 'colNoDate', offset: null },
] as const;

export const buildBoardColumns = ({
  tasks,
  projects,
  group,
  t,
}: {
  tasks: Task[];
  projects: Project[];
  group: BoardGroup;
  t: (key: string) => string;
}): BoardColumn[] => {
  const today = todayKey();
  const open = tasks.filter((task) => !task.completed && !task.wontDo);

  if (group === 'project') {
    const lists = [...projects.filter((p) => !p.deletedAt).sort((a, b) => a.order - b.order)];
    return [
      ...lists.map((project) => ({
        id: project.id,
        label: project.name,
        color: project.color,
        patch: { projectId: project.id },
        tasks: open.filter((x) => x.projectId === project.id).sort(byDue),
      })),
      {
        id: INBOX,
        label: t('inbox'),
        color: 'var(--line-strong)',
        patch: { projectId: INBOX },
        tasks: open.filter((x) => x.projectId === INBOX).sort(byDue),
      },
    ];
  }

  if (group === 'tag') {
    const tags = new Set<string>();
    for (const task of open) for (const tag of task.tags) tags.add(tag);
    return [
      ...[...tags].sort((a, b) => a.localeCompare(b, 'ar')).map((tag) => ({
        id: `tag:${tag}`,
        label: `#${tag}`,
        color: 'var(--accent)',
        patch: { tags: [tag] },
        tasks: open.filter((x) => x.tags.includes(tag)).sort(byDue),
      })),
      {
        id: 'tag:',
        label: t('noTags'),
        color: 'var(--line-strong)',
        patch: { tags: [] },
        tasks: open.filter((x) => x.tags.length === 0).sort(byDue),
        },
    ];
  }

  if (group === 'due') {
    return DUE_BUCKETS.map((bucket) => ({
      id: `due:${bucket.id}`,
      label: t(bucket.label),
      color: bucket.id === 'today' ? 'var(--danger)' : bucket.id === 'none' ? 'var(--line-strong)' : 'var(--accent)',
      patch: { due: bucket.offset === null ? null : addDays(today, bucket.offset) },
      tasks: open
        .filter((task) => {
          if (bucket.id === 'none') return !task.due;
          if (!task.due) return false;
          if (bucket.id === 'today') return task.due <= today;
          if (bucket.id === 'tomorrow') return task.due > today && task.due <= addDays(today, 1);
          if (bucket.id === 'week') return task.due > addDays(today, 1) && task.due <= addDays(today, 7);
          return task.due > addDays(today, 7);
        })
        .sort(byDue),
    }));
  }

  return PRIORITIES.map((priority) => ({
    id: `p${priority}`,
    label: t(PRIORITY_META[priority].key),
    color: PRIORITY_META[priority].color,
    patch: { priority },
    tasks: open.filter((x) => x.priority === priority).sort(byDue),
  }));
};
