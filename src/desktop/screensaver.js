import { createRibbons } from './savers/ribbons.js';
import { createBubbles } from './savers/bubbles.js';
import { createMystify } from './savers/mystify.js';
import { createAurora } from './savers/aurora.js';

const IDLE_MS = 3 * 60 * 1000;
const SCENE_SECONDS = 30;
const FADE_MS = 700;
const MAX_FRAME_SECONDS = 0.05;
const MAX_PIXEL_RATIO = 1.5;
const WAKE_DISTANCE = 12;
const WAKE_GRACE_MS = 400;
const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
const SCENES = { ribbons: createRibbons, bubbles: createBubbles, mystify: createMystify, aurora: createAurora };
const SCENE_NAMES = Object.keys(SCENES);

export function initScreensaver({ wm }) {
  let canvas = null;
  let ctx = null;
  let scene = null;
  let sceneIndex = 0;
  let size = { width: 0, height: 0 };
  let frame = 0;
  let idleTimer = 0;
  let sceneTimer = 0;
  let fadeTimer = 0;
  let pointerAtStart = null;
  let startedAt = 0;

  function buildScene() {
    scene = SCENES[SCENE_NAMES[sceneIndex]](size);
  }

  function resizeCanvas() {
    const ratio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO);
    size = { width: innerWidth, height: innerHeight };
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function fitToWindow() {
    resizeCanvas();
    buildScene();
  }

  function showScene(index) {
    sceneIndex = index % SCENE_NAMES.length;
    buildScene();
    canvas.classList.remove('is-fading');
    sceneTimer = setTimeout(fadeToNextScene, SCENE_SECONDS * 1000);
  }

  function fadeToNextScene() {
    canvas.classList.add('is-fading');
    fadeTimer = setTimeout(() => showScene(sceneIndex + 1), FADE_MS);
  }

  function stop() {
    if (!canvas) return;
    cancelAnimationFrame(frame);
    clearTimeout(sceneTimer);
    clearTimeout(fadeTimer);
    removeEventListener('resize', fitToWindow);
    canvas.remove();
    canvas = null;
  }

  function start(sceneName) {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'screensaver is-fading';
    ctx = canvas.getContext('2d');
    document.body.append(canvas);
    pointerAtStart = null;
    sceneIndex = SCENE_NAMES.includes(sceneName) ? SCENE_NAMES.indexOf(sceneName) : Math.floor(Math.random() * SCENE_NAMES.length);
    resizeCanvas();
    addEventListener('resize', fitToWindow);

    startedAt = performance.now();
    let previous = startedAt;
    const render = (now) => {
      const delta = Math.min((now - previous) / 1000, MAX_FRAME_SECONDS);
      previous = now;
      scene.draw(ctx, { seconds: Math.max(0, now - startedAt) / 1000, delta: Math.max(0, delta), ...size });
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame((now) => {
      showScene(sceneIndex);
      render(now);
    });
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
    if (performance.now() - startedAt < WAKE_GRACE_MS) return false;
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
  return { start, scenes: SCENE_NAMES };
}
