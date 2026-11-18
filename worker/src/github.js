import { collectGitHub } from '../../src/lib/gh.js';
import { mergeContent } from '../../src/lib/content.js';

const CACHE = 'https://github.internal/v2';
const REFRESH = 10 * 60 * 1000;

async function featuredRepo(env) {
  const { featured } = mergeContent(await env.KV.get('content', 'json'));
  return featured?.repo || '';
}

export async function getGitHub(env, ctx) {
  const c = globalThis.caches?.default;
  const hit = c && (await c.match(CACHE));
  if (hit) return hit.json();

  const [stored, featured] = await Promise.all([env.KV.get('gh', 'json'), featuredRepo(env)]);
  const sameRepo = stored?.featured?.repo === featured;
  const isCurrent = stored && sameRepo && Date.now() - stored.fetchedAt <= REFRESH;
  let data = stored;
  if (!isCurrent) {
    const fresh = await collectGitHub({
      owner: env.GITHUB_USER || 'chiikabu',
      featured,
      token: env.GITHUB_TOKEN,
      prev: stored && { ...stored, featured: sameRepo ? stored.featured : null },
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
