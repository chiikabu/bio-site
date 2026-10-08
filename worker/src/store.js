// everything the site shows from the api lives in KV under a handful of keys:
//   content  partial content (only what was changed from the defaults)
//   log      posts, newest first
//   status   { text, at }
//   rev      bumped on every change, so open tabs can ask "anything new?" cheaply
//   inbox    notes visitors sent, newest first (doodles live under doodle:<id>)

import { sanitizeContent, sanitizePost, sanitizeStatus, LIMITS } from '../../src/lib/content.js';
import { newId } from './http.js';

const STATE_CACHE = 'https://state.internal/v1';
const INBOX_KEEP = 100;
const DOODLE_DAYS = 90;
const PUBLIC_LOG = 30;

const cache = () => globalThis.caches?.default;

async function bump(env) {
  await env.KV.put('rev', String(Date.now()));
  await cache()?.delete(STATE_CACHE);
}

export async function readState(env, ctx) {
  const c = cache();
  const hit = c && (await c.match(STATE_CACHE));
  if (hit) return hit.json();
  const [rev, content, log, status] = await Promise.all([
    env.KV.get('rev'),
    env.KV.get('content', 'json'),
    env.KV.get('log', 'json'),
    env.KV.get('status', 'json'),
  ]);
  const body = { rev: rev || '0', content: content || null, log: log ? log.slice(0, PUBLIC_LOG) : null, status: status || null };
  // a few seconds at the edge keeps KV reads low when lots of tabs are polling
  if (c) ctx?.waitUntil?.(c.put(STATE_CACHE, new Response(JSON.stringify(body), { headers: { 'Cache-Control': 'max-age=10' } })));
  return body;
}

export async function saveContent(env, input) {
  const content = sanitizeContent(input);
  await env.KV.put('content', JSON.stringify(content));
  await bump(env);
  return content;
}

export async function getLog(env) {
  return (await env.KV.get('log', 'json')) || null;
}

// the log starts as null ("use the site's default posts"); the first edit turns it into a real list
export async function addPost(env, text, defaults = []) {
  const clean = sanitizePost(text);
  if (!clean) return null;
  const log = (await getLog(env)) ?? defaults;
  const post = { id: newId(), at: new Date().toISOString(), text: clean };
  await env.KV.put('log', JSON.stringify([post, ...log].slice(0, LIMITS.logKeep)));
  await bump(env);
  return post;
}

export async function removePost(env, id, defaults = []) {
  const log = (await getLog(env)) ?? defaults;
  const next = id === 'latest' ? log.slice(1) : log.filter((p) => p.id !== id);
  if (next.length === log.length) return false;
  await env.KV.put('log', JSON.stringify(next));
  await bump(env);
  return true;
}

export async function setStatus(env, text) {
  const clean = sanitizeStatus(text);
  if (!clean) return clearStatus(env);
  const status = { text: clean, at: new Date().toISOString() };
  await env.KV.put('status', JSON.stringify(status));
  await bump(env);
  return status;
}

export async function clearStatus(env) {
  await env.KV.delete('status');
  await bump(env);
  return null;
}

export async function getStatus(env) {
  return env.KV.get('status', 'json');
}

export async function getContent(env) {
  return env.KV.get('content', 'json');
}

export async function addToInbox(env, { from, message, doodle }) {
  const id = newId();
  const inbox = (await env.KV.get('inbox', 'json')) || [];
  const entry = { id, at: new Date().toISOString(), from, message, doodle: !!doodle };
  const writes = [env.KV.put('inbox', JSON.stringify([entry, ...inbox].slice(0, INBOX_KEEP)))];
  if (doodle) writes.push(env.KV.put(`doodle:${id}`, doodle, { expirationTtl: DOODLE_DAYS * 86400 }));
  await Promise.all(writes);
  return entry;
}

export async function getInbox(env) {
  return (await env.KV.get('inbox', 'json')) || [];
}

export async function removeFromInbox(env, id) {
  const inbox = await getInbox(env);
  const next = inbox.filter((e) => e.id !== id);
  await Promise.all([env.KV.put('inbox', JSON.stringify(next)), env.KV.delete(`doodle:${id}`)]);
  return next.length !== inbox.length;
}

export async function getDoodle(env, id) {
  return env.KV.get(`doodle:${id}`);
}
