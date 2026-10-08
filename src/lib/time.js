// "3h ago", "yesterday", "2 weeks ago". short and lowercase, like a margin note
export function ago(date, now = Date.now()) {
  const then = typeof date === 'number' ? date : Date.parse(date);
  if (!Number.isFinite(then)) return '';
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  const w = Math.round(d / 7);
  if (d < 30) return w === 1 ? 'last week' : `${w} weeks ago`;
  const mo = Math.round(d / 30.4);
  if (mo < 12) return mo === 1 ? 'last month' : `${mo} months ago`;
  const y = Math.round(d / 365);
  return y === 1 ? 'a year ago' : `${y} years ago`;
}

// pieces of the current time in some IANA zone
export function zonedParts(timeZone, date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'long',
    timeZoneName: 'short',
  });
  const out = {};
  for (const p of fmt.formatToParts(date)) out[p.type] = p.value;
  return {
    h: Number(out.hour) % 24,
    m: Number(out.minute),
    s: Number(out.second),
    weekday: out.weekday.toLowerCase(),
    abbr: out.timeZoneName,
  };
}

// offset (minutes) of a zone from UTC at a given moment
export function zoneOffset(timeZone, date = new Date()) {
  const asUtc = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
  const asZone = new Date(date.toLocaleString('en-US', { timeZone }));
  return Math.round((asZone - asUtc) / 60000);
}

// "3h", "2d", "5w": for narrow columns where "ago" is implied
export function agoShort(date, now = Date.now()) {
  const then = typeof date === 'number' ? date : Date.parse(date);
  if (!Number.isFinite(then)) return '';
  const m = Math.max(0, Math.round((now - then) / 60000));
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d}d`;
  if (d < 60) return `${Math.round(d / 7)}w`;
  if (d < 365) return `${Math.round(d / 30.4)}mo`;
  return `${Math.round(d / 365)}y`;
}
