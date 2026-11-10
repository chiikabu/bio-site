import { bindMenubar } from '../desktop/menu.js';

const OWN_WINDOW = 'activity';
const iconMarkup = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;

export function initTaskManager({ wm, dialogs }) {
  const $ = (id) => document.getElementById(id);
  const $list = $('tm-list');
  const $endTask = $('tm-end');
  const $switchTo = $('tm-switch');
  const tabs = [$('tm-tab-apps'), $('tm-tab-perf'), $('tm-tab-act')];
  let selectedTask = null;
  let minimizeOnUse = true;

  function showTab(tab) {
    for (const other of tabs) {
      const isSelected = other === tab;
      other.setAttribute('aria-selected', String(isSelected));
      other.tabIndex = isSelected ? 0 : -1;
      $(other.getAttribute('aria-controls')).hidden = !isSelected;
    }
  }

  function moveBetweenTabs(tab, event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const step = event.key === 'ArrowRight' ? 1 : tabs.length - 1;
    const next = tabs[(tabs.indexOf(tab) + step) % tabs.length];
    next.focus();
    showTab(next);
  }

  function taskRow(task) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'listview__row';
    row.dataset.name = task.name;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(task.name === selectedTask));
    row.innerHTML = `${iconMarkup(task.icon)}<span></span><span>Running</span>`;
    row.children[1].textContent = task.title;
    return row;
  }

  function paintTasks() {
    const tasks = wm.list();
    if (!tasks.some((task) => task.name === selectedTask)) selectedTask = null;
    const header = document.createElement('div');
    header.className = 'listview__head';
    header.innerHTML = '<span>Task</span><span>Status</span>';
    $list.replaceChildren(header, ...tasks.map(taskRow));
    $endTask.disabled = $switchTo.disabled = !selectedTask;
    $('tm-procs').textContent = `Processes: ${tasks.length}`;
  }

  function switchToSelectedTask() {
    if (!selectedTask) return;
    const target = selectedTask;
    if (minimizeOnUse && target !== OWN_WINDOW) wm.minimize(OWN_WINDOW);
    wm.open(target);
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => showTab(tab));
    tab.addEventListener('keydown', (event) => moveBetweenTabs(tab, event));
  }
  $list.addEventListener('click', (event) => {
    selectedTask = event.target.closest('[data-name]')?.dataset.name ?? null;
    paintTasks();
  });
  $list.addEventListener('dblclick', switchToSelectedTask);
  $switchTo.addEventListener('click', switchToSelectedTask);
  $endTask.addEventListener('click', () => selectedTask && wm.close(selectedTask));
  $('tm-new').addEventListener('click', () => wm.open('run'));
  document.addEventListener('wm:change', paintTasks);

  bindMenubar(document.querySelector('[data-menubar="taskmgr"]'), {
    file: () => [{ label: 'New Task (Run...)', action: () => wm.open('run') }, '-', { label: 'Exit Task Manager', action: () => wm.close(OWN_WINDOW) }],
    options: () => [
      { label: 'Always On Top', checked: wm.isOnTop(OWN_WINDOW), action: () => wm.setOnTop(OWN_WINDOW, !wm.isOnTop(OWN_WINDOW)) },
      { label: 'Minimize On Use', checked: minimizeOnUse, action: () => (minimizeOnUse = !minimizeOnUse) },
      { label: 'Hide When Minimized', disabled: true },
    ],
    view: () => [
      { label: 'Refresh Now', key: 'F5', action: paintTasks },
      { label: 'Update Speed', disabled: true },
    ],
    help: () => [
      { label: 'Task Manager Help Topics', disabled: true },
      '-',
      { label: 'About Task Manager', action: () => dialogs.about('Windows Task Manager', 'ic-taskmgr') },
    ],
  });

  paintTasks();
}
