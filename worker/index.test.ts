import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.ts';

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

const decode = (value: string) => new Uint8Array(Buffer.from(value, 'base64url'));

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) => {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
};

/** Decrypts an aes128gcm Web Push body the way a browser would. */
const decrypt = async (body: Uint8Array, uaPrivate: CryptoKey, uaPublic: Uint8Array, authSecret: Uint8Array) => {
  const salt = body.slice(0, 16);
  const idLength = body[20];
  const asPublic = body.slice(21, 21 + idLength);
  const cipher = body.slice(21 + idLength);

  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaPrivate, 256),
  );

  const ikm = await hkdf(authSecret, shared, concat(new TextEncoder().encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, cipher));
  const end = plain[plain.length - 1] === 2 ? plain.length - 1 : plain.length;
  return JSON.parse(new TextDecoder().decode(plain.slice(0, end)));
};

test('a due reminder is delivered as a Web Push notification titled with the task', async () => {
  // a browser-side subscription
  const ua = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));

  // VAPID identity for the worker
  const vapid = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
  ])) as CryptoKeyPair;
  const vapidPublic = new Uint8Array(await crypto.subtle.exportKey('raw', vapid.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', vapid.privateKey);

  const store = new Map<string, string>();
  const env = {
    PUSH: {
      get: async (key: string) => store.get(key) ?? null,
      put: async (key: string, value: string) => void store.set(key, value),
      delete: async (key: string) => void store.delete(key),
      list: async () => ({ keys: [...store.keys()].map((name) => ({ name })) }),
    },
    VAPID_PUBLIC_KEY: b64u(vapidPublic),
    VAPID_PRIVATE_KEY: b64u(decode(jwk.d!)),
    VAPID_SUBJECT: 'mailto:test@example.com',
    ASSETS: { fetch: async () => new Response('asset') },
  } as never;

  const call = (path: string, body: unknown) =>
    worker.fetch(
      new Request(`https://app.test/api/push/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      env,
    );

  const subscribed = await call('subscribe', {
    deviceId: 'dev-1',
    subscription: { endpoint: 'https://push.test/abc', keys: { p256dh: b64u(uaPublic), auth: b64u(authSecret) } },
  });
  assert.equal(subscribed.status, 200);

  const due = Date.now() - 60_000;
  await call('schedule', {
    deviceId: 'dev-1',
    items: [{ id: 'task-1:0', at: due, title: 'مراجعة تقرير المبيعات', body: 'العمل · 10:00 ص', url: '/?task=task-1' }],
  });

  const captured: { url: string; init: RequestInit }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    captured.push({ url, init });
    return new Response('', { status: 201 });
  }) as typeof fetch;

  try {
    await worker.scheduled({} as never, env);
  } finally {
    globalThis.fetch = realFetch;
  }

  assert.equal(captured.length, 1);
  assert.equal(captured[0].url, 'https://push.test/abc');
  const headers = captured[0].init.headers as Record<string, string>;
  assert.match(headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
  assert.equal(headers['Content-Encoding'], 'aes128gcm');

  const payload = await decrypt(captured[0].init.body as Uint8Array, ua.privateKey, uaPublic, authSecret);
  assert.equal(payload.title, 'مراجعة تقرير المبيعات');
  assert.equal(payload.body, 'العمل · 10:00 ص');
  assert.equal(payload.url, '/?task=task-1');

  // the same reminder is not sent twice
  globalThis.fetch = (async () => new Response('', { status: 201 })) as typeof fetch;
  try {
    await worker.scheduled({} as never, env);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(captured.length, 1);
});

test('a snoozed notification is re-queued for later on the same device', async () => {
  const store = new Map<string, string>();
  const env = {
    PUSH: {
      get: async (key: string) => store.get(key) ?? null,
      put: async (key: string, value: string) => void store.set(key, value),
      delete: async (key: string) => void store.delete(key),
      list: async ({ prefix }: { prefix?: string } = {}) => ({
        keys: [...store.keys()].filter((name) => !prefix || name.startsWith(prefix)).map((name) => ({ name })),
      }),
    },
    ASSETS: { fetch: async () => new Response('asset') },
  } as never;

  const call = (path: string, body: unknown) =>
    worker.fetch(
      new Request(`https://app.test/api/push/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      env,
    );

  await call('subscribe', {
    deviceId: 'dev-9',
    subscription: { endpoint: 'https://push.test/xyz', keys: { p256dh: 'a', auth: 'b' } },
  });
  await call('schedule', {
    deviceId: 'dev-9',
    items: [{ id: 'task-9:0', at: Date.now() + 3_600_000, title: 'تقرير', body: '', url: '/?task=task-9' }],
  });

  const item = { id: 'task-9:0', at: Date.now() - 1000, title: 'تقرير', body: '', url: '/?task=task-9' };
  const response = await call('snooze', { endpoint: 'https://push.test/xyz', item, minutes: 30 });
  assert.equal(response.status, 200);

  const record = JSON.parse(store.get('sub:dev-9')!);
  const snoozed = record.items.find((entry: { id: string }) => entry.id.startsWith('task-9:0:sn'));
  assert.ok(snoozed, 'snoozed copy stored');
  const delay = snoozed.at - Date.now();
  assert.ok(delay > 29 * 60_000 && delay <= 30 * 60_000, `snooze delay was ${delay}`);

  const unknown = await call('snooze', { endpoint: 'https://push.test/nope', item, minutes: 30 });
  assert.equal(unknown.status, 404);
});

test('the ics proxy rejects bad input and parses a real feed', async () => {
  const env = { ASSETS: { fetch: () => new Response('asset') } } as never;
  const call = (query: string) => worker.fetch(new Request(`https://app.test/api/ics${query}`), env);

  assert.equal((await call('')).status, 400);
  assert.equal((await call('?url=not-a-url')).status, 400);
  assert.equal((await call('?url=ftp://example.com/x.ics')).status, 400);

  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:عيد ميلاد', 'DTSTART;VALUE=DATE:20270101', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'),
      { status: 200 },
    )) as typeof fetch;
  try {
    const response = await call('?url=https://example.com/cal.ics');
    assert.equal(response.status, 200);
    const body = (await response.json()) as { events: { title: string; start: string }[] };
    assert.deepEqual(body.events.map((e) => [e.title, e.start]), [['عيد ميلاد', '2027-01-01']]);
  } finally {
    globalThis.fetch = original;
  }
});

test('the public config endpoint exposes the deployment client or null', async () => {
  const bare = { ASSETS: { fetch: () => new Response('asset') } } as never;
  const withId = {
    ASSETS: { fetch: () => new Response('asset') },
    GOOGLE_CLIENT_ID: ' 123-abc.apps.googleusercontent.com ',
  } as never;

  const empty = await worker.fetch(new Request('https://app.test/api/config'), bare);
  assert.deepEqual(await empty.json(), { googleClientId: null, siteVerification: null });

  const set = await worker.fetch(new Request('https://app.test/api/config'), withId);
  assert.deepEqual(await set.json(), { googleClientId: '123-abc.apps.googleusercontent.com', siteVerification: null });
});

const assets = (body = '<html><head><title>My ToDo List</title></head><body>app</body></html>') =>
  ({ ASSETS: { fetch: () => new Response(body) } }) as never;

test('the configured verification file is served and other names fall back to the assets', async () => {
  const env = { ...(assets() as object), GOOGLE_SITE_VERIFICATION: 'google1a2b3c4d5e6f.html' } as never;
  const file = await worker.fetch(new Request('https://app.test/google1a2b3c4d5e6f.html'), env);
  assert.equal(await file.text(), 'google-site-verification: google1a2b3c4d5e6f.html');

  const other = await worker.fetch(new Request('https://app.test/googleffffffffffffffff.html'), env);
  assert.match(await other.text(), /<body>app<\/body>/); // the assets decide what exists
});

test('a pasted meta tag is injected into the shell and reported by the config endpoint', async () => {
  const env = {
    ...(assets() as object),
    GOOGLE_SITE_VERIFICATION: '<meta name="google-site-verification" content="tok-123" />',
  } as never;
  const html = await (await worker.fetch(new Request('https://app.test/'), env)).text();
  assert.match(html, /<meta name="google-site-verification" content="tok-123" \/><\/head>/);

  const config = (await (await worker.fetch(new Request('https://app.test/api/config'), env)).json()) as {
    siteVerification: string | null;
  };
  assert.equal(config.siteVerification, 'tag');
});

const memoryKv = () => {
  const store = new Map<string, string>();
  return {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => void store.set(key, value),
    delete: async (key: string) => void store.delete(key),
    list: async () => ({ keys: [...store.keys()].map((name) => ({ name })) }),
  };
};

test('a sync code stores, versions and returns the copy without any account', async () => {
  const env = { ...(assets() as object), PUSH: memoryKv() } as never;
  const code = 'a'.repeat(24);
  const url = `https://app.test/api/vault/${code}`;

  const empty = await worker.fetch(new Request(url), env);
  assert.equal(empty.status, 404);

  const put = (body: unknown) =>
    worker.fetch(new Request(url, { method: 'PUT', body: JSON.stringify(body) }), env);

  const first = await put({ baseRev: 0, snapshot: { tasks: [{ id: 't1' }] } });
  assert.equal(first.status, 200);
  assert.equal(((await first.json()) as { rev: number }).rev, 1);

  const read = await worker.fetch(new Request(url), env);
  const doc = (await read.json()) as { rev: number; snapshot: { tasks: { id: string }[] } };
  assert.equal(doc.rev, 1);
  assert.deepEqual(doc.snapshot.tasks, [{ id: 't1' }]);

  // a stale writer is handed the newer copy instead of overwriting it
  const stale = await put({ baseRev: 0, snapshot: { tasks: [] } });
  assert.equal(stale.status, 409);
  const conflict = (await stale.json()) as { doc: { rev: number } };
  assert.equal(conflict.doc.rev, 1);

  const second = await put({ baseRev: 1, snapshot: { tasks: [{ id: 't1' }, { id: 't2' }] } });
  assert.equal(((await second.json()) as { rev: number }).rev, 2);
});

test('the vault refuses short codes, junk bodies and oversized payloads', async () => {
  const env = { ...(assets() as object), PUSH: memoryKv() } as never;
  assert.equal((await worker.fetch(new Request('https://app.test/api/vault/abc'), env)).status, 400);

  const short = await worker.fetch(
    new Request('https://app.test/api/vault/abc', { method: 'PUT', body: '{"snapshot":{}}' }),
    env,
  );
  assert.equal(short.status, 400);

  const url = `https://app.test/api/vault/${'b'.repeat(24)}`;
  const noSnapshot = await worker.fetch(new Request(url, { method: 'PUT', body: '{}' }), env);
  assert.equal(noSnapshot.status, 400);

  const broken = await worker.fetch(new Request(url, { method: 'PUT', body: '{oops' }), env);
  assert.equal(broken.status, 400);

  const huge = await worker.fetch(
    new Request(url, { method: 'PUT', body: JSON.stringify({ snapshot: { pad: 'x'.repeat(4_000_100) } }) }),
    env,
  );
  assert.equal(huge.status, 413);

  assert.equal((await worker.fetch(new Request(url, { method: 'DELETE' }), env)).status, 405);
});
