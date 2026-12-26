import { useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, Pause, Play, RotateCcw, SkipForward, Sparkles, Timer } from 'lucide-react';
import { useStore, useT } from '../store';
import { focusStats, live } from '../lib/select';
import { addDays, dayName, pad2, todayKey } from '../lib/date';
import { cn, playChime, PRIORITY_META } from '../lib/utils';

type Mode = 'work' | 'short' | 'long';

export const FocusView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const settings = useStore((s) => s.settings);
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.sessions);
  const logSession = useStore((s) => s.logSession);
  const toast = useStore((s) => s.toast);

  const duration = (m: Mode) =>
    (m === 'work' ? settings.workMinutes : m === 'short' ? settings.shortBreak : settings.longBreak) * 60;

  const [mode, setMode] = useState<Mode>('work');
  const [left, setLeft] = useState(duration('work'));
  const [running, setRunning] = useState(false);
  const [round, setRound] = useState(0);
  const [taskId, setTaskId] = useState<string | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (!running) setLeft(duration(mode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.workMinutes, settings.shortBreak, settings.longBreak, mode]);

  useEffect(() => {
    if (!running) return;
    const int = window.setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => window.clearInterval(int);
  }, [running]);

  useEffect(() => {
    if (left > 0 || !running) return;
    setRunning(false);
    if (modeRef.current === 'work') {
      logSession(settings.workMinutes, taskId);
      const nextRound = round + 1;
      setRound(nextRound);
      const nextMode: Mode = nextRound % settings.rounds === 0 ? 'long' : 'short';
      setMode(nextMode);
      setLeft(duration(nextMode));
      toast(t('sessionDone'), { tone: 'success' });
    } else {
      setMode('work');
      setLeft(duration('work'));
      toast(t('breakDone'));
    }
    if (settings.sound) playChime();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, running]);

  const total = duration(mode);
  const progress = total === 0 ? 0 : 1 - left / total;
  const r = 104;
  const circ = 2 * Math.PI * r;

  const stats = useMemo(() => focusStats(sessions), [sessions]);
  const max = Math.max(25, ...stats.days.map((d) => d.minutes));
  const openTasks = useMemo(
    () => live(tasks).filter((x) => !x.completed && !x.wontDo && (!x.due || x.due <= todayKey())).slice(0, 12),
    [tasks],
  );
  const activeTask = tasks.find((x) => x.id === taskId) ?? null;

  const mmss = `${pad2(Math.floor(left / 60))}:${pad2(left % 60)}`;

  const reset = () => {
    setRunning(false);
    setLeft(duration(mode));
  };

  const skip = () => {
    setRunning(false);
    if (mode === 'work') {
      const nextMode: Mode = (round + 1) % settings.rounds === 0 ? 'long' : 'short';
      setMode(nextMode);
      setLeft(duration(nextMode));
    } else {
      setMode('work');
      setLeft(duration('work'));
    }
  };

  return (
    <div className="focus-view">
      <div className="focus-main">
        <div className="mode-tabs">
          {(['work', 'short', 'long'] as Mode[]).map((m) => (
            <button
              key={m}
              className={cn('mode-tab', mode === m && 'is-active', m !== 'work' && 'break')}
              onClick={() => {
                setRunning(false);
                setMode(m);
                setLeft(duration(m));
              }}
              type="button"
            >
              {m === 'work' ? t('work') : m === 'short' ? t('shortBreak') : t('longBreak')}
            </button>
          ))}
        </div>

        <div className={cn('ring-wrap', running && 'is-running', mode !== 'work' && 'is-break')}>
          <svg viewBox="0 0 240 240" className="ring">
            <defs>
              <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" style={{ stopColor: 'var(--accent)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--accent-2)' }} />
              </linearGradient>
            </defs>
            <circle cx="120" cy="120" r={r} className="ring-track" />
            <circle
              cx="120"
              cy="120"
              r={r}
              className="ring-progress"
              style={{ strokeDasharray: circ, strokeDashoffset: circ * (1 - progress) }}
            />
          </svg>
          <div className="ring-center">
            <span className="ring-time">{mmss}</span>
            <span className="ring-mode">
              {mode === 'work' ? <Timer size={13} /> : <Coffee size={13} />}
              {mode === 'work' ? t('work') : t('shortBreak')}
            </span>
            <span className="ring-round">
              {round % settings.rounds}/{settings.rounds}
            </span>
          </div>
        </div>

        <div className="focus-controls">
          <button className="icon-btn lg" onClick={reset} type="button" aria-label={t('reset')}>
            <RotateCcw size={18} />
          </button>
          <button className="btn btn-primary lg round" onClick={() => setRunning((v) => !v)} type="button">
            {running ? <Pause size={18} /> : <Play size={18} />}
            {running ? t('pause') : left === total ? t('start') : t('resume')}
          </button>
          <button className="icon-btn lg" onClick={skip} type="button" aria-label={t('skip')}>
            <SkipForward size={18} />
          </button>
        </div>

        <div className="focus-task">
          <label>{t('focusOn')}</label>
          <select value={taskId ?? ''} onChange={(e) => setTaskId(e.target.value || null)}>
            <option value="">{t('noTaskSelected')}</option>
            {openTasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </select>
          {activeTask && (
            <span className="chip project">
              <i style={{ background: PRIORITY_META[activeTask.priority].color }} />
              {activeTask.title}
            </span>
          )}
        </div>
      </div>

      <aside className="focus-stats">
        <div className="stat-cards">
          <div className="stat-card">
            <span className="stat-num">{stats.todayMin}</span>
            <span className="stat-label">{t('minutes')} · {t('todayFocus')}</span>
          </div>
          <div className="stat-card">
            <span className="stat-num">{stats.todayCount}</span>
            <span className="stat-label">{t('sessions')}</span>
          </div>
          <div className="stat-card">
            <span className="stat-num">{stats.weekMin}</span>
            <span className="stat-label">{t('minutes')} · {t('weekFocus')}</span>
          </div>
        </div>

        <div className="chart">
          <header>
            <span>{t('last7')}</span>
            <Sparkles size={13} />
          </header>
          <div className="bars">
            {stats.days.map((d) => (
              <div key={d.key} className="bar-col">
                <span className="bar-val">{d.minutes || ''}</span>
                <div className="bar-track">
                  <i style={{ height: `${Math.max(4, (d.minutes / max) * 100)}%` }} />
                </div>
                <span className="bar-day">{dayName(new Date(d.key).getDay(), lang, true)}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="focus-note">
          {settings.rounds} {t('sessions')} × {settings.workMinutes} {t('minutes')} · {settings.shortBreak}/{settings.longBreak}{' '}
          {t('shortBreak')}
        </p>
      </aside>
    </div>
  );
};

export const focusDateRange = () => [addDays(todayKey(), -6), todayKey()];
