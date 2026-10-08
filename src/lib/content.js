// what the page says. these defaults are baked into the html at build time, and the admin panel
// (or the telegram bot) can override any of it at runtime through the worker api.
// shared by the site, the admin panel and the worker, so no DOM in here.

import { safeUrl } from './markup.js';

export const DEFAULT_CONTENT = {
  bio:
    'reverse engineer, mostly of games. i like taking software apart until it makes sense, then getting it to run somewhere it was never meant to.\n\n' +
    'right now that means *the binding of isaac*: lifted out of its windows exe and recompiled to webassembly, so it runs in a browser tab.',
  links: [
    { label: 'github', url: 'https://github.com/chiikabu' },
    { label: 'x', url: 'https://x.com/chiikabu' },
    { label: 'telegram', url: 'https://t.me/shisa' },
  ],
  now: [
    { label: 'building', text: '[the browsing of isaac](https://github.com/chiikabu/the-browsing-of-isaac)' },
    { label: 'on the side', text: 'hypixel skyblock tooling' },
  ],
  featured: {
    repo: 'the-browsing-of-isaac',
    title: 'the browsing of isaac',
    description:
      '*the binding of isaac: repentance*, running in the browser. the windows exe is lifted through ghidra into c, then compiled to webassembly with emscripten.\n\n' +
      "there's no emulator or interpreter: it's the original game code, bugs included, with a thin host layer standing in for win32, opengl, openal and the c runtime.",
    chain: ['isaac.exe', 'ghidra p-code', 'c', 'emscripten', 'wasm'],
    play: 'https://chiikabu.github.io/the-browsing-of-isaac/',
    playLabel: 'play it in your browser',
    fine: "needs webassembly jspi and webgl2, so chrome for now. personal project, not affiliated with the game's publishers.",
  },
  projects: [
    {
      name: 'boi-portable',
      repo: 'boi-portable',
      url: 'https://github.com/chiikabu/boi-portable',
      description: 'the chunked, portable payload the browsing of isaac streams its data from.',
    },
    {
      name: 'gift-mono-finder',
      repo: 'gift-mono-finder',
      url: 'https://github.com/chiikabu/gift-mono-finder',
      description: "which telegram gift backdrops match each gift model's colour, across all 64 collections. json and csv.",
    },
  ],
  sections: { now: true, projects: true, elsewhere: true, log: true, activity: true, hi: true },
};

export const DEFAULT_LOG = [{ id: 'hello', at: '2026-10-07T23:50:00.000Z', text: 'new site. say hi at the bottom if you like it.' }];

export const SECTION_NAMES = {
  now: 'now',
  projects: 'projects',
  elsewhere: 'elsewhere (merged prs)',
  log: 'log',
  activity: 'github activity',
  hi: 'say hi',
};

export const LIMITS = { bio: 1200, log: 500, status: 140, logKeep: 100 };

const str = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const slug = (v) => str(v, 100).replace(/[^\w.-]/g, '');
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

// whatever comes in (admin panel, a restored backup), only known fields with sane sizes go out
export function sanitizeContent(input) {
  const c = input && typeof input === 'object' ? input : {};
  const out = {};
  if ('bio' in c) out.bio = str(c.bio, LIMITS.bio);
  if ('links' in c)
    out.links = list(c.links, 8)
      .map((l) => ({ label: str(l?.label, 24), url: safeUrl(l?.url) }))
      .filter((l) => l.label && l.url);
  if ('now' in c)
    out.now = list(c.now, 8)
      .map((n) => ({ label: str(n?.label, 20), text: str(n?.text, 200) }))
      .filter((n) => n.label && n.text);
  if ('featured' in c) {
    const f = c.featured;
    out.featured =
      f && typeof f === 'object'
        ? {
            repo: slug(f.repo),
            title: str(f.title, 80),
            description: str(f.description, 900),
            chain: list(f.chain, 8).map((s) => str(s, 30)).filter(Boolean),
            play: safeUrl(f.play) || '',
            playLabel: str(f.playLabel, 40),
            fine: str(f.fine, 300),
          }
        : null;
  }
  if ('projects' in c)
    out.projects = list(c.projects, 12)
      .map((p) => ({
        name: str(p?.name, 60),
        repo: slug(p?.repo),
        url: safeUrl(p?.url) || '',
        description: str(p?.description, 300),
      }))
      .filter((p) => p.name);
  if ('sections' in c && c.sections && typeof c.sections === 'object') {
    out.sections = {};
    for (const k of Object.keys(SECTION_NAMES)) if (k in c.sections) out.sections[k] = !!c.sections[k];
  }
  return out;
}

// saved content only has what was changed; fill the rest from the defaults
export function mergeContent(saved) {
  const s = sanitizeContent(saved);
  return {
    ...DEFAULT_CONTENT,
    ...s,
    sections: { ...DEFAULT_CONTENT.sections, ...(s.sections || {}) },
    featured: s.featured === undefined ? DEFAULT_CONTENT.featured : s.featured,
  };
}

export function sanitizePost(text) {
  return str(text, LIMITS.log);
}

export function sanitizeStatus(text) {
  return str(text, LIMITS.status).replace(/\n+/g, ' ');
}
