import type { ReactNode } from 'react';
import { Menu, Search, Settings2 } from 'lucide-react';
import { useStore, useT } from '../store';
import { fmtDateLong, todayKey } from '../lib/date';
import { cn } from '../lib/utils';

export const TopBar = ({
  title,
  subtitle,
  actions,
  onMenu,
  onSearch,
  onSettings,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  onMenu: () => void;
  onSearch: () => void;
  onSettings: () => void;
}) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);

  return (
    <header className="topbar">
      <button className="icon-btn only-mobile" onClick={onMenu} aria-label="menu" type="button">
        <Menu size={19} />
      </button>
      <div className="page-head">
        <h1 className="page-title">{title}</h1>
        <p className="page-sub">{subtitle ?? fmtDateLong(todayKey(), lang)}</p>
      </div>
      <div className="topbar-actions">
        {actions}
        <button className="search-btn" onClick={onSearch} type="button">
          <Search size={16} />
          <span className="search-label">{t('search')}</span>
          <kbd className="kbd">⌘K</kbd>
        </button>
        <button className="icon-btn" onClick={onSettings} aria-label={t('settings')} type="button">
          <Settings2 size={18} />
        </button>
      </div>
    </header>
  );
};

export const SyncBadge = ({ compact = false }: { compact?: boolean }) => {
  const syncState = useStore((s) => s.syncState);
  const email = useStore((s) => s.googleEmail);
  const labels: Record<string, string> = {
    idle: '—',
    syncing: '…',
    ok: '✓',
    error: '!',
  };
  return (
    <span className={cn('sync-badge', syncState)} title={email ?? undefined}>
      <span className={cn('dot', syncState === 'ok' && 'ok', syncState === 'error' && 'err', syncState === 'syncing' && 'pulse')} />
      {!compact && <span>{email ? labels[syncState] : 'Google'}</span>}
    </span>
  );
};
