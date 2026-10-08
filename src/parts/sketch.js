import rough from 'roughjs';

export const INK = '#45362f';
const NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

// a pencil loop around an inline element. sized off offsetWidth/Height so a rotated parent doesn't throw it off
export function circleAround(el, { color = '#e5799a', pad = 10, seed = 3 } = {}) {
  const w = el.offsetWidth + pad * 2;
  const h = el.offsetHeight + pad;
  const svg = svgEl('svg', {
    width: w + 12,
    height: h + 12,
    viewBox: `0 0 ${w + 12} ${h + 12}`,
    'aria-hidden': 'true',
  });
  svg.style.left = `${-pad - 6}px`;
  svg.style.top = `${-pad / 2 - 6}px`;
  const rc = rough.svg(svg);
  // open-ended loop, the way you'd actually circle something in pen
  const cx = (w + 12) / 2;
  const cy = (h + 12) / 2;
  const rx = w / 2;
  const ry = h / 2;
  const pts = [];
  for (let a = -0.4; a <= Math.PI * 2 + 0.35; a += 0.18) {
    const wob = 1 + Math.sin(a * 3 + seed) * 0.03;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob * (a > Math.PI * 2 ? 0.9 : 1)]);
  }
  const g = rc.curve(pts, { stroke: color, strokeWidth: 2.2, roughness: 0.9, seed });
  svg.appendChild(g);
  el.appendChild(svg);
  return svg.querySelectorAll('path');
}

// jagged top edge for "torn out of a notebook" paper
export function tear(el) {
  const pts = ['0 100%'];
  let x = 0;
  while (x < 100) {
    pts.push(`${x.toFixed(1)}% ${(15 + Math.random() * 85).toFixed(0)}%`);
    x += 1.2 + Math.random() * 2.6;
  }
  pts.push('100% 40%', '100% 100%');
  el.style.setProperty('--tear', `polygon(${pts.join(',')})`);
}

export function roughCircle(svg, cx, cy, d, opts = {}) {
  const rc = rough.svg(svg);
  return rc.circle(cx, cy, d, { stroke: INK, strokeWidth: 2, roughness: 1.1, ...opts });
}

export function roughRect(svg, x, y, w, h, opts = {}) {
  const rc = rough.svg(svg);
  return rc.rectangle(x, y, w, h, { stroke: INK, strokeWidth: 2, roughness: 1.2, bowing: 1.4, ...opts });
}

export function roughLine(svg, x1, y1, x2, y2, opts = {}) {
  const rc = rough.svg(svg);
  return rc.line(x1, y1, x2, y2, { stroke: INK, strokeWidth: 1.8, roughness: 1, ...opts });
}

export function roughCurve(svg, pts, opts = {}) {
  const rc = rough.svg(svg);
  return rc.curve(pts, { stroke: INK, strokeWidth: 2, roughness: 0.8, ...opts });
}
