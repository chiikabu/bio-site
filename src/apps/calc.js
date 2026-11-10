import { bindMenubar } from '../desktop/menu.js';

const MAX_DIGITS = 16;
const KEYBOARD = {
  Enter: '=',
  '=': '=',
  Backspace: 'back',
  Escape: 'clear',
  Delete: 'clear-entry',
  '+': '+',
  '-': '-',
  '*': '*',
  '/': '/',
  '%': 'percent',
  '.': '.',
  ',': '.',
};
const OPERATIONS = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
};

function divisionError(dividend) {
  return dividend === 0 ? 'Result of function is undefined.' : 'Cannot divide by zero.';
}

function toDisplay(value) {
  if (!Number.isFinite(value)) return 'Invalid input for function.';
  return String(Number(value.toPrecision(15)));
}

function withDigitGroups(text) {
  const [whole, fraction] = text.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

export function initCalculator({ wm, dialogs }) {
  const $display = document.getElementById('calc-display');
  const $memory = document.getElementById('calc-memory');
  const $keys = document.getElementById('calc-keys');
  const state = { entry: '0', stored: null, operator: null, startsNewEntry: true, memory: 0, error: '' };
  let digitGrouping = false;

  function paint() {
    const text = state.error || state.entry;
    $display.textContent = digitGrouping && !state.error ? withDigitGroups(text) : text;
    $memory.textContent = state.memory ? 'M' : '';
  }

  function reset() {
    Object.assign(state, { entry: '0', stored: null, operator: null, startsNewEntry: true, error: '' });
  }

  function typeDigit(digit) {
    if (state.startsNewEntry) state.entry = '0';
    state.startsNewEntry = false;
    if (state.entry.replace(/[-.]/g, '').length >= MAX_DIGITS) return;
    state.entry = state.entry === '0' ? digit : state.entry + digit;
  }

  function typeDecimalPoint() {
    if (state.startsNewEntry) state.entry = '0';
    state.startsNewEntry = false;
    if (!state.entry.includes('.')) state.entry += '.';
  }

  function eraseLastDigit() {
    if (state.startsNewEntry) return;
    state.entry = state.entry.length > 1 && state.entry !== '-0' ? state.entry.slice(0, -1) : '0';
    if (state.entry === '-') state.entry = '0';
  }

  function applyPendingOperator() {
    const current = Number(state.entry);
    if (state.operator === null || state.stored === null) return current;
    if (state.operator === '/' && current === 0) {
      state.error = divisionError(state.stored);
      return null;
    }
    return OPERATIONS[state.operator](state.stored, current);
  }

  function chooseOperator(operator) {
    if (!state.startsNewEntry || state.stored === null) {
      const result = applyPendingOperator();
      if (result === null) return;
      state.stored = result;
      state.entry = toDisplay(result);
    }
    state.operator = operator;
    state.startsNewEntry = true;
  }

  function showResult() {
    const result = applyPendingOperator();
    if (result === null) return;
    state.entry = toDisplay(result);
    state.stored = null;
    state.operator = null;
    state.startsNewEntry = true;
  }

  function replaceEntry(value) {
    state.entry = toDisplay(value);
    state.startsNewEntry = true;
  }

  const actions = {
    '.': typeDecimalPoint,
    '=': showResult,
    back: eraseLastDigit,
    clear: reset,
    'clear-entry': () => Object.assign(state, { entry: '0', startsNewEntry: true }),
    negate: () => (state.entry = toDisplay(-Number(state.entry))),
    sqrt: () => (Number(state.entry) < 0 ? (state.error = 'Invalid input for function.') : replaceEntry(Math.sqrt(Number(state.entry)))),
    reciprocal: () => (Number(state.entry) === 0 ? (state.error = 'Cannot divide by zero.') : replaceEntry(1 / Number(state.entry))),
    percent: () => replaceEntry(((state.stored ?? 0) * Number(state.entry)) / 100),
    'memory-clear': () => (state.memory = 0),
    'memory-recall': () => replaceEntry(state.memory),
    'memory-store': () => (state.memory = Number(state.entry)),
    'memory-add': () => (state.memory += Number(state.entry)),
  };

  function press(key) {
    if (state.error && key !== 'clear') reset();
    if (/^\d$/.test(key)) typeDigit(key);
    else if (key in OPERATIONS) chooseOperator(key);
    else actions[key]?.();
    paint();
  }

  function flashKey(key) {
    const button = $keys.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (!button) return;
    button.classList.add('is-pressed');
    setTimeout(() => button.classList.remove('is-pressed'), 110);
  }

  async function pasteNumber() {
    const text = (await navigator.clipboard?.readText().catch(() => '')) || '';
    const number = Number(text.replace(/,/g, '').trim());
    if (text.trim() && Number.isFinite(number)) replaceEntry(number);
    paint();
  }

  $keys.addEventListener('click', (event) => {
    const button = event.target.closest('[data-key]');
    if (button) press(button.dataset.key);
  });

  document.addEventListener('keydown', (event) => {
    if (!wm.isActive('calc') || event.ctrlKey || event.metaKey || event.target.closest?.('input, textarea')) return;
    const key = /^\d$/.test(event.key) ? event.key : KEYBOARD[event.key];
    if (!key) return;
    event.preventDefault();
    flashKey(key);
    press(key);
  });

  bindMenubar(document.querySelector('[data-menubar="calc"]'), {
    edit: () => [
      { label: 'Copy', key: 'Ctrl+C', action: () => navigator.clipboard?.writeText($display.textContent) },
      { label: 'Paste', key: 'Ctrl+V', action: pasteNumber },
    ],
    view: () => [
      { label: 'Standard', checked: true },
      { label: 'Scientific', disabled: true },
      '-',
      { label: 'Digit grouping', checked: digitGrouping, action: () => ((digitGrouping = !digitGrouping), paint()) },
    ],
    help: () => [{ label: 'About Calculator', action: () => dialogs.about('Calculator', 'ic-calc') }],
  });

  paint();
}
