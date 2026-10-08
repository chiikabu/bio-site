// shared by the browser, the worker and scripts/snapshot-github.mjs, so no DOM in here

export const API = 'https://api.github.com';

export function normUser(u) {
  if (!u || !u.login) return null;
  return {
    login: u.login,
    name: u.name || u.login,
    avatar: u.avatar_url,
    url: u.html_url,
    followers: u.followers ?? 0,
    following: u.following ?? 0,
    publicRepos: u.public_repos ?? 0,
    createdAt: u.created_at,
  };
}

export function normRepos(list) {
  if (!Array.isArray(list)) return [];
  return list.map((r) => ({
    name: r.name,
    description: r.description || '',
    language: r.language || '',
    stars: r.stargazers_count ?? 0,
    forks: r.forks_count ?? 0,
    pushedAt: r.pushed_at,
    url: r.html_url,
    homepage: r.homepage || '',
    fork: !!r.fork,
    archived: !!r.archived,
  }));
}

export function normCommits(list) {
  if (!Array.isArray(list)) return [];
  return list.map((c) => ({
    sha: c.sha,
    message: String(c.commit?.message || '').split('\n')[0],
    date: c.commit?.author?.date || c.commit?.committer?.date,
    url: c.html_url,
  }));
}

const short = (full, owner) => (full && owner && full.startsWith(owner + '/') ? full.slice(owner.length + 1) : full);

// turn the public events feed into short diary lines. consecutive pushes to one repo get merged
export function normEvents(list, owner) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    const repo = e.repo?.name;
    const name = short(repo, owner);
    const url = `https://github.com/${repo}`;
    const p = e.payload || {};
    let text = null;
    let msg = '';
    switch (e.type) {
      case 'PushEvent': {
        const prev = out[out.length - 1];
        if (prev && prev.type === 'PushEvent' && prev.repo === repo) {
          prev.n += 1;
          prev.text = `pushed to`;
          continue;
        }
        text = 'pushed to';
        const commits = Array.isArray(p.commits) ? p.commits : [];
        if (commits.length) msg = String(commits[commits.length - 1].message || '').split('\n')[0];
        break;
      }
      case 'CreateEvent':
        if (p.ref_type === 'repository') text = 'started a new repo,';
        else if (p.ref_type === 'tag') text = `tagged ${p.ref} in`;
        else if (p.ref_type === 'branch') text = `made a branch (${p.ref}) in`;
        break;
      case 'WatchEvent':
        text = 'starred';
        break;
      case 'ForkEvent':
        text = 'forked';
        break;
      case 'ReleaseEvent':
        if (p.action === 'published') text = `released ${p.release?.tag_name || 'something'} of`;
        break;
      case 'PullRequestEvent':
        if (p.action === 'opened') text = 'opened a pull request in';
        else if (p.action === 'closed' && p.pull_request?.merged) text = 'merged a pull request in';
        if (text && p.pull_request?.title) msg = p.pull_request.title;
        break;
      case 'IssuesEvent':
        if (p.action === 'opened') text = 'opened an issue in';
        else if (p.action === 'closed') text = 'closed an issue in';
        if (text && p.issue?.title) msg = p.issue.title;
        break;
      case 'IssueCommentEvent':
        text = 'left a comment in';
        break;
      case 'PublicEvent':
        text = 'made public:';
        break;
      default:
        break;
    }
    if (!text) continue;
    out.push({ type: e.type, text, repo, name, url, msg, at: e.created_at, n: 1 });
  }
  return out;
}

// contribution calendar from graphql (snapshot) -> flat list of days
export function normCalendarGraphQL(cal) {
  if (!cal?.weeks) return null;
  const levels = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };
  const days = [];
  for (const w of cal.weeks)
    for (const d of w.contributionDays)
      days.push({ date: d.date, count: d.contributionCount, level: levels[d.contributionLevel] ?? 0 });
  return { total: cal.totalContributions, days };
}

// same thing from github-contributions-api.jogruber.de (used live in the browser as a fallback)
export function normCalendarJogruber(json) {
  if (!json?.contributions) return null;
  const total = json.total?.lastYear ?? json.contributions.reduce((a, d) => a + d.count, 0);
  return { total, days: json.contributions.map((d) => ({ date: d.date, count: d.count, level: d.level })) };
}

// merged pull requests in other people's repos (the search api), newest first
export function normPRs(json) {
  if (!Array.isArray(json?.items)) return [];
  return json.items
    .filter((i) => i.pull_request)
    .map((i) => ({
      title: String(i.title || ''),
      url: i.html_url,
      number: i.number,
      repo: String(i.repository_url || '').split('/repos/')[1] || '',
      at: i.pull_request.merged_at || i.closed_at || i.updated_at,
    }))
    .filter((p) => p.repo);
}

const settle = (p) =>
  p.then(
    (value) => ({ ok: true, value }),
    (error) => ({ ok: false, error }),
  );

async function fetchCalendar(owner, { token, fetch: f, headers }) {
  if (token) {
    const res = await f(`${API}/graphql`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
          totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } } } }`,
        variables: { login: owner },
      }),
    });
    const body = res.ok ? await res.json() : null;
    const cal = normCalendarGraphQL(body?.data?.user?.contributionsCollection?.contributionCalendar);
    if (cal) return cal;
  }
  const res = await f(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(owner)}?y=last`);
  if (!res.ok) throw new Error(`contributions ${res.status}`);
  return normCalendarJogruber(await res.json());
}

// everything the page shows from github, in one go. used by the worker (with a token, cached for
// everyone), the ci snapshot, and the browser when there's no worker. returns null if github is down.
// pieces that fail keep their value from `prev`.
export async function collectGitHub({ owner, featured, token, fetch: f = globalThis.fetch, prev = null, userAgent }) {
  const headers = {
    Accept: 'application/vnd.github+json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(userAgent ? { 'User-Agent': userAgent } : {}),
  };
  const get = async (path) => {
    const res = await f(`${API}${path}`, { headers });
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  };
  const none = Promise.resolve({ ok: false });
  const q = encodeURIComponent(`author:${owner} type:pr is:merged -user:${owner}`);
  const [user, repos, events, commits, langs, prs, cal] = await Promise.all([
    settle(get(`/users/${owner}`)),
    settle(get(`/users/${owner}/repos?sort=pushed&per_page=100`)),
    settle(get(`/users/${owner}/events/public?per_page=40`)),
    featured ? settle(get(`/repos/${owner}/${featured}/commits?per_page=4`)) : none,
    featured ? settle(get(`/repos/${owner}/${featured}/languages`)) : none,
    settle(get(`/search/issues?q=${q}&sort=updated&order=desc&per_page=20`)),
    settle(fetchCalendar(owner, { token, fetch: f, headers })),
  ]);
  if (!user.ok && !repos.ok) return null;
  const now = Date.now();
  return {
    fetchedAt: now,
    user: user.ok ? normUser(user.value) : prev?.user || null,
    repos: repos.ok ? normRepos(repos.value) : prev?.repos || [],
    events: events.ok ? normEvents(events.value, owner) : prev?.events || [],
    featured: {
      repo: featured,
      commits: commits.ok ? normCommits(commits.value) : prev?.featured?.commits || [],
      languages: langs.ok ? langs.value : prev?.featured?.languages || {},
    },
    prs: prs.ok ? normPRs(prs.value) : prev?.prs || [],
    calendar: cal.ok && cal.value ? cal.value : prev?.calendar || null,
  };
}
