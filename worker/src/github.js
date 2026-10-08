// github data for the page, fetched with the worker's token and shared by every visitor,
// so nobody's browser runs into github's 60-requests-an-hour limit
import { collectGitHub } from '../../src/lib/gh.js';

const CACHE = 'https://github.internal/v2';
const REFRESH = 10 * 60 * 1000;

export async function getGitHub(env, ctx) {
  const c = globalThis.caches?.default;
  const hit = c && (await c.match(CACHE));
  if (hit) return hit.json();

  const stored = await env.KV.get('gh', 'json');
  let data = stored;
  if (!stored || Date.now() - stored.fetchedAt > REFRESH) {
    const fresh = await collectGitHub({
      owner: env.GITHUB_USER || 'chiikabu',
      featured: env.FEATURED_REPO || '',
      token: env.GITHUB_TOKEN,
      prev: stored,
      userAgent: 'chiikabu.moe',
    }).catch(() => null);
    if (fresh) {
      data = fresh;
      ctx?.waitUntil?.(env.KV.put('gh', JSON.stringify(fresh)));
    }
  }
  if (data && c) ctx?.waitUntil?.(c.put(CACHE, new Response(JSON.stringify(data), { headers: { 'Cache-Control': 'max-age=120' } })));
  return data;
}
