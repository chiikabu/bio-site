import assert from 'node:assert/strict';
import worker from './src/index.js';

const kv = new Map();
const env = {
  SECRET: 'test-secret-that-is-long-enough',
  BOT_TOKEN: 'TOKEN',
  OWNER_ID: '42',
  ADMIN_PASSWORD: 'hunter2hunter2',
  MAX_PER_DAY: '5',
  SITE_URL: 'https://chiikabu.moe',
  GITHUB_USER: 'chiikabu',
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

const sent = [];
let githubCalls = 0;
let failPhoto = false;
let xFollowers = 167;
let xCalls = 0;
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
      '/repos/chiikabu/minecraft-web/commits': [{ sha: 'abc1234', html_url: 'u', commit: { message: 'fix things\n\nlong', author: { date: '2026-10-07T00:00:00Z' } } }],
      '/repos/chiikabu/minecraft-web/languages': { JavaScript: 10 },
      '/search/issues': { items: [{ title: 'a fix', html_url: 'pr', number: 3, repository_url: 'https://api.github.com/repos/Coflnet/SkyModCommands', pull_request: { merged_at: '2026-10-01T00:00:00Z' } }] },
    }[p];
    return body ? new Response(JSON.stringify(body)) : new Response('{}', { status: 404 });
  }
  if (url.startsWith('https://github-contributions-api.jogruber.de/')) {
    return new Response(JSON.stringify({ total: { lastYear: 2 }, contributions: [{ date: '2026-10-07', count: 2, level: 1 }] }));
  }
  if (url.startsWith('https://api.fxtwitter.com/')) {
    xCalls++;
    if (xFollowers === null) return new Response('{}', { status: 503 });
    return new Response(JSON.stringify({ code: 200, user: { screen_name: 'chiikabu', followers: xFollowers, following: 80, tweets: 900 } }));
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

let r = await call('/note', { method: 'OPTIONS', headers: site });
assert.equal(r.status, 204);
assert.equal(r.headers.get('access-control-allow-origin'), 'https://chiikabu.moe');
assert.match(r.headers.get('access-control-allow-headers'), /Authorization/);

let state = await ok(await call('/state'));
assert.deepEqual([state.rev, state.content, state.log, state.status], ['0', null, null, null]);
await ok(await call('/state?rev=0'), 204);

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
await ok(await call('/note', { method: 'POST', body: { message: 'five' }, headers: fresh() }), 429);

assert.deepEqual(await ok(await call('/admin/methods', { headers: site })), { telegram: true, password: true });
await ok(await call('/admin/methods', { headers: { Origin: 'https://evil.example' } }), 403);
await ok(await call('/admin/state', { headers: site }), 401);

await ok(await call('/admin/code', { method: 'POST', headers: site }));
const code = sent.at(-1).body.text.match(/code: (\d{6})/)[1];
assert.match(sent.at(-1).body.text, new RegExp(`https://chiikabu.moe/admin/#code=${code}`));
await ok(await call('/admin/code', { method: 'POST', headers: site }), 429);
await ok(await call('/admin/login', { method: 'POST', body: { code: '000000' === code ? '111111' : '000000' }, headers: site }), 401);
const { token } = await ok(await call('/admin/login', { method: 'POST', body: { code }, headers: site }));
await ok(await call('/admin/login', { method: 'POST', body: { code }, headers: site }), 401);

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
assert.deepEqual(state.log.map((p) => p.text), ['first real post', 'new site. say hi if you like it.']);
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

const hook = { 'X-Telegram-Bot-Api-Secret-Token': env.SECRET };
const deliver = async (update) => {
  const from = sent.length;
  await ok(await call('/telegram', { method: 'POST', body: update, headers: hook }));
  return sent.slice(from);
};
const textFrom = (text, id = 42, who = {}) => ({ message: { text, chat: { id }, from: { id, ...who } } });
const say = async (text, id) => (await deliver(textFrom(text, id))).at(-1)?.body.text ?? null;
const press = (data, id = 42) => deliver({ callback_query: { id: 'q1', data, from: { id }, message: { message_id: 9, chat: { id } } } });
const buttonsOf = (message) => message.body.reply_markup.inline_keyboard.flat().map((each) => each.text);
const liveContent = async () => (await ok(await call('/state'))).content;

await ok(await call('/telegram', { method: 'POST', body: textFrom('/status hi') }), 401);
assert.equal(await say('/start', 7), null, 'strangers get no answer at all');
assert.equal(await say('/status hacked', 7), null);
assert.equal((await deliver(textFrom('/status hacked', 7, { username: 'shisa' }))).length, 0, 'a familiar username is not enough');
assert.equal((await deliver({ message: { text: '/status hacked', chat: { id: 42 }, from: { id: 7 } } })).length, 0, 'the sender decides, not the chat');
assert.equal((await press('status-clear', 7)).length, 0, 'strangers cannot press buttons');
assert.equal((await ok(await call('/state'))).status, null);

assert.match(await say('/status fighting the audio host layer'), /^Saved\.\n\nStatus\n.+\n\nfighting the audio host layer$/);
assert.equal((await ok(await call('/state'))).status.text, 'fighting the audio host layer');
let shown = await deliver(textFrom('/status'));
assert.match(shown.at(-1).body.text, /^Status\n.+\n\nfighting/);
assert.ok(buttonsOf(shown.at(-1)).includes('Set status'), 'a bare command shows its buttons');
assert.match(await say('/clear'), /^Status cleared\./);
assert.equal((await ok(await call('/state'))).status, null);

assert.match(await say('/post from telegram'), /^Posted\.\n\nLog/);
assert.equal((await ok(await call('/state'))).log[0].text, 'from telegram');
assert.match(await say('/unpost'), /^Removed the latest post\./);
assert.equal((await ok(await call('/state'))).log[0].text, 'new site. say hi if you like it.');
assert.match(await say('/post'), /Send the post for the log/, 'a bare /post asks for the text');
assert.match(await say('asked for by the bot'), /^Saved\.\n\nLog/);
assert.equal((await ok(await call('/state'))).log[0].text, 'asked for by the bot');
await say('/unpost');

assert.match(await say('/now playing: balatro'), /^Saved\.\n\nNow\n.+\n\n[^]*playing: balatro/);
let content = await liveContent();
assert.equal(content.bio, 'new bio');
assert.deepEqual(content.now.at(-1), { label: 'playing', text: 'balatro' });
assert.match(await say('/now playing: something else'), /something else/);
assert.match(await say('/now'), /playing: something else/);
assert.match(await say('/now playing'), /^Removed "playing"\./);
assert.ok(!(await liveContent()).now.some((row) => row.label === 'playing'));
assert.match(await say('/now nothing'), /^There's no "nothing" row\./);
assert.match(await say('/help'), /\/post  Add a post to the log/);
assert.match(await say('/nonsense'), /Don't know \/nonsense/);
kv.delete('code-cooldown');
assert.match(await say('/login'), /Admin login code: \d{6}/);
assert.match(await say('/login'), /wait a minute/);

shown = await deliver(textFrom('/start'));
assert.deepEqual(shown.map((each) => each.method), ['sendMessage', 'sendMessage']);
assert.deepEqual(shown[0].body.reply_markup.keyboard.flat().map((key) => key.text), ['Set status', 'New post', 'Now', 'Inbox', 'Followers', 'Menu']);
assert.equal(shown.at(-1).body.chat_id, '42');
assert.match(shown.at(-1).body.text, /X followers: 167/);
assert.ok(['Status', 'Projects', 'Tip jar', 'Inbox'].every((label) => buttonsOf(shown.at(-1)).includes(label)));

shown = await press('status');
assert.deepEqual(shown.map((each) => each.method), ['answerCallbackQuery', 'editMessageText']);
assert.equal(shown.at(-1).body.message_id, 9);
shown = await press('ask:status');
assert.match(shown.at(-1).body.text, /Send the new status/);
assert.match(await say('from the panel'), /^Saved\.\n\nStatus\n.+\n\nfrom the panel/);
assert.equal((await ok(await call('/state'))).status.text, 'from the panel');

assert.match(await say('Set status'), /Send the new status/, 'keyboard shortcuts ask straight away');
assert.match(await say('from a shortcut'), /from a shortcut$/);
assert.equal((await ok(await call('/state'))).status.text, 'from a shortcut');
assert.match(await say('new post'), /Send the post for the log/);
assert.match(await say('Menu'), /^chiikabu\.moe/, 'a shortcut drops what was being asked');
assert.match(await say('Inbox'), /^Inbox/);

shown = await deliver(textFrom('just chatting'));
assert.match(shown.at(-1).body.text, /^Where should this go\?\n\njust chatting$/);
assert.deepEqual(buttonsOf(shown.at(-1)), ['Set as status', 'Post to the log', 'Never mind']);
assert.equal((await ok(await call('/state'))).status.text, 'from a shortcut', 'nothing changes until a place is picked');
assert.match((await press('draft:post')).at(-1).body.text, /^Saved\.\n\nLog/);
assert.equal((await ok(await call('/state'))).log[0].text, 'just chatting');
assert.match((await press('draft:post')).at(-1).body.text, /expired/, 'a draft is used once');
await say('/unpost');
await say('typed first');
assert.match((await press('draft:status')).at(-1).body.text, /typed first$/);
assert.equal((await ok(await call('/state'))).status.text, 'typed first');
await say('never mind this');
assert.match((await press('draft:drop')).at(-1).body.text, /^chiikabu\.moe/);
assert.equal((await ok(await call('/state'))).status.text, 'typed first');
await press('status-clear');
assert.equal((await ok(await call('/state'))).status, null);

await press('ask:project');
await say('lunar | https://github.com/chiikabu/lunar | decompiled');
content = await liveContent();
assert.deepEqual(content.projects.at(-1), { name: 'lunar', repo: 'lunar', url: 'https://github.com/chiikabu/lunar', description: 'decompiled' });
assert.ok(content.projects.some((project) => project.name === 'lunar-for-roblox-decompiled'), 'the default projects are kept');
assert.equal(content.bio, 'new bio');
await press(`project-del:${content.projects.length - 1}`);
assert.ok(!(await liveContent()).projects.some((project) => project.name === 'lunar'));

await press('ask:link');
assert.match(await say('not a link'), /Send it again, or cancel/);
await say('blog | https://example.com/blog');
assert.deepEqual((await liveContent()).links.at(-1), { label: 'blog', url: 'https://example.com/blog' });
await press('link-del:1');
assert.deepEqual((await liveContent()).links.map((link) => link.label), ['gh']);

await press('ask:xmr');
assert.match(await say('!!!'), /doesn't look like a Monero address/);
assert.match(await say('/cancel'), /^chiikabu\.moe/);
assert.equal((await liveContent()).xmr, undefined);
await press('ask:xmr');
await say('44AFFq5kSiGBoZ4NMDwYtN18obc8AemS33DBLWs3H7otXft3XjrpDtQGv7SqSsaBYBb98uNbr2VBBEt7f2wfn3RVGQBEP3A');
assert.match((await liveContent()).xmr, /^44AFFq5k/);
await press('tip-clear');
assert.equal((await liveContent()).xmr, '');

await press('section:tip');
assert.equal((await liveContent()).sections.tip, false);
shown = await press('section:tip');
assert.equal((await liveContent()).sections.tip, true);
assert.ok(buttonsOf(shown.at(-1)).includes('✗ log'));
await press('section:nope');
assert.equal('nope' in (await liveContent()).sections, false);

await press('ask:featured.title');
await say('a new title');
content = await liveContent();
assert.equal(content.featured.title, 'a new title');
assert.equal(content.featured.repo, 'minecraft-web');
await press('ask:featured.chain');
await say('exe, c, wasm');
assert.deepEqual((await liveContent()).featured.chain, ['exe', 'c', 'wasm']);
await press('featured-off');
assert.equal((await liveContent()).featured, null);
await press('featured-on');
assert.equal((await liveContent()).featured.title, 'minecraft-web');

await press('ask:bio');
await say('line one\n\nline two');
assert.equal((await liveContent()).bio, 'line one\n\nline two');

await press('ask:post');
await say('posted from the panel');
const [panelPost] = (await ok(await call('/state'))).log;
assert.equal(panelPost.text, 'posted from the panel');
await press(`post-del:${panelPost.id}`);
assert.equal((await ok(await call('/state'))).log[0].text, 'new site. say hi if you like it.');

const inboxBefore = (await ok(await call('/admin/state', { headers: auth }))).inbox;
const drawing = inboxBefore.find((note) => note.doodle);
shown = await press('inbox');
assert.match(shown.at(-1).body.text, /^Inbox/);
shown = await press(`inbox-show:${drawing.id}`);
assert.equal(shown.at(-1).method, 'sendPhoto');
assert.equal(shown.at(-1).body.chat_id, '42');
await press(`inbox-del:${drawing.id}`);
assert.equal((await ok(await call('/admin/state', { headers: auth }))).inbox.length, inboxBefore.length - 1);

shown = await press('followers');
assert.match(shown.at(-1).body.text, /X followers \(@chiikabu\)\n\n167/);
const profileCalls = xCalls;
await press('followers');
assert.equal(xCalls, profileCalls, 'the count is kept for an hour');
xFollowers = 170;
shown = await press('followers-refresh');
assert.match(shown.at(-1).body.text, /\n170\n/);
const tracked = JSON.parse(kv.get('x:followers'));
assert.deepEqual(tracked.history.map((entry) => entry.followers), [170]);
kv.set('x:followers', JSON.stringify({ ...tracked, history: [{ date: '2026-01-01', followers: 150 }, ...tracked.history] }));
assert.match((await press('followers')).at(-1).body.text, /Last 7 days: \+20/);
xFollowers = null;
assert.match((await press('followers-refresh')).at(-1).body.text, /\n170\n/, 'a failed check keeps the last count');
xFollowers = 170;

kv.delete('code-cooldown');
shown = await press('login');
assert.match(shown.at(-1).body.text, /https:\/\/chiikabu\.moe\/admin\/#code=\d{6}/);

await ok(await call('/setup?key=wrong'), 401);
const setupFrom = sent.length;
assert.equal((await ok(await call(`/setup?key=${env.SECRET}`))).commands, true);
const setup = Object.fromEntries(sent.slice(setupFrom).map((each) => [each.method, each.body]));
assert.equal(setup.setWebhook.url, 'https://api.example/telegram');
assert.deepEqual(setup.setWebhook.allowed_updates, ['message', 'callback_query']);
assert.deepEqual(setup.setMyCommands.scope, { type: 'chat', chat_id: '42' }, 'only the owner sees the command list');
assert.ok(['menu', 'status', 'post', 'help'].every((name) => setup.setMyCommands.commands.some((each) => each.command === name)));
assert.deepEqual(setup.deleteMyCommands.scope, { type: 'default' });
assert.equal(setup.setChatMenuButton.menu_button.type, 'commands');

const gh = await ok(await call('/github'));
assert.equal(gh.user.login, 'chiikabu');
assert.equal(gh.featured.repo, 'minecraft-web', 'the featured repo comes from the page content');
assert.equal(gh.featured.commits[0].message, 'fix things');
assert.deepEqual(gh.prs.map((p) => p.repo), ['Coflnet/SkyModCommands']);
assert.equal(gh.calendar.total, 2);
const calls = githubCalls;
await ok(await call('/github'));
assert.equal(githubCalls, calls, 'second call should come from the stored copy');

assert.equal(gh.x.handle, 'chiikabu');
assert.equal(gh.x.followers, 170);
assert.equal(gh.x.week, 20);

const waiting = [];
const hourly = xCalls;
await worker.scheduled({}, env, { waitUntil: (promise) => waiting.push(promise) });
await Promise.all(waiting);
assert.equal(xCalls, hourly + 1, 'the hourly run checks the count again');

const unowned = { ...env, OWNER_ID: '' };
kv.delete(`day:${new Date().toISOString().slice(0, 10)}`);
const sentBefore = sent.length;
const toUnowned = (path, body, headers = {}) =>
  worker.fetch(new Request('https://api.example' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }), unowned, ctx);
assert.equal((await toUnowned('/telegram', textFrom('/start'), hook)).status, 200);
assert.equal((await toUnowned('/telegram', textFrom('/start', 0), hook)).status, 200);
assert.equal((await toUnowned('/note', { message: 'nobody is listening' }, fresh())).status, 200);
assert.equal(sent.length, sentBefore, 'without an owner id the bot talks to nobody');
assert.deepEqual(await (await worker.fetch(new Request('https://api.example/admin/methods', { headers: site }), unowned, ctx)).json(), { telegram: false, password: true });

console.log('worker: all checks passed');
