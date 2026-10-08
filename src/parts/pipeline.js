import { animate, stagger, svg as animeSvg, onScroll, utils } from 'animejs';
import { svgEl, roughRect, roughCurve, roughLine, INK } from './sketch.js';

const NODES = [
  { label: 'isaac.exe', sub: 'windows x86', fill: '#e4d6f3' },
  { label: 'p-code', sub: 'lifted in ghidra', fill: '#c5e7cd' },
  { label: 'C', sub: 'lots of it', fill: '#fff1a1' },
  { label: '.wasm', sub: 'via emscripten', fill: '#b3d5f2' },
  { label: 'your browser', sub: '+ win32/gl/al shims', fill: '#f8bfcc' },
];

const TEAR = 'M0-9c2.6 3.7 5.4 6.6 5.4 10A5.4 5.4 0 0 1-5.4 1c0-3.4 2.8-6.3 5.4-10z';

export function initPipeline({ motion }) {
  const $svg = document.getElementById('pipeline');
  if (!$svg) return;
  let tearAnim = null;
  let drawn = false;
  let lastW = 0;

  function render(animateIn) {
    const W = Math.round($svg.parentElement.clientWidth);
    if (!W || W === lastW) return;
    lastW = W;
    tearAnim?.revert();
    $svg.replaceChildren();
    $svg.removeAttribute('viewBox');

    // measure the real text first, then pick a row (wide) or a column (narrow) that fits it
    const measure = (cls, text) => {
      const t = svgEl('text', { class: cls });
      t.textContent = text;
      $svg.append(t);
      const w = t.getComputedTextLength();
      t.remove();
      return w;
    };
    const maxLabel = Math.max(...NODES.map((n) => measure('node-label', n.label)));
    const maxSub = Math.max(...NODES.map((n) => measure('node-sub', n.sub)));
    const gap = 34;
    const rowW = (W - 20 - gap * (NODES.length - 1)) / NODES.length;
    const vertical = rowW < maxLabel + 22 || rowW + gap - 10 < maxSub;

    const boxes = [];
    let H;
    if (!vertical) {
      const top = 46;
      const bh = 50;
      NODES.forEach((n, i) => boxes.push({ ...n, x: 10 + i * (rowW + gap), y: top, w: rowW, h: bh }));
      H = top + bh + 34;
    } else {
      const bw = Math.max(maxLabel + 24, Math.min(180, W - 36 - 18 - maxSub));
      const bh = 46;
      const vgap = 30;
      // on medium screens the column would hug the left edge, so center the whole thing
      const x = 36 + Math.max(0, (W - (36 + bw + 16 + maxSub)) / 2);
      NODES.forEach((n, i) => boxes.push({ ...n, x, y: 10 + i * (bh + vgap), w: bw, h: bh }));
      H = 10 + NODES.length * (bh + vgap) - vgap + 10;
    }
    $svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    $svg.setAttribute('height', H);

    const gArrows = svgEl('g');
    const gBoxes = svgEl('g');
    const gText = svgEl('g');
    $svg.append(gArrows, gBoxes, gText);

    boxes.forEach((b, i) => {
      const g = roughRect($svg, b.x, b.y, b.w, b.h, {
        fill: b.fill,
        fillStyle: 'solid',
        seed: 11 + i,
        roughness: 1.3,
      });
      g.classList.add('node');
      gBoxes.append(g);

      const label = svgEl('text', {
        class: 'node-label',
        x: b.x + b.w / 2,
        y: b.y + b.h / 2 + 5,
        'text-anchor': 'middle',
      });
      label.textContent = b.label;
      const sub = svgEl('text', { class: 'node-sub' });
      if (!vertical) {
        sub.setAttribute('x', b.x + b.w / 2);
        sub.setAttribute('y', b.y + b.h + 24);
        sub.setAttribute('text-anchor', 'middle');
      } else {
        sub.setAttribute('x', b.x + b.w + 16);
        sub.setAttribute('y', b.y + b.h / 2 + 6);
      }
      sub.textContent = b.sub;
      gText.append(label, sub);

      const nb = boxes[i + 1];
      if (!nb) return;
      let pts;
      let head;
      if (!vertical) {
        const y = b.y + b.h / 2;
        const x1 = b.x + b.w + 5;
        const x2 = nb.x - 6;
        pts = [
          [x1, y + 2],
          [(x1 + x2) / 2, y - 4],
          [x2, y],
        ];
        head = [
          [x2 - 8, y - 6],
          [x2, y],
          [x2 - 8, y + 6],
        ];
      } else {
        const x = b.x + b.w / 2;
        const y1 = b.y + b.h + 4;
        const y2 = nb.y - 5;
        pts = [
          [x - 2, y1],
          [x + 5, (y1 + y2) / 2],
          [x, y2],
        ];
        head = [
          [x - 6, y2 - 8],
          [x, y2],
          [x + 6, y2 - 8],
        ];
      }
      gArrows.append(roughCurve($svg, pts, { seed: 30 + i }));
      gArrows.append(roughLine($svg, head[0][0], head[0][1], head[1][0], head[1][1], { seed: 40 + i }));
      gArrows.append(roughLine($svg, head[1][0], head[1][1], head[2][0], head[2][1], { seed: 50 + i }));
    });

    // the little tear hops from box to box
    let d = '';
    boxes.forEach((b, i) => {
      if (!vertical) {
        const x = b.x + b.w / 2;
        const y = b.y - 10;
        if (i === 0) d += `M${x} ${y}`;
        else {
          const px = boxes[i - 1].x + boxes[i - 1].w / 2;
          d += ` Q${(px + x) / 2} ${y - 44} ${x} ${y}`;
        }
      } else {
        const x = b.x - 14;
        const y = b.y + b.h / 2;
        if (i === 0) d += `M${x} ${y}`;
        else {
          const py = boxes[i - 1].y + boxes[i - 1].h / 2;
          d += ` Q${x - 26} ${(py + y) / 2} ${x} ${y}`;
        }
      }
    });
    const hopPath = svgEl('path', { d, fill: 'none', stroke: 'none' });
    const tear = svgEl('path', { d: TEAR, class: 'tear' });
    const tearG = svgEl('g');
    tearG.append(tear);
    $svg.append(hopPath, tearG);

    if (motion) {
      const { translateX, translateY } = animeSvg.createMotionPath(hopPath);
      tearAnim = animate(tearG, {
        translateX,
        translateY,
        duration: 1000 * (NODES.length - 1),
        ease: 'inOutSine',
        loop: true,
        loopDelay: 900,
        autoplay: drawn || !animateIn,
      });
    } else {
      const p = hopPath.getPointAtLength(0);
      tearG.setAttribute('transform', `translate(${p.x} ${p.y})`);
    }

    if (animateIn && motion && !drawn) {
      const strokes = $svg.querySelectorAll('path[fill="none"]:not([stroke="none"])');
      const fills = $svg.querySelectorAll('.node path:not([fill="none"])');
      const drawables = animeSvg.createDrawable(strokes);
      utils.set(drawables, { draw: '0 0' });
      utils.set([fills, gText.children, tearG], { opacity: 0 });
      onScroll({
        target: $svg,
        enter: 'bottom-=60 top',
        repeat: false,
        onEnter: () => {
          if (drawn) return;
          drawn = true;
          animate(drawables, { draw: ['0 0', '0 1'], duration: 700, delay: stagger(45), ease: 'outQuad' });
          animate(fills, { opacity: [0, 1], duration: 500, delay: stagger(120, { start: 200 }) });
          animate(gText.children, { opacity: [0, 1], duration: 400, delay: stagger(60, { start: 400 }) });
          animate(tearG, { opacity: [0, 1], duration: 300, delay: 1200, onComplete: () => tearAnim?.play() });
        },
      });
    }
  }

  render(true);
  let t;
  new ResizeObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => render(false), 150);
  }).observe($svg.parentElement);
}
