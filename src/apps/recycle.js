const EMPTY_ICON = '#ic-recycle';
const FULL_ICON = '#ic-recycle-full';
const TURNIP = { name: 'kabu the turnip', icon: 'ic-turnip', type: 'Turnip', permanent: true };

const iconMarkup = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;

export function initRecycleBin({ dialogs }) {
  const $ = (id) => document.getElementById(id);
  const $list = $('recycle-files');
  const $details = $('recycle-details');
  const $empty = $('recycle-empty');
  const $restore = $('recycle-restore');
  const items = [TURNIP];
  let selected = null;

  const removable = () => items.filter((item) => !item.permanent);

  function refuse(text) {
    dialogs.msgbox({ title: 'Recycle Bin', icon: 'ic-error', html: `<p>${text}</p>` });
  }

  function fileTile(item) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'file';
    tile.setAttribute('aria-selected', String(item === selected));
    tile.innerHTML = `${iconMarkup(item.icon)}<span class="file__name"></span><span class="file__type"></span>`;
    tile.querySelector('.file__name').textContent = item.name;
    tile.querySelector('.file__type').textContent = item.type;
    tile.addEventListener('click', () => {
      selected = item;
      paint();
    });
    tile.addEventListener('dblclick', () => restore(item));
    const row = document.createElement('li');
    row.append(tile);
    return row;
  }

  function paintDesktopIcons() {
    const icon = removable().length ? FULL_ICON : EMPTY_ICON;
    for (const use of document.querySelectorAll('[data-recycle-icon] use')) use.setAttribute('href', icon);
  }

  function paint() {
    if (!items.includes(selected)) selected = null;
    $list.replaceChildren(...items.map(fileTile));
    $details.textContent = selected ? `${selected.name}  ·  ${selected.type}` : `${items.length} item${items.length === 1 ? '' : 's'}`;
    $empty.disabled = !removable().length;
    $restore.textContent = selected ? 'Restore this item' : 'Restore all items';
    paintDesktopIcons();
  }

  function restore(item) {
    if (item.permanent) return refuse(`${item.name} can't be restored. It was removed in bef893d.`);
    items.splice(items.indexOf(item), 1);
    item.restore();
    paint();
  }

  function restoreSelectedOrAll() {
    if (selected) return restore(selected);
    removable().forEach(restore);
  }

  function empty() {
    items.splice(0, items.length, ...items.filter((item) => item.permanent));
    paint();
    refuse(`Cannot delete ${TURNIP.name}: it is being used by another person or program.`);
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

  $empty.addEventListener('click', confirmEmpty);
  $restore.addEventListener('click', restoreSelectedOrAll);
  paint();

  return {
    empty: confirmEmpty,
    isEmpty: () => !removable().length,
    canUndo: () => removable().length > 0,
    undo: () => restore(removable().at(-1)),
    add(item) {
      items.push(item);
      paint();
    },
  };
}
