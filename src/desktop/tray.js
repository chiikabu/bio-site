import { animate } from 'animejs';
import { closeMenu } from './menu.js';
import { ago, zonedParts } from '../lib/time.js';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const pad = (number) => String(number).padStart(2, '0');

function todayIn(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
  return Object.fromEntries(format.formatToParts(new Date()).map((part) => [part.type, Number(part.value)]));
}

function calendarMarkup(timeZone) {
  const today = todayIn(timeZone);
  const firstOfMonth = new Date(Date.UTC(today.year, today.month - 1, 1));
  const daysInMonth = new Date(Date.UTC(today.year, today.month, 0)).getUTCDate();
  const monthName = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(firstOfMonth);
  const cells = [...Array(firstOfMonth.getUTCDay()).fill(''), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  const header = WEEKDAYS.map((day) => `<th>${day}</th>`).join('');
  const body = weeks.map((week) => `<tr>${week.map((day) => `<td${day === today.day ? ' class="is-today"' : ''}>${day}</td>`).join('')}</tr>`).join('');
  return `<table class="cal"><caption>${monthName}</caption><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
}

function clockText(timeZone) {
  const now = zonedParts(timeZone);
  return `${now.h % 12 || 12}:${pad(now.m)}:${pad(now.s)} ${now.h < 12 ? 'AM' : 'PM'}`;
}

export function initTray({ config, motion }) {
  const $ = (id) => document.getElementById(id);
  const $flyout = $('flyout');
  const volume = { level: 67, muted: false };
  let owner = null;
  let ticker = null;

  function close() {
    $flyout.hidden = true;
    owner = null;
    clearInterval(ticker);
  }

  function toggle(button, markup, afterOpen) {
    const wasOpenForButton = owner === button;
    close();
    closeMenu();
    if (wasOpenForButton) return;
    $flyout.innerHTML = markup;
    $flyout.hidden = false;
    owner = button;
    $flyout.style.right = `${Math.max(6, innerWidth - button.getBoundingClientRect().right - 30)}px`;
    if (motion) animate($flyout, { opacity: [0, 1], y: [8, 0], duration: 150, ease: 'outQuad' });
    afterOpen?.();
  }

  function showDateAndTime(button) {
    const longDate = new Intl.DateTimeFormat('en-US', { timeZone: config.timezone, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date());
    toggle(
      button,
      `<p class="flyout__head">${longDate}</p>` +
        `<div class="flyout__clock">${calendarMarkup(config.timezone)}` +
        `<div><b id="fly-time">${clockText(config.timezone)}</b><span>Pacific Time</span><span>${$('ahead').textContent}</span></div></div>`,
      () => (ticker = setInterval(() => ($('fly-time').textContent = clockText(config.timezone)), 1000)),
    );
  }

  function paintSpeaker() {
    $('tray-volume').classList.toggle('is-muted', volume.muted || volume.level === 0);
  }

  function showVolume(button) {
    toggle(
      button,
      `<div class="flyout__volume"><output id="fly-vol">${volume.level}</output>` +
        `<input type="range" id="fly-range" min="0" max="100" value="${volume.level}" aria-label="Volume" />` +
        `<button type="button" class="btn" id="fly-mute" aria-pressed="${volume.muted}">${volume.muted ? 'Unmute' : 'Mute'}</button></div>` +
        `<p class="flyout__foot">Mixer</p>`,
      () => {
        $('fly-range').addEventListener('input', (event) => {
          volume.level = Number(event.target.value);
          $('fly-vol').textContent = volume.level;
          paintSpeaker();
        });
        $('fly-mute').addEventListener('click', (event) => {
          volume.muted = !volume.muted;
          event.currentTarget.textContent = volume.muted ? 'Unmute' : 'Mute';
          event.currentTarget.setAttribute('aria-pressed', String(volume.muted));
          paintSpeaker();
        });
      },
    );
  }

  function showNetwork(button) {
    const $live = $('live');
    const isLive = !$live.hidden;
    const access = isLive ? 'Local and Internet' : 'Local only';
    const sync = isLive ? `Live updates on, synced ${ago($live.dataset.at)}` : 'Live updates are off';
    toggle(
      button,
      `<p class="flyout__head">Currently connected to:</p>` +
        `<p class="flyout__net"><svg aria-hidden="true"><use href="#ic-link"/></svg>` +
        `<span><b>${location.host}</b><span>Access: ${access}</span><span>${sync}</span></span></p>`,
    );
  }

  $('tray-time').addEventListener('click', (event) => showDateAndTime(event.currentTarget));
  $('tray-volume').addEventListener('click', (event) => showVolume(event.currentTarget));
  $('tray-network').addEventListener('click', (event) => showNetwork(event.currentTarget));

  document.addEventListener('wm:launch', close);
  document.addEventListener('pointerdown', (event) => {
    if (owner && !event.target.closest('#flyout, .tray__btn')) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
}
