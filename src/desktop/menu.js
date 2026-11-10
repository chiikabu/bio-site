let current = null;

export function closeMenu() {
  if (!current) return;
  const { el, onClose } = current;
  current = null;
  el.remove();
  onClose?.();
}

export function showMenu(items, at, { onClose, minWidth } = {}) {
  closeMenu();
  const el = document.createElement('ul');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  if (minWidth) el.style.minWidth = `${minWidth}px`;

  for (const item of items) {
    const li = document.createElement('li');
    if (item === '-') {
      li.className = 'menu__sep';
      li.setAttribute('role', 'separator');
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', item.checked === undefined ? 'menuitem' : 'menuitemcheckbox');
      if (item.checked !== undefined) b.setAttribute('aria-checked', String(!!item.checked));
      if (item.bold) b.classList.add('is-default');
      b.disabled = !!item.disabled;
      const label = document.createElement('span');
      label.textContent = item.label;
      b.append(label);
      if (item.key) {
        const key = document.createElement('kbd');
        key.textContent = item.key;
        b.append(key);
      }
      b.addEventListener('click', () => {
        closeMenu();
        item.action?.();
      });
      li.append(b);
    }
    el.append(li);
  }

  document.body.append(el);
  const { offsetWidth: w, offsetHeight: h } = el;
  const x = at.x + w > innerWidth - 2 ? Math.max(2, (at.right ?? at.x) - w) : at.x;
  const y = at.y + h > innerHeight - 32 ? Math.max(2, (at.top ?? at.y) - h) : at.y;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  current = { el, onClose };
  return el;
}

document.addEventListener(
  'pointerdown',
  (e) => {
    if (current && !e.target.closest('.menu, [data-menu], .has-menu')) closeMenu();
  },
  true,
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});
window.addEventListener('blur', closeMenu);

export function bindMenubar(bar, menus) {
  let active = null;

  function open(button) {
    if (active === button) {
      closeMenu();
      return;
    }
    const r = button.getBoundingClientRect();
    showMenu(menus[button.dataset.menu]?.() || [], { x: r.left, y: r.bottom, top: r.top }, {
      onClose: () => {
        button.classList.remove('is-open');
        if (active === button) active = null;
      },
    });
    button.classList.add('is-open');
    active = button;
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-menu]');
    if (b) open(b);
  });
  bar.addEventListener('pointerover', (e) => {
    const b = e.target.closest('[data-menu]');
    if (b && active && b !== active) open(b);
  });
}

export function bindMenuButton(button, items) {
  button.classList.add('has-menu');
  button.addEventListener('click', () => {
    if (button.classList.contains('is-open')) return closeMenu();
    const r = button.getBoundingClientRect();
    showMenu(items(), { x: r.left, y: r.bottom, top: r.top }, { onClose: () => button.classList.remove('is-open') });
    button.classList.add('is-open');
  });
}
