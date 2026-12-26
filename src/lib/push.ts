import type { Project, Task } from '../types';
import { taskReminders } from './reminders.ts';
import { fmtTime, todayKey } from './date.ts';

const API = '/api/push';
const HORIZON_DAYS = 30;
const MAX_ITEMS = 200;

export interface PushItem {
  id: string;
  at: number;
  title: string;
  body: string;
  url: string;
}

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
export const buildPushItems = (
  tasks: Task[],
  projects: Project[],
  lang: 'ar' | 'en',
  now = Date.now(),
): PushItem[] => {
  const today = todayKey();
  const horizon = now + HORIZON_DAYS * 86_400_000;
  const projectName = (id: string | null) => projects.find((p) => p.id === id && !p.deletedAt)?.name ?? '';
  const items: PushItem[] = [];

  for (const task of tasks) {
    if (task.deletedAt || task.completed || !task.due) continue;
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
      });
    }
  }

  return items.sort((a, b) => a.at - b.at).slice(0, MAX_ITEMS);
};
