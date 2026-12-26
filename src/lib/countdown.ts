import type { Countdown } from '../types.ts';
import { diffDays } from './date.ts';

/** Days left until a countdown. Yearly events roll over to the next anniversary. */
export const daysUntil = (countdown: Pick<Countdown, 'date' | 'yearly'>, today: string): number => {
  if (!countdown.yearly) return diffDays(countdown.date, today);
  const [year] = today.split('-');
  let target = `${year}-${countdown.date.slice(5)}`;
  if (target < today) target = `${Number(year) + 1}-${countdown.date.slice(5)}`;
  // 29 February in a non-leap year lands on 1 March
  if (target.slice(5) === '02-29' && new Date(`${target}T00:00:00`).getMonth() !== 1) {
    target = `${target.slice(0, 4)}-03-01`;
  }
  return diffDays(target, today);
};

export const sortCountdowns = (countdowns: Countdown[], today: string) =>
  [...countdowns].sort((a, b) => daysUntil(a, today) - daysUntil(b, today));

/** Bucket used for the card colour. */
export const countdownTone = (days: number) =>
  days < 0 ? 'past' : days === 0 ? 'today' : days <= 7 ? 'soon' : 'later';
