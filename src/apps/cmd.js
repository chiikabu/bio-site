const HOME = 'C:\\Users\\chiikabu';
const PING_COUNT = 4;
const PING_GAP_MS = 500;
const COLORS = {
  0: '#000000',
  1: '#000080',
  2: '#008000',
  3: '#008080',
  4: '#800000',
  5: '#800080',
  6: '#808000',
  7: '#c0c0c0',
  8: '#808080',
  9: '#0000ff',
  a: '#00ff00',
  b: '#00ffff',
  c: '#ff0000',
  d: '#ff00ff',
  e: '#ffff00',
  f: '#ffffff',
};
const HELP = [
  'CD        Displays the name of the current directory.',
  'CLS       Clears the screen.',
  'COLOR     Sets the console colors, for example COLOR 0A.',
  'DATE      Displays the date.',
  'DIR       Displays a list of files. DIR /A shows hidden ones.',
  'ECHO      Displays messages.',
  'EXIT      Quits the command prompt.',
  'HOSTNAME  Displays the name of this host.',
  'IPCONFIG  Displays the network configuration.',
  'PING      Checks that a host is answering.',
  'START     Starts a program, for example START MSPAINT.',
  'TASKKILL  Ends a running task: TASKKILL /IM name.',
  'TASKLIST  Displays the running tasks.',
  'TIME      Displays the time.',
  'TITLE     Sets the window title.',
  'TREE      Displays the folder structure.',
  'TYPE      Displays the contents of a text file.',
  'VER       Displays the version.',
  'WHOAMI    Displays who you are.',
];
const TURNIP = ['    \\ | /', '   __\\|/__', '  /       \\', ' |  o   o  |', ' |    w    |', '  \\_______/', '', 'kabu the turnip. removed in bef893d.'];

const notRecognized = (name) => `'${name}' is not recognized as an internal or external command,\noperable program or batch file.`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function initCommandPrompt({ wm, dialogs, timezone }) {
  const $console = document.getElementById('console');
  const $output = document.getElementById('console-out');
  const $input = document.getElementById('console-input');
  const $title = document.getElementById('t-cmd');
  const history = [];
  let historyIndex = 0;
  let busy = false;

  function print(text = '') {
    const line = document.createElement('div');
    line.textContent = text || '\u00a0';
    $output.append(line);
    $console.scrollTop = $console.scrollHeight;
  }

  const printAll = (lines) => lines.forEach((line) => print(line));

  function banner() {
    print(`chiikabu.moe [Version ${new Date().getFullYear()}]`);
    print('Type HELP for a list of commands.');
    print();
  }

  function projectNames() {
    return [...document.querySelectorAll('#files .file__name')].map((name) => name.textContent);
  }

  function readFile(name) {
    if (name === 'about.txt') return document.getElementById('bio').innerText.split('\n');
    if (name === 'kabu.txt') return TURNIP;
    if (name !== 'log.txt') return null;
    return [...document.querySelectorAll('#log li')].flatMap((post) => [`[${post.querySelector('time').textContent}] ${post.querySelector('div').innerText}`, '']);
  }

  function listDirectory(showHidden) {
    const visible = ['<DIR>          Projects', '               about.txt', '               log.txt'];
    const hidden = showHidden ? ['               kabu.txt'] : [];
    return [` Directory of ${HOME}`, '', ...visible, ...hidden, `               ${visible.length + hidden.length - 1} File(s)`];
  }

  function setColor(code) {
    const [background, text] = code.length === 2 ? code.toLowerCase() : `0${code || '7'}`.toLowerCase();
    if (!(background in COLORS) || !(text in COLORS) || background === text) return;
    $console.style.background = COLORS[background];
    $console.style.color = COLORS[text];
  }

  async function ping(host) {
    const target = host || location.host;
    if (target !== location.host && target !== 'localhost') return print(`Ping request could not find host ${target}. Please check the name and try again.`);
    print(`Pinging ${target}:`);
    for (let attempt = 0; attempt < PING_COUNT; attempt++) {
      const sentAt = performance.now();
      const answered = await fetch(`${location.origin}/robots.txt`, { method: 'HEAD', cache: 'no-store' }).then(
        () => true,
        () => false,
      );
      print(answered ? `Reply from ${target}: time=${Math.round(performance.now() - sentAt)}ms` : 'Request timed out.');
      await wait(PING_GAP_MS);
    }
  }

  function endTask(args) {
    const wanted = args.filter((arg) => !arg.startsWith('/')).join(' ').toLowerCase();
    const task = wm.list().find((candidate) => wanted && (candidate.name === wanted || candidate.title.toLowerCase().includes(wanted)));
    if (!task) return print(`ERROR: The process "${wanted}" not found.`);
    wm.close(task.name);
    print(`SUCCESS: The process "${task.title}" has been terminated.`);
  }

  const now = () => new Date();
  const inZone = (options) => new Intl.DateTimeFormat('en-US', { timeZone: timezone, ...options }).format(now());

  const commands = {
    help: () => printAll(HELP),
    cls: () => $output.replaceChildren(),
    cd: (args) => print(args.length ? 'The system cannot find the path specified.' : HOME),
    dir: (args) => printAll(listDirectory(args.includes('/a'))),
    tree: () => printAll([HOME, '└───Projects', ...projectNames().map((name) => `    ├───${name}`)]),
    type: (args) => printAll(readFile(args[0]?.toLowerCase()) || ['The system cannot find the file specified.']),
    echo: (args, raw) => print(raw || 'ECHO is on.'),
    ver: () => print(`chiikabu.moe [Version ${now().getFullYear()}]`),
    whoami: () => print('chiikabu\\guest'),
    hostname: () => print(location.host),
    date: () => print(`The current date is: ${inZone({ weekday: 'short', month: '2-digit', day: '2-digit', year: 'numeric' })}`),
    time: () => print(`The current time is: ${inZone({ hour: '2-digit', minute: '2-digit', second: '2-digit' })} (Pacific)`),
    title: (args, raw) => ($title.textContent = raw || 'Command Prompt'),
    color: (args) => setColor(args[0] || ''),
    ipconfig: () => printAll(['Ethernet adapter Local Area Connection:', '', `   Connection-specific DNS Suffix  . : ${location.host}`, '   Media State . . . . . . . . . . . : Connected']),
    tasklist: () => printAll(['Image Name                Status', '========================= =======', ...wm.list().map((task) => `${task.title.padEnd(25).slice(0, 25)} Running`)]),
    taskkill: endTask,
    start: (args) => (args.length ? dialogs.run(args.join(' ')) : wm.open('cmd')),
    ping: (args) => ping(args[0]),
    exit: () => wm.close('cmd'),
    sudo: () => print('this is windows.'),
    ls: () => print("you mean DIR. it's fine, everyone does it."),
    rm: () => print('nice try.'),
    vim: () => print('to exit: you cannot.'),
    matrix: () => (setColor('0a'), print('wake up, chiikabu...')),
    kabu: () => printAll(TURNIP),
    hello: () => print('hi.'),
  };

  async function run(line) {
    const trimmed = line.trim();
    print(`${HOME}>${line}`);
    if (!trimmed) return;
    history.push(trimmed);
    historyIndex = history.length;
    const [name, ...args] = trimmed.split(/\s+/);
    const command = commands[name.toLowerCase()];
    const rawArguments = trimmed.slice(name.length).trim();
    busy = true;
    if (command) await command(args.map((arg) => arg.toLowerCase()), rawArguments);
    else if (name.toLowerCase().replace(/\.exe$/, '') in dialogs.commands) dialogs.run(name);
    else print(notRecognized(name));
    busy = false;
    print();
  }

  function recallHistory(step) {
    if (!history.length) return;
    historyIndex = Math.min(history.length, Math.max(0, historyIndex + step));
    $input.value = history[historyIndex] ?? '';
  }

  $input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') recallHistory(-1);
    else if (event.key === 'ArrowDown') recallHistory(1);
    else if (event.key === 'Enter' && !busy) {
      const line = $input.value;
      $input.value = '';
      run(line);
    } else return;
    event.preventDefault();
  });
  $console.addEventListener('click', () => {
    if (getSelection().isCollapsed) $input.focus({ preventScroll: true });
  });
  document.getElementById('win-cmd').addEventListener('wm:state', (event) => {
    if (event.detail === 'open') setTimeout(() => $input.focus({ preventScroll: true }), 60);
  });

  banner();
}
