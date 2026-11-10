import { esc } from '../lib/markup.js';

export function initDialogs({ wm, commands }) {
  const $ = (id) => document.getElementById(id);
  const $title = $('t-msg');
  const $icon = $('msg-icon').firstElementChild;
  const $body = $('msg-body');
  const $buttons = $('msg-buttons');

  function msgbox({ title, icon = 'ic-info', html, buttons = [{ label: 'OK' }] }) {
    $title.textContent = title;
    $icon.setAttribute('href', `#${icon}`);
    $('win-msg').dataset.icon = icon;
    $('win-msg').querySelector('.titlebar__icon use').setAttribute('href', `#${icon}`);
    $body.innerHTML = html;
    $buttons.replaceChildren(
      ...buttons.map((b, i) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `btn${i === 0 ? ' btn--default' : ''}`;
        el.textContent = b.label;
        el.addEventListener('click', () => {
          wm.close('msg');
          b.action?.();
        });
        return el;
      }),
    );
    wm.open('msg');
    $buttons.firstElementChild.focus({ preventScroll: true });
  }

  function about(app, icon) {
    msgbox({
      title: `About ${app}`,
      icon,
      html:
        `<p class="instruction">${esc(app)}</p>` +
        `<p>chiikabu.moe, ${new Date().getFullYear()} edition.</p>` +
        `<p class="fine">This is a web page drawn to look like Windows Vista. It isn't made by, or affiliated with, Microsoft.</p>`,
    });
  }

  const $run = $('run-form');
  const $input = $('run-input');

  function run(text) {
    const cmd = text.trim().toLowerCase().replace(/\.exe$/, '');
    if (!cmd) return;
    const hit = commands[cmd];
    if (hit) return hit();
    if (/^https?:\/\//.test(cmd)) return window.open(text.trim(), '_blank', 'noopener');
    msgbox({
      title: text.trim(),
      icon: 'ic-error',
      html: `<p>Windows cannot find '${esc(text.trim())}'. Make sure you typed the name correctly, and then try again.</p>`,
    });
  }

  $run.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $input.value;
    wm.close('run');
    $input.value = '';
    run(text);
  });
  $('win-run').addEventListener('wm:state', (e) => {
    if (e.detail === 'open') setTimeout(() => $input.focus({ preventScroll: true }), 50);
  });

  return { msgbox, about, run, commands };
}
