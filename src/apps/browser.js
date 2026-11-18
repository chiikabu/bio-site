import { showMenu } from '../desktop/menu.js';

const ADDRESS_KEYS = ['F6', 'alt+d', 'ctrl+l'];
const COPIED_MS = 1800;

export function initBrowser({ open, isActive }) {
  const $win = document.getElementById('win-browser');
  const $frame = document.getElementById('browser-frame');
  const $title = document.getElementById('t-browser');
  const $tab = document.getElementById('browser-tab');
  const $url = document.getElementById('browser-url');
  const $out = document.getElementById('browser-out');
  const $status = document.getElementById('browser-status');
  const $progress = document.getElementById('browser-progress');
  let statusTimer = 0;

  function browse(url, name) {
    const host = new URL(url).host;
    $title.textContent = `${name} - Internet Explorer`;
    $tab.textContent = name;
    $url.value = url;
    $out.href = url;
    $frame.title = name;
    if ($frame.dataset.url !== url) {
      $status.textContent = `Waiting for ${host}…`;
      $progress.hidden = false;
      $frame.dataset.url = url;
      $frame.src = url;
    }
    open('browser');
  }

  function selectAddress() {
    $url.focus({ preventScroll: true });
    $url.select();
  }

  function flashStatus(text) {
    const before = $status.textContent;
    clearTimeout(statusTimer);
    $status.textContent = text;
    statusTimer = setTimeout(() => {
      if ($status.textContent === text) $status.textContent = before;
    }, COPIED_MS);
  }

  async function copyAddress() {
    if (!$url.value) return;
    selectAddress();
    const copied = await navigator.clipboard?.writeText($url.value).then(
      () => true,
      () => false,
    );
    flashStatus(copied || document.execCommand('copy') ? 'Address copied' : 'Press Ctrl+C to copy the address');
  }

  function showAddressMenu(event) {
    event.preventDefault();
    selectAddress();
    showMenu(
      [
        { label: 'Copy', key: 'Ctrl+C', disabled: !$url.value, action: copyAddress },
        { label: 'Select All', key: 'Ctrl+A', disabled: !$url.value, action: selectAddress },
        '-',
        { label: 'Open in New Tab', disabled: !$url.value, action: () => window.open($url.value, '_blank', 'noopener') },
      ],
      { x: event.clientX, y: event.clientY },
    );
  }

  function onKeyDown(event) {
    if (!isActive()) return;
    const combo = [event.altKey && 'alt', (event.ctrlKey || event.metaKey) && 'ctrl', event.key.length === 1 ? event.key.toLowerCase() : event.key].filter(Boolean).join('+');
    if (!ADDRESS_KEYS.includes(combo)) return;
    event.preventDefault();
    selectAddress();
  }

  $url.addEventListener('pointerdown', (event) => {
    if (document.activeElement === $url || event.button !== 0) return;
    event.preventDefault();
    selectAddress();
  });
  $url.addEventListener('contextmenu', showAddressMenu);
  document.addEventListener('keydown', onKeyDown);

  document.getElementById('browser-refresh').addEventListener('click', () => {
    if (!$frame.dataset.url) return;
    $status.textContent = `Waiting for ${new URL($frame.dataset.url).host}…`;
    $progress.hidden = false;
    $frame.src = $frame.dataset.url;
  });

  $frame.addEventListener('load', () => {
    if (!$frame.dataset.url) return;
    $status.textContent = 'Done';
    $progress.hidden = true;
  });

  $win.addEventListener('wm:state', (e) => {
    if (e.detail !== 'closed') return;
    delete $frame.dataset.url;
    $frame.src = 'about:blank';
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-browse]');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    browse(a.href, a.dataset.browse || a.textContent.trim());
  });
}
