import { collectGitHub } from '../lib/gh.js';

// how often an open tab checks for changes. it backs off after a while, and stops while hidden
const STATE_EVERY = 30 * 1000;
const STATE_SLOW = 2 * 60 * 1000;
const SLOW_AFTER = 10 * 60 * 1000;
const GH_EVERY = 5 * 60 * 1000;
const GH_EVERY_DIRECT = 10 * 60 * 1000; // straight to github (no worker): 60 requests/h per visitor, go easy
const GH_CACHE = 'chiikabu:gh:v2';

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(GH_CACHE) || 'null');
  } catch {
    return null;
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(GH_CACHE, JSON.stringify(data));
  } catch {
    /* private mode, whatever */
  }
}

async function getJSON(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// runs `fn` now and then every `every()` ms, but only while the tab is visible
function loop(fn, every) {
  let timer;
  let last = 0;
  const run = async () => {
    clearTimeout(timer);
    if (document.hidden) return;
    last = Date.now();
    try {
      await fn();
    } finally {
      timer = setTimeout(run, every());
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - last > 5000) run();
  });
  run();
}

export function startLive({ config, onState, onGitHub, onSync }) {
  const { api } = config;
  const started = Date.now();

  if (api) {
    let rev = '';
    loop(
      async () => {
        try {
          // ?rev= lets the worker answer "nothing changed" with an empty 204
          const res = await fetch(`${api}/state${rev ? `?rev=${encodeURIComponent(rev)}` : ''}`, { cache: 'no-store' });
          if (res.status === 200) {
            const s = await res.json();
            rev = s.rev || '';
            onState(s);
          }
          if (res.ok) onSync(Date.now());
        } catch {
          /* offline or the worker is down; the baked-in content stays */
        }
      },
      () => (Date.now() - started > SLOW_AFTER ? STATE_SLOW : STATE_EVERY),
    );
  }

  // github: show the cached copy right away, then keep it fresh
  let gh = readCache();
  if (gh) onGitHub(gh);
  const accept = (data) => {
    if (!data?.fetchedAt || (gh && data.fetchedAt < gh.fetchedAt)) return;
    gh = data;
    writeCache(data);
    onGitHub(data);
  };

  if (api) {
    loop(async () => {
      const data = await getJSON(`${api}/github`).catch(() => null);
      if (data) accept(data);
      else if (!gh) onGitHub(null); // worker down and nothing cached: say so instead of "checking…" forever
    }, () => GH_EVERY);
    return;
  }

  // no worker: the snapshot ci bakes in, topped up straight from github when it gets old
  let snapshotTried = false;
  loop(async () => {
    if (!snapshotTried) {
      snapshotTried = true;
      accept(await getJSON(`${import.meta.env.BASE_URL}data/github.json`).catch(() => null));
    }
    if (gh && Date.now() - gh.fetchedAt < GH_EVERY_DIRECT) return;
    const fresh = await collectGitHub({ owner: config.github, featured: config.featuredRepo, prev: gh }).catch(() => null);
    if (fresh) accept(fresh);
    else if (!gh) onGitHub(null);
  }, () => GH_EVERY_DIRECT);
}
