import assert from 'node:assert/strict';
// run with: node worker/test.mjs   (no network, telegram + kv are faked)
import worker from './src/index.js';

const kv = new Map();
const env = {
  BOT_TOKEN: 'TOKEN', OWNER_CHAT_ID: '42', WEBHOOK_SECRET: 's3cret', MAX_PER_DAY: '3',
  ALLOWED_ORIGINS: 'https://chiikabu.moe,http://localhost:4173',
  RELAY: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k) },
};
const sent = [];
globalThis.fetch = async (url, init) => {
  const method = url.split('/').pop();
  const body = init.body instanceof FormData ? Object.fromEntries(init.body) : JSON.parse(init.body);
  sent.push({ method, body });
  return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
};
const call = (path, { method = 'GET', body, headers = {} } = {}) =>
  worker.fetch(new Request('https://relay.example' + path, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers } }), env);
const site = { Origin: 'https://chiikabu.moe', 'CF-Connecting-IP': '1.1.1.1' };

// preflight
let r = await call('/note', { method: 'OPTIONS', headers: site });
assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'https://chiikabu.moe');

// note from an unknown site is refused
r = await call('/note', { method: 'POST', body: { message: 'hi' }, headers: { Origin: 'https://evil.example' } });
assert.equal(r.status, 403);

// text note
r = await call('/note', { method: 'POST', body: { message: 'hello there', from: '@friend' }, headers: site });
assert.equal(r.status, 200);
assert.equal(sent.at(-1).method, 'sendMessage'); assert.equal(sent.at(-1).body.chat_id, '42');
assert.match(sent.at(-1).body.text, /from: @friend\n\nhello there/);

// same ip again right away -> 429
r = await call('/note', { method: 'POST', body: { message: 'again' }, headers: site });
assert.equal(r.status, 429);

// honeypot looks fine but sends nothing
const before = sent.length;
r = await call('/note', { method: 'POST', body: { message: 'spam', website: 'x' }, headers: { ...site, 'CF-Connecting-IP': '2.2.2.2' } });
assert.equal(r.status, 200); assert.equal(sent.length, before);

// doodle: real png bytes go out as a photo
const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
r = await call('/note', { method: 'POST', body: { doodle: 'data:image/png;base64,' + png }, headers: { ...site, 'CF-Connecting-IP': '3.3.3.3' } });
assert.equal(r.status, 200); assert.equal(sent.at(-1).method, 'sendPhoto');
assert.ok(sent.at(-1).body.photo instanceof Blob); assert.match(sent.at(-1).body.caption, /doodle from chiikabu\.moe/);

// not-a-png is rejected
r = await call('/note', { method: 'POST', body: { doodle: 'data:image/png;base64,' + btoa('GIF89a....') }, headers: { ...site, 'CF-Connecting-IP': '4.4.4.4' } });
assert.equal(r.status, 400);

// daily cap (3): two sent so far, one more allowed then 429
r = await call('/note', { method: 'POST', body: { message: 'three' }, headers: { ...site, 'CF-Connecting-IP': '5.5.5.5' } });
assert.equal(r.status, 200);
r = await call('/note', { method: 'POST', body: { message: 'four' }, headers: { ...site, 'CF-Connecting-IP': '6.6.6.6' } });
assert.equal(r.status, 429);

// webhook needs the secret
const upd = (text, chat = 42) => ({ message: { text, chat: { id: chat }, from: { id: chat } } });
r = await call('/telegram', { method: 'POST', body: upd('/status hi') });
assert.equal(r.status, 401);
const hook = { 'X-Telegram-Bot-Api-Secret-Token': 's3cret' };

// strangers can ask for their id but can't set the status
r = await call('/telegram', { method: 'POST', body: upd('/start', 7), headers: hook });
assert.equal(sent.at(-1).body.text, 'hi! your chat id is 7');
await call('/telegram', { method: 'POST', body: upd('/status hacked', 7), headers: hook });
assert.equal(kv.get('status'), undefined);

// owner sets + reads + clears status
await call('/telegram', { method: 'POST', body: upd('/status fighting the audio host layer again'), headers: hook });
r = await call('/status', { headers: site });
const st = await r.json();
assert.equal(st.text, 'fighting the audio host layer again'); assert.ok(st.at);
await call('/telegram', { method: 'POST', body: upd('/status'), headers: hook });
assert.match(sent.at(-1).body.text, /current status: fighting/);
await call('/telegram', { method: 'POST', body: upd('/clear'), headers: hook });
assert.deepEqual(await (await call('/status')).json(), {});

// setup needs the key and registers the webhook at /telegram
assert.equal((await call('/setup?key=wrong')).status, 401);
r = await call('/setup?key=s3cret');
assert.equal(r.status, 200); assert.equal(sent.at(-1).method, 'setWebhook');
assert.equal(sent.at(-1).body.url, 'https://relay.example/telegram'); assert.equal(sent.at(-1).body.secret_token, 's3cret');

console.log('worker: all', 'checks passed');
