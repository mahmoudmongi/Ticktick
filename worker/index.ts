import { parseIcs } from '../src/lib/ics.ts';

interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  PUSH: KVNamespace;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  GOOGLE_CLIENT_ID?: string;
  /** value of the meta tag Google Search Console hands out for site verification */
  GOOGLE_SITE_VERIFICATION?: string;
}

interface PushItem {
  id: string;
  at: number;
  title: string;
  body: string;
  url: string;
  kind?: 'task' | 'habit' | 'digest';
  ref?: string;
  /** minutes between re-notifications for a constant reminder */
  repeat?: number;
  /** stop repeating after this timestamp */
  until?: number;
}

interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

interface DeviceRecord {
  subscription: Subscription;
  tz: string;
  label: string;
  updatedAt: number;
  items: PushItem[];
  sent: string[];
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...CORS } });

const text = (encoder: TextEncoder, value: string) => encoder.encode(value);

const b64uDecode = (value: string) => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
};

const b64uEncode = (buffer: ArrayBuffer | Uint8Array) => {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const concat = (...parts: Uint8Array[]) => {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) => {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
};

/** RFC 8291 aes128gcm payload for one subscription. */
const encryptPayload = async (payload: string, subscription: Subscription) => {
  const encoder = new TextEncoder();
  const uaPublic = b64uDecode(subscription.keys.p256dh);
  const authSecret = b64uDecode(subscription.keys.auth);

  const ephemeral = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const rawPublic = (await crypto.subtle.exportKey('raw', ephemeral.publicKey)) as ArrayBuffer;
  const asPublic = new Uint8Array(rawPublic);
  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic.buffer as ArrayBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  // workers-types spells the peer key `$public`; the runtime takes `public`
  const params = { name: 'ECDH', public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(params, ephemeral.privateKey, 256));

  const ikm = await hkdf(
    authSecret,
    shared,
    concat(text(encoder, 'WebPush: info\0'), uaPublic, asPublic),
    32,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, text(encoder, 'Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, text(encoder, 'Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const padded = concat(text(encoder, payload), new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded));

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  return concat(salt, recordSize, new Uint8Array([asPublic.length]), asPublic, cipher);
};

const vapidHeaders = async (env: Env, endpoint: string) => {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) throw new Error('missing-vapid');
  const publicBytes = b64uDecode(env.VAPID_PUBLIC_KEY);
  const privateBytes = b64uDecode(env.VAPID_PRIVATE_KEY);
  const key = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: b64uEncode(publicBytes.slice(1, 33)),
      y: b64uEncode(publicBytes.slice(33, 65)),
      d: b64uEncode(privateBytes),
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const encoder = new TextEncoder();
  const header = b64uEncode(text(encoder, JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64uEncode(
    text(
      encoder,
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 6 * 3600,
        sub: env.VAPID_SUBJECT || 'mailto:noreply@example.com',
      }),
    ),
  );
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    text(encoder, `${header}.${claims}`),
  );
  return {
    Authorization: `vapid t=${header}.${claims}.${b64uEncode(signature)}, k=${env.VAPID_PUBLIC_KEY}`,
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: '86400',
  };
};

const sendPush = async (env: Env, subscription: Subscription, payload: unknown) => {
  const body = await encryptPayload(JSON.stringify(payload), subscription);
  const headers = await vapidHeaders(env, subscription.endpoint);
  return fetch(subscription.endpoint, { method: 'POST', headers, body });
};

const readRecord = async (env: Env, deviceId: string) => {
  const raw = await env.PUSH.get(`sub:${deviceId}`);
  return raw ? (JSON.parse(raw) as DeviceRecord) : null;
};

const writeRecord = async (env: Env, deviceId: string, record: DeviceRecord) => {
  await env.PUSH.put(`sub:${deviceId}`, JSON.stringify(record));
};

const handleApi = async (request: Request, env: Env, url: URL) => {
  const route = url.pathname.replace('/api/push/', '');
  const body = request.method === 'POST' ? ((await request.json().catch(() => ({}))) as Record<string, unknown>) : {};

  if (route === 'key') {
    if (!env.VAPID_PUBLIC_KEY) return json({ error: 'not-configured' }, 503);
    return json({ key: env.VAPID_PUBLIC_KEY });
  }

  if (route === 'subscribe') {
    const deviceId = String(body.deviceId ?? '');
    const subscription = body.subscription as Subscription | undefined;
    if (!deviceId || !subscription?.endpoint) return json({ error: 'bad-request' }, 400);
    const existing = await readRecord(env, deviceId);
    await writeRecord(env, deviceId, {
      subscription,
      tz: String(body.tz ?? 'UTC'),
      label: String(body.label ?? 'device'),
      updatedAt: Date.now(),
      items: existing?.items ?? [],
      sent: existing?.sent ?? [],
    });
    return json({ ok: true });
  }

  if (route === 'schedule') {
    const deviceId = String(body.deviceId ?? '');
    const items = Array.isArray(body.items) ? (body.items as PushItem[]) : [];
    const existing = await readRecord(env, deviceId);
    if (!existing) return json({ error: 'unknown-device' }, 404);
    const keep = new Set(items.map((item) => `${item.id}@${item.at}`));
    // keep the repeats the cron queued so a client refresh does not silence them
    const queued = existing.items.filter((item) => item.repeat && item.at > Date.now());
    await writeRecord(env, deviceId, {
      ...existing,
      updatedAt: Date.now(),
      items: [...items, ...queued].slice(0, 400),
      sent: existing.sent.filter((key) => keep.has(key)).slice(-400),
    });
    return json({ ok: true, count: items.length });
  }

  if (route === 'snooze') {
    const endpoint = String(body.endpoint ?? '');
    const item = body.item as PushItem | undefined;
    const minutes = Math.min(1440, Math.max(1, Number(body.minutes ?? 30)));
    if (!endpoint || !item?.id) return json({ error: 'bad-request' }, 400);

    const list = await env.PUSH.list({ prefix: 'sub:' });
    for (const entry of list.keys) {
      const deviceId = entry.name.slice(4);
      const record = await readRecord(env, deviceId);
      if (!record || record.subscription.endpoint !== endpoint) continue;
      const at = Date.now() + minutes * 60_000;
      record.items = [
        ...record.items,
        { ...item, id: `${item.id}:sn${at}`, at },
      ].slice(-400);
      await writeRecord(env, deviceId, record);
      return json({ ok: true, at });
    }
    return json({ error: 'unknown-device' }, 404);
  }

  if (route === 'unsubscribe') {
    const deviceId = String(body.deviceId ?? '');
    if (deviceId) await env.PUSH.delete(`sub:${deviceId}`);
    return json({ ok: true });
  }

  if (route === 'test') {
    const deviceId = String(body.deviceId ?? '');
    const record = await readRecord(env, deviceId);
    if (!record) return json({ error: 'unknown-device' }, 404);
    const response = await sendPush(env, record.subscription, {
      title: String(body.title ?? 'My ToDo List'),
      body: String(body.body ?? ''),
      url: String(body.url ?? '/'),
      tag: 'maham-test',
    });
    return json({ ok: response.ok, status: response.status, detail: await response.text().catch(() => '') });
  }

  return json({ error: 'not-found' }, 404);
};

/** proxy + parse an external .ics feed so the app can subscribe to it without CORS */
const handleFeed = async (url: URL): Promise<Response> => {
  const target = url.searchParams.get('url');
  if (!target) return json({ error: 'missing-url' }, 400);
  let feed: URL;
  try {
    feed = new URL(target);
  } catch {
    return json({ error: 'bad-url' }, 400);
  }
  if (feed.protocol !== 'https:' && feed.protocol !== 'http:') return json({ error: 'bad-protocol' }, 400);

  const upstream = await fetch(feed.toString(), {
    headers: { accept: 'text/calendar, text/plain;q=0.8' },
    // calendars are public documents; keep the proxy short-lived
    cf: { cacheTtl: 900, cacheEverything: true },
  } as RequestInit);
  if (!upstream.ok) return json({ error: 'upstream', status: upstream.status }, 502);

  const text = await upstream.text();
  if (text.length > 2_000_000) return json({ error: 'too-large' }, 413);
  return json({ events: parseIcs(text) });
};

/** Codes are generated client-side (24 hex chars); anything else is a typo or a probe. */
const TICKTICK_API = 'https://api.ticktick.com/open/v1';
const TICKTICK_TOKEN = /^[A-Za-z0-9._~+/=-]{10,600}$/;

/**
 * Pulls a whole TickTick account (projects, inbox, notes) through their Open API and
 * hands the JSON to the app, so nothing has to be found on a drive. The token is used
 * for this one call and is never written anywhere.
 */
const handleTickTickImport = async (request: Request): Promise<Response> => {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  let token = '';
  try {
    const body = (await request.json()) as { token?: string };
    token = String(body.token ?? '').trim();
  } catch {
    return json({ error: 'bad-body' }, 400);
  }
  if (!TICKTICK_TOKEN.test(token)) return json({ error: 'bad-token' }, 400);

  const auth = { authorization: `Bearer ${token}` };
  const listResponse = await fetch(`${TICKTICK_API}/project?limit=200`, { headers: auth });
  if (listResponse.status === 401 || listResponse.status === 403) return json({ error: 'unauthorized' }, 401);
  if (!listResponse.ok) return json({ error: `ticktick-${listResponse.status}` }, 502);
  const listed = (await listResponse.json()) as { id?: string }[];
  const ids = ['inbox', ...listed.map((project) => project.id).filter((id): id is string => Boolean(id))].slice(0, 60);

  const blocks: unknown[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    const settled = await Promise.all(
      batch.map(async (id) => {
        try {
          const response = await fetch(`${TICKTICK_API}/project/${encodeURIComponent(id)}/data`, { headers: auth });
          return response.ok ? await response.json() : null;
        } catch {
          return null;
        }
      }),
    );
    blocks.push(...settled.filter(Boolean));
  }
  const inbox = blocks.find((block) => (block as { project?: { id?: string } }).project?.id === 'inbox');
  return json({
    projects: blocks.filter((block) => block !== inbox),
    ...(inbox ? { inbox } : {}),
    fetchedAt: Date.now(),
  });
};

const VAULT_CODE = /^[a-z0-9]{12,64}$/i;
const VAULT_MAX_BYTES = 4_000_000;

/**
 * Account-free sync: the code itself is the secret, so a copy on another device only
 * needs the code. Writes are versioned so two devices editing offline merge instead of
 * overwriting each other.
 */
const handleVault = async (request: Request, env: Env, url: URL): Promise<Response> => {
  const code = url.pathname.slice('/api/vault/'.length);
  if (!VAULT_CODE.test(code)) return json({ error: 'bad-code' }, 400);
  const key = `vault:${code.toLowerCase()}`;
  const notFound = json({ error: 'empty' }, 404);

  if (request.method === 'GET') {
    const raw = await env.PUSH.get(key);
    if (!raw) return notFound;
    return new Response(raw, {
      headers: { ...JSON_HEADERS, ...CORS, 'cache-control': 'no-store' },
    });
  }

  if (request.method !== 'PUT') return json({ error: 'method' }, 405);

  const text = await request.text();
  if (text.length > VAULT_MAX_BYTES) return json({ error: 'too-large' }, 413);
  let body: { baseRev?: unknown; snapshot?: unknown };
  try {
    body = JSON.parse(text) as { baseRev?: unknown; snapshot?: unknown };
  } catch {
    return json({ error: 'bad-json' }, 400);
  }
  if (!body || typeof body !== 'object' || typeof body.snapshot !== 'object' || body.snapshot === null) {
    return json({ error: 'bad-body' }, 400);
  }

  const raw = await env.PUSH.get(key);
  const current = raw ? (JSON.parse(raw) as { rev?: number }) : null;
  const rev = typeof current?.rev === 'number' ? current.rev : 0;
  const baseRev = typeof body.baseRev === 'number' ? body.baseRev : rev;
  if (baseRev !== rev) {
    // the other device moved on; hand back its copy so the caller can merge and retry
    return json({ error: 'conflict', doc: current }, 409);
  }

  const doc = { rev: rev + 1, updatedAt: Date.now(), snapshot: body.snapshot };
  await env.PUSH.put(key, JSON.stringify(doc));
  return json({ rev: doc.rev, updatedAt: doc.updatedAt });
};

/** The variable may hold the meta tag, the bare token, or the google<token>.html file name. */
const siteVerification = (env: Env): { mode: 'tag' | 'file' | null; token: string; file: string } => {
  const raw = env.GOOGLE_SITE_VERIFICATION?.trim();
  if (!raw) return { mode: null, token: '', file: '' };
  const fromTag = raw.match(/content=["']?([^"'\s>]+)/i)?.[1];
  const value = (fromTag ?? raw).replace(/["'<>]/g, '');
  if (/\.html$/i.test(value)) return { mode: 'file', token: '', file: value.replace(/^.*\//, '') };
  return { mode: 'tag', token: value, file: '' };
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (url.pathname === '/api/config') {
      // Public runtime config: lets the owner set the OAuth client in the dashboard
      // without rebuilding, and every visitor signs in with one tap.
      return new Response(
        JSON.stringify({
          googleClientId: env.GOOGLE_CLIENT_ID?.trim() || null,
          siteVerification: siteVerification(env).mode,
        }),
        { headers: { ...JSON_HEADERS, 'cache-control': 'public, max-age=300' } },
      );
    }
    if (url.pathname === '/api/ics') {
      try {
        return await handleFeed(url);
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : 'error' }, 500);
      }
    }
    if (url.pathname === '/api/ticktick/import') {
      try {
        return await handleTickTickImport(request);
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : 'error' }, 500);
      }
    }
    if (url.pathname.startsWith('/api/vault/')) {
      try {
        return await handleVault(request, env, url);
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : 'error' }, 500);
      }
    }
    if (url.pathname.startsWith('/api/push/')) {
      try {
        return await handleApi(request, env, url);
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : 'error' }, 500);
      }
    }
    const verification = siteVerification(env);

    // Search Console's "HTML file" check. Only the configured file answers, so a made-up
    // name still 404s instead of pretending every google*.html exists.
    const googleFile = url.pathname.match(/^\/(google[0-9a-zA-Z_-]{6,})\.html$/);
    if (googleFile) {
      if (verification.file === `${googleFile[1]}.html`) {
        return new Response(`google-site-verification: ${verification.file}`, {
          headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
      // otherwise serve the real file from the assets, if the owner committed one
      return env.ASSETS.fetch(request);
    }

    if (verification.token && (url.pathname === '/' || url.pathname === '/index.html')) {
      const asset = await env.ASSETS.fetch(request);
      const html = await asset.text();
      const tag = `<meta name="google-site-verification" content="${verification.token}" />`;
      const headers = new Headers(asset.headers);
      headers.delete('content-length');
      headers.delete('etag');
      headers.set('cache-control', 'no-store');
      return new Response(html.replace('</head>', `${tag}</head>`), { status: asset.status, headers });
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    if (!env.PUSH) return;
    const now = Date.now();
    const list = await env.PUSH.list({ prefix: 'sub:' });
    for (const entry of list.keys) {
      const deviceId = entry.name.slice(4);
      const record = await readRecord(env, deviceId);
      if (!record) continue;

      const due = record.items.filter((item) => {
        const key = `${item.id}@${item.at}`;
        return item.at <= now && item.at > now - 15 * 60_000 && !record.sent.includes(key);
      });
      if (!due.length) continue;

      let stale = false;
      for (const item of due) {
        try {
          const response = await sendPush(env, record.subscription, {
            title: item.title,
            body: item.body,
            url: item.url,
            tag: item.id,
            at: item.at,
            kind: item.kind,
            ref: item.ref,
            item,
          });
          if (response.status === 404 || response.status === 410) {
            stale = true;
            break;
          }
        } catch {
          stale = true;
          break;
        }
        record.sent.push(`${item.id}@${item.at}`);

        // constant reminder: queue the next nudge while the task stays open
        const repeat = Number(item.repeat ?? 0);
        if (repeat > 0) {
          const next = item.at + repeat * 60_000;
          const until = Number(item.until ?? 0);
          if (next > now && (!until || next <= until)) {
            record.items.push({ ...item, id: `${item.id}:r${next}`, at: next });
          }
        }
      }

      if (stale) {
        await env.PUSH.delete(`sub:${deviceId}`);
        continue;
      }
      record.sent = record.sent.slice(-400);
      record.items = record.items.filter((item) => item.at > now - 60 * 60_000);
      await writeRecord(env, deviceId, record);
    }
  },
};
