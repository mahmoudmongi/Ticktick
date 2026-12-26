declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: { access_token?: string; expires_in?: number; error?: string }) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => { requestAccessToken: (override?: { prompt?: string }) => void };
        };
      };
    };
  }
}

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email openid';
const TOKEN_KEY = 'maham-google-token';

interface Token {
  accessToken: string;
  expiresAt: number;
  email: string | null;
}

let token: Token | null = null;
let scriptPromise: Promise<void> | null = null;

export const loadGis = () => {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Identity Services'));
    document.head.appendChild(script);
  });
  return scriptPromise;
};

const readCached = (): Token | null => {
  if (token && token.expiresAt > Date.now() + 30_000) return token;
  try {
    // Kept across restarts so the app can resume syncing without a popup;
    // the token is short-lived (1h) and scoped to Drive's app folder.
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Token;
    if (parsed.expiresAt > Date.now() + 30_000) {
      token = parsed;
      return parsed;
    }
  } catch {
    /* ignored */
  }
  return null;
};

const store = (t: Token) => {
  token = t;
  try {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  } catch {
    /* ignored */
  }
};

const fetchEmail = async (accessToken: string): Promise<string | null> => {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: string };
    return data.email ?? null;
  } catch {
    return null;
  }
};

// select_account keeps the chooser open so a second Google account can be picked.
const PROMPT_MANUAL = 'select_account consent';

export const requestToken = async (clientId: string, silent = false): Promise<Token> => {
  if (!clientId) throw new Error('missing-client-id');
  await loadGis();
  const cached = readCached();
  if (cached) return cached;

  return new Promise<Token>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      prompt: silent ? 'none' : PROMPT_MANUAL,
      callback: async (resp) => {
        if (!resp.access_token) {
          reject(new Error(resp.error ?? 'no-token'));
          return;
        }
        const t: Token = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in ?? 3600) * 1000,
          email: null,
        };
        t.email = await fetchEmail(t.accessToken);
        store(t);
        resolve(t);
      },
      error_callback: (err) => reject(new Error(err.type ?? 'oauth-error')),
    });
    client.requestAccessToken({ prompt: silent ? 'none' : PROMPT_MANUAL });
  });
};

export const ensureToken = async (clientId: string): Promise<Token> => {
  const cached = readCached();
  if (cached) return cached;
  try {
    return await requestToken(clientId, true);
  } catch {
    return await requestToken(clientId, false);
  }
};

/** Drops the cached grant and asks again, so a token missing the Drive scope is replaced. */
export const requestFreshToken = async (clientId: string): Promise<Token> => {
  forgetToken();
  return requestToken(clientId, false);
};

export const forgetToken = () => {
  token = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignored */
  }
};

export const hasToken = () => !!readCached();
export const currentEmail = () => readCached()?.email ?? null;
