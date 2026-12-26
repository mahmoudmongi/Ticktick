import { useMemo, useState } from 'react';
import { CalendarDays, Check, Plus, Repeat, Trash2 } from 'lucide-react';
import { useStore, useT } from '../store';
import { countdownTone, daysUntil, sortCountdowns } from '../lib/countdown';
import { fmtDate, todayKey } from '../lib/date';
import { cn } from '../lib/utils';

const COLORS = ['#2D50E6', '#12A594', '#E9A23B', '#8E4EC6', '#E5484D', '#64748B'];

export const CountdownView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const countdowns = useStore((s) => s.countdowns);
  const addCountdown = useStore((s) => s.addCountdown);
  const updateCountdown = useStore((s) => s.updateCountdown);
  const deleteCountdown = useStore((s) => s.deleteCountdown);

  const today = todayKey();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [yearly, setYearly] = useState(false);
  const [color, setColor] = useState(COLORS[0]);

  const list = useMemo(
    () => sortCountdowns(countdowns.filter((c) => !c.deletedAt), today),
    [countdowns, today],
  );

  const submit = () => {
    const name = title.trim();
    if (!name) return;
    addCountdown({ title: name, date, color, yearly });
    setTitle('');
    setYearly(false);
  };

  return (
    <div className="countdown-view">
      <div className="cd-form">
        <input
          className="input"
          value={title}
          placeholder={t('cdPlaceholder')}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
        />
        <input
          className="input"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value || today)}
          aria-label={t('cdDate')}
        />
        <div className="cd-colors">
          {COLORS.map((c) => (
            <button
              key={c}
              className={cn('cd-color', c === color && 'on')}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={c}
              type="button"
            />
          ))}
        </div>
        <button
          className={cn('btn btn-ghost sm', yearly && 'is-on')}
          onClick={() => setYearly((v) => !v)}
          type="button"
        >
          <Repeat size={13} /> {t('cdYearly')}
        </button>
        <button className="btn btn-primary sm" onClick={submit} disabled={!title.trim()} type="button">
          <Plus size={14} /> {t('add')}
        </button>
      </div>

      {list.length === 0 ? (
        <p className="set-note">{t('cdEmpty')}</p>
      ) : (
        <div className="cd-grid">
          {list.map((item) => {
            const days = daysUntil(item, today);
            const tone = countdownTone(days);
            return (
              <article key={item.id} className={cn('cd-card', `is-${tone}`)} style={{ ['--cd' as string]: item.color }}>
                <header>
                  <h3>{item.title}</h3>
                  <div className="cd-actions">
                    <button
                      className={cn('icon-btn sm', item.yearly && 'is-on')}
                      onClick={() => updateCountdown(item.id, { yearly: !item.yearly })}
                      aria-label={t('cdYearly')}
                      type="button"
                    >
                      <Repeat size={12} />
                    </button>
                    <button
                      className="icon-btn sm"
                      onClick={() => deleteCountdown(item.id)}
                      aria-label={t('delete')}
                      type="button"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </header>
                <strong className="cd-days">
                  {days === 0 ? t('cdToday') : Math.abs(days)}
                  {days !== 0 && <small>{days > 0 ? t('cdDaysLeft') : t('cdDaysAgo')}</small>}
                </strong>
                <footer>
                  <CalendarDays size={12} />
                  {fmtDate(item.date, lang, false)}
                  {item.yearly && <span className="cd-badge">{t('cdEveryYear')}</span>}
                </footer>
              </article>
            );
          })}
        </div>
      )}

      <div className="cd-tip">
        <Check size={12} /> {t('cdTip')}
      </div>
    </div>
  );
};
