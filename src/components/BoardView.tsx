import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Layers, Plus } from 'lucide-react';
import { useStore, useT } from '../store';
import { isOverdue } from '../lib/select';
import type { BoardGroup } from '../lib/board';
import { buildBoardColumns } from '../lib/board';
import { cn, PRIORITY_META } from '../lib/utils';
import { relativeDay } from '../lib/date';
import { INBOX } from '../lib/constants';
import { Segmented } from './ui';

const GROUPS: BoardGroup[] = ['priority', 'project', 'tag', 'due'];

export const BoardView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const updateTask = useStore((s) => s.updateTask);
  const addTask = useStore((s) => s.addTask);
  const selectTask = useStore((s) => s.selectTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const boardGroup = useStore((s) => s.settings.boardGroup ?? 'priority');
  const updateSettings = useStore((s) => s.updateSettings);
  const [hover, setHover] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Record<string, string>>({});

  const projectMap = useMemo(
    () => new Map(projects.filter((p) => !p.deletedAt).map((p) => [p.id, p])),
    [projects],
  );

  const columns = useMemo(
    () => buildBoardColumns({ tasks, projects, group: boardGroup, t: (key) => t(key as never) }),
    [tasks, projects, boardGroup, t],
  );

  const groupLabel: Record<BoardGroup, string> = {
    priority: t('groupPriority'),
    project: t('groupProject'),
    tag: t('boardGroupTag'),
    due: t('boardGroupDue'),
  };

  const onDrop = (e: DragEvent<HTMLDivElement>, columnId: string) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const patch = columns.find((c) => c.id === columnId)?.patch;
    if (id && patch) updateTask(id, patch);
    setHover(null);
  };

  const submit = (columnId: string) => {
    const title = (draft[columnId] ?? '').trim();
    if (!title) return;
    const patch = columns.find((c) => c.id === columnId)?.patch ?? {};
    addTask({ title, ...patch, projectId: patch.projectId ?? INBOX });
    setDraft((cur) => ({ ...cur, [columnId]: '' }));
  };

  return (
    <div className="board-wrap">
      <div className="board-tools">
        <Layers size={13} />
        <Segmented
          value={boardGroup}
          options={GROUPS.map((g) => ({ value: g, label: groupLabel[g] }))}
          onChange={(v) => updateSettings({ boardGroup: v as BoardGroup })}
        />
      </div>
      <div className="board">
        {columns.map((col) => {
          const isCollapsed = collapsed.has(col.id);
          return (
            <div
              key={col.id}
              className={cn('board-col', hover === col.id && 'is-hover', isCollapsed && 'is-collapsed')}
              onDragOver={(e) => {
                e.preventDefault();
                setHover(col.id);
              }}
              onDragLeave={() => setHover((h) => (h === col.id ? null : h))}
              onDrop={(e) => onDrop(e, col.id)}
            >
              <header className="board-head">
                <button
                  className="board-fold"
                  onClick={() =>
                    setCollapsed((cur) => {
                      const next = new Set(cur);
                      if (next.has(col.id)) next.delete(col.id);
                      else next.add(col.id);
                      return next;
                    })
                  }
                  aria-label={t(isCollapsed ? 'expand' : 'collapse')}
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
                </button>
                <span className="board-flag" style={{ background: col.color }} />
                <span className="board-name">{col.label}</span>
                <em>{col.tasks.length}</em>
                <button
                  className="icon-btn sm board-add"
                  onClick={() => document.getElementById(`board-add-${col.id}`)?.focus()}
                  aria-label={t('boardAddTask')}
                  title={t('boardAddTask')}
                  type="button"
                >
                  <Plus size={13} />
                </button>
              </header>

              {!isCollapsed && (
                <div className="board-cards">
                  {col.tasks.map((task) => (
                    <article
                      key={task.id}
                      className={cn('board-card', isOverdue(task) && 'is-overdue')}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => selectTask(task.id)}
                    >
                      <button
                        className="check sm"
                        style={{ ['--check-color' as string]: PRIORITY_META[task.priority].color }}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTask(task.id);
                        }}
                        aria-label={t('markComplete')}
                        type="button"
                      >
                        <Check size={9} strokeWidth={3.4} />
                      </button>
                      <div className="board-card-body">
                        <p>{task.title}</p>
                        <div className="board-meta">
                          {task.due && (
                            <span className={cn('chip date', isOverdue(task) && 'danger')}>{relativeDay(task.due, lang)}</span>
                          )}
                          {boardGroup !== 'project' && task.projectId !== INBOX && projectMap.get(task.projectId) && (
                            <span className="chip project">
                              <i style={{ background: projectMap.get(task.projectId)!.color }} />
                              {projectMap.get(task.projectId)!.name}
                            </span>
                          )}
                          {boardGroup !== 'tag' &&
                            task.tags.map((tag) => (
                              <span key={tag} className="chip tag">
                                #{tag}
                              </span>
                            ))}
                          {task.subtasks.length > 0 && (
                            <span className="chip subtle">
                              {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                  {col.tasks.length === 0 && <p className="board-empty">{t('noTasksHere')}</p>}

                  <div className="board-new">
                    <Plus size={13} />
                    <input
                      id={`board-add-${col.id}`}
                      value={draft[col.id] ?? ''}
                      placeholder={t('boardAddTask')}
                      onChange={(e) => setDraft((cur) => ({ ...cur, [col.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submit(col.id);
                        if (e.key === 'Escape') setDraft((cur) => ({ ...cur, [col.id]: '' }));
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
