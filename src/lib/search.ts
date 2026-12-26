import type { Priority, Task } from '../types';
import { addDays, todayKey } from './date.ts';

export interface ParsedQuery {
  text: string;
  tags: string[];
  priorities: Priority[];
  /** list name fragment from `list:` or `@name` */
  list: string | null;
  status: 'open' | 'done' | 'all';
  due: 'overdue' | 'today' | 'week' | null;
  only: 'pinned' | 'wontdo' | 'none';
  /** true when the query asks for something beyond plain words */
  advanced: boolean;
}

const PRIORITY_WORDS: Record<string, Priority> = {
  '0': 0, none: 0, '!0': 0,
  '1': 1, low: 1, l: 1,
  '2': 2, medium: 2, m: 2,
  '3': 3, high: 3, h: 3,
};

const blank = (): ParsedQuery => ({
  text: '',
  tags: [],
  priorities: [],
  list: null,
  status: 'open',
  due: null,
  only: 'none',
  advanced: false,
});

/** `#tag`, `!2`, `list:work`, `@work`, `is:done|overdue|today|week|pinned|wontdo` */
export const parseQuery = (raw: string): ParsedQuery => {
  const parsed = blank();
  const words: string[] = [];
  for (const token of raw.trim().split(/\s+/).filter(Boolean)) {
    const lower = token.toLowerCase();
    if (token.startsWith('#')) {
      const tag = token.slice(1).toLowerCase();
      if (tag) {
        parsed.tags.push(tag);
        parsed.advanced = true;
      }
      continue;
    }
    if (token.startsWith('!')) {
      const priority = PRIORITY_WORDS[lower.slice(1)];
      if (priority !== undefined) {
        if (!parsed.priorities.includes(priority)) parsed.priorities.push(priority);
        parsed.advanced = true;
        continue;
      }
    }
    if (lower.startsWith('list:')) {
      parsed.list = token.slice(5);
      parsed.advanced = true;
      continue;
    }
    if (token.startsWith('@')) {
      parsed.list = token.slice(1);
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:done' || lower === 'is:completed') {
      parsed.status = 'done';
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:all') {
      parsed.status = 'all';
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:overdue') {
      parsed.due = 'overdue';
      parsed.status = 'all';
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:today') {
      parsed.due = 'today';
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:week') {
      parsed.due = 'week';
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:pinned') {
      parsed.only = 'pinned';
      parsed.advanced = true;
      continue;
    }
    if (lower === 'is:wontdo') {
      parsed.only = 'wontdo';
      parsed.status = 'all';
      parsed.advanced = true;
      continue;
    }
    words.push(token);
  }
  parsed.text = words.join(' ');
  return parsed;
};

export const defaultQuery = blank;

export const matchesQuery = (
  task: Task,
  parsed: ParsedQuery,
  ctx: { projectName?: string; today?: string } = {},
): boolean => {
  const today = ctx.today ?? todayKey();
  if (parsed.status === 'open' && task.completed) return false;
  if (parsed.status === 'done' && !task.completed) return false;
  if (parsed.only === 'pinned' && !task.pinned) return false;
  if (parsed.only === 'wontdo' && !task.wontDo) return false;
  if (parsed.only !== 'wontdo' && task.wontDo) return false;
  if (parsed.tags.length && !parsed.tags.every((tag) => task.tags.some((x) => x.toLowerCase() === tag))) return false;
  if (parsed.priorities.length && !parsed.priorities.includes(task.priority)) return false;
  if (parsed.list && !(ctx.projectName ?? '').toLowerCase().includes(parsed.list.toLowerCase())) return false;
  if (parsed.due === 'overdue' && !(task.due && task.due < today && !task.completed)) return false;
  if (parsed.due === 'today' && task.due !== today) return false;
  if (parsed.due === 'week' && !(task.due && task.due >= today && task.due <= addDays(today, 6))) return false;
  if (parsed.text) {
    const haystack = `${task.title} ${task.notes} ${task.tags.join(' ')}`.toLowerCase();
    if (!haystack.includes(parsed.text.toLowerCase())) return false;
  }
  return true;
};

/** human readable chips so the palette can show what the query means */
export const queryChips = (parsed: ParsedQuery): string[] => {
  const chips: string[] = [];
  if (parsed.text) chips.push(`«${parsed.text}»`);
  for (const tag of parsed.tags) chips.push(`#${tag}`);
  for (const p of parsed.priorities) chips.push(`!${p}`);
  if (parsed.list) chips.push(`list:${parsed.list}`);
  if (parsed.status !== 'open') chips.push(`is:${parsed.status}`);
  if (parsed.due) chips.push(`is:${parsed.due}`);
  if (parsed.only !== 'none') chips.push(`is:${parsed.only}`);
  return chips;
};
