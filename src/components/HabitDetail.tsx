import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Flame, Minus, Plus, Snowflake } from 'lucide-react';
import { useStore, useT } from '../store';
import { cn } from '../lib/utils';
import { allDayNames, fromKey, monthMatrix, monthName, todayKey } from '../lib/date';
import { habitDayDone, habitStreak, habitTarget, habitYear } from '../lib/select';
import { EntityIcon, Modal } from './ui';

export const HabitDetail = ({ habitId, onClose }: { habitId: string | null; onClose: () => void }) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const weekStart = useStore((s) => s.settings.weekStart);
  const habits = useStore((s) => s.habits);
  const toggleHabitDay = useStore((s) => s.toggleHabitDay);
  const toggleHabitFreeze = useStore((s) => s.toggleHabitFreeze);
  const bumpHabit = useStore((s) => s.bumpHabit);
  const updateHabit = useStore((s) => s.updateHabit);

  const habit = habits.find((h) => h.id === habitId && !h.deletedAt);
  const now = fromKey(todayKey());
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayKey());

  const cells = useMemo(() => monthMatrix(cursor.y, cursor.m, weekStart), [cursor, weekStart]);
  const yearCells = useMemo(() => (habit ? habitYear(habit, weekStart, 26) : []), [habit, weekStart]);
  const dayLetters = useMemo(() => {
    const names = allDayNames(lang, true);
    return [...names.slice(weekStart), ...names.slice(0, weekStart)];
  }, [lang, weekStart]);

  if (!habit) return null;

  const monthKeys = cells.filter((key) => fromKey(key).getMonth() === cursor.m);
  const counted = monthKeys.filter((key) => key <= todayKey());
  const rate = counted.length
    ? Math.round((counted.filter((key) => habitDayDone(habit, key)).length / counted.length) * 100)
    : 0;
  const target = habitTarget(habit);
  const selectedCount = habit.log[selected] ?? 0;
  const selectedFrozen = (habit.frozen ?? []).includes(selected);

  const shift = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const Prev = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;

  return (
    <Modal open={!!habitId} onClose={onClose} width={460} className="habit-detail">
      <header className="habit-detail-head">
        <span className="habit-icon" style={{ ['--hc' as string]: habit.color }}>
          <EntityIcon name={habit.icon} size={17} />
        </span>
        <div>
          <h2>{habit.name}</h2>
          <span className="habit-streak">
            <Flame size={12} /> <strong>{habitStreak(habit)}</strong> {t('days')}
          </span>
        </div>
        <div className="habit-month-nav">
          <button className="icon-btn sm" onClick={() => shift(-1)} type="button" aria-label={t('prev')}>
            <Prev size={14} />
          </button>
          <span>
            {monthName(cursor.m, lang)} {cursor.y}
          </span>
          <button className="icon-btn sm" onClick={() => shift(1)} type="button" aria-label={t('next')}>
            <Next size={14} />
          </button>
        </div>
      </header>

      <div className="habit-cal-letters">
        {dayLetters.map((letter, i) => (
          <span key={`${letter}-${i}`}>{letter}</span>
        ))}
      </div>
      <div className="habit-cal">
        {cells.map((key) => {
          const day = fromKey(key);
          const outside = day.getMonth() !== cursor.m;
          const count = habit.log[key] ?? 0;
          const done = count >= target;
          const frozen = (habit.frozen ?? []).includes(key);
          return (
            <button
              key={key}
              type="button"
              className={cn(
                'habit-cal-day',
                outside && 'is-outside',
                done && 'on',
                frozen && 'is-frozen',
                key === todayKey() && 'is-today',
                key === selected && 'is-selected',
                key > todayKey() && 'is-future',
              )}
              style={{ ['--hc' as string]: habit.color }}
              onClick={() => {
                setSelected(key);
                if (!outside && key <= todayKey()) toggleHabitDay(habit.id, key);
              }}
            >
              {day.getDate()}
              {frozen ? (
                <Snowflake size={8} strokeWidth={3} className="habit-cal-check" />
              ) : done ? (
                <Check size={8} strokeWidth={4} className="habit-cal-check" />
              ) : count > 0 ? (
                <span className="habit-cal-part">{count}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="habit-heat">
        <div className="habit-heat-head">
          <span className="meta-text">{t('habitHeatmap')}</span>
          <div className="habit-heat-legend" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((level) => (
              <i key={level} className={cn('heat-cell', `l${level}`)} style={{ ['--hc' as string]: habit.color }} />
            ))}
          </div>
        </div>
        <div className="habit-heat-grid" role="img" aria-label={t('habitHeatmap')}>
          {yearCells.map((cell) => (
            <button
              key={cell.key}
              type="button"
              title={`${cell.key} · ${habit.log[cell.key] ?? 0}`}
              className={cn('heat-cell', `l${cell.level}`, cell.isToday && 'is-today', cell.isFuture && 'is-future')}
              style={{ ['--hc' as string]: habit.color }}
              onClick={() => {
                const day = fromKey(cell.key);
                setCursor({ y: day.getFullYear(), m: day.getMonth() });
                setSelected(cell.key);
              }}
            />
          ))}
        </div>
      </div>

      <div className="habit-detail-foot">
        <span className="meta-text">
          {monthName(cursor.m, lang)} · {t('habitMonthShort', { n: rate })}
        </span>
        <button
          className={cn('btn btn-ghost sm', selectedFrozen && 'is-on')}
          type="button"
          onClick={() => toggleHabitFreeze(habit.id, selected)}
        >
          <Snowflake size={12} /> {selectedFrozen ? t('habitUnfreeze') : t('habitFreeze')}
        </button>
        {selected <= todayKey() && !selectedFrozen && (
          <div className="habit-counter">
            <button
              className="icon-btn sm"
              type="button"
              aria-label={t('habitUndoStep')}
              onClick={() => bumpHabit(habit.id, selected, -1)}
            >
              <Minus size={12} />
            </button>
            <span className={cn('habit-counter-value', selectedCount >= target && 'on')}>
              {selectedCount}/{target}
            </span>
            <button
              className="icon-btn sm"
              type="button"
              aria-label={t('habitLogStep')}
              onClick={() => bumpHabit(habit.id, selected, 1)}
            >
              <Plus size={12} />
            </button>
          </div>
        )}
      </div>

      <label className="habit-detail-note">
        <span>{t('noteForDay', { date: `${fromKey(selected).getDate()} ${monthName(fromKey(selected).getMonth(), lang)}` })}</span>
        <textarea
          rows={2}
          value={habit.notes?.[selected] ?? ''}
          placeholder={t('habitNotePlaceholder')}
          onChange={(e) => updateHabit(habit.id, { notes: { ...(habit.notes ?? {}), [selected]: e.target.value } })}
        />
      </label>
    </Modal>
  );
};
