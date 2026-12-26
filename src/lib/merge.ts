import type { Countdown, FocusSession, Habit, Project, SavedFilter, Snapshot, Task } from '../types';

const newer = <T extends { id: string; updatedAt: number }>(local: T[], remote: T[]): T[] => {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing || (item.updatedAt ?? 0) > (existing.updatedAt ?? 0)) map.set(item.id, item);
  }
  return [...map.values()];
};

/** Union of both sides; the record with the newest updatedAt wins per id. */
export const mergeSnapshot = (
  local: Pick<Snapshot, 'tasks' | 'projects' | 'habits' | 'sessions'> & { filters?: SavedFilter[]; countdowns?: Countdown[] },
  remote: Partial<Pick<Snapshot, 'tasks' | 'projects' | 'habits' | 'sessions'>> & {
    filters?: SavedFilter[];
    countdowns?: Countdown[];
  },
): {
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  sessions: FocusSession[];
  filters: SavedFilter[];
  countdowns: Countdown[];
} => {
  const sessions = new Map<string, FocusSession>();
  for (const s of [...(local.sessions ?? []), ...(remote.sessions ?? [])]) sessions.set(s.id, s);
  return {
    tasks: newer(local.tasks ?? [], remote.tasks ?? []),
    projects: newer(local.projects ?? [], remote.projects ?? []),
    habits: newer(local.habits ?? [], remote.habits ?? []),
    sessions: [...sessions.values()].sort((a, b) => a.start - b.start).slice(-2000),
    filters: newer(local.filters ?? [], remote.filters ?? []),
    countdowns: newer(local.countdowns ?? [], remote.countdowns ?? []),
  };
};

export const liveItems = <T extends { deletedAt: number | null }>(items: T[]) => items.filter((x) => !x.deletedAt);
