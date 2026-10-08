// shared between the browser and scripts/snapshot-github.mjs, so no DOM in here

export const API = 'https://api.github.com';

// a few colors so the language bar isn't all grey. pastel-ified versions of the usual ones
export const LANG_COLORS = {
  JavaScript: '#f6dd72',
  TypeScript: '#8fb8e8',
  C: '#b9b1d6',
  'C++': '#ef9fbe',
  Python: '#9cc3e6',
  HTML: '#f4ad8e',
  CSS: '#c5a8e8',
  Shell: '#a8dba0',
  Rust: '#e4b89a',
  Go: '#8fd6e0',
  Assembly: '#d9c4a0',
  CMake: '#9ed1b4',
  Lua: '#a7b4f0',
  Java: '#e8c08f',
  'C#': '#a5d6a0',
  Makefile: '#c9d99a',
};

export function langColor(name) {
  if (LANG_COLORS[name]) return LANG_COLORS[name];
  // stable pastel from the name so unknown languages still get a color
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 62% 80%)`;
}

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
