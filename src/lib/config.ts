export interface PublicConfig {
  googleClientId: string | null;
}

/**
 * The deployed Worker hands out its own OAuth client so visitors never see a
 * Client ID field. Build-time env is the fallback for `vite preview`/offline.
 */
export const loadPublicConfig = async (): Promise<PublicConfig | null> => {
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { googleClientId?: string | null };
    const id = typeof data.googleClientId === 'string' ? data.googleClientId.trim() : '';
    return { googleClientId: /\.apps\.googleusercontent\.com$/.test(id) ? id : null };
  } catch {
    return null;
  }
};

export const activeClientId = (state: { googleClientId?: string; builtinClientId?: string }) =>
  (state.googleClientId ?? '').trim() || (state.builtinClientId ?? '').trim();

export const buildClientId = () => {
  const id = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
  return /\.apps\.googleusercontent\.com$/.test(id) ? id : '';
};
