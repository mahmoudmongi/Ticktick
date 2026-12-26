import { Bell, CalendarDays, HelpCircle, Inbox, LayoutGrid, NotebookPen, RefreshCw, Search, Settings2, Sun } from 'lucide-react';
import { useStore, useT } from '../store';
import { cn } from '../lib/utils';
import type { View } from '../types';

interface Props {
  onToggleSidebar: () => void;
  sidebarOpen: boolean;
  onSearch: () => void;
  onSyncNow: () => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

/** Slim icon rail on the window edge: the fastest way between the main views. */
export const Rail = ({
  onToggleSidebar,
  sidebarOpen,
  onSearch,
  onSyncNow,
  onOpenNotifications,
  onOpenSettings,
  onOpenShortcuts,
}: Props) => {
  const t = useT();
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const syncState = useStore((s) => s.syncState);

  const go = (id: View['id']) => setView({ type: 'smart', id } as View);
  const isActive = (id: View['id']) => view.type === 'smart' && view.id === id;

  const item = (key: View['id'], label: string, icon: React.ReactNode, onClick: () => void) => (
    <button
      key={key}
      className={cn('rail-btn', isActive(key) && 'is-active')}
      onClick={onClick}
      aria-label={label}
      title={label}
      type="button"
    >
      {icon}
    </button>
  );

  return (
    <nav className="rail" aria-label={t('brand')}>
      <button
        className="rail-brand"
        onClick={onToggleSidebar}
        type="button"
        aria-label={sidebarOpen ? t('sidebarCollapse') : t('sidebarOpen')}
        aria-expanded={sidebarOpen}
        title={sidebarOpen ? t('sidebarCollapse') : t('sidebarOpen')}
      >
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden>
          <path
            d="M5 12.5l4.2 4.2L19 6.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {item('today', t('railToday'), <Sun size={17} />, () => go('today'))}
      {item('inbox', t('railInbox'), <Inbox size={17} />, () => go('inbox'))}
      {item('calendar', t('railCalendar'), <CalendarDays size={17} />, () => go('calendar'))}
      {item('board', t('railBoard'), <LayoutGrid size={17} />, () => go('board'))}
      {item('notes', t('railNotes'), <NotebookPen size={17} />, () => go('notes'))}

      <button className="rail-btn" onClick={onSearch} aria-label={t('railSearch')} title={t('railSearch')} type="button">
        <Search size={17} />
      </button>

      <div className="rail-spacer" />

      <button
        className="rail-btn"
        onClick={onSyncNow}
        aria-label={t('railSync')}
        title={t('railSync')}
        type="button"
        disabled={syncState === 'syncing'}
      >
        <RefreshCw size={16} className={cn(syncState === 'syncing' && 'spin')} />
      </button>
      <button
        className="rail-btn"
        onClick={onOpenNotifications}
        aria-label={t('notifications')}
        title={t('notifications')}
        type="button"
      >
        <Bell size={16} />
      </button>
      <button
        className="rail-btn"
        onClick={onOpenShortcuts}
        aria-label={t('railShortcuts')}
        title={t('railShortcuts')}
        type="button"
      >
        <HelpCircle size={16} />
      </button>
      <button className="rail-btn" onClick={onOpenSettings} aria-label={t('settings')} title={t('settings')} type="button">
        <Settings2 size={16} />
      </button>
    </nav>
  );
};
