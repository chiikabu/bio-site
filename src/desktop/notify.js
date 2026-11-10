import { animate } from 'animejs';

const VISIBLE_MS = 7000;

export function createNotifier({ motion }) {
  const $stack = document.getElementById('toasts');

  return function notify({ title, text, icon = 'ic-info' }) {
    const balloon = document.createElement('div');
    balloon.className = 'balloon';
    balloon.setAttribute('role', 'status');
    balloon.innerHTML =
      `<button class="balloon__close" type="button" aria-label="Close">×</button>` +
      `<p class="balloon__title"><svg aria-hidden="true"><use href="#${icon}"/></svg><span></span></p>` +
      `<p class="balloon__text"></p>`;
    balloon.querySelector('.balloon__title span').textContent = title;
    balloon.querySelector('.balloon__text').textContent = text;
    balloon.querySelector('.balloon__close').addEventListener('click', () => balloon.remove());
    $stack.prepend(balloon);
    if (motion) animate(balloon, { opacity: [0, 1], y: [8, 0], duration: 300, ease: 'outCubic' });
    setTimeout(() => balloon.remove(), VISIBLE_MS);
  };
}
