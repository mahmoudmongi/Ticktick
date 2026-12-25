import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { Check, Layers } from 'lucide-react';
import { useStore, useT } from '../store';
import type { Priority, Task } from '../types';
import { live, isOverdue } from '../lib/select';
import { cn, PRIORITY_META } from '../lib/utils';
import { relativeDay } from '../lib/date';
import { INBOX } from '../lib/constants';
import { Segmented } from './ui';

const PRIORITIES: Priority[] = [3, 2, 1, 0];

type Column = {
  id: string;
  label: string;
  color: string;
  tasks: Task[];
  apply: (id: string) => void;
};

export const BoardView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const updateTask = useStore((s) => s.updateTask);
  const selectTask = useStore((s) => s.selectTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const [hover, setHover] = useState<string | null>(null);
  const boardGroup = useStore((s) => s.settings.boardGroup ?? 'priority');
  const updateSettings = useStore((s) => s.updateSettings);

  const projectMap = useMemo(() => new Map(live(projects).map((p) => [p.id, p])), [projects]);

  const columns = useMemo(() => {
    const alive = live(tasks).filter((x) => !x.completed);
    const byDue = (a: { due: string | null }, b: { due: string | null }) =>
      (a.due ?? '9999').localeCompare(b.due ?? '9999');
    if (boardGroup === 'project') {
      const list = live(projects).sort((a, b) => a.order - b.order);
      return [
        ...list.map((project) => ({
          id: project.id,
          label: project.name,
          color: project.color,
          tasks: alive.filter((x) => x.projectId === project.id).sort(byDue),
          apply: (id: string) => updateTask(id, { projectId: project.id }),
        })),
        {
          id: INBOX,
          label: t('inbox'),
          color: 'var(--line-strong)',
          tasks: alive.filter((x) => x.projectId === INBOX).sort(byDue),
          apply: (id: string) => updateTask(id, { projectId: INBOX }),
        },
      ];
    }
    return PRIORITIES.map((priority) => ({
      id: `p${priority}`,
      label: t(PRIORITY_META[priority].key),
      color: PRIORITY_META[priority].color,
      tasks: alive.filter((x) => x.priority === priority).sort(byDue),
      apply: (id: string) => updateTask(id, { priority }),
    }));
  }, [tasks, projects, boardGroup, updateTask, t]);

  const onDrop = (e: DragEvent<HTMLDivElement>, column: Column) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    if (id) column.apply(id);
    setHover(null);
  };

  return (
    <div className="board-wrap">
      <div className="board-tools">
        <Layers size={13} />
        <Segmented
          value={boardGroup}
          options={[
            { value: 'priority', label: t('groupPriority') },
            { value: 'project', label: t('groupProject') },
          ]}
          onChange={(v) => updateSettings({ boardGroup: v })}
        />
      </div>
      <div className="board">
      {columns.map((col) => (
        <div
          key={col.id}
          className={cn('board-col', hover === col.id && 'is-hover')}
          onDragOver={(e) => {
            e.preventDefault();
            setHover(col.id);
          }}
          onDragLeave={() => setHover((h) => (h === col.id ? null : h))}
          onDrop={(e) => onDrop(e, col)}
        >
          <header className="board-head">
            <span className="board-flag" style={{ background: col.color }} />
            <span>{col.label}</span>
            <em>{col.tasks.length}</em>
          </header>
          <div className="board-cards">
            {col.tasks.map((task) => (
              <article
                key={task.id}
                className="board-card"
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
                    {task.projectId !== 'inbox' && projectMap.get(task.projectId) && (
                      <span className="chip project">
                        <i style={{ background: projectMap.get(task.projectId)!.color }} />
                        {projectMap.get(task.projectId)!.name}
                      </span>
                    )}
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
          </div>
        </div>
      ))}
      </div>
    </div>
  );
};
