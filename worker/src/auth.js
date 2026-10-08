// admin sessions: a signed token (hmac-sha256 over the expiry), no session storage needed.
// you get one by typing the code the bot sends you, or with ADMIN_PASSWORD if you set one.

import { HttpError } from './http.js';

const enc = new TextEncoder();
const SESSION_DAYS = 14;
const CODE_TTL = 5 * 60; // seconds
const CODE_TRIES = 5;

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function requireSecret(env) {
  if (!env.SECRET || String(env.SECRET).length < 16) throw new HttpError(500, 'SECRET is missing or too short');
  return env.SECRET;
}

async function hmacKey(env, purpose) {
  return crypto.subtle.importKey('raw', enc.encode(`${requireSecret(env)}:${purpose}`), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function digest(env, purpose, value) {
  return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env, purpose), enc.encode(String(value))));
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function issueToken(env) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const payload = b64url(enc.encode(JSON.stringify({ exp })));
  const sig = b64url(await digest(env, 'session', payload));
  return { token: `${payload}.${sig}`, exp };
}

export async function verifyToken(env, req) {
  const header = req.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env, 'session'), fromB64url(sig), enc.encode(payload));
    if (!ok) return false;
    const { exp } = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return Number(exp) > Date.now();
  } catch {
    return false;
  }
}

export async function requireAdmin(env, req) {
  if (!(await verifyToken(env, req))) throw new HttpError(401, 'log in again');
}

// ---- one-time codes over telegram ----

export async function createCode(env) {
  if (await env.KV.get('code-cooldown')) throw new HttpError(429, 'wait a minute before asking for another code');
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const code = String(n).padStart(6, '0');
  const hash = b64url(await digest(env, 'login-code', code));
  await Promise.all([
    env.KV.put('login-code', JSON.stringify({ hash, exp: Date.now() + CODE_TTL * 1000, tries: 0 }), { expirationTtl: CODE_TTL }),
    env.KV.put('code-cooldown', '1', { expirationTtl: 60 }),
  ]);
  return code;
}

export async function checkCode(env, code) {
  const saved = await env.KV.get('login-code', 'json');
  if (!saved || saved.exp < Date.now()) return false;
  const given = b64url(await digest(env, 'login-code', String(code || '').trim()));
  if (sameBytes(enc.encode(given), enc.encode(saved.hash))) {
    await env.KV.delete('login-code');
    return true;
  }
  saved.tries += 1;
  if (saved.tries >= CODE_TRIES) await env.KV.delete('login-code');
  else await env.KV.put('login-code', JSON.stringify(saved), { expirationTtl: 60 + Math.max(0, Math.ceil((saved.exp - Date.now()) / 1000)) });
  return false;
}

// ---- optional password ----

export async function checkPassword(env, ipAddr, password) {
  if (!env.ADMIN_PASSWORD) return false;
  const key = `pw:${ipAddr}`;
  const tries = Number((await env.KV.get(key)) || 0);
  if (tries >= 8) throw new HttpError(429, 'too many tries, wait a bit');
  const ok = sameBytes(await digest(env, 'password', password), await digest(env, 'password', env.ADMIN_PASSWORD));
  if (!ok) await env.KV.put(key, String(tries + 1), { expirationTtl: 15 * 60 });
  return ok;
}
