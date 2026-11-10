import { animate, stagger } from 'animejs';
import { ago, agoShort } from '../lib/time.js';
import { esc } from '../lib/markup.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const num = (n) => Number(n || 0).toLocaleString('en-US');
const row = (label, value) => `<span class="bit"><span>${label}</span><span>${value}</span></span>`;
const timeAgo = (iso, short = false) =>
  `<time datetime="${esc(iso)}" data-ago${short ? '-short' : ''}="${esc(iso)}" title="${esc(ago(iso))}">${esc(short ? agoShort(iso) : ago(iso))}</time>`;
const day = (iso) => {
  const d = new Date(iso + 'T12:00:00Z');
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

function graph(values) {
  const W = 300;
  const H = 84;
  const max = Math.max(1, ...values);
  const step = W / Math.max(1, values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(H - 3 - (v / max) * (H - 8)).toFixed(1)}`).join(' ');
  let grid = '';
  for (let x = 12; x < W; x += 12) grid += `M${x} 0V${H}`;
  for (let y = 12; y < H; y += 12) grid += `M0 ${y}H${W}`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="graph__grid" d="${grid}"/><polyline class="graph__line" points="${points}"/></svg>`;
}

function streaks(days) {
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].count > 0) current++;
    else if (i !== days.length - 1) break;
  }
  return { current, longest };
}

function since(iso) {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  if (!Number.isFinite(days)) return '';
  return days >= 365 ? `${Math.floor(days / 365)}y ${days % 365}d` : `${days}d`;
}

export function createGitHubView({ config, motion, sections, onFilled }) {
  const owner = config.github;
  const $ = (id) => document.getElementById(id);
  const $history = $('tracker');
  const $days = $('tracker-days');
  const $stats = $('stats');
  const $total = $('tracker-total');
  const $hover = $('tracker-hover');
  const $feed = $('gh-feed');
  const $prs = $('prs');
  const $elsewhere = document.querySelector('.elsewhere');
  const $elsewhereLink = document.querySelector('[data-folder-link="elsewhere"]');

  let data = null;
  let weeks = [];
  let firstFeed = true;
  const seenFeed = new Set();

  function gauge(id, value, max) {
    const el = $(id);
    el.querySelector('.gauge__bar').style.setProperty('--v', `${Math.round((value / Math.max(1, max)) * 100)}%`);
    el.querySelector('.gauge__num').textContent = num(value);
  }

  function renderPerformance() {
    const cal = data?.calendar;
    if (!cal?.days?.length) {
      $total.textContent = 'Contributions: unavailable';
      return;
    }
    const days = [...cal.days].sort((a, b) => (a.date < b.date ? -1 : 1));
    weeks = [];
    for (let i = days.length; i > 0; i -= 7) {
      const chunk = days.slice(Math.max(0, i - 7), i);
      weeks.unshift({ from: chunk[0].date, total: chunk.reduce((a, d) => a + d.count, 0) });
    }
    const month = days.slice(-30);
    const today = days[days.length - 1];
    const best = days.reduce((a, d) => (d.count > a.count ? d : a), days[0]);
    const { current, longest } = streaks(days);

    $history.innerHTML = graph(weeks.map((w) => w.total));
    $days.innerHTML = graph(month.map((d) => d.count));
    gauge('gauge-week', weeks[weeks.length - 1].total, Math.max(...weeks.map((w) => w.total)));
    gauge('gauge-day', today.count, Math.max(...month.map((d) => d.count)));

    const group = (title, rows) =>
      `<fieldset class="groupbox"><legend>${title}</legend><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></fieldset>`;
    $stats.innerHTML =
      group('Totals', [
        ['Last year', num(cal.total)],
        ['Active days', num(days.filter((d) => d.count > 0).length)],
        ['Best day', num(best.count)],
      ]) +
      group('Streaks', [
        ['Current', `${current}d`],
        ['Longest', `${longest}d`],
        ['Best week', num(Math.max(...weeks.map((w) => w.total)))],
      ]) +
      group('System', [
        ['Repos', num(data.user?.publicRepos)],
        ['Followers', num(data.user?.followers)],
        ...(data.x ? [['X followers', num(data.x.followers)]] : []),
        ['Up Time', esc(since(data.user?.createdAt))],
      ]);
    $total.textContent = `Contributions: ${num(cal.total)}`;
  }

  $history.addEventListener('pointermove', (e) => {
    if (!weeks.length) return;
    const box = $history.getBoundingClientRect();
    const w = weeks[Math.min(weeks.length - 1, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (weeks.length - 1))))];
    $hover.textContent = `Week of ${day(w.from)}: ${num(w.total)}`;
  });
  $history.addEventListener('pointerleave', () => ($hover.textContent = ''));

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
      .slice(0, 8)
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

  function fillProjects() {
    const repos = new Map((data?.repos || []).map((r) => [r.name, r]));

    document.querySelectorAll('[data-gh-receipt]').forEach((box) => {
      const $meta = box.querySelector('[data-gh-meta]');
      const $commits = box.querySelector('[data-gh-commits]');
      const name = $meta.dataset.ghMeta;
      const repo = repos.get(name);
      const featured = data?.featured?.repo === name ? data.featured : null;

      const rows = [];
      if (repo) rows.push(row('Stars', num(repo.stars)), row('Date modified', timeAgo(repo.pushedAt)));
      if (featured) {
        const langs = Object.entries(featured.languages || {}).sort((a, b) => b[1] - a[1]);
        const total = langs.reduce((a, [, n]) => a + n, 0);
        langs
          .filter(([, n]) => total && n / total >= 0.05)
          .slice(0, 3)
          .forEach(([l, n]) => rows.push(row(esc(l), `${Math.round((n / total) * 100)}%`)));
      }
      $meta.innerHTML = rows.join('');

      const commits = featured?.commits?.slice(0, 3) || [];
      $commits.hidden = !commits.length;
      $commits.innerHTML = commits
        .map((c) => `<li><a href="${esc(c.url)}" title="${esc(c.sha.slice(0, 7))}: ${esc(c.message)}">${esc(c.message)}</a>${timeAgo(c.date, true)}</li>`)
        .join('');

      box.hidden = !rows.length && !commits.length;
    });

    document.querySelectorAll('[data-gh-repo]').forEach((el) => {
      const r = repos.get(el.dataset.ghRepo);
      el.innerHTML = r
        ? [r.language && row('Type', esc(r.language)), row('Stars', num(r.stars)), row('Date modified', timeAgo(r.pushedAt))].filter(Boolean).join('')
        : '';
      el.hidden = !r;
    });
  }

  function renderPRs() {
    const prs = data?.prs || [];
    const on = sections().elsewhere !== false;
    $elsewhere.hidden = $elsewhereLink.hidden = !on || !prs.length;
    if (!prs.length) return;
    const byRepo = new Map();
    for (const p of prs) {
      const g = byRepo.get(p.repo) || { repo: p.repo, list: [] };
      g.list.push(p);
      byRepo.set(p.repo, g);
    }
    $prs.innerHTML = [...byRepo.values()]
      .slice(0, 8)
      .map(({ repo, list }) => {
        const [latest] = list;
        const all = `https://github.com/${esc(repo)}/pulls?q=${encodeURIComponent(`is:pr is:merged author:${owner}`)}`;
        return (
          `<li><svg aria-hidden="true"><use href="#ic-app"/></svg><a href="${esc(latest.url)}">${esc(latest.title)}</a>` +
          `<a class="pr__repo" href="${all}">${esc(repo)}</a><span class="pr__n">${list.length} merged</span>${timeAgo(latest.at)}</li>`
        );
      })
      .join('');
  }

  function showFollowers() {
    const x = data?.x;
    if (!x?.followers) return;
    const profile = new RegExp(`^https?://(www\\.)?(x|twitter)\\.com/${x.handle}/?$`, 'i');
    const label = [...document.querySelectorAll('#links a')].find((link) => profile.test(link.href))?.querySelector('small');
    if (!label) return;
    label.dataset.where ??= label.textContent;
    label.textContent = `${label.dataset.where} · ${num(x.followers)} followers`;
  }

  function refill() {
    fillProjects();
    renderPRs();
    showFollowers();
    onFilled?.();
  }

  return {
    update(next) {
      data = next;
      renderPerformance();
      renderFeed();
      refill();
    },
    refill,
  };
}
