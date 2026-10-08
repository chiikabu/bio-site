import { zonedParts, zoneOffset } from '../lib/time.js';

function hoursWords(mins) {
  const h = Math.abs(mins) / 60;
  const whole = Math.floor(h);
  const n = h - whole >= 0.5 ? (whole ? `${whole}½` : '½') : `${whole}`;
  return `${n} hour${h === 1 ? '' : 's'}`;
}

export function initClock({ timezone }) {
  const $time = document.getElementById('clock');
  const $h = $time.querySelector('.h');
  const $m = $time.querySelector('.m');
  const $ap = $time.querySelector('.ap');
  const $asleep = document.getElementById('asleep');
  const $line = document.getElementById('time');

  function tick() {
    const now = new Date();
    const t = zonedParts(timezone, now);
    $h.textContent = t.h % 12 || 12;
    $m.textContent = String(t.m).padStart(2, '0');
    $ap.textContent = t.h < 12 ? 'am' : 'pm';
    $asleep.textContent = t.h >= 1 && t.h < 8 ? ' probably asleep.' : '';

    const diff = -now.getTimezoneOffset() - zoneOffset(timezone, now);
    $line.title =
      diff === 0 ? "you're on the same time as me" : `you're ${hoursWords(diff)} ${diff > 0 ? 'ahead of' : 'behind'} me`;
  }

  tick();
  setTimeout(() => {
    tick();
    setInterval(tick, 1000);
  }, 1000 - (Date.now() % 1000));
}
