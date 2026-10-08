import { animate, createDraggable, createTimeline, spring, stagger, utils } from 'animejs';
import { svgEl } from './sketch.js';

const POP_COLORS = ['#fde27a', '#f39bb1', '#b3d5f2', '#8cc79a', '#e4d6f3'];

export function initStickers({ motion, kabu }) {
  const page = document.getElementById('page');
  const fine = matchMedia('(pointer: fine)').matches;

  // the loose stickers and the link tags can be peeled off and moved around (mouse only, phones need to scroll)
  if (fine) {
    const grab = (d) => animate(d.$target, { scale: 1.14, duration: 160, ease: 'outQuad' });
    const drop = (d) => animate(d.$target, { scale: 1, ease: spring({ bounce: 0.55, duration: 420 }) });
    document.querySelectorAll('.sticker, .links .tag').forEach((el) => {
      createDraggable(el, {
        container: page,
        dragThreshold: { mouse: 6, touch: 12 },
        releaseEase: spring({ bounce: 0.35, duration: 500 }),
        onGrab: grab,
        onRelease: drop,
      });
    });
  }

  // click on bare paper -> a little sparkle burst
  page.addEventListener('click', (e) => {
    if (!motion || e.target !== page) return;
    const r = page.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const bits = [];
    for (let i = 0; i < 4; i++) {
      const s = svgEl('svg', { class: 'pop', viewBox: '0 0 24 24' });
      const u = svgEl('use', { href: i ? '#d-sparkle' : '#d-heart' });
      s.style.fill = POP_COLORS[(i + Math.floor(Math.random() * 5)) % POP_COLORS.length];
      s.style.left = `${x}px`;
      s.style.top = `${y}px`;
      if (i) s.style.width = s.style.height = `${12 + Math.random() * 8}px`;
      s.append(u);
      page.append(s);
      bits.push(s);
    }
    createTimeline({ onComplete: () => bits.forEach((b) => b.remove()) })
      .add(bits[0], { scale: [0, 1.25, 0], rotate: [-20, 10], y: [0, -26], duration: 900, ease: 'outQuad' }, 0)
      .add(
        bits.slice(1),
        {
          x: () => utils.random(-46, 46),
          y: () => utils.random(-50, 10),
          scale: [0, 1, 0],
          rotate: () => utils.random(-90, 90),
          duration: 800,
          delay: stagger(50),
          ease: 'outCubic',
        },
        60,
      );
  });

  // type "ura" or "yaha" anywhere (outside of the form)
  let typed = '';
  window.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, [contenteditable]') || e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-6);
    if (typed.endsWith('ura')) {
      kabu.hop();
      kabu.shout('ウラ!!');
      typed = '';
    } else if (typed.endsWith('yaha')) {
      kabu.shout('ヤハ!');
      if (motion)
        animate('.card, .polaroid', {
          y: [0, -14, 0],
          duration: 520,
          delay: stagger(60),
          ease: 'outQuad',
        });
      typed = '';
    }
  });
}
