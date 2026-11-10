import { restartPage } from './power.js';

const KONAMI_CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const POKES_PER_REACTION = 5;
const POKE_REACTIONS = ['ow.', 'stop that.', 'that is my face.', "i'm telling telegram.", 'fine. keep going.'];
const WIGGLE_MS = 500;

const BLUE_SCREEN_TEXT = `A problem has been detected and chiikabu.moe has been shut down to prevent damage to your afternoon.

TOO_MANY_WINDOWS_OPEN

If this is the first time you've seen this stop error screen, that's because you asked for it. If this screen appears again, follow these steps:

Check that you really meant to type that. Close a few windows. Go outside.

Technical information:

*** STOP: 0x000000C4 (0x00000000, 0xBEF893D0, 0x00000001, 0x00000000)

Press any key to restart.`;

export function initEasterEggs({ notify }) {
  const root = document.documentElement;

  function listenForKonamiCode() {
    let progress = 0;
    document.addEventListener('keydown', (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      progress = key === KONAMI_CODE[progress] ? progress + 1 : Number(key === KONAMI_CODE[0]);
      if (progress < KONAMI_CODE.length) return;
      progress = 0;
      const classic = root.toggleAttribute('data-classic');
      notify({ title: 'Appearance', text: classic ? 'Windows Classic is on. Same code turns it off.' : 'Back to Aero.' });
    });
  }

  function listenForPokes() {
    const $picture = document.querySelector('.usertile--lg');
    let pokes = 0;
    $picture.addEventListener('click', () => {
      pokes++;
      $picture.classList.add('is-poked');
      setTimeout(() => $picture.classList.remove('is-poked'), WIGGLE_MS);
      if (pokes % POKES_PER_REACTION) return;
      const reaction = POKE_REACTIONS[(pokes / POKES_PER_REACTION - 1) % POKE_REACTIONS.length];
      notify({ title: 'chiikabu', text: reaction });
    });
  }

  function blueScreen() {
    const screen = document.createElement('pre');
    screen.className = 'bsod';
    screen.textContent = BLUE_SCREEN_TEXT;
    document.body.append(screen);
    setTimeout(() => {
      screen.addEventListener('click', restartPage);
      document.addEventListener('keydown', restartPage, { once: true });
    }, 600);
  }

  listenForKonamiCode();
  listenForPokes();
  return { blueScreen };
}
