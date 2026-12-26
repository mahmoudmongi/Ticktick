import { useEffect, useState } from 'react';
import type { CalendarFeed } from '../types.ts';
import { eventDays, type IcsEvent } from './ics.ts';

const TTL = 15 * 60_000;
const cacheKey = (url: string) => `maham:feed:${url}`;

const readCache = (url: string): IcsEvent[] | null => {
  try {
    const raw = sessionStorage.getItem(cacheKey(url));
    if (!raw) return null;
    const { at, events } = JSON.parse(raw) as { at: number; events: IcsEvent[] };
    return Date.now() - at > TTL ? null : events;
  } catch {
    return null;
  }
};

const writeCache = (url: string, events: IcsEvent[]) => {
  try {
    sessionStorage.setItem(cacheKey(url), JSON.stringify({ at: Date.now(), events }));
  } catch {
    /* storage is full; the next render refetches */
  }
};

export const loadFeed = async (url: string): Promise<IcsEvent[]> => {
  const cached = readCache(url);
  if (cached) return cached;
  const response = await fetch(`/api/ics?url=${encodeURIComponent(url)}`);
  if (!response.ok) throw new Error(`feed ${response.status}`);
  const body = (await response.json()) as { events?: IcsEvent[] };
  const events = body.events ?? [];
  writeCache(url, events);
  return events;
};

/** external calendar events for the whole subscription list, refreshed when it changes */
export const useFeedEvents = (feeds: CalendarFeed[] | undefined) => {
  const [events, setEvents] = useState<IcsEvent[]>([]);
  const signature = (feeds ?? []).map((f) => f.url).join('|');

  useEffect(() => {
    const urls = signature ? signature.split('|') : [];
    if (!urls.length) {
      setEvents([]);
      return;
    }
    let alive = true;
    Promise.all(urls.map((url) => loadFeed(url).catch(() => [] as IcsEvent[]))).then((lists) => {
      if (alive) setEvents(lists.flat());
    });
    return () => {
      alive = false;
    };
  }, [signature]);

  return events;
};

export const eventsByDay = (events: IcsEvent[]): Map<string, IcsEvent[]> => {
  const map = new Map<string, IcsEvent[]>();
  for (const event of events) {
    for (const day of eventDays(event)) {
      const list = map.get(day) ?? [];
      list.push(event);
      map.set(day, list);
    }
  }
  return map;
};
