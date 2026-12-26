import type { Habit, Project, Task } from '../types';
import { taskReminders } from './reminders.ts';
import { fmtTime, todayKey } from './date.ts';

const API = '/api/push';
const HORIZON_DAYS = 30;
const HABIT_DAYS = 10;
const DIGEST_DAYS = 7;
const MAX_ITEMS = 200;

export interface PushItem {
  id: string;
  at: number;
  title: string;
  body: string;
  url: string;
  kind?: 'task' | 'habit' | 'digest';
  ref?: string;
  /** minutes between re-notifications until the task is completed */
  repeat?: number;
  /** stop repeating after this timestamp */
  until?: number;
}

export interface PushOptions {
  lang: 'ar' | 'en';
  now?: number;
  habits?: Habit[];
  digestTime?: string | null;
  /** HH:MM window in which notifications are held back */
  quiet?: { from: string; to: string } | null;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

export const inQuietHours = (at: number, quiet: { from: string; to: string }) => {
  const from = toMinutes(quiet.from);
  const to = toMinutes(quiet.to);
  if (from === to) return false;
  const date = new Date(at);
  const minute = date.getHours() * 60 + date.getMinutes();
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
};

export const pushSupported = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

export const pushPermission = (): NotificationPermission | 'unsupported' =>
  typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

const urlBase64ToBytes = (value: string) => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
};

export const currentSubscription = async () => {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
};

const post = (path: string, body: unknown) =>
  fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export const enablePush = async (deviceId: string) => {
  if (!pushSupported()) throw new Error('unsupported');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('denied');

  const response = await fetch(`${API}/key`);
  if (!response.ok) throw new Error('not-configured');
  const { key } = (await response.json()) as { key: string };

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToBytes(key),
    }));

  const payload = subscription.toJSON() as { endpoint?: string; keys?: { p256dh: string; auth: string } };
  const saved = await post('subscribe', {
    deviceId,
    subscription: { endpoint: payload.endpoint, keys: payload.keys },
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    label: navigator.platform,
  });
  if (!saved.ok) throw new Error('subscribe-failed');
  return subscription;
};

export const disablePush = async (deviceId: string) => {
  const subscription = await currentSubscription();
  await subscription?.unsubscribe().catch(() => undefined);
  await post('unsubscribe', { deviceId }).catch(() => undefined);
};

export const syncPushSchedule = async (deviceId: string, items: PushItem[]) => {
  const response = await post('schedule', { deviceId, items });
  return response.ok;
};

export const sendTestPush = async (deviceId: string, title: string, body: string) => {
  const response = await post('test', { deviceId, title, body, url: '/' });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? 'test-failed');
  return response.json();
};

/** Turns tasks + their reminders into the notification list the Worker polls. */
export const buildPushItems = (tasks: Task[], projects: Project[], options: PushOptions): PushItem[] => {
  const { lang, now = Date.now(), habits = [], digestTime = null, quiet = null } = options;
  const today = todayKey();
  const horizon = now + HORIZON_DAYS * 86_400_000;
  const projectName = (id: string | null) => projects.find((p) => p.id === id && !p.deletedAt)?.name ?? '';
  const items: PushItem[] = [];

  for (const task of tasks) {
    if (task.deletedAt || task.completed || task.wontDo || !task.due) continue;
    if (task.due < today && !task.time) continue;

    const base = new Date(`${task.due}T${task.time || '09:00'}`);
    const offsets = taskReminders(task).filter((value) => Number.isFinite(value));
    const schedule = offsets.length ? offsets : [0];
    const list = projectName(task.projectId);
    const body = [list, task.time ? fmtTime(task.time, lang) : null].filter(Boolean).join(' · ');

    for (const offset of schedule) {
      const at = base.getTime() - offset * 60_000;
      if (at <= now + 15_000 || at > horizon) continue;
      items.push({
        id: `${task.id}:${offset}`,
        at,
        title: task.title,
        body,
        url: `/?task=${task.id}`,
        kind: 'task',
        ref: task.id,
        repeat: task.reminderRepeat,
        until: task.reminderRepeat ? base.getTime() + 24 * 3_600_000 : undefined,
      });
    }
  }

  for (const habit of habits) {
    if (habit.deletedAt || !habit.reminderTime) continue;
    const body = lang === 'ar' ? 'وقت عادتك — سجّلها دلوقتي' : 'Habit time — log it now';
    const start = new Date(`${today}T00:00`);
    for (let day = 0; day < HABIT_DAYS; day++) {
      const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(
        start.getDate(),
      ).padStart(2, '0')}`;
      const at = new Date(`${key}T${habit.reminderTime}`).getTime();
      if ((habit.log[key] ?? 0) < Math.max(1, habit.perDay ?? 1) && at > now + 15_000 && at <= horizon) {
        items.push({
          id: `${habit.id}:habit:${key}`,
          at,
          title: habit.name,
          body,
          url: `/?habit=${habit.id}`,
          kind: 'habit',
          ref: habit.id,
        });
      }
      start.setDate(start.getDate() + 1);
    }
  }

  if (digestTime) {
    const start = new Date(`${today}T00:00`);
    for (let day = 0; day < DIGEST_DAYS; day++) {
      const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(
        start.getDate(),
      ).padStart(2, '0')}`;
      const at = new Date(`${key}T${digestTime}`).getTime();
      if (at > now + 15_000 && at <= horizon) {
        const due = tasks.filter((task) => !task.deletedAt && !task.completed && !task.wontDo && task.due === key);
        if (due.length) {
          const urgent = due.filter((task) => task.priority >= 3).length;
          const body =
            lang === 'ar'
              ? `${due.length} ${due.length === 1 ? 'مهمة' : 'مهام'} النهاردة${urgent ? ` · ${urgent} عاجلة` : ''}`
              : `${due.length} ${due.length === 1 ? 'task' : 'tasks'} today${urgent ? ` · ${urgent} urgent` : ''}`;
          items.push({
            id: `digest:${key}`,
            at,
            title: lang === 'ar' ? 'مهام النهاردة' : "Today's tasks",
            body,
            url: '/?view=today',
            kind: 'digest',
          });
        }
      }
      start.setDate(start.getDate() + 1);
    }
  }

  const audible = quiet ? items.filter((item) => item.id.includes(':sn') || !inQuietHours(item.at, quiet)) : items;
  return audible.sort((a, b) => a.at - b.at).slice(0, MAX_ITEMS);
};
