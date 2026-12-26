import { useMemo, useState } from 'react';
import { Bell, Check, Flame, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore, useT } from '../store';
import { cn, HABIT_COLORS, HABIT_ICONS } from '../lib/utils';
import { allDayNames, todayKey } from '../lib/date';
import { habitMonth, habitMonthRate, habitStreak, habitTarget, habitWeek, habitWeekCount, live } from '../lib/select';
import { EntityIcon, Modal } from './ui';
import { HabitDetail } from './HabitDetail';

export const HabitsView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const weekStart = useStore((s) => s.settings.weekStart);
  const habits = useStore((s) => s.habits);
  const addHabit = useStore((s) => s.addHabit);
  const deleteHabit = useStore((s) => s.deleteHabit);
  const toggleHabitDay = useStore((s) => s.toggleHabitDay);
  const bumpHabit = useStore((s) => s.bumpHabit);
  const updateHabit = useStore((s) => s.updateHabit);
  const toast = useStore((s) => s.toast);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(HABIT_COLORS[0]);
  const [icon, setIcon] = useState(HABIT_ICONS[0]);
  const [target, setTarget] = useState(5);
  const [reminderTime, setReminderTime] = useState('');
  const [perDay, setPerDay] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('habit'),
  );

  const alive = useMemo(() => live(habits), [habits]);
  const dayLetters = useMemo(() => {
    const names = allDayNames(lang, true);
    return [...names.slice(weekStart), ...names.slice(0, weekStart)];
  }, [lang, weekStart]);

  const submit = () => {
    if (!name.trim()) return;
    if (editingId) {
      updateHabit(editingId, { name: name.trim(), color, icon, target, reminderTime: reminderTime || null, perDay });
      toast(t('savedToast'), { tone: 'success' });
    } else {
      addHabit(name, color, icon, target, reminderTime || null, perDay);
      toast(t('addedToast'), { tone: 'success' });
    }
    setName('');
    setCreating(false);
    setEditingId(null);
  };

  const openEditor = (habit: (typeof alive)[number] | null) => {
    setEditingId(habit?.id ?? null);
    setName(habit?.name ?? '');
    setColor(habit?.color ?? HABIT_COLORS[0]);
    setIcon(habit?.icon ?? HABIT_ICONS[0]);
    setTarget(habit?.target ?? 5);
    setReminderTime(habit?.reminderTime ?? '');
    setPerDay(habit?.perDay ?? 1);
    setCreating(true);
  };

  const setNote = (id: string, note: string) => {
    const habit = alive.find((h) => h.id === id);
    if (!habit) return;
    updateHabit(id, { notes: { ...(habit.notes ?? {}), [todayKey()]: note } });
  };

  return (
    <div className="habits-view">
      <div className="habits-head">
        <button className="btn btn-primary" onClick={() => openEditor(null)} type="button">
          <Plus size={15} /> {t('addHabit')}
        </button>
      </div>

      {alive.length === 0 && (
        <div className="empty">
          <div className="empty-art">
            <Flame size={26} />
          </div>
          <h3>{t('noHabits')}</h3>
          <p>{t('noHabitsHint')}</p>
        </div>
      )}

      <div className="habit-grid">
        {alive.map((habit) => {
          const week = habitWeek(habit, weekStart);
          const count = habitWeekCount(habit, weekStart);
          const streak = habitStreak(habit);
          const target = habitTarget(habit);
          const todayCount = habit.log[todayKey()] ?? 0;
          const doneToday = todayCount >= target;
          return (
            <article key={habit.id} className={cn('habit-card', doneToday && 'is-done')} style={{ ['--hc' as string]: habit.color }}>
              <header className="habit-top">
                <span className="habit-icon">
                  <EntityIcon name={habit.icon} size={17} />
                </span>
                <div className="habit-title">
                  <button className="habit-name" onClick={() => setDetailId(habit.id)} type="button">
                    {habit.name}
                  </button>
                  <span className="habit-target">
                    {t('targetPerWeek', { n: habit.target })}
                    {habit.reminderTime && (
                      <em className="habit-reminder">
                        <Bell size={11} /> {habit.reminderTime}
                      </em>
                    )}
                  </span>
                </div>
                <button className="icon-btn sm" onClick={() => openEditor(habit)} type="button" aria-label={t('edit')}>
                  <Pencil size={13} />
                </button>
                <button className="icon-btn sm" onClick={() => setConfirmDelete(habit.id)} type="button" aria-label={t('delete')}>
                  <Trash2 size={14} />
                </button>
              </header>

              <div className="habit-streak">
                <Flame size={14} />
                <strong>{streak}</strong>
                <span>{t('days')}</span>
              </div>

              <div className="habit-month" onClick={() => setDetailId(habit.id)} role="presentation">
                {habitMonth(habit, weekStart).map((cell) => (
                  <span
                    key={cell.key}
                    className={cn(
                      'habit-dot',
                      cell.done && 'on',
                      cell.isToday && 'today',
                      cell.isFuture && 'future',
                      habit.notes?.[cell.key] && 'has-note',
                    )}
                    title={cell.key}
                  />
                ))}
              </div>
              <div className="habit-rate">
                {t('habitMonthRate', { n: habitMonthRate(habit, weekStart) })}
              </div>

              <div className="habit-week">
                {week.map((d, i) => (
                  <button
                    key={d.key}
                    className={cn('habit-day', d.done && 'on', d.isToday && 'today', d.isFuture && 'future')}
                    onClick={() => toggleHabitDay(habit.id, d.key)}
                    title={d.key}
                    type="button"
                  >
                    <span className="hd-letter">{dayLetters[i]}</span>
                    <span className="hd-dot">{d.done && <Check size={9} strokeWidth={3.6} />}</span>
                  </button>
                ))}
              </div>

              <input
                className="habit-note"
                value={habit.notes?.[todayKey()] ?? ''}
                placeholder={t('habitNotePlaceholder')}
                onChange={(e) => setNote(habit.id, e.target.value)}
              />

              <div className="habit-foot">
                <div className="habit-bar">
                  <i style={{ width: `${Math.min(100, (count / Math.max(1, habit.target)) * 100)}%` }} />
                </div>
                <span className="habit-count">
                  {count}/{habit.target}
                </span>
                {target > 1 ? (
                  <div className="habit-counter">
                    <button
                      className="icon-btn sm"
                      type="button"
                      aria-label={t('habitUndoStep')}
                      onClick={() => bumpHabit(habit.id, todayKey(), -1)}
                    >
                      <Minus size={12} />
                    </button>
                    <span className={cn('habit-counter-value', doneToday && 'on')}>
                      {todayCount}/{target}
                    </span>
                    <button
                      className={cn('icon-btn sm habit-plus', doneToday && 'on')}
                      type="button"
                      aria-label={t('habitLogStep')}
                      onClick={() => bumpHabit(habit.id, todayKey(), 1)}
                    >
                      <Plus size={12} strokeWidth={3} />
                    </button>
                  </div>
                ) : (
                  <button
                    className={cn('habit-check', doneToday && 'on')}
                    onClick={() => toggleHabitDay(habit.id, todayKey())}
                    type="button"
                  >
                    <Check size={13} strokeWidth={3} />
                    {doneToday ? t('checkedToday') : t('checkToday')}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <HabitDetail habitId={detailId} onClose={() => setDetailId(null)} />

      <Modal
        open={creating}
        onClose={() => {
          setCreating(false);
          setEditingId(null);
        }}
        width={460}
      >
        <h2 className="modal-title">{editingId ? t('editHabitTitle') : t('addHabitTitle')}</h2>
        <input
          className="input lg"
          autoFocus
          placeholder={t('habitNamePlaceholder')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <div className="swatches">
          {HABIT_COLORS.map((c) => (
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
          {HABIT_ICONS.map((i) => (
            <button key={i} type="button" className={cn('icon-opt', icon === i && 'is-active')} onClick={() => setIcon(i)}>
              <EntityIcon name={i} size={16} />
            </button>
          ))}
        </div>
        <div className="field">
          <span className="field-label">{t('timesPerWeek')}</span>
          <div className="stepper wide">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button key={n} className={cn(target === n && 'on')} onClick={() => setTarget(n)} type="button">
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('habitPerDay')}</span>
          <div className="stepper wide">
            {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
              <button key={n} className={cn(perDay === n && 'on')} onClick={() => setPerDay(n)} type="button">
                {n}
              </button>
            ))}
          </div>
          <p className="set-hint">{t('habitPerDayHint')}</p>
        </div>
        <div className="field">
          <span className="field-label">{t('habitReminderLabel')}</span>
          <div className="time-field">
            <input
              className="input"
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
            />
            {reminderTime && (
              <button className="btn btn-ghost sm" type="button" onClick={() => setReminderTime('')}>
                {t('clear')}
              </button>
            )}
          </div>
          <p className="set-hint">{t('habitReminderHint')}</p>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setCreating(false)} type="button">
            {t('cancel')}
          </button>
          <button className="btn btn-primary" onClick={submit} type="button">
            {editingId ? t('save') : t('createHabit')}
          </button>
        </div>
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} width={400}>
        <h2 className="modal-title">{t('delete')}</h2>
        <p className="modal-text">{t('habitsSub')}</p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setConfirmDelete(null)} type="button">
            {t('cancel')}
          </button>
          <button
            className="btn btn-danger"
            type="button"
            onClick={() => {
              if (confirmDelete) deleteHabit(confirmDelete);
              setConfirmDelete(null);
            }}
          >
            {t('delete')}
          </button>
        </div>
      </Modal>
    </div>
  );
};
