import { animate } from 'animejs';
import { showMenu, closeMenu } from './menu.js';
import { createWindowMotion } from './window-motion.js';
import { createFlip3D } from './flip3d.js';
import { dragPointer } from './pointer.js';

const FLOATING_LAYOUT = '(min-width: 900px) and (min-height: 560px) and (pointer: fine)';
const SIDEBAR_WIDTH = 152;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;
const TITLE_BAR_REACH = 90;
const TASKBAR_CLEARANCE = 30;
const RESIZE_EDGES = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw'];
const OPEN_STAGGER_MS = 90;

const iconMarkup = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const depthOf = (win) => Number(win.el.style.zIndex || 0);

export function initWM({ motion: motionEnabled }) {
  const root = document.documentElement;
  const $desktop = document.getElementById('desktop');
  const $tasks = document.getElementById('tasks');
  const layout = matchMedia(FLOATING_LAYOUT);
  const windows = new Map();
  let topDepth = 10;
  let openCount = 0;
  let stowedByShowDesktop = [];

  for (const el of $desktop.querySelectorAll('.window[data-win]')) {
    windows.set(el.dataset.win, { name: el.dataset.win, el, placed: false, openedOrder: undefined });
    if (!el.classList.contains('window--dialog') && !('fixed' in el.dataset)) addResizeGrips(el);
  }

  const isFloating = () => root.classList.contains('wm');
  const isUsable = (win) => !!win && !win.el.hidden;
  const isShown = (win) => isUsable(win) && win.el.dataset.state === 'open';
  const hasTaskButton = (win) => isUsable(win) && win.el.dataset.state !== 'closed';
  const titleOf = (win) => win.el.querySelector('.titlebar__text').textContent;
  const windowOf = (node) => windows.get(node?.closest?.('.window')?.dataset.win);
  const all = () => [...windows.values()];
  const shownFrontToBack = () => all().filter(isShown).sort((a, b) => depthOf(b) - depthOf(a));
  const inTaskbarOrder = () => all().filter(hasTaskButton).sort((a, b) => a.openedOrder - b.openedOrder);
  const taskButtonOf = (name) => $tasks.querySelector(`[data-task="${name}"]`);

  const motion = createWindowMotion({ enabled: motionEnabled, taskButtonOf });
  const flip = createFlip3D({ root, windowsFrontToBack: shownFrontToBack, windowOf, settle: motion.settle, focus });

  function addResizeGrips(el) {
    for (const edge of RESIZE_EDGES) {
      const grip = document.createElement('span');
      grip.className = `grip grip--${edge}`;
      grip.dataset.grip = edge;
      el.append(grip);
    }
  }

  function createTaskButton(win) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'taskbtn';
    button.dataset.task = win.name;
    button.innerHTML = `${iconMarkup(win.el.dataset.icon)}<span></span>`;
    if (motionEnabled) animate(button, { opacity: [0, 1], x: [-8, 0], duration: 180, ease: 'outQuad' });
    return button;
  }

  function paintTaskbar() {
    const active = all().find((win) => win.el.classList.contains('is-active'));
    const buttons = inTaskbarOrder().map((win) => {
      const button = taskButtonOf(win.name) || createTaskButton(win);
      button.querySelector('use').setAttribute('href', `#${win.el.dataset.icon}`);
      button.title = button.lastChild.textContent = titleOf(win);
      button.classList.toggle('is-active', win === active && isShown(win));
      return button;
    });
    $tasks.replaceChildren(...buttons);
    document.dispatchEvent(new CustomEvent('wm:change'));
  }

  function placeAtStartPosition(win) {
    const desk = $desktop.getBoundingClientRect();
    const freeX = Math.max(0, desk.width - SIDEBAR_WIDTH - win.el.offsetWidth);
    const freeY = Math.max(0, desk.height - win.el.offsetHeight);
    win.el.style.left = `${Math.round(Number(win.el.dataset.x) * freeX)}px`;
    win.el.style.top = `${Math.round(Number(win.el.dataset.y) * freeY)}px`;
    win.placed = true;
  }

  function keepTitleBarReachable(win) {
    const desk = $desktop.getBoundingClientRect();
    const left = parseFloat(win.el.style.left) || 0;
    const top = parseFloat(win.el.style.top) || 0;
    win.el.style.left = `${Math.min(Math.max(left, TITLE_BAR_REACH - win.el.offsetWidth), desk.width - TITLE_BAR_REACH)}px`;
    win.el.style.top = `${Math.min(Math.max(top, 0), desk.height - TASKBAR_CLEARANCE)}px`;
  }

  function focus(win) {
    for (const other of all()) other.el.classList.toggle('is-active', other === win);
    if (win) win.el.style.zIndex = ++topDepth;
    paintTaskbar();
  }

  function announce(win, state) {
    win.el.dispatchEvent(new CustomEvent('wm:state', { detail: state }));
  }

  function open(name, { quiet = false } = {}) {
    const win = windows.get(name);
    if (!isUsable(win)) return;
    const previousState = win.el.dataset.state;
    motion.settle(win.el);
    win.el.dataset.state = 'open';
    win.openedOrder ??= ++openCount;
    if (isFloating()) {
      if (!win.placed) placeAtStartPosition(win);
      keepTitleBarReachable(win);
    }
    focus(win);
    announce(win, 'open');
    if (previousState === 'open' || quiet) return;
    if (!isFloating()) win.el.scrollIntoView({ behavior: motionEnabled ? 'smooth' : 'auto', block: 'start' });
    else if (previousState === 'min') motion.restore(win.el, win.name);
    else motion.appear(win.el);
  }

  function minimize(win) {
    if (!isShown(win)) return;
    if (isFloating()) motion.minimize(win.el, win.name);
    win.el.dataset.state = 'min';
    focus(shownFrontToBack()[0]);
    announce(win, 'min');
  }

  function close(win) {
    if (!hasTaskButton(win)) return;
    if (isShown(win) && isFloating()) motion.close(win.el);
    win.el.dataset.state = 'closed';
    win.openedOrder = undefined;
    win.el.classList.remove('is-max');
    focus(shownFrontToBack()[0]);
    announce(win, 'closed');
  }

  function toggleMaximize(win) {
    if (!win.el.querySelector('[data-act="max"]')) return;
    const before = win.el.getBoundingClientRect();
    motion.settle(win.el);
    win.el.classList.toggle('is-max');
    motion.morph(win.el, before);
  }

  function showDesktop() {
    const shown = shownFrontToBack();
    if (shown.length) {
      stowedByShowDesktop = shown.reverse().map((win) => win.name);
      shown.forEach(minimize);
    } else {
      stowedByShowDesktop.forEach((name) => open(name));
      stowedByShowDesktop = [];
    }
  }

  function showSystemMenu(win, position) {
    const shown = isShown(win);
    const maximized = win.el.classList.contains('is-max');
    const canMaximize = !!win.el.querySelector('[data-act="max"]');
    const canMinimize = !!win.el.querySelector('[data-act="min"]');
    showMenu(
      [
        { label: 'Restore', disabled: shown && !maximized, action: () => (shown ? toggleMaximize(win) : open(win.name)) },
        { label: 'Move', disabled: true },
        { label: 'Size', disabled: true },
        { label: 'Minimize', disabled: !shown || !canMinimize, action: () => minimize(win) },
        { label: 'Maximize', disabled: !shown || maximized || !canMaximize, action: () => toggleMaximize(win) },
        '-',
        { label: 'Close', key: 'Alt+F4', bold: true, action: () => close(win) },
      ],
      position,
    );
  }

  function activateTaskButton(win) {
    const isFrontmost = win.el.classList.contains('is-active');
    if (isShown(win) && (isFrontmost || !isFloating())) minimize(win);
    else open(win.name);
  }

  function runCaptionButton(button) {
    const win = windowOf(button);
    if (button.dataset.act === 'min') minimize(win);
    else if (button.dataset.act === 'close') close(win);
    else toggleMaximize(win);
  }

  function onClick(event) {
    const launcher = event.target.closest('[data-open]');
    const isSingleClickOnDesktopIcon = launcher?.classList.contains('shortcut') && event.detail === 1;
    if (launcher && !isSingleClickOnDesktopIcon) {
      open(launcher.dataset.open);
      document.dispatchEvent(new CustomEvent('wm:launch'));
      return;
    }
    if (event.target.closest('[data-show-desktop]')) {
      showDesktop();
      document.dispatchEvent(new CustomEvent('wm:launch'));
      return;
    }
    const taskButton = event.target.closest('[data-task]');
    if (taskButton) return activateTaskButton(windows.get(taskButton.dataset.task));

    const captionButton = event.target.closest('[data-act]');
    if (captionButton) return runCaptionButton(captionButton);

    const cornerIcon = event.target.closest('.titlebar__icon');
    if (cornerIcon) {
      const box = cornerIcon.getBoundingClientRect();
      showSystemMenu(windowOf(cornerIcon), { x: box.left, y: box.bottom + 2 });
    }
  }

  function onContextMenu(event) {
    const taskButton = event.target.closest('[data-task]');
    const titleBar = event.target.closest('.titlebar');
    if (taskButton) {
      event.preventDefault();
      const box = taskButton.getBoundingClientRect();
      showSystemMenu(windows.get(taskButton.dataset.task), { x: box.left, y: box.top - 2, top: box.top - 2 });
    } else if (titleBar && isFloating()) {
      event.preventDefault();
      showSystemMenu(windowOf(titleBar), { x: event.clientX, y: event.clientY });
    }
  }

  function startResize(win, grip, event) {
    const edge = grip.dataset.grip;
    const el = win.el;
    const start = { x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
    motion.settle(el);
    dragPointer(grip, event, {
      onMove(dx, dy) {
        let { x, y, width, height } = start;
        if (edge.includes('e')) width = Math.max(MIN_WIDTH, start.width + dx);
        if (edge.includes('s')) height = Math.max(MIN_HEIGHT, start.height + dy);
        if (edge.includes('w')) {
          width = Math.max(MIN_WIDTH, start.width - dx);
          x = start.x + start.width - width;
        }
        if (edge.includes('n')) {
          height = Math.max(MIN_HEIGHT, start.height - dy);
          y = Math.max(0, start.y + start.height - height);
        }
        el.style.setProperty('--w', `${width}px`);
        el.style.setProperty('--h', `${height}px`);
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      },
    });
  }

  function startMove(win, titleBar, event) {
    const el = win.el;
    const start = { x: el.offsetLeft, y: el.offsetTop };
    motion.settle(el);
    dragPointer(titleBar, event, {
      onMove(dx, dy) {
        el.style.left = `${start.x + dx}px`;
        el.style.top = `${start.y + dy}px`;
      },
      onEnd: () => keepTitleBarReachable(win),
    });
  }

  function onPointerDown(event) {
    if (flip.isActive()) return;
    const win = windowOf(event.target);
    if (!win) return;
    if (!win.el.classList.contains('is-active')) focus(win);

    const canMoveOrResize = event.button === 0 && isFloating() && !win.el.classList.contains('is-max');
    if (!canMoveOrResize) return;

    const grip = event.target.closest('[data-grip]');
    if (grip) return startResize(win, grip, event);

    const titleBar = event.target.closest('.titlebar');
    const isOnTitleBarControl = event.target.closest('.caption, .titlebar__icon');
    if (titleBar && !isOnTitleBarControl) startMove(win, titleBar, event);
  }

  function onDoubleClick(event) {
    const titleBar = event.target.closest('.titlebar');
    if (!titleBar || event.target.closest('.caption')) return;
    if (event.target.closest('.titlebar__icon')) {
      closeMenu();
      close(windowOf(titleBar));
    } else if (isFloating()) {
      toggleMaximize(windowOf(titleBar));
    }
  }

  function focusWindowOfFocusedIframe() {
    setTimeout(() => {
      const focused = document.activeElement;
      const win = focused?.tagName === 'IFRAME' && windowOf(focused);
      if (win && !win.el.classList.contains('is-active')) focus(win);
    });
  }

  function hideLaunchersOfUnusableWindows() {
    for (const launcher of document.querySelectorAll('[data-open]')) {
      const container = launcher.closest('li') || launcher;
      container.hidden = !isUsable(windows.get(launcher.dataset.open));
    }
  }

  function sync() {
    hideLaunchersOfUnusableWindows();
    paintTaskbar();
  }

  function applyLayout() {
    root.classList.toggle('wm', layout.matches);
    flip.cancel();
    if (!layout.matches) return;
    for (const win of all().filter(isShown)) {
      if (!win.placed) placeAtStartPosition(win);
      keepTitleBarReachable(win);
    }
  }

  function startsClosed(win) {
    const start = win.el.dataset.start;
    return start === 'hidden' || (layout.matches && start === 'closed');
  }

  function start({ animated = false } = {}) {
    const requested = all().find((win) => `#${win.el.id}` === location.hash);
    const initial = all().filter((win) => !startsClosed(win));
    initial.reverse().forEach((win, index) => {
      if (animated && isFloating()) setTimeout(() => open(win.name), index * OPEN_STAGGER_MS);
      else open(win.name, { quiet: true });
    });
    if (!isFloating()) focus(windows.get('welcome'));
    if (requested) setTimeout(() => open(requested.name), animated ? 200 : 0);
  }

  root.classList.toggle('wm', layout.matches);
  for (const win of all()) win.el.dataset.state = 'closed';

  document.addEventListener('click', onClick);
  document.addEventListener('contextmenu', onContextMenu);
  $desktop.addEventListener('pointerdown', onPointerDown);
  $desktop.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('blur', focusWindowOfFocusedIframe);
  layout.addEventListener('change', applyLayout);
  window.addEventListener('resize', () => {
    if (isFloating()) all().filter((win) => isShown(win) && win.placed).forEach(keepTitleBarReachable);
  });
  document.getElementById('flip').addEventListener('click', flip.toggle);

  sync();

  return {
    open,
    sync,
    start,
    showDesktop,
    isFloating,
    flip: flip.toggle,
    canFlip: () => isFloating() && shownFrontToBack().length > 1,
    close: (name) => close(windows.get(name)),
    minimize: (name) => minimize(windows.get(name)),
    isActive: (name) => isShown(windows.get(name)) && windows.get(name).el.classList.contains('is-active'),
    isOnTop: (name) => windows.get(name).el.classList.contains('is-top'),
    setOnTop: (name, onTop) => windows.get(name).el.classList.toggle('is-top', onTop),
    list: () => inTaskbarOrder().map((win) => ({ name: win.name, title: titleOf(win), icon: win.el.dataset.icon })),
  };
}
