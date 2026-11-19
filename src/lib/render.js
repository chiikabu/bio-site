import { esc, inline, block, safeUrl } from './markup.js';

const repoUrl = (owner, repo) => `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
const icon = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const DEFAULT_PLAY_LABEL = 'play it in your browser';

function downloadName({ download, title }) {
  const file = new URL(download).pathname.split('/').pop();
  return file && file !== 'index.html' ? file : `${title.trim().replace(/[^\w.-]+/g, '-')}.html`;
}

export function renderBio(bio) {
  return block(bio);
}

const where = (url) => url.replace(/^(https?:\/\/(www\.)?|mailto:)/, '').replace(/\/$/, '');

const PLATFORM_ICONS = [
  [/(^|\.)github\.com$/, 'ic-github'],
  [/(^|\.)(x|twitter)\.com$/, 'ic-x'],
  [/(^|\.)(t\.me|telegram\.(me|org))$/, 'ic-telegram'],
];

function platformIcon(url) {
  const host = URL.canParse(url) ? new URL(url).hostname : '';
  return PLATFORM_ICONS.find(([pattern]) => pattern.test(host))?.[1] || 'ic-link';
}

export function renderLinks(links = []) {
  return links
    .map((l) => ({ ...l, url: safeUrl(l.url) }))
    .filter((l) => l.url)
    .map((l) => `<li><a class="task" href="${esc(l.url)}" rel="me">${icon(platformIcon(l.url))}<span><b>${esc(l.label)}</b><small>${esc(where(l.url))}</small></span></a></li>`)
    .join('');
}

export function renderNow(now = []) {
  return now.map((n) => `<div><dt>${esc(n.label)}</dt><dd>${inline(n.text)}</dd></div>`).join('');
}

function items({ featured: f, projects = [] }, owner) {
  const list = [];
  if (f) {
    list.push({
      id: 'f',
      icon: 'ic-app',
      name: f.title,
      type: 'Featured project',
      url: f.repo ? repoUrl(owner, f.repo) : safeUrl(f.play) || '',
      play: safeUrl(f.play) || '',
      playLabel: f.playLabel || DEFAULT_PLAY_LABEL,
      playName: f.title,
      featured: f,
    });
  }
  projects.forEach((p, i) =>
    list.push({
      id: `p${i}`,
      icon: p.play ? 'ic-app' : 'ic-folder',
      name: p.name,
      type: p.repo ? 'GitHub repository' : 'Project',
      url: safeUrl(p.url) || '',
      play: safeUrl(p.play) || '',
      playLabel: p.playLabel || DEFAULT_PLAY_LABEL,
      playName: p.name,
      project: p,
    }),
  );
  return list;
}

export function renderFiles(content, { owner }) {
  return items(content, owner)
    .map(
      (it, i) =>
        `<li><button class="file" type="button" data-item="${it.id}" data-url="${esc(it.url)}"` +
        (it.play ? ` data-play="${esc(it.play)}" data-play-label="${esc(it.playLabel)}" data-play-name="${esc(it.playName)}"` : '') +
        ` aria-selected="${i === 0}">${icon(it.icon)}<span class="file__name">${esc(it.name)}</span><span class="file__type">${it.type}</span></button></li>`,
    )
    .join('');
}

export function renderPreviews(content, { owner }) {
  return items(content, owner)
    .map((it, i) => {
      const open = `<article data-item="${it.id}"${i === 0 ? ' class="is-shown"' : ''}>`;
      if (it.featured) {
        const f = it.featured;
        const src = f.repo ? repoUrl(owner, f.repo) : '';
        const chain = f.chain?.length
          ? `<ol class="chain" aria-label="${esc(f.chain.join(', then '))}">${f.chain.map((s) => `<li><span>${esc(s)}</span></li>`).join('')}</ol>`
          : '';
        const actions = [
          it.play && `<a class="btn btn--default" href="${esc(it.play)}" data-browse="${esc(f.title)}">${esc(it.playLabel)}</a>`,
          src && `<a href="${esc(src)}">source</a>`,
          safeUrl(f.download) && `<a href="${esc(safeUrl(f.download))}" download="${esc(downloadName(f))}">download the html</a>`,
        ].filter(Boolean);
        return (
          open +
          `<h3>${esc(f.title)}</h3>` +
          `<div class="project__desc">${block(f.description)}</div>` +
          chain +
          (actions.length ? `<p class="actions">${actions.join('')}</p>` : '') +
          (f.fine ? `<p class="fine">${inline(f.fine)}</p>` : '') +
          (f.repo
            ? `<div data-gh-receipt hidden><p class="props" data-gh-meta="${esc(f.repo)}"></p>` +
              `<ol class="commits" data-gh-commits="${esc(f.repo)}" hidden></ol></div>`
            : '') +
          `</article>`
        );
      }
      const p = it.project;
      const actions = [
        it.play && `<a class="btn btn--default" href="${esc(it.play)}" data-browse="${esc(p.name)}">${esc(it.playLabel)}</a>`,
        it.url && `<a class="btn" href="${esc(it.url)}">Open</a>`,
      ].filter(Boolean);
      return (
        open +
        `<h3>${esc(p.name)}</h3>` +
        (p.description ? `<div class="project__desc"><p>${inline(p.description)}</p></div>` : '') +
        (actions.length ? `<p class="actions">${actions.join('')}</p>` : '') +
        (p.repo ? `<p class="props" data-gh-repo="${esc(p.repo)}" hidden></p>` : '') +
        `</article>`
      );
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

export function renderTip(xmr) {
  if (!xmr) return '';
  return (
    `<div class="taskdlg__main">${icon('ic-coin')}<div>` +
    `<p class="instruction">Buy me a snack with Monero</p>` +
    `<p>XMR only. Copy the address below, or scan the code with your wallet.</p>` +
    `<textarea class="xmr__addr" readonly spellcheck="false" aria-label="Monero address">${esc(xmr)}</textarea>` +
    `<button class="expander" type="button" data-qr aria-expanded="false"><span>Show QR code</span></button>` +
    `<div class="xmr__qr" hidden></div>` +
    `</div></div>` +
    `<div class="taskdlg__buttons"><button class="btn btn--default" type="button" data-copy>Copy address</button>` +
    `<a class="btn" href="monero:${esc(xmr)}">Open in wallet</a></div>` +
    `<p class="taskdlg__foot">${icon('ic-info')}<span>After pasting, check the first and last few characters match.</span></p>`
  );
}
