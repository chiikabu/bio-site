import { showMenu } from './menu.js';

const GRID = 86;
const GRID_LEFT = 6;
const GRID_TOP = 8;
const DRAG_THRESHOLD = 5;
const REFRESH_BLINK_MS = 130;

export function initSurface({ wm, dialogs, recycleBin, sidebar }) {
  const $desktop = document.getElementById('desktop');
  const $icons = $desktop.querySelector('.shortcuts');

  function select(icon) {
    for (const other of $icons.querySelectorAll('.shortcut')) other.classList.toggle('is-selected', other === icon);
  }

  function snapToGrid(item, droppedLeft, droppedTop) {
    item.style.translate = '';
    const home = item.getBoundingClientRect();
    const desk = $desktop.getBoundingClientRect();
    const lastColumn = Math.floor((desk.width - 240) / GRID);
    const lastRow = Math.floor((desk.height - 90) / GRID);
    const column = Math.min(Math.max(0, Math.round((droppedLeft - GRID_LEFT) / GRID)), lastColumn);
    const row = Math.min(Math.max(0, Math.round((droppedTop - GRID_TOP) / GRID)), lastRow);
    item.dataset.dx = column * GRID + GRID_LEFT - home.left;
    item.dataset.dy = row * GRID + GRID_TOP - home.top;
    item.style.translate = `${item.dataset.dx}px ${item.dataset.dy}px`;
  }

  function startDrag(icon, downEvent) {
    const item = icon.parentElement;
    const start = { x: Number(item.dataset.dx || 0), y: Number(item.dataset.dy || 0) };
    const origin = item.getBoundingClientRect();
    let dragging = false;

    const move = (event) => {
      const dx = event.clientX - downEvent.clientX;
      const dy = event.clientY - downEvent.clientY;
      if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragging = true;
      item.classList.add('is-dragging');
      item.style.translate = `${start.x + dx}px ${start.y + dy}px`;
    };
    const drop = (event) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', drop);
      if (!dragging) return;
      item.classList.remove('is-dragging');
      snapToGrid(item, origin.left + event.clientX - downEvent.clientX, origin.top + event.clientY - downEvent.clientY);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
  }

  function moveToRecycleBin(icon) {
    const item = icon.parentElement;
    item.classList.add('is-deleted');
    recycleBin.add({
      name: icon.textContent.trim(),
      icon: icon.querySelector('use').getAttribute('href').slice(1),
      type: 'Shortcut',
      restore: () => item.classList.remove('is-deleted'),
    });
  }

  function confirmDelete(icon) {
    dialogs.msgbox({
      title: 'Delete Shortcut',
      icon: 'ic-recycle-full',
      html: `<p>Are you sure you want to move '${icon.textContent.trim()}' to the Recycle Bin?</p>`,
      buttons: [{ label: 'Yes', action: () => moveToRecycleBin(icon) }, { label: 'No' }],
    });
  }

  function showIconMenu(event) {
    const icon = event.target.closest('.shortcut');
    if (!icon) return;
    event.preventDefault();
    event.stopPropagation();
    select(icon);
    const isRecycleBin = icon.dataset.open === 'recycle';
    showMenu(
      [
        { label: 'Open', bold: true, action: () => wm.open(icon.dataset.open) },
        ...(isRecycleBin ? [{ label: 'Empty Recycle Bin', disabled: recycleBin.isEmpty(), action: recycleBin.empty }] : []),
        '-',
        { label: 'Create Shortcut', disabled: true },
        { label: 'Delete', disabled: isRecycleBin, action: () => confirmDelete(icon) },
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

  $desktop.addEventListener('pointerdown', (event) => {
    const icon = event.target.closest('.shortcut');
    if (!event.target.closest('.window')) select(icon);
    if (icon && event.button === 0 && wm.isFloating()) startDrag(icon, event);
  });
  $icons.addEventListener('contextmenu', showIconMenu);
  $desktop.addEventListener('contextmenu', showDesktopMenu);
}
