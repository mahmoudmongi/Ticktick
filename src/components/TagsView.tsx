import { useMemo, useState } from 'react';
import { Hash, Search } from 'lucide-react';
import { useStore, useT } from '../store';
import { live, tagCounts } from '../lib/select';
import { cn } from '../lib/utils';
import { TaskListView } from './TaskListView';

/** TickTick's Tags screen: a wall of tag tiles, each opening its own task list. */
const TILE_COLORS = ['#2D50E6', '#0F9D8F', '#E0562D', '#8B5CF6', '#C08A1E', '#DB2777', '#0EA5E9', '#65A30D'];

const colorOf = (tag: string) => {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) % 9973;
  return TILE_COLORS[hash % TILE_COLORS.length];
};

export const TagsView = () => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const setView = useStore((s) => s.setView);
  const [query, setQuery] = useState('');
  const [openTag, setOpenTag] = useState<string | null>(null);

  const tags = useMemo(() => {
    const counts = tagCounts(live(tasks));
    const open = new Map<string, number>();
    const done = new Map<string, number>();
    for (const task of live(tasks)) {
      for (const tag of task.tags) {
        if (task.completed) done.set(tag, (done.get(tag) ?? 0) + 1);
        else open.set(tag, (open.get(tag) ?? 0) + 1);
      }
    }
    return counts.map(([tag, count]) => ({ tag, count, open: open.get(tag) ?? 0, done: done.get(tag) ?? 0 }));
  }, [tasks]);

  const shown = query.trim() ? tags.filter(({ tag }) => tag.toLowerCase().includes(query.trim().toLowerCase())) : tags;

  if (openTag) {
    return (
      <div className="tags-page">
        <div className="tags-crumb">
          <button className="btn btn-ghost sm" type="button" onClick={() => setOpenTag(null)}>
            {t('tagsTitle')}
          </button>
          <span className="tags-crumb-sep">/</span>
          <strong>#{openTag}</strong>
          <button
            className="btn btn-ghost sm"
            type="button"
            onClick={() => {
              setOpenTag(null);
              setView({ type: 'tag', id: openTag });
            }}
          >
            {t('openFullView')}
          </button>
        </div>
        <TaskListView view={{ type: 'tag', id: openTag }} query="" />
      </div>
    );
  }

  return (
    <div className="tags-page">
      <header className="tags-head">
        <div>
          <h2>{t('tagsTitle')}</h2>
          <p>{t('tagsSub')}</p>
        </div>
        {tags.length > 0 && (
          <label className="tags-search">
            <Search size={14} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('tagsTitle')} />
          </label>
        )}
      </header>

      {shown.length === 0 ? (
        <div className="empty">
          <div className="empty-art" aria-hidden>
            <Hash size={24} />
          </div>
          <h3>{t('tagsEmpty')}</h3>
          <p>{t('quickPlaceholder')}</p>
        </div>
      ) : (
        <div className="tags-grid">
          {shown.map(({ tag, open, done }) => (
            <button
              key={tag}
              className={cn('tag-tile', open === 0 && 'is-idle')}
              style={{ ['--tag-color' as string]: colorOf(tag) }}
              type="button"
              onClick={() => setOpenTag(tag)}
            >
              <span className="tag-tile-name">
                <Hash size={15} />
                {tag}
              </span>
              <span className="tag-tile-count">{t('tagOpenTasks', { n: open })}</span>
              <span className="tag-tile-bar" aria-hidden>
                <i style={{ width: `${open + done ? (open / (open + done)) * 100 : 0}%` }} />
              </span>
              {done > 0 && <span className="tag-tile-done">{t('tagDoneTasks', { n: done })}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
