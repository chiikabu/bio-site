export function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isAllowed(req, env) {
  return allowedOrigins(env).includes(req.headers.get('Origin') || '');
}

export function corsFor(req, env) {
  const origin = req.headers.get('Origin') || '';
  const list = allowedOrigins(env);
  return {
    'Access-Control-Allow-Origin': list.includes(origin) ? origin : list[0] || '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export async function readJSON(req, maxBytes = 1_600_000) {
  const len = Number(req.headers.get('Content-Length') || 0);
  if (len > maxBytes) throw new HttpError(413, 'too big');
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'too big');
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new HttpError(400, 'bad json');
  }
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const ip = (req) => req.headers.get('CF-Connecting-IP') || 'unknown';

// small random ids for posts and inbox entries
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return Date.now().toString(36) + [...b].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 6);
}
