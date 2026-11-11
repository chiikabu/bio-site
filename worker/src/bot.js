import { DEFAULT_LOG } from '../../src/lib/content.js';
import { HttpError } from './http.js';
import * as store from './store.js';
import { isOwner, ownerId, sendToOwner, tg } from './telegram.js';
import { showScreen, askFor, handlePanelButton, handlePanelReply, cancelPending, upsertNowRow, sendLoginCode } from './panel.js';

const WELCOME = [
  'Hi. This is the control panel for chiikabu.moe.',
  '',
  'The buttons under your keyboard are shortcuts, and the panel below has everything else.',
  "You can also just send me some text and I'll ask where it goes.",
].join('\n');

const HELP_INTRO = [
  'Three ways to change the site:',
  '',
  '1. Tap a shortcut under your keyboard, or a button in the panel.',
  "2. Send some text and I'll ask where it goes.",
  '3. Send a command. Each one works on its own and asks for what it needs. You can also put the text right after it, like "/status eating ramen".',
].join('\n');

const SHORTCUT_ROWS = [
  ['Set status', 'New post'],
  ['Now', 'Inbox'],
  ['Followers', 'Menu'],
];

const SHORTCUTS = {
  'set status': (env) => askFor(env, 'status'),
  'new post': (env) => askFor(env, 'post'),
  now: (env) => showScreen(env, 'now'),
  inbox: (env) => showScreen(env, 'inbox'),
  followers: (env) => showScreen(env, 'followers'),
  menu: (env) => showScreen(env, 'menu'),
};

const shortcutKeyboard = {
  keyboard: SHORTCUT_ROWS.map((row) => row.map((text) => ({ text }))),
  resize_keyboard: true,
  is_persistent: true,
};

async function welcome(env) {
  await sendToOwner(env, WELCOME, shortcutKeyboard);
  return showScreen(env, 'menu');
}

async function statusCommand(env, text) {
  if (!text) return showScreen(env, 'status');
  await store.setStatus(env, text);
  return showScreen(env, 'status', { notice: 'Saved.' });
}

async function clearCommand(env) {
  await store.clearStatus(env);
  return showScreen(env, 'status', { notice: 'Status cleared.' });
}

async function postCommand(env, text) {
  if (!text) return askFor(env, 'post');
  const post = await store.addPost(env, text, DEFAULT_LOG);
  return showScreen(env, 'log', { notice: post ? 'Posted.' : "That didn't post." });
}

async function unpostCommand(env) {
  const removed = await store.removePost(env, 'latest', DEFAULT_LOG);
  return showScreen(env, 'log', { notice: removed ? 'Removed the latest post.' : 'The log is already empty.' });
}

async function nowCommand(env, text) {
  if (!text) return showScreen(env, 'now');
  const colon = text.indexOf(':');
  const [first, ...rest] = text.split(/\s+/);
  const [label, value] = colon > 0 ? [text.slice(0, colon), text.slice(colon + 1)] : [first, rest.join(' ')];
  const result = await upsertNowRow(env, label, value);
  const removal = result.removed ? `Removed "${label.trim()}".` : `There's no "${label.trim()}" row.`;
  return showScreen(env, 'now', { notice: result.row ? 'Saved.' : removal });
}

const COMMANDS = [
  { name: 'menu', description: 'Open the panel', run: (env) => showScreen(env, 'menu') },
  { name: 'status', description: 'Set the line under the clock', run: statusCommand },
  { name: 'post', description: 'Add a post to the log', run: postCommand },
  { name: 'now', description: 'Change the now list', run: nowCommand },
  { name: 'inbox', description: 'Read notes and drawings', run: (env) => showScreen(env, 'inbox') },
  { name: 'followers', description: 'See the X follower count', run: (env) => showScreen(env, 'followers') },
  { name: 'clear', description: 'Remove the status', run: clearCommand },
  { name: 'unpost', description: 'Remove the latest post', run: unpostCommand },
  { name: 'login', description: 'Get a link to the web admin', run: (env) => sendLoginCode(env) },
  { name: 'cancel', description: 'Stop what I was asking for', run: (env) => showScreen(env, 'menu') },
  { name: 'help', description: 'Show what I can do', run: (env) => sendToOwner(env, helpText(), shortcutKeyboard) },
];

const HIDDEN_COMMANDS = { start: welcome };

function helpText() {
  return [HELP_INTRO, '', ...COMMANDS.map(({ name, description }) => `/${name}  ${description}`)].join('\n');
}

export async function registerCommands(env) {
  const chat = { type: 'chat', chat_id: ownerId(env) };
  const commands = COMMANDS.map(({ name, description }) => ({ command: name, description }));
  const responses = await Promise.all([
    tg(env, 'setMyCommands', { commands, scope: chat }),
    tg(env, 'deleteMyCommands', { scope: { type: 'default' } }),
    tg(env, 'setChatMenuButton', { chat_id: ownerId(env), menu_button: { type: 'commands' } }),
  ]);
  return responses.every((response) => response.ok);
}

async function runCommand(env, text) {
  const [word] = text.split(/\s+/);
  const name = word.slice(1).toLowerCase().replace(/@.*$/, '');
  const run = HIDDEN_COMMANDS[name] || COMMANDS.find((command) => command.name === name)?.run;
  if (!run) return sendToOwner(env, `Don't know /${name}. /help lists everything.`);
  await cancelPending(env);
  return run(env, text.slice(word.length).trim());
}

async function handleMessage(env, text) {
  if (text.startsWith('/')) return runCommand(env, text);
  const shortcut = SHORTCUTS[text.toLowerCase()];
  if (!shortcut) return handlePanelReply(env, text);
  await cancelPending(env);
  return shortcut(env);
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
