import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { useStore, useT } from '../store';
import type { Priority } from '../types';
import { live } from '../lib/select';
import { addDays, relativeDay, todayKey } from '../lib/date';
import { cn } from '../lib/utils';

interface Quadrant {
  id: string;
  title: string;
  hint: string;
  priority: Priority;
  className: string;
}

export const MatrixView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const updateTask = useStore((s) => s.updateTask);
  const selectTask = useStore((s) => s.selectTask);
  const [hover, setHover] = useState<string | null>(null);

  const quadrants: Quadrant[] = [
    { id: 'q1', title: t('quadHigh'), hint: t('priorityHigh'), priority: 3, className: 'q-red' },
    { id: 'q2', title: t('quadMed'), hint: t('priorityMedium'), priority: 2, className: 'q-amber' },
    { id: 'q3', title: t('quadLow'), hint: t('priorityLow'), priority: 1, className: 'q-blue' },
    { id: 'q4', title: t('quadNone'), hint: t('priorityNone'), priority: 0, className: 'q-grey' },
  ];

  const buckets = useMemo(() => {
    const alive = live(tasks).filter((x) => !x.completed && !x.wontDo);
    const map = new Map<Priority, typeof alive>();
    for (const p of [0, 1, 2, 3] as Priority[]) {
      map.set(
        p,
        alive
          .filter((x) => x.priority === p)
          .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999')),
      );
    }
    return map;
  }, [tasks]);

  const onDrop = (e: DragEvent<HTMLDivElement>, q: Quadrant) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    if (id) updateTask(id, { priority: q.priority });
    setHover(null);
  };

  const urgentCut = addDays(todayKey(), 1);

  return (
    <div className="matrix">
      {quadrants.map((q) => (
        <div
          key={q.id}
          className={cn('matrix-cell', q.className, hover === q.id && 'is-hover')}
          onDragOver={(e) => {
            e.preventDefault();
            setHover(q.id);
          }}
          onDragLeave={() => setHover((h) => (h === q.id ? null : h))}
          onDrop={(e) => onDrop(e, q)}
        >
          <header>
            <div>
              <h3>{q.title}</h3>
              <span>{t('nTasks', { n: buckets.get(q.priority)?.length ?? 0 })}</span>
            </div>
          </header>
          <div className="matrix-list">
            {buckets.get(q.priority)?.map((task) => (
              <button
                key={task.id}
                className="matrix-task"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)}
                onClick={() => selectTask(task.id)}
                type="button"
              >
                <span>{task.title}</span>
                {task.due && (
                  <em className={cn(task.due < todayKey() && 'danger', task.due <= urgentCut && 'urgent')}>
                    {relativeDay(task.due, lang)}
                  </em>
                )}
              </button>
            ))}
            {!buckets.get(q.priority)?.length && <p className="matrix-empty">—</p>}
          </div>
        </div>
      ))}
    </div>
  );
};
