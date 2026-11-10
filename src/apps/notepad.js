import { bindMenubar } from '../desktop/menu.js';

const LINE_BREAK = '\r\n';

export function initNotepad({ wm, dialogs }) {
  const $app = document.getElementById('notepad');
  const $text = document.getElementById('log');
  const $statusBar = document.getElementById('notepad-status');
  let wordWrap = true;
  let statusBarWanted = false;

  function postAsText(post) {
    const date = post.querySelector('time').textContent;
    const paragraphs = [...post.querySelectorAll('p')].map((paragraph) => paragraph.innerText);
    return `[${date}]${LINE_BREAK}${paragraphs.join(LINE_BREAK + LINE_BREAK)}`;
  }

  function saveAsTextFile() {
    const text = [...$text.querySelectorAll('li')].map(postAsText).join(LINE_BREAK + LINE_BREAK);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = 'log.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function selectAll() {
    const range = document.createRange();
    range.selectNodeContents($text);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function hasSelectedText() {
    const selection = getSelection();
    return !selection.isCollapsed && $text.contains(selection.anchorNode);
  }

  function toggleWordWrap() {
    wordWrap = !wordWrap;
    $app.classList.toggle('no-wrap', !wordWrap);
    $statusBar.hidden = wordWrap || !statusBarWanted;
  }

  function toggleStatusBar() {
    statusBarWanted = !statusBarWanted;
    $statusBar.hidden = !statusBarWanted;
  }

  bindMenubar(document.querySelector('[data-menubar="notepad"]'), {
    file: () => [
      { label: 'New', key: 'Ctrl+N', disabled: true },
      { label: 'Open...', key: 'Ctrl+O', disabled: true },
      { label: 'Save', key: 'Ctrl+S', disabled: true },
      { label: 'Save As...', action: saveAsTextFile },
      '-',
      { label: 'Page Setup...', disabled: true },
      { label: 'Print...', key: 'Ctrl+P', action: () => window.print() },
      '-',
      { label: 'Exit', action: () => wm.close('log') },
    ],
    edit: () => [
      { label: 'Undo', key: 'Ctrl+Z', disabled: true },
      '-',
      { label: 'Cut', key: 'Ctrl+X', disabled: true },
      { label: 'Copy', key: 'Ctrl+C', disabled: !hasSelectedText(), action: () => navigator.clipboard?.writeText(String(getSelection())) },
      { label: 'Paste', key: 'Ctrl+V', disabled: true },
      { label: 'Delete', key: 'Del', disabled: true },
      '-',
      { label: 'Select All', key: 'Ctrl+A', action: selectAll },
      { label: 'Time/Date', key: 'F5', disabled: true },
    ],
    format: () => [
      { label: 'Word Wrap', checked: wordWrap, action: toggleWordWrap },
      { label: 'Font...', disabled: true },
    ],
    view: () => [{ label: 'Status Bar', checked: statusBarWanted && !wordWrap, disabled: wordWrap, action: toggleStatusBar }],
    help: () => [{ label: 'View Help', disabled: true }, '-', { label: 'About Notepad', action: () => dialogs.about('Notepad', 'ic-notepad') }],
  });

  $text.addEventListener('keydown', (event) => {
    const isSelectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a';
    if (!isSelectAll) return;
    event.preventDefault();
    selectAll();
  });
}
