// latin-only cuts, the japanese bits use a tiny custom subset (see scripts/subset-jp-font.py)
import '@fontsource/zen-maru-gothic/latin-500.css';
import '@fontsource/zen-maru-gothic/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import './style.css';

import { animate, stagger } from 'animejs';
import { config } from './config.js';
import { ago } from './lib/time.js';
import { initTheme } from './parts/theme.js';
import { initClock } from './parts/clock.js';
import { initTelegram } from './parts/telegram.js';
import { createSections } from './parts/sections.js';
import { createGitHubView } from './parts/github.js';
import { startLive } from './parts/live.js';
import { startTicker } from './parts/ticker.js';

const root = document.documentElement;
root.dataset.ready = '1';
const motion = root.classList.contains('motion');

const avatar = document.getElementById('avatar');
avatar.addEventListener('error', () => (avatar.hidden = true), { once: true });
avatar.src = config.avatar;
document.getElementById('year').textContent = new Date().getFullYear();

initTheme({ motion });
initClock({ timezone: config.timezone });
initTelegram({ config, motion });

let github;
const sections = createSections({ config, motion, onRendered: () => github?.refill() });
github = createGitHubView({ config, motion, sections: () => sections.sections() });

// a quiet "live" marker in the footer when the page is hooked up to the worker
const $live = document.getElementById('live');
startLive({
  config,
  onState: (state) => {
    sections.apply(state);
    root.dataset.live = '1';
  },
  onGitHub: (data) => github.update(data),
  onSync: (at) => {
    $live.hidden = false;
    $live.dataset.at = new Date(at).toISOString();
    $live.title = `synced ${ago(at)}`;
  },
});
$live.addEventListener('pointerenter', () => $live.dataset.at && ($live.title = `synced ${ago($live.dataset.at)}`));
startTicker();

if (motion) {
  animate('.reveal', {
    opacity: [0, 1],
    y: [8, 0],
    duration: 650,
    delay: stagger(70, { start: 60 }),
    ease: 'outCubic',
  });
}
