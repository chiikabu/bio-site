const SHAPE_COUNT = 3;
const CORNERS = 4;
const TRAIL_LENGTH = 14;
const TRAIL_GAP_SECONDS = 0.045;
const TAU = Math.PI * 2;

const between = (low, high) => low + Math.random() * (high - low);

function createCorner(width, height) {
  const direction = between(0, TAU);
  const speed = between(140, 260);
  return { x: between(0, width), y: between(0, height), vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed };
}

function moveCorner(corner, delta, width, height) {
  corner.x += corner.vx * delta;
  corner.y += corner.vy * delta;
  if (corner.x < 0 || corner.x > width) corner.vx *= -1;
  if (corner.y < 0 || corner.y > height) corner.vy *= -1;
  corner.x = Math.min(width, Math.max(0, corner.x));
  corner.y = Math.min(height, Math.max(0, corner.y));
}

export function createMystify({ width, height }) {
  const shapes = Array.from({ length: SHAPE_COUNT }, (_, index) => ({
    hue: (index * 360) / SHAPE_COUNT,
    corners: Array.from({ length: CORNERS }, () => createCorner(width, height)),
    trail: [],
  }));
  let sinceLastTrail = 0;

  function step(delta, width, height) {
    sinceLastTrail += delta;
    const leaveTrail = sinceLastTrail >= TRAIL_GAP_SECONDS;
    if (leaveTrail) sinceLastTrail = 0;
    for (const shape of shapes) {
      for (const corner of shape.corners) moveCorner(corner, delta, width, height);
      if (!leaveTrail) continue;
      shape.trail.unshift(shape.corners.map(({ x, y }) => [x, y]));
      shape.trail.length = Math.min(shape.trail.length, TRAIL_LENGTH);
    }
  }

  function drawOutline(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.stroke();
  }

  return {
    draw(ctx, { seconds, delta, width, height }) {
      step(delta, width, height);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      for (const shape of shapes) {
        const hue = shape.hue + seconds * 25;
        shape.trail.forEach((points, age) => {
          ctx.strokeStyle = `hsl(${hue - age * 7} 100% 60% / ${(1 - age / TRAIL_LENGTH) * 0.7})`;
          drawOutline(ctx, points);
        });
        ctx.strokeStyle = `hsl(${hue} 100% 72%)`;
        drawOutline(ctx, shape.corners.map(({ x, y }) => [x, y]));
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
