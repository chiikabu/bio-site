export function initBrowser({ open }) {
  const $win = document.getElementById('win-browser');
  const $frame = document.getElementById('browser-frame');
  const $title = document.getElementById('t-browser');
  const $tab = document.getElementById('browser-tab');
  const $url = document.getElementById('browser-url');
  const $out = document.getElementById('browser-out');
  const $status = document.getElementById('browser-status');
  const $progress = document.getElementById('browser-progress');

  function browse(url, name) {
    const host = new URL(url).host;
    $title.textContent = `${name} - Internet Explorer`;
    $tab.textContent = name;
    $url.textContent = url;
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
