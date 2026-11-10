const BEZIER_STEPS = 40;
const ROUNDED_CORNER_RADIUS = 8;
const CORNER_ARC_POINTS = 7;

const channelsOf = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

export function hexFromChannels(red, green, blue) {
  return '#' + [red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('');
}

export function colorAt(ctx, x, y) {
  const [red, green, blue] = ctx.getImageData(x, y, 1, 1).data;
  return hexFromChannels(red, green, blue);
}

export function stamp(ctx, x, y, size, color, round = true) {
  ctx.fillStyle = color;
  if (size <= 1) return ctx.fillRect(x, y, 1, 1);
  const radius = Math.floor(size / 2);
  if (!round) return ctx.fillRect(x - radius, y - radius, size, size);
  for (let dy = -radius; dy <= radius; dy++) {
    const halfWidth = Math.floor(Math.sqrt(radius * radius - dy * dy) + 0.5);
    ctx.fillRect(x - halfWidth, y + dy, halfWidth * 2 + 1, 1);
  }
}

export function drawLine(ctx, from, to, size, color, round = true) {
  let [x, y] = from;
  const [endX, endY] = to;
  const dx = Math.abs(endX - x);
  const dy = -Math.abs(endY - y);
  const stepX = x < endX ? 1 : -1;
  const stepY = y < endY ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    stamp(ctx, x, y, size, color, round);
    if (x === endX && y === endY) return;
    const doubled = 2 * error;
    if (doubled >= dy) {
      error += dy;
      x += stepX;
    }
    if (doubled <= dx) {
      error += dx;
      y += stepY;
    }
  }
}

export function strokePath(ctx, points, size, color, { closed = false } = {}) {
  const segments = closed ? points.length : points.length - 1;
  for (let index = 0; index < segments; index++) {
    drawLine(ctx, points[index], points[(index + 1) % points.length], size, color, size === 1);
  }
}

export function fillPolygon(ctx, points, color) {
  const { height } = ctx.canvas;
  const ys = points.map((point) => point[1]);
  const top = Math.max(0, Math.min(...ys));
  const bottom = Math.min(height - 1, Math.max(...ys));
  ctx.fillStyle = color;
  for (let y = top; y <= bottom; y++) {
    const scanline = y + 0.5;
    const crossings = [];
    for (let index = 0; index < points.length; index++) {
      const [ax, ay] = points[index];
      const [bx, by] = points[(index + 1) % points.length];
      const crosses = ay !== by && scanline >= Math.min(ay, by) && scanline < Math.max(ay, by);
      if (crosses) crossings.push(ax + ((scanline - ay) / (by - ay)) * (bx - ax));
    }
    crossings.sort((a, b) => a - b);
    for (let index = 0; index + 1 < crossings.length; index += 2) {
      const left = Math.round(crossings[index]);
      const right = Math.round(crossings[index + 1]);
      ctx.fillRect(left, y, Math.max(1, right - left + 1), 1);
    }
  }
}

export function rectanglePoints([x0, y0], [x1, y1]) {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

export function ellipsePoints([x0, y0], [x1, y1]) {
  const centerX = (x0 + x1) / 2;
  const centerY = (y0 + y1) / 2;
  const radiusX = Math.abs(x1 - x0) / 2;
  const radiusY = Math.abs(y1 - y0) / 2;
  const steps = Math.max(16, Math.ceil((radiusX + radiusY) * 2));
  return Array.from({ length: steps }, (_, step) => {
    const angle = (step / steps) * Math.PI * 2;
    return [Math.round(centerX + Math.cos(angle) * radiusX), Math.round(centerY + Math.sin(angle) * radiusY)];
  });
}

export function roundedRectanglePoints([x0, y0], [x1, y1]) {
  const left = Math.min(x0, x1);
  const right = Math.max(x0, x1);
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  const radius = Math.min(ROUNDED_CORNER_RADIUS, (right - left) / 2, (bottom - top) / 2);
  const corners = [
    { x: right - radius, y: top + radius, startDegrees: -90 },
    { x: right - radius, y: bottom - radius, startDegrees: 0 },
    { x: left + radius, y: bottom - radius, startDegrees: 90 },
    { x: left + radius, y: top + radius, startDegrees: 180 },
  ];
  return corners.flatMap((corner) =>
    Array.from({ length: CORNER_ARC_POINTS }, (_, step) => {
      const angle = ((corner.startDegrees + step * 15) * Math.PI) / 180;
      return [Math.round(corner.x + Math.cos(angle) * radius), Math.round(corner.y + Math.sin(angle) * radius)];
    }),
  );
}

export function floodFill(ctx, x, y, color) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = image.data;
  const offsetOf = (px, py) => (py * width + px) * 4;
  const start = offsetOf(x, y);
  const target = [pixels[start], pixels[start + 1], pixels[start + 2]];
  const replacement = channelsOf(color);
  if (target.every((channel, index) => channel === replacement[index])) return;

  const matches = (offset) => pixels[offset] === target[0] && pixels[offset + 1] === target[1] && pixels[offset + 2] === target[2];
  const pending = [[x, y]];
  while (pending.length) {
    const [seedX, seedY] = pending.pop();
    let left = seedX;
    while (left >= 0 && matches(offsetOf(left, seedY))) left--;
    let right = seedX;
    while (right < width && matches(offsetOf(right, seedY))) right++;
    for (let px = left + 1; px < right; px++) {
      const offset = offsetOf(px, seedY);
      pixels[offset] = replacement[0];
      pixels[offset + 1] = replacement[1];
      pixels[offset + 2] = replacement[2];
      pixels[offset + 3] = 255;
      if (seedY > 0 && matches(offsetOf(px, seedY - 1))) pending.push([px, seedY - 1]);
      if (seedY < height - 1 && matches(offsetOf(px, seedY + 1))) pending.push([px, seedY + 1]);
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function drawBezier(ctx, start, control1, control2, end, size, color) {
  let previous = start;
  for (let step = 1; step <= BEZIER_STEPS; step++) {
    const t = step / BEZIER_STEPS;
    const u = 1 - t;
    const along = (axis) => Math.round(u * u * u * start[axis] + 3 * u * u * t * control1[axis] + 3 * u * t * t * control2[axis] + t * t * t * end[axis]);
    const point = [along(0), along(1)];
    drawLine(ctx, previous, point, size, color);
    previous = point;
  }
}

export function sprayDots(ctx, [centerX, centerY], radius, color) {
  ctx.fillStyle = color;
  for (let dot = 0; dot < radius; dot++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.sqrt(Math.random()) * radius;
    ctx.fillRect(Math.round(centerX + Math.cos(angle) * distance), Math.round(centerY + Math.sin(angle) * distance), 1, 1);
  }
}

export function invertColors(ctx) {
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let offset = 0; offset < image.data.length; offset += 4) {
    image.data[offset] = 255 - image.data[offset];
    image.data[offset + 1] = 255 - image.data[offset + 1];
    image.data[offset + 2] = 255 - image.data[offset + 2];
  }
  ctx.putImageData(image, 0, 0);
}
