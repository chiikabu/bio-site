import { animate } from 'animejs';

const SETTLE_GRACE_MS = 250;
const ORIGIN_RESET_MS = 460;

export function createWindowMotion({ enabled, taskButtonOf }) {
  const running = new WeakMap();

  function settle(el) {
    const current = running.get(el);
    current?.animation.pause();
    clearTimeout(current?.timer);
    running.delete(el);
    el.classList.remove('is-leaving');
    el.style.transform = '';
    el.style.opacity = '';
  }

  function play(el, properties, duration, { leaving = false } = {}) {
    settle(el);
    if (!enabled) return;
    el.classList.toggle('is-leaving', leaving);
    const animation = animate(el, { ...properties, duration, onComplete: () => settle(el) });
    const timer = setTimeout(() => settle(el), duration + SETTLE_GRACE_MS);
    running.set(el, { animation, timer });
  }

  function offsetToTaskButton(el, name) {
    const button = taskButtonOf(name);
    if (!button) return { x: 0, y: 60 };
    const from = el.getBoundingClientRect();
    const to = button.getBoundingClientRect();
    return {
      x: to.left + to.width / 2 - (from.left + from.width / 2),
      y: to.top + to.height / 2 - (from.top + from.height / 2),
    };
  }

  return {
    settle,

    appear(el) {
      play(el, { opacity: [0, 1], scale: [0.88, 1], y: [10, 0], ease: 'outCubic' }, 220);
    },

    restore(el, name) {
      const offset = offsetToTaskButton(el, name);
      play(el, { opacity: [0, 1], scale: [0.2, 1], x: [offset.x, 0], y: [offset.y, 0], ease: 'outCubic' }, 240);
    },

    minimize(el, name) {
      const offset = offsetToTaskButton(el, name);
      play(el, { opacity: [1, 0], scale: [1, 0.2], x: [0, offset.x], y: [0, offset.y], ease: 'inCubic' }, 230, { leaving: true });
    },

    close(el) {
      play(el, { opacity: [1, 0], scale: [1, 0.86], y: [0, 10], ease: 'inQuad' }, 200, { leaving: true });
    },

    morph(el, from) {
      const to = el.getBoundingClientRect();
      el.style.transformOrigin = '0 0';
      play(
        el,
        {
          x: [from.left - to.left, 0],
          y: [from.top - to.top, 0],
          scaleX: [from.width / to.width, 1],
          scaleY: [from.height / to.height, 1],
          ease: 'outCubic',
        },
        200,
      );
      setTimeout(() => (el.style.transformOrigin = ''), ORIGIN_RESET_MS);
    },
  };
}
