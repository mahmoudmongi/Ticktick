import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock, Flag, Plus, Tag } from 'lucide-react';
import { INBOX, useStore, useT } from '../store';
import { live } from '../lib/select';
import { parseInput } from '../lib/nlp';
import { fmtTime, relativeDay } from '../lib/date';
import { cn } from '../lib/utils';

export const QuickAdd = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const view = useStore((s) => s.view);
  const addTask = useStore((s) => s.addTask);
  const toast = useStore((s) => s.toast);
  const [value, setValue] = useState('');
  const [target, setTarget] = useState<string>(INBOX);
  const inputRef = useRef<HTMLInputElement>(null);

  const aliveProjects = useMemo(() => live(projects).sort((a, b) => a.order - b.order), [projects]);

  useEffect(() => {
    if (view.type === 'project') setTarget(view.id);
    else if (view.type === 'smart' && view.id === 'inbox') setTarget(INBOX);
  }, [view]);

  useEffect(() => {
    const focus = (event: Event) => {
      const prefill = (event as CustomEvent<string | undefined>).detail;
      if (typeof prefill === 'string' && prefill.trim()) setValue(prefill.trim());
      inputRef.current?.focus();
    };
    window.addEventListener('maham:quickadd', focus);
    return () => window.removeEventListener('maham:quickadd', focus);
  }, []);

  const parsed = useMemo(() => parseInput(value, aliveProjects), [value, aliveProjects]);
  const hasPreview = value.trim().length > 0 && (parsed.due || parsed.time || parsed.priority > 0 || parsed.tags.length || parsed.recurrence !== 'none');

  const submit = () => {
    const result = parseInput(value, aliveProjects);
    if (!result.title.trim()) return;
    addTask({
      title: result.title,
      due: result.due,
      time: result.time,
      priority: result.priority,
      tags: result.tags,
      recurrence: result.recurrence,
      projectId: result.projectId ?? target,
    });
    setValue('');
    toast(t('addedToast'), { tone: 'success' });
    inputRef.current?.focus();
  };

  const inboxCount = useMemo(() => live(tasks).filter((x) => !x.completed).length, [tasks]);

  return (
    <div className="quick-add">
      <div className="quick-inner">
        <div className="quick-row">
          <span className="quick-plus" aria-hidden>
            <Plus size={16} />
          </span>
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('quickPlaceholder')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
              if (e.key === 'Escape') {
                setValue('');
                (e.target as HTMLInputElement).blur();
              }
            }}
            aria-label={t('newTask')}
          />
          <select
            className="quick-project"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label={t('projectLabel')}
          >
            <option value={INBOX}>{t('inbox')}</option>
            {aliveProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button className={cn('quick-submit', value.trim() && 'is-ready')} onClick={submit} type="button" aria-label={t('add')}>
            {t('add')}
          </button>
        </div>
        {hasPreview && (
          <div className="quick-preview">
            {parsed.due && (
              <span className="chip date">
                <CalendarDays size={11} /> {relativeDay(parsed.due, lang)}
              </span>
            )}
            {parsed.time && (
              <span className="chip time">
                <Clock size={11} /> {fmtTime(parsed.time, lang)}
              </span>
            )}
            {parsed.priority > 0 && (
              <span className={cn('chip', `p${parsed.priority}`)}>
                <Flag size={11} /> {t(parsed.priority === 3 ? 'priorityHigh' : parsed.priority === 2 ? 'priorityMedium' : 'priorityLow')}
              </span>
            )}
            {parsed.tags.map((tag) => (
              <span key={tag} className="chip tag">
                <Tag size={10} /> {tag}
              </span>
            ))}
            {parsed.recurrence !== 'none' && <span className="chip subtle">↻</span>}
          </div>
        )}
        {!value && <p className="quick-hint">{inboxCount > 0 ? t('quickHint') : t('noTasksHint')}</p>}
      </div>
    </div>
  );
};
