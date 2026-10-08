// html string renderers for the content-driven parts of the page. pure functions, so the build can
// bake the defaults into index.html and the browser can re-render when the api says something changed.

import { esc, inline, block, safeUrl } from './markup.js';

const repoUrl = (owner, repo) => `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

export function renderBio(bio) {
  return block(bio);
}

export function renderLinks(links = []) {
  return links
    .map((l) => ({ ...l, url: safeUrl(l.url) }))
    .filter((l) => l.url)
    .map((l) => `<a href="${esc(l.url)}" rel="me">${esc(l.label)}</a>`)
    .join('<span class="sep" aria-hidden="true">·</span>');
}

export function renderNow(now = []) {
  return now.map((n) => `<div><dt>${esc(n.label)}</dt><dd>${inline(n.text)}</dd></div>`).join('');
}

export function renderFeatured(f, { owner }) {
  if (!f) return '';
  const src = f.repo ? repoUrl(owner, f.repo) : '';
  const title = src ? `<a href="${esc(src)}">${esc(f.title)}</a>` : esc(f.title);
  const chain = f.chain?.length
    ? `<p class="chain mono" aria-label="${esc(f.chain.join(', then '))}">${f.chain
        .map((s, i) => (i ? `<span><i>→</i> ${esc(s)}</span>` : `<span>${esc(s)}</span>`))
        .join('')}</p>`
    : '';
  const repoBits = f.repo
    ? `<p class="meta mono" data-gh-meta="${esc(f.repo)}"></p><ol class="commits mono" data-gh-commits="${esc(f.repo)}" aria-label="latest commits" hidden></ol>`
    : '';
  const play = safeUrl(f.play);
  const actions = [
    play && `<a class="btn" href="${esc(play)}">${esc(f.playLabel || 'play it in your browser')}</a>`,
    src && `<a href="${esc(src)}">source</a>`,
  ].filter(Boolean);
  return (
    `<h3 class="project__title">${title}</h3>` +
    `<div class="project__desc">${block(f.description)}</div>` +
    chain +
    repoBits +
    (actions.length ? `<p class="actions">${actions.join('')}</p>` : '') +
    (f.fine ? `<p class="fine">${inline(f.fine)}</p>` : '')
  );
}

export function renderProjects(projects = []) {
  return projects
    .map((p) => {
      const url = safeUrl(p.url);
      const name = url ? `<a class="name" href="${esc(url)}">${esc(p.name)}</a>` : `<span class="name">${esc(p.name)}</span>`;
      const desc = p.description ? `<span class="desc">${inline(p.description)}</span>` : '';
      const meta = p.repo ? `<span class="rmeta mono" data-gh-repo="${esc(p.repo)}"></span>` : '';
      return `<li>${name}${desc}${meta}</li>`;
    })
    .join('');
}

export function logDate(iso, timeZone) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  const opts = { timeZone, month: 'short', day: 'numeric' };
  const year = (x) => new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(x);
  if (year(d) !== year(new Date())) opts.year = 'numeric';
  return new Intl.DateTimeFormat('en-US', opts).format(d).toLowerCase();
}

const SHOWN = 6;

export function renderLog(log = [], { timeZone }) {
  const posts = [...log].sort((a, b) => (a.at < b.at ? 1 : -1));
  const li = (p) =>
    `<li data-id="${esc(p.id)}"><time datetime="${esc(p.at)}">${esc(logDate(p.at, timeZone))}</time><div>${block(p.text)}</div></li>`;
  const recent = posts.slice(0, SHOWN).map(li).join('');
  const older = posts.slice(SHOWN);
  return (
    `<ol class="log">${recent}</ol>` +
    (older.length
      ? `<details class="older"><summary>${older.length} older post${older.length === 1 ? '' : 's'}</summary><ol class="log">${older.map(li).join('')}</ol></details>`
      : '')
  );
}
