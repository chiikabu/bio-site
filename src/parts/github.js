import { animate, utils, stagger } from 'animejs';
import { ago, agoShort } from '../lib/time.js';
import { esc } from '../lib/markup.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const SEP = ' <span class="sep">·</span> ';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const bits = (list) => list.filter(Boolean).map((b) => `<span class="bit">${b}</span>`).join(SEP);
const timeAgo = (iso, short = false) =>
  `<time datetime="${esc(iso)}" data-ago${short ? '-short' : ''}="${esc(iso)}" title="${esc(ago(iso))}">${esc(short ? agoShort(iso) : ago(iso))}</time>`;

// everything github-shaped on the page. the data comes from live.js; this only draws it.
export function createGitHubView({ config, motion, sections }) {
  const owner = config.github;
  const $tracker = document.getElementById('tracker');
  const $total = document.getElementById('tracker-total');
  const $tip = document.getElementById('tip');
  const $feed = document.getElementById('gh-feed');
  const $prs = document.getElementById('prs');
  const $elsewhere = document.querySelector('.elsewhere');

  let data = null;
  let dotsShown = false;
  let currentDots = [];
  let drawnWidth = 0;
  let firstFeed = true;
  const seenFeed = new Set();

  // ---- contribution dots ----
  function renderTracker() {
    const cal = data?.calendar;
    $tracker.parentElement.hidden = !cal?.days?.length;
    if (!cal?.days?.length) return;
    const W = $tracker.clientWidth || 560;
    drawnWidth = W;
    const days = [...cal.days].sort((a, b) => (a.date < b.date ? -1 : 1));
    const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    const cells = Array(firstDow).fill(null).concat(days);
    let weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    weeks = weeks.slice(-Math.min(53, Math.floor(W / (W < 480 ? 14 : 10.4))));

    const top = 16;
    const cell = W / weeks.length;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${top + 7 * cell}`, role: 'img', 'aria-label': `${cal.total} contributions in the last year` });
    let lastMonth = -1;
    let lastLabelX = -99;
    const dots = [];
    weeks.forEach((week, wi) => {
      const first = week.find(Boolean);
      if (first) {
        const mo = Number(first.date.slice(5, 7)) - 1;
        const x = wi * cell + cell * 0.14;
        if (mo !== lastMonth && x - lastLabelX > cell * 3.2 && x < W - 22) {
          const t = svgEl('text', { class: 'm', x, y: 10 });
          t.textContent = MONTHS[mo];
          svg.append(t);
          lastLabelX = x;
        }
        lastMonth = mo;
      }
      week.forEach((day, di) => {
        if (!day) return;
        const dot = svgEl('circle', {
          class: 'dot',
          cx: wi * cell + cell / 2,
          cy: top + di * cell + cell / 2,
          r: cell * 0.36,
          'data-l': day.level,
          'data-w': wi,
          'data-c': day.count,
          'data-d': day.date,
        });
        svg.append(dot);
        dots.push(dot);
      });
    });
    $tracker.replaceChildren(svg);
    const months = Math.round((weeks.length * 7) / 30.4);
    $total.textContent = `${cal.total.toLocaleString('en-US')} contributions in the last year${weeks.length < 50 ? `, last ${months} months shown` : ''}`;

    currentDots = dots;
    if (motion && !dotsShown) {
      utils.set(dots, { opacity: 0 });
      revealDots();
    }
  }

  // fade the dots in the first time they come into view. if the page jumped past them (a link
  // to #telegram, say), they just appear, so they're never stuck invisible
  function revealDots() {
    if (dotsShown || !currentDots.length) return;
    const r = $tracker.getBoundingClientRect();
    if (r.top > window.innerHeight - 40) return;
    dotsShown = true;
    window.removeEventListener('scroll', onScrollCheck);
    if (r.bottom < 0) utils.set(currentDots, { opacity: 1 });
    else animate(currentDots, { opacity: [0, 1], duration: 450, ease: 'outQuad', delay: (el) => Number(el.dataset.w) * 14 });
  }
  const onScrollCheck = () => requestAnimationFrame(revealDots);
  if (motion) window.addEventListener('scroll', onScrollCheck, { passive: true });

  // small tooltip instead of the browser's slow <title> one
  $tracker.addEventListener('pointerover', (e) => {
    const dot = e.target.closest?.('.dot');
    if (!dot) return;
    const n = Number(dot.dataset.c);
    const d = new Date(dot.dataset.d + 'T12:00:00Z');
    $tip.textContent = `${n || 'no'} contribution${n === 1 ? '' : 's'} · ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
    $tip.hidden = false;
    const box = $tracker.parentElement.getBoundingClientRect();
    const r = dot.getBoundingClientRect();
    const x = Math.min(Math.max(r.left - box.left + r.width / 2, 60), box.width - 60);
    $tip.style.left = `${x}px`;
    $tip.style.top = `${r.top - box.top - 30}px`;
  });
  $tracker.addEventListener('pointerleave', () => ($tip.hidden = true));

  // ---- activity feed ----
  function renderFeed() {
    const events = data?.events || [];
    if (!data) {
      $feed.innerHTML = `<li class="empty">github isn't answering right now, probably rate limits. it's all <a href="https://github.com/${esc(owner)}">on github</a>.</li>`;
      return;
    }
    if (!events.length) {
      $feed.innerHTML = '<li class="empty">nothing public lately.</li>';
      return;
    }
    const key = (e) => `${e.type}|${e.repo}|${e.at}`;
    $feed.innerHTML = events
      .slice(0, 6)
      .map((e) => {
        const times = e.n > 1 ? ` <span class="times">(${e.n} times)</span>` : '';
        const msg = e.msg ? `<span class="msg">${esc(e.msg)}</span>` : '';
        return `<li data-k="${esc(key(e))}">${timeAgo(e.at, true)}<span>${esc(e.text)} <a href="${esc(e.url)}">${esc(e.name)}</a>${times}${msg}</span></li>`;
      })
      .join('');
    const fresh = [...$feed.querySelectorAll('li[data-k]')].filter((li) => !seenFeed.has(li.dataset.k));
    fresh.forEach((li) => seenFeed.add(li.dataset.k));
    if (motion && !firstFeed && fresh.length) {
      animate(fresh, { opacity: [0, 1], y: [-6, 0], duration: 450, delay: stagger(70), ease: 'outCubic' });
    }
    firstFeed = false;
  }

  // ---- numbers inside the project blocks (they get re-rendered when content changes) ----
  function fillProjects() {
    const repos = new Map((data?.repos || []).map((r) => [r.name, r]));

    document.querySelectorAll('[data-gh-meta]').forEach((el) => {
      const repo = repos.get(el.dataset.ghMeta);
      const list = [];
      if (repo) list.push(`★ ${repo.stars}`, `pushed ${timeAgo(repo.pushedAt)}`);
      if (data?.featured?.repo === el.dataset.ghMeta) {
        const langs = Object.entries(data.featured.languages || {}).sort((a, b) => b[1] - a[1]);
        const total = langs.reduce((a, [, n]) => a + n, 0);
        langs
          .filter(([, n]) => total && n / total >= 0.05)
          .slice(0, 3)
          .forEach(([l, n]) => list.push(`${esc(l.toLowerCase())} ${Math.round((n / total) * 100)}%`));
      }
      el.innerHTML = bits(list);
      el.hidden = !list.length;
    });

    document.querySelectorAll('[data-gh-commits]').forEach((el) => {
      const commits = data?.featured?.repo === el.dataset.ghCommits ? data.featured.commits.slice(0, 3) : [];
      el.hidden = !commits.length;
      el.innerHTML = commits
        .map((c) => `<li><a href="${esc(c.url)}" title="${esc(c.sha.slice(0, 7))}: ${esc(c.message)}">${esc(c.message)}</a>${timeAgo(c.date, true)}</li>`)
        .join('');
    });

    document.querySelectorAll('[data-gh-repo]').forEach((el) => {
      const r = repos.get(el.dataset.ghRepo);
      el.innerHTML = r ? bits([r.language && esc(r.language.toLowerCase()), r.stars && `★ ${r.stars}`, timeAgo(r.pushedAt)]) : '';
      el.hidden = !r;
    });
  }

  // ---- merged prs in other people's repos ----
  function renderPRs() {
    const prs = data?.prs || [];
    const on = sections().elsewhere !== false;
    $elsewhere.hidden = !on || !prs.length;
    if (!prs.length) return;
    // one row per repo: latest pr title, and how many got merged there
    const byRepo = new Map();
    for (const p of prs) {
      const g = byRepo.get(p.repo) || { repo: p.repo, list: [] };
      g.list.push(p);
      byRepo.set(p.repo, g);
    }
    $prs.innerHTML = [...byRepo.values()]
      .slice(0, 6)
      .map(({ repo, list }) => {
        const [latest] = list;
        const more = list.length > 1 ? `<span class="times"> +${list.length - 1} more</span>` : '';
        return `<li><a class="mono" href="https://github.com/${esc(repo)}/pulls?q=${encodeURIComponent(`is:pr is:merged author:${owner}`)}">${esc(repo.toLowerCase())}</a><span class="desc"><a href="${esc(latest.url)}">${esc(latest.title)}</a>${more}</span>${timeAgo(latest.at, true)}</li>`;
      })
      .join('');
  }

  function update(next) {
    data = next;
    renderTracker();
    renderFeed();
    fillProjects();
    renderPRs();
  }

  // redraw the dots if the column changes width a lot (phone rotation etc)
  let t;
  new ResizeObserver(() => {
    if (!data?.calendar || Math.abs($tracker.clientWidth - drawnWidth) < 30) return;
    clearTimeout(t);
    t = setTimeout(renderTracker, 150);
  }).observe($tracker);

  // content re-renders wipe the project placeholders, so fill them again
  return {
    update,
    refill: () => {
      fillProjects();
      renderPRs();
    },
  };
}
