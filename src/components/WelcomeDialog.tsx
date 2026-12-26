import { useRef, useState } from 'react';
import { CalendarDays, CloudUpload, FileSpreadsheet, KeyRound, ListChecks, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { useStore, useT } from '../store';
import { connectGoogle } from '../lib/sync';
import { activeClientId } from '../lib/config';
import { authErrorKey } from '../lib/errorText';
import { Modal } from './ui';

/** First-run screen for visitors: sign in with one tap, stay local, or import TickTick. */
export const WelcomeDialog = () => {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const importTickTickCsv = useStore((s) => s.importTickTickCsv);
  const toast = useStore((s) => s.toast);
  const hasClient = useStore((s) => Boolean(activeClientId(s)));
  const connected = useStore((s) => Boolean(s.googleEmail));
  const [busy, setBusy] = useState<'google' | 'import' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // an account that already syncs never sees the intro again
  const open = settings.onboarded !== true && !connected;
  const close = () => updateSettings({ onboarded: true });

  const startGoogle = async () => {
    setBusy('google');
    try {
      await connectGoogle();
      toast(t('syncedToast'), { tone: 'success' });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'error';
      const key = authErrorKey(code);
      if (key) toast(t(key), { tone: 'danger' });
    } finally {
      setBusy(null);
      close();
    }
  };

  const importFile = async (file?: File | null) => {
    if (!file) return;
    setBusy('import');
    try {
      const added = importTickTickCsv(await file.text());
      toast(added ? t('importCsvDone', { n: added }) : t('importError'), { tone: added ? 'success' : 'danger' });
      if (added) close();
    } catch {
      toast(t('importError'), { tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open={open} onClose={close} width={560} className="welcome">
      <div className="welcome-head">
        <span className="welcome-mark" aria-hidden="true">
          <Sparkles size={20} />
        </span>
        <h2 className="modal-title">{t('welcomeTitle')}</h2>
        <p className="welcome-body">{t('welcomeBody')}</p>
      </div>

      <ul className="welcome-list">
        <li>
          <ListChecks size={16} />
          <span>{t('welcomeFeatureTasks')}</span>
        </li>
        <li>
          <CalendarDays size={16} />
          <span>{t('welcomeFeatureViews')}</span>
        </li>
        <li>
          <CloudUpload size={16} />
          <span>{t('welcomeFeatureSync')}</span>
        </li>
      </ul>

      <div className="welcome-actions">
        {hasClient && (
          <button className="btn btn-primary" type="button" onClick={startGoogle} disabled={busy !== null}>
            {busy === 'google' ? <RefreshCw size={15} className="spin" /> : <CloudUpload size={15} />}
            {t('welcomeGoogle')}
          </button>
        )}
        <button className={hasClient ? 'btn btn-ghost' : 'btn btn-primary'} type="button" onClick={close}>
          {t('welcomeLocal')}
        </button>
        <button className="btn btn-ghost" type="button" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
          {busy === 'import' ? <RefreshCw size={15} className="spin" /> : <FileSpreadsheet size={15} />}
          {t('welcomeImport')}
        </button>
        <button
          className="btn btn-ghost"
          type="button"
          onClick={() => {
            close();
            window.dispatchEvent(new CustomEvent('maham:settings', { detail: 'sync' }));
          }}
        >
          <KeyRound size={15} />
          {t('welcomeCodeSync')}
        </button>
      </div>

      <p className="set-hint">{hasClient ? t('welcomeLater') : t('googleNotConfigured')}</p>
      <p className="set-hint">{t('importTickTickHint')}</p>
      <p className="welcome-privacy">
        <ShieldCheck size={14} /> {t('privacyNote')}
      </p>

      <p className="welcome-legal">
        <a href="/privacy" target="_blank" rel="noreferrer">
          {t('privacyPolicy')}
        </a>
        <span aria-hidden="true">·</span>
        <a href="/terms" target="_blank" rel="noreferrer">
          {t('termsOfUse')}
        </a>
      </p>

      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          void importFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </Modal>
  );
};
