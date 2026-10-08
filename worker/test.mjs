// run with: node worker/test.mjs   (no network: kv, telegram and github are all faked)
import assert from 'node:assert/strict';
import worker from './src/index.js';

const kv = new Map();
const env = {
  SECRET: 'test-secret-that-is-long-enough',
  BOT_TOKEN: 'TOKEN',
  OWNER_CHAT_ID: '42',
  ADMIN_PASSWORD: 'hunter2hunter2',
  MAX_PER_DAY: '5',
  SITE_URL: 'https://chiikabu.moe',
  GITHUB_USER: 'chiikabu',
  FEATURED_REPO: 'isaac',
  ALLOWED_ORIGINS: 'https://chiikabu.moe,http://localhost:4173',
  KV: {
    get: async (k, type) => {
      const v = kv.get(k);
      return v === undefined ? null : type === 'json' ? JSON.parse(v) : v;
    },
    put: async (k, v) => void kv.set(k, String(v)),
    delete: async (k) => void kv.delete(k),
  },
};
const ctx = { waitUntil: (p) => p };

// fake telegram + github
const sent = [];
let githubCalls = 0;
let failPhoto = false;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith('https://api.telegram.org/')) {
    const method = url.split('/').pop();
    const body = init.body instanceof FormData ? Object.fromEntries(init.body) : JSON.parse(init.body);
    sent.push({ method, body });
    if (method === 'sendPhoto' && failPhoto) return new Response(JSON.stringify({ ok: false, description: 'PHOTO_INVALID_DIMENSIONS' }), { status: 400 });
    return new Response(JSON.stringify({ ok: true, result: true }));
  }
  if (url.startsWith('https://api.github.com/')) {
    githubCalls++;
    const p = new URL(url).pathname;
    const body = {
      '/users/chiikabu': { login: 'chiikabu', html_url: 'https://github.com/chiikabu', public_repos: 3, followers: 1 },
      '/users/chiikabu/repos': [{ name: 'isaac', stargazers_count: 5, pushed_at: '2026-10-07T00:00:00Z', html_url: 'https://github.com/chiikabu/isaac' }],
      '/users/chiikabu/events/public': [{ type: 'PushEvent', repo: { name: 'chiikabu/isaac' }, created_at: '2026-10-07T00:00:00Z', payload: {} }],
      '/repos/chiikabu/isaac/commits': [{ sha: 'abc1234', html_url: 'u', commit: { message: 'fix things\n\nlong', author: { date: '2026-10-07T00:00:00Z' } } }],
      '/repos/chiikabu/isaac/languages': { JavaScript: 10 },
      '/search/issues': { items: [{ title: 'a fix', html_url: 'pr', number: 3, repository_url: 'https://api.github.com/repos/Coflnet/SkyModCommands', pull_request: { merged_at: '2026-10-01T00:00:00Z' } }] },
    }[p];
    return body ? new Response(JSON.stringify(body)) : new Response('{}', { status: 404 });
  }
  if (url.startsWith('https://github-contributions-api.jogruber.de/')) {
    return new Response(JSON.stringify({ total: { lastYear: 2 }, contributions: [{ date: '2026-10-07', count: 2, level: 1 }] }));
  }
  throw new Error('unexpected fetch ' + url);
};

const site = { Origin: 'https://chiikabu.moe' };
let ipn = 1;
const fresh = () => ({ ...site, 'CF-Connecting-IP': `10.0.0.${ipn++}` });
const call = (path, { method = 'GET', body, headers = {} } = {}) =>
  worker.fetch(
    new Request('https://api.example' + path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...headers },
    }),
    env,
    ctx,
  );
const ok = async (res, status = 200) => {
  if (res.status !== status) assert.fail(`expected ${status}, got ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.headers.get('content-type')?.includes('json') ? res.json() : res;
};

// ---- public ----
let r = await call('/note', { method: 'OPTIONS', headers: site });
assert.equal(r.status, 204);
assert.equal(r.headers.get('access-control-allow-origin'), 'https://chiikabu.moe');
assert.match(r.headers.get('access-control-allow-headers'), /Authorization/);

let state = await ok(await call('/state'));
assert.deepEqual([state.rev, state.content, state.log, state.status], ['0', null, null, null]);
await ok(await call('/state?rev=0'), 204);

// notes
await ok(await call('/note', { method: 'POST', body: { message: 'hi', website: '' }, headers: { Origin: 'https://evil.example' } }), 403);
await ok(await call('/note', { method: 'POST', body: { message: 'hello there', from: '@friend' }, headers: { ...site, 'CF-Connecting-IP': '1.1.1.1' } }));
assert.equal(sent.at(-1).method, 'sendMessage');
assert.match(sent.at(-1).body.text, /from: @friend\n\nhello there/);
assert.deepEqual(sent.at(-1).body.reply_markup, { inline_keyboard: [[{ text: 'reply to @friend', url: 'https://t.me/friend' }]] });
await ok(await call('/note', { method: 'POST', body: { message: 'again' }, headers: { ...site, 'CF-Connecting-IP': '1.1.1.1' } }), 429);
const before = sent.length;
await ok(await call('/note', { method: 'POST', body: { message: 'spam', website: 'x' }, headers: fresh() }));
assert.equal(sent.length, before);
const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
await ok(await call('/note', { method: 'POST', body: { doodle: png, from: 'not a handle' }, headers: fresh() }));
assert.equal(sent.at(-1).method, 'sendPhoto');
assert.ok(sent.at(-1).body.photo instanceof Blob);
assert.equal(sent.at(-1).body.reply_markup, undefined);
// telegram refuses it as a photo -> it still arrives, as a file, with the reply button
failPhoto = true;
const logError = console.error;
console.error = () => {};
await ok(await call('/note', { method: 'POST', body: { doodle: png, from: '@doodler', message: 'for you' }, headers: fresh() }));
console.error = logError;
failPhoto = false;
assert.deepEqual(sent.slice(-2).map((m) => m.method), ['sendPhoto', 'sendDocument']);
assert.ok(sent.at(-1).body.document instanceof Blob);
assert.match(sent.at(-1).body.caption, /doodle from chiikabu\.moe\nfrom: @doodler\n\nfor you/);
assert.match(sent.at(-1).body.reply_markup, /t\.me\/doodler/);
await ok(await call('/note', { method: 'POST', body: { doodle: 'data:image/png;base64,' + btoa('GIF89a..') }, headers: fresh() }), 400);
await ok(await call('/note', { method: 'POST', body: { message: 'three' }, headers: fresh() }));
await ok(await call('/note', { method: 'POST', body: { message: 'four' }, headers: fresh() }));
await ok(await call('/note', { method: 'POST', body: { message: 'five' }, headers: fresh() }), 429); // MAX_PER_DAY = 5

// ---- admin auth ----
assert.deepEqual(await ok(await call('/admin/methods', { headers: site })), { telegram: true, password: true });
await ok(await call('/admin/methods', { headers: { Origin: 'https://evil.example' } }), 403);
await ok(await call('/admin/state', { headers: site }), 401);

await ok(await call('/admin/code', { method: 'POST', headers: site }));
const code = sent.at(-1).body.text.match(/code: (\d{6})/)[1];
assert.match(sent.at(-1).body.text, new RegExp(`https://chiikabu.moe/admin/#code=${code}`));
await ok(await call('/admin/code', { method: 'POST', headers: site }), 429); // one per minute
await ok(await call('/admin/login', { method: 'POST', body: { code: '000000' === code ? '111111' : '000000' }, headers: site }), 401);
const { token } = await ok(await call('/admin/login', { method: 'POST', body: { code }, headers: site }));
await ok(await call('/admin/login', { method: 'POST', body: { code }, headers: site }), 401); // codes work once

await ok(await call('/admin/login', { method: 'POST', body: { password: 'nope' }, headers: fresh() }), 401);
assert.ok((await ok(await call('/admin/login', { method: 'POST', body: { password: 'hunter2hunter2' }, headers: fresh() }))).token);
const pwIp = { ...site, 'CF-Connecting-IP': '9.9.9.9' };
for (let i = 0; i < 8; i++) await ok(await call('/admin/login', { method: 'POST', body: { password: 'x' }, headers: pwIp }), 401);
await ok(await call('/admin/login', { method: 'POST', body: { password: 'hunter2hunter2' }, headers: pwIp }), 429);

const auth = { ...site, Authorization: `Bearer ${token}` };
const [payload, sig] = token.split('.');
const forged = btoa(JSON.stringify({ exp: Date.now() + 1e12 })).replace(/=+$/, '');
await ok(await call('/admin/state', { headers: { ...site, Authorization: `Bearer ${forged}.${sig}` } }), 401);
await ok(await call('/admin/state', { headers: { ...site, Authorization: `Bearer ${payload}.${sig.slice(0, -2)}xx` } }), 401);

// ---- admin data ----
let a = await ok(await call('/admin/state', { headers: auth }));
assert.equal(a.inbox.length, 5);
assert.deepEqual(a.inbox.map((e) => e.doodle), [false, false, true, true, false]);
const doodleId = a.inbox.find((e) => e.doodle).id;
const img = await ok(await call(`/admin/doodle/${doodleId}`, { headers: auth }));
assert.equal(img.headers.get('content-type'), 'image/png');
assert.equal(new Uint8Array(await img.arrayBuffer())[1], 0x50);

const saved = await ok(
  await call('/admin/content', {
    method: 'PUT',
    headers: auth,
    body: { content: { bio: 'new bio', links: [{ label: 'x', url: 'javascript:alert(1)' }, { label: 'gh', url: 'https://github.com' }], evil: 1, sections: { log: false, nope: true } } },
  }),
);
assert.deepEqual(saved.content, { bio: 'new bio', links: [{ label: 'gh', url: 'https://github.com/' }], sections: { log: false } });
const rev0 = state.rev;
state = await ok(await call(`/state?rev=${rev0}`));
assert.notEqual(state.rev, rev0);
assert.equal(state.content.bio, 'new bio');

const { post } = await ok(await call('/admin/log', { method: 'POST', headers: auth, body: { text: 'first real post' } }));
state = await ok(await call('/state'));
assert.deepEqual(state.log.map((p) => p.text), ['first real post', 'new site. say hi at the bottom if you like it.']);
await ok(await call(`/admin/log/${post.id}`, { method: 'DELETE', headers: auth }));
assert.equal((await ok(await call('/state'))).log.length, 1);
await ok(await call('/admin/log', { method: 'POST', headers: auth, body: { text: '   ' } }), 400);

await ok(await call('/admin/status', { method: 'POST', headers: auth, body: { text: 'debugging\naudio' } }));
assert.equal((await ok(await call('/state'))).status.text, 'debugging audio');
await ok(await call('/admin/status', { method: 'DELETE', headers: auth }));
assert.equal((await ok(await call('/state'))).status, null);

await ok(await call(`/admin/inbox/${doodleId}`, { method: 'DELETE', headers: auth }));
assert.equal(kv.has(`doodle:${doodleId}`), false);
assert.equal((await ok(await call('/admin/state', { headers: auth }))).inbox.length, 4);

// ---- telegram ----
const upd = (text, chat = 42) => ({ message: { text, chat: { id: chat }, from: { id: chat } } });
const hook = { 'X-Telegram-Bot-Api-Secret-Token': env.SECRET };
const say = async (text, chat) => {
  await ok(await call('/telegram', { method: 'POST', body: upd(text, chat), headers: hook }));
  return sent.at(-1).body.text;
};
await ok(await call('/telegram', { method: 'POST', body: upd('/status hi') }), 401);
assert.equal(await say('/start', 7), 'hi! your chat id is 7');
await say('/status hacked', 7);
assert.equal((await ok(await call('/state'))).status, null);

assert.match(await say('/status fighting the audio host layer'), /the site says: fighting/);
assert.equal((await ok(await call('/state'))).status.text, 'fighting the audio host layer');
assert.match(await say('/status'), /current status: fighting/);
await say('/clear');
assert.equal((await ok(await call('/state'))).status, null);

await say('/post from telegram');
assert.equal((await ok(await call('/state'))).log[0].text, 'from telegram');
assert.match(await say('/unpost'), /removed/);
assert.equal((await ok(await call('/state'))).log[0].text, 'new site. say hi at the bottom if you like it.');

assert.match(await say('/now playing: balatro'), /now: playing: balatro/);
let content = (await ok(await call('/state'))).content;
assert.equal(content.bio, 'new bio'); // the rest of the saved content survives
assert.deepEqual(content.now.at(-1), { label: 'playing', text: 'balatro' });
assert.match(await say('/now playing: something else'), /something else/);
assert.match(await say('/now'), /playing: something else/);
assert.match(await say('/now playing'), /removed "playing"/);
assert.ok(!(await ok(await call('/state'))).content.now.some((n) => n.label === 'playing'));
assert.match(await say('/help'), /\/post <text>/);
kv.delete('code-cooldown');
await say('/login');
assert.match(sent.at(-1).body.text, /admin login code: \d{6}/);

// ---- setup + github ----
await ok(await call('/setup?key=wrong'), 401);
await ok(await call(`/setup?key=${env.SECRET}`));
assert.equal(sent.at(-1).method, 'setWebhook');
assert.equal(sent.at(-1).body.url, 'https://api.example/telegram');

const gh = await ok(await call('/github'));
assert.equal(gh.user.login, 'chiikabu');
assert.equal(gh.featured.commits[0].message, 'fix things');
assert.deepEqual(gh.prs.map((p) => p.repo), ['Coflnet/SkyModCommands']);
assert.equal(gh.calendar.total, 2);
const calls = githubCalls;
await ok(await call('/github'));
assert.equal(githubCalls, calls, 'second call should come from the stored copy');

// ---- only @shisa, and the owner chat binds itself the first time ----
const kv2 = new Map();
const env2 = {
  ...env,
  OWNER_CHAT_ID: undefined,
  KV: {
    get: async (k, type) => (kv2.has(k) ? (type === 'json' ? JSON.parse(kv2.get(k)) : kv2.get(k)) : null),
    put: async (k, v) => void kv2.set(k, String(v)),
    delete: async (k) => void kv2.delete(k),
  },
};
const tell = async (text, chat, username) => {
  const before = sent.length;
  const res = await worker.fetch(
    new Request('https://api.example/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': env.SECRET },
      body: JSON.stringify({ message: { text, chat: { id: chat }, from: { id: chat, username } } }),
    }),
    env2,
    ctx,
  );
  assert.equal(res.status, 200);
  return sent.length > before ? sent.at(-1).body.text : null;
};
assert.equal(await tell('/start', 500, 'someone_else'), null, 'other usernames are ignored');
assert.equal(kv2.has('owner_chat_id'), false);
assert.match(await tell('/start', 77, 'Shisa'), /owner chat now/);
assert.equal(kv2.get('owner_chat_id'), '77');
assert.equal(env2.OWNER_CHAT_ID, undefined, 'env is not mutated between requests');
assert.match(await tell('/status bound', 77, 'shisa'), /the site says: bound/);
// someone grabbing the username later, from another chat, gets nothing
assert.equal(await tell('/status hijack', 78, 'shisa'), null);
assert.equal(kv2.get('owner_chat_id'), '77');
assert.equal(JSON.parse(kv2.get('status')).text, 'bound');
// notes reach the bound chat too
await worker.fetch(new Request('https://api.example/note', { method: 'POST', headers: { 'Content-Type': 'application/json', ...fresh() }, body: JSON.stringify({ message: 'to the bound chat' }) }), env2, ctx);
assert.equal(sent.at(-1).body.chat_id, '77');

console.log('worker: all checks passed');
