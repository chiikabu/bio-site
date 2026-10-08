import { animate, utils, spring } from 'animejs';
import { zonedParts, zoneOffset } from '../lib/time.js';
import { roughCircle, roughLine } from './sketch.js';

const MOODS = [
  [0, "it's the middle of the night here. if i'm online, tell me to sleep"],
  [4, "super early. i'm asleep (hopefully)"],
  [7, 'morning. booting up slowly'],
  [11, 'daytime! probably poking at something'],
  [17, 'evening. good time to say hi'],
  [21, 'late night. this is when the weird commits happen'],
];

function moodFor(h) {
  let line = MOODS[0][1];
  for (const [from, text] of MOODS) if (h >= from) line = text;
  return line;
}

function hoursWords(mins) {
  const h = Math.abs(mins) / 60;
  const whole = Math.floor(h);
  const half = h - whole >= 0.5;
  const n = half ? (whole ? `${whole}½` : '½') : `${whole}`;
  return `${n} hour${h === 1 ? '' : 's'}`;
}

export function initClock({ timezone, motion }) {
  const face = document.querySelector('.clock__rough');
  const svg = face.ownerSVGElement;
  face.append(roughCircle(svg, 50, 50, 88, { fill: '#fffbe0', fillStyle: 'solid', seed: 4 }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r1 = i % 3 === 0 ? 33 : 36;
    face.append(
      roughLine(svg, 50 + Math.sin(a) * r1, 50 - Math.cos(a) * r1, 50 + Math.sin(a) * 40, 50 - Math.cos(a) * 40, {
        strokeWidth: i % 3 === 0 ? 2.2 : 1.4,
        roughness: 0.6,
        seed: i + 1,
      }),
    );
  }

  const $h = document.getElementById('hand-h');
  const $m = document.getElementById('hand-m');
  const $s = document.getElementById('hand-s');
  const $time = document.getElementById('clock-time');
  const $zone = document.getElementById('clock-zone');
  const $mood = document.getElementById('clock-mood');
  const $diff = document.getElementById('clock-diff');

  // keep the second hand's angle growing forever so it never spins backwards at :00
  let secTurns = 0;
  let lastS = -1;
  let lastMood = '';

  function tick() {
    const now = new Date();
    const t = zonedParts(timezone, now);
    const h12 = t.h % 12 || 12;
    $time.innerHTML = `${h12}:${String(t.m).padStart(2, '0')}<small>${t.h < 12 ? 'am' : 'pm'}</small>`;
    $zone.textContent = `pacific time · ${t.abbr} · ${t.weekday}`;
    $time.setAttribute('aria-label', `${h12}:${String(t.m).padStart(2, '0')} ${t.h < 12 ? 'am' : 'pm'} pacific time`);

    const mood = moodFor(t.h);
    if (mood !== lastMood) {
      $mood.textContent = mood;
      lastMood = mood;
    }

    if (lastS !== -1 && t.s < lastS) secTurns += 1;
    const sDeg = secTurns * 360 + t.s * 6;
    const mDeg = (t.m + t.s / 60) * 6;
    const hDeg = ((t.h % 12) + t.m / 60) * 30;
    if (lastS === -1 || !motion) {
      utils.set($s, { rotate: sDeg });
    } else {
      animate($s, { rotate: sDeg, ease: spring({ bounce: 0.55, duration: 280 }) });
    }
    utils.set($m, { rotate: mDeg });
    utils.set($h, { rotate: hDeg });
    lastS = t.s;

    const mine = zoneOffset(timezone, now);
    const theirs = -now.getTimezoneOffset();
    const diff = theirs - mine;
    $diff.textContent =
      diff === 0
        ? "you're on the same time as me. hi neighbor!"
        : `you're ${hoursWords(diff)} ${diff > 0 ? 'ahead of' : 'behind'} me.`;
  }

  tick();
  // line up with the real second boundary so the hand doesn't drift
  setTimeout(() => {
    tick();
    setInterval(tick, 1000);
  }, 1000 - (Date.now() % 1000));
}
