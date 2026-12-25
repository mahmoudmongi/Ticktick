import { useMemo } from 'react';
import { useStore, useT } from '../store';
import { buildStats, pct } from '../lib/stats';
import { fmtDate, todayKey } from '../lib/date';

export const StatsView = () => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const habits = useStore((s) => s.habits);
  const sessions = useStore((s) => s.sessions);
  const lang = useStore((s) => s.settings.lang);

  const data = useMemo(
    () => buildStats(tasks, projects, habits, sessions, todayKey()),
    [tasks, projects, habits, sessions],
  );

  const bars = (map: Map<string, number>, max: number, tone: string) =>
    data.keys.map((k) => (
      <div className="stat-bar-slot" key={k} title={`${fmtDate(k, lang, false)} · ${map.get(k) ?? 0}`}>
        <span
          className={tone}
          style={{ height: map.get(k) ? `${Math.max(4, ((map.get(k) ?? 0) / max) * 100)}%` : 0 }}
        />
      </div>
    ));

  return (
    <div className="stats">
      <div className="stat-cards">
        <div className="stat-card">
          <span className="stat-label">{t('statDone7')}</span>
          <strong>{data.weekDone}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">{t('statDoneAll')}</span>
          <strong>{data.completed}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">{t('statOpen')}</span>
          <strong>{data.open}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">{t('statFocus7')}</span>
          <strong>{Math.round(data.weekFocus / 60)}<small>{t('hoursShort')}</small></strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">{t('statHabits')}</span>
          <strong>{data.habitRate}<small>%</small></strong>
        </div>
      </div>

      <section className="stat-block">
        <h3>{t('statCompletedChart')}</h3>
        <div className="stat-bars">{bars(data.doneByDay, data.maxDone, 'fill-accent')}</div>
      </section>

      <section className="stat-block">
        <h3>{t('statFocusChart')}</h3>
        <div className="stat-bars">{bars(data.focusByDay, data.maxFocus, 'fill-ok')}</div>
      </section>

      <section className="stat-block">
        <h3>{t('statProjects')}</h3>
        <div className="stat-projects">
          {data.perProject.map((p) => {
            const total = p.open + p.finished;
            return (
              <div className="stat-project" key={p.id}>
                <span className="stat-project-name">
                  <i style={{ background: p.color }} />
                  {p.name}
                </span>
                <span className="stat-project-track">
                  <span style={{ width: `${pct(p.finished, total)}%`, background: p.color }} />
                </span>
                <span className="stat-project-num">
                  {p.finished}/{total}
                </span>
              </div>
            );
          })}
          {!data.perProject.length && <p className="set-note">{t('statEmpty')}</p>}
        </div>
      </section>
    </div>
  );
};
