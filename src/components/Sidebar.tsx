import { useMemo, useState } from 'react';
import {
  AlignHorizontalDistributeCenter,
  Ban,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  PanelLeftClose,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Copy,
  Grid2x2,
  Inbox,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Plus,
  Repeat,
  Settings2,
  Sun,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { INBOX, useStore, useT } from '../store';
import { FilterDialog } from './FilterDialog';
import { applyFilter, liveFilters } from '../lib/filters';
import type { SavedFilter } from '../types';
import { cn } from '../lib/utils';
import { PROJECT_COLORS, PROJECT_ICONS } from '../lib/utils';
import { live, tagCounts } from '../lib/select';
import { addDays, todayKey } from '../lib/date';
import { EntityIcon, Modal } from './ui';
import type { View } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onToggleSidebar: () => void;
  onOpenSettings: () => void;
  onOpenSync: () => void;
}

export const Sidebar = ({ open, onClose, onToggleSidebar, onOpenSettings, onOpenSync }: Props) => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const addProject = useStore((s) => s.addProject);
  const updateProject = useStore((s) => s.updateProject);
  const deleteProject = useStore((s) => s.deleteProject);
  const duplicateProject = useStore((s) => s.duplicateProject);
  const toast = useStore((s) => s.toast);
  const googleEmail = useStore((s) => s.googleEmail);
  const syncState = useStore((s) => s.syncState);

  const collapsed = useStore((s) => s.settings.collapsedSections ?? []);
  const updateSettings = useStore((s) => s.updateSettings);
  const isCollapsed = (key: string) => collapsed.includes(key);
  const toggleSection = (key: string) =>
    updateSettings({ collapsedSections: isCollapsed(key) ? collapsed.filter((k) => k !== key) : [...collapsed, key] });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [icon, setIcon] = useState(PROJECT_ICONS[0]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [editingFilter, setEditingFilter] = useState<SavedFilter | null>(null);

  const counts = useMemo(() => {
    const alive = live(tasks).filter((x) => !x.completed && !x.wontDo);
    const t0 = todayKey();
    return {
      inbox: alive.filter((x) => x.projectId === INBOX).length,
      today: alive.filter((x) => !!x.due && x.due <= t0).length,
      next7: alive.filter((x) => !!x.due && x.due >= t0 && x.due <= addDays(t0, 6)).length,
      all: alive.length,
      byProject: (id: string) => alive.filter((x) => x.projectId === id).length,
      notes: live(useStore.getState().notes).length,
      completed: live(tasks).filter((x) => x.completed).length,
      wontDo: live(tasks).filter((x) => x.wontDo).length,
      trash: tasks.filter((x) => x.deletedAt).length,
    };
  }, [tasks]);

  const tags = useMemo(() => tagCounts(tasks), [tasks]);
  const savedFilters = useStore((s) => s.filters);
  const activeFilters = useMemo(() => liveFilters(savedFilters), [savedFilters]);
  const filterCount = (cond: SavedFilter['cond']) => applyFilter(tasks, cond).length;
  const activeProjects = useMemo(
    () => live(projects).sort((a, b) => a.order - b.order),
    [projects],
  );

  const isActive = (type: View['type'], id: string) => view.type === type && view.id === id;

  const go = (next: View) => {
    setView(next);
    onClose();
  };

  const submitProject = () => {
    if (!name.trim()) return;
    const id = addProject(name, color, icon);
    setName('');
    setCreating(false);
    go({ type: 'project', id });
  };

  const navItem = (
    key: string,
    label: string,
    icon: React.ReactNode,
    count: number | undefined,
    active: boolean,
    onClick: () => void,
  ) => (
    <button key={key} className={cn('nav-item', active && 'is-active')} onClick={onClick} type="button">
      <span className="nav-icon">{icon}</span>
      <span className="nav-label">{label}</span>
      {typeof count === 'number' && count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );

  return (
    <aside className={cn('sidebar', open && 'is-open')}>
      <div className="brand">
        <div className="brand-mark" aria-hidden>
          <svg viewBox="0 0 24 24" width="19" height="19">
            <path d="M5 12.5l4.2 4.2L19 6.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="brand-text">
          <div className="brand-name">{t('brand')}</div>
          <div className="brand-sub">{t('brandSub')}</div>
        </div>
        <button
          className="icon-btn sidebar-fold"
          onClick={onToggleSidebar}
          aria-label={t('sidebarCollapse')}
          title={t('sidebarCollapse')}
          type="button"
        >
          <PanelLeftClose size={16} />
        </button>
        <button className="icon-btn sidebar-x" onClick={onClose} aria-label={t('close')} type="button">
          <X size={17} />
        </button>
      </div>

      <nav className="nav-block">
        {navItem('today', t('today'), <Sun size={17} />, counts.today, isActive('smart', 'today'), () =>
          go({ type: 'smart', id: 'today' }),
        )}
        {navItem('next7', t('next7'), <CalendarDays size={17} />, counts.next7, isActive('smart', 'next7'), () =>
          go({ type: 'smart', id: 'next7' }),
        )}
        {navItem('inbox', t('inbox'), <Inbox size={17} />, counts.inbox, isActive('smart', 'inbox'), () =>
          go({ type: 'smart', id: 'inbox' }),
        )}
        {navItem('all', t('all'), <Layers size={17} />, counts.all, isActive('smart', 'all'), () =>
          go({ type: 'smart', id: 'all' }),
        )}
      </nav>

      <div className="nav-block">
        {navItem('calendar', t('calendar'), <CalendarDays size={17} />, undefined, isActive('smart', 'calendar'), () =>
          go({ type: 'smart', id: 'calendar' }),
        )}
        {navItem('board', t('board'), <LayoutGrid size={17} />, undefined, isActive('smart', 'board'), () =>
          go({ type: 'smart', id: 'board' }),
        )}
        {navItem('matrix', t('matrix'), <Grid2x2 size={17} />, undefined, isActive('smart', 'matrix'), () =>
          go({ type: 'smart', id: 'matrix' }),
        )}
        {navItem('focus', t('focus'), <Timer size={17} />, undefined, isActive('smart', 'focus'), () =>
          go({ type: 'smart', id: 'focus' }),
        )}
        {navItem('habits', t('habits'), <Repeat size={17} />, undefined, isActive('smart', 'habits'), () =>
          go({ type: 'smart', id: 'habits' }),
        )}
        {navItem('notes', t('notesTitle'), <NotebookPen size={17} />, counts.notes, isActive('smart', 'notes'), () =>
          go({ type: 'smart', id: 'notes' }),
        )}
        {navItem('countdown', t('cdTitle'), <CalendarClock size={17} />, undefined, isActive('smart', 'countdown'), () =>
          go({ type: 'smart', id: 'countdown' }),
        )}
        {navItem('timeline', t('timeline'), <AlignHorizontalDistributeCenter size={17} />, undefined, isActive('smart', 'timeline'), () =>
          go({ type: 'smart', id: 'timeline' }),
        )}
        {navItem('stats', t('statsTitle'), <BarChart3 size={17} />, undefined, isActive('smart', 'stats'), () =>
          go({ type: 'smart', id: 'stats' }),
        )}
      </div>

      <div className={cn('section', isCollapsed('projects') && 'is-collapsed')}>
        <div className="section-head">
          <button className="section-toggle" type="button" onClick={() => toggleSection('projects')} aria-expanded={!isCollapsed('projects')}>
            {isCollapsed('projects') ? <ChevronLeft size={13} /> : <ChevronDown size={13} />}
            <span>{t('projects')}</span>
            <em>{activeProjects.length}</em>
          </button>
          <button className="icon-btn" onClick={() => setCreating(true)} aria-label={t('addProject')} type="button">
            <Plus size={15} />
          </button>
        </div>
        <div className="section-body">
          {activeProjects.map((p) =>
            renaming === p.id ? (
              <input
                key={p.id}
                className="inline-input"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={() => setRenaming(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (renameValue.trim()) updateProject(p.id, { name: renameValue.trim() });
                    setRenaming(null);
                  }
                  if (e.key === 'Escape') setRenaming(null);
                }}
              />
            ) : (
              <div key={p.id} className={cn('proj-row', isActive('project', p.id) && 'is-active')}>
                <button className="proj-main" onClick={() => go({ type: 'project', id: p.id })} type="button">
                  <span className="proj-dot" style={{ background: p.color }}>
                    <EntityIcon name={p.icon} size={12} />
                  </span>
                  <span className="proj-name">{p.name}</span>
                  {counts.byProject(p.id) > 0 && <span className="nav-count">{counts.byProject(p.id)}</span>}
                </button>
                <button
                  className="proj-more"
                  onClick={() => setMenuFor(menuFor === p.id ? null : p.id)}
                  aria-label="menu"
                  type="button"
                >
                  <MoreHorizontal size={15} />
                </button>
                {menuFor === p.id && (
                  <div className="menu" onMouseLeave={() => setMenuFor(null)}>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameValue(p.name);
                        setRenaming(p.id);
                        setMenuFor(null);
                      }}
                    >
                      <Pencil size={14} /> {t('renameProject')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const created = duplicateProject(p.id);
                        setMenuFor(null);
                        if (created) {
                          go({ type: 'project', id: created });
                          toast(t('duplicatedProjectToast'), { tone: 'success' });
                        }
                      }}
                    >
                      <Copy size={14} /> {t('duplicateProject')}
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        setDeleting(p.id);
                        setMenuFor(null);
                      }}
                    >
                      <Trash2 size={14} /> {t('delete')}
                    </button>
                  </div>
                )}
              </div>
            ),
          )}
          {activeProjects.length === 0 && <p className="side-empty">{t('addProject')}</p>}
        </div>
      </div>

      {tags.length > 0 && (
        <div className={cn('section', isCollapsed('tags') && 'is-collapsed')}>
          <div className="section-head">
            <button className="section-toggle" type="button" onClick={() => toggleSection('tags')} aria-expanded={!isCollapsed('tags')}>
              {isCollapsed('tags') ? <ChevronLeft size={13} /> : <ChevronDown size={13} />}
              <span>{t('tags')}</span>
              <em>{tags.length}</em>
            </button>
            <button className="icon-btn" onClick={() => go({ type: 'smart', id: 'tags' })} aria-label={t('tagsTitle')} type="button">
              <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="section-body tags">
            {tags.map(([tag, count]) => (
              <button
                key={tag}
                className={cn('tag-chip', isActive('tag', tag) && 'is-active')}
                onClick={() => go({ type: 'tag', id: tag })}
                type="button"
              >
                <span>#{tag}</span>
                <em>{count}</em>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={cn('section', isCollapsed('filters') && 'is-collapsed')}>
        <div className="section-head">
          <button className="section-toggle" type="button" onClick={() => toggleSection('filters')} aria-expanded={!isCollapsed('filters')}>
            {isCollapsed('filters') ? <ChevronLeft size={13} /> : <ChevronDown size={13} />}
            <span>{t('filters')}</span>
            <em>{activeFilters.length}</em>
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              setEditingFilter(null);
              setFilterOpen(true);
            }}
            aria-label={t('newFilter')}
            type="button"
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="section-body">
          {activeFilters.map((f) => (
            <div key={f.id} className={cn('proj-row', isActive('filter', f.id) && 'is-active')}>
              <button className="proj-main" onClick={() => go({ type: 'filter', id: f.id })} type="button">
                <span className="proj-dot" style={{ background: f.color }}>
                  <EntityIcon name={f.icon} size={12} />
                </span>
                <span className="proj-name">{f.name}</span>
                {filterCount(f.cond) > 0 && <span className="nav-count">{filterCount(f.cond)}</span>}
              </button>
              <button
                className="proj-more"
                onClick={() => {
                  setEditingFilter(f);
                  setFilterOpen(true);
                }}
                aria-label={t('editFilter')}
                type="button"
              >
                <Pencil size={14} />
              </button>
            </div>
          ))}
          {activeFilters.length === 0 && (
            <button
              className="side-hint"
              onClick={() => {
                setEditingFilter(null);
                setFilterOpen(true);
              }}
              type="button"
            >
              {t('filtersHint')}
            </button>
          )}
        </div>
      </div>

      <div className="sidebar-spacer" />

      <div className="nav-block footer-nav">
        {navItem('completed', t('completed'), <CheckCircle2 size={17} />, counts.completed, isActive('smart', 'completed'), () =>
          go({ type: 'smart', id: 'completed' }),
        )}
        {navItem('wontdo', t('wontDoGroup'), <Ban size={17} />, counts.wontDo, isActive('smart', 'wontdo'), () =>
          go({ type: 'smart', id: 'wontdo' }),
        )}
        {navItem('trash', t('trash') as never, <Trash2 size={17} />, counts.trash, isActive('smart', 'trash'), () =>
          go({ type: 'smart', id: 'trash' }),
        )}
      </div>

      <div className="sidebar-foot">
        <button className="sync-chip" onClick={onOpenSync} type="button">
          <span className={cn('dot', syncState === 'ok' && 'ok', syncState === 'error' && 'err', syncState === 'syncing' && 'pulse')} />
          <span className="sync-text">
            {googleEmail ? googleEmail : t('connectGoogle')}
          </span>
        </button>
        <button className="icon-btn" onClick={onOpenSettings} aria-label={t('settings')} type="button">
          <Settings2 size={17} />
        </button>
      </div>

      <FilterDialog open={filterOpen} editing={editingFilter} onClose={() => setFilterOpen(false)} />

      <Modal open={creating} onClose={() => setCreating(false)} width={440}>
        <h2 className="modal-title">{t('addProject')}</h2>
        <input
          className="input lg"
          autoFocus
          placeholder={t('addProject')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitProject()}
        />
        <div className="swatches">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={cn('swatch', color === c && 'is-active')}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={c}
            />
          ))}
        </div>
        <div className="icon-picker">
          {PROJECT_ICONS.map((i) => (
            <button
              key={i}
              type="button"
              className={cn('icon-opt', icon === i && 'is-active')}
              onClick={() => setIcon(i)}
            >
              <EntityIcon name={i} size={16} />
            </button>
          ))}
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setCreating(false)} type="button">
            {t('cancel')}
          </button>
          <button className="btn btn-primary" onClick={submitProject} type="button">
            {t('add')}
          </button>
        </div>
      </Modal>

      <Modal open={!!deleting} onClose={() => setDeleting(null)} width={420}>
        <h2 className="modal-title">{t('delete')}</h2>
        <p className="modal-text">{t('deletedProjectToast')}</p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setDeleting(null)} type="button">
            {t('cancel')}
          </button>
          <button
            className="btn btn-danger"
            type="button"
            onClick={() => {
              if (deleting) {
                deleteProject(deleting);
                toast(t('deletedProjectToast'), { tone: 'danger' });
              }
              setDeleting(null);
            }}
          >
            {t('delete')}
          </button>
        </div>
      </Modal>
    </aside>
  );
};
