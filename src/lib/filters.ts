import type { FilterCond, Project, SavedFilter, Task } from '../types';
import { addDays, todayKey } from './date.ts';

export const emptyCond = (): FilterCond => ({ status: 'open' });

export const applyFilter = (tasks: Task[], cond: FilterCond, today = todayKey()): Task[] => {
  const q = cond.query?.trim().toLowerCase();
  return tasks.filter((task) => {
    const status = cond.status ?? 'open';
    if (status === 'open' && (task.completed || task.deletedAt)) return false;
    if (status === 'done' && (!task.completed || task.deletedAt)) return false;
    if (status === 'all' && task.deletedAt) return false;
    if (cond.priority?.length && !cond.priority.includes(task.priority)) return false;
    if (cond.projectId && task.projectId !== cond.projectId) return false;
    if (cond.tags?.length && !cond.tags.some((tag) => task.tags.includes(tag))) return false;
    if (q && !`${task.title} ${task.notes}`.toLowerCase().includes(q)) return false;
    switch (cond.due) {
      case 'overdue':
        return !!task.due && task.due < today;
      case 'today':
        return task.due === today;
      case 'week':
        return !!task.due && task.due >= today && task.due <= addDays(today, 6);
      case 'month':
        return !!task.due && task.due >= today && task.due <= addDays(today, 29);
      case 'none':
        return !task.due;
      default:
        return true;
    }
  });
};

export const liveFilters = (filters: SavedFilter[]) => filters.filter((f) => !f.deletedAt);

export const filterSummary = (cond: FilterCond, lang: 'ar' | 'en', projects: Project[]): string => {
  const ar = lang === 'ar';
  const parts: string[] = [];
  if (cond.status === 'done') parts.push(ar ? 'مكتملة' : 'Completed');
  if (cond.priority?.length) {
    const names = cond.priority
      .slice()
      .sort((a, b) => b - a)
      .map((p) => (p === 3 ? (ar ? 'عالية' : 'High') : p === 2 ? (ar ? 'متوسطة' : 'Medium') : p === 1 ? (ar ? 'منخفضة' : 'Low') : ar ? 'بلا' : 'None'));
    parts.push(names.join(' · '));
  }
  if (cond.due && cond.due !== 'any') {
    const dueNames: Record<string, [string, string]> = {
      overdue: ['متأخرة', 'Overdue'],
      today: ['اليوم', 'Today'],
      week: ['هذا الأسبوع', 'This week'],
      month: ['هذا الشهر', 'This month'],
      none: ['بلا تاريخ', 'No date'],
    };
    const label = dueNames[cond.due];
    if (label) parts.push(ar ? label[0] : label[1]);
  }
  if (cond.projectId) {
    const project = projects.find((p) => p.id === cond.projectId);
    if (project) parts.push(project.name);
  }
  if (cond.tags?.length) parts.push(cond.tags.map((tag) => `#${tag}`).join(' '));
  if (cond.query?.trim()) parts.push(`"${cond.query.trim()}"`);
  return parts.length ? parts.join(' · ') : ar ? 'كل المهام المفتوحة' : 'All open tasks';
};
