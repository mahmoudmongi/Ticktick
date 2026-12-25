import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { Check } from 'lucide-react';
import { useStore, useT } from '../store';
import type { Priority } from '../types';
import { live, isOverdue } from '../lib/select';
import { cn, PRIORITY_META } from '../lib/utils';
import { relativeDay } from '../lib/date';

const COLUMNS: Priority[] = [3, 2, 1, 0];

export const BoardView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const updateTask = useStore((s) => s.updateTask);
  const selectTask = useStore((s) => s.selectTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const [hover, setHover] = useState<Priority | null>(null);

  const projectMap = useMemo(() => new Map(live(projects).map((p) => [p.id, p])), [projects]);

  const columns = useMemo(() => {
    const alive = live(tasks).filter((x) => !x.completed);
    return COLUMNS.map((p) => ({
      priority: p,
      tasks: alive
        .filter((x) => x.priority === p)
        .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999')),
    }));
  }, [tasks]);

  const onDrop = (e: DragEvent<HTMLDivElement>, priority: Priority) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    if (id) updateTask(id, { priority });
    setHover(null);
  };

  return (
    <div className="board">
      {columns.map((col) => (
        <div
          key={col.priority}
          className={cn('board-col', hover === col.priority && 'is-hover')}
          onDragOver={(e) => {
            e.preventDefault();
            setHover(col.priority);
          }}
          onDragLeave={() => setHover((h) => (h === col.priority ? null : h))}
          onDrop={(e) => onDrop(e, col.priority)}
        >
          <header className="board-head">
            <span className="board-flag" style={{ background: PRIORITY_META[col.priority].color }} />
            <span>{t(PRIORITY_META[col.priority].key)}</span>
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
  );
};
