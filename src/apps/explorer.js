import { bindMenuButton, showMenu } from '../desktop/menu.js';

export function initExplorer({ close, recycleBin }) {
  const $ = (id) => document.getElementById(id);
  const $ex = $('explorer');
  const $files = $('files');
  const $previews = $('previews');
  const $details = $('details');
  const $open = $('cmd-open');
  const $play = $('cmd-play');
  const $crumb = $('crumb');
  const $search = $('file-search');
  const $back = $('ex-back');
  const $forward = $('ex-forward');
  let selected = null;
  let view = 'tiles';
  const panes = { details: true, preview: true, nav: true };
  const history = ['projects'];
  let at = 0;

  function select(id) {
    const files = [...$files.querySelectorAll('li:not(.is-deleted) > .file')];
    const file = files.find((f) => f.dataset.item === id) || files[0];
    selected = file?.dataset.item ?? null;
    for (const f of files) f.setAttribute('aria-selected', String(f === file));
    for (const a of $previews.children) a.classList.toggle('is-shown', a.dataset.item === selected);
    if (!file) {
      $details.replaceChildren();
      return;
    }

    $open.href = file.dataset.url || '#';
    $open.hidden = !file.dataset.url;
    $play.hidden = !file.dataset.play;
    if (file.dataset.play) {
      $play.href = file.dataset.play;
      $play.textContent = file.dataset.playLabel;
      $play.dataset.browse = file.dataset.playName;
    }

    const shown = $previews.querySelector('.is-shown');
    const facts = [...(shown?.querySelectorAll('.props .bit') || [])]
      .slice(0, 4)
      .map((bit) => `${bit.children[0].textContent}: ${bit.children[1].textContent}`);
    const art = file.querySelector('svg').cloneNode(true);
    const text = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = file.querySelector('.file__name').textContent;
    const meta = document.createElement('span');
    meta.textContent = [file.querySelector('.file__type').textContent, ...facts].join('   ·   ');
    text.append(name, meta);
    $details.replaceChildren(art, text);
  }

  function recycle(file) {
    const row = file.parentElement;
    recycleBin.discard({
      name: file.querySelector('.file__name').textContent,
      icon: file.querySelector('use').getAttribute('href').slice(1),
      type: file.querySelector('.file__type').textContent,
      remove() {
        row.classList.add('is-deleted');
        select(null);
      },
      restore() {
        row.classList.remove('is-deleted');
        select(file.dataset.item);
      },
    });
  }

  function launch(file) {
    select(file.dataset.item);
    if (file.dataset.play) $play.click();
    else if (file.dataset.url) window.open(file.dataset.url, '_blank', 'noopener');
  }

  $files.addEventListener('click', (e) => {
    const file = e.target.closest('.file');
    if (file) select(file.dataset.item);
  });
  $files.addEventListener('dblclick', (e) => {
    const file = e.target.closest('.file');
    if (file) launch(file);
  });
  $files.addEventListener('keydown', (e) => {
    const file = e.target.closest('.file');
    if (!file) return;
    if (e.key === 'Enter') launch(file);
    else if (e.key === 'Delete') recycle(file);
  });
  $files.addEventListener('contextmenu', (e) => {
    const file = e.target.closest('.file');
    if (!file) return;
    e.preventDefault();
    select(file.dataset.item);
    showMenu(
      [
        { label: file.dataset.play ? 'Run' : 'Open', bold: true, action: () => launch(file) },
        { label: 'Open in New Tab', disabled: !file.dataset.url, action: () => window.open(file.dataset.url, '_blank', 'noopener') },
        '-',
        { label: 'Copy Address', disabled: !file.dataset.url, action: () => navigator.clipboard?.writeText(file.dataset.url) },
        '-',
        { label: 'Delete', key: 'Del', action: () => recycle(file) },
      ],
      { x: e.clientX, y: e.clientY },
    );
  });

  function show(name) {
    $ex.dataset.folder = name;
    for (const b of $ex.querySelectorAll('[data-folder-link]')) {
      if (b.dataset.folderLink === name) {
        b.setAttribute('aria-current', 'true');
        $crumb.textContent = b.textContent.trim();
      } else b.removeAttribute('aria-current');
    }
    $back.disabled = at === 0;
    $forward.disabled = at === history.length - 1;
  }
  function go(name) {
    if (history[at] === name) return;
    history.length = at + 1;
    history.push(name);
    at++;
    show(name);
  }
  $ex.addEventListener('click', (e) => {
    const link = e.target.closest('[data-folder-link]');
    if (link) go(link.dataset.folderLink);
  });
  $back.addEventListener('click', () => show(history[--at]));
  $forward.addEventListener('click', () => show(history[++at]));

  const setView = (v) => () => {
    view = v;
    $ex.classList.toggle('is-list', v === 'details');
    $ex.classList.toggle('is-large', v === 'large');
  };
  bindMenuButton($('cmd-views'), () => [
    { label: 'Large Icons', checked: view === 'large', action: setView('large') },
    { label: 'Tiles', checked: view === 'tiles', action: setView('tiles') },
    { label: 'Details', checked: view === 'details', action: setView('details') },
  ]);
  const togglePane = (key) => () => {
    panes[key] = !panes[key];
    $ex.classList.toggle(`no-${key}`, !panes[key]);
  };
  bindMenuButton($('cmd-organize'), () => [
    { label: 'Details Pane', checked: panes.details, action: togglePane('details') },
    { label: 'Preview Pane', checked: panes.preview, action: togglePane('preview') },
    { label: 'Navigation Pane', checked: panes.nav, action: togglePane('nav') },
    '-',
    { label: 'Close', action: close },
  ]);

  $search.addEventListener('input', () => {
    const q = $search.value.trim().toLowerCase();
    for (const row of $ex.querySelectorAll('.filelist > li, .prs > li')) row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });

  select(null);
  show('projects');
  return {
    refresh() {
      if ($ex.dataset.folder === 'elsewhere' && $ex.querySelector('[data-folder-link="elsewhere"]').hidden) {
        history.length = 1;
        at = 0;
        show('projects');
      }
      select(selected);
    },
  };
}
