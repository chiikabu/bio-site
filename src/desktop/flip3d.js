const EXIT_TRANSITION_MS = 420;
const FRONT_Z_INDEX = 800;
const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'Tab'];
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp'];

export function createFlip3D({ root, windowsFrontToBack, windowOf, settle, focus }) {
  let stack = null;

  function layOut() {
    stack.forEach((win, index) => {
      win.el.style.setProperty('--fi', index);
      win.el.style.zIndex = FRONT_Z_INDEX - index;
    });
  }

  function enter() {
    const open = windowsFrontToBack();
    if (open.length < 2) return;
    for (const win of open) {
      settle(win.el);
      win.depthBeforeFlip = win.el.style.zIndex;
    }
    stack = open;
    layOut();
    root.classList.add('flip');
  }

  function exit(picked) {
    if (!stack) return;
    for (const win of stack) {
      win.el.style.zIndex = win.depthBeforeFlip;
      win.el.style.removeProperty('--fi');
    }
    stack = null;
    root.classList.remove('flip');
    root.classList.add('flip-out');
    setTimeout(() => root.classList.remove('flip-out'), EXIT_TRANSITION_MS);
    if (picked) focus(picked);
  }

  function cycle(direction) {
    if (direction > 0) stack.push(stack.shift());
    else stack.unshift(stack.pop());
    layOut();
  }

  document.addEventListener(
    'wheel',
    (event) => {
      if (stack) cycle(event.deltaY > 0 ? 1 : -1);
    },
    { passive: true },
  );

  document.addEventListener(
    'click',
    (event) => {
      if (!stack || event.target.closest('#flip')) return;
      event.preventDefault();
      event.stopPropagation();
      exit(windowOf(event.target) || stack[0]);
    },
    true,
  );

  document.addEventListener('keydown', (event) => {
    if (!stack) return;
    if (event.key === 'Escape') exit();
    else if (event.key === 'Enter') exit(stack[0]);
    else if (NEXT_KEYS.includes(event.key)) cycle(1);
    else if (PREVIOUS_KEYS.includes(event.key)) cycle(-1);
    else return;
    event.preventDefault();
  });

  return {
    isActive: () => !!stack,
    cancel: () => exit(),
    toggle: () => (stack ? exit(stack[0]) : enter()),
  };
}
