import { animate, stagger } from 'animejs';
import { DEFAULT_CONTENT, DEFAULT_LOG, mergeContent } from '../lib/content.js';
import { renderBio, renderLinks, renderNow, renderFeatured, renderProjects, renderLog } from '../lib/render.js';
import { ago } from '../lib/time.js';

// puts the content (defaults, then whatever the api says) on the page. only the parts whose html
// actually changed get touched, and those get a small fade so you can tell something updated.
export function createSections({ config, motion, onRendered }) {
  const $ = (id) => document.getElementById(id);
  const slots = {
    bio: $('bio'),
    links: $('links'),
    now: $('now'),
    featured: $('featured'),
    projects: $('projects'),
    log: $('log'),
  };
  const $status = $('status');
  const $statusText = $('status-text');
  const $statusWhen = $('status-when');

  const build = (content, log) => ({
    bio: renderBio(content.bio),
    links: renderLinks(content.links),
    now: renderNow(content.now),
    featured: renderFeatured(content.featured, { owner: config.github }),
    projects: renderProjects(content.projects),
    log: renderLog(log, { timeZone: config.timezone }),
  });

  // what's on the page right now = the defaults the build baked in
  let shown = build(DEFAULT_CONTENT, DEFAULT_LOG);
  let current = { content: DEFAULT_CONTENT, log: DEFAULT_LOG, status: null };
  let statusText = '';

  function applyVisibility() {
    const { content, log } = current;
    const s = content.sections;
    const empty = {
      now: !content.now.length,
      projects: !content.featured && !content.projects.length,
      log: !log.length,
    };
    document.querySelectorAll('section[data-section]').forEach((el) => {
      const key = el.dataset.section;
      el.hidden = s[key] === false || !!empty[key];
    });
  }

  function applyStatus(status) {
    const text = status?.text || '';
    const changed = text !== statusText;
    statusText = text;
    $status.hidden = !text;
    if (!text) return;
    $statusText.textContent = text;
    $statusWhen.dataset.ago = status.at || '';
    $statusWhen.textContent = status.at ? ago(status.at) : '';
    if (changed && motion && document.documentElement.dataset.live) {
      animate($status, { opacity: [0, 1], x: [-6, 0], duration: 450, ease: 'outCubic' });
      animate($status.querySelector('.status__dot'), { scale: [1, 1.8, 1], duration: 700, ease: 'inOutQuad' });
    }
  }

  function apply({ content: raw, log: rawLog, status }) {
    const content = mergeContent(raw);
    const log = Array.isArray(rawLog) ? rawLog : DEFAULT_LOG;
    const html = build(content, log);
    const before = new Set([...slots.log.querySelectorAll('li[data-id]')].map((li) => li.dataset.id));
    current = { content, log, status };

    for (const key of Object.keys(slots)) {
      if (html[key] === shown[key]) continue;
      slots[key].innerHTML = html[key];
      if (!motion) continue;
      if (key === 'log') {
        // new posts slide in, the rest stays put
        const fresh = [...slots.log.querySelectorAll('li[data-id]')].filter((li) => !before.has(li.dataset.id));
        if (fresh.length) animate(fresh, { opacity: [0, 1], y: [-8, 0], duration: 500, delay: stagger(80), ease: 'outCubic' });
      } else {
        animate(slots[key], { opacity: [0.2, 1], duration: 500, ease: 'outQuad' });
      }
    }
    shown = html;
    applyVisibility();
    applyStatus(status);
    onRendered(content);
  }

  applyVisibility();
  return { apply, sections: () => current.content.sections };
}
