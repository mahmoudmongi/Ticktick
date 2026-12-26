import type { Priority } from '../types';

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

export const PRIORITY_META: Record<Priority, { color: string; key: 'priorityNone' | 'priorityLow' | 'priorityMedium' | 'priorityHigh' }> = {
  0: { color: '#9AA0AB', key: 'priorityNone' },
  1: { color: '#3B82F6', key: 'priorityLow' },
  2: { color: '#E9A23B', key: 'priorityMedium' },
  3: { color: '#E5484D', key: 'priorityHigh' },
};

export const PROJECT_COLORS = [
  '#2D50E6',
  '#12A594',
  '#E5484D',
  '#E9A23B',
  '#8E4EC6',
  '#E0529C',
  '#0EA5A5',
  '#6B7280',
];

const TAG_COLORS = ['#12A594', '#2D50E6', '#8E4EC6', '#E0529C', '#E9A23B', '#4C6EF5'];

/** stable colour per tag so the same tag always reads the same everywhere */
export const tagColor = (tag: string) => {
  let hash = 0;
  for (let i = 0; i < tag.length; i += 1) hash = (hash * 31 + tag.charCodeAt(i)) % 9973;
  return TAG_COLORS[hash % TAG_COLORS.length];
};

export const HABIT_COLORS = ['#2D50E6', '#12A594', '#E9A23B', '#8E4EC6', '#E0529C', '#E5484D'];

export const PROJECT_ICONS = ['list', 'briefcase', 'home', 'book', 'cart', 'heart', 'star', 'code'];
export const HABIT_ICONS = ['droplets', 'book-open', 'dumbbell', 'brain', 'moon', 'footprints', 'apple', 'pen'];

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const isTyping = (el: EventTarget | null) => {
  const node = el as HTMLElement | null;
  if (!node) return false;
  const tag = node.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable;
};

export const downloadFile = (name: string, content: string, type = 'application/json') => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const playChime = () => {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
    setTimeout(() => ctx.close(), 1600);
  } catch {
    /* audio is a nicety, never fatal */
  }
};

export const chunk = <T,>(arr: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};
