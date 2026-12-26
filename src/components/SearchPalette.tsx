import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { useStore, useT } from '../store';
import { live } from '../lib/select';
import { cn } from '../lib/utils';
import { EntityIcon } from './ui';
import { relativeDay } from '../lib/date';
import { matchesQuery, parseQuery, queryChips } from '../lib/search';

interface Item {
  kind: 'task' | 'project';
  id: string;
  label: string;
  sub?: string;
  color?: string;
  icon?: string;
}

export const SearchPalette = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const selectTask = useStore((s) => s.selectTask);
  const setView = useStore((s) => s.setView);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ('');
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const parsed = useMemo(() => parseQuery(q), [q]);
  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const items = useMemo<Item[]>(() => {
    const query = parsed.text.trim().toLowerCase();
    const aliveProjects = live(projects);
    const projectItems: Item[] = aliveProjects
      .filter((p) => !query || p.name.toLowerCase().includes(query))
      .slice(0, 4)
      .map((p) => ({ kind: 'project', id: p.id, label: p.name, sub: t('projectsGroup'), color: p.color, icon: p.icon }));
    const taskItems: Item[] = live(tasks)
      .filter((x) => matchesQuery(x, parsed, { projectName: projectNames.get(x.projectId) }))
      .slice(0, 8)
      .map((x) => ({
        kind: 'task',
        id: x.id,
        label: x.title,
        sub: x.due ? relativeDay(x.due, lang) : t('noDue'),
      }));
    return [...taskItems, ...projectItems];
  }, [parsed, tasks, projects, projectNames, lang, t]);

  useEffect(() => {
    setIdx(0);
  }, [q]);

  if (!open) return null;

  const choose = (item: Item) => {
    if (item.kind === 'task') selectTask(item.id);
    else setView({ type: 'project', id: item.id });
    onClose();
  };

  return (
    <div className="palette-root">
      <div className="scrim" onClick={onClose} />
      <div className="palette" role="dialog" aria-modal="true">
        <div className="palette-input">
          <Search size={18} />
          <input
            ref={inputRef}
            value={q}
            placeholder={t('searchPlaceholder')}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIdx((i) => Math.min(items.length - 1, i + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIdx((i) => Math.max(0, i - 1));
              }
              if (e.key === 'Enter' && items[idx]) choose(items[idx]);
              if (e.key === 'Escape') onClose();
            }}
          />
          <kbd className="kbd">ESC</kbd>
        </div>
        {parsed.advanced && (
          <div className="palette-chips">
            {queryChips(parsed).map((chip) => (
              <span key={chip} className="palette-chip">
                {chip}
              </span>
            ))}
          </div>
        )}
        <div className="palette-list">
          {items.map((item, i) => (
            <button
              key={`${item.kind}-${item.id}`}
              className={cn('palette-item', i === idx && 'is-active')}
              onMouseEnter={() => setIdx(i)}
              onClick={() => choose(item)}
              type="button"
            >
              <span className="palette-ico" style={item.color ? { color: item.color } : undefined}>
                {item.kind === 'project' ? <EntityIcon name={item.icon ?? 'list'} size={15} /> : <span className="task-dot" />}
              </span>
              <span className="palette-label">{item.label}</span>
              {item.sub && <span className="palette-sub">{item.sub}</span>}
              {i === idx && <CornerDownLeft size={14} className="palette-enter" />}
            </button>
          ))}
          {items.length === 0 && <p className="palette-empty">{t('noResults')}</p>}
        </div>
      </div>
    </div>
  );
};
