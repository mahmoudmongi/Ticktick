import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useStore, useT } from '../store';
import type { Task } from '../types';
import { addDays, allDayNames, fmtTime, monthMatrix, monthName, relativeDay, startOfWeek, todayKey } from '../lib/date';
import { cn, PRIORITY_META } from '../lib/utils';
import { live } from '../lib/select';
import { Segmented } from './ui';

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

  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState<string>(todayKey());
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [dropDay, setDropDay] = useState<string | null>(null);
  const dragTask = useRef<string | null>(null);

  const matrix = useMemo(() => monthMatrix(cursor.y, cursor.m, weekStart), [cursor, weekStart]);
  const projectMap = useMemo(() => new Map(live(projects).map((p) => [p.id, p])), [projects]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of live(tasks)) {
      if (!task.due) continue;
      const list = map.get(task.due) ?? [];
      list.push(task);
      map.set(task.due, list);
    }
    for (const list of map.values()) list.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
    return map;
  }, [tasks]);

  const dayNames = allDayNames(lang, true);
  const orderedDayNames = [...dayNames.slice(weekStart), ...dayNames.slice(0, weekStart)];

  const PrevIcon = lang === 'ar' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'ar' ? ChevronLeft : ChevronRight;

  const shift = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const selectedTasks = byDay.get(selected) ?? [];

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
          ]}
          onChange={setMode}
        />
        <div className="cal-title">
          <h2>
            {mode === 'month' ? (
              <>
                {monthName(cursor.m, lang)} <span>{cursor.y}</span>
              </>
            ) : (
              <span>{weekLabel(weekKeys, lang)}</span>
            )}
          </h2>
          <div className="cal-nav">
            <button
              className="icon-btn"
              onClick={() => (mode === 'week' ? shiftWeek(-1) : shift(-1))}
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
              onClick={() => (mode === 'week' ? shiftWeek(1) : shift(1))}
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
          const open = list.filter((x) => !x.completed);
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
            const list = (byDay.get(key) ?? []).filter((x) => !x.completed);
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

      {mode === 'month' && (
      <div className="day-panel">
        <header>
          <h3>{fmtDayTitle(selected, lang)}</h3>
          <span className="muted">{t('nTasks', { n: selectedTasks.length })}</span>
        </header>
        <div className="day-list">
          {selectedTasks.map((task) => (
            <div key={task.id} className={cn('day-task', task.completed && 'is-done')}>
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
          {selectedTasks.length === 0 && <p className="muted small">{t('noTasksHere')}</p>}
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
