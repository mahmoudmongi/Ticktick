import type { TickTickApiPayload } from './importTickTickApi';

/** Asks the Worker to read the whole TickTick account with the user's personal API token. */
export const pullTickTick = async (token: string): Promise<TickTickApiPayload> => {
  const response = await fetch('/api/ticktick/import', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: token.trim() }),
  });
  const data = (await response.json().catch(() => ({}))) as TickTickApiPayload & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `http-${response.status}`);
  return data;
};
