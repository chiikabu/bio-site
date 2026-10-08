// runs in ci before the build: saves github data to public/data/github.json so the page has
// something to show instantly. only matters when the site runs without the worker; with the
// worker, /github serves the same data live.

import { mkdir, writeFile } from 'node:fs/promises';
import { config } from '../src/config.js';
import { collectGitHub } from '../src/lib/gh.js';

const data = await collectGitHub({
  owner: config.github,
  featured: config.featuredRepo,
  token: process.env.GITHUB_TOKEN,
  userAgent: 'chiikabu.moe snapshot',
}).catch((err) => {
  console.warn('snapshot failed:', err.message);
  return null;
});

if (!data) {
  console.warn('github unreachable, skipping the snapshot (the page will fetch live instead)');
  process.exit(0);
}

const dir = new URL('../public/data/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('github.json', dir), JSON.stringify(data));
console.log(
  `snapshot: ${data.repos.length} repos, ${data.events.length} events, ${data.prs.length} merged prs elsewhere, ` +
    `${data.calendar ? data.calendar.total + ' contributions' : 'no calendar'}`,
);
