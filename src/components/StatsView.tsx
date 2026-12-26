import { useMemo } from 'react';
import { useStore, useT } from '../store';
import { buildStats, pct } from '../lib/stats';
import { buildKarma } from '../lib/karma';
import { live } from '../lib/select';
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

  const aliveProjects = useMemo(() => live(projects), [projects]);

  const karma = useMemo(() => buildKarma(tasks, habits, sessions, todayKey()), [tasks, habits, sessions]);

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

      <section className="stat-block karma">
        <h3>{t('karmaTitle')}</h3>
        <div className="karma-row">
          <div className="karma-score">
            <strong>{karma.total}</strong>
            <span>{lang === 'ar' ? karma.level.ar : karma.level.en}</span>
          </div>
          <div className="karma-track">
            <span style={{ width: `${karma.progress}%` }} />
          </div>
          <div className="karma-next">
            {karma.next ? (
              <>
                {t('karmaNext')} <strong>{karma.next.min - karma.total}</strong>{' '}
                {lang === 'ar' ? karma.next.ar : karma.next.en}
              </>
            ) : (
              t('karmaMax')
            )}
          </div>
        </div>
        <p className="set-hint">
          {t('karmaBreakdown', { tasks: karma.fromTasks, focus: karma.fromFocus, habits: karma.fromHabits })} ·{' '}
          {t('karmaToday', { n: karma.today })}
        </p>
      </section>

      <section className="stat-block">
        <h3>{t('statCompletedChart')}</h3>
        <div className="stat-bars">{bars(data.doneByDay, data.maxDone, 'fill-accent')}</div>
      </section>

      <section className="stat-block">
        <h3>{t('statFocusChart')}</h3>
        <div className="stat-bars">{bars(data.focusByDay, data.maxFocus, 'fill-ok')}</div>
      </section>

      <section className="stat-block">
        <h3>{t('statFocusShare')}</h3>
        <div className="stat-projects">
          {(() => {
            const rows = [
              ...aliveProjects.map((p) => ({ id: p.id, name: p.name, color: p.color, minutes: data.focusMinutes[p.id] ?? 0 })),
              { id: 'inbox', name: t('inbox'), color: 'var(--muted)', minutes: data.focusMinutes.inbox ?? 0 },
            ]
              .filter((r) => r.minutes > 0)
              .sort((a, b) => b.minutes - a.minutes);
            if (!rows.length) return <p className="set-note">{t('statEmpty')}</p>;
            return rows.map((r) => (
              <div className="stat-project" key={r.id}>
                <span className="stat-project-name">
                  <i style={{ background: r.color }} />
                  {r.name}
                </span>
                <span className="stat-project-track">
                  <span style={{ width: `${pct(r.minutes, data.focusTotal)}%`, background: r.color }} />
                </span>
                <span className="stat-project-num">
                  {Math.round(r.minutes / 60)}
                  {t('hoursShort')}
                </span>
              </div>
            ));
          })()}
        </div>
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
