import { bindMenubar } from '../desktop/menu.js';

const BEST_TIMES_KEY = 'chiikabu:mines';
const MAX_SECONDS = 999;
const LEVELS = {
  Beginner: { columns: 9, rows: 9, mines: 10 },
  Intermediate: { columns: 16, rows: 16, mines: 40 },
  Advanced: { columns: 30, rows: 16, mines: 99 },
};

function loadBestTimes() {
  try {
    return JSON.parse(localStorage.getItem(BEST_TIMES_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveBestTimes(times) {
  try {
    localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(times));
  } catch {
    return;
  }
}

export function initMines({ wm, dialogs }) {
  const $grid = document.getElementById('mines-grid');
  const $minesLeft = document.getElementById('mines-left');
  const $seconds = document.getElementById('mines-time');
  let levelName = 'Beginner';
  let level = LEVELS[levelName];
  let cells = [];
  let status = 'ready';
  let seconds = 0;
  let timer = 0;

  const indexOf = (column, row) => row * level.columns + column;
  const flagsPlaced = () => cells.filter((cell) => cell.flagged).length;

  function neighborsOf(index) {
    const column = index % level.columns;
    const row = Math.floor(index / level.columns);
    const result = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = column + dx;
        const y = row + dy;
        const isSelf = dx === 0 && dy === 0;
        if (!isSelf && x >= 0 && y >= 0 && x < level.columns && y < level.rows) result.push(indexOf(x, y));
      }
    }
    return result;
  }

  function placeMinesAwayFrom(safeIndex) {
    const safeZone = new Set([safeIndex, ...neighborsOf(safeIndex)]);
    const candidates = cells.map((_, index) => index).filter((index) => !safeZone.has(index));
    for (let placed = 0; placed < level.mines; placed++) {
      const pick = Math.floor(Math.random() * candidates.length);
      cells[candidates.splice(pick, 1)[0]].mine = true;
    }
    cells.forEach((cell, index) => (cell.nearby = neighborsOf(index).filter((neighbor) => cells[neighbor].mine).length));
  }

  function paintCell(cell) {
    const button = cell.button;
    button.className = 'mines__cell';
    button.textContent = '';
    delete button.dataset.nearby;
    if (cell.flagged && !cell.revealed) button.classList.add(status === 'lost' && !cell.mine ? 'is-wrong' : 'is-flagged');
    if (!cell.revealed) return;
    button.classList.add('is-open');
    if (cell.mine) button.classList.add(cell.exploded ? 'is-exploded' : 'is-mine');
    else if (cell.nearby) {
      button.textContent = cell.nearby;
      button.dataset.nearby = cell.nearby;
    }
  }

  function paintCounters() {
    $minesLeft.textContent = String(level.mines - flagsPlaced()).padStart(3, '0');
    $seconds.textContent = String(seconds).padStart(3, '0');
  }

  function paint() {
    cells.forEach(paintCell);
    paintCounters();
  }

  function startTimer() {
    timer = setInterval(() => {
      seconds = Math.min(MAX_SECONDS, seconds + 1);
      paintCounters();
    }, 1000);
  }

  function newGame() {
    clearInterval(timer);
    status = 'ready';
    seconds = 0;
    $grid.style.setProperty('--columns', level.columns);
    cells = Array.from({ length: level.columns * level.rows }, (_, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.index = index;
      return { mine: false, revealed: false, flagged: false, exploded: false, nearby: 0, button };
    });
    $grid.replaceChildren(...cells.map((cell) => cell.button));
    paint();
  }

  function revealFrom(startIndex) {
    const queue = [startIndex];
    while (queue.length) {
      const index = queue.pop();
      const cell = cells[index];
      if (cell.revealed || cell.flagged) continue;
      cell.revealed = true;
      if (!cell.mine && cell.nearby === 0) queue.push(...neighborsOf(index));
    }
  }

  function lose(explodedIndex) {
    status = 'lost';
    clearInterval(timer);
    cells[explodedIndex].exploded = true;
    for (const cell of cells) if (cell.mine) cell.revealed = true;
  }

  function recordWin() {
    const bestTimes = loadBestTimes();
    const isRecord = !(levelName in bestTimes) || seconds < bestTimes[levelName];
    if (isRecord) saveBestTimes({ ...bestTimes, [levelName]: seconds });
    dialogs.msgbox({
      title: 'Mines',
      icon: 'ic-mines',
      html: `<p class="instruction">You cleared the field.</p><p>${levelName}, ${seconds} seconds${isRecord ? '. That is a new best time.' : '.'}</p>`,
      buttons: [{ label: 'Play Again', action: newGame }, { label: 'Close' }],
    });
  }

  function winIfCleared() {
    const cleared = cells.every((cell) => cell.mine || cell.revealed);
    if (!cleared) return;
    status = 'won';
    clearInterval(timer);
    for (const cell of cells) if (cell.mine) cell.flagged = true;
    recordWin();
  }

  function reveal(index) {
    if (status === 'ready') {
      placeMinesAwayFrom(index);
      status = 'playing';
      startTimer();
    }
    const cell = cells[index];
    if (cell.flagged || cell.revealed) return;
    if (cell.mine) return lose(index);
    revealFrom(index);
    winIfCleared();
  }

  function revealAroundNumber(index) {
    const around = neighborsOf(index);
    const flagged = around.filter((neighbor) => cells[neighbor].flagged).length;
    if (flagged !== cells[index].nearby) return;
    for (const neighbor of around) {
      if (status === 'playing') reveal(neighbor);
    }
  }

  function isOver() {
    return status === 'won' || status === 'lost';
  }

  function onCellClick(event) {
    const button = event.target.closest('[data-index]');
    if (!button || isOver()) return;
    const index = Number(button.dataset.index);
    if (cells[index].revealed) revealAroundNumber(index);
    else reveal(index);
    paint();
  }

  function onCellRightClick(event) {
    event.preventDefault();
    const button = event.target.closest('[data-index]');
    if (!button || isOver()) return;
    const cell = cells[Number(button.dataset.index)];
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    paint();
  }

  function chooseLevel(name) {
    levelName = name;
    level = LEVELS[name];
    newGame();
  }

  function showBestTimes() {
    const bestTimes = loadBestTimes();
    const rows = Object.keys(LEVELS).map((name) => `<tr><td>${name}</td><td>${name in bestTimes ? `${bestTimes[name]} seconds` : 'not yet'}</td></tr>`);
    dialogs.msgbox({ title: 'Best Times', icon: 'ic-mines', html: `<table class="mines__times">${rows.join('')}</table>` });
  }

  function showHowToPlay() {
    dialogs.msgbox({
      title: 'How to Play',
      icon: 'ic-mines',
      html:
        '<p>Left-click a square to open it. A number says how many mines touch that square.</p>' +
        '<p>Right-click to plant a flag where you think a mine is. Click a number that has all its flags to open the rest around it.</p>' +
        '<p>Open every square that is not a mine.</p>',
    });
  }

  $grid.addEventListener('click', onCellClick);
  $grid.addEventListener('contextmenu', onCellRightClick);
  document.getElementById('mines-new').addEventListener('click', newGame);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'F2' && wm.isActive('mines')) {
      event.preventDefault();
      newGame();
    }
  });

  bindMenubar(document.querySelector('[data-menubar="mines"]'), {
    game: () => [
      { label: 'New Game', key: 'F2', action: newGame },
      '-',
      ...Object.keys(LEVELS).map((name) => ({ label: name, checked: name === levelName, action: () => chooseLevel(name) })),
      '-',
      { label: 'Best Times...', action: showBestTimes },
      { label: 'Exit', action: () => wm.close('mines') },
    ],
    help: () => [
      { label: 'How to Play', action: showHowToPlay },
      '-',
      { label: 'About Mines', action: () => dialogs.about('Mines', 'ic-mines') },
    ],
  });

  newGame();
}
