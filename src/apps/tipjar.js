export function initTipJar() {
  const $jar = document.getElementById('tipjar');

  async function qrSvg(text) {
    const { default: qrcode } = await import('qrcode-generator');
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges" role="img" aria-label="QR code for the Monero address"><path d="${d}"/></svg>`;
  }

  $jar.addEventListener('click', async (e) => {
    const address = $jar.querySelector('.xmr__addr')?.value;
    if (!address) return;

    const copy = e.target.closest('[data-copy]');
    if (copy) {
      try {
        await navigator.clipboard.writeText(address);
        copy.textContent = 'Copied';
      } catch {
        $jar.querySelector('.xmr__addr').select();
        copy.textContent = 'Press Ctrl+C';
      }
      setTimeout(() => (copy.textContent = 'Copy address'), 1800);
      return;
    }

    const toggle = e.target.closest('[data-qr]');
    if (toggle) {
      const $qr = $jar.querySelector('.xmr__qr');
      const open = $qr.hidden;
      if (open && !$qr.firstChild) $qr.innerHTML = await qrSvg(`monero:${address}`);
      $qr.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('span').textContent = open ? 'Hide QR code' : 'Show QR code';
    }
  });
}
