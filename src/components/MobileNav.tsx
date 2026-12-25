import { CalendarDays, Inbox, LayoutGrid, Sun, Timer } from 'lucide-react';
import { useStore, useT } from '../store';
import { cn } from '../lib/utils';

export const MobileNav = ({ onMenu }: { onMenu: () => void }) => {
  const t = useT();
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const active = (id: string) => view.type === 'smart' && view.id === id;

  const items = [
    { id: 'today', label: t('today'), icon: Sun },
    { id: 'inbox', label: t('inbox'), icon: Inbox },
    { id: 'calendar', label: t('calendar'), icon: CalendarDays },
    { id: 'focus', label: t('focus'), icon: Timer },
  ] as const;

  return (
    <nav className="mobile-nav">
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={cn('mnav-btn', active(id) && 'is-active')}
          onClick={() => setView({ type: 'smart', id })}
          type="button"
        >
          <Icon size={20} />
          <span>{label}</span>
        </button>
      ))}
      <button className="mnav-btn" onClick={onMenu} type="button">
        <LayoutGrid size={20} />
        <span>{t('projects')}</span>
      </button>
    </nav>
  );
};
