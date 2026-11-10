const KEY = 'x:followers';
const PROFILE_API = 'https://api.fxtwitter.com';
const REFRESH_MS = 60 * 60 * 1000;
const HISTORY_DAYS = 400;
const PUBLIC_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayOf = (time) => new Date(time).toISOString().slice(0, 10);

async function fetchProfile(handle) {
  const response = await fetch(`${PROFILE_API}/${encodeURIComponent(handle)}`, { headers: { 'User-Agent': 'chiikabu.moe' } });
  if (!response.ok) return null;
  const { user } = await response.json();
  if (!Number.isFinite(user?.followers)) return null;
  return { followers: user.followers, following: user.following ?? null, posts: user.tweets ?? null };
}

function withToday(history, followers) {
  const today = dayOf(Date.now());
  const earlier = history.filter((entry) => entry.date !== today);
  return [...earlier, { date: today, followers }].slice(-HISTORY_DAYS);
}

export async function getFollowers(env, { force = false } = {}) {
  const handle = env.X_USER || env.GITHUB_USER || 'chiikabu';
  const stored = await env.KV.get(KEY, 'json');
  const isFresh = stored && Date.now() - stored.checkedAt < REFRESH_MS;
  if (isFresh && !force) return stored;

  const profile = await fetchProfile(handle).catch(() => null);
  if (!profile) return stored;

  const tracked = { handle, ...profile, checkedAt: Date.now(), history: withToday(stored?.history || [], profile.followers) };
  await env.KV.put(KEY, JSON.stringify(tracked));
  return tracked;
}

export function followerSummary(tracked) {
  if (!tracked) return null;
  const { handle, followers, checkedAt, history } = tracked;
  return { handle, followers, checkedAt, week: followerChange(tracked, 7), history: history.slice(-PUBLIC_DAYS) };
}

export function followerChange(tracked, days) {
  const history = tracked?.history || [];
  if (history.length < 2) return null;
  const cutoff = dayOf(Date.now() - days * DAY_MS);
  const baseline = [...history].reverse().find((entry) => entry.date <= cutoff) || history[0];
  return tracked.followers - baseline.followers;
}
