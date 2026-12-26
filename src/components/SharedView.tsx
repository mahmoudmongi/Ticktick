import { useEffect, useMemo, useState } from 'react';
import { Check, Download, Eye, X } from 'lucide-react';
import { useStore, useT } from '../store';
import { decodeShare, type SharePayload } from '../lib/share';
import { fmtDate } from '../lib/date';
import { PRIORITY_META } from '../lib/utils';

/** Read-only view of a list that arrived through a #share= link. */
export const SharedView = ({ token, onClose }: { token: string; onClose: () => void }) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const addTask = useStore((s) => s.addTask);
  const addProject = useStore((s) => s.addProject);
  const projects = useStore((s) => s.projects);
  const toast = useStore((s) => s.toast);

  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [error, setError] = useState('');
  const [imported, setImported] = useState(false);

  useEffect(() => {
    let alive = true;
    decodeShare(token)
      .then((data) => {
        if (alive) setPayload(data);
      })
      .catch(() => {
        if (alive) setError(t('shareBadLink'));
      });
    return () => {
      alive = false;
    };
  }, [token, t]);

  const grouped = useMemo(() => {
    if (!payload) return [];
    const byList = new Map<string, SharePayload['tasks']>();
    for (const task of payload.tasks) {
      const key = task.l ?? '';
      byList.set(key, [...(byList.get(key) ?? []), task]);
    }
    return [...byList.entries()].sort((a, b) => {
      if (!a[0]) return 1;
      if (!b[0]) return -1;
      return a[0].localeCompare(b[0]);
    });
  }, [payload]);

  const doImport = () => {
    if (!payload || imported) return;
    const byName = new Map(projects.filter((p) => !p.deletedAt).map((p) => [p.name, p.id]));
    const colorFor = (name: string) => payload.lists.find((l) => l.name === name)?.color ?? '#2D50E6';
    for (const task of payload.tasks) {
      let projectId: string | undefined;
      if (task.l) {
        projectId = byName.get(task.l);
        if (!projectId) {
          projectId = addProject(task.l, colorFor(task.l), 'list');
          byName.set(task.l, projectId);
        }
      }
      addTask({
        title: task.t,
        notes: task.n ?? '',
        due: task.d ?? null,
        time: task.h ?? null,
        priority: task.p ?? 0,
        tags: task.g ?? [],
        subtasks: (task.s ?? []).map((s) => ({ id: crypto.randomUUID(), title: s.t, done: s.d })),
        ...(projectId ? { projectId } : {}),
      });
    }
    setImported(true);
    toast(t('shareImported', { n: payload.tasks.length }), { tone: 'success' });
  };

  return (
    <div className="shared-view">
      <div className="shared-card">
        <header>
          <div>
            <span className="shared-badge">
              <Eye size={12} /> {t('shareReadOnly')}
            </span>
            <h1>{payload?.name || t('shareLoading')}</h1>
            {payload && <p>{t('shareCount', { n: payload.tasks.length })}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t('close')} type="button">
            <X size={16} />
          </button>
        </header>

        {error && <p className="set-note">{error}</p>}

        <div className="shared-body">
          {grouped.map(([listName, tasks]) => (
            <section key={listName || 'none'}>
              <h2>{listName || t('shareNoList')}</h2>
              <ul>
                {tasks.map((task, index) => (
                  <li key={`${task.t}-${index}`}>
                    <span className="shared-dot" style={{ background: PRIORITY_META[task.p ?? 0].color }} />
                    <div>
                      <strong>{task.t}</strong>
                      {task.n && <p>{task.n}</p>}
                      <div className="shared-meta">
                        {task.d && <span>{fmtDate(task.d, lang, false)}</span>}
                        {task.h && <span dir="ltr">{task.h}</span>}
                        {(task.g ?? []).map((tag) => (
                          <span key={tag} className="chip tag">
                            #{tag}
                          </span>
                        ))}
                        {(task.s ?? []).length > 0 && (
                          <span>
                            {task.s!.filter((s) => s.d).length}/{task.s!.length}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <footer>
          <button className="btn btn-primary" onClick={doImport} disabled={!payload || imported} type="button">
            {imported ? <Check size={14} /> : <Download size={14} />}
            {imported ? t('shareAdded') : t('shareImport')}
          </button>
          <button className="btn btn-ghost" onClick={onClose} type="button">
            {t('shareClose')}
          </button>
        </footer>
      </div>
    </div>
  );
};
