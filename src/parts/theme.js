import { animate, svg } from 'animejs';

const MOON = 'M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a8.6 8.6 0 1 0 11 11z';
const SUN = 'M12 7.3a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 1 1 0-9.4z';
const BAR = { dark: '#171415', light: '#f7f2eb' };

export function initTheme({ motion }) {
  const root = document.documentElement;
  const btn = document.getElementById('theme');
  const icon = btn.querySelector('svg');
  const shape = btn.querySelector('.theme__shape');
  const rays = btn.querySelector('.theme__rays');
  const bar = document.querySelector('meta[name="theme-color"]');

  // invisible copies of both shapes for morphTo to read points from
  const ghost = (d) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    p.setAttribute('visibility', 'hidden');
    icon.append(p);
    return p;
  };
  const shapes = { dark: ghost(MOON), light: ghost(SUN) };

  const label = (t) => btn.setAttribute('aria-label', t === 'dark' ? 'switch to light mode' : 'switch to dark mode');
  const current = () => (root.dataset.theme === 'light' ? 'light' : 'dark');

  label(current());
  if (current() === 'light') shape.setAttribute('d', SUN);
  bar.setAttribute('content', BAR[current()]);

  btn.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    root.classList.add('theme-fade');
    root.dataset.theme = next;
    setTimeout(() => root.classList.remove('theme-fade'), 400);
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* fine, it just won't remember */
    }
    label(next);
    bar.setAttribute('content', BAR[next]);

    if (!motion) {
      shape.setAttribute('d', next === 'light' ? SUN : MOON);
      return;
    }
    animate(shape, { d: svg.morphTo(shapes[next], 2), duration: 420, ease: 'inOutQuad' });
    animate(rays, next === 'light'
      ? { opacity: [0, 1], scale: [0.5, 1], rotate: [-45, 0], duration: 420, ease: 'outBack(1.6)' }
      : { opacity: 0, scale: 0.5, rotate: 45, duration: 260, ease: 'inQuad' });
  });
}
