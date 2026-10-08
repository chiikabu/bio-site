import { ago, agoShort } from '../lib/time.js';

// "3m ago" shouldn't still say 3m ago an hour later
export function startTicker() {
  const tick = () => {
    document.querySelectorAll('[data-ago]').forEach((el) => {
      if (el.dataset.ago) el.textContent = ago(el.dataset.ago);
    });
    document.querySelectorAll('[data-ago-short]').forEach((el) => {
      if (el.dataset.agoShort) el.textContent = agoShort(el.dataset.agoShort);
    });
  };
  setInterval(() => !document.hidden && tick(), 30 * 1000);
  document.addEventListener('visibilitychange', () => !document.hidden && tick());
}
