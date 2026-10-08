import { animate, createTimeline, spring, utils } from 'animejs';

// usagi's yells, hachiware's "please let it work out somehow", chiikawa's tiny "waa"
const CRIES = ['ウラ!', 'ヤハ!', 'フゥン', 'ハァ?', 'ワァ…', 'なんとかなれーッ!'];

export function initKabu({ motion }) {
  const $btn = document.getElementById('kabu');
  const $art = $btn.querySelector('.kabu__art');
  const $eyes = $btn.querySelector('.kabu__eyes');
  const $says = document.getElementById('kabu-says');
  let last = -1;
  let hideTimer;
  let busy = false;

  if (motion) {
    const blink = () =>
      animate($eyes, {
        scaleY: [1, 0.1, 1],
        duration: 200,
        ease: 'inOutQuad',
        onComplete: () => setTimeout(blink, 3000 + Math.random() * 4000),
      });
    setTimeout(blink, 4000);
  }

  $btn.addEventListener('click', () => {
    let i;
    do i = Math.floor(Math.random() * CRIES.length);
    while (i === last);
    last = i;
    $says.textContent = CRIES[i];
    $says.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => ($says.hidden = true), 1600);
    if (!motion) return;

    animate($says, { opacity: [0, 1], scale: [0.6, 1], ease: spring({ bounce: 0.4, duration: 320 }) });
    if (busy) return;
    busy = true;
    createTimeline({ onComplete: () => (busy = false) })
      .add($art, { scaleY: 0.85, scaleX: 1.08, duration: 90, ease: 'outQuad' })
      .add($art, { y: -16, scaleY: 1.06, scaleX: 0.95, rotate: utils.random(-6, 6), duration: 200, ease: 'outQuad' })
      .add($art, { y: 0, scaleY: 1, scaleX: 1, rotate: 0, duration: 180, ease: 'inQuad' })
      .add($art, { scaleY: 0.9, scaleX: 1.05, duration: 70 })
      .add($art, { scaleY: 1, scaleX: 1, ease: spring({ bounce: 0.5, duration: 300 }) });
  });
}
