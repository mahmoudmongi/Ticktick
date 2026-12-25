import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore, useT } from '../store';
import { cn, PRIORITY_META } from '../lib/utils';
import { addDays, dayName, fmtTime, monthName, shortDate, taskDays, todayKey } from '../lib/date';
import { live } from '../lib/select';
import type { Task } from '../types';

const SPAN = 14;

export const TimelineView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const selectTask = useStore((s) => s.selectTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const [offset, setOffset] = useState(0);

  const today = todayKey();
  const days = useMemo(
    () => Array.from({ length: SPAN }, (_, i) => addDays(today, i + offset * SPAN)),
    [today, offset],
  );

  const columns = useMemo(() => {
    const open = live(tasks).filter((x) => !x.completed);
    return days.map((key) => ({
      key,
      items: open
        .filter((task) => taskDays(task).includes(key))
        .sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99')),
    }));
  }, [days, tasks]);

  const projectOf = (task: Task) => live(projects).find((p) => p.id === task.projectId);
  const Prev = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;

  return (
    <div className="timeline-view">
      <div className="timeline-head">
        <div className="timeline-range">
          <strong>{shortDate(days[0], lang)}</strong>
          <span>→</span>
          <strong>{shortDate(days[SPAN - 1], lang)}</strong>
          <span className="meta-text">{monthName(new Date(days[0]).getMonth(), lang)}</span>
        </div>
        <div className="timeline-nav">
          <button className="icon-btn sm" onClick={() => setOffset((v) => v - 1)} type="button" aria-label={t('prev')}>
            <Prev size={15} />
          </button>
          <button className="btn btn-ghost sm" onClick={() => setOffset(0)} type="button" disabled={offset === 0}>
            {t('today')}
          </button>
          <button className="icon-btn sm" onClick={() => setOffset((v) => v + 1)} type="button" aria-label={t('next')}>
            <Next size={15} />
          </button>
        </div>
      </div>

      <div className="timeline-scroll">
        {columns.map(({ key, items }) => {
          const day = new Date(key);
          return (
            <section key={key} className={cn('timeline-col', key === today && 'is-today')}>
              <header>
                <span className="tl-weekday">{dayName(day.getDay(), lang, true)}</span>
                <strong>{day.getDate()}</strong>
                {items.length > 0 && <span className="tl-count">{items.length}</span>}
              </header>
              <div className="tl-items">
                {items.map((task) => {
                  const project = projectOf(task);
                  const starts = task.start === key;
                  const ends = task.due === key;
                  return (
                    <div
                      key={task.id}
                      className={cn('tl-card', starts && 'is-start', ends && 'is-end')}
                      style={{ ['--pc' as string]: project?.color ?? PRIORITY_META[task.priority].color }}
                    >
                      <button className="tl-title" onClick={() => selectTask(task.id)} type="button">
                        {task.title}
                      </button>
                      <div className="tl-meta">
                        {task.time && <span>{fmtTime(task.time, lang)}</span>}
                        {project && (
                          <span className="tl-project">
                            <i style={{ background: project.color }} />
                            {project.name}
                          </span>
                        )}
                        <button
                          className="tl-check"
                          onClick={() => toggleTask(task.id)}
                          type="button"
                          aria-label={t('markComplete')}
                        >
                          ✓
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
