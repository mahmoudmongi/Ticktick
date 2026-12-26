import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  Check,
  CornerUpLeft,
  Copy,
  Flag,
  FolderInput,
  Pin,
  PinOff,
  Trash2,
  Pencil,
} from 'lucide-react';
import { useStore, useT } from '../store';
import type { Priority } from '../types';
import { addDays, relativeDay, todayKey } from '../lib/date';
import { cn, PRIORITY_META } from '../lib/utils';

interface MenuState {
  taskId: string | null;
  x: number;
  y: number;
  open: (id: string, x: number, y: number) => void;
  close: () => void;
}

export const useTaskMenu = create<MenuState>((set) => ({
  taskId: null,
  x: 0,
  y: 0,
  open: (taskId, x, y) => set({ taskId, x, y }),
  close: () => set({ taskId: null }),
}));

export const openTaskMenu = (taskId: string, x: number, y: number) => useTaskMenu.getState().open(taskId, x, y);

/** Right-click on desktop, press-and-hold on touch: both land here. */
let pressTimer: number | null = null;
let pressOrigin = { x: 0, y: 0 };

const stopPress = () => {
  if (pressTimer !== null) {
    window.clearTimeout(pressTimer);
    pressTimer = null;
  }
};

export const taskMenuHandlers = (taskId: string) => ({
  onContextMenu: (e: { preventDefault: () => void; clientX: number; clientY: number }) => {
    e.preventDefault();
    stopPress();
    openTaskMenu(taskId, e.clientX, e.clientY);
  },
  onTouchStart: (e: { touches: ArrayLike<{ clientX: number; clientY: number }> }) => {
    const touch = e.touches[0];
    if (!touch) return;
    pressOrigin = { x: touch.clientX, y: touch.clientY };
    stopPress();
    pressTimer = window.setTimeout(() => {
      pressTimer = null;
      openTaskMenu(taskId, pressOrigin.x, pressOrigin.y);
    }, 450);
  },
  onTouchMove: (e: { touches: ArrayLike<{ clientX: number; clientY: number }> }) => {
    const touch = e.touches[0];
    if (!touch || pressTimer === null) return;
    if (Math.abs(touch.clientX - pressOrigin.x) > 10 || Math.abs(touch.clientY - pressOrigin.y) > 10) stopPress();
  },
  onTouchEnd: stopPress,
  onTouchCancel: stopPress,
});

const PRIORITIES: Priority[] = [3, 2, 1, 0];
const SNOOZE = [
  { days: 0, key: 'today' },
  { days: 1, key: 'tomorrow' },
  { days: 2, key: 'dayAfter' },
  { days: 7, key: 'nextWeek' },
] as const;

export const TaskMenu = () => {
  const t = useT();
  const taskId = useTaskMenu((s) => s.taskId);
  const x = useTaskMenu((s) => s.x);
  const y = useTaskMenu((s) => s.y);
  const close = useTaskMenu((s) => s.close);
  const current = useStore((s) => (taskId ? s.tasks.find((item) => item.id === taskId) : undefined));
  const projects = useStore((s) => s.projects);
  const lang = useStore((s) => s.settings.lang);
  const updateTask = useStore((s) => s.updateTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const togglePin = useStore((s) => s.togglePin);
  const toggleWontDo = useStore((s) => s.toggleWontDo);
  const moveTaskToProject = useStore((s) => s.moveTaskToProject);
  const duplicateTask = useStore((s) => s.duplicateTask);
  const deleteTask = useStore((s) => s.deleteTask);
  const selectTask = useStore((s) => s.selectTask);
  const toast = useStore((s) => s.toast);
  const [view, setView] = useState<'main' | 'move'>('main');
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  const today = todayKey();

  useEffect(() => {
    if (!taskId) return;
    setView('main');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [taskId, close]);

  useLayoutEffect(() => {
    if (!taskId || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    const pad = 8;
    setPos({
      left: Math.min(Math.max(pad, x), window.innerWidth - rect.width - pad),
      top: Math.min(Math.max(pad, y), window.innerHeight - rect.height - pad),
    });
  }, [taskId, x, y, view]);

  if (!taskId || !current) return null;

  const act = (fn: () => void) => () => {
    fn();
    close();
  };

  const snooze = (days: number) =>
    act(() => {
      const due = addDays(today, days);
      updateTask(current.id, { due });
      toast(t('rescheduledToast', { day: relativeDay(due, lang) }), { tone: 'success' });
    });

  const openProjects = projects.filter((p) => !p.deletedAt && p.id !== current.projectId);

  return (
    <div
      ref={box}
      className="task-menu"
      style={{ left: pos.left, top: pos.top }}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {view === 'main' ? (
        <>
          <div className="tm-head">{current.title}</div>
          <button className="tm-item" onClick={act(() => toggleTask(current.id))} type="button">
            <Check size={15} />
            {current.completed ? t('menuReopen') : t('menuComplete')}
          </button>
          <button className="tm-item" onClick={act(() => selectTask(current.id))} type="button">
            <Pencil size={15} />
            {t('menuOpen')}
          </button>

          <div className="tm-label">{t('priority')}</div>
          <div className="tm-row">
            {PRIORITIES.map((p) => (
              <button
                key={p}
                className={cn('tm-flag', current.priority === p && 'is-on')}
                style={{ ['--flag' as string]: PRIORITY_META[p].color }}
                onClick={act(() => updateTask(current.id, { priority: p }))}
                title={t(PRIORITY_META[p].key as never)}
                type="button"
              >
                <Flag size={14} />
              </button>
            ))}
          </div>

          <div className="tm-label">{t('menuMoveTo')}</div>
          {SNOOZE.map((s) => (
            <button key={s.key} className="tm-item" onClick={snooze(s.days)} type="button">
              <CalendarClock size={15} />
              {t(`menuSnooze_${s.key}` as never)}
            </button>
          ))}
          {current.due && (
            <button className="tm-item" onClick={act(() => updateTask(current.id, { due: null }))} type="button">
              <CornerUpLeft size={15} />
              {t('menuClearDate')}
            </button>
          )}

          <button className="tm-item" onClick={() => setView('move')} type="button">
            <FolderInput size={15} />
            {t('menuMoveList')}
            <span className="tm-arrow">{lang === 'ar' ? <ArrowLeft size={13} /> : <ArrowLeft size={13} />}</span>
          </button>
          <button className="tm-item" onClick={act(() => togglePin(current.id))} type="button">
            {current.pinned ? <PinOff size={15} /> : <Pin size={15} />}
            {current.pinned ? t('unpinTask') : t('pinTask')}
          </button>
          <button className="tm-item" onClick={act(() => toggleWontDo(current.id))} type="button">
            <Ban size={15} />
            {current.wontDo ? t('menuBringBack') : t('wontDo')}
          </button>
          <button className="tm-item" onClick={act(() => duplicateTask(current.id))} type="button">
            <Copy size={15} />
            {t('duplicate')}
          </button>
          <button className="tm-item danger" onClick={act(() => deleteTask(current.id))} type="button">
            <Trash2 size={15} />
            {t('delete')}
          </button>
        </>
      ) : (
        <>
          <button className="tm-item tm-back" onClick={() => setView('main')} type="button">
            <ArrowLeft size={15} />
            {t('menuMoveList')}
          </button>
          <div className="tm-scroll">
            {openProjects.length === 0 && <div className="tm-empty">{t('menuNoOtherLists')}</div>}
            {openProjects.map((p) => (
              <button
                key={p.id}
                className="tm-item"
                onClick={act(() => {
                  moveTaskToProject(current.id, p.id);
                  toast(t('movedToList', { name: p.name }), { tone: 'success' });
                })}
                type="button"
              >
                <i className="tm-dot" style={{ background: p.color }} />
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
