#!/usr/bin/env node
// Resolves the PUSH KV namespace for wrangler.jsonc before a deploy.
// Creates the namespace on first run; if the API is unavailable the binding is
// dropped so the Worker still deploys (push then answers 503 not-configured).
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'wrangler.jsonc';
const TITLE = 'ticktick-push';
const PLACEHOLDER = '__PUSH_KV_ID__';
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const config = readFileSync(FILE, 'utf8');

const write = (id) => writeFileSync(FILE, config.replace(PLACEHOLDER, id));
const drop = () => writeFileSync(FILE, config.replace(/^\s*"kv_namespaces".*\n/m, ''));

if (!config.includes(PLACEHOLDER)) {
  console.log('KV binding already resolved, nothing to do.');
  process.exit(0);
}
if (!token || !account) {
  console.warn('No Cloudflare credentials, deploying without the PUSH binding.');
  drop();
  process.exit(0);
}

const api = (path, init = {}) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  }).then((response) => response.json());

const list = await api('?per_page=100').catch(() => null);
let id = list?.result?.find((entry) => entry.title === TITLE)?.id;

if (!id) {
  const created = await api('', { method: 'POST', body: JSON.stringify({ title: TITLE }) }).catch(() => null);
  id = created?.result?.id;
}

if (!id) {
  console.warn('Could not resolve the PUSH KV namespace, deploying without it.');
  drop();
  process.exit(0);
}

write(id);
console.log(`PUSH KV namespace ready: ${id}`);
