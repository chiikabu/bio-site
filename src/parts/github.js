import { animate, utils, onScroll } from 'animejs';
import { ago, agoShort } from '../lib/time.js';
import {
  API,
  normUser,
  normRepos,
  normCommits,
  normEvents,
  normCalendarJogruber,
} from '../lib/gh.js';

const CACHE_KEY = 'chiikabu:gh:v1';
const FRESH = 10 * 60 * 1000; // don't even ask github again for this long
const STALE = 30 * 60 * 1000; // snapshot older than this -> try the live api too

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const SEP = '<span class="sep">·</span>';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    /* private mode or full, whatever */
  }
}

async function getJSON(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function fetchLive(owner, featured, prev) {
  const gh = (path) => getJSON(`${API}${path}`, { headers: { Accept: 'application/vnd.github+json' } });
  const needCal = !prev?.calendar || Date.now() - (prev.calendarAt || 0) > 6 * 3600 * 1000;
  const [user, repos, events, commits, langs, cal] = await Promise.allSettled([
    gh(`/users/${owner}`),
    gh(`/users/${owner}/repos?sort=pushed&per_page=100`),
    gh(`/users/${owner}/events/public?per_page=40`),
    gh(`/repos/${owner}/${featured}/commits?per_page=4`),
    gh(`/repos/${owner}/${featured}/languages`),
    needCal ? getJSON(`https://github-contributions-api.jogruber.de/v4/${owner}?y=last`) : Promise.resolve(null),
  ]);
  const ok = (r) => r.status === 'fulfilled';
  // rate limited (60/h per ip without a token). keep whatever we already had
  if (!ok(user) && !ok(repos)) return null;
  const calendar = ok(cal) && cal.value ? normCalendarJogruber(cal.value) : null;
  return {
    fetchedAt: Date.now(),
    user: ok(user) ? normUser(user.value) : prev?.user,
    repos: ok(repos) ? normRepos(repos.value) : prev?.repos || [],
    events: ok(events) ? normEvents(events.value, owner) : prev?.events || [],
    featured: {
      commits: ok(commits) ? normCommits(commits.value) : prev?.featured?.commits || [],
      languages: ok(langs) ? langs.value : prev?.featured?.languages || {},
    },
    calendar: calendar || prev?.calendar || null,
    calendarAt: calendar ? Date.now() : prev?.calendarAt || 0,
  };
}

export function initGitHub({ config, motion }) {
  const owner = config.github;
  const featured = config.featuredRepo;
  const $tracker = document.getElementById('tracker');
  const $total = document.getElementById('tracker-total');
  const $log = document.getElementById('gh-log');
  const $repos = document.getElementById('gh-repos');
  const $meta = document.getElementById('proj-meta');
  const $commits = document.getElementById('proj-commits');

  let dotsShown = false;
  let dotsObserver = null;
  let current = { dots: [] };
  let lastCal = null;

  function renderTracker(cal) {
    $tracker.parentElement.hidden = !cal?.days?.length;
    if (!cal?.days?.length) return;
    lastCal = cal;
    const W = $tracker.clientWidth || 560;
    const days = [...cal.days].sort((a, b) => (a.date < b.date ? -1 : 1));
    // github weeks start on sunday, pad the front so the columns line up
    const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    const cells = Array(firstDow).fill(null).concat(days);
    let weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    // the whole year once the dots have room, the last few months on a phone
    const maxWeeks = Math.min(53, Math.floor(W / (W < 480 ? 14 : 10.4)));
    weeks = weeks.slice(-maxWeeks);

    const top = 16;
    const cell = W / weeks.length;
    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${top + 7 * cell}`,
      role: 'img',
      'aria-label': `${cal.total} contributions in the last year`,
    });

    const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    let lastMonth = -1;
    let lastLabelX = -99;
    const dots = [];
    weeks.forEach((week, wi) => {
      const first = week.find(Boolean);
      if (first) {
        const mo = Number(first.date.slice(5, 7)) - 1;
        const x = wi * cell + cell * 0.14;
        // skip a label that would run off the right edge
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
        });
        const title = svgEl('title');
        title.textContent = `${day.count} on ${day.date}`;
        dot.append(title);
        svg.append(dot);
        dots.push(dot);
      });
    });
    $tracker.replaceChildren(svg);

    const months = Math.round((weeks.length * 7) / 30.4);
    $total.textContent =
      `${cal.total.toLocaleString('en-US')} contributions in the last year` +
      (weeks.length < 50 ? `, last ${months} months shown` : '');

    current = { dots };
    if (motion && !dotsShown) {
      utils.set(dots, { opacity: 0 });
      // one observer for the page's lifetime, it fades in whichever dots exist when it fires
      dotsObserver ??= onScroll({
        target: $tracker,
        enter: 'bottom-=40 top',
        repeat: false,
        onEnter: () => {
          if (dotsShown) return;
          dotsShown = true;
          animate(current.dots, {
            opacity: [0, 1],
            duration: 450,
            ease: 'outQuad',
            delay: (el) => Number(el.dataset.w) * 14,
          });
        },
      });
    }
  }

  function renderLog(events) {
    if (!events?.length) {
      $log.innerHTML = `<li class="empty">nothing public lately.</li>`;
      return;
    }
    $log.innerHTML = events
      .slice(0, 5)
      .map((e) => {
        const times = e.n > 1 ? ` <span class="times">(${e.n} times)</span>` : '';
        const msg = e.msg ? `<span class="msg">${esc(e.msg)}</span>` : '';
        return `<li><time datetime="${esc(e.at)}" title="${esc(ago(e.at))}">${esc(agoShort(e.at))}</time><span>${esc(e.text)} <a href="${esc(e.url)}">${esc(e.name)}</a>${times}${msg}</span></li>`;
      })
      .join('');
  }

  function renderRepos(repos) {
    const all = (repos || []).filter((r) => r.name !== featured && !r.archived);
    const byPush = (a, b) => (a.pushedAt < b.pushedAt ? 1 : -1);
    const mine = all.filter((r) => !r.fork).sort(byPush).slice(0, 5);
    const forks = all.filter((r) => r.fork).sort(byPush).slice(0, 8);
    let html = mine
      .map((r) => {
        const bits = [r.language && esc(r.language.toLowerCase()), r.stars && `★ ${r.stars}`, esc(ago(r.pushedAt))].filter(Boolean);
        const desc = r.name === 'bio-site' ? 'this page' : r.description;
        return `<li><a class="name" href="${esc(r.url)}">${esc(r.name)}</a>${
          desc ? `<span class="desc">${esc(desc)}</span>` : ''
        }<span class="rmeta mono">${bits.join(SEP)}</span></li>`;
      })
      .join('');
    if (forks.length) {
      html += `<li class="forks">forks: ${forks.map((r) => `<a href="${esc(r.url)}" title="${esc(r.description)}">${esc(r.name)}</a>`).join(', ')}</li>`;
    }
    $repos.innerHTML = html || `<li class="empty">nothing else public yet.</li>`;
  }

  function renderProject(data) {
    const repo = (data.repos || []).find((r) => r.name === featured);
    const bits = [];
    if (repo) bits.push(`★ ${repo.stars}`, `pushed ${esc(ago(repo.pushedAt))}`);
    const langs = Object.entries(data.featured?.languages || {}).sort((a, b) => b[1] - a[1]);
    const total = langs.reduce((a, [, n]) => a + n, 0);
    if (total) {
      langs
        .filter(([, n]) => n / total >= 0.05)
        .slice(0, 3)
        .forEach(([l, n]) => bits.push(`${esc(l.toLowerCase())} ${Math.round((n / total) * 100)}%`));
    }
    // spaces around the dots so the line can wrap between items, never inside one
    if (bits.length) $meta.innerHTML = bits.map((b) => `<span class="bit">${b}</span>`).join(` ${SEP} `);

    const commits = (data.featured?.commits || []).slice(0, 3);
    $commits.hidden = !commits.length;
    $commits.innerHTML = commits
      .map(
        (c) =>
          `<li><a href="${esc(c.url)}" title="${esc(c.sha.slice(0, 7))}: ${esc(c.message)}">${esc(c.message)}</a><time datetime="${esc(c.date)}">${esc(agoShort(c.date))}</time></li>`,
      )
      .join('');
  }

  function render(data) {
    renderTracker(data.calendar);
    renderLog(data.events);
    renderRepos(data.repos);
    renderProject(data);
  }

  function renderNothing() {
    const link = `<a href="https://github.com/${owner}">on github</a>`;
    $log.innerHTML = `<li class="empty">github isn't answering right now, probably rate limits. it's all ${link}.</li>`;
    $repos.innerHTML = '';
  }

  (async () => {
    let data = readCache();
    if (data) render(data);
    if (data && Date.now() - data.fetchedAt < FRESH) return;

    // snapshot baked in at deploy time (same origin, no rate limit)
    const snap = await getJSON(`${import.meta.env.BASE_URL}data/github.json`).catch(() => null);
    if (snap?.fetchedAt && (!data || snap.fetchedAt > data.fetchedAt)) {
      data = snap;
      render(data);
    }
    if (!data || Date.now() - data.fetchedAt > STALE) {
      const live = await fetchLive(owner, featured, data).catch(() => null);
      if (live) {
        data = live;
        render(data);
        writeCache(data);
      }
    }
    if (!data) renderNothing();
  })();

  // redraw the dots if the column changes width a lot (phone rotation etc)
  let lastW = $tracker.clientWidth;
  let t;
  new ResizeObserver(() => {
    const w = $tracker.clientWidth;
    if (Math.abs(w - lastW) < 30 || !lastCal) return;
    lastW = w;
    clearTimeout(t);
    t = setTimeout(() => renderTracker(lastCal), 150);
  }).observe($tracker);
}
