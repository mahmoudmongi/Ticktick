import { useRef, useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Link2,
  ListChecks,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
} from 'lucide-react';
import { useStore, useT } from '../store';
import type { ColumnGroupId, ColumnId } from '../lib/columns';
import { buildColumns } from '../lib/columns';
import type { Task, View } from '../types';
import { cn, PRIORITY_META, tagColor } from '../lib/utils';
import { addDays, relativeDay, todayKey } from '../lib/date';
import { taskMenuHandlers } from './TaskMenu';

const COLUMN_TITLE = { overdue: 'colOverdue', later: 'colLater', none: 'colNoDate' } as const;
const GROUP_TITLE: Record<ColumnGroupId, string> = {
  pinned: 'pinnedLabel',
  high: 'priorityHigh',
  medium: 'priorityMedium',
  low: 'priorityLow',
  none: 'priorityNone',
};

export const ColumnBoard = ({ view, tasks }: { view: View; tasks: Task[] }) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const sort = useStore((s) => s.settings.sort);
  const projects = useStore((s) => s.projects);
  const selectTask = useStore((s) => s.selectTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const togglePin = useStore((s) => s.togglePin);
  const addTask = useStore((s) => s.addTask);
  const updateTask = useStore((s) => s.updateTask);
  const toast = useStore((s) => s.toast);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [dropColumn, setDropColumn] = useState<ColumnId | null>(null);
  const dragId = useRef<string | null>(null);

  const today = todayKey();
  const columns = buildColumns(tasks, sort);
  const projectMap = new Map(projects.filter((p) => !p.deletedAt).map((p) => [p.id, p]));
  const laterTitle =
    view.type === 'smart' && view.id === 'today' ? 'colToday' : view.type === 'smart' && view.id === 'next7' ? 'colWeek' : COLUMN_TITLE.later;

  const dueFor = (id: ColumnId): string | null =>
    id === 'none' ? null : id === 'later' ? (view.type === 'smart' && view.id === 'today' ? today : addDays(today, 1)) : today;

  const moveToColumn = (column: ColumnId) => {
    const id = dragId.current;
    dragId.current = null;
    setDropColumn(null);
    if (!id) return;
    // Overdue is the only column you cannot "land" on today, so dropping there pulls the
    // due date back a day — that is the only way a task becomes overdue on purpose.
    const due = column === 'overdue' ? addDays(today, -1) : dueFor(column);
    const task = tasks.find((x) => x.id === id);
    if (!task || task.due === due) return;
    updateTask(id, { due });
    toast(due ? t('rescheduledToast', { day: relativeDay(due, lang) }) : t('dueCleared'), { tone: 'success' });
  };

  const submit = (column: ColumnId) => {
    const title = (draft[column] ?? '').trim();
    if (!title) return;
    const first = tasks[0];
    addTask({ title, due: dueFor(column), projectId: first?.projectId ?? undefined });
    setDraft((cur) => ({ ...cur, [column]: '' }));
  };

  return (
    <div className="cols">
      {columns.map((column) => {
        const title = column.id === 'later' ? laterTitle : COLUMN_TITLE[column.id];
        return (
          <section key={column.id} className="col">
            <header className="col-head">
              <span className={cn('col-title', column.id === 'overdue' && column.count > 0 && 'danger')}>{t(title as never)}</span>
              <span className="col-count">{column.count}</span>
              <button
                className="icon-btn sm"
                onClick={() => document.getElementById(`col-add-${column.id}`)?.focus()}
                aria-label={t('addToColumn')}
                title={t('addToColumn')}
                type="button"
              >
                <Plus size={15} />
              </button>
            </header>

            <div
              className={cn('col-body', dropColumn === column.id && 'is-drop')}
              onDragOver={(e) => {
                if (!dragId.current) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDropColumn(column.id);
              }}
              onDragLeave={() => setDropColumn((cur) => (cur === column.id ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                moveToColumn(column.id);
              }}
            >
              {column.groups.map((group) => {
                const key = `${column.id}:${group.id}`;
                const isCollapsed = collapsed.has(key);
                return (
                  <div key={key} className="col-group">
                    <button
                      className="col-group-head"
                      onClick={() =>
                        setCollapsed((cur) => {
                          const next = new Set(cur);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        })
                      }
                      type="button"
                    >
                      {isCollapsed ? (
                        lang === 'ar' ? (
                          <ChevronLeft size={12} />
                        ) : (
                          <ChevronRight size={12} />
                        )
                      ) : (
                        <ChevronDown size={12} />
                      )}
                      <span className={cn('col-group-label', group.id === 'pinned' && 'pinned')}>
                        {group.id === 'pinned' ? <Pin size={11} /> : group.id !== 'none' ? <Flag size={11} /> : null}
                        {t(GROUP_TITLE[group.id] as never)}
                      </span>
                      <span className="col-group-count">{group.tasks.length}</span>
                    </button>

                    {!isCollapsed &&
                      group.tasks.map((task) => {
                        const project = projectMap.get(task.projectId);
                        const menuProps = taskMenuHandlers(task.id);
                        const overdue = !!task.due && task.due < today;
                        const done = task.subtasks.filter((s) => s.done).length;
                        return (
                          <article
                            key={task.id}
                            className={cn('card', overdue && 'is-overdue', task.completed && 'is-done')}
                            {...menuProps}
                            draggable
                            onDragStart={(e) => {
                              dragId.current = task.id;
                              e.dataTransfer.setData('text/plain', task.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              dragId.current = null;
                              setDropColumn(null);
                            }}
                            onClick={() => selectTask(task.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                selectTask(task.id);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            <button
                              className="check"
                              style={{ ['--check-color' as string]: PRIORITY_META[task.priority].color }}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleTask(task.id);
                              }}
                              aria-label={t('markComplete')}
                              type="button"
                            />
                            <div className="card-main">
                              <h3>{task.title}</h3>
                              {task.notes.trim() && <p className="card-note">{task.notes.trim().split('\n')[0]}</p>}
                              <div className="card-tags">
                                {task.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="card-tag"
                                    style={{
                                      ['--tag' as string]: tagColor(tag),
                                    }}
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                              <div className="card-meta">
                                {task.due && (
                                  <span className={cn('card-date', overdue && 'danger', task.due === today && 'today')}>
                                    <CalendarClock size={11} />
                                    {fmtCardDate(task.due, lang)}
                                    {task.time && <em>{task.time}</em>}
                                  </span>
                                )}
                                {project && (
                                  <span className="card-proj">
                                    <i style={{ background: project.color }} />
                                    {project.name}
                                  </span>
                                )}
                                {task.subtasks.length > 0 && (
                                  <span className={cn('card-flag', done === task.subtasks.length && 'ok')}>
                                    <ListChecks size={11} />
                                    {done}/{task.subtasks.length}
                                  </span>
                                )}
                                {(task.comments?.length ?? 0) > 0 && (
                                  <span className="card-flag">
                                    <MessageSquare size={11} />
                                    {task.comments!.length}
                                  </span>
                                )}
                                {(task.links?.length ?? 0) > 0 && (
                                  <span className="card-flag">
                                    <Link2 size={11} />
                                    {task.links!.length}
                                  </span>
                                )}
                                {(task.attachments?.length ?? 0) > 0 && (
                                  <span className="card-flag">
                                    <Paperclip size={11} />
                                    {task.attachments!.length}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              className={cn('card-pin', task.pinned && 'is-on')}
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePin(task.id);
                              }}
                              aria-label={t(task.pinned ? 'unpinTask' : 'pinTask')}
                              title={t(task.pinned ? 'unpinTask' : 'pinTask')}
                              type="button"
                            >
                              <Pin size={12} />
                            </button>
                          </article>
                        );
                      })}
                  </div>
                );
              })}

              <div className="col-new">
                <Plus size={14} />
                <input
                  id={`col-add-${column.id}`}
                  value={draft[column.id] ?? ''}
                  placeholder={t('addToColumn')}
                  onChange={(e) => setDraft((cur) => ({ ...cur, [column.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submit(column.id);
                    if (e.key === 'Escape') setDraft((cur) => ({ ...cur, [column.id]: '' }));
                  }}
                />
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};

const fmtCardDate = (key: string, lang: 'ar' | 'en') =>
  new Date(`${key}T00:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    day: 'numeric',
    month: 'short',
  });
