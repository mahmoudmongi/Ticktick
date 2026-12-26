import { AuthError, DriveDisabledError, ScopeError, readMain, writeDailyBackup, writeMain } from './drive';
import { ensureToken, requestFreshToken } from './google';
import { STORE_KEY, useStore } from '../store';
import { attachmentsPendingUpload, readAttachment, setAttachmentRemoteLoader } from './attachments';
import { downloadAttachmentBytes, pruneOrphanFiles, uploadAttachment } from './attachmentSync';
import { activeClientId } from './config';
import { pullVault, pushVault } from './vault';

let busy = false;
let suspendUntil = 0;
let timer: number | null = null;
let started = false;

/** uploads attachment bytes that still live only on this device; returns how many went up */
export const uploadPendingAttachments = async (token: string): Promise<number> => {
  const pending = attachmentsPendingUpload(useStore.getState().tasks);
  let done = 0;
  for (const { taskId, meta } of pending) {
    const blob = await readAttachment(meta.id);
    if (!blob) continue;
    try {
      const driveId = await uploadAttachment(token, meta, blob);
      useStore.getState().markAttachmentSynced(taskId, meta.id, driveId);
      done++;
    } catch {
      // offline or quota: the file stays pending and the next sync retries it
    }
  }
  return done;
};

const PRUNE_KEY = 'maham-attachments-pruned';

const pruneAttachmentsOnceADay = async (token: string) => {
  try {
    if (Date.now() - Number(localStorage.getItem(PRUNE_KEY) ?? 0) < 86_400_000) return 0;
  } catch {
    return 0;
  }
  const removed = await pruneOrphanFiles(token, useStore.getState().tasks);
  localStorage.setItem(PRUNE_KEY, String(Date.now()));
  return removed;
};

setAttachmentRemoteLoader(async (meta) => {
  const clientId = activeClientId(useStore.getState());
  if (!clientId || !meta.driveId) return null;
  const token = await ensureToken(clientId);
  return downloadAttachmentBytes(meta, token.accessToken);
});

const stats = () => {
  const s = useStore.getState();
  return { tasks: s.tasks.length, projects: s.projects.length, habits: s.habits.length };
};

const runSync = async (): Promise<void> => {
  const state = useStore.getState();
  const clientId = activeClientId(state);
  if (!clientId) throw new Error('no-client-id');
  if (!navigator.onLine) {
    state.setSyncMeta({ syncState: 'error', syncError: 'offline' });
    throw new Error('offline');
  }
  if (busy) return;
  busy = true;
  state.setSyncMeta({ syncState: 'syncing', syncError: null });
  try {
    const token = await ensureToken(clientId);
    const remote = await readMain(token.accessToken);
    if (remote) {
      suspendUntil = Date.now() + 2000;
      useStore.getState().applySnapshot(remote.snapshot);
    }
    const merged = useStore.getState().snapshot();
    await writeMain(token.accessToken, merged);
    await uploadPendingAttachments(token.accessToken).catch(() => 0);
    await pruneAttachmentsOnceADay(token.accessToken).catch(() => 0);
    await writeDailyBackup(token.accessToken, merged).catch(() => undefined);
    useStore.getState().setSyncMeta({
      syncState: 'ok',
      syncError: null,
      lastBackupAt: Date.now(),
      googleEmail: token.email ?? useStore.getState().googleEmail,
    });
  } catch (err) {
    const message =
      err instanceof AuthError
        ? 'auth'
        : err instanceof ScopeError
          ? 'scope'
          : err instanceof DriveDisabledError
            ? `drive-api-disabled:${err.project ?? ''}`
            : err instanceof Error
              ? err.message
              : 'unknown';
    useStore.getState().setSyncMeta({ syncState: 'error', syncError: message });
    throw err;
  } finally {
    busy = false;
  }
};

/** Account-free round: read the code's copy, merge it in, write the result back. */
const runVaultSync = async (): Promise<void> => {
  const state = useStore.getState();
  const code = state.settings.syncCode;
  if (!code) throw new Error('no-sync-code');
  if (!navigator.onLine) {
    state.setSyncMeta({ syncState: 'error', syncError: 'offline' });
    throw new Error('offline');
  }
  if (busy) return;
  busy = true;
  state.setSyncMeta({ syncState: 'syncing', syncError: null });
  try {
    const remote = await pullVault(code);
    if (remote) {
      suspendUntil = Date.now() + 2000;
      useStore.getState().applySnapshot(remote.snapshot);
    }
    let write = await pushVault(code, useStore.getState().snapshot(), remote?.rev ?? 0);
    if (write.conflict) {
      useStore.getState().applySnapshot(write.conflict.snapshot);
      write = await pushVault(code, useStore.getState().snapshot(), write.conflict.rev);
      if (write.conflict) throw new Error('vault-conflict');
    }
    useStore.getState().setSyncMeta({
      syncState: 'ok',
      syncError: null,
      codeSyncAt: write.updatedAt,
      lastBackupAt: write.updatedAt,
    });
  } catch (err) {
    useStore.getState().setSyncMeta({
      syncState: 'error',
      syncError: err instanceof Error ? err.message : 'unknown',
    });
    throw err;
  } finally {
    busy = false;
  }
};

export const syncByCodeNow = async (): Promise<void> => {
  await runVaultSync();
};

export const syncNow = async (): Promise<void> => {
  try {
    await runSync();
  } catch (err) {
    if (!(err instanceof ScopeError)) throw err;
    // Google kept the grant without the Drive scope (the box was unticked, or an old
    // grant was reused), so throw the token away, ask again, and retry once.
    const state = useStore.getState();
    state.setSyncMeta({ syncState: 'syncing', syncError: null });
    await requestFreshToken(activeClientId(state));
    await runSync();
  }
};

/** True when some transport is configured: a Google account or an account-free code. */
export const hasTransport = (): boolean =>
  Boolean(activeClientId(useStore.getState()) || useStore.getState().settings.syncCode);

export const scheduleSync = (delay = 6000) => {
  const state = useStore.getState();
  if (!state.autoSync || !hasTransport()) return;
  if (Date.now() < suspendUntil) return;
  if (timer) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    const now = useStore.getState();
    // a connected Google account wins; otherwise fall back to the code copy
    const run = activeClientId(now) ? syncNow() : syncByCodeNow();
    run.catch(() => undefined);
  }, delay);
};

export const connectGoogle = async (override?: string) => {
  const clientId = override?.trim() || activeClientId(useStore.getState());
  if (clientId) useStore.getState().setSyncMeta({ googleClientId: clientId });
  await syncNow();
};

export const startSync = () => {
  if (started) return;
  started = true;
  useStore.subscribe((state, prev) => {
    if (state.tasks !== prev.tasks || state.projects !== prev.projects || state.habits !== prev.habits) {
      scheduleSync();
    }
  });
  const rehydrate = () => {
    useStore.persist.rehydrate()?.catch(() => undefined);
  };
  window.addEventListener('storage', (event) => {
    if (event.key === STORE_KEY) rehydrate();
  });
  const poke = () => {
    rehydrate();
    scheduleSync(1500);
  };
  window.addEventListener('focus', poke);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') poke();
  });
  window.setInterval(() => scheduleSync(0), 120_000);
  const state = useStore.getState();
  if (state.autoSync && hasTransport()) {
    window.setTimeout(() => {
      if (!navigator.onLine) return;
      const now = useStore.getState();
      (activeClientId(now) ? syncNow() : syncByCodeNow()).catch(() => undefined);
    }, 2000);
  }
  window.addEventListener('online', poke);
};

export const syncSummary = () => {
  const s = useStore.getState();
  return { device: s.deviceId, ...stats(), lastBackupAt: s.lastBackupAt, state: s.syncState };
};
