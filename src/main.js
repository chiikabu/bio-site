// latin-only cuts, the japanese bits use a tiny custom subset (see scripts/subset-jp-font.py)
import '@fontsource/hachi-maru-pop/latin-400.css';
import '@fontsource/gaegu/latin-400.css';
import '@fontsource/gaegu/latin-700.css';
import '@fontsource/zen-maru-gothic/latin-500.css';
import '@fontsource/zen-maru-gothic/latin-700.css';
import '@fontsource/dotgothic16/latin-400.css';
import './style.css';

import { config } from './config.js';
import { tear } from './parts/sketch.js';
import { initClock } from './parts/clock.js';
import { initKabu } from './parts/kabu.js';
import { initStickers } from './parts/stickers.js';
import { initPipeline } from './parts/pipeline.js';
import { initGitHub } from './parts/github.js';
import { initTelegram } from './parts/telegram.js';
import { runIntro, initChecks } from './parts/intro.js';

document.documentElement.dataset.ready = '1';
const motion = document.documentElement.classList.contains('motion');

const avatar = document.getElementById('avatar');
avatar.addEventListener('error', () => (avatar.src = '/favicon.svg'), { once: true });
avatar.src = config.avatar;

document.getElementById('year').textContent = new Date().getFullYear();
document.querySelectorAll('.torn').forEach(tear);

initClock({ timezone: config.timezone, motion });
const kabu = initKabu({ motion });
initStickers({ motion, kabu });
initChecks({ motion });
initTelegram({ config, motion });
initGitHub({ config, motion });

// wait for the fonts (but not forever) so the letters get split at their real widths
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(() => {
  runIntro({ motion });
  initPipeline({ motion });
});
