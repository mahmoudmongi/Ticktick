import { useT } from '../store';
import { Modal } from './ui';

const ROWS: { keys: string; labelKey: Parameters<ReturnType<typeof useT>>[0] }[] = [
  { keys: 'Q', labelKey: 'scNewTask' },
  { keys: '⌘K / Ctrl+K', labelKey: 'scSearch' },
  { keys: '⌘B / Ctrl+B', labelKey: 'scSidebar' },
  { keys: 'T', labelKey: 'scToday' },
  { keys: 'I', labelKey: 'scInbox' },
  { keys: 'C', labelKey: 'scCalendar' },
  { keys: 'B', labelKey: 'scBoard' },
  { keys: 'F', labelKey: 'scFocus' },
  { keys: 'H', labelKey: 'scHabits' },
  { keys: 'P', labelKey: 'scPrint' },
  { keys: 'Esc', labelKey: 'scClose' },
];

export const ShortcutsDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const t = useT();
  return (
    <Modal open={open} onClose={onClose} width={460}>
      <h2 className="modal-title">{t('shortcutsTitle')}</h2>
      <div className="shortcut-list">
        {ROWS.map((row) => (
          <div key={row.keys} className="shortcut-row">
            <span>{t(row.labelKey)}</span>
            <kbd className="kbd">{row.keys}</kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
};
