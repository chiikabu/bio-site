import { animate, createTimeline, svg as animeSvg, utils } from 'animejs';
import { ago } from '../lib/time.js';
import { createPad } from './doodlepad.js';
import { svgEl } from './sketch.js';

export function initTelegram({ config, motion }) {
  const tg = config.telegram;
  const relay = config.relay;

  // postage stamp = telegram profile pic (only works if the photo is public), plane doodle otherwise
  const $stamp = document.querySelector('.stamp');
  const $pic = document.getElementById('tg-pic');
  $pic.addEventListener('error', () => $stamp.classList.add('is-fallback'), { once: true });
  $pic.addEventListener('load', () => {
    if ($pic.naturalWidth < 8) $stamp.classList.add('is-fallback');
  });
  $pic.src = `https://t.me/i/userpic/320/${tg}.jpg`;

  const $form = document.getElementById('note-form');
  const $text = document.getElementById('note-text');
  const $from = document.getElementById('note-from');
  const $send = document.getElementById('note-send');
  const $label = document.getElementById('note-send-label');
  const $msg = document.getElementById('note-msg');
  const $tabs = document.querySelector('.tg .tabs');
  const $tabWrite = document.getElementById('tab-write');
  const $tabDraw = document.getElementById('tab-draw');
  const $paneWrite = document.getElementById('pane-write');
  const $paneDraw = document.getElementById('pane-draw');
  let mode = 'write';
  let pad = null;

  if (relay) {
    document.getElementById('tg-intro').textContent =
      "that's the fastest way to reach me. or leave a note (or a doodle!) right here and it pops up in my telegram.";
    $tabs.hidden = false;
    document.querySelector('.tg__from').hidden = false;
    $label.textContent = 'send';
    loadStatus(relay);

    pad = createPad(document.getElementById('pad'));
    document.querySelectorAll('.ink').forEach((b) => {
      b.style.background = b.dataset.ink;
      b.addEventListener('click', () => {
        document.querySelectorAll('.ink').forEach((o) => o.setAttribute('aria-checked', String(o === b)));
        pad.setColor(b.dataset.ink);
      });
    });
    document.getElementById('pad-undo').addEventListener('click', () => pad.undo());
    document.getElementById('pad-clear').addEventListener('click', () => pad.clear());

    const select = (which) => {
      mode = which;
      const draw = which === 'draw';
      $tabWrite.setAttribute('aria-selected', String(!draw));
      $tabDraw.setAttribute('aria-selected', String(draw));
      $tabWrite.tabIndex = draw ? -1 : 0;
      $tabDraw.tabIndex = draw ? 0 : -1;
      $paneWrite.hidden = draw;
      $paneDraw.hidden = !draw;
      $label.textContent = draw ? 'send doodle' : 'send';
      say('');
      if (motion) animate(draw ? $paneDraw : $paneWrite, { opacity: [0, 1], y: [6, 0], duration: 280, ease: 'outQuad' });
    };
    $tabWrite.addEventListener('click', () => select('write'));
    $tabDraw.addEventListener('click', () => select('draw'));
    $tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const next = mode === 'write' ? $tabDraw : $tabWrite;
      next.focus();
      next.click();
    });
  }

  function say(text, html = false) {
    if (html) $msg.innerHTML = text;
    else $msg.textContent = text;
    if (text && motion) animate($msg, { opacity: [0, 1], x: [-6, 0], duration: 300 });
  }

  $form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($form.elements.website.value) return; // bots fill in hidden fields, people don't
    const message = $text.value.trim();

    if (!relay) {
      const url = `https://t.me/${tg}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
      window.open(url, '_blank', 'noopener');
      fly();
      say('opening telegram…');
      return;
    }

    const body = { from: $from.value.trim(), website: $form.elements.website.value };
    if (mode === 'draw') {
      if (pad.isEmpty()) return say('draw something first!');
      body.doodle = pad.toDataURL();
      body.message = message;
    } else {
      if (!message) return say('write something first :)');
      body.message = message;
    }

    $send.disabled = true;
    say('sending…');
    try {
      const res = await fetch(`${relay}/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 429) throw Object.assign(new Error('slow'), { slow: true });
      if (!res.ok) throw new Error(String(res.status));
      fly();
      say(mode === 'draw' ? 'sent! i get to look at it now, thank you ♡' : "sent! thank you, i'll read it soon ♡");
      if (mode === 'draw') pad.clear();
      else $text.value = '';
    } catch (err) {
      if (err.slow) say('whoa, slow down a little. try again in a minute?');
      else say(`hmm, that didn't go through. <a href="https://t.me/${tg}">message me directly?</a>`, true);
    } finally {
      $send.disabled = false;
    }
  });

  // a paper plane does a little loop and leaves through the top of the screen
  function fly() {
    if (!motion) return;
    const from = $send.querySelector('.plane').getBoundingClientRect();
    const vw = window.innerWidth;
    const sx = from.left + from.width / 2;
    const sy = from.top + from.height / 2;
    const layer = svgEl('svg', { width: vw, height: window.innerHeight, 'aria-hidden': 'true' });
    Object.assign(layer.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 50, overflow: 'visible' });
    const dir = sx > vw * 0.6 ? -1 : 1;
    const d = `M${sx} ${sy}
      C${sx + 70 * dir} ${sy - 20} ${sx + 150 * dir} ${sy - 110} ${sx + 95 * dir} ${sy - 165}
      C${sx + 45 * dir} ${sy - 210} ${sx - 25 * dir} ${sy - 140} ${sx + 30 * dir} ${sy - 105}
      C${sx + 120 * dir} ${sy - 50} ${sx + 220 * dir} ${sy - 240} ${dir > 0 ? vw + 80 : -80} ${sy - 420}`;
    const path = svgEl('path', { d, fill: 'none', stroke: '#45362f', 'stroke-width': 1.6, 'stroke-dasharray': '2 7', 'stroke-linecap': 'round', opacity: 0.5 });
    const g = svgEl('g');
    // the doodle's nose points up-right, turn it so it faces along the path
    const inner = svgEl('g', { transform: `rotate(22) translate(-16 -16)` });
    const use = svgEl('use', { href: '#d-plane', width: 32, height: 32 });
    Object.assign(use.style, { fill: '#fff', stroke: '#45362f', strokeWidth: 1.8, strokeLinejoin: 'round' });
    inner.append(use);
    g.append(inner);
    layer.append(path, g);
    document.body.append(layer);

    const trail = animeSvg.createDrawable(path);
    const { translateX, translateY, rotate } = animeSvg.createMotionPath(path);
    utils.set(trail, { draw: '0 0' });
    createTimeline({ onComplete: () => layer.remove() })
      .add(g, { translateX, translateY, rotate, duration: 1500, ease: 'inOutSine' }, 0)
      .add(trail, { draw: ['0 0', '0 1'], duration: 1500, ease: 'inOutSine' }, 0)
      .add(trail, { draw: '1 1', duration: 700, ease: 'inQuad' }, 900);
  }
}

async function loadStatus(relay) {
  try {
    const res = await fetch(`${relay}/status`);
    if (!res.ok) return;
    const s = await res.json();
    if (!s?.text) return;
    document.getElementById('tg-status-text').textContent = s.text;
    document.getElementById('tg-status-when').textContent = s.at ? ago(s.at) : '';
    document.getElementById('tg-status').hidden = false;
  } catch {
    /* no status, no problem */
  }
}
