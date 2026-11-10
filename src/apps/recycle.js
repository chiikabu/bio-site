import { esc } from '../lib/markup.js';
import { showMenu } from '../desktop/menu.js';

const EMPTY_ICON = '#ic-recycle';
const FULL_ICON = '#ic-recycle-full';
const USAGI_PICTURE = `${import.meta.env.BASE_URL}usagi.png`;
const USAGI = { name: 'usagi', picture: USAGI_PICTURE, type: '', permanent: true };

function artFor(item) {
  if (!item.picture) return `<svg aria-hidden="true"><use href="#${item.icon}"/></svg>`;
  return `<img src="${item.picture}" alt="" width="48" height="48" decoding="async" />`;
}

export function initRecycleBin({ dialogs }) {
  const $ = (id) => document.getElementById(id);
  const $list = $('recycle-files');
  const $details = $('recycle-details');
  const $empty = $('recycle-empty');
  const $restore = $('recycle-restore');
  const items = [USAGI];
  let selected = null;

  const removable = () => items.filter((item) => !item.permanent);

  function showPicture(item) {
    dialogs.msgbox({ title: item.name, icon: 'ic-recycle', html: `<img class="portrait" src="${item.picture}" alt="${esc(item.name)}" />` });
  }

  function fileTile(item) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'file';
    tile.setAttribute('aria-selected', String(item === selected));
    tile.innerHTML = `${artFor(item)}<span class="file__name"></span><span class="file__type"></span>`;
    tile.querySelector('.file__name').textContent = item.name;
    tile.querySelector('.file__type').textContent = item.type;
    tile.addEventListener('click', () => {
      selected = item;
      paint();
    });
    tile.addEventListener('dblclick', () => restore(item));
    tile.addEventListener('contextmenu', (event) => showItemMenu(item, event));
    const row = document.createElement('li');
    row.append(tile);
    return row;
  }

  function paintDesktopIcons() {
    const icon = removable().length ? FULL_ICON : EMPTY_ICON;
    for (const use of document.querySelectorAll('[data-recycle-icon] use')) use.setAttribute('href', icon);
  }

  function describe(item) {
    return [item.name, item.type].filter(Boolean).join('  ·  ');
  }

  function paint() {
    if (!items.includes(selected)) selected = null;
    $list.replaceChildren(...items.map(fileTile));
    $details.textContent = selected ? describe(selected) : `${items.length} item${items.length === 1 ? '' : 's'}`;
    $empty.disabled = !removable().length;
    $restore.textContent = selected ? 'Restore this item' : 'Restore all items';
    paintDesktopIcons();
  }

  function restore(item) {
    if (item.permanent) return showPicture(item);
    items.splice(items.indexOf(item), 1);
    item.restore();
    paint();
  }

  function deleteForGood(item) {
    items.splice(items.indexOf(item), 1);
    paint();
  }

  function showItemMenu(item, event) {
    event.preventDefault();
    selected = item;
    paint();
    showMenu(
      [
        { label: item.permanent ? 'Open' : 'Restore', bold: true, action: () => restore(item) },
        '-',
        { label: 'Delete', disabled: !!item.permanent, action: () => deleteForGood(item) },
      ],
      { x: event.clientX, y: event.clientY },
    );
  }

  function restoreSelectedOrAll() {
    if (selected) return restore(selected);
    removable().forEach(restore);
  }

  function empty() {
    items.splice(0, items.length, ...items.filter((item) => item.permanent));
    paint();
  }

  function confirmEmpty() {
    const count = removable().length;
    dialogs.msgbox({
      title: 'Delete Multiple Items',
      icon: 'ic-recycle-full',
      html: `<p>Are you sure you want to permanently delete ${count === 1 ? 'this item' : `these ${count} items`}?</p><p class="fine">They come back when the page reloads.</p>`,
      buttons: [{ label: 'Yes', action: empty }, { label: 'No' }],
    });
  }

  function moveIn(item) {
    item.remove();
    items.push(item);
    paint();
  }

  function discard(item, { confirm = true } = {}) {
    if (!confirm) return moveIn(item);
    dialogs.msgbox({
      title: 'Delete File',
      icon: 'ic-recycle-full',
      html: `<p>Are you sure you want to move '${esc(item.name)}' to the Recycle Bin?</p>`,
      buttons: [{ label: 'Yes', action: () => moveIn(item) }, { label: 'No' }],
    });
  }

  $empty.addEventListener('click', confirmEmpty);
  $restore.addEventListener('click', restoreSelectedOrAll);
  paint();

  return {
    discard,
    empty: confirmEmpty,
    isEmpty: () => !removable().length,
    canUndo: () => removable().length > 0,
    undo: () => restore(removable().at(-1)),
  };
}
