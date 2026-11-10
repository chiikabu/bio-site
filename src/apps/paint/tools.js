const icon = (body) => `<svg viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;

export const TOOLS = [
  {
    id: 'freeselect',
    label: 'Free-Form Select',
    help: 'Selects a free-form part of the picture to move, copy, or edit.',
    icon: icon('<path d="M8 2.5l2 1 3-.5 1 3-1.5 2.5 1 3-3 1.5-2.5-1-3 1-2-3 1-2.5L3 4.5z" fill="none" stroke="#000" stroke-dasharray="1.5 1.5"/>'),
  },
  {
    id: 'select',
    label: 'Select',
    help: 'Selects a rectangular part of the picture to move, copy, or edit.',
    icon: icon('<path d="M2.5 3.5h11v9h-11z" fill="none" stroke="#000" stroke-dasharray="2 1.5"/>'),
  },
  {
    id: 'eraser',
    label: 'Eraser/Color Eraser',
    help: 'Erases a portion of the picture, using the selected eraser shape.',
    icon: icon('<path d="M2.5 10.5l6-7 5 3.5-6 7h-3z" fill="#f4a8ba" stroke="#000"/><path d="M2.5 10.5l3.5 3.5" stroke="#000"/>'),
  },
  {
    id: 'fill',
    label: 'Fill With Color',
    help: 'Fills an area with the current drawing color.',
    icon: icon('<path d="M2.5 8.5l5-5.5 5 5-5 5.5z" fill="#d9d9d9" stroke="#000"/><path d="M13.5 9c1.2 2 1.8 3.2 0 4.5-1.8-1.3-1.2-2.5 0-4.5z" fill="#1e50ff"/><path d="M7.5 3V1" stroke="#000"/>'),
  },
  {
    id: 'picker',
    label: 'Pick Color',
    help: 'Picks up a color from the picture for drawing.',
    icon: icon('<path d="M2.5 13.5l1-3 5.5-5.5 2 2-5.5 5.5z" fill="#fff" stroke="#000"/><path d="M9 4l2-2 3 3-2 2z" fill="#000"/>'),
  },
  {
    id: 'magnifier',
    label: 'Magnifier',
    help: 'Changes the magnification.',
    icon: icon('<circle cx="6.5" cy="6.5" r="4" fill="#cfe8ff" stroke="#000"/><path d="M9.5 9.5l4.5 4.5" stroke="#000" stroke-width="2"/>'),
  },
  {
    id: 'pencil',
    label: 'Pencil',
    help: 'Draws a free-form line one pixel wide.',
    icon: icon('<path d="M2.5 13.5l1-3.5 7-7 2.5 2.5-7 7z" fill="#ffd24a" stroke="#000"/><path d="M2.5 13.5l1-3.5 2.5 2.5z" fill="#000"/>'),
  },
  {
    id: 'brush',
    label: 'Brush',
    help: 'Draws using a brush with the selected shape and size.',
    icon: icon('<path d="M9.5 1.5l5 5-3.5 3-4.5-4.5z" fill="#c9a064" stroke="#000"/><path d="M6.5 5.5l4 4c-2 3.5-5 4.5-8.5 4.5 1.5-3 1.5-6 4.5-8.5z" fill="#3c3c3c" stroke="#000"/>'),
  },
  {
    id: 'airbrush',
    label: 'Airbrush',
    help: 'Draws using an airbrush of the selected size.',
    icon: icon('<path d="M7 6.5h5v8H7z" fill="#9db7d6" stroke="#000"/><path d="M8.5 6.5V4h2v2.5" fill="none" stroke="#000"/><path d="M5.5 2v.1M3.5 3.5v.1M5.5 5v.1M2 5.5v.1M3.5 7.5v.1M2 1.5v.1" stroke="#000" stroke-linecap="round"/>'),
  },
  {
    id: 'text',
    label: 'Text',
    help: 'Inserts text into the picture.',
    icon: icon('<path d="M4 13l4-10 4 10M5.5 9.5h5" fill="none" stroke="#000" stroke-width="1.5"/>'),
  },
  {
    id: 'line',
    label: 'Line',
    help: 'Draws a straight line with the selected line width.',
    icon: icon('<path d="M2.5 13.5l11-11" stroke="#000" stroke-width="1.5"/>'),
  },
  {
    id: 'curve',
    label: 'Curve',
    help: 'Draws a curved line with the selected line width.',
    icon: icon('<path d="M2.5 13.5c1-9 5 2 6-4s3-6 5-7" fill="none" stroke="#000" stroke-width="1.3"/>'),
  },
  {
    id: 'rect',
    label: 'Rectangle',
    help: 'Draws a rectangle with the selected fill style.',
    icon: icon('<path d="M2.5 4.5h11v8h-11z" fill="none" stroke="#000"/>'),
  },
  {
    id: 'polygon',
    label: 'Polygon',
    help: 'Draws a polygon with the selected fill style.',
    icon: icon('<path d="M3 13.5l-.5-8 5-3 6 3.5-2.5 3.5 2 4z" fill="none" stroke="#000"/>'),
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    help: 'Draws an ellipse with the selected fill style.',
    icon: icon('<ellipse cx="8" cy="8.5" rx="5.5" ry="4" fill="none" stroke="#000"/>'),
  },
  {
    id: 'roundrect',
    label: 'Rounded Rectangle',
    help: 'Draws a rounded rectangle with the selected fill style.',
    icon: icon('<rect x="2.5" y="4.5" width="11" height="8" rx="2.5" fill="none" stroke="#000"/>'),
  },
];

export const CLOSED_SHAPES = ['rect', 'polygon', 'ellipse', 'roundrect'];
export const SELECTION_TOOLS = ['select', 'freeselect'];

export const PALETTE = [
  '#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080', '#808040', '#004040', '#0080ff', '#004080', '#8000ff', '#804000',
  '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffff80', '#00ff80', '#80ffff', '#8080ff', '#ff0080', '#ff8040',
];

const choice = (setting, value, body, pressed) => `<button type="button" data-setting="${setting}" data-value="${value}" aria-pressed="${pressed}">${body}</button>`;
const bar = (thickness) => `<i style="height:${thickness}px"></i>`;
const square = (size) => `<i class="o-square" style="width:${size}px;height:${size}px"></i>`;
const dot = (size) => `<i class="o-dot" style="width:${size + 1}px;height:${size + 1}px"></i>`;
const mist = (size) => `<i class="o-spray" style="width:${size + 4}px;height:${size + 4}px"></i>`;

export function optionsMarkup(tool, settings, zoom) {
  if (tool === 'line' || tool === 'curve') return [1, 2, 3, 4, 5].map((width) => choice('lineWidth', width, bar(width), settings.lineWidth === width)).join('');
  if (CLOSED_SHAPES.includes(tool)) {
    return ['outline', 'both', 'solid'].map((style) => choice('fillStyle', style, `<i class="o-shape o-shape--${style}"></i>`, settings.fillStyle === style)).join('');
  }
  if (tool === 'eraser') return [4, 6, 8, 10].map((size) => choice('eraserSize', size, square(size), settings.eraserSize === size)).join('');
  if (tool === 'airbrush') return [5, 9, 14].map((radius) => choice('sprayRadius', radius, mist(radius), settings.sprayRadius === radius)).join('');
  if (tool === 'magnifier') return [1, 2, 6, 8].map((level) => choice('zoom', level, `${level}x`, zoom === level)).join('');
  if (tool === 'text') return [11, 14, 20].map((size) => choice('textSize', size, `<b style="font-size:${size - 2}px">A</b>`, settings.textSize === size)).join('');
  if (tool === 'brush') {
    const round = [7, 4, 2].map((size) => choice('roundBrush', size, dot(size), settings.brushSize === size && !settings.brushIsSquare));
    const squared = [8, 5, 2].map((size) => choice('squareBrush', size, square(size), settings.brushSize === size && settings.brushIsSquare));
    return [...round, ...squared].join('');
  }
  return '';
}

export function optionsLayout(tool) {
  if (tool === 'brush') return 'grid';
  return CLOSED_SHAPES.includes(tool) ? 'shape' : 'list';
}
