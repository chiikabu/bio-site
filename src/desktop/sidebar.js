import { showMenu } from './menu.js';

export function initSidebar() {
  const $sidebar = document.querySelector('.sidebar');
  const gadgets = [...$sidebar.querySelectorAll('[data-gadget]')];

  const closeGadget = (gadget) => gadget.classList.add('is-closed');
  const reopenGadget = (gadget) => gadget.classList.remove('is-closed');
  const closedGadgets = () => gadgets.filter((gadget) => gadget.classList.contains('is-closed') && !gadget.hidden);

  function addCloseButton(gadget) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gadget__close';
    button.title = 'Close';
    button.textContent = '×';
    button.setAttribute('aria-label', `Close ${gadget.dataset.gadget}`);
    button.addEventListener('click', () => closeGadget(gadget));
    gadget.append(button);
  }

  function reopenItems(prefix = '') {
    const closed = closedGadgets();
    if (!closed.length) return [{ label: 'All gadgets are on the Sidebar', disabled: true }];
    return closed.map((gadget) => ({ label: `${prefix}${gadget.dataset.gadget}`, action: () => reopenGadget(gadget) }));
  }

  function showGadgetList(button) {
    const box = button.getBoundingClientRect();
    showMenu(reopenItems(), { x: box.left, y: box.bottom + 2, right: box.right });
  }

  function showContextMenu(event) {
    event.preventDefault();
    const gadget = event.target.closest('[data-gadget]');
    const closeThisGadget = gadget ? [{ label: `Close ${gadget.dataset.gadget}`, action: () => closeGadget(gadget) }, '-'] : [];
    showMenu(
      [...closeThisGadget, ...reopenItems('Add '), '-', { label: 'Close Sidebar', action: () => $sidebar.classList.add('is-closed') }],
      { x: event.clientX, y: event.clientY, right: event.clientX },
    );
  }

  gadgets.forEach(addCloseButton);
  document.getElementById('sidebar-add').addEventListener('click', (event) => showGadgetList(event.currentTarget));
  $sidebar.addEventListener('contextmenu', showContextMenu);

  return {
    isClosed: () => $sidebar.classList.contains('is-closed'),
    show: () => $sidebar.classList.remove('is-closed'),
  };
}
