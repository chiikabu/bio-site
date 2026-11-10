const STRIP_WIDTH = 4;
const STAR_AREA = 5200;
const SPRITE_HEIGHT = 256;
const TAU = Math.PI * 2;
const CURTAINS = [
  { hue: 140, level: 0.5, reach: 0.34, drift: 0.11, sway: 0.0021 },
  { hue: 165, level: 0.58, reach: 0.28, drift: -0.08, sway: 0.0033 },
  { hue: 285, level: 0.44, reach: 0.3, drift: 0.06, sway: 0.0017 },
];

const between = (low, high) => low + Math.random() * (high - low);

function createCurtainSprite(hue) {
  const sprite = Object.assign(document.createElement('canvas'), { width: 1, height: SPRITE_HEIGHT });
  const ctx = sprite.getContext('2d');
  const glow = ctx.createLinearGradient(0, 0, 0, SPRITE_HEIGHT);
  glow.addColorStop(0, `hsl(${hue + 70} 90% 60% / 0)`);
  glow.addColorStop(0.45, `hsl(${hue + 30} 90% 58% / 0.22)`);
  glow.addColorStop(0.86, `hsl(${hue} 95% 60% / 0.7)`);
  glow.addColorStop(0.94, `hsl(${hue - 10} 100% 82% / 0.85)`);
  glow.addColorStop(1, `hsl(${hue} 95% 60% / 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1, SPRITE_HEIGHT);
  return sprite;
}

function createStars(width, height) {
  return Array.from({ length: Math.round((width * height) / STAR_AREA) }, () => ({
    x: between(0, width),
    y: between(0, height * 0.8),
    size: between(0.4, 1.5),
    twinkle: between(0.6, 2.4),
    phase: between(0, TAU),
  }));
}

function createRidge(width, height) {
  const phases = [between(0, TAU), between(0, TAU), between(0, TAU)];
  const ridge = new Path2D();
  ridge.moveTo(0, height);
  for (let x = 0; x <= width + 8; x += 8) {
    const rise = Math.sin(x * 0.004 + phases[0]) * 0.035 + Math.sin(x * 0.011 + phases[1]) * 0.018 + Math.sin(x * 0.031 + phases[2]) * 0.006;
    ridge.lineTo(x, height * (0.88 - rise));
  }
  ridge.lineTo(width, height);
  ridge.closePath();
  return ridge;
}

export function createAurora({ width, height }) {
  const stars = createStars(width, height);
  const ridge = createRidge(width, height);
  const curtains = CURTAINS.map((curtain) => ({ ...curtain, sprite: createCurtainSprite(curtain.hue), phase: between(0, TAU) }));

  function drawSky(ctx, width, height) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#02040c');
    sky.addColorStop(0.7, '#061425');
    sky.addColorStop(1, '#0b2233');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
  }

  function drawStars(ctx, seconds) {
    ctx.fillStyle = '#fff';
    for (const star of stars) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(seconds * star.twinkle + star.phase));
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawCurtain(ctx, curtain, seconds, width, height) {
    const time = seconds * curtain.drift;
    for (let x = 0; x < width; x += STRIP_WIDTH) {
      const along = x * curtain.sway + curtain.phase;
      const fold = Math.sin(along * 3.1 + time * 9) * 0.05 + Math.sin(along * 7.3 - time * 14) * 0.02;
      const bottom = height * (curtain.level + Math.sin(along + time * 5) * 0.09 + fold);
      const reach = height * curtain.reach * (0.7 + 0.3 * Math.sin(along * 2.3 - time * 7));
      const pulse = 0.5 + 0.5 * Math.sin(along * 5.7 + time * 22 + Math.sin(along * 1.9 - seconds * 0.3) * 2);
      ctx.globalAlpha = 0.18 + 0.82 * pulse ** 2;
      ctx.drawImage(curtain.sprite, x, bottom - reach, STRIP_WIDTH, reach * 1.06);
    }
    ctx.globalAlpha = 1;
  }

  return {
    draw(ctx, { seconds, width, height }) {
      drawSky(ctx, width, height);
      drawStars(ctx, seconds);
      ctx.globalCompositeOperation = 'lighter';
      for (const curtain of curtains) drawCurtain(ctx, curtain, seconds, width, height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#01060b';
      ctx.fill(ridge);
    },
  };
}
