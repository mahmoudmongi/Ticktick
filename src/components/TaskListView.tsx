import { useMemo, useRef, useState } from 'react';
import { ArrowDownUp, Sparkles, Trash2 } from 'lucide-react';
import { useStore, useT } from '../store';
import type { Settings, View } from '../types';
import { groupTasks, live, selectViewTasks } from '../lib/select';
import { cn } from '../lib/utils';
import { TaskRow } from './TaskRow';
import { todayKey } from '../lib/date';

const SORTS: Settings['sort'][] = ['manual', 'due', 'priority', 'created'];

export const TaskListView = ({ view, query }: { view: View; query: string }) => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const sort = useStore((s) => s.settings.sort);
  const updateSettings = useStore((s) => s.updateSettings);
  const selectTask = useStore((s) => s.selectTask);
  const reorderTasks = useStore((s) => s.reorderTasks);
  const clearCompleted = useStore((s) => s.clearCompleted);
  const emptyTrash = useStore((s) => s.emptyTrash);
  const dragId = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const base = selectViewTasks(tasks, view);
    if (!query.trim()) return base;
    const q = query.trim().toLowerCase();
    return base.filter((task) => task.title.toLowerCase().includes(q) || task.notes.toLowerCase().includes(q));
  }, [tasks, view, query]);

  const groups = useMemo(() => groupTasks(filtered, view, useStore.getState().settings.lang, sort), [filtered, view, sort]);
  const aliveProjects = live(projects);
  const projectMap = useMemo(() => new Map(aliveProjects.map((p) => [p.id, p])), [aliveProjects]);
  const showProject = view.type === 'tag' || (view.type === 'smart' && (view.id === 'all' || view.id === 'today' || view.id === 'next7'));

  const isCompleted = view.type === 'smart' && view.id === 'completed';
  const isTrash = view.type === 'smart' && view.id === 'trash';

  const stats = useMemo(() => {
    if (!(view.type === 'smart' && view.id === 'today')) return null;
    const todays = live(tasks).filter((task) => task.due === todayKey());
    const done = todays.filter((task) => task.completed).length;
    return { total: todays.length, done };
  }, [tasks, view]);

  return (
    <div className="task-list-wrap">
      {(stats || isCompleted || isTrash) && (
        <div className="list-toolbar">
          {stats && (
            <div className="day-progress">
              <div className="day-progress-text">
                <strong>
                  {stats.done}/{stats.total}
                </strong>
                <span>{t('progressLabel')}</span>
              </div>
              <div className="bar">
                <i style={{ width: `${stats.total ? (stats.done / stats.total) * 100 : 0}%` }} />
              </div>
            </div>
          )}
          {isCompleted && filtered.length > 0 && (
            <button className="btn btn-ghost sm" onClick={clearCompleted} type="button">
              <Trash2 size={14} /> {t('clearCompleted')}
            </button>
          )}
          {isTrash && filtered.length > 0 && (
            <button className="btn btn-ghost sm danger" onClick={emptyTrash} type="button">
              <Trash2 size={14} /> {t('clearCompleted')}
            </button>
          )}
        </div>
      )}

      {filtered.length > 0 && (
        <div className="list-sort">
          <ArrowDownUp size={13} />
          <select
            value={sort}
            onChange={(e) => updateSettings({ sort: e.target.value as Settings['sort'] })}
            aria-label={t('filter')}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(s === 'manual' ? 'sortManual' : s === 'due' ? 'sortDue' : s === 'priority' ? 'sortPriority' : 'sortCreated')}
              </option>
            ))}
          </select>
        </div>
      )}

      {filtered.length === 0 && (
        <div className="empty">
          <div className="empty-art" aria-hidden>
            <Sparkles size={26} />
          </div>
          <h3>{t('noTasksHere')}</h3>
          <p>{t('noTasksHint')}</p>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.id} className="group">
          {group.label && (
            <header className="group-head">
              <span className={cn('group-label', group.tone === 'danger' && 'danger', group.tone === 'muted' && 'muted')}>
                {group.label}
              </span>
              <span className="group-count">{group.tasks.length}</span>
              <span className="group-line" />
            </header>
          )}
          <div className="rows">
            {group.tasks.map((task, i) => (
              <div
                key={task.id}
                className={cn('drop-wrap', dragOver === task.id && 'is-over')}
                onDragOver={(e) => {
                  if (dragId.current) {
                    e.preventDefault();
                    setDragOver(task.id);
                  }
                }}
                onDragLeave={() => setDragOver((cur) => (cur === task.id ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  const src = dragId.current;
                  if (src && src !== task.id) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    reorderTasks(src, task.id, e.clientY <= rect.top + rect.height / 2);
                  }
                  dragId.current = null;
                  setDragOver(null);
                }}
              >
                <TaskRow
                  task={task}
                  project={projectMap.get(task.projectId)}
                  showProject={showProject}
                  index={i}
                  trashMode={isTrash}
                  onOpen={() => selectTask(task.id)}
                  onDragStart={() => {
                    dragId.current = task.id;
                  }}
                />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
