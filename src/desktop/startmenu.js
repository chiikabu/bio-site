import { animate } from 'animejs';
import { showMenu } from './menu.js';

const STAR_ROWS = ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '.#.....#.'];
const STAR_CELL = 2.45;
const STAR_LEFT = 16;
const STAR_TOP = 17.4;

function starPath() {
  return STAR_ROWS.flatMap((row, y) =>
    [...row].map((cell, x) => (cell === '#' ? `M${(STAR_LEFT + x * STAR_CELL).toFixed(2)} ${(STAR_TOP + y * STAR_CELL).toFixed(2)}h2v2h-2z` : '')),
  ).join('');
}

export function initStartMenu({ dialogs, power, motion }) {
  const $ = (id) => document.getElementById(id);
  const $menu = $('startmenu');
  const $orb = $('orb');
  const $pinned = $('programs');
  const $allPrograms = $('all-programs');
  const $allToggle = $('all-toggle');
  const $search = $('start-search');
  const $links = $('start-links');

  $('orb-star-px').setAttribute('d', starPath());

  function close() {
    $menu.hidden = true;
    $orb.setAttribute('aria-expanded', 'false');
  }

  function open() {
    $menu.hidden = false;
    $orb.setAttribute('aria-expanded', 'true');
    if (motion) animate($menu, { opacity: [0, 1], y: [10, 0], duration: 160, ease: 'outQuad' });
    $search.focus({ preventScroll: true });
  }

  function showAllPrograms(showAll) {
    $allPrograms.hidden = !showAll;
    $pinned.hidden = showAll;
    $allToggle.textContent = showAll ? 'Back' : 'All Programs';
    $allToggle.setAttribute('aria-expanded', String(showAll));
  }

  function filterPinned() {
    const query = $search.value.trim().toLowerCase();
    showAllPrograms(false);
    for (const item of $pinned.children) item.style.display = item.textContent.toLowerCase().includes(query) ? '' : 'none';
  }

  function runSearch() {
    const typed = $search.value.trim();
    if (!typed) return;
    const matches = [...$pinned.children].filter((item) => item.style.display !== 'none' && !item.hidden);
    $search.value = '';
    filterPinned();
    close();
    if (matches.length === 1) matches[0].querySelector('button').click();
    else dialogs.run(typed);
  }

  function showPowerOptions(button) {
    const box = button.getBoundingClientRect();
    showMenu(
      [
        { label: 'Switch User', disabled: true },
        { label: 'Log Off', action: power.logOff },
        { label: 'Lock', action: power.lock },
        '-',
        { label: 'Restart', action: power.restart },
        { label: 'Sleep', action: power.sleep },
        { label: 'Shut Down', action: power.shutDown },
      ],
      { x: box.right, y: box.top, top: box.top, right: box.right },
    );
  }

  function syncLinks() {
    const links = [...document.querySelectorAll('#links a')].map((source) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = source.href;
      link.rel = 'me';
      link.textContent = source.querySelector('b').textContent;
      item.append(link);
      return item;
    });
    $links.replaceChildren(...links);
  }

  $orb.addEventListener('click', () => ($menu.hidden ? open() : close()));
  $allToggle.addEventListener('click', () => showAllPrograms($allPrograms.hidden));
  $search.addEventListener('input', filterPinned);
  $search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') runSearch();
  });
  $('power-sleep').addEventListener('click', power.sleep);
  $('power-lock').addEventListener('click', power.lock);
  $('power-more').addEventListener('click', (event) => showPowerOptions(event.currentTarget));

  document.addEventListener('wm:launch', close);
  document.addEventListener('pointerdown', (event) => {
    if (!$menu.hidden && !event.target.closest('#startmenu, #orb, .menu')) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  document.addEventListener('click', (event) => {
    const runner = event.target.closest('[data-run]');
    if (!runner) return;
    close();
    dialogs.run(runner.dataset.run);
  });

  syncLinks();
  return { close, syncLinks };
}
