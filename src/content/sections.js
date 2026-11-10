import { animate, stagger } from 'animejs';
import { DEFAULT_CONTENT, DEFAULT_LOG, mergeContent } from '../lib/content.js';
import { renderBio, renderLinks, renderNow, renderFiles, renderPreviews, renderLog, renderTip } from '../lib/render.js';
import { ago } from '../lib/time.js';

export function createSections({ config, motion, onRendered }) {
  const $ = (id) => document.getElementById(id);
  const slots = {
    bio: $('bio'),
    links: $('links'),
    now: $('now'),
    files: $('files'),
    previews: $('previews'),
    log: $('log'),
    tip: $('tipjar'),
  };
  const $status = $('status');
  const $statusText = $('status-text');
  const $statusWhen = $('status-when');

  const build = (content, log) => ({
    bio: renderBio(content.bio),
    links: renderLinks(content.links),
    now: renderNow(content.now),
    files: renderFiles(content, { owner: config.github }),
    previews: renderPreviews(content, { owner: config.github }),
    log: renderLog(log, { timeZone: config.timezone }),
    tip: renderTip(content.xmr),
  });

  let shown = build(DEFAULT_CONTENT, DEFAULT_LOG);
  let current = { content: DEFAULT_CONTENT, log: DEFAULT_LOG, status: null };
  let statusText = '';
  let dismissed = '';

  function applyVisibility() {
    const { content, log } = current;
    const s = content.sections;
    const empty = {
      now: !content.now.length,
      projects: !content.featured && !content.projects.length,
      log: !log.length,
      tip: !content.xmr,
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
    $status.hidden = !text || text === dismissed;
    if ($status.hidden) return;
    $statusText.textContent = text;
    $statusWhen.dataset.ago = status.at || '';
    $statusWhen.textContent = status.at ? ago(status.at) : '';
    if (changed && motion) animate($status, { opacity: [0, 1], y: [8, 0], duration: 320, ease: 'outCubic' });
  }
  $('status-close').addEventListener('click', () => {
    dismissed = statusText;
    $status.hidden = true;
  });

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
