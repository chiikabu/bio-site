// runs in ci before the build: saves github data to public/data/github.json so the page
// has something to show instantly, even when a visitor's ip is out of github api requests.
// uses GITHUB_TOKEN when there is one (ci always has it), works without one too.

import { mkdir, writeFile } from 'node:fs/promises';
import { config } from '../src/config.js';
import {
  API,
  normUser,
  normRepos,
  normEvents,
  normCommits,
  normCalendarGraphQL,
  normCalendarJogruber,
} from '../src/lib/gh.js';

const owner = config.github;
const featured = config.featuredRepo;
const token = process.env.GITHUB_TOKEN;
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'chiikabu.moe snapshot',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function rest(path) {
  const res = await fetch(`${API}${path}`, { headers });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

async function calendar() {
  if (token) {
    try {
      const res = await fetch(`${API}/graphql`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
            totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } } } }`,
          variables: { login: owner },
        }),
      });
      const body = await res.json();
      const cal = normCalendarGraphQL(body?.data?.user?.contributionsCollection?.contributionCalendar);
      if (cal) return cal;
      console.warn('graphql calendar came back empty', JSON.stringify(body?.errors || body).slice(0, 300));
    } catch (err) {
      console.warn('graphql calendar failed:', err.message);
    }
  }
  const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${owner}?y=last`);
  if (!res.ok) throw new Error(`contributions api ${res.status}`);
  return normCalendarJogruber(await res.json());
}

const settle = async (p, label) => {
  try {
    return await p;
  } catch (err) {
    console.warn(`${label}: ${err.message}`);
    return null;
  }
};

const [user, repos, events, commits, languages, cal] = await Promise.all([
  settle(rest(`/users/${owner}`), 'user'),
  settle(rest(`/users/${owner}/repos?sort=pushed&per_page=100`), 'repos'),
  settle(rest(`/users/${owner}/events/public?per_page=40`), 'events'),
  settle(rest(`/repos/${owner}/${featured}/commits?per_page=4`), 'commits'),
  settle(rest(`/repos/${owner}/${featured}/languages`), 'languages'),
  settle(calendar(), 'calendar'),
]);

if (!user && !repos) {
  console.warn('github unreachable, skipping the snapshot (the page will fetch live instead)');
  process.exit(0);
}

const now = Date.now();
const data = {
  fetchedAt: now,
  user: normUser(user),
  repos: normRepos(repos),
  events: normEvents(events, owner),
  featured: { commits: normCommits(commits), languages: languages || {} },
  calendar: cal,
  calendarAt: cal ? now : 0,
};

const dir = new URL('../public/data/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('github.json', dir), JSON.stringify(data));
console.log(
  `snapshot: ${data.repos.length} repos, ${data.events.length} events, ${data.featured.commits.length} commits, ` +
    `${cal ? cal.total + ' contributions' : 'no calendar'}`,
);
