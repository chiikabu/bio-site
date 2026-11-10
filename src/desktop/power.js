const BOOT_KEY = 'chiikabu:booted';
const WELCOME_HOLD_MS = 1300;
const FADE_MS = 500;
const BUSY_MS = 1500;

function forgetBoot() {
  try {
    sessionStorage.removeItem(BOOT_KEY);
  } catch {
    return;
  }
}

function rememberBoot() {
  try {
    sessionStorage.setItem(BOOT_KEY, '1');
  } catch {
    return;
  }
}

export function restartPage() {
  forgetBoot();
  location.reload();
}

export function initPower() {
  const root = document.documentElement;
  const $screen = document.getElementById('boot');
  const $message = document.getElementById('boot-msg');
  const $hint = document.getElementById('boot-hint');
  let onWake = null;

  function show(mode, message = '', hint = '') {
    document.dispatchEvent(new CustomEvent('wm:launch'));
    $screen.className = `boot boot--${mode}`;
    $message.textContent = message;
    $hint.textContent = hint;
    root.classList.add('booting');
  }

  function fadeToDesktop() {
    onWake = null;
    $screen.classList.add('is-done');
    setTimeout(() => {
      root.classList.remove('booting');
      $screen.className = 'boot';
    }, FADE_MS);
  }

  function wake() {
    const action = onWake;
    onWake = null;
    action?.();
  }

  $screen.addEventListener('click', wake);
  document.addEventListener('keydown', wake);

  return {
    playWelcome({ sinceLoadMs, onDesktop }) {
      if (!root.classList.contains('booting')) return onDesktop({ animated: false });
      setTimeout(
        () => {
          root.classList.add('fresh');
          onDesktop({ animated: true });
          fadeToDesktop();
          rememberBoot();
        },
        Math.max(0, WELCOME_HOLD_MS - sinceLoadMs),
      );
    },

    lock() {
      show('lock', 'Locked', 'Click anywhere to unlock');
      onWake = fadeToDesktop;
    },

    sleep() {
      show('off');
      onWake = fadeToDesktop;
    },

    logOff() {
      show('busy', 'Logging off...');
      setTimeout(() => ($message.textContent = 'Welcome'), 1300);
      setTimeout(fadeToDesktop, 2300);
    },

    restart() {
      show('busy', 'Shutting down...');
      setTimeout(restartPage, BUSY_MS);
    },

    shutDown() {
      show('busy', 'Shutting down...');
      setTimeout(() => {
        show('off');
        onWake = restartPage;
      }, BUSY_MS);
    },
  };
}
