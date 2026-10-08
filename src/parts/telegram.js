import { animate, createTimeline } from 'animejs';
import { ago } from '../lib/time.js';
import { createPad } from './doodlepad.js';

export function initTelegram({ config, motion }) {
  const tg = config.telegram;
  const relay = config.relay;

  const $form = document.getElementById('note-form');
  const $text = document.getElementById('note-text');
  const $from = document.getElementById('note-from');
  const $send = document.getElementById('note-send');
  const $label = document.getElementById('note-send-label');
  const $plane = $send.querySelector('.plane');
  const $msg = document.getElementById('note-msg');
  const $tabs = $form.querySelector('.note__tabs');
  const $tabWrite = document.getElementById('tab-write');
  const $tabDraw = document.getElementById('tab-draw');
  const $paneWrite = document.getElementById('pane-write');
  const $paneDraw = document.getElementById('pane-draw');
  const hint = relay
    ? "it goes straight to my telegram. leave a name if you'd like a reply."
    : 'this opens telegram with your message filled in.';
  let mode = 'write';
  let pad = null;

  $msg.textContent = hint;

  if (relay) {
    $tabs.hidden = false;
    $from.hidden = false;
    $label.textContent = 'send';
    loadStatus(relay);

    pad = createPad(document.getElementById('pad'));
    document.querySelectorAll('.ink').forEach((b) => {
      b.style.background = b.dataset.ink === 'ink' ? 'var(--text)' : b.dataset.ink;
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
      say(hint);
      if (motion) animate(draw ? $paneDraw : $paneWrite, { opacity: [0, 1], duration: 220, ease: 'outQuad' });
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
  }

  // the little plane in the button takes off, then a fresh one drops back in
  function fly() {
    if (!motion) return;
    createTimeline()
      .add($plane, { x: [0, 26], y: [0, -20], rotate: [0, -12], opacity: [1, 0], duration: 380, ease: 'inQuad' })
      .add($plane, { x: [-10, 0], y: [8, 0], rotate: 0, opacity: [0, 1], duration: 320, ease: 'outQuad' }, '+=250');
  }

  $form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($form.elements.website.value) return; // bots fill in hidden fields, people don't
    const message = $text.value.trim();

    if (!relay) {
      window.open(`https://t.me/${tg}${message ? `?text=${encodeURIComponent(message)}` : ''}`, '_blank', 'noopener');
      fly();
      return;
    }

    const body = { from: $from.value.trim(), website: $form.elements.website.value, message };
    if (mode === 'draw') {
      if (pad.isEmpty()) return say('draw something first.');
      body.doodle = pad.toDataURL();
    } else if (!message) {
      return say('write something first.');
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
      say(mode === 'draw' ? 'got it, thank you!' : "sent, thank you! i'll read it soon.");
      if (mode === 'draw') pad.clear();
      else $text.value = '';
    } catch (err) {
      if (err.slow) say('that was a lot of notes at once. try again in a minute?');
      else say(`that didn't go through. <a href="https://t.me/${tg}">message me directly?</a>`, true);
    } finally {
      $send.disabled = false;
    }
  });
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
