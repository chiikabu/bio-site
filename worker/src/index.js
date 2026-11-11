import { DEFAULT_LOG } from '../../src/lib/content.js';
import { corsFor, isAllowed, json, readJSON, HttpError, ip } from './http.js';
import { issueToken, requireAdmin, checkCode, checkPassword } from './auth.js';
import * as store from './store.js';
import { botReady, ownerId, tg } from './telegram.js';
import { handleUpdate, registerCommands } from './bot.js';
import { sendLoginCode } from './panel.js';
import { getGitHub } from './github.js';
import { getFollowers, followerSummary } from './x.js';

const MAX_MESSAGE = 1000;
const MAX_FROM = 60;
const MAX_DOODLE = 1_400_000;
const COOLDOWN = 60;
const WEBHOOK_UPDATES = ['message', 'callback_query'];

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsFor(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(req, env, ctx, url);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status, cors);
      console.error(err);
      return json({ error: 'something broke' }, 500, cors);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(getFollowers(env, { force: true }));
  },
};

async function route(req, env, ctx, url) {
  const { pathname: path } = url;
  const m = req.method;

  if (path === '/state' && m === 'GET') {
    const state = await store.readState(env, ctx);
    if (url.searchParams.get('rev') === state.rev) return new Response(null, { status: 204 });
    return json(state);
  }
  if (path === '/github' && m === 'GET') {
    const [data, followers] = await Promise.all([getGitHub(env, ctx), getFollowers(env).catch(() => null)]);
    return data ? json({ ...data, x: followerSummary(followers) }, 200, { 'Cache-Control': 'public, max-age=60' }) : json({ error: 'github is unreachable' }, 502);
  }
  if (path === '/note' && m === 'POST') return postNote(req, env);
  if (path === '/telegram' && m === 'POST') {
    if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.SECRET) return new Response('nope', { status: 401 });
    await handleUpdate(env, await req.json().catch(() => ({})));
    return new Response('ok');
  }
  if (path === '/setup' && m === 'GET') {
    if (!env.SECRET || url.searchParams.get('key') !== env.SECRET) return new Response('nope', { status: 401 });
    const res = await tg(env, 'setWebhook', { url: `https://${url.host}/telegram`, secret_token: env.SECRET, allowed_updates: WEBHOOK_UPDATES });
    const commands = res.ok && botReady(env) && (await registerCommands(env));
    return json({ ...(await res.json()), commands }, res.ok ? 200 : 502);
  }

  if (path.startsWith('/admin/')) return admin(req, env, url);
  return json({ error: 'not found' }, 404);
}

async function admin(req, env, url) {
  const path = url.pathname.slice('/admin'.length);
  const m = req.method;
  if (!isAllowed(req, env)) throw new HttpError(403, 'nope');

  if (path === '/methods' && m === 'GET') return json({ telegram: botReady(env), password: !!env.ADMIN_PASSWORD });
  if (path === '/code' && m === 'POST') {
    if (!botReady(env)) throw new HttpError(400, 'the telegram bot is not set up');
    if (!(await sendLoginCode(env))) throw new HttpError(502, "telegram didn't take the message");
    return json({ ok: true });
  }
  if (path === '/login' && m === 'POST') {
    const body = await readJSON(req, 4000);
    const ok = body.code ? await checkCode(env, body.code) : await checkPassword(env, ip(req), String(body.password || ''));
    if (!ok) throw new HttpError(401, body.code ? 'that code is wrong or expired' : 'wrong password');
    return json(await issueToken(env));
  }

  await requireAdmin(env, req);

  if (path === '/state' && m === 'GET') {
    const [content, log, status, inbox] = await Promise.all([store.getContent(env), store.getLog(env), store.getStatus(env), store.getInbox(env)]);
    return json({ content, log, status, inbox, bot: botReady(env) });
  }
  if (path === '/content' && m === 'PUT') {
    const body = await readJSON(req, 64_000);
    return json({ content: await store.saveContent(env, body.content) });
  }
  if (path === '/status' && m === 'POST') return json({ status: await store.setStatus(env, (await readJSON(req, 4000)).text) });
  if (path === '/status' && m === 'DELETE') return json({ status: await store.clearStatus(env) });
  if (path === '/log' && m === 'POST') {
    const post = await store.addPost(env, (await readJSON(req, 8000)).text, DEFAULT_LOG);
    if (!post) throw new HttpError(400, 'empty post');
    return json({ post });
  }
  let hit;
  if ((hit = path.match(/^\/log\/([\w-]{1,40})$/)) && m === 'DELETE') return json({ ok: await store.removePost(env, hit[1], DEFAULT_LOG) });
  if ((hit = path.match(/^\/inbox\/([\w-]{1,40})$/)) && m === 'DELETE') return json({ ok: await store.removeFromInbox(env, hit[1]) });
  if ((hit = path.match(/^\/doodle\/([\w-]{1,40})$/)) && m === 'GET') {
    const data = await store.getDoodle(env, hit[1]);
    if (!data) throw new HttpError(404, 'gone');
    const bin = atob(data.slice(data.indexOf(',') + 1));
    return new Response(Uint8Array.from(bin, (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' } });
  }
  throw new HttpError(404, 'not found');
}

async function postNote(req, env) {
  if (!isAllowed(req, env)) throw new HttpError(403, 'nope');
  const body = await readJSON(req);
  if (body.website) return json({ ok: true });

  const message = String(body.message || '').trim().slice(0, MAX_MESSAGE);
  const from = String(body.from || '').trim().slice(0, MAX_FROM);
  const doodle = typeof body.doodle === 'string' ? body.doodle : '';
  if (!message && !doodle) throw new HttpError(400, 'empty');

  let png = null;
  if (doodle) {
    const prefix = 'data:image/png;base64,';
    if (!doodle.startsWith(prefix) || doodle.length > MAX_DOODLE) throw new HttpError(400, 'bad doodle');
    try {
      png = Uint8Array.from(atob(doodle.slice(prefix.length)), (c) => c.charCodeAt(0));
    } catch {
      throw new HttpError(400, 'bad doodle');
    }
    if (![0x89, 0x50, 0x4e, 0x47].every((b, i) => png[i] === b)) throw new HttpError(400, 'bad doodle');
  }

  const addr = ip(req);
  if (await env.KV.get(`rl:${addr}`)) throw new HttpError(429, 'slow down');
  const day = new Date().toISOString().slice(0, 10);
  const count = Number((await env.KV.get(`day:${day}`)) || 0);
  if (count >= Number(env.MAX_PER_DAY || 100)) throw new HttpError(429, 'busy day');

  if (botReady(env)) {
    const head = `✉️ ${png ? 'doodle' : 'note'} from chiikabu.moe${from ? `\nfrom: ${from}` : ''}`;
    const handle = /^@[A-Za-z0-9_]{4,32}$/.test(from) ? from.slice(1) : null;
    const markup = handle ? { inline_keyboard: [[{ text: `reply to ${from}`, url: `https://t.me/${handle}` }]] } : null;
    let res;
    if (png) {
      const send = (method, field) => {
        const fd = new FormData();
        fd.append('chat_id', ownerId(env));
        fd.append('caption', `${head}${message ? `\n\n${message}` : ''}`.slice(0, 1024));
        if (markup) fd.append('reply_markup', JSON.stringify(markup));
        fd.append(field, new Blob([png], { type: 'image/png' }), `doodle-${day}.png`);
        return tg(env, method, fd);
      };
      res = await send('sendPhoto', 'photo');
      if (!res.ok) {
        console.error('sendPhoto said', res.status, await res.text());
        res = await send('sendDocument', 'document');
      }
    } else {
      res = await tg(env, 'sendMessage', {
        chat_id: ownerId(env),
        text: `${head}\n\n${message}`,
        link_preview_options: { is_disabled: true },
        ...(markup ? { reply_markup: markup } : {}),
      });
    }
    if (!res.ok) {
      console.error('telegram said', res.status, await res.text());
      throw new HttpError(502, 'telegram');
    }
  }

  await Promise.all([
    store.addToInbox(env, { from, message, doodle: png ? doodle : '' }),
    env.KV.put(`rl:${addr}`, '1', { expirationTtl: COOLDOWN }),
    env.KV.put(`day:${day}`, String(count + 1), { expirationTtl: 60 * 60 * 48 }),
  ]);
  return json({ ok: true });
}
