import { animate, createTimeline } from 'animejs';

export function initMail({ config, motion, openPaint }) {
  const tg = config.telegram;
  const api = config.api;

  const $form = document.getElementById('note-form');
  const $text = document.getElementById('note-text');
  const $from = document.getElementById('note-from');
  const $send = document.getElementById('note-send');
  const $label = document.getElementById('note-send-label');
  const $plane = $send.querySelector('.plane');
  const $msg = document.getElementById('note-msg');
  const $attach = document.getElementById('note-attach');
  const $attachLabel = document.getElementById('note-attach-label');
  const $thumb = document.getElementById('note-thumb');
  const hint = api
    ? "it goes straight to my telegram. leave a name if you'd like a reply."
    : 'this opens telegram with your message filled in.';
  let drawing = '';

  $msg.textContent = hint;

  function setDrawing(dataUrl) {
    drawing = dataUrl || '';
    for (const el of $form.querySelectorAll('[data-attached]')) el.hidden = !drawing;
    if (drawing) $thumb.src = drawing;
    $attachLabel.textContent = drawing ? 'Edit Drawing...' : 'Draw Something...';
  }

  if (api) {
    for (const el of $form.querySelectorAll('[data-from]')) el.hidden = false;
    $label.textContent = 'Send';
    $attach.hidden = false;
    $attach.addEventListener('click', openPaint);
    document.getElementById('note-detach').addEventListener('click', () => setDrawing(''));
  }

  async function deliver({ message = '', from = '', doodle = '' }) {
    const body = { from, message, website: '' };
    if (doodle) body.doodle = doodle;
    const response = await fetch(`${api}/note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (response?.status === 429) return 'slow';
    return response?.ok ? 'sent' : 'failed';
  }

  function say(text, html = false) {
    if (html) $msg.innerHTML = text;
    else $msg.textContent = text;
  }

  function fly() {
    if (!motion) return;
    createTimeline()
      .add($plane, { x: [0, 26], y: [0, -20], rotate: [0, -12], opacity: [1, 0], duration: 380, ease: 'inQuad' })
      .add($plane, { x: [-10, 0], y: [8, 0], rotate: 0, opacity: [0, 1], duration: 320, ease: 'outQuad' }, '+=250');
  }

  $form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($form.elements.website.value) return;
    const message = $text.value.trim();

    if (!api) {
      window.open(`https://t.me/${tg}${message ? `?text=${encodeURIComponent(message)}` : ''}`, '_blank', 'noopener');
      fly();
      return;
    }

    if (!message && !drawing) return say('write or draw something first.');

    $send.disabled = true;
    say('sending…');
    const outcome = await deliver({ message, from: $from.value.trim(), doodle: drawing });
    $send.disabled = false;
    if (outcome === 'slow') return say('that was a lot of notes at once. try again in a minute?');
    if (outcome === 'failed') return say(`that didn't go through. <a href="https://t.me/${tg}">message me directly?</a>`, true);
    fly();
    say(drawing ? 'got it, thank you!' : "sent, thank you! i'll read it soon.");
    $text.value = '';
    setDrawing('');
  });

  return {
    canAttach: () => !!api,
    sendDrawing: (dataUrl, from) => deliver({ doodle: dataUrl, from }),
    attach(dataUrl, from) {
      if (from) $from.value = from;
      setDrawing(dataUrl);
      if (motion) animate($thumb, { scale: [0.6, 1], opacity: [0, 1], duration: 260, ease: 'outBack(1.6)' });
    },
  };
}
