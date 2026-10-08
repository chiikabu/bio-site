import { animate, createTimeline, onScroll, spring, stagger, splitText, svg as animeSvg, utils } from 'animejs';
import { circleAround } from './sketch.js';

// everything on the page gets "placed" like it's being stuck into a scrapbook:
// a slight drop + tilt, then the tape stretches across, then the doodles draw themselves
export function runIntro({ motion }) {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const handle = document.getElementById('tg-handle');
  const highlights = $$('.about .hl');
  const checked = $$('.check[aria-pressed="true"] .tick');

  if (!motion) {
    circleAround(handle);
    return;
  }

  const show = (el) => utils.set(el, { opacity: 1 });

  // ---- the header, played right away ----
  const name = $('.name');
  const split = splitText($('.name__text'), { chars: true });
  show(name);
  utils.set(split.chars, { opacity: 0 });
  const swoosh = animeSvg.createDrawable($$('.name__swoosh .draw'));
  utils.set(swoosh, { draw: '0 0' });

  const tl = createTimeline({ defaults: { ease: 'outQuad' } });
  tl.add($('.hero__hi'), { opacity: [0, 1], x: [-14, 0], rotate: [-8, 0], duration: 420 }, 80)
    .add(
      split.chars,
      {
        opacity: [0, 1],
        y: [-70, 0],
        rotate: () => [utils.random(-35, 35), 0],
        ease: spring({ bounce: 0.45, duration: 650 }),
        delay: stagger(55),
      },
      180,
    )
    .add(swoosh, { draw: ['0 0', '0 1'], duration: 520, delay: stagger(160), ease: 'inOutQuad' }, 640)
    .add($('.hero__kana'), { opacity: [0, 1], y: [8, 0], duration: 380 }, 720)
    .add($('.hero__line'), { opacity: [0, 1], y: [10, 0], duration: 460 }, 820)
    .add($('.links'), { opacity: [0, 1], duration: 1 }, 900)
    .add(
      $$('.links li'),
      { scale: [0.4, 1], y: [16, 0], opacity: [0, 1], ease: spring({ bounce: 0.5, duration: 500 }), delay: stagger(90) },
      900,
    );

  // polaroid gets slapped down, tape goes on after
  const pol = $('.polaroid');
  const polTapes = $$('.tape', pol);
  utils.set(polTapes, { scaleX: 0 });
  tl.add(pol, { opacity: [0, 1], scale: [1.18, 1], rotate: [9, 0], y: [-20, 0], ease: spring({ bounce: 0.3, duration: 600 }) }, 420)
    .add(polTapes, { scaleX: [0, 1], duration: 300, delay: stagger(140), ease: 'outCubic' }, 860);

  const kabu = $('.kabu');
  const bubble = $('#kabu-says');
  utils.set(bubble, { opacity: 0 });
  tl.add(kabu, { opacity: [0, 1], y: [40, 0], ease: spring({ bounce: 0.55, duration: 600 }) }, 1050)
    .add(bubble, { opacity: [0, 1], scale: [0.3, 1], rotate: [-12, 0], ease: spring({ bounce: 0.5, duration: 420 }) }, 1500);

  const arrowNote = $('.note-arrow');
  const arrowPaths = animeSvg.createDrawable($$('.draw', arrowNote));
  utils.set(arrowPaths, { draw: '0 0' });
  tl.add(arrowNote, { opacity: [0, 1], duration: 300 }, 1650).add(arrowPaths, { draw: ['0 0', '0 1'], duration: 420, delay: stagger(300) }, 1650);

  // ---- cards: placed when they scroll into view (the ones already visible go in sequence) ----
  const cards = $$('.card');
  const afterPlace = new Map([
    [
      $('.about'),
      () => {
        animate(highlights, { backgroundSize: ['0% 92%', '100% 92%'], duration: 650, delay: stagger(350), ease: 'inOutQuad' });
      },
    ],
    [
      $('.todo-card'),
      () => {
        const ticks = animeSvg.createDrawable(checked);
        animate(ticks, { draw: ['0 0', '0 1'], duration: 380, delay: 200, ease: 'outQuad' });
      },
    ],
    [
      $('.tg'),
      () => {
        const loop = animeSvg.createDrawable(circleAround(handle));
        utils.set(loop, { draw: '0 0' });
        animate(loop, { draw: ['0 0', '0 1'], duration: 700, delay: 150, ease: 'inOutQuad' });
      },
    ],
  ]);

  let queue = 1250;
  const vh = window.innerHeight;
  cards.forEach((card) => {
    const tapes = $$('.tape', card);
    if (tapes.length) utils.set(tapes, { scaleX: 0 });
    const inView = card.getBoundingClientRect().top < vh * 0.92;
    const delay = inView ? queue : 0;
    if (inView) queue += 160;

    const place = () => {
      const tl = createTimeline({ delay, onComplete: () => afterPlace.get(card)?.() });
      tl.add(card, {
          opacity: [0, 1],
          scale: [1.06, 1],
          y: [-18, 0],
          rotate: [utils.random(-5, 5), 0],
          ease: spring({ bounce: 0.28, duration: 620 }),
        });
      if (tapes.length) tl.add(tapes, { scaleX: [0, 1], duration: 280, delay: stagger(120), ease: 'outCubic' }, 260);
    };
    if (inView) place();
    else onScroll({ target: card, enter: 'bottom-=40 top', repeat: false, onEnter: place });
  });

  // footer + loose stickers
  const foot = $('.foot');
  const bowl = animeSvg.createDrawable($$('.foot .draw'));
  utils.set(bowl, { draw: '0 0' });
  onScroll({
    target: foot,
    enter: 'bottom-=20 top',
    repeat: false,
    onEnter: () => {
      animate(foot, { opacity: [0, 1], y: [12, 0], duration: 500, ease: 'outQuad' });
      animate(bowl, { draw: ['0 0', '0 1'], duration: 600, delay: stagger(120, { start: 200 }), ease: 'inOutQuad' });
    },
  });

  const loose = $('.loose');
  show(loose);
  animate($$('.sticker'), {
    scale: [0, 1],
    opacity: [0, 1],
    delay: stagger(140, { start: 1700 }),
    ease: spring({ bounce: 0.6, duration: 500 }),
  });
}

// checkbox doodles in the about note
export function initChecks({ motion }) {
  document.querySelectorAll('.check').forEach((btn) => {
    const tick = btn.querySelector('.tick');
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      if (!motion) return btn.setAttribute('aria-pressed', String(on));
      const [d] = animeSvg.createDrawable(tick);
      if (on) {
        btn.setAttribute('aria-pressed', 'true');
        animate(d, { draw: ['0 0', '0 1'], duration: 340, ease: 'outQuad' });
        animate(btn, { scale: [1, 1.2, 1], duration: 300 });
      } else {
        animate(d, {
          draw: ['0 1', '1 1'],
          duration: 260,
          ease: 'inQuad',
          onComplete: () => btn.setAttribute('aria-pressed', 'false'),
        });
      }
    });
  });
}
