import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useStore, useT } from '../store';
import type { FilterCond, Priority, SavedFilter } from '../types';
import { cn, PRIORITY_META, PROJECT_COLORS, PROJECT_ICONS } from '../lib/utils';
import { EntityIcon, Field, Modal } from './ui';
import { tagCounts } from '../lib/select';

const PRIORITIES: Priority[] = [3, 2, 1, 0];
const DUES: NonNullable<FilterCond['due']>[] = ['any', 'overdue', 'today', 'week', 'month', 'none'];

export const FilterDialog = ({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: SavedFilter | null;
  onClose: () => void;
}) => {
  const t = useT();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const addFilter = useStore((s) => s.addFilter);
  const updateFilter = useStore((s) => s.updateFilter);
  const setView = useStore((s) => s.setView);
  const toast = useStore((s) => s.toast);

  const [name, setName] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [icon, setIcon] = useState(PROJECT_ICONS[0]);
  const [cond, setCond] = useState<FilterCond>({ status: 'open' });

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setColor(editing?.color ?? PROJECT_COLORS[0]);
    setIcon(editing?.icon ?? PROJECT_ICONS[0]);
    setCond(editing?.cond ?? { status: 'open' });
  }, [open, editing]);

  const tags = tagCounts(tasks).slice(0, 12);
  const patch = (next: Partial<FilterCond>) => setCond((c) => ({ ...c, ...next }));

  const submit = () => {
    const label = name.trim() || t('filters');
    const payload = { name: label, color, icon, cond };
    if (editing) {
      updateFilter(editing.id, payload);
      toast(t('filterSaved'), { tone: 'success' });
      onClose();
      return;
    }
    const id = addFilter({ ...payload, createdAt: Date.now() } as never);
    setView({ type: 'filter', id });
    toast(t('filterSaved'), { tone: 'success' });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} width={520}>
      <h2 className="modal-title">{editing ? t('editFilter') : t('newFilter')}</h2>

      <Field label={t('filterName')}>
        <input
          className="input"
          autoFocus
          value={name}
          placeholder={t('filterName')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
      </Field>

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
            className={cn('icon-pick', icon === i && 'is-active')}
            onClick={() => setIcon(i)}
            aria-label={i}
          >
            <EntityIcon name={i} size={15} />
          </button>
        ))}
      </div>

      <Field label={t('filterStatus')}>
        <select className="input" value={cond.status ?? 'open'} onChange={(e) => patch({ status: e.target.value as FilterCond['status'] })}>
          <option value="open">{t('statusOpen')}</option>
          <option value="done">{t('statusDone')}</option>
          <option value="all">{t('statusAll')}</option>
        </select>
      </Field>

      <Field label={t('priority')}>
        <div className="chip-row">
          {PRIORITIES.map((p) => {
            const active = cond.priority?.includes(p) ?? false;
            return (
              <button
                key={p}
                type="button"
                className={cn('chip', active && 'is-active')}
                onClick={() =>
                  patch({
                    priority: active ? (cond.priority ?? []).filter((x) => x !== p) : [...(cond.priority ?? []), p],
                  })
                }
              >
                <span className="priority-dot" style={{ background: PRIORITY_META[p].color }} />
                {t(p === 3 ? 'priorityHigh' : p === 2 ? 'priorityMedium' : p === 1 ? 'priorityLow' : 'priorityNone')}
                {active && <Check size={12} />}
              </button>
            );
          })}
        </div>
      </Field>

      <Field label={t('dueDate')}>
        <select className="input" value={cond.due ?? 'any'} onChange={(e) => patch({ due: e.target.value as FilterCond['due'] })}>
          {DUES.map((d) => (
            <option key={d} value={d}>
              {t(
                d === 'any'
                  ? 'filterAnyDate'
                  : d === 'overdue'
                    ? 'overdue'
                    : d === 'today'
                      ? 'today'
                      : d === 'week'
                        ? 'filterThisWeek'
                        : d === 'month'
                          ? 'filterThisMonth'
                          : 'noDate',
              )}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('filterList')}>
        <select className="input" value={cond.projectId ?? ''} onChange={(e) => patch({ projectId: e.target.value || undefined })}>
          <option value="">{t('filterAnyList')}</option>
          {projects
            .filter((p) => !p.deletedAt)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </Field>

      {tags.length > 0 && (
        <Field label={t('tags')}>
          <div className="chip-row">
            {tags.map(([tag]) => {
              const active = cond.tags?.includes(tag) ?? false;
              return (
                <button
                  key={tag}
                  type="button"
                  className={cn('chip', active && 'is-active')}
                  onClick={() =>
                    patch({ tags: active ? (cond.tags ?? []).filter((x) => x !== tag) : [...(cond.tags ?? []), tag] })
                  }
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </Field>
      )}

      <Field label={t('filterMatch')}>
        <select
          className="input"
          value={cond.match ?? 'all'}
          onChange={(e) => patch({ match: e.target.value as FilterCond['match'] })}
        >
          <option value="all">{t('matchAll')}</option>
          <option value="any">{t('matchAny')}</option>
        </select>
      </Field>

      <Field label={t('filterCreated')}>
        <select
          className="input"
          value={String(cond.createdWithin ?? 0)}
          onChange={(e) => patch({ createdWithin: Number(e.target.value) || undefined })}
        >
          <option value="0">{t('anyTime')}</option>
          <option value="1">{t('lastDay')}</option>
          <option value="7">{t('lastWeek')}</option>
          <option value="30">{t('lastMonth')}</option>
        </select>
      </Field>

      <Field label={t('filterRepeat')}>
        <select
          className="input"
          value={cond.repeating === undefined ? 'any' : cond.repeating ? 'yes' : 'no'}
          onChange={(e) =>
            patch({ repeating: e.target.value === 'any' ? undefined : e.target.value === 'yes' })
          }
        >
          <option value="any">{t('matchAny')}</option>
          <option value="yes">{t('repeatingOnly')}</option>
          <option value="no">{t('notRepeating')}</option>
        </select>
      </Field>

      <label className="switch">
        <input
          type="checkbox"
          checked={!!cond.hasAttachments}
          onChange={(e) => patch({ hasAttachments: e.target.checked || undefined })}
        />
        <span className="track" />
        {t('filterAttachments')}
      </label>

      <Field label={t('filterText')}>
        <input
          className="input"
          value={cond.query ?? ''}
          placeholder={t('search')}
          onChange={(e) => patch({ query: e.target.value || undefined })}
        />
      </Field>

      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose} type="button">
          {t('cancel')}
        </button>
        <button className="btn btn-primary" onClick={submit} type="button">
          {editing ? t('save') : t('create')}
        </button>
      </div>
    </Modal>
  );
};
