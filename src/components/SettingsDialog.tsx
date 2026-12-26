import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardDriveDownload,
  KeyRound,
  Keyboard,
  LogOut,
  NotebookPen,
  SlidersHorizontal,
  Timer,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore, useT } from '../store';
import { buildPushItems, disablePush, enablePush, pushPermission, pushSupported, sendTestPush, syncPushSchedule } from '../lib/push';
import { live } from '../lib/select';
import { connectGoogle, syncByCodeNow, syncNow } from '../lib/sync';
import { ensureToken, forgetToken } from '../lib/google';
import { listBackups, restoreBackup, type DriveFile } from '../lib/drive';
import { downloadFile } from '../lib/utils';
import { toTickTickCsv } from '../lib/exportCsv';
import { importNotesFromFile } from '../lib/importNotes';
import { pullTickTick } from '../lib/ticktickPull';
import { authErrorKey } from '../lib/errorText';
import { cn } from '../lib/utils';
import { cleanSyncCode, newSyncCode } from '../lib/vault';
import { ConfirmDialog, Modal, Segmented } from './ui';
import { todayKey } from '../lib/date';
import { useInstall } from '../hooks/useInstall';
import { promptInstall } from '../lib/pwa';
import { buildSharePayload, encodeShare, shareUrl } from '../lib/share';
import { buildIcs } from '../lib/icsBuild';

const SETTINGS_TABS = [
  { key: 'general', icon: SlidersHorizontal, label: 'generalTab' },
  { key: 'focus', icon: Timer, label: 'pomodoro' },
  { key: 'notifications', icon: Bell, label: 'notifications' },
  { key: 'calendars', icon: CalendarDays, label: 'feedsTitle' },
  { key: 'sync', icon: CloudUpload, label: 'syncTitle' },
  { key: 'data', icon: HardDriveDownload, label: 'dataTitle' },
  { key: 'app', icon: Download, label: 'appTitle' },
] as const;

export const SettingsDialog = ({
  open,
  focus = null,
  onClose,
  onOpenShortcuts,
}: {
  open: boolean;
  focus?: string | null;
  onClose: () => void;
  onOpenShortcuts: () => void;
}) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const theme = useStore((s) => s.settings.theme);
  const accent = useStore((s) => s.settings.accent ?? 'indigo');
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const addFeed = useStore((s) => s.addFeed);
  const removeFeed = useStore((s) => s.removeFeed);
  const feeds = useStore((s) => s.settings.feeds ?? []);
  const storedClientId = useStore((s) => s.googleClientId);
  const builtinClientId = useStore((s) => s.builtinClientId);
  const googleEmail = useStore((s) => s.googleEmail);
  const lastBackupAt = useStore((s) => s.lastBackupAt);
  const autoSync = useStore((s) => s.autoSync);
  const syncState = useStore((s) => s.syncState);
  const syncError = useStore((s) => s.syncError);
  const setSyncMeta = useStore((s) => s.setSyncMeta);
  const syncCode = useStore((s) => s.settings.syncCode ?? '');
  const setSyncCode = useStore((s) => s.setSyncCode);
  const codeSyncAt = useStore((s) => s.codeSyncAt);
  const snapshot = useStore((s) => s.snapshot);
  const applySnapshot = useStore((s) => s.applySnapshot);
  const resetAll = useStore((s) => s.resetAll);
  const toast = useStore((s) => s.toast);

  const [clientId, setClientId] = useState(storedClientId);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backups, setBackups] = useState<DriveFile[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [pushError, setPushError] = useState<string | null>(null);
  const [feedName, setFeedName] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [feedError, setFeedError] = useState<string | null>(null);
  const supported = pushSupported();
  const pushOn = supported && settings.pushEnabled === true && pushPermission() === 'granted';

  const turnOnPush = async () => {
    setBusy(true);
    setPushError(null);
    try {
      const deviceId = useStore.getState().deviceId;
      await enablePush(deviceId);
      updateSettings({ pushEnabled: true });
      const state = useStore.getState();
      await syncPushSchedule(
        deviceId,
        buildPushItems(state.tasks, state.projects, {
          lang: state.settings.lang,
          habits: state.habits,
          digestTime: state.settings.digestTime ?? null,
          quiet:
            state.settings.quietFrom && state.settings.quietTo
              ? { from: state.settings.quietFrom, to: state.settings.quietTo }
              : null,
        }),
      );
      toast(t('pushEnabledToast'), { tone: 'success' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'error';
      setPushError(message === 'denied' ? t('pushDenied') : message === 'not-configured' ? t('pushNotConfigured') : message);
    } finally {
      setBusy(false);
    }
  };

  const turnOffPush = async () => {
    setBusy(true);
    try {
      await disablePush(useStore.getState().deviceId);
      updateSettings({ pushEnabled: false });
      toast(t('pushDisabledToast'), { tone: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const testPush = async () => {
    setBusy(true);
    setPushError(null);
    try {
      const state = useStore.getState();
      const first = live(state.tasks).find((task) => !task.completed);
      await sendTestPush(
        state.deviceId,
        first?.title ?? t('notificationsTitle'),
        t('pushTestBody'),
      );
      toast(t('pushTestSent'), { tone: 'success' });
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'error');
    } finally {
      setBusy(false);
    }
  };
  const { available, installed } = useInstall();
  const origin = window.location.origin;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<string>('general');

  const jumpTo = (key: string) => {
    const scroller = scrollRef.current;
    const target = scroller?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!scroller || !target) return;
    scroller.scrollTo({ top: target.offsetTop - scroller.offsetTop - 4, behavior: 'smooth' });
    setActiveTab(key);
  };

  const onScroll = () => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const top = scroller.scrollTop + 48;
    let current = 'general';
    for (const section of scroller.querySelectorAll<HTMLElement>('[data-key]')) {
      if (section.offsetTop - scroller.offsetTop <= top) current = section.dataset.key ?? current;
    }
    setActiveTab(current);
  };

  useEffect(() => {
    if (!open || !focus) return;
    const selector = focus === 'sync' ? '.sync-section' : `.set-section[data-key="${focus}"]`;
    let frame = 0;
    let raf = 0;
    // The modal mounts with an animation and the scroll container is whichever ancestor
    // actually overflows, so find it and nudge until the section sits at the top.
    const step = () => {
      const target = document.querySelector<HTMLElement>(`.modal ${selector}`);
      let scroller: HTMLElement | null = target?.parentElement ?? null;
      while (scroller && scroller !== document.body) {
        const overflow = getComputedStyle(scroller).overflowY;
        if ((overflow === 'auto' || overflow === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 4) break;
        scroller = scroller.parentElement;
      }
      if (!scroller || scroller === document.body) scroller = null;
      if (target) {
        if (scroller) {
          const delta = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
          if (Math.abs(delta) > 8) scroller.scrollTop += delta - 10;
          if (Math.abs(delta) <= 14) return;
        } else {
          target.scrollIntoView({ block: 'start' });
          return;
        }
      }
      if (frame++ < 40) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [open, focus]);
  const [perm, setPerm] = useState<NotificationPermission>(
    typeof Notification === 'undefined' ? 'denied' : Notification.permission,
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLInputElement>(null);

  const clientIdNow = storedClientId || builtinClientId || clientId.trim();

  const refreshBackups = async (id = clientIdNow) => {
    if (!id) return;
    try {
      const token = await ensureToken(id);
      setBackups(await listBackups(token.accessToken));
    } catch {
      /* silent */
    }
  };

  useEffect(() => {
    if (open && googleEmail) refreshBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, googleEmail]);

  const connect = async (id = clientIdNow) => {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await connectGoogle(id);
      toast(t('syncedToast'), { tone: 'success' });
      await refreshBackups(id);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'error';
      const key = authErrorKey(code);
      setError(key ? t(key) : code);
    } finally {
      setBusy(false);
    }
  };

const copyCode = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(t('codeSyncCopied'), { tone: 'success' });
    } catch {
      toast(t('codeSyncHint'), { tone: 'info' });
    }
  };

  const createCode = async () => {
    const code = newSyncCode();
    setSyncCode(code);
    setError(null);
    setBusy(true);
    try {
      await syncByCodeNow();
      await copyCode(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  const joinCode = async () => {
    const code = cleanSyncCode(codeInput);
    if (code.length < 12) {
      setError(t('codeSyncBad'));
      return;
    }
    setSyncCode(code);
    setCodeInput('');
    setError(null);
    setBusy(true);
    try {
      await syncByCodeNow();
      toast(t('syncedToast'), { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  const pullCode = async () => {
    setBusy(true);
    setError(null);
    try {
      await syncByCodeNow();
      toast(t('syncedToast'), { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  const backupNow = async () => {
    setBusy(true);
    setError(null);
    try {
      await syncNow();
      toast(t('syncedToast'), { tone: 'success' });
      await refreshBackups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  const restore = async (file: DriveFile) => {
    setBusy(true);
    setError(null);
    try {
      const token = await ensureToken(clientIdNow);
      const snap = await restoreBackup(token.accessToken, file.id);
      if (!snap) throw new Error(t('importError'));
      applySnapshot(snap);
      toast(t('importedToast'), { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () => {
    forgetToken();
    setSyncMeta({ googleEmail: null, syncState: 'idle', syncError: null, lastBackupAt: null });
    setBackups([]);
  };

  const importFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.app !== 'maham') throw new Error('invalid');
      applySnapshot(parsed);
      toast(t('importedToast'), { tone: 'success' });
    } catch {
      toast(t('importError'), { tone: 'danger' });
    }
  };

  const shareList = async () => {
    setSharing(true);
    try {
      const state = useStore.getState();
      const token = await encodeShare(buildSharePayload(snapshot(), state.settings.lang === 'ar' ? 'قائمة مهام' : 'My tasks'));
      const url = shareUrl(token);
      await navigator.clipboard.writeText(url);
      toast(t('shareCopied'), { tone: 'success' });
    } catch {
      toast(t('shareFailed'), { tone: 'danger' });
    } finally {
      setSharing(false);
    }
  };

  const [tickToken, setTickToken] = useState('');
  const [tickBusy, setTickBusy] = useState(false);
  const [tickError, setTickError] = useState<string | null>(null);

  const pullFromTickTick = async () => {
    if (!tickToken.trim() || tickBusy) return;
    setTickBusy(true);
    setTickError(null);
    try {
      const payload = await pullTickTick(tickToken);
      const { tasks, notes } = useStore.getState().importTickTickApi(payload);
      if (tasks || notes) {
        toast(t('ticktickImportDone', { t: tasks, n: notes }), { tone: 'success' });
        setTickToken('');
      } else {
        setTickError(t('ticktickImportEmpty'));
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setTickError(code === 'unauthorized' ? t('ticktickImportDenied') : t('ticktickImportFailed'));
    } finally {
      setTickBusy(false);
    }
  };

  const importNotesFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const added = useStore.getState().importNotes(await importNotesFromFile(file));
      toast(added ? t('importNotesDone', { n: added }) : t('importError'), { tone: added ? 'success' : 'danger' });
    } catch {
      toast(t('importError'), { tone: 'danger' });
    }
  };

  const importCsvFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const added = useStore.getState().importTickTickCsv(await file.text());
      toast(added ? t('importCsvDone', { n: added }) : t('importError'), { tone: added ? 'success' : 'danger' });
    } catch {
      toast(t('importError'), { tone: 'danger' });
    }
  };

  const fmtWhen = (value: number | null) =>
    value ? new Date(value).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : t('never');

  return (
    <>
      <Modal open={open} onClose={onClose} width={760} className="settings">
        <h2 className="modal-title">{t('settingsTitle')}</h2>
        <div className="settings-shell">
          <nav className="settings-tabs" aria-label={t('settingsTitle')}>
            {SETTINGS_TABS.map(({ key, icon: Icon, label }) => (
              <button
                key={key}
                className={cn('settings-tab', activeTab === key && 'is-active')}
                type="button"
                onClick={() => jumpTo(key)}
              >
                <Icon size={15} />
                <span>{t(label)}</span>
              </button>
            ))}
          </nav>
          <div className="settings-scroll" ref={scrollRef} onScroll={onScroll}>
          <section className="set-section" data-key="general">
            <h3>{t('language')}</h3>
            <Segmented
              value={lang}
              onChange={(v) => updateSettings({ lang: v })}
              options={[
                { value: 'ar', label: 'العربية' },
                { value: 'en', label: 'English' },
              ]}
            />
          </section>

          <section className="set-section" data-key="general">
            <h3>{t('theme')}</h3>
            <Segmented
              value={theme}
              onChange={(v) => updateSettings({ theme: v })}
              options={[
                { value: 'light', label: t('light') },
                { value: 'dark', label: t('dark') },
              ]}
            />
            <div className="accent-row" role="group" aria-label={t('accent')}>
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={cn('accent-swatch', accent === a.id && 'is-active')}
                  style={{ background: a.color }}
                  onClick={() => updateSettings({ accent: a.id })}
                  aria-label={t(a.label)}
                  title={t(a.label)}
                />
              ))}
            </div>
          </section>

          <section className="set-section" data-key="general">
            <h3>{t('textSize')}</h3>
            <Segmented
              value={String(settings.scale ?? 1)}
              onChange={(v) => updateSettings({ scale: Number(v) as 0 | 1 | 2 })}
              options={[
                { value: '0', label: t('sizeSmall') },
                { value: '1', label: t('sizeNormal') },
                { value: '2', label: t('sizeLarge') },
              ]}
            />
            <label className="switch">
              <input
                type="checkbox"
                checked={!!settings.compact}
                onChange={(e) => updateSettings({ compact: e.target.checked })}
              />
              <span className="track" />
              {t('compactMode')}
            </label>
          </section>

          <section className="set-section" data-key="general">
            <h3>{t('weekStart')}</h3>
            <Segmented
              value={String(settings.weekStart)}
              onChange={(v) => updateSettings({ weekStart: v === '6' ? 6 : 0 })}
              options={[
                { value: '6', label: t('saturday') },
                { value: '0', label: t('sunday') },
              ]}
            />
          </section>

          <section className="set-section" data-key="focus">
            <h3>{t('pomodoro')}</h3>
            <div className="set-grid">
              <label className="field">
                <span className="field-label">{t('workLength')}</span>
                <input
                  type="number"
                  min={5}
                  max={90}
                  className="input"
                  value={settings.workMinutes}
                  onChange={(e) => updateSettings({ workMinutes: Math.max(1, Number(e.target.value) || 25) })}
                />
              </label>
              <label className="field">
                <span className="field-label">{t('shortBreakLength')}</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  className="input"
                  value={settings.shortBreak}
                  onChange={(e) => updateSettings({ shortBreak: Math.max(1, Number(e.target.value) || 5) })}
                />
              </label>
              <label className="field">
                <span className="field-label">{t('longBreakLength')}</span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  className="input"
                  value={settings.longBreak}
                  onChange={(e) => updateSettings({ longBreak: Math.max(1, Number(e.target.value) || 15) })}
                />
              </label>
              <label className="field">
                <span className="field-label">{t('roundsLabel')}</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  className="input"
                  value={settings.rounds}
                  onChange={(e) => updateSettings({ rounds: Math.max(2, Number(e.target.value) || 4) })}
                />
              </label>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => updateSettings({ sound: e.target.checked })}
              />
              <span className="track" />
              <span>{t('sounds')}</span>
            </label>
          </section>

          <section className="set-section" data-key="notifications">
            <h3>{t('notifications')}</h3>
            <p className="set-note">
              {perm === 'granted' ? t('notifGranted') : perm === 'denied' ? t('notifDenied') : t('notifAsk')}
            </p>
            {perm === 'default' && (
              <button
                className="btn btn-ghost sm"
                type="button"
                onClick={async () => {
                  const result = await Notification.requestPermission();
                  setPerm(result);
                }}
              >
                {t('enableNotifications')}
              </button>
            )}

            {!supported ? (
              <p className="set-hint">{t('pushUnsupported')}</p>
            ) : pushOn ? (
              <>
                <p className="set-note">{t('pushOnNote')}</p>
                <div className="field">
                  <span className="field-label">{t('digestLabel')}</span>
                  <div className="time-field">
                    <input
                      className="input"
                      type="time"
                      value={settings.digestTime ?? ''}
                      onChange={(e) => updateSettings({ digestTime: e.target.value || null })}
                    />
                    {settings.digestTime && (
                      <button
                        className="btn btn-ghost sm"
                        type="button"
                        onClick={() => updateSettings({ digestTime: null })}
                      >
                        {t('clear')}
                      </button>
                    )}
                  </div>
                  <p className="set-hint">{t('digestHint')}</p>
                </div>
                <div className="field">
                  <span className="field-label">{t('quietLabel')}</span>
                  <div className="time-field">
                    <input
                      className="input"
                      type="time"
                      value={settings.quietFrom ?? ''}
                      onChange={(e) => updateSettings({ quietFrom: e.target.value || null })}
                    />
                    <span className="quiet-sep">→</span>
                    <input
                      className="input"
                      type="time"
                      value={settings.quietTo ?? ''}
                      onChange={(e) => updateSettings({ quietTo: e.target.value || null })}
                    />
                    {(settings.quietFrom || settings.quietTo) && (
                      <button
                        className="btn btn-ghost sm"
                        type="button"
                        onClick={() => updateSettings({ quietFrom: null, quietTo: null })}
                      >
                        {t('clear')}
                      </button>
                    )}
                  </div>
                  <p className="set-hint">{t('quietHint')}</p>
                </div>
                <div className="set-actions">
                  <button className="btn btn-ghost sm" type="button" disabled={busy} onClick={testPush}>
                    <Bell size={14} /> {t('pushTest')}
                  </button>
                  <button className="btn btn-ghost sm" type="button" disabled={busy} onClick={turnOffPush}>
                    {t('pushDisable')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="set-hint">{t('pushHint')}</p>
                {pushError && <p className="set-error">{pushError}</p>}
                <button className="btn btn-primary sm" type="button" disabled={busy} onClick={turnOnPush}>
                  <Bell size={14} /> {t('pushEnable')}
                </button>
              </>
            )}
            <p className="set-hint">{t('pushIosHint')}</p>
          </section>

          <section className="set-section" data-key="calendars">
            <h3>{t('feedsTitle')}</h3>
            <p className="set-hint">{t('feedsHint')}</p>
            {feeds.map((feed) => (
              <div key={feed.id} className="feed-row">
                <span className="feed-row-name">{feed.name}</span>
                <span className="feed-row-url" dir="ltr">
                  {feed.url.replace(/^https?:\/\//, '').slice(0, 42)}
                </span>
                <button className="icon-btn sm" onClick={() => removeFeed(feed.id)} aria-label={t('delete')} type="button">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="feed-form">
              <input
                className="input"
                placeholder={t('feedName')}
                value={feedName}
                onChange={(e) => setFeedName(e.target.value)}
              />
              <input
                className="input"
                placeholder="https://calendar.google.com/…/basic.ics"
                dir="ltr"
                value={feedUrl}
                onChange={(e) => {
                  setFeedUrl(e.target.value);
                  setFeedError(null);
                }}
              />
              <button
                className="btn btn-primary sm"
                type="button"
                onClick={() => {
                  const url = feedUrl.trim();
                  if (!/^https?:\/\/\S+/i.test(url) || !/\.ics(\?|$)/i.test(url)) {
                    setFeedError(t('feedInvalid'));
                    return;
                  }
                  addFeed(feedName.trim() || url.replace(/^https?:\/\//, '').split('/')[0], url);
                  setFeedName('');
                  setFeedUrl('');
                  setFeedError(null);
                }}
              >
                <Plus size={14} /> {t('feedAdd')}
              </button>
            </div>
            {feedError && <p className="set-error">{feedError}</p>}
          </section>

          <section className="set-section sync-section" data-key="sync">
            <h3>
              {t('syncTitle')} <span className={cn('dot', syncState === 'ok' && 'ok', syncState === 'error' && 'err', syncState === 'syncing' && 'pulse')} />
            </h3>
            <p className="set-note">{t('syncExplain')}</p>

            <div className="code-sync">
              <div className="code-sync-head">
                <KeyRound size={15} />
                <strong>{t('codeSyncTitle')}</strong>
              </div>
              <p className="set-hint">{t('codeSyncHint')}</p>
              {syncCode ? (
                <>
                  <div className="code-row">
                    <code dir="ltr">{syncCode}</code>
                    <button className="btn btn-ghost sm" type="button" onClick={() => void copyCode(syncCode)}>
                      <Copy size={13} /> {t('copy')}
                    </button>
                    <button className="btn btn-ghost sm" type="button" onClick={() => void pullCode()} disabled={busy}>
                      {busy ? <RefreshCw size={13} className="spin" /> : <RefreshCw size={13} />} {t('codeSyncNow')}
                    </button>
                    <button className="btn btn-ghost sm" type="button" onClick={() => setSyncCode(null)}>
                      <Trash2 size={13} /> {t('codeSyncUnlink')}
                    </button>
                  </div>
                  <p className="set-hint">
                    {t('codeSyncLast')}: {codeSyncAt ? fmtWhen(codeSyncAt) : t('codeSyncNever')}
                  </p>
                </>
              ) : (
                <>
                  <div className="code-row">
                    <button className="btn btn-primary sm" type="button" onClick={() => void createCode()} disabled={busy}>
                      {busy ? <RefreshCw size={14} className="spin" /> : <KeyRound size={14} />} {t('codeSyncCreate')}
                    </button>
                  </div>
                  <div className="code-row">
                    <input
                      className="input"
                      value={codeInput}
                      dir="ltr"
                      placeholder={t('codeSyncPlaceholder')}
                      onChange={(e) => setCodeInput(e.target.value)}
                    />
                    <button className="btn btn-ghost sm" type="button" onClick={() => void joinCode()} disabled={busy || !codeInput.trim()}>
                      {t('codeSyncJoin')}
                    </button>
                  </div>
                </>
              )}
              <p className="set-hint">{t('codeSyncSecret')}</p>
            </div>

            <p className="set-note">{t('syncOrGoogle')}</p>

            {googleEmail ? (
              <>
                <div className="account-row">
                  <div className="account-info">
                    <span className="avatar">G</span>
                    <div>
                      <strong>{googleEmail}</strong>
                      <span>{t('lastBackup')}: {fmtWhen(lastBackupAt)}</span>
                    </div>
                  </div>
                  <button className="btn btn-ghost sm" onClick={disconnect} type="button">
                    <LogOut size={14} /> {t('disconnect')}
                  </button>
                </div>
                <p className="set-note">{t('switchAccountHint')}</p>
              </>
            ) : (
              <>
                {clientIdNow ? (
                  <>
                    <button className="btn btn-primary" onClick={() => connect(clientIdNow)} disabled={busy} type="button">
                      {busy ? <RefreshCw size={15} className="spin" /> : <CloudUpload size={15} />}
                      {t('googleConnectOneTap')}
                    </button>
                    <p className="set-hint">{t('googleOneTapHint')}</p>
                    <p className="set-hint">{t('filesSyncHint')}</p>
                  </>
                ) : (
                  <p className="set-hint">{t('googleNotConfigured')}</p>
                )}
                <details className="set-advanced" open={!clientIdNow}>
                  <summary>{t('advancedSetup')}</summary>
                  {!clientIdNow && <p className="set-hint">{t('googleOwnerHint')}</p>}
                <label className="field">
                  <span className="field-label">{t('clientIdLabel')}</span>
                  <input
                    className="input"
                    value={clientId}
                    placeholder="xxxxxxxx.apps.googleusercontent.com"
                    onChange={(e) => setClientId(e.target.value)}
                    dir="ltr"
                  />
                </label>
                <p className="set-hint">{t('clientIdHelp')}</p>
                <p className="set-hint">{t('filesSyncHint')}</p>
                <div className="origin-row">
                  <div>
                    <span className="field-label">{t('originLabel')}</span>
                    <code dir="ltr">{origin}</code>
                  </div>
                  <button
                    className="btn btn-ghost sm"
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(origin);
                        toast(t('originCopied'), { tone: 'info' });
                      } catch {
                        /* clipboard can be blocked outside a secure context */
                      }
                    }}
                  >
                    <Copy size={13} /> {t('copy')}
                  </button>
                </div>
                <div className="set-actions">
                  <a
                    className="btn btn-ghost sm"
                    href="https://console.cloud.google.com/auth/overview/personal"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} /> {t('openGoogleConsole')}
                  </a>
                  <a
                    className="btn btn-ghost sm"
                    href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} /> {t('enableDriveApi')}
                  </a>
                </div>
                <button className="btn btn-ghost" onClick={() => connect(clientId.trim())} disabled={busy || !clientId.trim()} type="button">
                  {busy ? <RefreshCw size={15} className="spin" /> : <CloudUpload size={15} />}
                  {t('googleConnect')}
                </button>
                </details>
              </>
            )}

            {googleEmail && (
              <>
                <label className="switch">
                  <input type="checkbox" checked={autoSync} onChange={(e) => setSyncMeta({ autoSync: e.target.checked })} />
                  <span className="track" />
                  <span>{t('autoSync')}</span>
                </label>
                <div className="set-actions">
                  <button className="btn btn-primary sm" onClick={backupNow} disabled={busy} type="button">
                    {busy ? <RefreshCw size={14} className="spin" /> : <CloudUpload size={14} />}
                    {t('backupNow')}
                  </button>
                </div>
                <div className="backup-list">
                  <div className="backup-head">
                    <span>{t('backupsTitle')}</span>
                    <button className="icon-btn sm" onClick={() => refreshBackups()} type="button" aria-label="refresh">
                      <RefreshCw size={13} />
                    </button>
                  </div>
                  {backups.length === 0 && <p className="set-hint">{t('noBackups')}</p>}
                  {backups.slice(0, 6).map((file) => (
                    <div key={file.id} className="backup-row">
                      <CloudDownload size={14} />
                      <span className="backup-name">{file.name.replace('maham-history-', '').replace('.json', '')}</span>
                      <span className="backup-when">
                        {file.modifiedTime
                          ? new Date(file.modifiedTime).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')
                          : ''}
                      </span>
                      <button className="btn btn-ghost sm" onClick={() => restore(file)} type="button">
                        {t('restore')}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {error && <p className="set-error">{error}</p>}
            {syncError && !error && (
              <p className="set-error">
                {syncError === 'auth' ? (
                  t('syncAuthError')
                ) : syncError.startsWith('drive-api-disabled') ? (
                  <>
                    {t('syncDriveDisabled', { project: syncError.split(':')[1] || '—' })}{' '}
                    <a
                      href={`https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=${
                        syncError.split(':')[1] || ''
                      }`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t('enableDriveApi')}
                    </a>
                  </>
                ) : authErrorKey(syncError) ? (
                  t(authErrorKey(syncError)!)
                ) : (
                  syncError
                )}
              </p>
            )}
          </section>

          <section className="set-section" data-key="data">
            <h3>{t('dataTitle')}</h3>
            <div className="tick-pull">
              <p className="set-hint">
                <strong>{t('ticktickImportTitle')}</strong>
              </p>
              <div className="tick-pull-row">
                <input
                  className="input"
                  type="password"
                  dir="ltr"
                  autoComplete="off"
                  placeholder={t('ticktickImportPlaceholder')}
                  value={tickToken}
                  onChange={(e) => setTickToken(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void pullFromTickTick();
                  }}
                />
                <button className="btn btn-primary sm" type="button" disabled={tickBusy || !tickToken.trim()} onClick={() => void pullFromTickTick()}>
                  {tickBusy ? <RefreshCw size={14} className="spin" /> : <CloudDownload size={14} />} {tickBusy ? t('ticktickImportBusy') : t('ticktickImportBtn')}
                </button>
              </div>
              <p className="set-hint">{t('ticktickImportHint')}</p>
              {tickError ? <p className="set-hint danger">{tickError}</p> : null}
            </div>
            <div className="set-actions">
              <button
                className="btn btn-ghost sm"
                type="button"
                onClick={() => downloadFile(`maham-${todayKey()}.json`, JSON.stringify(snapshot(), null, 2))}
              >
                <Download size={14} /> {t('exportData')}
              </button>
              <button
                className="btn btn-ghost sm"
                type="button"
                onClick={() => {
                  const state = useStore.getState();
                  downloadFile(
                    `maham-calendar-${todayKey()}.ics`,
                    buildIcs(state.tasks, state.projects, { calendarName: t('brand') }),
                    'text/calendar;charset=utf-8',
                  );
                  state.toast(t('exportedIcsToast'), { tone: 'success' });
                }}
              >
                <CalendarDays size={14} /> {t('exportIcs')}
              </button>
              <button
                className="btn btn-ghost sm"
                type="button"
                onClick={() => {
                  const state = useStore.getState();
                  downloadFile(
                    `maham-ticktick-${todayKey()}.csv`,
                    toTickTickCsv(state.tasks, state.projects, Intl.DateTimeFormat().resolvedOptions().timeZone),
                    'text/csv;charset=utf-8',
                  );
                  state.toast(t('exportedCsvToast'), { tone: 'success' });
                }}
              >
                <FileSpreadsheet size={14} /> {t('exportCsv')}
              </button>
              <button className="btn btn-ghost sm" type="button" onClick={() => fileRef.current?.click()}>
                <Upload size={14} /> {t('importData')}
              </button>
              <button className="btn btn-ghost sm" type="button" onClick={() => csvRef.current?.click()}>
                <FileSpreadsheet size={14} /> {t('importCsv')}
              </button>
              <button className="btn btn-ghost sm" type="button" onClick={() => notesRef.current?.click()}>
                <NotebookPen size={14} /> {t('importNotes')}
              </button>
              <button className="btn btn-ghost sm" type="button" disabled={sharing} onClick={shareList}>
                {sharing ? <RefreshCw size={14} className="spin" /> : <Share2 size={14} />} {t('shareCopyLink')}
              </button>
              <button className="btn btn-ghost sm danger" type="button" onClick={() => setConfirmReset(true)}>
                <HardDriveDownload size={14} /> {t('resetData')}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                importFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={csvRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                void importCsvFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={notesRef}
              type="file"
              accept=".zip,.md,.markdown,.txt,.html,.htm,.json,.csv"
              hidden
              onChange={(e) => {
                void importNotesFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <p className="set-hint">{t('importNotesSteps')}</p>
            <p className="set-hint">{t('importNotesHint')}</p>
            <p className="set-hint">{t('deviceLabel')}: <code dir="ltr">{useStore.getState().deviceId.slice(0, 8)}</code></p>
          </section>

          <section className="set-section app-section" data-key="app">
            <h3>{t('appTitle')}</h3>
            {installed ? (
              <p className="set-note">{t('installedNote')}</p>
            ) : available ? (
              <>
                <p className="set-note">{t('installHint')}</p>
                <button className="btn btn-primary sm" type="button" onClick={() => promptInstall()}>
                  <Download size={14} /> {t('installApp')}
                </button>
              </>
            ) : (
              <p className="set-note">{t('installManual')}</p>
            )}
          </section>

          <section className="set-section" data-key="app">
            <button className="btn btn-ghost sm" onClick={onOpenShortcuts} type="button">
              <Keyboard size={14} /> {t('shortcutsTitle')}
            </button>
            <p className="set-hint legal-links">
              <a href="privacy.html" target="_blank" rel="noreferrer">
                {t('privacyPolicy')}
              </a>
              <span>·</span>
              <a href="terms.html" target="_blank" rel="noreferrer">
                {t('termsOfUse')}
              </a>
            </p>
          </section>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmReset}
        title={t('resetData')}
        message={t('resetConfirm')}
        confirmLabel={t('resetYes')}
        cancelLabel={t('cancel')}
        danger
        onConfirm={() => {
          resetAll();
          toast(t('resetToast'), { tone: 'danger' });
        }}
        onClose={() => setConfirmReset(false)}
      />
    </>
  );
};

const ACCENTS = [
  { id: 'indigo' as const, color: '#2d50e6', label: 'accentIndigo' as const },
  { id: 'blue' as const, color: '#0b7bd6', label: 'accentBlue' as const },
  { id: 'teal' as const, color: '#0d9488', label: 'accentTeal' as const },
  { id: 'rose' as const, color: '#d6336c', label: 'accentRose' as const },
  { id: 'amber' as const, color: '#b45309', label: 'accentAmber' as const },
];
