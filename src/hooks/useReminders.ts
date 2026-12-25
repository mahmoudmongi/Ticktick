import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { tr } from '../i18n';
import { playChime } from '../lib/utils';
import { taskReminders } from '../lib/reminders';

export const useReminders = () => {
  const fired = useRef<Set<string>>(new Set());

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const { tasks, settings, toast } = useStore.getState();
      for (const task of tasks) {
        if (task.completed || task.deletedAt || !task.due || !task.time) continue;
        for (const minutes of taskReminders(task)) {
        const at = new Date(`${task.due}T${task.time}`).getTime() - minutes * 60_000;
        const key = `${task.id}:${task.due}:${task.time}:${minutes}`;
        if (now >= at && now - at < 120_000 && !fired.current.has(key)) {
          fired.current.add(key);
          toast(tr(settings.lang, 'reminderToast', { title: task.title }), { tone: 'info' });
          if (settings.sound) playChime();
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(task.title, { body: task.notes || tr(settings.lang, 'reminderToast', { title: '' }) });
            } catch {
              /* notifications can be blocked */
            }
          }
        }
        }
      }
    };
    tick();
    const int = window.setInterval(tick, 20_000);
    return () => window.clearInterval(int);
  }, []);
};
