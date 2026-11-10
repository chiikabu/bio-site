import { bindMenubar } from '../../desktop/menu.js';
import { TOOLS, PALETTE, CLOSED_SHAPES, SELECTION_TOOLS, optionsMarkup, optionsLayout } from './tools.js';
import { createSheet } from './sheet.js';
import { createHistory } from './history.js';
import { createSelection } from './selection.js';
import * as raster from './raster.js';

const DEFAULT_SIZE = { width: 400, height: 300 };
const MAX_SIZE = { width: 640, height: 480 };
const MIN_SIZE = 8;
const SPRAY_INTERVAL_MS = 25;
const POLYGON_CLOSE_DISTANCE = 5;
const TEXT_FONT = "Tahoma, 'Segoe UI', sans-serif";
const RIGHT_BUTTON = 2;
const SEND_OUTCOMES = {
  sent: 'Sent. Thank you!',
  slow: 'Too many notes at once. Try again in a minute.',
  failed: "That didn't go through. Try again in a bit.",
};

export function createPaint({ wm, dialogs, canSend, onSend, onAttach }) {
  const $ = (id) => document.getElementById(id);
  const $canvas = $('pad');
  const $sheet = $('paint-sheet');
  const $tools = $('paint-tools');
  const $options = $('paint-opts');
  const $palette = $('paint-palette');
  const $colorPicker = $('paint-picker');
  const $help = $('paint-help');
  const $position = $('paint-pos');
  const $sendNow = $('paint-send-now');
  const $from = $('paint-from');

  const colors = { foreground: '#000000', background: '#ffffff' };
  const settings = { lineWidth: 1, eraserSize: 8, brushSize: 4, brushIsSquare: false, sprayRadius: 9, fillStyle: 'outline', zoom: 2, textSize: 14 };
  const panels = { tools: $('paint-side'), colors: $('paint-colors'), status: $('paint-status') };

  const sheet = createSheet({ canvas: $canvas, overlay: $('pad-over'), $sheet, $size: $('paint-dim'), backgroundColor: () => colors.background });
  const history = createHistory(sheet);
  const selection = createSelection({ sheet, history, backgroundColor: () => colors.background, isOnScreen: () => wm.isActive('paint') });
  const { ctx } = sheet;

  let tool = 'pencil';
  let gesture = null;
  let pending = null;
  let $textEntry = null;
  let sprayTimer = 0;
  let swatchBeingEdited = null;

  function setColors(foreground, background) {
    colors.foreground = foreground;
    colors.background = background;
    $('paint-fg').style.background = foreground;
    $('paint-bg').style.background = background;
  }

  function drawShape(points, { primary, secondary }) {
    if (settings.fillStyle === 'both') raster.fillPolygon(ctx, points, secondary);
    if (settings.fillStyle === 'solid') raster.fillPolygon(ctx, points, primary);
    raster.strokePath(ctx, points, settings.lineWidth, primary, { closed: true });
  }

  function constrain(from, to, event, { square = false } = {}) {
    if (!event.shiftKey) return to;
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const longest = Math.max(Math.abs(dx), Math.abs(dy));
    if (square) return [from[0] + Math.sign(dx || 1) * longest, from[1] + Math.sign(dy || 1) * longest];
    if (Math.abs(dx) > Math.abs(dy) * 2) return [to[0], from[1]];
    if (Math.abs(dy) > Math.abs(dx) * 2) return [from[0], to[1]];
    return [from[0] + Math.sign(dx) * longest, from[1] + Math.sign(dy) * longest];
  }

  function pointsAlong(event) {
    const events = event.getCoalescedEvents?.() || [];
    return (events.length ? events : [event]).map((each) => sheet.clamp(sheet.pointFromEvent(each)));
  }

  function commitText() {
    const entry = $textEntry;
    if (!entry) return;
    $textEntry = null;
    if (entry.value) {
      history.remember();
      ctx.font = `${settings.textSize}px ${TEXT_FONT}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = colors.foreground;
      ctx.fillText(entry.value, Number(entry.dataset.x), Number(entry.dataset.y));
    }
    entry.remove();
  }

  function cancelText() {
    $textEntry?.remove();
    $textEntry = null;
  }

  function startText([x, y]) {
    $textEntry = document.createElement('input');
    $textEntry.className = 'paint__text';
    $textEntry.style.left = `${x * sheet.zoom}px`;
    $textEntry.style.top = `${y * sheet.zoom}px`;
    $textEntry.style.font = `${settings.textSize * sheet.zoom}px ${TEXT_FONT}`;
    $textEntry.style.color = colors.foreground;
    $textEntry.dataset.x = x;
    $textEntry.dataset.y = y;
    $textEntry.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') commitText();
      if (event.key === 'Escape') cancelText();
    });
    $textEntry.addEventListener('blur', commitText);
    $sheet.append($textEntry);
    const entry = $textEntry;
    setTimeout(() => entry.focus());
  }

  function drawPending(previewPoint) {
    ctx.putImageData(pending.base, 0, 0);
    if (pending.tool === 'curve') {
      const control1 = pending.control1 || pending.start;
      const control2 = pending.control2 || pending.control1 || pending.end;
      raster.drawBezier(ctx, pending.start, control1, control2, pending.end, settings.lineWidth, pending.primary);
    } else {
      const points = previewPoint ? [...pending.points, previewPoint] : pending.points;
      raster.strokePath(ctx, points, settings.lineWidth, pending.primary);
    }
  }

  function finishPending() {
    if (!pending) return;
    const isPolygon = pending.tool === 'polygon' && pending.points.length > 2;
    if (isPolygon) {
      ctx.putImageData(pending.base, 0, 0);
      drawShape(pending.points, pending);
    } else drawPending();
    pending = null;
  }

  function finishEverything() {
    finishPending();
    commitText();
    selection.commit();
  }

  function abandonEverything() {
    if (pending) ctx.putImageData(pending.base, 0, 0);
    pending = null;
    gesture = null;
    cancelText();
    selection.discard();
  }

  const freehand = (drawSegment) => ({
    press(current) {
      history.remember();
      drawSegment(current.start, current.start, current);
    },
    drag(current, point, event) {
      for (const next of pointsAlong(event)) {
        drawSegment(current.last, next, current);
        current.last = next;
      }
    },
  });

  const rubberBand = (draw, { square }) => ({
    press(current) {
      history.remember();
      current.base = ctx.getImageData(0, 0, sheet.width, sheet.height);
    },
    drag(current, point, event) {
      const end = constrain(current.start, point, event, { square });
      ctx.putImageData(current.base, 0, 0);
      sheet.showSize(Math.abs(end[0] - current.start[0]) + 1, Math.abs(end[1] - current.start[1]) + 1);
      draw(current.start, end, current);
    },
    release: () => sheet.showNaturalSize(),
  });

  const closedShape = (pointsBetween) => rubberBand((from, to, current) => drawShape(pointsBetween(from, to), current), { square: true });

  const selectionTool = ({ lasso }) => ({
    press(current) {
      if (selection.contains(current.start)) {
        selection.lift();
        current.grab = selection.offsetFrom(current.start);
      } else {
        selection.commit();
        if (lasso) current.lasso = [current.start];
      }
    },
    drag(current, point, event) {
      if (current.grab) return selection.moveTo(point[0] - current.grab.dx, point[1] - current.grab.dy);
      if (current.lasso) {
        current.lasso.push(point);
        return selection.previewLasso(current.lasso);
      }
      selection.setRectangle(current.start, constrain(current.start, point, event, { square: true }));
      const { width, height } = selection.size();
      sheet.showSize(width, height);
    },
    release(current) {
      sheet.showNaturalSize();
      if (current.grab) return;
      if (current.lasso) return selection.setLasso(current.lasso);
      const size = selection.size();
      if (size && (size.width < 2 || size.height < 2)) selection.discard();
    },
  });

  const handlers = {
    pencil: freehand((from, to, current) => raster.drawLine(ctx, from, to, 1, current.primary)),
    brush: freehand((from, to, current) => raster.drawLine(ctx, from, to, settings.brushSize, current.primary, !settings.brushIsSquare)),
    eraser: freehand((from, to) => raster.drawLine(ctx, from, to, settings.eraserSize, colors.background, false)),
    line: rubberBand((from, to, current) => raster.drawLine(ctx, from, to, settings.lineWidth, current.primary, settings.lineWidth === 1), { square: false }),
    rect: closedShape(raster.rectanglePoints),
    ellipse: closedShape(raster.ellipsePoints),
    roundrect: closedShape(raster.roundedRectanglePoints),
    select: selectionTool({ lasso: false }),
    freeselect: selectionTool({ lasso: true }),

    airbrush: {
      press(current) {
        history.remember();
        const puff = () => raster.sprayDots(ctx, current.last, settings.sprayRadius, current.primary);
        puff();
        sprayTimer = setInterval(puff, SPRAY_INTERVAL_MS);
      },
      drag: (current, point) => (current.last = point),
      release: () => clearInterval(sprayTimer),
    },

    fill: {
      instant: true,
      press(current) {
        history.remember();
        raster.floodFill(ctx, ...current.start, current.primary);
      },
    },

    picker: {
      instant: true,
      press(current, event) {
        const picked = raster.colorAt(ctx, ...current.start);
        if (event.button === RIGHT_BUTTON) setColors(colors.foreground, picked);
        else setColors(picked, colors.background);
      },
    },

    magnifier: {
      instant: true,
      press(current, event) {
        const zoomOut = event.button === RIGHT_BUTTON || sheet.zoom !== 1;
        setZoom(zoomOut ? 1 : Math.max(2, settings.zoom));
      },
    },

    text: {
      instant: true,
      press: (current) => startText(current.start),
    },

    curve: {
      press(current) {
        if (pending) return pending.bends++;
        history.remember();
        pending = { tool: 'curve', base: ctx.getImageData(0, 0, sheet.width, sheet.height), start: current.start, end: current.start, bends: 0, primary: current.primary };
      },
      drag(current, point, event) {
        if (pending.bends === 0) pending.end = constrain(pending.start, point, event);
        else if (pending.bends === 1) pending.control1 = point;
        else pending.control2 = point;
        drawPending();
      },
      release() {
        if (pending.bends >= 2) finishPending();
      },
    },

    polygon: {
      press(current) {
        if (pending) return;
        history.remember();
        pending = { tool: 'polygon', base: ctx.getImageData(0, 0, sheet.width, sheet.height), points: [current.start], primary: current.primary, secondary: current.secondary };
      },
      drag(current, point, event) {
        drawPending(constrain(pending.points.at(-1), point, event));
      },
      release(current, point, event) {
        const corner = constrain(pending.points.at(-1), point, event);
        const [firstX, firstY] = pending.points[0];
        const closesTheShape = pending.points.length > 2 && Math.abs(corner[0] - firstX) < POLYGON_CLOSE_DISTANCE && Math.abs(corner[1] - firstY) < POLYGON_CLOSE_DISTANCE;
        if (closesTheShape) return finishPending();
        pending.points.push(corner);
        drawPending();
      },
    },
  };

  function onPointerDown(event) {
    if (event.button !== 0 && event.button !== RIGHT_BUTTON) return;
    event.preventDefault();
    commitText();
    if (!SELECTION_TOOLS.includes(tool)) selection.commit();
    if (pending && pending.tool !== tool) finishPending();

    const start = sheet.clamp(sheet.pointFromEvent(event));
    const usesBackground = event.button === RIGHT_BUTTON;
    const current = {
      start,
      last: start,
      primary: usesBackground ? colors.background : colors.foreground,
      secondary: usesBackground ? colors.foreground : colors.background,
    };
    const handler = handlers[tool];
    if (!handler.instant) {
      $canvas.setPointerCapture(event.pointerId);
      gesture = current;
    }
    handler.press(current, event);
  }

  function onPointerMove(event) {
    const point = sheet.pointFromEvent(event);
    $position.textContent = sheet.contains(point) ? `${point[0]},${point[1]}` : '';
    if (gesture) handlers[tool].drag?.(gesture, sheet.clamp(point), event);
  }

  function onPointerUp(event) {
    if (!gesture) return;
    const finished = gesture;
    gesture = null;
    handlers[tool].release?.(finished, sheet.clamp(sheet.pointFromEvent(event)), event);
  }

  function startCanvasResize(handle, downEvent) {
    downEvent.preventDefault();
    finishEverything();
    handle.setPointerCapture(downEvent.pointerId);
    const edges = handle.dataset.resize;
    const start = { width: sheet.width, height: sheet.height };
    let next = start;

    const move = (event) => {
      const grownWidth = Math.round(start.width + (event.clientX - downEvent.clientX) / sheet.zoom);
      const grownHeight = Math.round(start.height + (event.clientY - downEvent.clientY) / sheet.zoom);
      next = {
        width: edges.includes('e') ? Math.min(MAX_SIZE.width, Math.max(MIN_SIZE, grownWidth)) : start.width,
        height: edges.includes('s') ? Math.min(MAX_SIZE.height, Math.max(MIN_SIZE, grownHeight)) : start.height,
      };
      $sheet.style.setProperty('--ghost-w', `${next.width * sheet.zoom}px`);
      $sheet.style.setProperty('--ghost-h', `${next.height * sheet.zoom}px`);
      $sheet.classList.add('is-resizing');
      sheet.showSize(next.width, next.height);
    };
    const drop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', drop);
      $sheet.classList.remove('is-resizing');
      if (next.width === start.width && next.height === start.height) return;
      history.remember();
      sheet.resize(next.width, next.height, { keepPicture: true });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', drop);
  }

  function paintOptions() {
    $options.innerHTML = optionsMarkup(tool, settings, sheet.zoom);
    $options.dataset.for = optionsLayout(tool);
  }

  function setZoom(level) {
    sheet.setZoom(level);
    selection.repaint();
    paintOptions();
  }

  function chooseOption(button) {
    const value = Number.isNaN(Number(button.dataset.value)) ? button.dataset.value : Number(button.dataset.value);
    const name = button.dataset.setting;
    if (name === 'roundBrush') Object.assign(settings, { brushSize: value, brushIsSquare: false });
    else if (name === 'squareBrush') Object.assign(settings, { brushSize: value, brushIsSquare: true });
    else settings[name] = value;
    if (name === 'zoom') return setZoom(value);
    paintOptions();
  }

  function setTool(next) {
    if (next !== tool) {
      finishPending();
      commitText();
      if (!SELECTION_TOOLS.includes(next)) selection.commit();
    }
    tool = next;
    for (const button of $tools.children) button.setAttribute('aria-checked', String(button.dataset.tool === tool));
    $canvas.dataset.tool = tool;
    $help.textContent = TOOLS.find((each) => each.id === tool).help;
    paintOptions();
  }

  function buildToolBox() {
    for (const each of TOOLS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.tool = each.id;
      button.title = each.label;
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-label', each.label);
      button.innerHTML = each.icon;
      $tools.append(button);
    }
  }

  function buildPalette() {
    for (const color of PALETTE) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.style.background = color;
      swatch.dataset.color = color;
      swatch.setAttribute('aria-label', color);
      $palette.append(swatch);
    }
  }

  function editColor(swatch) {
    swatchBeingEdited = swatch;
    $colorPicker.value = swatch?.dataset.color || colors.foreground;
    $colorPicker.click();
  }

  function applyPickedColor() {
    if (swatchBeingEdited) {
      swatchBeingEdited.dataset.color = $colorPicker.value;
      swatchBeingEdited.style.background = $colorPicker.value;
    }
    setColors($colorPicker.value, colors.background);
  }

  function redrawWhole(draw, { swapDimensions = false } = {}) {
    finishEverything();
    history.remember();
    const before = sheet.copyPicture();
    if (swapDimensions) sheet.resize(sheet.height, sheet.width);
    ctx.save();
    draw(before);
    ctx.restore();
  }

  const picture = {
    flipHorizontal: () =>
      redrawWhole((before) => {
        ctx.translate(sheet.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(before, 0, 0);
      }),
    flipVertical: () =>
      redrawWhole((before) => {
        ctx.translate(0, sheet.height);
        ctx.scale(1, -1);
        ctx.drawImage(before, 0, 0);
      }),
    rotate: () =>
      redrawWhole(
        (before) => {
          ctx.translate(sheet.width, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(before, 0, 0);
        },
        { swapDimensions: true },
      ),
    invert() {
      finishEverything();
      history.remember();
      raster.invertColors(ctx);
    },
    clear() {
      finishEverything();
      history.remember();
      sheet.fillBackground();
    },
  };

  function toDataURL() {
    finishEverything();
    const isSmall = sheet.width <= DEFAULT_SIZE.width && sheet.height <= DEFAULT_SIZE.height;
    const scale = isSmall ? 2 : 1;
    const output = Object.assign(document.createElement('canvas'), { width: sheet.width * scale, height: sheet.height * scale });
    const outputCtx = output.getContext('2d');
    outputCtx.imageSmoothingEnabled = false;
    outputCtx.drawImage($canvas, 0, 0, output.width, output.height);
    return output.toDataURL('image/png');
  }

  function saveAsPng() {
    const link = document.createElement('a');
    link.href = toDataURL();
    link.download = 'untitled.png';
    link.click();
  }

  const sender = () => $from.value.trim();

  async function sendNow() {
    if (!history.hasChanges()) return void ($help.textContent = 'Draw something first.');
    $sendNow.disabled = true;
    $help.textContent = 'Sending…';
    const outcome = await onSend(toDataURL(), sender());
    $help.textContent = SEND_OUTCOMES[outcome];
    $sendNow.disabled = false;
    if (outcome === 'sent') dialogs.msgbox({ title: 'Paint', icon: 'ic-mail', html: '<p>Your drawing is on its way to chiikabu. Thank you!</p>' });
  }

  function addMessage() {
    onAttach(toDataURL(), sender());
  }

  function startFresh() {
    abandonEverything();
    history.reset();
    sheet.resize(DEFAULT_SIZE.width, DEFAULT_SIZE.height);
  }

  function newPicture() {
    if (!history.hasChanges()) return startFresh();
    dialogs.msgbox({
      title: 'Paint',
      icon: 'ic-paint',
      html: '<p>Save changes to untitled?</p>',
      buttons: [{ label: 'Save', action: () => (saveAsPng(), startFresh()) }, { label: "Don't Save", action: startFresh }, { label: 'Cancel' }],
    });
  }

  function undo() {
    abandonEverything();
    history.undo();
  }

  function redo() {
    abandonEverything();
    history.redo();
  }

  function cut() {
    selection.copy();
    selection.erase();
  }

  function paste() {
    if (!selection.hasClipboard()) return;
    finishEverything();
    selection.paste();
    setTool('select');
  }

  function selectAll() {
    finishEverything();
    selection.selectAll();
    setTool('select');
  }

  function togglePanel(name) {
    panels[name].hidden = !panels[name].hidden;
  }

  const zoomItem = (label, level) => ({ label, checked: sheet.zoom === level, action: () => setZoom(level) });

  bindMenubar(document.querySelector('[data-menubar="paint"]'), {
    file: () => [
      { label: 'New', action: newPicture },
      { label: 'Save As...', key: 'Ctrl+S', action: saveAsPng },
      '-',
      { label: 'Send to chiikabu', disabled: !canSend(), action: sendNow },
      { label: 'Send with a Message...', disabled: !canSend(), action: addMessage },
      '-',
      { label: 'Exit', key: 'Alt+F4', action: () => wm.close('paint') },
    ],
    edit: () => [
      { label: 'Undo', key: 'Ctrl+Z', disabled: !history.canUndo(), action: undo },
      { label: 'Repeat', key: 'Ctrl+Y', disabled: !history.canRedo(), action: redo },
      '-',
      { label: 'Cut', key: 'Ctrl+X', disabled: !selection.exists(), action: cut },
      { label: 'Copy', key: 'Ctrl+C', disabled: !selection.exists(), action: selection.copy },
      { label: 'Paste', key: 'Ctrl+V', disabled: !selection.hasClipboard(), action: paste },
      { label: 'Clear Selection', key: 'Del', disabled: !selection.exists(), action: selection.erase },
      { label: 'Select All', key: 'Ctrl+A', action: selectAll },
    ],
    view: () => [
      { label: 'Tool Box', checked: !panels.tools.hidden, action: () => togglePanel('tools') },
      { label: 'Color Box', checked: !panels.colors.hidden, action: () => togglePanel('colors') },
      { label: 'Status Bar', checked: !panels.status.hidden, action: () => togglePanel('status') },
      '-',
      zoomItem('Normal Size', 1),
      zoomItem('Large Size', 2),
      zoomItem('Zoom to 800%', 8),
      { label: 'Show Grid', checked: sheet.gridWanted, disabled: !sheet.canShowGrid(), action: sheet.toggleGrid },
    ],
    image: () => [
      { label: 'Flip Horizontal', action: picture.flipHorizontal },
      { label: 'Flip Vertical', action: picture.flipVertical },
      { label: 'Rotate 90°', action: picture.rotate },
      '-',
      { label: 'Invert Colors', key: 'Ctrl+I', action: picture.invert },
      { label: 'Clear Image', action: picture.clear },
    ],
    colors: () => [{ label: 'Edit Colors...', action: () => editColor(null) }],
    help: () => [{ label: 'About Paint', action: () => dialogs.about('Paint', 'ic-paint') }],
  });

  const shortcuts = {
    'ctrl+z': undo,
    'ctrl+y': redo,
    'ctrl+shift+z': redo,
    'ctrl+a': selectAll,
    'ctrl+c': selection.copy,
    'ctrl+x': cut,
    'ctrl+v': paste,
    'ctrl+s': saveAsPng,
    'ctrl+i': picture.invert,
    delete: selection.erase,
    escape: abandonEverything,
  };

  function onKeyDown(event) {
    if (!wm.isActive('paint') || event.target.closest?.('input, textarea, select')) return;
    const combo = [(event.ctrlKey || event.metaKey) && 'ctrl', event.shiftKey && 'shift', event.key.toLowerCase()].filter(Boolean).join('+');
    const action = shortcuts[combo];
    if (!action) return;
    event.preventDefault();
    action();
  }

  $canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  $canvas.addEventListener('pointerdown', onPointerDown);
  $canvas.addEventListener('pointermove', onPointerMove);
  $canvas.addEventListener('pointerup', onPointerUp);
  $canvas.addEventListener('pointercancel', onPointerUp);
  $canvas.addEventListener('pointerleave', () => ($position.textContent = ''));
  $canvas.addEventListener('dblclick', () => {
    if (pending?.tool === 'polygon') finishPending();
  });
  $sheet.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('[data-resize]');
    if (handle) startCanvasResize(handle, event);
  });
  $tools.addEventListener('click', (event) => {
    const button = event.target.closest('[data-tool]');
    if (button) setTool(button.dataset.tool);
  });
  $options.addEventListener('click', (event) => {
    const button = event.target.closest('[data-setting]');
    if (button) chooseOption(button);
  });
  $palette.addEventListener('click', (event) => {
    const swatch = event.target.closest('[data-color]');
    if (swatch) setColors(swatch.dataset.color, colors.background);
  });
  $palette.addEventListener('contextmenu', (event) => {
    const swatch = event.target.closest('[data-color]');
    if (!swatch) return;
    event.preventDefault();
    setColors(colors.foreground, swatch.dataset.color);
  });
  $palette.addEventListener('dblclick', (event) => {
    const swatch = event.target.closest('[data-color]');
    if (swatch) editColor(swatch);
  });
  $colorPicker.addEventListener('input', applyPickedColor);
  document.addEventListener('keydown', onKeyDown);
  $sendNow.addEventListener('click', sendNow);
  $('paint-add-note').addEventListener('click', addMessage);
  $('paint-send').hidden = !canSend();

  buildToolBox();
  buildPalette();
  setColors(colors.foreground, colors.background);
  setTool(tool);

  return { toDataURL, isEmpty: () => !history.hasChanges() };
}
