// tiny telegram relay for chiikabu.moe (cloudflare worker)
//
//   POST /note      { message?, from?, doodle?, website }  -> sent to you by your bot
//   GET  /status                                          -> { text, at } (set from telegram)
//   POST /telegram  telegram webhook. from your own chat:
//                     /status <text>   show a status line on the site
//                     /status          what's it set to right now?
//                     /clear           remove it
//                   from anyone: /start or /id replies with their chat id (that's how you find yours)
//   GET  /setup?key=<WEBHOOK_SECRET>  points the bot's webhook at this worker (run once)
//
// secrets (wrangler secret put ...): BOT_TOKEN, OWNER_CHAT_ID, WEBHOOK_SECRET
// vars (wrangler.toml): ALLOWED_ORIGINS, MAX_PER_DAY
// kv binding: RELAY

const MAX_MESSAGE = 1000;
const MAX_FROM = 60;
const MAX_STATUS = 140;
const MAX_DOODLE = 1_400_000; // characters of base64, roughly 1mb of png
const COOLDOWN = 60; // seconds between notes from one ip (60 is the smallest ttl kv allows)

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsFor(req, env);

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/status' && req.method === 'GET') return await getStatus(env, cors);
      if (url.pathname === '/note' && req.method === 'POST') return await postNote(req, env, cors);
      if (url.pathname === '/telegram' && req.method === 'POST') return await webhook(req, env);
      if (url.pathname === '/setup' && req.method === 'GET') return await setup(url, env);
      return json({ error: 'not found' }, 404, cors);
    } catch (err) {
      console.error(err);
      return json({ error: 'something broke' }, 500, cors);
    }
  },
};

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsFor(req, env) {
  const origin = req.headers.get('Origin') || '';
  const ok = allowedOrigins(env).includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowedOrigins(env)[0] || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

function tg(env, method, body) {
  const init = { method: 'POST' };
  if (body instanceof FormData) init.body = body;
  else {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  return fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, init);
}

async function getStatus(env, cors) {
  const raw = await env.RELAY.get('status');
  const headers = { ...cors, 'Cache-Control': 'public, max-age=60' };
  return json(raw ? JSON.parse(raw) : {}, 200, headers);
}

async function postNote(req, env, cors) {
  // browsers always send Origin on a cross-site POST. this keeps other sites from using the relay
  if (!allowedOrigins(env).includes(req.headers.get('Origin') || '')) return json({ error: 'nope' }, 403, cors);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad json' }, 400, cors);
  }
  if (body.website) return json({ ok: true }, 200, cors); // honeypot: pretend it worked

  const message = String(body.message || '').trim().slice(0, MAX_MESSAGE);
  const from = String(body.from || '').trim().slice(0, MAX_FROM);
  const doodle = typeof body.doodle === 'string' ? body.doodle : '';
  if (!message && !doodle) return json({ error: 'empty' }, 400, cors);

  let png = null;
  if (doodle) {
    const prefix = 'data:image/png;base64,';
    if (!doodle.startsWith(prefix) || doodle.length > MAX_DOODLE) return json({ error: 'bad doodle' }, 400, cors);
    try {
      const bin = atob(doodle.slice(prefix.length));
      png = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) png[i] = bin.charCodeAt(i);
    } catch {
      return json({ error: 'bad doodle' }, 400, cors);
    }
    const sig = [0x89, 0x50, 0x4e, 0x47];
    if (!sig.every((b, i) => png[i] === b)) return json({ error: 'bad doodle' }, 400, cors);
  }

  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  if (await env.RELAY.get(`rl:${ip}`)) return json({ error: 'slow down' }, 429, cors);

  const day = new Date().toISOString().slice(0, 10);
  const count = Number((await env.RELAY.get(`day:${day}`)) || 0);
  if (count >= Number(env.MAX_PER_DAY || 100)) return json({ error: 'busy day' }, 429, cors);

  const head = `✉️ ${png ? 'doodle' : 'note'} from chiikabu.moe${from ? `\nfrom: ${from}` : ''}`;
  let res;
  if (png) {
    const fd = new FormData();
    fd.append('chat_id', env.OWNER_CHAT_ID);
    fd.append('caption', `${head}${message ? `\n\n${message}` : ''}`.slice(0, 1024));
    fd.append('photo', new Blob([png], { type: 'image/png' }), 'doodle.png');
    res = await tg(env, 'sendPhoto', fd);
  } else {
    res = await tg(env, 'sendMessage', {
      chat_id: env.OWNER_CHAT_ID,
      text: `${head}\n\n${message}`,
      link_preview_options: { is_disabled: true },
    });
  }
  if (!res.ok) {
    console.error('telegram said', res.status, await res.text());
    return json({ error: 'telegram' }, 502, cors);
  }

  await Promise.all([
    env.RELAY.put(`rl:${ip}`, '1', { expirationTtl: COOLDOWN }),
    env.RELAY.put(`day:${day}`, String(count + 1), { expirationTtl: 60 * 60 * 48 }),
  ]);
  return json({ ok: true }, 200, cors);
}

async function webhook(req, env) {
  if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('nope', { status: 401 });
  const update = await req.json().catch(() => ({}));
  const msg = update.message;
  if (!msg?.text) return new Response('ok');

  const chat = String(msg.chat.id);
  const reply = (text) => tg(env, 'sendMessage', { chat_id: chat, text });
  const [cmd, ...rest] = msg.text.trim().split(/\s+/);
  const command = cmd.toLowerCase().replace(/@.*$/, '');
  const arg = msg.text.trim().slice(cmd.length).trim();

  if (command === '/start' || command === '/id') {
    await reply(`hi! your chat id is ${chat}`);
    return new Response('ok');
  }
  if (chat !== String(env.OWNER_CHAT_ID)) return new Response('ok');

  if (command === '/status') {
    if (!rest.length) {
      const raw = await env.RELAY.get('status');
      await reply(raw ? `current status: ${JSON.parse(raw).text}` : 'no status set. try /status eating ramen');
    } else {
      const status = { text: arg.slice(0, MAX_STATUS), at: new Date().toISOString() };
      await env.RELAY.put('status', JSON.stringify(status));
      await reply(`ok! the site now says: ${status.text}`);
    }
  } else if (command === '/clear') {
    await env.RELAY.delete('status');
    await reply('status cleared');
  }
  return new Response('ok');
}

async function setup(url, env) {
  if (url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('nope', { status: 401 });
  const res = await tg(env, 'setWebhook', {
    url: `${url.origin}/telegram`,
    secret_token: env.WEBHOOK_SECRET,
    allowed_updates: ['message'],
  });
  return json(await res.json(), res.ok ? 200 : 502);
}
