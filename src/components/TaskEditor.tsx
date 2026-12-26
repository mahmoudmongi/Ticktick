import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  CalendarDays,
  Check,
  Clock,
  Flag,
  ListChecks,
  Plus,
  Repeat,
  RotateCw,
  Tag,
  Timer,
  Trash2,
  X,
  Copy,
  ExternalLink,
  Link2,
  FilePlus2,
  MessageSquare,
  Send,
  Cloud,
  Paperclip,
  Download,
} from 'lucide-react';
import { INBOX, useStore, useT } from '../store';
import type { Priority, Recurrence, RepeatUnit } from '../types';
import { live } from '../lib/select';
import { cn, PRIORITY_META, uid } from '../lib/utils';
import { allDayNames, fmtDateLong, fromKey, todayKey } from '../lib/date';
import { commentStamp } from '../lib/relative';
import { REMINDER_CHOICES, reminderLabel as labelFor, taskReminders } from '../lib/reminders';
import { withScheme } from '../lib/links';
import { downloadAttachment, fileSizeText, hasLocalBytes, openAttachment } from '../lib/attachments';
import { History } from 'lucide-react';
import { relativeDay } from '../lib/date';

const REPEATS: Recurrence[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'custom'];

export const TaskEditor = () => {
  const t = useT();
  const id = useStore((s) => s.selectedTaskId);
  const task = useStore((s) => s.tasks.find((x) => x.id === id));
  const projects = useStore((s) => s.projects);
  const lang = useStore((s) => s.settings.lang);
  const updateTask = useStore((s) => s.updateTask);
  const toggleTask = useStore((s) => s.toggleTask);
  const toggleWontDo = useStore((s) => s.toggleWontDo);
  const deleteTask = useStore((s) => s.deleteTask);
  const duplicateTask = useStore((s) => s.duplicateTask);
  const addTemplate = useStore((s) => s.addTemplate);
  const addComment = useStore((s) => s.addComment);
  const deleteComment = useStore((s) => s.deleteComment);
  const attachFile = useStore((s) => s.attachFile);
  const detachFile = useStore((s) => s.detachFile);
  const restoreTask = useStore((s) => s.restoreTask);
  const selectTask = useStore((s) => s.selectTask);
  const toast = useStore((s) => s.toast);

  const [tagInput, setTagInput] = useState('');
  const [subInput, setSubInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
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

  const setReminders = (next: number[]) =>
    patch({ reminders: next, reminder: next.length ? Math.max(...next) : null });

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
        <button
          className={cn('chip', task.wontDo && 'is-active')}
          onClick={() => toggleWontDo(task.id)}
          title={t(task.wontDo ? 'clearWontDo' : 'markWontDo')}
          type="button"
        >
          <Ban size={12} />
          {t('wontDo')}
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
              <CalendarDays size={16} />
            </span>
            <span className="attr-label">{t('startLabel')}</span>
            <div className="attr-control">
              <input
                type="date"
                className="input date"
                value={task.start ?? ''}
                max={task.due ?? undefined}
                onChange={(e) => {
                  const start = e.target.value || null;
                  patch({ start, due: start && task.due && start > task.due ? start : task.due });
                }}
              />
              {task.start && (
                <button className="icon-btn sm" onClick={() => patch({ start: null })} type="button" title={t('clearStart')}>
                  <X size={13} />
                </button>
              )}
              <input
                type="number"
                className="input duration"
                min={0}
                step={5}
                placeholder={t('durationLabel')}
                value={task.duration ?? ''}
                onChange={(e) => patch({ duration: Math.max(0, Number(e.target.value) || 0) })}
              />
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
              {task.recurrence === 'monthly' && (
                <div className="repeat-days">
                  <span>{t('repeatDay')}</span>
                  <input
                    type="number"
                    className="input repeat-day-input"
                    min={1}
                    max={31}
                    value={task.repeatDay ?? fromKey(task.due ?? todayKey()).getDate()}
                    onChange={(e) => {
                      const value = Math.min(31, Math.max(1, Number(e.target.value) || 1));
                      patch({ repeatDay: value });
                    }}
                  />
                </div>
              )}
              {task.recurrence === 'weekly' && (
                <div className="repeat-days">
                  <span>{t('repeatOn')}</span>
                  {allDayNames(lang, true).map((name, day) => {
                    const on = (task.repeatOn ?? []).includes(day);
                    return (
                      <button
                        key={name}
                        type="button"
                        className={cn('day-pill', on && 'is-on')}
                        onClick={() => {
                          const cur = task.repeatOn ?? [];
                          const next = on ? cur.filter((d) => d !== day) : [...cur, day];
                          patch({ repeatOn: next });
                        }}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              )}
              {task.recurrence !== 'none' && (
                <label className="repeat-after">
                  <input
                    type="checkbox"
                    checked={!!task.repeatFromCompletion}
                    onChange={(e) => patch({ repeatFromCompletion: e.target.checked })}
                  />
                  <span>{t('repeatFromCompletion')}</span>
                </label>
              )}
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
            <div className="attr-control reminder-list">
              {taskReminders(task).map((minutes) => (
                <span key={minutes} className="chip is-active">
                  {labelFor(minutes, lang)}
                  <button
                    type="button"
                    className="chip-x"
                    aria-label={t('delete')}
                    onClick={() => setReminders(taskReminders(task).filter((m) => m !== minutes))}
                  >
                    ×
                  </button>
                </span>
              ))}
              <select
                className="input select"
                value=""
                aria-label={t('reminderAdd')}
                onChange={(e) => {
                  if (e.target.value === '') return;
                  setReminders([...taskReminders(task), Number(e.target.value)]);
                }}
              >
                <option value="">{t('reminderAdd')}</option>
                {REMINDER_CHOICES.filter((m) => !taskReminders(task).includes(m)).map((m) => (
                  <option key={m} value={m}>
                    {labelFor(m, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="attr-row">
            <span className="attr-icon">
              <RotateCw size={16} />
            </span>
            <span className="attr-label">{t('repeatReminder')}</span>
            <div className="attr-control">
              <select
                className="input select"
                value={task.reminderRepeat ?? 0}
                aria-label={t('repeatReminder')}
                onChange={(e) => patch({ reminderRepeat: Number(e.target.value) || undefined })}
              >
                <option value={0}>{t('repeatOff')}</option>
                <option value={10}>{t('every10')}</option>
                <option value={30}>{t('every30')}</option>
                <option value={60}>{t('every60')}</option>
              </select>
              {!!task.reminderRepeat && <span className="attr-hint">{t('repeatReminderHint')}</span>}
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
            <Link2 size={14} />
            <span>{t('linksLabel')}</span>
          </div>
          <ul className="link-list">
            {(task.links ?? []).map((link) => (
              <li key={link.id}>
                <input
                  className="link-title"
                  value={link.title}
                  placeholder={t('linkTitle')}
                  onChange={(e) =>
                    patch({ links: (task.links ?? []).map((l) => (l.id === link.id ? { ...l, title: e.target.value } : l)) })
                  }
                />
                <input
                  className="link-url"
                  value={link.url}
                  placeholder={t('linkUrl')}
                  dir="ltr"
                  onChange={(e) =>
                    patch({ links: (task.links ?? []).map((l) => (l.id === link.id ? { ...l, url: e.target.value } : l)) })
                  }
                />
                {link.url.trim() && (
                  <a className="icon-btn sm" href={withScheme(link.url)} target="_blank" rel="noreferrer" title={t('openLink')}>
                    <ExternalLink size={13} />
                  </a>
                )}
                <button
                  className="icon-btn sm danger"
                  type="button"
                  aria-label={t('delete')}
                  onClick={() => patch({ links: (task.links ?? []).filter((l) => l.id !== link.id) })}
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
          <button
            className="btn btn-ghost sm"
            type="button"
            onClick={() => patch({ links: [...(task.links ?? []), { id: uid(), title: '', url: '' }] })}
          >
            <Plus size={13} /> {t('addLink')}
          </button>
        </div>

        <div className="block">
          <div className="block-head">
            <Paperclip size={14} />
            <span>{t('attachmentsLabel')}</span>
            {(task.attachments ?? []).length > 0 && <em className="block-count">{(task.attachments ?? []).length}</em>}
          </div>
          <ul className="file-list">
            {(task.attachments ?? []).map((file) => (
              <li key={file.id}>
                <span className="file-icon">{file.type.startsWith('image/') ? '🖼️' : '📄'}</span>
                <div className="file-meta">
                  <strong title={file.name}>{file.name}</strong>
                  <span>
                    {fileSizeText(file.size)}
                    <i className={file.driveId ? 'file-cloud is-synced' : 'file-cloud'} title={t(file.driveId ? 'fileOnCloud' : 'fileLocalOnly')}>
                      <Cloud size={11} />
                    </i>
                  </span>
                </div>
                <button
                  className="icon-btn sm"
                  type="button"
                  aria-label={t('openFile')}
                  onClick={async () => {
                    if (file.driveId && !(await hasLocalBytes(file.id))) toast(t('fileFetching'), { tone: 'info' });
                    if (!(await openAttachment(file))) {
                      toast(t('fileMissing'), { tone: 'danger' });
                    }
                  }}
                >
                  <ExternalLink size={13} />
                </button>
                <button
                  className="icon-btn sm"
                  type="button"
                  aria-label={t('download')}
                  onClick={async () => {
                    if (file.driveId && !(await hasLocalBytes(file.id))) toast(t('fileFetching'), { tone: 'info' });
                    if (!(await downloadAttachment(file))) toast(t('fileMissing'), { tone: 'danger' });
                  }}
                >
                  <Download size={13} />
                </button>
                <button
                  className="icon-btn sm danger"
                  type="button"
                  aria-label={t('delete')}
                  onClick={() => detachFile(task.id, file.id)}
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
          <input
            ref={fileRef}
            type="file"
            hidden
            multiple
            onChange={async (event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              for (const file of files) {
                const error = await attachFile(task.id, file);
                if (error) toast(t(error), { tone: 'danger' });
              }
            }}
          />
          <button className="btn btn-ghost sm" type="button" onClick={() => fileRef.current?.click()}>
            <Plus size={13} /> {t('addFile')}
          </button>
          <p className="meta-text">{t('attachmentsHint')}</p>
        </div>

        <div className="block">
          <div className="block-head">
            <MessageSquare size={14} />
            <span>{t('commentsLabel')}</span>
            {(task.comments ?? []).length > 0 && <em className="block-count">{(task.comments ?? []).length}</em>}
          </div>
          <ul className="comment-list">
            {(task.comments ?? []).map((comment) => (
              <li key={comment.id}>
                <div className="comment-head">
                  <span className="comment-dot" />
                  <time>{commentStamp(comment.createdAt, lang)}</time>
                  <button
                    className="icon-btn sm danger"
                    type="button"
                    aria-label={t('delete')}
                    onClick={() => deleteComment(task.id, comment.id)}
                  >
                    <X size={11} />
                  </button>
                </div>
                <p>{comment.body}</p>
              </li>
            ))}
          </ul>
          <div className="comment-add">
            <input
              className="input"
              value={commentInput}
              placeholder={t('commentPlaceholder')}
              onChange={(e) => setCommentInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  addComment(task.id, commentInput);
                  setCommentInput('');
                }
              }}
            />
            <button
              className="btn btn-ghost sm"
              type="button"
              disabled={!commentInput.trim()}
              onClick={() => {
                addComment(task.id, commentInput);
                setCommentInput('');
              }}
            >
              <Send size={12} /> {t('commentAdd')}
            </button>
          </div>
        </div>

        <div className="block">
          <div className="block-head">
            <History size={14} />
            <span>{t('historyLabel')}</span>
          </div>
          {(task.history ?? []).length === 0 ? (
            <p className="meta-text">{t('historyEmpty')}</p>
          ) : (
            <ul className="history-list">
              {[...(task.history ?? [])].reverse().map((event, i) => (
                <li key={`${event.at}-${i}`}>
                  <span className="history-kind">{t(`event_${event.kind}` as never)}</span>
                  {event.kind === 'due' && event.value && <em>{relativeDay(event.value, lang)}</em>}
                  {event.kind === 'priority' && event.value && <em>{t(`priority${['None', 'Low', 'Medium', 'High'][Number(event.value)]}` as never)}</em>}
                  {event.kind === 'moved' && event.value && <em>{projects.find((x) => x.id === event.value)?.name ?? ''}</em>}
                  {event.kind === 'tags' && event.value && <em>{event.value}</em>}
                  <time>{commentStamp(event.at, lang)}</time>
                </li>
              ))}
            </ul>
          )}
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
            {task.subtasks.map((sub, index) => (
              <div
                key={sub.id}
                className={cn('subtask', sub.done && 'is-done')}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(index));
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const from = Number(e.dataTransfer.getData('text/plain'));
                  if (Number.isNaN(from) || from === index) return;
                  const next = [...task.subtasks];
                  const [moved] = next.splice(from, 1);
                  next.splice(index, 0, moved);
                  patch({ subtasks: next });
                }}
              >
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
          className="btn btn-ghost sm"
          type="button"
          onClick={() => {
            addTemplate({
              name: task.title.trim().slice(0, 60) || t('templates'),
              title: task.title,
              notes: task.notes,
              priority: task.priority,
              tags: task.tags,
              subtasks: task.subtasks.map((st) => st.title),
              estimate: task.estimate,
              projectId: task.projectId,
              recurrence: task.recurrence,
              links: (task.links ?? []).map((l) => ({ title: l.title, url: l.url })),
            });
            toast(t('templateSaved'), { tone: 'success' });
          }}
        >
          <FilePlus2 size={14} /> {t('saveTemplate')}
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
