import { useEffect, useMemo, useRef, useState } from 'react';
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
  const updateTask = useStore((s) => s.updateTask);
  const [offset, setOffset] = useState(0);
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const drag = useRef<{ id: string; x: number; y: number; active: boolean } | null>(null);

  // Native drag events never fired reliably inside the horizontal scroller (and not at all
  // on touch), so the cards are dragged with pointer events instead.
  useEffect(() => {
    const dayUnder = (x: number, y: number) =>
      document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tl-day]')?.dataset.tlDay ?? null;
    const move = (event: PointerEvent) => {
      const current = drag.current;
      if (!current) return;
      if (!current.active && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
      if (!current.active) {
        current.active = true;
        setDragId(current.id);
      }
      event.preventDefault();
      setHoverDay(dayUnder(event.clientX, event.clientY));
    };
    const end = (event: PointerEvent) => {
      const current = drag.current;
      drag.current = null;
      setDragId(null);
      setHoverDay(null);
      if (!current?.active) return;
      const target = dayUnder(event.clientX, event.clientY);
      if (target) moveTo(current.id, target);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [tasks]);

  const dayDelta = (from: string, to: string) => {
    const ms = new Date(to).getTime() - new Date(from).getTime();
    return Math.round(ms / 86_400_000);
  };

  const moveTo = (taskId: string, target: string) => {
    const task = tasks.find((x) => x.id === taskId);
    if (!task || !task.due) return;
    const delta = dayDelta(task.due, target);
    if (!delta) return;
    updateTask(taskId, {
      due: target,
      ...(task.start ? { start: addDays(task.start, delta) } : {}),
    });
  };

  const today = todayKey();
  const days = useMemo(
    () => Array.from({ length: SPAN }, (_, i) => addDays(today, i + offset * SPAN)),
    [today, offset],
  );

  const columns = useMemo(() => {
    const open = live(tasks).filter((x) => !x.completed && !x.wontDo);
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
            <section
              key={key}
              data-tl-day={key}
              className={cn('timeline-col', key === today && 'is-today', hoverDay === key && 'is-drop')}
            >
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
                      className={cn('tl-card', starts && 'is-start', ends && 'is-end', dragId === task.id && 'is-dragging')}
                      style={{ ['--pc' as string]: project?.color ?? PRIORITY_META[task.priority].color }}
                      onPointerDown={(event) => {
                        if ((event.target as HTMLElement).closest('button')) return;
                        if (event.pointerType === 'mouse' && event.button !== 0) return;
                        drag.current = { id: task.id, x: event.clientX, y: event.clientY, active: false };
                      }}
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
