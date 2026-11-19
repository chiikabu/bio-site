import { DEFAULT_CONTENT, DEFAULT_LOG, SECTION_NAMES, mergeContent, sanitizeContent } from '../../src/lib/content.js';
import { plain } from '../../src/lib/markup.js';
import * as store from './store.js';
import { sendToOwner, editOwnerMessage, answerButton, sendPhotoToOwner } from './telegram.js';
import { getFollowers, followerChange } from './x.js';
import { createCode } from './auth.js';

const PENDING_KEY = 'bot:pending';
const DRAFT_KEY = 'bot:draft';
const PENDING_SECONDS = 600;
const SAVED = 'Saved.';
const LISTED = 5;
const PREVIEW = 900;
const MAX_LINKS = 8;
const MAX_PROJECTS = 12;
const XMR_LENGTHS = [95, 106];
const DRAFT_PLACES = ['status', 'post'];

class InputError extends Error {}

const button = (text, data) => ({ text, callback_data: data });
const keyboard = (...rows) => ({ inline_keyboard: rows });
const backRow = [button('« Back', 'menu')];
const preview = (text) => (text.length > PREVIEW ? `${text.slice(0, PREVIEW)}…` : text);
const siteOf = (env) => String(env.SITE_URL || 'https://chiikabu.moe').replace(/\/$/, '');
const signed = (number) => (number > 0 ? `+${number}` : String(number));
const page = (title, hint, body) => [title, hint, '', body].join('\n');

const currentContent = async (env) => mergeContent(await store.getContent(env));
const currentLog = async (env) => (await store.getLog(env)) ?? DEFAULT_LOG;

async function patchContent(env, patch) {
  const saved = (await store.getContent(env)) || {};
  return store.saveContent(env, { ...saved, ...patch });
}

const removeButtons = (items, labelOf, action) => items.map((item, index) => [button(`Remove ${labelOf(item)}`, `${action}:${index}`)]);

const FEATURED_FIELDS = {
  title: 'Title',
  description: 'Description',
  play: 'Play link',
  playLabel: 'Button label',
  download: 'Download link',
  fine: 'Fine print',
  repo: 'GitHub repo',
  chain: 'Pipeline',
};

const PROMPTS = {
  status: 'Send the new status.',
  post: 'Send the post for the log.',
  now: 'Send the row as "label: text". An existing label gets replaced.',
  bio: 'Send the new bio. A blank line starts a new paragraph.',
  link: 'Send the link as "label | https://…".',
  project: 'Send the project as "name | https://… | description".',
  xmr: 'Send the Monero address.',
  'featured.title': 'Send the featured project title.',
  'featured.description': 'Send the featured project description.',
  'featured.play': 'Send the play link (https://…).',
  'featured.playLabel': 'Send the text for the play button.',
  'featured.download': 'Send the download link (https://…).',
  'featured.fine': 'Send the fine print.',
  'featured.repo': 'Send the GitHub repo name.',
  'featured.chain': 'Send the pipeline steps, separated by commas.',
};

const screens = {
  async menu(env) {
    const [status, followers] = await Promise.all([store.getStatus(env), getFollowers(env)]);
    return {
      text: [
        'chiikabu.moe',
        '',
        `Status: ${status?.text || 'none'}`,
        `X followers: ${followers?.followers ?? 'unknown'}`,
        '',
        "Pick what to change, or just send me some text and I'll ask where it goes.",
      ].join('\n'),
      keyboard: keyboard(
        [button('Status', 'status'), button('Log', 'log')],
        [button('Now', 'now'), button('Bio', 'bio')],
        [button('Links', 'links'), button('Projects', 'projects')],
        [button('Featured', 'featured'), button('Tip jar', 'tip')],
        [button('Sections', 'sections'), button('Inbox', 'inbox')],
        [button('Followers', 'followers'), button('Web admin', 'login')],
      ),
    };
  },

  async status(env) {
    const status = await store.getStatus(env);
    return {
      text: page('Status', 'The line under the clock on the site.', status?.text || 'No status set.'),
      keyboard: keyboard([button('Set status', 'ask:status'), button('Clear', 'status-clear')], backRow),
    };
  },

  async log(env) {
    const posts = (await currentLog(env)).slice(0, LISTED);
    const lines = posts.map((post, index) => `${index + 1}. ${post.at.slice(0, 10)}  ${plain(post.text)}`);
    return {
      text: page('Log', 'Short posts in log.txt, newest first.', lines.join('\n\n') || 'The log is empty.'),
      keyboard: keyboard([button('Add post', 'ask:post')], ...posts.map((post, index) => [button(`Delete ${index + 1}`, `post-del:${post.id}`)]), backRow),
    };
  },

  async now(env) {
    const { now } = await currentContent(env);
    const lines = now.map((row) => `${row.label}: ${plain(row.text)}`);
    return {
      text: page('Now', 'The list on the sticky note.', lines.join('\n') || 'The now list is empty.'),
      keyboard: keyboard([button('Add or change a row', 'ask:now')], ...removeButtons(now, (row) => row.label, 'now-del'), backRow),
    };
  },

  async bio(env) {
    const { bio } = await currentContent(env);
    return {
      text: page('Bio', 'The text at the top of the Welcome window.', preview(bio)),
      keyboard: keyboard([button('Change bio', 'ask:bio'), button('Use default', 'bio-reset')], backRow),
    };
  },

  async links(env) {
    const { links } = await currentContent(env);
    const lines = links.map((link) => `${link.label}  ${link.url}`);
    return {
      text: page('Links', 'The "Find me elsewhere" list.', lines.join('\n') || 'No links.'),
      keyboard: keyboard([button('Add link', 'ask:link')], ...removeButtons(links, (link) => link.label, 'link-del'), backRow),
    };
  },

  async projects(env) {
    const { projects } = await currentContent(env);
    const lines = projects.map((project) => `${project.name}\n${project.url}\n${plain(project.description)}`);
    return {
      text: page('Projects', 'The files in the Projects folder.', preview(lines.join('\n\n')) || 'No projects.'),
      keyboard: keyboard([button('Add project', 'ask:project')], ...removeButtons(projects, (project) => project.name, 'project-del'), backRow),
    };
  },

  async featured(env) {
    const { featured } = await currentContent(env);
    const hint = 'The project with the play button. Tap a field to change it.';
    if (!featured) return { text: page('Featured', hint, 'No featured project is shown.'), keyboard: keyboard([button('Show the default one', 'featured-on')], backRow) };
    const lines = Object.entries(FEATURED_FIELDS).map(([key, label]) => `${label}: ${preview(String([featured[key]].flat().join(', ')))}`);
    const fieldButtons = Object.entries(FEATURED_FIELDS).map(([key, label]) => button(label, `ask:featured.${key}`));
    const fieldRows = [];
    for (let index = 0; index < fieldButtons.length; index += 2) fieldRows.push(fieldButtons.slice(index, index + 2));
    return {
      text: page('Featured', hint, lines.join('\n\n')),
      keyboard: keyboard(...fieldRows, [button('Hide featured project', 'featured-off')], backRow),
    };
  },

  async tip(env) {
    const { xmr } = await currentContent(env);
    return {
      text: page('Tip jar', 'The Monero address people can tip.', xmr || 'No address set, so the tip jar is hidden.'),
      keyboard: keyboard([button('Change address', 'ask:xmr'), button('Remove', 'tip-clear')], backRow),
    };
  },

  async sections(env) {
    const { sections } = await currentContent(env);
    const toggles = Object.entries(SECTION_NAMES).map(([key, name]) => [button(`${sections[key] === false ? '✗' : '✓'} ${name}`, `section:${key}`)]);
    return { text: 'Sections\n\nTap one to show or hide it on the site.', keyboard: keyboard(...toggles, backRow) };
  },

  async inbox(env) {
    const notes = (await store.getInbox(env)).slice(0, LISTED);
    const lines = notes.map((note, index) => `${index + 1}. ${note.from || 'someone'}, ${note.at.slice(0, 10)}${note.doodle ? '  [drawing]' : ''}\n${note.message || ''}`.trim());
    const noteRows = notes.map((note, index) => [
      ...(note.doodle ? [button(`Show drawing ${index + 1}`, `inbox-show:${note.id}`)] : []),
      button(`Delete ${index + 1}`, `inbox-del:${note.id}`),
    ]);
    return { text: page('Inbox', 'Notes and drawings people sent from the site.', preview(lines.join('\n\n')) || 'No notes.'), keyboard: keyboard(...noteRows, backRow) };
  },

  async followers(env) {
    const tracked = await getFollowers(env);
    if (!tracked) return { text: "X followers\n\nCouldn't reach the follower count right now.", keyboard: keyboard([button('Try again', 'followers-refresh')], backRow) };
    const changes = [1, 7, 30]
      .map((days) => [days, followerChange(tracked, days)])
      .filter(([, change]) => change !== null)
      .map(([days, change]) => `${days === 1 ? 'Since yesterday' : `Last ${days} days`}: ${signed(change)}`);
    const tracking = `Tracking since ${tracked.history[0].date} (${tracked.history.length} day${tracked.history.length === 1 ? '' : 's'}).`;
    return {
      text: [`X followers (@${tracked.handle})`, '', String(tracked.followers), ...changes, '', tracking].join('\n'),
      keyboard: keyboard([button('Refresh', 'followers-refresh')], backRow),
    };
  },
};

async function removeAt(env, key, index) {
  const content = await currentContent(env);
  await patchContent(env, { [key]: content[key].filter((_, position) => position !== Number(index)) });
}

async function showDrawing(env, id) {
  const stored = await store.getDoodle(env, id);
  if (!stored) return sendToOwner(env, 'That drawing has expired.');
  const png = Uint8Array.from(atob(stored.slice(stored.indexOf(',') + 1)), (character) => character.charCodeAt(0));
  return sendPhotoToOwner(env, png, 'from the inbox');
}

export async function sendLoginCode(env) {
  const code = await createCode(env);
  const response = await sendToOwner(env, `Admin login code: ${code}\n\nOr just open ${siteOf(env)}/admin/#code=${code}\n(works once, for 5 minutes)`);
  return response.ok;
}

async function toggleSection(env, key) {
  if (!(key in SECTION_NAMES)) return;
  const { sections } = await currentContent(env);
  await patchContent(env, { sections: { ...sections, [key]: sections[key] === false } });
}

const buttons = {
  'status-clear': { run: (env) => store.clearStatus(env), then: 'status' },
  'bio-reset': { run: (env) => patchContent(env, { bio: DEFAULT_CONTENT.bio }), then: 'bio' },
  'tip-clear': { run: (env) => patchContent(env, { xmr: '' }), then: 'tip' },
  'featured-off': { run: (env) => patchContent(env, { featured: null }), then: 'featured' },
  'featured-on': { run: (env) => patchContent(env, { featured: DEFAULT_CONTENT.featured }), then: 'featured' },
  'followers-refresh': { run: (env) => getFollowers(env, { force: true }), then: 'followers' },
  'post-del': { run: (env, id) => store.removePost(env, id, DEFAULT_LOG), then: 'log' },
  'now-del': { run: (env, index) => removeAt(env, 'now', index), then: 'now' },
  'link-del': { run: (env, index) => removeAt(env, 'links', index), then: 'links' },
  'project-del': { run: (env, index) => removeAt(env, 'projects', index), then: 'projects' },
  'inbox-del': { run: (env, id) => store.removeFromInbox(env, id), then: 'inbox' },
  'inbox-show': { run: showDrawing, then: null },
  login: { run: sendLoginCode, then: null },
  section: { run: toggleSection, then: 'sections' },
};

export async function upsertNowRow(env, label, text) {
  const { now } = await currentContent(env);
  const key = label.trim().toLowerCase();
  const others = now.filter((row) => row.label.toLowerCase() !== key);
  const existing = now.find((row) => row.label.toLowerCase() === key);
  if (!text.trim()) {
    if (!existing) return { removed: false };
    await patchContent(env, { now: others });
    return { removed: true };
  }
  const row = { label: label.trim(), text: text.trim() };
  await patchContent(env, { now: existing ? now.map((each) => (each === existing ? row : each)) : [...others, row] });
  return { row };
}

const splitFields = (text) => text.split('|').map((part) => part.trim());

function repoOf(env, url) {
  const owner = env.GITHUB_USER || 'chiikabu';
  const match = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)/i);
  return match && match[1].toLowerCase() === owner.toLowerCase() ? match[2] : '';
}

const answers = {
  async status(env, text) {
    await store.setStatus(env, text);
    return 'status';
  },

  async post(env, text) {
    await store.addPost(env, text, DEFAULT_LOG);
    return 'log';
  },

  async now(env, text) {
    const colon = text.indexOf(':');
    if (colon < 1) throw new InputError('Write it as "label: text".');
    await upsertNowRow(env, text.slice(0, colon), text.slice(colon + 1));
    return 'now';
  },

  async bio(env, text) {
    await patchContent(env, { bio: text });
    return 'bio';
  },

  async link(env, text) {
    const [label, url] = splitFields(text);
    const [link] = sanitizeContent({ links: [{ label, url }] }).links;
    if (!link) throw new InputError('That needs a label and a full link, like "blog | https://example.com".');
    const { links } = await currentContent(env);
    if (links.length >= MAX_LINKS) throw new InputError(`The list holds ${MAX_LINKS} links at most. Remove one first.`);
    await patchContent(env, { links: [...links, link] });
    return 'links';
  },

  async project(env, text) {
    const [name, url = '', description = ''] = splitFields(text);
    if (!name) throw new InputError('That needs at least a name.');
    const { projects } = await currentContent(env);
    if (projects.length >= MAX_PROJECTS) throw new InputError(`The list holds ${MAX_PROJECTS} projects at most. Remove one first.`);
    await patchContent(env, { projects: [...projects, { name, url, description, repo: repoOf(env, url) }] });
    return 'projects';
  },

  async xmr(env, text) {
    const { xmr } = sanitizeContent({ xmr: text });
    if (xmr !== text.trim() || !XMR_LENGTHS.includes(xmr.length)) throw new InputError("That doesn't look like a Monero address.");
    await patchContent(env, { xmr });
    return 'tip';
  },
};

async function answerFeaturedField(env, field, text) {
  const { featured } = await currentContent(env);
  const value = field === 'chain' ? text.split(',').map((step) => step.trim()) : text;
  await patchContent(env, { featured: { ...(featured || DEFAULT_CONTENT.featured), [field]: value } });
  return 'featured';
}

const askedFor = async (env) => (await env.KV.get(PENDING_KEY, 'json'))?.field || null;

export const cancelPending = (env) => env.KV.delete(PENDING_KEY);

function show(env, text, buttons, messageId) {
  return messageId ? editOwnerMessage(env, messageId, text, buttons) : sendToOwner(env, text, buttons);
}

export async function showScreen(env, name, { messageId, notice } = {}) {
  const screen = await screens[name](env);
  return show(env, notice ? `${notice}\n\n${screen.text}` : screen.text, screen.keyboard, messageId);
}

export async function askFor(env, field, { messageId } = {}) {
  if (!PROMPTS[field]) return;
  await env.KV.put(PENDING_KEY, JSON.stringify({ field }), { expirationTtl: PENDING_SECONDS });
  return show(env, `${PROMPTS[field]}\n\nYour next message is the answer.`, keyboard([button('Cancel', 'cancel')]), messageId);
}

async function offerPlaces(env, text) {
  await env.KV.put(DRAFT_KEY, text, { expirationTtl: PENDING_SECONDS });
  const places = [button('Set as status', 'draft:status'), button('Post to the log', 'draft:post')];
  return sendToOwner(env, `Where should this go?\n\n${preview(text)}`, keyboard(places, [button('Never mind', 'draft:drop')]));
}

async function placeDraft(env, place, messageId) {
  const text = await env.KV.get(DRAFT_KEY);
  await env.KV.delete(DRAFT_KEY);
  if (place === 'drop') return showScreen(env, 'menu', { messageId });
  if (!DRAFT_PLACES.includes(place)) return;
  if (!text) return show(env, 'That one expired. Send it again.', keyboard(backRow), messageId);
  return showScreen(env, await answers[place](env, text), { messageId, notice: SAVED });
}

export async function handlePanelButton(env, query) {
  const data = String(query.data || '');
  const separator = data.indexOf(':');
  const name = separator < 0 ? data : data.slice(0, separator);
  const argument = separator < 0 ? '' : data.slice(separator + 1);
  const messageId = query.message?.message_id;

  await answerButton(env, query.id);
  if (name === 'ask') return askFor(env, argument, { messageId });
  if (name === 'draft') return placeDraft(env, argument, messageId);
  if (name === 'cancel') {
    await cancelPending(env);
    return showScreen(env, 'menu', { messageId });
  }
  if (screens[name]) {
    await cancelPending(env);
    return showScreen(env, name, { messageId });
  }
  const action = buttons[name];
  if (!action) return;
  await action.run(env, argument);
  if (action.then) return showScreen(env, action.then, { messageId });
}

export async function handlePanelReply(env, text) {
  const field = await askedFor(env);
  if (!field) return offerPlaces(env, text);
  try {
    const isFeaturedField = field.startsWith('featured.');
    const next = isFeaturedField ? await answerFeaturedField(env, field.slice('featured.'.length), text) : await answers[field](env, text);
    await cancelPending(env);
    return showScreen(env, next, { notice: SAVED });
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return sendToOwner(env, `${error.message}\n\nSend it again, or cancel.`, keyboard([button('Cancel', 'cancel')]));
  }
}
