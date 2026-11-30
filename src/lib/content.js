import { safeUrl } from './markup.js';

export const DEFAULT_CONTENT = {
  bio: 'i decompile games.\n\ncurrently *the binding of isaac*. it runs in a browser tab now.',
  links: [
    { label: 'github', url: 'https://github.com/chiikabu' },
    { label: 'x', url: 'https://x.com/chiikabu' },
    { label: 'telegram', url: 'https://t.me/shisa' },
  ],
  now: [
    { label: 'decompiling', text: '[the binding of isaac](https://github.com/chiikabu/the-browsing-of-isaac)' },
  ],
  featured: {
    repo: 'webcraft',
    title: 'webcraft',
    description:
      '*minecraft: java edition 26.3* in a browser tab, compiled to webassembly. singleplayer, lan and servers, fabric mods, shader packs, resource packs, touch controls.\n\n' +
      "the repo is the browser platform layer, the build tooling and a set of patches. there's no game code or assets in it. it builds from your own copy of the game.",
    chain: ['client.jar', 'patches', 'teavm', 'wasm', 'webgpu'],
    play: 'https://chiikabu.moe/minecraft/',
    playLabel: 'play it in your browser',
    download: 'https://chiikabu.moe/dl/minecraft-web.html',
    fine: "it's the whole game in one file, so the first load is about 83 mb. the download is a single file that runs offline. not affiliated with mojang or microsoft.",
  },
  projects: [
    {
      name: 'the browsing of isaac',
      repo: 'the-browsing-of-isaac',
      url: 'https://github.com/chiikabu/the-browsing-of-isaac',
      description:
        '*the binding of isaac: repentance* in a browser tab. the windows exe goes through ghidra into c, and emscripten builds that to webassembly. needs chrome for now.',
      play: 'https://tboi.online',
      playLabel: 'play it in your browser',
    },
    {
      name: 'boi-portable',
      repo: 'boi-portable',
      url: 'https://github.com/chiikabu/boi-portable',
      description: 'the chunked, portable payload the browsing of isaac streams its data from.',
    },
    {
      name: 'lunar-for-roblox-decompiled',
      repo: 'lunar-for-roblox-decompiled',
      url: 'https://github.com/chiikabu/lunar-for-roblox-decompiled',
      description: 'lunar for roblox 1.0.16, decompiled. the electron app, the nsis installer and the native dlls.',
    },
    {
      name: 'gift-mono-finder',
      repo: 'gift-mono-finder',
      url: 'https://github.com/chiikabu/gift-mono-finder',
      description: "which telegram gift backdrops match each gift model's colour, across all 64 collections. json and csv.",
    },
  ],
  xmr: '865vVS33d9DSh9QgK369i8LvYzbnKMw5MLPzNhJp8pmBcd5xWY8F1pBczFsXFnFks26SdCMQF9uyd4ZqyWwvFQ2rJfiZH8B',
  sections: { now: true, projects: true, elsewhere: true, log: true, activity: true, hi: true, tip: true },
};

export const DEFAULT_LOG = [{ id: 'hello', at: '2026-10-07T23:50:00.000Z', text: 'new site. say hi if you like it.' }];

export const SECTION_NAMES = {
  now: 'now',
  projects: 'projects',
  elsewhere: 'elsewhere (merged prs)',
  log: 'log',
  activity: 'github activity',
  hi: 'say hi',
  tip: 'tip jar (xmr)',
};

export const LIMITS = { bio: 1200, log: 500, status: 140, logKeep: 100 };

const str = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const slug = (v) => str(v, 100).replace(/[^\w.-]/g, '');
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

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
            download: safeUrl(f.download) || '',
            fine: str(f.fine, 300),
          }
        : null;
  }
  if ('projects' in c)
    out.projects = list(c.projects, 12)
      .map((p) => {
        const play = safeUrl(p?.play) || '';
        return {
          name: str(p?.name, 60),
          repo: slug(p?.repo),
          url: safeUrl(p?.url) || '',
          description: str(p?.description, 300),
          ...(play ? { play, playLabel: str(p?.playLabel, 40) } : {}),
        };
      })
      .filter((p) => p.name);
  if ('xmr' in c) out.xmr = str(c.xmr, 120).replace(/[^1-9A-HJ-NP-Za-km-z]/g, '');
  if ('sections' in c && c.sections && typeof c.sections === 'object') {
    out.sections = {};
    for (const k of Object.keys(SECTION_NAMES)) if (k in c.sections) out.sections[k] = !!c.sections[k];
  }
  return out;
}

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
