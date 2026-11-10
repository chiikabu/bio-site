import { fillPolygon } from './raster.js';

const ANTS_STEP_MS = 120;
const ANTS_DASH = 4;
const MIN_LASSO_SIZE = 3;

function blankCanvas(width, height) {
  return Object.assign(document.createElement('canvas'), { width, height });
}

export function createSelection({ sheet, history, backgroundColor, isOnScreen }) {
  const { ctx, overlayCtx, canvas } = sheet;
  let area = null;
  let clipboard = null;
  let antsOffset = 0;

  function strokeOutline(color, dashOffset) {
    overlayCtx.strokeStyle = color;
    overlayCtx.lineDashOffset = dashOffset;
    overlayCtx.strokeRect(area.x + 0.5, area.y + 0.5, area.width - 1, area.height - 1);
  }

  function paint() {
    overlayCtx.clearRect(0, 0, canvas.width, canvas.height);
    if (!area) return;
    if (area.pixels) overlayCtx.drawImage(area.pixels, area.x, area.y);
    overlayCtx.save();
    overlayCtx.lineWidth = 1;
    overlayCtx.setLineDash([ANTS_DASH, ANTS_DASH]);
    strokeOutline('#000', -antsOffset);
    strokeOutline('#fff', -antsOffset + ANTS_DASH);
    overlayCtx.restore();
  }

  function cutOutPixels() {
    const pixels = blankCanvas(area.width, area.height);
    const target = pixels.getContext('2d');
    if (area.outline) {
      target.beginPath();
      area.outline.forEach(([x, y], index) => target[index ? 'lineTo' : 'moveTo'](x - area.x, y - area.y));
      target.closePath();
      target.clip();
    }
    target.drawImage(canvas, -area.x, -area.y);
    return pixels;
  }

  function coverWithBackground() {
    if (area.outline) return fillPolygon(ctx, area.outline, backgroundColor());
    ctx.fillStyle = backgroundColor();
    ctx.fillRect(area.x, area.y, area.width, area.height);
  }

  function replace(next) {
    area = next;
    paint();
  }

  setInterval(() => {
    if (!area || !isOnScreen()) return;
    antsOffset = (antsOffset + 1) % (ANTS_DASH * 2);
    paint();
  }, ANTS_STEP_MS);

  return {
    exists: () => !!area,
    hasClipboard: () => !!clipboard,
    size: () => (area ? { width: area.width, height: area.height } : null),
    contains: ([x, y]) => !!area && x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height,
    offsetFrom: ([x, y]) => ({ dx: x - area.x, dy: y - area.y }),
    repaint: paint,

    setRectangle([x0, y0], [x1, y1]) {
      replace({ x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0) + 1, height: Math.abs(y1 - y0) + 1 });
    },

    setLasso(points) {
      const xs = points.map((point) => point[0]);
      const ys = points.map((point) => point[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const width = Math.max(...xs) - x + 1;
      const height = Math.max(...ys) - y + 1;
      replace(width >= MIN_LASSO_SIZE && height >= MIN_LASSO_SIZE ? { x, y, width, height, outline: points } : null);
    },

    previewLasso(points) {
      overlayCtx.clearRect(0, 0, canvas.width, canvas.height);
      overlayCtx.save();
      overlayCtx.strokeStyle = '#000';
      overlayCtx.setLineDash([3, 3]);
      overlayCtx.beginPath();
      points.forEach(([x, y], index) => overlayCtx[index ? 'lineTo' : 'moveTo'](x + 0.5, y + 0.5));
      overlayCtx.stroke();
      overlayCtx.restore();
    },

    selectAll() {
      replace({ x: 0, y: 0, width: canvas.width, height: canvas.height });
    },

    lift() {
      if (area.pixels) return;
      history.remember();
      area.pixels = cutOutPixels();
      coverWithBackground();
    },

    moveTo(x, y) {
      area.x = x;
      area.y = y;
      paint();
    },

    commit() {
      if (area?.pixels) ctx.drawImage(area.pixels, area.x, area.y);
      replace(null);
    },

    discard() {
      replace(null);
    },

    copy() {
      if (!area) return;
      const source = area.pixels || cutOutPixels();
      clipboard = blankCanvas(source.width, source.height);
      clipboard.getContext('2d').drawImage(source, 0, 0);
    },

    erase() {
      if (!area) return;
      if (!area.pixels) {
        history.remember();
        coverWithBackground();
      }
      replace(null);
    },

    paste() {
      if (!clipboard) return;
      history.remember();
      const pixels = blankCanvas(clipboard.width, clipboard.height);
      pixels.getContext('2d').drawImage(clipboard, 0, 0);
      replace({ x: 0, y: 0, width: clipboard.width, height: clipboard.height, pixels });
    },
  };
}
