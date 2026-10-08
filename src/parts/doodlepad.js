import { getStroke } from 'perfect-freehand';

// perfect-freehand gives an outline polygon, this smooths it into a path (straight from their readme)
function outlineToPath(pts) {
  if (!pts.length) return null;
  const d = pts.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...pts[0], 'Q'],
  );
  d.push('Z');
  return new Path2D(d.join(' '));
}

const PEN = { size: 7, thinning: 0.55, smoothing: 0.55, streamline: 0.45 };

// 'ink' follows the theme (light on dark, dark on light), real colors stay put
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const resolve = (c) => (c === 'ink' ? cssVar('--text') : c);

// strokes are stored in 0..1 coords so the pad can resize without losing anything
export function createPad(canvas) {
  const ctx = canvas.getContext('2d');
  const strokes = [];
  let live = null;
  let color = 'ink';
  let onChange = () => {};

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    draw();
  }

  function paint(c, w, h, s) {
    const pts = s.points.map(([x, y, p]) => [x * w, y * h, p]);
    const outline = getStroke(pts, { ...PEN, size: PEN.size * (w / 480), simulatePressure: s.simulate, last: s.done });
    const path = outlineToPath(outline);
    if (!path) return;
    c.fillStyle = resolve(s.color);
    c.fill(path);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokes) paint(ctx, canvas.width, canvas.height, s);
    if (live) paint(ctx, canvas.width, canvas.height, live);
  }

  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.pressure || 0.5];
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    live = { color, points: [point(e)], simulate: e.pointerType !== 'pen', done: false };
    draw();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!live) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) live.points.push(point(ev));
    draw();
  });

  const end = () => {
    if (!live) return;
    live.done = true;
    strokes.push(live);
    live = null;
    draw();
    onChange();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  new ResizeObserver(size).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    setColor(c) {
      color = c;
    },
    undo() {
      strokes.pop();
      draw();
      onChange();
    },
    clear() {
      strokes.length = 0;
      draw();
      onChange();
    },
    isEmpty: () => strokes.length === 0,
    onChange(fn) {
      onChange = fn;
    },
    // flattened onto the current page color so it looks the way it did while drawing
    toDataURL() {
      const W = 800;
      const H = 600;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = cssVar('--raise') || '#1f1b1c';
      x.fillRect(0, 0, W, H);
      for (const s of strokes) paint(x, W, H, s);
      return c.toDataURL('image/png');
    },
  };
}
