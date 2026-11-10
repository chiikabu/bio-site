import { zonedParts, zoneOffset } from '../lib/time.js';

const NS = 'http://www.w3.org/2000/svg';

function hoursWords(mins) {
  const h = Math.abs(mins) / 60;
  const whole = Math.floor(h);
  const n = h - whole >= 0.5 ? (whole ? `${whole}½` : '½') : `${whole}`;
  return `${n} hour${h === 1 ? '' : 's'}`;
}

const isAsleep = (hour) => hour >= 1 && hour < 8;

export function initClock({ timezone }) {
  const $time = document.getElementById('clock');
  const $h = $time.querySelector('.h');
  const $m = $time.querySelector('.m');
  const $ap = $time.querySelector('.ap');
  const $asleep = document.getElementById('asleep');
  const $ahead = document.getElementById('ahead');
  const $tray = document.getElementById('tray-clock');
  const hands = { h: document.getElementById('hand-h'), m: document.getElementById('hand-m'), s: document.getElementById('hand-s') };
  const cal = { dow: document.getElementById('cal-dow'), day: document.getElementById('cal-day'), month: document.getElementById('cal-month') };
  const date = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const $ticks = document.getElementById('clock-ticks');
  for (let i = 0; i < 12; i++) {
    const tick = document.createElementNS(NS, 'path');
    tick.setAttribute('d', i % 3 ? 'M65 16v5' : 'M65 15v9');
    tick.setAttribute('stroke-width', i % 3 ? 1.4 : 2.6);
    tick.setAttribute('transform', `rotate(${i * 30} 65 65)`);
    $ticks.append(tick);
  }

  let lastMinute = -1;

  function tick() {
    const now = new Date();
    const t = zonedParts(timezone, now);
    hands.s.style.transform = `rotate(${t.s * 6}deg)`;
    hands.m.style.transform = `rotate(${(t.m + t.s / 60) * 6}deg)`;
    hands.h.style.transform = `rotate(${((t.h % 12) + t.m / 60) * 30}deg)`;
    if (t.m === lastMinute) return;
    lastMinute = t.m;

    const hour = t.h % 12 || 12;
    const minute = String(t.m).padStart(2, '0');
    const ap = t.h < 12 ? 'AM' : 'PM';
    $h.textContent = hour;
    $m.textContent = minute;
    $ap.textContent = ap;
    $asleep.textContent = isAsleep(t.h) ? ' Probably asleep.' : '';

    const diff = -now.getTimezoneOffset() - zoneOffset(timezone, now);
    const ahead = diff === 0 ? 'Same time as you.' : `You're ${hoursWords(diff)} ${diff > 0 ? 'ahead of' : 'behind'} me.`;
    $ahead.textContent = ahead;

    const parts = Object.fromEntries(date.formatToParts(now).map((p) => [p.type, p.value]));
    cal.dow.textContent = parts.weekday;
    cal.day.textContent = parts.day;
    cal.month.textContent = `${parts.month} ${parts.year}`;

    $tray.textContent = `${hour}:${minute} ${ap}`;
    $tray.dateTime = now.toISOString();
    $tray.title = `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year} · Pacific Time. ${ahead}${isAsleep(t.h) ? ' Probably asleep.' : ''}`;
  }

  tick();
  setTimeout(() => {
    tick();
    setInterval(tick, 1000);
  }, 1000 - (Date.now() % 1000));
}
