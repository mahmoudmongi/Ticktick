import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useStore, useT } from '../store';
import type { Task } from '../types';
import { addDays, allDayNames, diffDays, endTime, fmtDate, fmtDuration, fmtTime, monthMatrix, monthName, relativeDay, startOfWeek, taskDays, todayKey } from '../lib/date';
import { cn, PRIORITY_META } from '../lib/utils';
import { live } from '../lib/select';
import { Segmented } from './ui';
import { agendaDays, dayLoad, yearMonths } from '../lib/calendar';
import { isOpen } from '../lib/select';
import { eventsByDay, useFeedEvents } from '../lib/feed';
import type { IcsEvent } from '../lib/ics';

type CalMode = 'month' | 'week' | 'day' | 'year' | 'agenda';
const MODES: CalMode[] = ['month', 'week', 'day', 'year', 'agenda'];

const initialMode = (): CalMode => {
  const wanted = new URLSearchParams(location.search).get('cal');
  return MODES.find((mode) => mode === wanted) ?? 'month';
};

const FeedChip = ({ event, lang }: { event: IcsEvent; lang: 'ar' | 'en' }) => (
  <span className="cal-item is-feed" title={event.location ?? event.title}>
    {event.time && <em>{fmtTime(event.time, lang).replace(/\s/g, '')}</em>}
    {event.title}
  </span>
);

export const CalendarView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const weekStart = useStore((s) => s.settings.weekStart);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const addTask = useStore((s) => s.addTask);
  const updateTask = useStore((s) => s.updateTask);
  const selectTask = useStore((s) => s.selectTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const toast = useStore((s) => s.toast);
  const feeds = useStore((s) => s.settings.feeds);

  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState<string>(todayKey());
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<CalMode>(initialMode);
  const [slotHour, setSlotHour] = useState<number | null>(null);
  const [slotTitle, setSlotTitle] = useState('');
  const [slotDuration, setSlotDuration] = useState(30);
  const [pick, setPick] = useState<{ from: number; to: number } | null>(null);
  const picking = useRef(false);
  const hoursRef = useRef<HTMLDivElement | null>(null);
  const [dropDay, setDropDay] = useState<string | null>(null);
  const dragTask = useRef<string | null>(null);

  const matrix = useMemo(() => monthMatrix(cursor.y, cursor.m, weekStart), [cursor, weekStart]);
  const months = useMemo(() => yearMonths(cursor.y, weekStart), [cursor.y, weekStart]);
  const feedEvents = useFeedEvents(feeds);
  const feedByDay = useMemo(() => eventsByDay(feedEvents), [feedEvents]);
  const projectMap = useMemo(() => new Map(live(projects).map((p) => [p.id, p])), [projects]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of live(tasks)) {
      for (const key of taskDays(task)) {
        const list = map.get(key) ?? [];
        list.push(task);
        map.set(key, list);
      }
    }
    for (const list of map.values()) list.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
    return map;
  }, [tasks]);

  const agenda = useMemo(() => agendaDays(byDay, todayKey(), 60, isOpen), [byDay]);
  const agendaRows = useMemo(() => {
    const today = todayKey();
    const rows = new Map(agenda.map((day) => [day.key, day]));
    for (const [key, events] of feedByDay) {
      if (!events.length || key < today || key > addDays(today, 59) || rows.has(key)) continue;
      rows.set(key, { key, tasks: [] });
    }
    return [...rows.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [agenda, feedByDay]);

  const dayNames = allDayNames(lang, true);
  const orderedDayNames = [...dayNames.slice(weekStart), ...dayNames.slice(0, weekStart)];

  const PrevIcon = lang === 'ar' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'ar' ? ChevronLeft : ChevronRight;

  const shift = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const selectedTasks = byDay.get(selected) ?? [];
  const agendaHead = (key: string) => {
    const diff = diffDays(key, todayKey());
    return diff >= -1 && diff <= 2 ? relativeDay(key, lang) : allDayNames(lang)?.[new Date(key).getDay()];
  };

  const weekKeys = useMemo(() => {
    const start = startOfWeek(selected, weekStart);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selected, weekStart]);

  const moveTo = (dayKey: string) => {
    const id = dragTask.current;
    dragTask.current = null;
    setDropDay(null);
    if (!id) return;
    const task = live(tasks).find((x) => x.id === id);
    if (!task || task.due === dayKey) return;
    updateTask(id, { due: dayKey });
    toast(t('rescheduledToast', { day: relativeDay(dayKey, lang) }), { tone: 'success' });
  };

  const dropProps = (dayKey: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragTask.current) return;
      e.preventDefault();
      setDropDay(dayKey);
    },
    onDragLeave: () => setDropDay((cur) => (cur === dayKey ? null : cur)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      moveTo(dayKey);
    },
  });

  const shiftWeek = (delta: number) => setSelected(addDays(selected, delta * 7));

  const dayTasks = (byDay.get(selected) ?? []).filter((x) => !x.wontDo);
  const timedTasks = dayTasks.filter((x) => !!x.time);
  const untimedTasks = dayTasks.filter((x) => !x.time);
  const nowHour = new Date().getHours();

  useEffect(() => {
    if (mode !== 'day') return;
    const firstTimed = dayTasks.find((x) => x.time);
    const hour = firstTimed ? Number(firstTimed.time!.slice(0, 2)) : nowHour;
    hoursRef.current?.querySelector<HTMLElement>(`[data-hour="${hour}"]`)?.scrollIntoView({ block: 'center' });
  }, [mode, selected]);

  const addAtHour = (hour: number) => {
    const title = slotTitle.trim();
    if (!title) {
      setSlotHour(null);
      setSlotDuration(30);
      return;
    }
    addTask({
      title,
      due: selected,
      time: `${String(hour).padStart(2, '0')}:00`,
      ...(slotDuration > 0 ? { duration: slotDuration } : {}),
    });
    setSlotTitle('');
    setSlotHour(null);
    setSlotDuration(30);
  };

  const openSlot = (hour: number, minutes = 30) => {
    setSlotHour(hour);
    setSlotTitle('');
    setSlotDuration(minutes);
  };

  const pickBounds = (range: { from: number; to: number }) => {
    const from = Math.min(range.from, range.to);
    const to = Math.max(range.from, range.to);
    return { from, to, hours: to - from + 1 };
  };

  const moveToHour = (hour: number) => {
    const id = dragTask.current;
    dragTask.current = null;
    setDropDay(null);
    if (!id) return;
    updateTask(id, { due: selected, time: `${String(hour).padStart(2, '0')}:00` });
    toast(t('rescheduledToast', { day: relativeDay(selected, lang) }), { tone: 'success' });
  };

  useEffect(() => {
    const stop = () => {
      if (!picking.current) return;
      picking.current = false;
      setPick((range) => {
        if (!range) return null;
        const { from, hours } = pickBounds(range);
        openSlot(from, hours === 1 ? 30 : hours * 60);
        return null;
      });
    };
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  const quickAddForDay = () => {
    if (!draft.trim()) return;
    addTask({ title: draft.trim(), due: selected });
    setDraft('');
    toast(t('addedToast'), { tone: 'success' });
  };

  return (
    <div className="calendar-view">
      <div className="cal-head">
        <Segmented
          value={mode}
          options={[
            { value: 'month', label: t('monthView') },
            { value: 'week', label: t('weekView') },
            { value: 'day', label: t('dayView') },
            { value: 'year', label: t('yearView') },
            { value: 'agenda', label: t('agendaView') },
          ]}
          onChange={setMode}
        />
        <div className="cal-title">
          <h2>
            {mode === 'month' && (
              <>
                {monthName(cursor.m, lang)} <span>{cursor.y}</span>
              </>
            )}
            {mode === 'week' && <span>{weekLabel(weekKeys, lang)}</span>}
            {mode === 'day' && <span>{fmtDate(selected, lang)}</span>}
            {mode === 'year' && <span>{cursor.y}</span>}
            {mode === 'agenda' && <span>{t('agendaWindow')}</span>}
          </h2>
          <div className="cal-nav">
            <button
              className="icon-btn"
              onClick={() =>
                mode === 'week'
                  ? shiftWeek(-1)
                  : mode === 'day'
                    ? setSelected(addDays(selected, -1))
                    : mode === 'year'
                      ? setCursor((c) => ({ ...c, y: c.y - 1 }))
                      : shift(-1)
              }
              aria-label={t('prev')}
              type="button"
            >
              <PrevIcon size={17} />
            </button>
            <button
              className="btn btn-ghost sm"
              onClick={() => {
                const d = new Date();
                setCursor({ y: d.getFullYear(), m: d.getMonth() });
                setSelected(todayKey());
              }}
              type="button"
            >
              {t('todayBtn')}
            </button>
            <button
              className="icon-btn"
              onClick={() =>
                mode === 'week'
                  ? shiftWeek(1)
                  : mode === 'day'
                    ? setSelected(addDays(selected, 1))
                    : mode === 'year'
                      ? setCursor((c) => ({ ...c, y: c.y + 1 }))
                      : shift(1)
              }
              aria-label={t('next')}
              type="button"
            >
              <NextIcon size={17} />
            </button>
          </div>
        </div>
      </div>

      {mode === 'month' && (
      <div className="cal-grid">
        {orderedDayNames.map((d) => (
          <div key={d} className="cal-dow">
            {d}
          </div>
        ))}
        {matrix.map((key) => {
          const d = key.split('-').map(Number);
          const inMonth = d[1] - 1 === cursor.m;
          const isToday = key === todayKey();
          const list = byDay.get(key) ?? [];
          const open = list.filter((x) => !x.completed && !x.wontDo);
          return (
            <button
              key={key}
              className={cn(
                'cal-cell',
                !inMonth && 'is-outside',
                isToday && 'is-today',
                selected === key && 'is-selected',
                dropDay === key && 'is-drop',
              )}
              onClick={() => setSelected(key)}
              {...dropProps(key)}
              type="button"
            >
              <span className="cal-daynum">{d[2]}</span>
              <div className="cal-items">
                {open.slice(0, 3).map((task) => (
                  <span
                    key={task.id}
                    className={cn('cal-item', `p${task.priority}`)}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      dragTask.current = task.id;
                    }}
                    onDragEnd={() => {
                      dragTask.current = null;
                      setDropDay(null);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectTask(task.id);
                    }}
                    style={{ ['--dot' as string]: PRIORITY_META[task.priority].color }}
                  >
                    {task.time && <em>{fmtTime(task.time, lang).replace(/\s/g, '')}</em>}
                    {task.title}
                  </span>
                ))}
                {open.length > 3 && <span className="cal-more">{t('moreTasks', { n: open.length - 3 })}</span>}
                {(feedByDay.get(key) ?? []).slice(0, 2).map((event) => (
                  <FeedChip key={`${event.uid}-${key}`} event={event} lang={lang} />
                ))}
                {open.length === 0 && list.length > 0 && <span className="cal-done-dot" />}
              </div>
            </button>
          );
        })}
      </div>
      )}

      {mode === 'week' && (
        <div className="cal-week">
          {weekKeys.map((key) => {
            const list = (byDay.get(key) ?? []).filter((x) => !x.completed && !x.wontDo);
            const done = (byDay.get(key) ?? []).length - list.length;
            return (
              <div
                key={key}
                className={cn('cal-col', key === todayKey() && 'is-today', dropDay === key && 'is-drop')}
                {...dropProps(key)}
              >
                <button className="cal-col-head" onClick={() => setSelected(key)} type="button">
                  <span>{allDayNames(lang, true)[new Date(key).getDay()]}</span>
                  <strong>{Number(key.slice(-2))}</strong>
                  {done > 0 && <i>{done}</i>}
                </button>
                <div className="cal-col-body">
                  {list.map((task) => (
                    <div
                      key={task.id}
                      className={cn('cal-item', `p${task.priority}`)}
                      draggable
                      onDragStart={() => {
                        dragTask.current = task.id;
                      }}
                      onDragEnd={() => {
                        dragTask.current = null;
                        setDropDay(null);
                      }}
                      onClick={() => selectTask(task.id)}
                      style={{ ['--dot' as string]: PRIORITY_META[task.priority].color }}
                    >
                      {task.time && <em>{fmtTime(task.time, lang).replace(/\s/g, '')}</em>}
                      {task.title}
                    </div>
                  ))}
                  {(feedByDay.get(key) ?? []).map((event) => (
                    <FeedChip key={`${event.uid}-${key}`} event={event} lang={lang} />
                  ))}
                </div>
                <button
                  className="cal-col-add"
                  onClick={() => {
                    setSelected(key);
                    setMode('month');
                  }}
                  title={t('quickPlaceholder')}
                  type="button"
                >
                  <Plus size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {mode === 'day' && (
        <div className="cal-day">
          <div className="cal-day-head">
            <span className="cal-day-date">{relativeDay(selected, lang)}</span>
            <span className="cal-day-count">{t('nTasks', { n: dayTasks.length })}</span>
          </div>

          <div className="cal-allday">
            <span className="cal-hour-label">{t('allDay')}</span>
            <div className="cal-allday-list">
              {untimedTasks.map((task) => (
                <div
                  key={task.id}
                  className={cn('cal-item', `p${task.priority}`, task.completed && 'is-done')}
                  draggable
                  onDragStart={() => {
                    dragTask.current = task.id;
                  }}
                  onDragEnd={() => {
                    dragTask.current = null;
                  }}
                  onClick={() => selectTask(task.id)}
                >
                  {task.title}
                </div>
              ))}
              {untimedTasks.length === 0 && <span className="cal-day-empty">{t('noTasksHere')}</span>}
            </div>
          </div>

          <div className="cal-hours" ref={hoursRef}>
            {Array.from({ length: 24 }, (_, hour) => {
              const label = `${String(hour).padStart(2, '0')}:00`;
              const items = timedTasks.filter((x) => Number(x.time!.slice(0, 2)) === hour);
              const isNow = selected === todayKey() && hour === nowHour;
              return (
                <div
                  key={hour}
                  data-hour={hour}
                  className={cn(
                    'cal-hour',
                    isNow && 'is-now',
                    dropDay === `h${hour}` && 'is-drop',
                    pick && hour >= Math.min(pick.from, pick.to) && hour <= Math.max(pick.from, pick.to) && 'is-pick',
                  )}
                  onMouseDown={(e) => {
                    if (e.button !== 0 || (e.target as HTMLElement).closest('.cal-item, .cal-hour-add, .cal-slot-input')) return;
                    picking.current = true;
                    setPick({ from: hour, to: hour });
                  }}
                  onMouseEnter={() => {
                    if (picking.current) setPick((range) => (range ? { ...range, to: hour } : { from: hour, to: hour }));
                  }}
                  onDragOver={(e) => {
                    if (!dragTask.current) return;
                    e.preventDefault();
                    setDropDay(`h${hour}`);
                  }}
                  onDragLeave={() => setDropDay((cur) => (cur === `h${hour}` ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    moveToHour(hour);
                  }}
                >
                  <span className="cal-hour-label">{fmtTime(label, lang)}</span>
                  <div className="cal-hour-body">
                    {items.map((task) => (
                      <div
                        key={task.id}
                        className={cn('cal-item', `p${task.priority}`, task.completed && 'is-done', task.duration ? 'is-block' : '')}
                        draggable
                        style={
                          task.duration
                            ? { minHeight: Math.min(46 * 3, Math.max(22, (task.duration / 60) * 46)) }
                            : undefined
                        }
                        onDragStart={() => {
                          dragTask.current = task.id;
                        }}
                        onDragEnd={() => {
                          dragTask.current = null;
                          setDropDay(null);
                        }}
                        onClick={() => selectTask(task.id)}
                      >
                        <em>
                          {fmtTime(task.time!, lang)}
                          {endTime(task.time, task.duration) && ` – ${fmtTime(endTime(task.time, task.duration)!, lang)}`}
                        </em>
                        {task.title}
                      </div>
                    ))}
                    {slotHour === hour ? (
                      <input
                        className="cal-slot-input"
                        autoFocus
                        value={slotTitle}
                        placeholder={slotDuration > 60 ? t('blockHint', { d: fmtDuration(slotDuration, lang) }) : t('newTask')}
                        onChange={(e) => setSlotTitle(e.target.value)}
                        onBlur={() => addAtHour(hour)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addAtHour(hour);
                          if (e.key === 'Escape') {
                            setSlotTitle('');
                            setSlotHour(null);
                          }
                        }}
                      />
                    ) : (
                      <button
                        className="cal-hour-add"
                        onClick={() => openSlot(hour)}
                        aria-label={t('newTask')}
                        type="button"
                      >
                        <Plus size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'year' && (
        <div className="cal-year">
          {months.map(({ month, weeks }) => (
            <section key={month} className="cal-mini">
              <h4>
                {monthName(month, lang)} {cursor.y}
              </h4>
              <div className="cal-mini-grid">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className="cal-mini-dow">
                    {allDayNames(lang, true)[(weekStart + i) % 7].slice(0, 2)}
                  </span>
                ))}
                {weeks.flat().map((key) => {
                  const inMonth = Number(key.slice(5, 7)) === month + 1;
                  const load = dayLoad(byDay, key, isOpen) + (feedByDay.get(key)?.length ?? 0);
                  return (
                    <button
                      key={key}
                      className={cn(
                        'cal-mini-day',
                        !inMonth && 'is-out',
                        key === todayKey() && 'is-today',
                        load > 0 && 'has-load',
                      )}
                      onClick={() => {
                        setSelected(key);
                        setMode('day');
                      }}
                      title={load ? t('nTasks', { n: load }) : undefined}
                      type="button"
                    >
                      {Number(key.slice(-2))}
                      {load > 0 && <i style={{ opacity: Math.min(1, 0.35 + load * 0.2) }} />}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {mode === 'agenda' && (
        <div className="cal-agenda">
          {agendaRows.length === 0 && <p className="cal-empty">{t('agendaEmpty')}</p>}
          {agendaRows.map(({ key, tasks: dayTasksList }) => (
            <section key={key} className="agenda-day">
              <header>
                <button className="agenda-date" onClick={() => { setSelected(key); setMode('day'); }} type="button">
                  <strong>{agendaHead(key)}</strong>
                  <span>{fmtDate(key, lang, false)}</span>
                </button>
                <span className="muted">
                  {t('nTasks', { n: dayTasksList.length + (feedByDay.get(key)?.length ?? 0) })}
                </span>
              </header>
              <div className="agenda-items">
                {dayTasksList.map((task) => (
                  <button
                    key={task.id}
                    className={cn('agenda-item', `p${task.priority}`, task.completed && 'is-done')}
                    onClick={() => selectTask(task.id)}
                    type="button"
                  >
                    <span className="agenda-dot" style={{ ['--dot' as string]: PRIORITY_META[task.priority].color }} />
                    <span className="agenda-title">{task.title}</span>
                    {task.time && <em>{fmtTime(task.time, lang)}</em>}
                    <span className="agenda-list">{projectMap.get(task.projectId)?.name ?? ''}</span>
                  </button>
                ))}
                {(feedByDay.get(key) ?? []).map((event) => (
                  <span key={`${event.uid}-${key}`} className="agenda-item is-feed">
                    <span className="agenda-dot" style={{ ['--dot' as string]: 'var(--muted)' }} />
                    <span className="agenda-title">{event.title}</span>
                    {event.time && <em>{fmtTime(event.time, lang)}</em>}
                    <span className="agenda-list">{t('externalCalendar')}</span>
                  </span>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {mode === 'month' && (
      <div className="day-panel">
        <header>
          <h3>{fmtDayTitle(selected, lang)}</h3>
          <span className="muted">{t('nTasks', { n: selectedTasks.length })}</span>
        </header>
        <div className="day-list">
          {selectedTasks.map((task) => (
            <div key={task.id} className={cn('day-task', task.completed && 'is-done', task.wontDo && 'is-wont')}>
              <button
                className="check sm"
                style={{ ['--check-color' as string]: PRIORITY_META[task.priority].color }}
                onClick={() => toggleTask(task.id)}
                type="button"
              >
                <span />
              </button>
              <button className="day-task-title" onClick={() => selectTask(task.id)} type="button">
                {task.title}
              </button>
              {task.projectId !== 'inbox' && (
                <span className="chip project">
                  <i style={{ background: projectMap.get(task.projectId)?.color }} />
                  {projectMap.get(task.projectId)?.name}
                </span>
              )}
              {task.time && <span className="chip time">{fmtTime(task.time, lang)}</span>}
            </div>
          ))}
          {(feedByDay.get(selected) ?? []).map((event) => (
            <div key={`${event.uid}-${selected}`} className="day-task is-feed">
              <span className="feed-mark" />
              <span className="day-task-title">{event.title}</span>
              {event.location && <span className="chip">{event.location}</span>}
              {event.time && <span className="chip time">{fmtTime(event.time, lang)}</span>}
            </div>
          ))}
          {selectedTasks.length === 0 && !(feedByDay.get(selected) ?? []).length && (
            <p className="muted small">{t('noTasksHere')}</p>
          )}
        </div>
        <div className="day-add">
          <Plus size={14} />
          <input
            value={draft}
            placeholder={t('quickPlaceholder')}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') quickAddForDay();
            }}
          />
        </div>
        <div className="day-nav">
          <button className="btn btn-ghost sm" onClick={() => setSelected(addDays(selected, -1))} type="button">
            {t('prev')}
          </button>
          <button className="btn btn-ghost sm" onClick={() => setSelected(addDays(selected, 1))} type="button">
            {t('next')}
          </button>
        </div>
      </div>
      )}
    </div>
  );
};

const weekLabel = (keys: string[], lang: 'ar' | 'en') => {
  const first = keys[0];
  const last = keys[keys.length - 1];
  const range = `\u2066${Number(first.slice(-2))} – ${Number(last.slice(-2))}\u2069`;
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return `${range} ${monthName(Number(last.slice(5, 7)) - 1, lang)}`;
  }
  return `${range} ${monthName(Number(first.slice(5, 7)) - 1, lang)} – ${monthName(Number(last.slice(5, 7)) - 1, lang)}`;
};


const fmtDayTitle = (key: string, lang: 'ar' | 'en') => {
  const [y, m, d] = key.split('-').map(Number);
  const name = allDayNames(lang, false)[new Date(y, m - 1, d).getDay()];
  return `${name} ${d} ${monthName(m - 1, lang)}`;
};
