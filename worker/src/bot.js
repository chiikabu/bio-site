import { DEFAULT_LOG, mergeContent } from '../../src/lib/content.js';
import { plain } from '../../src/lib/markup.js';
import { HttpError } from './http.js';
import * as store from './store.js';
import { isOwner, sendToOwner } from './telegram.js';
import { showScreen, handlePanelButton, handlePanelReply, cancelPending, upsertNowRow, sendLoginCode } from './panel.js';

const HELP = [
  '/menu  open the panel',
  '/status <text>  set the line under the clock',
  '/status  show it',
  '/clear  remove it',
  '/post <text>  add to the log',
  '/unpost  remove the latest post',
  '/now  show the now list',
  '/now <label>: <text>  set a now row ("/now playing: balatro")',
  '/now <label>  remove that row',
  '/followers  x follower count',
  '/login  get a link to the web admin',
  '/cancel  stop what the panel was asking for',
].join('\n');

async function statusCommand(env, text) {
  if (!text) {
    const status = await store.getStatus(env);
    return sendToOwner(env, status ? `Current status: ${status.text}` : 'No status set. Try /status eating ramen');
  }
  const status = await store.setStatus(env, text);
  return sendToOwner(env, `The site now says: ${status.text}`);
}

async function postCommand(env, text) {
  if (!text) return sendToOwner(env, '/post <text>');
  const post = await store.addPost(env, text, DEFAULT_LOG);
  return sendToOwner(env, post ? 'Posted to the log.' : "That didn't post.");
}

async function unpostCommand(env) {
  const removed = await store.removePost(env, 'latest', DEFAULT_LOG);
  return sendToOwner(env, removed ? 'Removed the latest post.' : 'The log is already empty.');
}

async function nowCommand(env, text) {
  if (!text) {
    const { now } = mergeContent(await store.getContent(env));
    return sendToOwner(env, now.map((row) => `${row.label}: ${plain(row.text)}`).join('\n') || 'The now list is empty.');
  }
  const colon = text.indexOf(':');
  const [first, ...rest] = text.split(/\s+/);
  const [label, value] = colon > 0 ? [text.slice(0, colon), text.slice(colon + 1)] : [first, rest.join(' ')];
  const result = await upsertNowRow(env, label, value);
  if (result.row) return sendToOwner(env, `Now: ${result.row.label}: ${result.row.text}`);
  return sendToOwner(env, result.removed ? `Removed "${label.trim()}".` : `There's no "${label.trim()}" row.`);
}

async function clearCommand(env) {
  await store.clearStatus(env);
  return sendToOwner(env, 'Status cleared.');
}

async function cancelCommand(env) {
  await cancelPending(env);
  return showScreen(env, 'menu');
}

const commands = {
  '/start': (env) => showScreen(env, 'menu'),
  '/menu': (env) => showScreen(env, 'menu'),
  '/help': (env) => sendToOwner(env, HELP),
  '/cancel': cancelCommand,
  '/status': statusCommand,
  '/clear': clearCommand,
  '/post': postCommand,
  '/unpost': unpostCommand,
  '/now': nowCommand,
  '/followers': (env) => showScreen(env, 'followers'),
  '/login': (env) => sendLoginCode(env),
};

function handleMessage(env, text) {
  if (!text.startsWith('/')) return handlePanelReply(env, text);
  const [word] = text.split(/\s+/);
  const name = word.toLowerCase().replace(/@.*$/, '');
  const command = commands[name];
  if (!command) return sendToOwner(env, `Don't know ${name}. /help lists everything.`);
  return command(env, text.slice(word.length).trim());
}

export async function handleUpdate(env, update) {
  const query = update?.callback_query;
  const message = update?.message;
  if (!isOwner(env, (query || message)?.from)) return;

  try {
    if (query) await handlePanelButton(env, query);
    else if (message.text) await handleMessage(env, message.text.trim());
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    await sendToOwner(env, error instanceof HttpError ? error.message : "That didn't work. Try again in a bit.");
  }
}
