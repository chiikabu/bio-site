const RIBBON_COUNT = 5;
const SEGMENTS = 170;
const SEGMENT_SECONDS = 0.03;
const CAMERA_DISTANCE = 3.4;
const HALF_WIDTH = 0.2;
const TAU = Math.PI * 2;

const between = (low, high) => low + Math.random() * (high - low);

function createRibbon(index) {
  return {
    hue: (index * 360) / RIBBON_COUNT + between(-20, 20),
    speed: between(0.55, 0.85),
    twist: between(1.4, 2.6),
    rates: Array.from({ length: 6 }, () => between(0.35, 1.15)),
    phases: Array.from({ length: 7 }, () => between(0, TAU)),
  };
}

function centerAt({ rates, phases }, time) {
  return [
    Math.sin(time * rates[0] + phases[0]) * 1.5 + Math.sin(time * rates[1] + phases[1]) * 0.7,
    Math.sin(time * rates[2] + phases[2]) * 0.9 + Math.cos(time * rates[3] + phases[3]) * 0.5,
    Math.sin(time * rates[4] + phases[4]) * 1.1 + Math.cos(time * rates[5] + phases[5]) * 0.5,
  ];
}

function edgesAt(ribbon, time) {
  const [x, y, z] = centerAt(ribbon, time);
  const angle = time * ribbon.twist + ribbon.phases[6];
  const side = [Math.cos(angle) * HALF_WIDTH, Math.sin(angle) * HALF_WIDTH, Math.sin(angle * 0.7) * HALF_WIDTH];
  return {
    left: [x - side[0], y - side[1], z - side[2]],
    right: [x + side[0], y + side[1], z + side[2]],
    facing: Math.abs(Math.cos(angle)),
  };
}

export function createRibbons() {
  const ribbons = Array.from({ length: RIBBON_COUNT }, (_, index) => createRibbon(index));

  function drawRibbon(ctx, ribbon, seconds, project) {
    const head = seconds * ribbon.speed;
    let previous = edgesAt(ribbon, head);
    for (let segment = 1; segment <= SEGMENTS; segment++) {
      const current = edgesAt(ribbon, head - segment * SEGMENT_SECONDS);
      const fade = (1 - segment / SEGMENTS) ** 1.15;
      const corners = [previous.left, previous.right, current.right, current.left].map(project);
      ctx.beginPath();
      ctx.moveTo(corners[0][0], corners[0][1]);
      for (const [x, y] of corners.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = `hsl(${ribbon.hue + seconds * 6 + segment * 0.5} 90% ${28 + current.facing * 42}% / ${fade * 0.85})`;
      ctx.fill();
      previous = current;
    }
  }

  return {
    draw(ctx, { seconds, width, height }) {
      const unit = Math.min(width, height) * 0.72;
      const stretch = Math.max(1, width / height) ** 0.7;
      const project = ([x, y, z]) => {
        const scale = unit / (z + CAMERA_DISTANCE);
        return [width / 2 + x * scale * stretch, height / 2 + y * scale];
      };
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (const ribbon of ribbons) drawRibbon(ctx, ribbon, seconds, project);
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
