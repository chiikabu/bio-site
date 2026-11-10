const BUBBLE_AREA = 62000;
const MIN_BUBBLES = 8;
const MAX_BUBBLES = 22;
const TAU = Math.PI * 2;

const between = (low, high) => low + Math.random() * (high - low);

function createBubble(width, height) {
  const radius = between(34, 86);
  const direction = between(0, TAU);
  const speed = between(40, 95);
  return {
    radius,
    x: between(radius, width - radius),
    y: between(radius, height - radius),
    vx: Math.cos(direction) * speed,
    vy: Math.sin(direction) * speed,
    hue: between(0, 360),
  };
}

function bounceOffWalls(bubble, width, height) {
  if (bubble.x < bubble.radius) [bubble.x, bubble.vx] = [bubble.radius, Math.abs(bubble.vx)];
  if (bubble.x > width - bubble.radius) [bubble.x, bubble.vx] = [width - bubble.radius, -Math.abs(bubble.vx)];
  if (bubble.y < bubble.radius) [bubble.y, bubble.vy] = [bubble.radius, Math.abs(bubble.vy)];
  if (bubble.y > height - bubble.radius) [bubble.y, bubble.vy] = [height - bubble.radius, -Math.abs(bubble.vy)];
}

function bounceOffEachOther(first, second) {
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const distance = Math.hypot(dx, dy) || 1;
  const overlap = first.radius + second.radius - distance;
  if (overlap <= 0) return;

  const nx = dx / distance;
  const ny = dy / distance;
  const firstMass = first.radius ** 2;
  const secondMass = second.radius ** 2;
  const totalMass = firstMass + secondMass;
  first.x -= nx * overlap * (secondMass / totalMass);
  first.y -= ny * overlap * (secondMass / totalMass);
  second.x += nx * overlap * (firstMass / totalMass);
  second.y += ny * overlap * (firstMass / totalMass);

  const closingSpeed = (first.vx - second.vx) * nx + (first.vy - second.vy) * ny;
  if (closingSpeed <= 0) return;
  const impulse = (2 * closingSpeed) / totalMass;
  first.vx -= impulse * secondMass * nx;
  first.vy -= impulse * secondMass * ny;
  second.vx += impulse * firstMass * nx;
  second.vy += impulse * firstMass * ny;
}

function drawBubble(ctx, { x, y, radius, hue }, seconds) {
  const tint = hue + seconds * 12;
  const body = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.05, x, y, radius);
  body.addColorStop(0, `hsl(${tint} 100% 96% / 0.1)`);
  body.addColorStop(0.62, `hsl(${tint + 30} 95% 75% / 0.08)`);
  body.addColorStop(0.9, `hsl(${tint + 90} 95% 68% / 0.42)`);
  body.addColorStop(0.97, `hsl(${tint + 180} 95% 72% / 0.5)`);
  body.addColorStop(1, `hsl(${tint + 220} 95% 70% / 0.08)`);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const shine = ctx.createRadialGradient(x - radius * 0.38, y - radius * 0.42, 0, x - radius * 0.38, y - radius * 0.42, radius * 0.34);
  shine.addColorStop(0, 'rgb(255 255 255 / 0.85)');
  shine.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.38, y - radius * 0.42, radius * 0.34, radius * 0.2, -0.7, 0, TAU);
  ctx.fillStyle = shine;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, radius * 0.82, 0.12 * Math.PI, 0.42 * Math.PI);
  ctx.strokeStyle = 'rgb(255 255 255 / 0.3)';
  ctx.lineWidth = radius * 0.06;
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function createBubbles({ width, height }) {
  const count = Math.min(MAX_BUBBLES, Math.max(MIN_BUBBLES, Math.round((width * height) / BUBBLE_AREA)));
  const bubbles = Array.from({ length: count }, () => createBubble(width, height));

  function step(delta, width, height) {
    for (const bubble of bubbles) {
      bubble.x += bubble.vx * delta;
      bubble.y += bubble.vy * delta;
      bounceOffWalls(bubble, width, height);
    }
    for (let first = 0; first < bubbles.length; first++) {
      for (let second = first + 1; second < bubbles.length; second++) bounceOffEachOther(bubbles[first], bubbles[second]);
    }
  }

  return {
    draw(ctx, { seconds, delta, width, height }) {
      step(delta, width, height);
      ctx.clearRect(0, 0, width, height);
      for (const bubble of bubbles) drawBubble(ctx, bubble, seconds);
    },
  };
}
