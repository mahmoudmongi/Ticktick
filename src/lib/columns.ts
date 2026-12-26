import type { Settings, Task } from '../types.ts';
import { compareTasks } from './select.ts';
import { todayKey } from './date.ts';

export type ColumnId = 'overdue' | 'later' | 'none';
export type ColumnGroupId = 'pinned' | 'high' | 'medium' | 'low' | 'none';

export type ColumnGroup = { id: ColumnGroupId; tasks: Task[] };
export type Column = { id: ColumnId; count: number; groups: ColumnGroup[] };

const GROUP_OF = (task: Task): ColumnGroupId => {
  if (task.pinned) return 'pinned';
  if (task.priority === 3) return 'high';
  if (task.priority === 2) return 'medium';
  if (task.priority === 1) return 'low';
  return 'none';
};

export const columnOf = (task: Task, today = todayKey()): ColumnId => {
  if (!task.due) return 'none';
  return task.due < today ? 'overdue' : 'later';
};

const GROUP_ORDER: ColumnGroupId[] = ['pinned', 'high', 'medium', 'low', 'none'];

export const buildColumns = (tasks: Task[], sort: Settings['sort']): Column[] => {
  const today = todayKey();
  const cmp = compareTasks(sort);
  const buckets: Record<ColumnId, Task[]> = { overdue: [], later: [], none: [] };
  for (const task of tasks) buckets[columnOf(task, today)].push(task);

  return (['overdue', 'later', 'none'] as ColumnId[]).map((id) => {
    const sorted = [...buckets[id]].sort(cmp);
    const groups = GROUP_ORDER.map((gid) => ({
      id: gid,
      tasks: sorted.filter((task) => GROUP_OF(task) === gid),
    })).filter((group) => group.tasks.length > 0);
    return { id, count: buckets[id].length, groups };
  });
};
