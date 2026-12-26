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

    const rules: boolean[] = [];
    if (cond.priority?.length) rules.push(cond.priority.includes(task.priority));
    if (cond.projectId) rules.push(task.projectId === cond.projectId);
    if (cond.tags?.length) rules.push(cond.tags.some((tag) => task.tags.includes(tag)));
    if (q) rules.push(`${task.title} ${task.notes} ${task.tags.join(' ')}`.toLowerCase().includes(q));
    if (cond.createdWithin) rules.push(task.createdAt >= Date.now() - cond.createdWithin * 86_400_000);
    if (cond.repeating !== undefined) rules.push((task.recurrence !== 'none') === cond.repeating);
    if (cond.hasAttachments !== undefined) rules.push(((task.attachments?.length ?? 0) > 0) === cond.hasAttachments);
    switch (cond.due) {
      case 'overdue':
        rules.push(!!task.due && task.due < today);
        break;
      case 'today':
        rules.push(task.due === today);
        break;
      case 'week':
        rules.push(!!task.due && task.due >= today && task.due <= addDays(today, 6));
        break;
      case 'month':
        rules.push(!!task.due && task.due >= today && task.due <= addDays(today, 29));
        break;
      case 'none':
        rules.push(!task.due);
        break;
      default:
        break;
    }
    if (!rules.length) return true;
    return cond.match === 'any' ? rules.some(Boolean) : rules.every(Boolean);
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
