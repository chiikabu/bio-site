import { animate, createTimeline, createTimer, spring, utils } from 'animejs';

// usagi yells, hachiware's "please let it work out somehow", chiikawa's tiny "waa"
const CRIES = ['ウラ!', 'ヤハ!', 'フゥン', 'ハァ?', 'ワァ…', 'なんとかなれーッ!', 'ura!!', 'yaha~', 'waa…'];

export function initKabu({ motion }) {
  const $btn = document.getElementById('kabu');
  const $art = $btn.querySelector('.kabu__art');
  const $wobble = $btn.querySelector('.kabu__wobble');
  const $leaves = $btn.querySelector('.kabu__leaves');
  const $eyes = $btn.querySelector('.kabu__eyes');
  const $says = document.getElementById('kabu-says');
  let last = 0;
  let busy = false;

  if (motion) {
    // "line boil": swap between a few noise seeds a handful of times a second, like hand-drawn animation
    let f = 0;
    createTimer({
      duration: 170,
      loop: true,
      onLoop: () => {
        f = (f + 1) % 3;
        $wobble.style.filter = `url(#wob-${f})`;
      },
    });

    utils.set($leaves, { transformOrigin: '60px 44px' });
    animate($leaves, { rotate: [-4, 4], duration: 1600, ease: 'inOutSine', loop: true, alternate: true });

    const blink = () => {
      animate($eyes, {
        scaleY: [1, 0.1, 1],
        duration: 220,
        ease: 'inOutQuad',
        onComplete: () => setTimeout(blink, 2200 + Math.random() * 3500),
      });
    };
    setTimeout(blink, 2500);
  }

  function shout(text) {
    let next = text;
    if (!next) {
      let i;
      do i = Math.floor(Math.random() * CRIES.length);
      while (i === last);
      last = i;
      next = CRIES[i];
    }
    $says.textContent = next;
    if (motion) {
      animate($says, {
        scale: [0.3, 1],
        rotate: [utils.random(-14, 14), utils.random(-4, 4)],
        opacity: [0, 1],
        ease: spring({ bounce: 0.5, duration: 420 }),
      });
    }
  }

  function hop() {
    if (!motion || busy) return;
    busy = true;
    createTimeline({ onComplete: () => (busy = false) })
      .add($art, { scaleY: 0.82, scaleX: 1.12, duration: 110, ease: 'outQuad' })
      .add($art, { y: -38, scaleY: 1.12, scaleX: 0.9, rotate: utils.random(-8, 8), duration: 240, ease: 'outQuad' })
      .add($art, { y: 0, scaleY: 1, scaleX: 1, rotate: 0, duration: 210, ease: 'inQuad' })
      .add($art, { scaleY: 0.86, scaleX: 1.1, duration: 90, ease: 'outQuad' })
      .add($art, { scaleY: 1, scaleX: 1, ease: spring({ bounce: 0.6, duration: 380 }) });
  }

  $btn.addEventListener('click', () => {
    hop();
    shout();
  });

  return { hop, shout };
}
