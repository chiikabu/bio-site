const KEY = 'chiikabu:glass';

export function initGlass() {
  const root = document.documentElement;
  const $swatches = document.getElementById('swatches');
  const $clear = document.getElementById('glass-clear');
  const $alpha = document.getElementById('glass-alpha');
  const state = {
    color: root.dataset.glass || 'default',
    clear: !root.dataset.opaque,
    alpha: Number(root.style.getPropertyValue('--glass-a')) || 0.34,
  };

  function paint() {
    if (state.color === 'default') delete root.dataset.glass;
    else root.dataset.glass = state.color;
    if (state.clear) delete root.dataset.opaque;
    else root.dataset.opaque = '1';
    root.style.setProperty('--glass-a', state.alpha);
    for (const b of $swatches.children) b.setAttribute('aria-checked', String(b.dataset.glass === state.color));
    $clear.checked = state.clear;
    $alpha.value = Math.round(state.alpha * 100);
    $alpha.disabled = !state.clear;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
  }

  $swatches.addEventListener('click', (e) => {
    const b = e.target.closest('[data-glass]');
    if (!b) return;
    state.color = b.dataset.glass;
    paint();
    save();
  });
  $clear.addEventListener('change', () => {
    state.clear = $clear.checked;
    paint();
    save();
  });
  $alpha.addEventListener('input', () => {
    state.alpha = Number($alpha.value) / 100;
    paint();
    save();
  });

  paint();
}
