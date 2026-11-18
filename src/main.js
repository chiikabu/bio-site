import './styles/index.css';

import { config } from './config.js';
import { ago } from './lib/time.js';
import { createSections } from './content/sections.js';
import { startLive } from './content/live.js';
import { startTicker } from './content/ticker.js';
import { initWM } from './desktop/wm.js';
import { initDialogs } from './desktop/dialogs.js';
import { createCommands } from './desktop/commands.js';
import { createNotifier } from './desktop/notify.js';
import { initPower } from './desktop/power.js';
import { initStartMenu } from './desktop/startmenu.js';
import { initTray } from './desktop/tray.js';
import { initSidebar } from './desktop/sidebar.js';
import { initSurface } from './desktop/surface.js';
import { initGlass } from './desktop/glass.js';
import { initClock } from './desktop/clock.js';
import { initScreensaver } from './desktop/screensaver.js';
import { initEasterEggs } from './desktop/eggs.js';
import { initExplorer } from './apps/explorer.js';
import { initBrowser } from './apps/browser.js';
import { initNotepad } from './apps/notepad.js';
import { initTaskManager } from './apps/taskmgr.js';
import { initCalculator } from './apps/calc.js';
import { initCommandPrompt } from './apps/cmd.js';
import { initMines } from './apps/mines.js';
import { initRecycleBin } from './apps/recycle.js';
import { initMail } from './apps/mail.js';
import { initTipJar } from './apps/tipjar.js';
import { createPaint } from './apps/paint/index.js';
import { createGitHubView } from './apps/github.js';

const root = document.documentElement;
const motion = root.classList.contains('motion');
const loadedAt = performance.now();

function showAvatarEverywhere() {
  for (const picture of document.querySelectorAll('[data-avatar]')) {
    picture.addEventListener('error', () => (picture.closest('.usertile, .gadget').hidden = true), { once: true });
    picture.src = config.avatar;
  }
}

function showLiveIndicator(syncedAt) {
  const $live = document.getElementById('live');
  $live.hidden = false;
  $live.dataset.at = new Date(syncedAt).toISOString();
  $live.title = `Live. Synced ${ago(syncedAt)}`;
}

showAvatarEverywhere();
document.getElementById('year').textContent = new Date().getFullYear();

const notify = createNotifier({ motion });
const power = initPower();
const wm = initWM({ motion });

const commands = {};
const dialogs = initDialogs({ wm, commands });
const screensaver = initScreensaver({ wm });
const eggs = initEasterEggs({ notify });
Object.assign(commands, createCommands({ wm, dialogs, power, eggs, screensaver }));

const startMenu = initStartMenu({ dialogs, power, motion });
const sidebar = initSidebar();
const recycleBin = initRecycleBin({ dialogs });
initSurface({ wm, recycleBin, sidebar });
initTray({ config, motion });
initGlass();
initClock({ timezone: config.timezone });

const explorer = initExplorer({ close: () => wm.close('projects'), recycleBin });
initBrowser({ open: wm.open, isActive: () => wm.isActive('browser') });
initNotepad({ wm, dialogs });
initTaskManager({ wm, dialogs });
initCalculator({ wm, dialogs });
initCommandPrompt({ wm, dialogs, timezone: config.timezone });
initMines({ wm, dialogs });
initTipJar();

const mail = initMail({ config, motion, openPaint: () => wm.open('paint') });
createPaint({
  wm,
  dialogs,
  canSend: mail.canAttach,
  onSend: mail.sendDrawing,
  onAttach(png, from) {
    mail.attach(png, from);
    wm.open('mail');
  },
});

const github = createGitHubView({ config, motion, sections: () => sections.sections(), onFilled: explorer.refresh });
const sections = createSections({
  config,
  motion,
  onRendered() {
    github.refill();
    wm.sync();
    startMenu.syncLinks();
  },
});
wm.sync();

power.playWelcome({
  sinceLoadMs: performance.now() - loadedAt,
  onDesktop: ({ animated }) => wm.start({ animated }),
});

startLive({
  config,
  onState: sections.apply,
  onGitHub: github.update,
  onSync: showLiveIndicator,
});
startTicker();
