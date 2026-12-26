import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Columns3, CheckSquare, FilePlus2, Layers, Plus, Rows3, Sparkles, Trash2, X } from 'lucide-react';
import { useStore, useT } from '../store';
import type { Priority, Settings, View } from '../types';
import { groupTasks, live, selectViewCompleted, selectViewTasks } from '../lib/select';
import { applyFilter } from '../lib/filters';
import { TemplateDialog } from './TemplateDialog';
import { isTyping } from '../lib/utils';
import { cn, PRIORITY_META } from '../lib/utils';
import { TaskRow } from './TaskRow';
import { ColumnBoard } from './ColumnBoard';
import { addDays, todayKey } from '../lib/date';
import { parseInput } from '../lib/nlp';
import { INBOX } from '../lib/constants';

const SORT_LABELS = {
  manual: 'sortManual',
  due: 'sortDue',
  priority: 'sortPriority',
  title: 'sortTitle',
  created: 'sortCreated',
} as const;
const GROUP_LABELS = {
  none: 'groupNone',
  due: 'groupDue',
  priority: 'groupPriority',
  project: 'groupProject',
  tag: 'groupTag',
} as const;
const PRIORITIES: Priority[] = [3, 2, 1, 0];

export const TaskListView = ({ view, query }: { view: View; query: string }) => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const sort = useStore((s) => s.settings.sort);
  const group = useStore((s) => s.settings.group ?? 'none');
  const layout = useStore((s) => s.settings.layout ?? 'columns');
  const showCompleted = !!useStore((s) => s.settings.showCompleted);
  const updateSettings = useStore((s) => s.updateSettings);
  const selectTask = useStore((s) => s.selectTask);
  const reorderTasks = useStore((s) => s.reorderTasks);
  const toggleTask = useStore((s) => s.toggleTask);
  const clearCompleted = useStore((s) => s.clearCompleted);
  const emptyTrash = useStore((s) => s.emptyTrash);
  const bulkComplete = useStore((s) => s.bulkComplete);
  const bulkDelete = useStore((s) => s.bulkDelete);
  const bulkUpdate = useStore((s) => s.bulkUpdate);
  const toast = useStore((s) => s.toast);
  const dragId = useRef<string | null>(null);
  const anchor = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const savedFilters = useStore((s) => s.filters);
  const activeFilter = view.type === 'filter' ? savedFilters.find((f) => f.id === view.id && !f.deletedAt) : undefined;

  const filtered = useMemo(() => {
    const base = activeFilter ? applyFilter(tasks, activeFilter.cond) : selectViewTasks(tasks, view);
    if (showCompleted && view.type !== 'filter') base.push(...selectViewCompleted(tasks, view));
    if (!query.trim()) return base;
    const q = query.trim().toLowerCase();
    return base.filter((task) => task.title.toLowerCase().includes(q) || task.notes.toLowerCase().includes(q));
  }, [tasks, view, query, activeFilter, showCompleted]);

  const groups = useMemo(
    () => groupTasks(filtered, view, useStore.getState().settings.lang, sort, group, projects),
    [filtered, view, sort, group, projects],
  );
  const flat = useMemo(() => groups.flatMap((g) => g.tasks), [groups]);
  const [focusIdx, setFocusIdx] = useState(-1);
  const aliveProjects = useMemo(() => live(projects), [projects]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const addTask = useStore((s) => s.addTask);
  const lang = useStore((s) => s.settings.lang);
  const parsedDraft = useMemo(() => parseInput(draft, aliveProjects), [draft, aliveProjects]);
  const defaultProject = view.type === 'project' ? view.id : INBOX;
  const submitDraft = (keepOpen: boolean) => {
    const result = parseInput(draft, aliveProjects);
    if (!result.title.trim()) {
      setAdding(keepOpen);
      setDraft('');
      return;
    }
    addTask({
      title: result.title,
      due: result.due ?? (view.type === 'smart' && view.id === 'today' ? todayKey() : null),
      time: result.time,
      priority: result.priority,
      tags: result.tags,
      recurrence: result.recurrence,
      projectId: result.projectId ?? defaultProject,
    });
    setDraft('');
  };
  const fold = (id: string) =>
    setFolded((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [tplOpen, setTplOpen] = useState(false);
  const toggleExpand = (id: string) =>
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const focusId = focusIdx >= 0 ? flat[focusIdx]?.id : undefined;

  useEffect(() => {
    setFocusIdx((cur) => (cur >= flat.length ? flat.length - 1 : cur));
  }, [flat.length]);

  useEffect(() => {
    if (!focusId) return;
    document.querySelector<HTMLElement>(`[data-task-row="${focusId}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [focusId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (useStore.getState().selectedTaskId || !flat.length) return;
      const current = focusIdx >= 0 ? flat[focusIdx] : undefined;
      const move = (delta: number) => {
        e.preventDefault();
        setFocusIdx((cur) => {
          const next = cur < 0 ? (delta > 0 ? 0 : flat.length - 1) : cur + delta;
          return Math.max(0, Math.min(flat.length - 1, next));
        });
      };
      switch (e.key) {
        case 'ArrowDown':
        case 'j':
          move(1);
          break;
        case 'ArrowUp':
        case 'k':
          move(-1);
          break;
        case 'Home':
          e.preventDefault();
          setFocusIdx(0);
          break;
        case 'End':
          e.preventDefault();
          setFocusIdx(flat.length - 1);
          break;
        case 'Enter':
          if (current) {
            e.preventDefault();
            selectTask(current.id);
          }
          break;
        case ' ':
          if (current) {
            e.preventDefault();
            if (selectMode) toggle(current.id, focusIdx, e.shiftKey);
            else toggleTask(current.id);
          }
          break;
        case 'Escape':
          setFocusIdx(-1);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flat, focusIdx, selectMode, selectTask, toggleTask]);
  const projectMap = useMemo(() => new Map(aliveProjects.map((p) => [p.id, p])), [aliveProjects]);
  const showProject =
    view.type === 'tag' ||
    view.type === 'filter' ||
    (view.type === 'smart' && (view.id === 'all' || view.id === 'today' || view.id === 'next7'));

  const canColumns = view.type === 'smart' && ['inbox', 'today', 'next7', 'all'].includes(view.id);
  const columnMode = canColumns && layout === 'columns';
  const isCompleted = view.type === 'smart' && view.id === 'completed';
  const isTrash = view.type === 'smart' && view.id === 'trash';

  const stats = useMemo(() => {
    if (!(view.type === 'smart' && view.id === 'today')) return null;
    const todays = live(tasks).filter((task) => task.due === todayKey());
    return { total: todays.length, done: todays.filter((task) => task.completed).length };
  }, [tasks, view]);

  const ids = useMemo(() => [...selected], [selected]);

  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
    anchor.current = null;
  };

  const toggle = (id: string, index: number, shift: boolean) => {
    setSelected((cur) => {
      const next = new Set(cur);
      if (shift && anchor.current != null) {
        const [from, to] = [Math.min(anchor.current, index), Math.max(anchor.current, index)];
        for (const task of flat.slice(from, to + 1)) next.add(task.id);
        return next;
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      anchor.current = index;
      return next;
    });
  };

  const bulkDeleteSelected = () => {
    bulkDelete(ids);
    toast(t('bulkDeleted', { n: ids.length }), {
      actionLabel: t('undo'),
      onAction: () => bulkUpdate(ids, { deletedAt: null }),
      tone: 'danger',
    });
    exitSelect();
  };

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
            {(Object.keys(SORT_LABELS) as Settings['sort'][]).map((s) => (
              <option key={s} value={s}>
                {t(SORT_LABELS[s])}
              </option>
            ))}
          </select>
          {!columnMode && (
            <>
              <Layers size={13} />
              <select
                value={group}
                onChange={(e) => updateSettings({ group: e.target.value as Settings['group'] })}
                aria-label={t('groupBy')}
              >
                {(Object.keys(GROUP_LABELS) as Settings['group'][]).map((g) => (
                  <option key={g} value={g}>
                    {t(GROUP_LABELS[g])}
                  </option>
                ))}
              </select>
            </>
          )}
          <button
            className={cn('icon-btn', showCompleted && 'is-active')}
            onClick={() => updateSettings({ showCompleted: !showCompleted })}
            title={t(showCompleted ? 'hideCompleted' : 'showCompleted')}
            aria-label={t(showCompleted ? 'hideCompleted' : 'showCompleted')}
            type="button"
          >
            <CheckCircle2 size={15} />
          </button>
          {canColumns && (
            <button
              className={cn('icon-btn', columnMode && 'is-active')}
              onClick={() => updateSettings({ layout: columnMode ? 'rows' : 'columns' })}
              title={t(columnMode ? 'layoutRows' : 'layoutColumns')}
              aria-label={t(columnMode ? 'layoutRows' : 'layoutColumns')}
              type="button"
            >
              {columnMode ? <Rows3 size={15} /> : <Columns3 size={15} />}
            </button>
          )}
          <button
            className="icon-btn"
            onClick={() => setTplOpen(true)}
            title={t('templates')}
            aria-label={t('templates')}
            type="button"
          >
            <FilePlus2 size={15} />
          </button>
          <button
            className={cn('icon-btn', selectMode && 'is-active')}
            onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
            title={t('selectMode')}
            aria-label={t('selectMode')}
            type="button"
          >
            <CheckSquare size={15} />
          </button>
        </div>
      )}

      {filtered.length === 0 && !columnMode && (
        <div className="empty">
          <div className="empty-art" aria-hidden>
            <Sparkles size={26} />
          </div>
          <h3>{t('noTasksHere')}</h3>
          <p>{t('noTasksHint')}</p>
        </div>
      )}

      {columnMode && <ColumnBoard view={view} tasks={filtered} />}

      {!columnMode && !isTrash && (
        <div className={cn('add-inline', adding && 'is-open')}>
          {adding ? (
            <>
              <Plus size={16} className="add-inline-icon" aria-hidden />
              <input
                autoFocus
                value={draft}
                placeholder={t('quickPlaceholder')}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitDraft(true);
                  if (e.key === 'Escape') {
                    setDraft('');
                    setAdding(false);
                  }
                }}
                onBlur={() => {
                  if (!draft.trim()) setAdding(false);
                }}
              />
              {draft.trim() && (
                <button className="btn btn-primary sm" type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => submitDraft(true)}>
                  {t('add')}
                </button>
              )}
              <button className="icon-btn sm" type="button" aria-label={t('cancel')} onMouseDown={(e) => e.preventDefault()} onClick={() => { setDraft(''); setAdding(false); }}>
                <X size={14} />
              </button>
            </>
          ) : (
            <button className="add-inline-trigger" type="button" onClick={() => setAdding(true)}>
              <Plus size={15} /> {t('addTaskInline')}
            </button>
          )}
          {adding && draft.trim() && (parsedDraft.due || parsedDraft.time || parsedDraft.priority > 0 || parsedDraft.tags.length > 0) && (
            <span className="add-inline-preview">
              {parsedDraft.due && <span>{parsedDraft.due}</span>}
              {parsedDraft.time && <span>{parsedDraft.time}</span>}
              {parsedDraft.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </span>
          )}
        </div>
      )}

      {!columnMode && groups.map((grp) => (
        <section key={grp.id} className="group">
          {grp.label && (
            <button
              className="group-head"
              type="button"
              onClick={() => fold(grp.id)}
              aria-expanded={!folded.has(grp.id)}
            >
              {lang === 'ar' ? (
                folded.has(grp.id) ? <ChevronLeft size={14} className="group-caret" /> : <ChevronDown size={14} className="group-caret" />
              ) : folded.has(grp.id) ? (
                <ChevronRight size={14} className="group-caret" />
              ) : (
                <ChevronDown size={14} className="group-caret" />
              )}
              <span className={cn('group-label', grp.tone === 'danger' && 'danger', grp.tone === 'muted' && 'muted')}>
                {grp.label}
              </span>
              <span className="group-count">{grp.tasks.length}</span>
              <span className="group-line" />
            </button>
          )}
          <div className={cn('rows', folded.has(grp.id) && 'is-folded')}>
            {grp.tasks.map((task, i) => (
              <div
                key={task.id}
                data-task-row={task.id}
                className={cn('drop-wrap', dragOver === task.id && 'is-over', focusId === task.id && 'is-focused')}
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
                  selectMode={selectMode}
                  selected={selected.has(task.id)}
                  expanded={expanded.has(task.id)}
                  onToggleExpand={() => toggleExpand(task.id)}
                  onSelect={(shift) => toggle(task.id, flat.indexOf(task), shift)}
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

      <TemplateDialog open={tplOpen} onClose={() => setTplOpen(false)} />

      {selectMode && (
        <div className="bulk-bar">
          <span className="bulk-count">{t('nSelected', { n: selected.size })}</span>
          <div className="bulk-actions">
            <button
              className="btn btn-ghost sm"
              disabled={!selected.size}
              onClick={() => {
                bulkComplete(ids, true);
                exitSelect();
              }}
              type="button"
            >
              {t('bulkComplete')}
            </button>
            <button
              className="btn btn-ghost sm"
              disabled={!selected.size}
              onClick={() => {
                bulkComplete(ids, false);
                exitSelect();
              }}
              type="button"
            >
              {t('bulkUncomplete')}
            </button>
            {PRIORITIES.map((p) => (
              <button
                key={p}
                className="icon-btn"
                disabled={!selected.size}
                title={t(p === 3 ? 'priorityHigh' : p === 2 ? 'priorityMedium' : p === 1 ? 'priorityLow' : 'priorityNone')}
                onClick={() => {
                  bulkUpdate(ids, { priority: p });
                  toast(t('bulkPriorityToast'), { tone: 'success' });
                  exitSelect();
                }}
                type="button"
              >
                <span className="priority-dot" style={{ background: PRIORITY_META[p].color }} />
              </button>
            ))}
            <select
              className="bulk-move"
              value=""
              disabled={!selected.size}
              onChange={(e) => {
                if (!e.target.value) return;
                const due =
                  e.target.value === 'today'
                    ? todayKey()
                    : e.target.value === 'tomorrow'
                      ? addDays(todayKey(), 1)
                      : e.target.value === 'week'
                        ? addDays(todayKey(), 7)
                        : null;
                bulkUpdate(ids, { due });
                toast(t('bulkDueToast'), { tone: 'success' });
                exitSelect();
              }}
              aria-label={t('bulkDue')}
            >
              <option value="">{t('bulkDue')}</option>
              <option value="today">{t('bulkDueToday')}</option>
              <option value="tomorrow">{t('bulkDueTomorrow')}</option>
              <option value="week">{t('bulkDueWeek')}</option>
              <option value="clear">{t('bulkDueClear')}</option>
            </select>
            <select
              className="bulk-move"
              value=""
              disabled={!selected.size}
              onChange={(e) => {
                if (!e.target.value) return;
                bulkUpdate(ids, { projectId: e.target.value });
                toast(t('bulkMovedToast'), { tone: 'success' });
                exitSelect();
              }}
              aria-label={t('bulkMove')}
            >
              <option value="">{t('bulkMove')}</option>
              {aliveProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button className="btn btn-ghost sm danger" disabled={!selected.size} onClick={bulkDeleteSelected} type="button">
              <Trash2 size={14} /> {t('delete')}
            </button>
            <button
              className="btn btn-ghost sm"
              onClick={() => setSelected(new Set(flat.map((x) => x.id)))}
              type="button"
            >
              {t('selectAll')}
            </button>
            <button className="icon-btn" onClick={exitSelect} aria-label={t('cancel')} type="button">
              <X size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
