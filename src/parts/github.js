import { animate, stagger, utils, onScroll } from 'animejs';
import { ago } from '../lib/time.js';
import {
  API,
  langColor,
  normUser,
  normRepos,
  normCommits,
  normEvents,
  normCalendarJogruber,
} from '../lib/gh.js';
import { svgEl } from './sketch.js';

const CACHE_KEY = 'chiikabu:gh:v1';
const FRESH = 10 * 60 * 1000; // don't even ask github again for this long
const STALE = 30 * 60 * 1000; // snapshot older than this -> try the live api too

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
  const $who = document.getElementById('gh-who');
  const $tracker = document.getElementById('tracker');
  const $trackerH = document.getElementById('tracker-h');
  const $log = document.getElementById('gh-log');
  const $repos = document.getElementById('gh-repos');
  const $stars = document.getElementById('proj-stars');
  const $pushed = document.getElementById('proj-pushed');
  const $langs = document.getElementById('proj-langs');
  const $commitsWrap = document.getElementById('proj-commits-wrap');
  const $commits = document.getElementById('proj-commits');

  let trackerShown = false;
  let trackerObserver = null;
  let current = { dots: [], cols: 1 };
  let lastCal = null;

  function renderTracker(cal) {
    $tracker.parentElement.hidden = !cal?.days?.length;
    if (!cal?.days?.length) return;
    lastCal = cal;
    const W = $tracker.clientWidth || 600;
    const days = [...cal.days].sort((a, b) => (a.date < b.date ? -1 : 1));
    // github weeks start on sunday. pad the front so columns line up
    const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    const cells = Array(firstDow).fill(null).concat(days);
    let weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    // keep dots big enough to read: chunky on phones, the whole year once there's room
    const maxWeeks = Math.min(53, Math.floor((W - 22) / (W < 500 ? 15 : 11.5)));
    weeks = weeks.slice(-maxWeeks);

    const left = 22;
    const top = 22;
    const cell = Math.min(15, (W - left) / weeks.length);
    const vw = left + weeks.length * cell;
    const vh = top + 7 * cell;
    const svg = svgEl('svg', {
      viewBox: `0 0 ${vw} ${vh}`,
      role: 'img',
      'aria-label': `${cal.total} contributions in the last year`,
    });

    ['m', 'w', 'f'].forEach((d, i) => {
      const t = svgEl('text', { class: 'm', x: 2, y: top + (i * 2 + 1) * cell + cell * 0.72 });
      t.textContent = d;
      svg.append(t);
    });

    const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    let lastMonth = -1;
    let lastLabelX = -99;
    const dots = [];
    weeks.forEach((week, wi) => {
      const firstReal = week.find(Boolean);
      if (firstReal) {
        const mo = Number(firstReal.date.slice(5, 7)) - 1;
        const x = left + wi * cell;
        if (mo !== lastMonth && x - lastLabelX > cell * 3) {
          const t = svgEl('text', { class: 'm', x, y: 15 });
          t.textContent = MONTHS[mo];
          svg.append(t);
          lastLabelX = x;
        }
        lastMonth = mo;
      }
      week.forEach((day, di) => {
        if (!day) return;
        const cx = left + wi * cell + cell / 2;
        const cy = top + di * cell + cell / 2;
        // a little wobble so it reads as dots someone filled in, not a chart
        const j = ((wi * 7 + di) * 9301 + 49297) % 233280 / 233280;
        let el;
        if (day.level === 4) {
          const s = cell * 0.96;
          el = svgEl('use', { href: '#d-heart', x: cx - s / 2, y: cy - s / 2, width: s, height: s });
        } else {
          el = svgEl('circle', { cx, cy, r: (cell * (day.level ? 0.38 : 0.3)) * (0.92 + j * 0.16) });
        }
        el.setAttribute('class', 'dot');
        el.dataset.l = day.level;
        el.dataset.w = wi;
        const title = svgEl('title');
        title.textContent = `${day.count} on ${day.date}`;
        el.append(title);
        svg.append(el);
        dots.push(el);
      });
    });

    $tracker.replaceChildren(svg);
    const months = Math.round((weeks.length * 7) / 30.4);
    const note = weeks.length < 50 ? ` <small>(last ${months} months shown)</small>` : '';
    $trackerH.innerHTML = `<b class="hl hl--pink is-on">${cal.total.toLocaleString('en-US')}</b> contributions in the last year${note}`;

    current = { dots, cols: weeks.length };
    if (motion && !trackerShown) {
      utils.set(dots, { scale: 0 });
      // one observer for the life of the page, it animates whatever dots are current when it fires
      trackerObserver ??= onScroll({
        target: $tracker,
        enter: 'bottom-=40 top',
        repeat: false,
        onEnter: () => {
          if (trackerShown) return;
          trackerShown = true;
          animate(current.dots, {
            scale: [0, 1],
            duration: 520,
            ease: 'outBack(2)',
            // newest week first, sweeping back through the year
            delay: (el) => (current.cols - 1 - Number(el.dataset.w)) * 11 + Number(el.dataset.l) * 18,
          });
        },
      });
    }
  }

  function renderLog(events) {
    if (!events?.length) {
      $log.innerHTML = `<li class="log__empty">nothing public lately. probably heads down on something</li>`;
      return;
    }
    $log.innerHTML = events
      .slice(0, 6)
      .map((e) => {
        const times = e.n > 1 ? ` <span class="times">(${e.n} times)</span>` : '';
        const msg = e.msg ? `<span class="msg">${esc(e.msg)}</span>` : '';
        return `<li><time datetime="${esc(e.at)}">${esc(ago(e.at))}</time><span>${esc(e.text)} <a href="${esc(e.url)}">${esc(e.name)}</a>${times}${msg}</span></li>`;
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
        const self = r.name === 'bio-site' ? '<small>(this page!)</small>' : '';
        const lang = r.language ? `<span><i style="background:${langColor(r.language)}"></i>${esc(r.language.toLowerCase())}</span>` : '';
        const stars = r.stars ? `<span>★ ${r.stars}</span>` : '';
        return `<li><a class="repo" href="${esc(r.url)}"><span class="repo__name">${esc(r.name)}${self}</span>${
          r.description ? `<span class="repo__desc">${esc(r.description)}</span>` : ''
        }<span class="repo__meta">${lang}${stars}<span>${esc(ago(r.pushedAt))}</span></span></a></li>`;
      })
      .join('');
    if (forks.length) {
      html += `<li class="forks"><p class="hand forks__h">+ forks i've poked at</p><p class="forks__list">${forks
        .map((r) => `<a href="${esc(r.url)}" title="${esc(r.description)}">${esc(r.name)}</a>`)
        .join('')}</p></li>`;
    }
    $repos.innerHTML = html || `<li class="log__empty">nothing else public yet!</li>`;
  }

  let langsShown = false;
  function renderProject(data) {
    const repo = (data.repos || []).find((r) => r.name === featured);
    if (repo) {
      $stars.textContent = repo.stars;
      $pushed.textContent = ago(repo.pushedAt);
    }
    const langs = Object.entries(data.featured?.languages || {}).sort((a, b) => b[1] - a[1]);
    const total = langs.reduce((a, [, n]) => a + n, 0);
    if (total) {
      // fold the tiny ones together, nobody needs to see 0.1% makefile
      const big = langs.filter(([, n]) => n / total >= 0.02).slice(0, 5);
      const rest = total - big.reduce((a, [, n]) => a + n, 0);
      if (rest > 0) big.push(['other', rest]);
      const pct = (n) => ((n / total) * 100).toFixed(1);
      $langs.innerHTML = `<div class="langbar__bar">${big
        .map(([l, n]) => `<span style="width:${pct(n)}%;background:${l === 'other' ? '#e8e0d6' : langColor(l)}" title="${esc(l)} ${pct(n)}%"></span>`)
        .join('')}</div><ul class="langbar__keys">${big
        .map(([l, n]) => `<li><i style="background:${l === 'other' ? '#e8e0d6' : langColor(l)}"></i>${esc(l.toLowerCase())} ${Math.round((n / total) * 100) || '<1'}%</li>`)
        .join('')}</ul>`;
      if (motion && !langsShown) {
        langsShown = true;
        const bars = $langs.querySelectorAll('.langbar__bar span');
        utils.set(bars, { scaleX: 0 });
        onScroll({
          target: $langs,
          enter: 'bottom-=30 top',
          repeat: false,
          onEnter: () => animate(bars, { scaleX: [0, 1], duration: 650, delay: stagger(110), ease: 'outQuart' }),
        });
      }
    }
    const commits = data.featured?.commits || [];
    if (commits.length) {
      $commitsWrap.hidden = false;
      $commits.innerHTML = commits
        .map(
          (c) =>
            `<li><code>${esc(c.sha.slice(0, 7))}</code><a href="${esc(c.url)}" title="${esc(c.message)}">${esc(c.message)}</a><time datetime="${esc(c.date)}">${esc(ago(c.date))}</time></li>`,
        )
        .join('');
    }
  }

  function render(data) {
    const u = data.user;
    if (u) {
      const bits = [`<a href="${esc(u.url)}">@${esc(u.login)}</a>`, `${u.publicRepos} public repos`];
      bits.push(u.followers === 1 ? '1 follower' : `${u.followers} followers`);
      $who.innerHTML = bits.join(' · ');
    }
    renderTracker(data.calendar);
    renderLog(data.events);
    renderRepos(data.repos);
    renderProject(data);
  }

  function renderNothing() {
    const link = `<a href="https://github.com/${owner}">on github</a>`;
    $log.innerHTML = `<li class="log__empty">github isn't answering right now (rate limits, probably). it's all ${link} anyway!</li>`;
    $repos.innerHTML = `<li class="log__empty">same deal. ${link}</li>`;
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

  // redraw the dot grid if the card changes width a lot (phone rotation etc)
  let lastW = $tracker.clientWidth;
  let t;
  new ResizeObserver(() => {
    const w = $tracker.clientWidth;
    if (Math.abs(w - lastW) < 40 || !lastCal) return;
    lastW = w;
    clearTimeout(t);
    t = setTimeout(() => renderTracker(lastCal), 150);
  }).observe($tracker);
}
