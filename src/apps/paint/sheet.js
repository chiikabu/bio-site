const GRID_FROM_ZOOM = 4;

function cloneCanvas(source) {
  const copy = Object.assign(document.createElement('canvas'), { width: source.width, height: source.height });
  copy.getContext('2d').drawImage(source, 0, 0);
  return copy;
}

export function createSheet({ canvas, overlay, $sheet, $size, backgroundColor }) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const overlayCtx = overlay.getContext('2d');
  let zoom = 1;
  let gridWanted = false;

  function fillBackground() {
    ctx.fillStyle = backgroundColor();
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function layOut() {
    $sheet.style.width = `${canvas.width * zoom}px`;
    $sheet.style.height = `${canvas.height * zoom}px`;
    $sheet.style.setProperty('--z', `${zoom}px`);
    $sheet.classList.toggle('has-grid', gridWanted && zoom >= GRID_FROM_ZOOM);
    showSize(canvas.width, canvas.height);
  }

  function showSize(width, height) {
    $size.textContent = `${width}x${height}`;
  }

  function resize(width, height, { keepPicture = false } = {}) {
    const picture = keepPicture ? cloneCanvas(canvas) : null;
    canvas.width = overlay.width = width;
    canvas.height = overlay.height = height;
    fillBackground();
    if (picture) ctx.drawImage(picture, 0, 0);
    layOut();
  }

  function pointFromEvent(event) {
    const box = canvas.getBoundingClientRect();
    return [Math.floor(((event.clientX - box.left) / box.width) * canvas.width), Math.floor(((event.clientY - box.top) / box.height) * canvas.height)];
  }

  fillBackground();
  layOut();

  return {
    canvas,
    ctx,
    overlayCtx,
    fillBackground,
    resize,
    pointFromEvent,
    showSize,
    get width() {
      return canvas.width;
    },
    get height() {
      return canvas.height;
    },
    get zoom() {
      return zoom;
    },
    get gridWanted() {
      return gridWanted;
    },
    canShowGrid: () => zoom >= GRID_FROM_ZOOM,
    showNaturalSize: () => showSize(canvas.width, canvas.height),
    contains: ([x, y]) => x >= 0 && y >= 0 && x < canvas.width && y < canvas.height,
    clamp: ([x, y]) => [Math.min(canvas.width - 1, Math.max(0, x)), Math.min(canvas.height - 1, Math.max(0, y))],
    copyPicture: () => cloneCanvas(canvas),
    snapshot: () => ({ width: canvas.width, height: canvas.height, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) }),
    restore(snapshot) {
      if (snapshot.width !== canvas.width || snapshot.height !== canvas.height) resize(snapshot.width, snapshot.height);
      ctx.putImageData(snapshot.pixels, 0, 0);
    },
    setZoom(level) {
      zoom = level;
      layOut();
    },
    toggleGrid() {
      gridWanted = !gridWanted;
      layOut();
    },
  };
}
