import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  Clock,
  Flag,
  ListChecks,
  Plus,
  Repeat,
  Tag,
  Timer,
  Trash2,
  X,
  Copy,
} from 'lucide-react';
import { INBOX, useStore, useT } from '../store';
import type { Priority, Recurrence, RepeatUnit } from '../types';
import { live } from '../lib/select';
import { cn, PRIORITY_META, uid } from '../lib/utils';
import { fmtDateLong, todayKey } from '../lib/date';

const REPEATS: Recurrence[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'custom'];
const REMINDERS: (number | null)[] = [null, 0, 5, 15, 30, 60, 1440];

export const TaskEditor = () => {
  const t = useT();
  const id = useStore((s) => s.selectedTaskId);
  const task = useStore((s) => s.tasks.find((x) => x.id === id));
  const projects = useStore((s) => s.projects);
  const lang = useStore((s) => s.settings.lang);
  const updateTask = useStore((s) => s.updateTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const deleteTask = useStore((s) => s.deleteTask);
  const duplicateTask = useStore((s) => s.duplicateTask);
  const restoreTask = useStore((s) => s.restoreTask);
  const selectTask = useStore((s) => s.selectTask);
  const toast = useStore((s) => s.toast);

  const [tagInput, setTagInput] = useState('');
  const [subInput, setSubInput] = useState('');
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const aliveProjects = useMemo(() => live(projects).sort((a, b) => a.order - b.order), [projects]);

  useEffect(() => {
    setTagInput('');
    setSubInput('');
    if (titleRef.current) {
      titleRef.current.style.height = 'auto';
      titleRef.current.style.height = `${titleRef.current.scrollHeight}px`;
    }
  }, [id]);

  if (!task) return null;
  const patch = (p: Parameters<typeof updateTask>[1]) => updateTask(task.id, p);

  const repeatLabel = (r: Recurrence) =>
    t(
      r === 'none'
        ? 'repeatNone'
        : r === 'daily'
          ? 'repeatDaily'
          : r === 'weekdays'
            ? 'repeatWeekdays'
            : r === 'weekly'
              ? 'repeatWeekly'
              : r === 'monthly'
                ? 'repeatMonthly'
                : r === 'custom'
                  ? 'repeatCustom'
                  : 'repeatYearly',
    );

  const reminderLabel = (r: number | null) =>
    r === null
      ? t('reminderNone')
      : r === 0
        ? t('reminderAtTime')
        : r === 5
          ? t('reminder5')
          : r === 15
            ? t('reminder15')
            : r === 30
              ? t('reminder30')
              : r === 60
                ? t('reminder60')
                : t('reminder1440');

  const addTag = () => {
    const value = tagInput.trim().replace(/^#/, '');
    if (!value) return;
    if (!task.tags.includes(value)) patch({ tags: [...task.tags, value] });
    setTagInput('');
  };

  const addSub = () => {
    if (!subInput.trim()) return;
    patch({ subtasks: [...task.subtasks, { id: uid(), title: subInput.trim(), done: false }] });
    setSubInput('');
  };

  return (
    <aside className="detail">
      <header className="detail-head">
        <button
          className={cn('check lg', task.completed && 'is-done')}
          style={{ ['--check-color' as string]: PRIORITY_META[task.priority].color }}
          onClick={() => toggleTask(task.id)}
          aria-label={task.completed ? t('markIncomplete') : t('markComplete')}
          type="button"
        >
          <Check size={14} strokeWidth={3.2} />
        </button>
        <select
          className="detail-project"
          value={task.projectId}
          onChange={(e) => patch({ projectId: e.target.value })}
          aria-label={t('projectLabel')}
        >
          <option value={INBOX}>{t('inbox')}</option>
          {aliveProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="icon-btn" onClick={() => selectTask(null)} aria-label={t('close')} type="button">
          <X size={18} />
        </button>
      </header>

      <div className="detail-body">
        <textarea
          ref={titleRef}
          className={cn('detail-title', task.completed && 'is-done')}
          rows={1}
          value={task.title}
          placeholder={t('titlePlaceholder')}
          onChange={(e) => {
            patch({ title: e.target.value });
            e.target.style.height = 'auto';
            e.target.style.height = `${e.target.scrollHeight}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
            }
          }}
        />
        <textarea
          className="detail-notes"
          rows={3}
          value={task.notes}
          placeholder={t('notesPlaceholder')}
          onChange={(e) => patch({ notes: e.target.value })}
        />

        <div className="attrs">
          <div className="attr-row">
            <span className="attr-icon">
              <CalendarDays size={16} />
            </span>
            <span className="attr-label">{t('dueLabel')}</span>
            <div className="attr-control">
              <input
                type="date"
                className="input date"
                value={task.due ?? ''}
                onChange={(e) => patch({ due: e.target.value || null })}
              />
              {task.due && (
                <button className="icon-btn sm" onClick={() => patch({ due: null, time: null })} type="button" title={t('clearDue')}>
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="attr-row">
            <span className="attr-icon">
              <Clock size={16} />
            </span>
            <span className="attr-label">{t('timeLabel')}</span>
            <div className="attr-control">
              <input
                type="time"
                className="input time"
                value={task.time ?? ''}
                onChange={(e) => patch({ time: e.target.value || null, due: task.due ?? (e.target.value ? todayKey() : null) })}
              />
              {task.due && <span className="attr-hint">{fmtDateLong(task.due, lang)}</span>}
            </div>
          </div>

          <div className="attr-row">
            <span className="attr-icon">
              <Flag size={16} />
            </span>
            <span className="attr-label">{t('priorityLabel')}</span>
            <div className="attr-control">
              <div className="prio-group">
                {([0, 1, 2, 3] as Priority[]).map((p) => (
                  <button
                    key={p}
                    className={cn('prio', task.priority === p && 'is-active')}
                    style={{ ['--prio' as string]: PRIORITY_META[p].color }}
                    onClick={() => patch({ priority: p })}
                    title={t(PRIORITY_META[p].key)}
                    type="button"
                  >
                    <Flag size={13} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="attr-row">
            <span className="attr-icon">
              <Repeat size={16} />
            </span>
            <span className="attr-label">{t('repeatLabel')}</span>
            <div className="attr-control">
              <select className="input select" value={task.recurrence} onChange={(e) => patch({ recurrence: e.target.value as Recurrence })}>
                {REPEATS.map((r) => (
                  <option key={r} value={r}>
                    {repeatLabel(r)}
                  </option>
                ))}
              </select>
              {task.recurrence === 'custom' && (
                <div className="repeat-custom">
                  <span>{t('repeatEvery')}</span>
                  <input
                    className="input num"
                    type="number"
                    min={1}
                    max={99}
                    value={task.repeatEvery ?? 1}
                    onChange={(e) => patch({ repeatEvery: Math.min(99, Math.max(1, Number(e.target.value) || 1)) })}
                  />
                  <select
                    className="input select"
                    value={task.repeatUnit ?? 'day'}
                    onChange={(e) => patch({ repeatUnit: e.target.value as RepeatUnit })}
                  >
                    <option value="day">{t('repeatDays')}</option>
                    <option value="week">{t('repeatWeeks')}</option>
                    <option value="month">{t('repeatMonths')}</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="attr-row">
            <span className="attr-icon">
              <Bell size={16} />
            </span>
            <span className="attr-label">{t('reminderLabel')}</span>
            <div className="attr-control">
              <select
                className="input select"
                value={task.reminder === null ? 'none' : String(task.reminder)}
                onChange={(e) => patch({ reminder: e.target.value === 'none' ? null : Number(e.target.value) })}
              >
                {REMINDERS.map((r) => (
                  <option key={String(r)} value={r === null ? 'none' : String(r)}>
                    {reminderLabel(r)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="attr-row">
            <span className="attr-icon">
              <Timer size={16} />
            </span>
            <span className="attr-label">{t('estimateLabel')}</span>
            <div className="attr-control">
              <div className="stepper">
                <button onClick={() => patch({ estimate: Math.max(0, task.estimate - 1) })} type="button">
                  −
                </button>
                <span>{task.estimate}</span>
                <button onClick={() => patch({ estimate: Math.min(20, task.estimate + 1) })} type="button">
                  +
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="block">
          <div className="block-head">
            <Tag size={14} />
            <span>{t('tagLabel')}</span>
          </div>
          <div className="tag-editor">
            {task.tags.map((tag) => (
              <span key={tag} className="pill">
                #{tag}
                <button
                  onClick={() => patch({ tags: task.tags.filter((x) => x !== tag) })}
                  type="button"
                  aria-label="remove"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            <input
              className="ghost-input"
              value={tagInput}
              placeholder={t('tagPlaceholder')}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag();
                }
              }}
              onBlur={addTag}
            />
          </div>
        </div>

        <div className="block">
          <div className="block-head">
            <ListChecks size={14} />
            <span>{t('subtasksLabel')}</span>
            {task.subtasks.length > 0 && (
              <em className="block-count">
                {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
              </em>
            )}
          </div>
          <div className="subtasks">
            {task.subtasks.map((sub) => (
              <div key={sub.id} className={cn('subtask', sub.done && 'is-done')}>
                <button
                  className="check sm"
                  onClick={() =>
                    patch({ subtasks: task.subtasks.map((x) => (x.id === sub.id ? { ...x, done: !x.done } : x)) })
                  }
                  type="button"
                >
                  <Check size={9} strokeWidth={3.4} />
                </button>
                <input
                  value={sub.title}
                  onChange={(e) =>
                    patch({ subtasks: task.subtasks.map((x) => (x.id === sub.id ? { ...x, title: e.target.value } : x)) })
                  }
                />
                <button
                  className="icon-btn sm"
                  onClick={() => patch({ subtasks: task.subtasks.filter((x) => x.id !== sub.id) })}
                  type="button"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            <div className="subtask add">
              <Plus size={13} />
              <input
                value={subInput}
                placeholder={t('addSubtask')}
                onChange={(e) => setSubInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSub();
                  }
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <footer className="detail-foot">
        <span className="meta-text">
          {t('createdLabel')} · {new Date(task.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' })}
          {task.completedAt && ` · ${t('completedLabel')}`}
        </span>
        <div className="foot-actions">
        <button
          className="btn btn-ghost sm"
          type="button"
          onClick={() => {
            const id = duplicateTask(task.id);
            if (id) {
              selectTask(id);
              toast(t('duplicatedToast'), { tone: 'success' });
            }
          }}
        >
          <Copy size={14} /> {t('duplicate')}
        </button>
        <button
          className="btn btn-ghost sm danger"
          type="button"
          onClick={() => {
            deleteTask(task.id);
            toast(t('deletedToast'), {
              actionLabel: t('undo'),
              onAction: () => restoreTask(task.id),
              tone: 'danger',
            });
          }}
        >
          <Trash2 size={14} /> {t('delete')}
        </button>
        </div>
      </footer>
    </aside>
  );
};
