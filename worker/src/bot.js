// the telegram side: sending things to you, and the commands you can send back
import { DEFAULT_LOG, mergeContent } from '../../src/lib/content.js';
import { plain } from '../../src/lib/markup.js';
import { createCode } from './auth.js';
import { addPost, removePost, setStatus, clearStatus, getStatus, getContent, saveContent } from './store.js';

export const botReady = (env) => !!(env.BOT_TOKEN && env.OWNER_CHAT_ID && String(env.OWNER_CHAT_ID) !== '0');

export function tg(env, method, body) {
  const init = { method: 'POST' };
  if (body instanceof FormData) init.body = body;
  else {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  // TELEGRAM_API is only for local testing against a fake telegram
  const base = String(env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/$/, '');
  return fetch(`${base}/bot${env.BOT_TOKEN}/${method}`, init);
}

const toOwner = (env, text) => tg(env, 'sendMessage', { chat_id: env.OWNER_CHAT_ID, text, link_preview_options: { is_disabled: true } });

const site = (env) => String(env.SITE_URL || 'https://chiikabu.moe').replace(/\/$/, '');

export async function sendLoginCode(env) {
  const code = await createCode(env);
  const res = await toOwner(env, `admin login code: ${code}\n\nor just open ${site(env)}/admin/#code=${code}\n(works once, for 5 minutes)`);
  return res.ok;
}

const HELP = [
  '/status <text>  set the line under the clock',
  '/status  show it',
  '/clear  remove it',
  '/post <text>  add to the log',
  '/unpost  remove the latest post',
  '/now  show the now list',
  '/now <label>: <text>  set a now row ("/now playing: balatro")',
  '/now <label>  remove that row',
  '/login  get a link to the admin panel',
].join('\n');

async function nowCommand(env, arg) {
  const content = mergeContent(await getContent(env));
  if (!arg) {
    return content.now.length ? content.now.map((n) => `${n.label}: ${plain(n.text)}`).join('\n') : 'the now list is empty';
  }
  // "label: text" or "label text" (one-word label)
  const colon = arg.indexOf(':');
  const [label, text] = colon > 0 ? [arg.slice(0, colon), arg.slice(colon + 1)] : [arg.split(/\s+/)[0], arg.split(/\s+/).slice(1).join(' ')];
  const key = label.trim().toLowerCase();
  const rows = content.now.filter((n) => n.label.toLowerCase() !== key);
  const existing = content.now.find((n) => n.label.toLowerCase() === key);
  if (!text.trim()) {
    if (!existing) return `there's no "${key}" row`;
    await saveContent(env, { ...(await getContent(env)), now: rows });
    return `removed "${key}"`;
  }
  const row = { label: label.trim(), text: text.trim() };
  const next = existing ? content.now.map((n) => (n === existing ? row : n)) : [...rows, row];
  await saveContent(env, { ...(await getContent(env)), now: next });
  return `now: ${row.label}: ${row.text}`;
}

export async function handleUpdate(env, update) {
  const msg = update?.message;
  if (!msg?.text) return;

  const allowed = (env.TELEGRAM_USER || 'shisa').toLowerCase().replace(/^@/, '');
  const sender = (msg.from?.username || '').toLowerCase().replace(/^@/, '');

  // only TELEGRAM_USER (@shisa) gets anything out of the bot
  if (sender && sender !== allowed) return;

  const chat = String(msg.chat.id);
  const reply = (text) => tg(env, 'sendMessage', { chat_id: chat, text, link_preview_options: { is_disabled: true } });
  const text = msg.text.trim();
  const cmd = text.split(/\s+/)[0];
  const command = cmd.toLowerCase().replace(/@.*$/, '');
  const arg = text.slice(cmd.length).trim();

  // no username and not the owner: just /start or /id
  if (!sender && String(msg.from?.id) !== String(env.OWNER_CHAT_ID)) {
    if (command === '/start' || command === '/id') return reply(`hi! your chat id is ${chat}`);
    return;
  }

  // the first time TELEGRAM_USER talks to the bot, that chat becomes the owner chat for good
  // (unless OWNER_CHAT_ID is set as a secret). index.js reads it back on every request
  if (sender === allowed && !botReady(env)) {
    await env.KV.put('owner_chat_id', chat);
    env.OWNER_CHAT_ID = chat;
    if (command === '/start') return reply("hi! this chat is the owner chat now. /help lists what i can do.");
  }

  if (command === '/start' || command === '/id') return reply(`hi! your chat id is ${chat}`);
  if (chat !== String(env.OWNER_CHAT_ID)) return;

  switch (command) {
    case '/help':
      return reply(HELP);
    case '/status': {
      if (!arg) {
        const s = await getStatus(env);
        return reply(s ? `current status: ${s.text}` : 'no status set. try /status eating ramen');
      }
      const s = await setStatus(env, arg);
      return reply(`ok, the site says: ${s.text}`);
    }
    case '/clear':
      await clearStatus(env);
      return reply('status cleared');
    case '/post': {
      if (!arg) return reply('/post <text>');
      const post = await addPost(env, arg, DEFAULT_LOG);
      return reply(post ? 'posted to the log' : "that didn't post");
    }
    case '/unpost':
      return reply((await removePost(env, 'latest', DEFAULT_LOG)) ? 'removed the latest post' : 'the log is already empty');
    case '/now':
      return reply(await nowCommand(env, arg));
    case '/login':
      await sendLoginCode(env);
      return;
    default:
      if (command.startsWith('/')) return reply(`don't know ${command}. /help lists everything`);
  }
}

