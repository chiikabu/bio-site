import { showMenu } from './menu.js';

const GRID = 86;
const GRID_LEFT = 6;
const GRID_TOP = 8;
const DRAG_THRESHOLD = 5;
const REFRESH_BLINK_MS = 130;

export function initSurface({ wm, recycleBin, sidebar }) {
  const $desktop = document.getElementById('desktop');
  const $icons = $desktop.querySelector('.shortcuts');
  const $bin = $icons.querySelector('[data-open="recycle"]');
  let desktopHasFocus = false;

  const selectedIcon = () => $icons.querySelector('.shortcut.is-selected');
  const isRecycleBin = (icon) => icon === $bin;

  function select(icon) {
    for (const other of $icons.querySelectorAll('.shortcut')) other.classList.toggle('is-selected', other === icon);
  }

  function isOverBin(event) {
    const box = $bin.getBoundingClientRect();
    return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
  }

  function place(item, dx, dy) {
    item.dataset.dx = dx;
    item.dataset.dy = dy;
    item.style.translate = `${dx}px ${dy}px`;
  }

  function snapToGrid(item, droppedLeft, droppedTop) {
    item.style.translate = '';
    const home = item.getBoundingClientRect();
    const desk = $desktop.getBoundingClientRect();
    const lastColumn = Math.floor((desk.width - 240) / GRID);
    const lastRow = Math.floor((desk.height - 90) / GRID);
    const column = Math.min(Math.max(0, Math.round((droppedLeft - GRID_LEFT) / GRID)), lastColumn);
    const row = Math.min(Math.max(0, Math.round((droppedTop - GRID_TOP) / GRID)), lastRow);
    place(item, column * GRID + GRID_LEFT - home.left, row * GRID + GRID_TOP - home.top);
  }

  function recycle(icon, { confirm }) {
    const item = icon.parentElement;
    recycleBin.discard(
      {
        name: icon.textContent.trim(),
        icon: icon.querySelector('use').getAttribute('href').slice(1),
        type: 'Shortcut',
        remove: () => item.classList.add('is-deleted'),
        restore: () => item.classList.remove('is-deleted'),
      },
      { confirm },
    );
  }

  function startDrag(icon, downEvent) {
    const item = icon.parentElement;
    const start = { x: Number(item.dataset.dx || 0), y: Number(item.dataset.dy || 0) };
    const origin = item.getBoundingClientRect();
    const canRecycle = !isRecycleBin(icon);
    let dragging = false;

    const move = (event) => {
      const dx = event.clientX - downEvent.clientX;
      const dy = event.clientY - downEvent.clientY;
      if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragging = true;
      item.classList.add('is-dragging');
      item.style.translate = `${start.x + dx}px ${start.y + dy}px`;
      $bin.classList.toggle('is-drop-target', canRecycle && isOverBin(event));
    };
    const drop = (event) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', drop);
      if (!dragging) return;
      item.classList.remove('is-dragging');
      $bin.classList.remove('is-drop-target');
      if (canRecycle && isOverBin(event)) {
        place(item, start.x, start.y);
        recycle(icon, { confirm: false });
        return;
      }
      snapToGrid(item, origin.left + event.clientX - downEvent.clientX, origin.top + event.clientY - downEvent.clientY);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
  }

  function showIconMenu(event) {
    const icon = event.target.closest('.shortcut');
    if (!icon) return;
    event.preventDefault();
    event.stopPropagation();
    select(icon);
    showMenu(
      [
        { label: 'Open', bold: true, action: () => wm.open(icon.dataset.open) },
        ...(isRecycleBin(icon) ? [{ label: 'Empty Recycle Bin', disabled: recycleBin.isEmpty(), action: recycleBin.empty }] : []),
        '-',
        { label: 'Create Shortcut', disabled: true },
        { label: 'Delete', key: 'Del', disabled: isRecycleBin(icon), action: () => recycle(icon, { confirm: true }) },
      ],
      { x: event.clientX, y: event.clientY },
    );
  }

  function arrangeIcons() {
    for (const item of $icons.children) {
      item.style.translate = '';
      delete item.dataset.dx;
      delete item.dataset.dy;
    }
  }

  function refresh() {
    $icons.style.visibility = 'hidden';
    setTimeout(() => ($icons.style.visibility = ''), REFRESH_BLINK_MS);
  }

  function showDesktopMenu(event) {
    const isBareDesktop = !event.target.closest('.window, .sidebar, .shortcut');
    if (!wm.isFloating() || !isBareDesktop) return;
    event.preventDefault();
    document.dispatchEvent(new CustomEvent('wm:launch'));
    showMenu(
      [
        { label: 'Refresh', action: refresh },
        { label: 'Arrange Icons', action: arrangeIcons },
        { label: 'Undo Delete', key: 'Ctrl+Z', disabled: !recycleBin.canUndo(), action: recycleBin.undo },
        ...(sidebar.isClosed() ? [{ label: 'Show Sidebar', action: sidebar.show }] : []),
        '-',
        { label: 'Show Desktop', action: wm.showDesktop },
        { label: 'Switch Between Windows', disabled: !wm.canFlip(), action: wm.flip },
        '-',
        { label: 'Personalize', action: () => wm.open('color') },
      ],
      { x: event.clientX, y: event.clientY },
    );
  }

  function onKeyDown(event) {
    if (!desktopHasFocus || event.target.closest?.('input, textarea, select')) return;
    const icon = selectedIcon();
    const isUndo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z';
    if (event.key === 'Delete' && icon && !isRecycleBin(icon)) recycle(icon, { confirm: true });
    else if (isUndo && recycleBin.canUndo()) recycleBin.undo();
    else return;
    event.preventDefault();
  }

  document.addEventListener('pointerdown', (event) => {
    desktopHasFocus = !!event.target.closest('#desktop') && !event.target.closest('.window, .sidebar');
  });
  $desktop.addEventListener('pointerdown', (event) => {
    const icon = event.target.closest('.shortcut');
    select(icon);
    if (icon && event.button === 0 && wm.isFloating()) startDrag(icon, event);
  });
  $icons.addEventListener('contextmenu', showIconMenu);
  $desktop.addEventListener('contextmenu', showDesktopMenu);
  document.addEventListener('keydown', onKeyDown);
}
