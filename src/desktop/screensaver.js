const IDLE_MS = 3 * 60 * 1000;
const RIBBON_COUNT = 6;
const WAKE_DISTANCE = 12;
const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel'];

function createRibbons() {
  return Array.from({ length: RIBBON_COUNT }, (_, index) => ({
    hue: 150 + index * 28,
    speed: 0.25 + index * 0.07,
    wavelength: 0.0016 + index * 0.0005,
    amplitude: 0.16 + (index % 3) * 0.07,
    offset: index * 1.7,
  }));
}

function drawRibbon(ctx, ribbon, seconds, width, height) {
  ctx.beginPath();
  for (let x = -20; x <= width + 20; x += 16) {
    const wave = Math.sin(x * ribbon.wavelength * 3 + seconds * ribbon.speed + ribbon.offset);
    const drift = Math.sin(x * ribbon.wavelength + seconds * ribbon.speed * 0.6 + ribbon.offset * 2);
    const y = height / 2 + (wave * 0.6 + drift * 0.4) * height * ribbon.amplitude;
    ctx.lineTo(x, y);
  }
  ctx.strokeStyle = `hsl(${ribbon.hue + seconds * 8} 85% 62% / 0.75)`;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function initScreensaver({ wm }) {
  let canvas = null;
  let frame = 0;
  let idleTimer = 0;
  let pointerAtStart = null;

  function stop() {
    if (!canvas) return;
    cancelAnimationFrame(frame);
    canvas.remove();
    canvas = null;
  }

  function start() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'screensaver';
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    document.body.append(canvas);
    pointerAtStart = null;

    const ctx = canvas.getContext('2d');
    const ribbons = createRibbons();
    const startedAt = performance.now();
    const render = (now) => {
      const seconds = (now - startedAt) / 1000;
      ctx.fillStyle = 'rgb(0 0 0 / 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const ribbon of ribbons) drawRibbon(ctx, ribbon, seconds, canvas.width, canvas.height);
      frame = requestAnimationFrame(render);
    };
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    frame = requestAnimationFrame(render);
  }

  function isWatchingSomething() {
    const browserIsOpen = wm.list().some((task) => task.name === 'browser');
    return browserIsOpen || document.activeElement?.tagName === 'IFRAME' || document.hidden;
  }

  function restartIdleTimer() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (wm.isFloating() && !isWatchingSomething()) start();
      else restartIdleTimer();
    }, IDLE_MS);
  }

  function movedFarEnoughToWake(event) {
    if (event.type !== 'pointermove') return true;
    pointerAtStart ??= { x: event.clientX, y: event.clientY };
    return Math.hypot(event.clientX - pointerAtStart.x, event.clientY - pointerAtStart.y) > WAKE_DISTANCE;
  }

  for (const type of ACTIVITY_EVENTS) {
    document.addEventListener(
      type,
      (event) => {
        if (canvas && movedFarEnoughToWake(event)) stop();
        restartIdleTimer();
      },
      { passive: true },
    );
  }

  restartIdleTimer();
  return { start };
}
