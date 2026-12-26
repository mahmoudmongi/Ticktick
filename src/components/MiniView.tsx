import { useMemo } from 'react';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import { useStore, useT } from '../store';
import { fmtDateLong, todayKey } from '../lib/date';
import { PRIORITY_META } from '../lib/utils';
import { isOverdue } from '../lib/select';

/**
 * Compact single-column view meant to be pinned to a home screen as a widget
 * (`?view=mini`): today's tasks, one tap to tick, one tap back to the app.
 */
export const MiniView = ({ onOpen }: { onOpen: () => void }) => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const lang = useStore((s) => s.settings.lang);
  const toggleTask = useStore((s) => s.toggleTask);

  const today = todayKey();
  const { open, done } = useMemo(() => {
    const live = tasks.filter((task) => !task.deletedAt && task.due && task.due <= today);
    return {
      open: live
        .filter((task) => !task.completed && !task.wontDo)
        .sort((a, b) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : (a.time ?? '99') < (b.time ?? '99') ? -1 : 1)),
      done: live.filter((task) => task.completed).length,
    };
  }, [tasks, today]);

  const projectName = (id: string) => projects.find((p) => p.id === id && !p.deletedAt)?.name ?? '';

  return (
    <div className="mini-view">
      <div className="mini-card">
        <header>
          <div>
            <h1>{t('miniTitle')}</h1>
            <p>{fmtDateLong(today, lang)}</p>
          </div>
          <button className="icon-btn sm" onClick={onOpen} aria-label={t('miniOpen')} type="button">
            <ArrowUpRight size={15} />
          </button>
        </header>

        <div className="mini-progress">
          <span>
            {open.length} {t('miniLeft')}
          </span>
          <span className="mini-done">
            <Check size={11} /> {done}
          </span>
        </div>

        {open.length === 0 ? (
          <p className="mini-empty">{t('miniEmpty')}</p>
        ) : (
          <ul className="mini-list">
            {open.map((task) => (
              <li key={task.id}>
                <button
                  className="check"
                  onClick={() => toggleTask(task.id)}
                  aria-label={t('markComplete')}
                  type="button"
                />
                <div>
                  <span className="mini-title">{task.title}</span>
                  <span className="mini-meta">
                    <i style={{ background: PRIORITY_META[task.priority].color }} />
                    {task.time && <span dir="ltr">{task.time}</span>}
                    {task.due !== today && <span>{isOverdue(task) ? t('miniOverdue') : task.due}</span>}
                    {projectName(task.projectId) && <span>{projectName(task.projectId)}</span>}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <button className="btn btn-ghost sm mini-add" onClick={onOpen} type="button">
          <Plus size={13} /> {t('miniOpen')}
        </button>
      </div>
    </div>
  );
};

